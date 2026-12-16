-- Sending queue: claim queued messages safely (no two workers get the same message), retry transient failures,
-- and fail permanently after 3 tries (the existing finalize_message then refunds the wallet).
begin;

create or replace function public.claim_queued_messages(p_limit integer default 25, p_exclude_nigeria boolean default true)
returns table (r_message_id uuid, r_org_id uuid, r_channel text, r_to text, r_body text, r_template text, r_attempts integer)
language plpgsql security definer set search_path to 'public','pg_temp' as $$
begin
  return query
  with c as (
    select m.id
      from public.messages m
     where m.status = 'queued'
       and coalesce((m.provider_response->>'next_attempt_at')::timestamptz, '-infinity'::timestamptz) <= now()
       and (not p_exclude_nigeria or m.recipient_e164 not like '+234%')
     order by m.created_at
     limit greatest(p_limit, 1)
       for update skip locked
  )
  update public.messages m
     set status = 'processing',
         provider_response = (coalesce(m.provider_response, '{}'::jsonb) - 'next_attempt_at')
           || jsonb_build_object('attempts', coalesce((m.provider_response->>'attempts')::int, 0) + 1, 'claimed_at', now())
    from c
   where m.id = c.id
  returning m.id, m.organization_id, m.channel::text, m.recipient_e164, m.body, m.template_name,
            (m.provider_response->>'attempts')::int;
end;
$$;

create or replace function public.release_message_for_retry(p_message_id uuid, p_error text, p_delay_seconds integer default 60)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_msg public.messages; v_attempts integer;
begin
  select * into v_msg from public.messages where id = p_message_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_msg.status::text <> 'processing' then
    return jsonb_build_object('ok', true, 'noop', true, 'status', v_msg.status);
  end if;

  v_attempts := coalesce((v_msg.provider_response->>'attempts')::int, 1);
  if v_attempts >= 3 then
    return public.finalize_message(p_message_id, 'failed', null, null,
      left('Could not be sent after 3 tries: ' || coalesce(p_error, 'unknown error'), 300),
      jsonb_build_object('error', left(coalesce(p_error, ''), 200), 'attempts', v_attempts), 'send_failed', now());
  end if;

  update public.messages
     set status = 'queued',
         provider_response = coalesce(provider_response, '{}'::jsonb)
           || jsonb_build_object('last_error', left(coalesce(p_error, ''), 200),
                                 'next_attempt_at', now() + make_interval(secs => greatest(p_delay_seconds, 0)))
   where id = p_message_id;
  return jsonb_build_object('ok', true, 'requeued', true, 'attempts', v_attempts);
end;
$$;

revoke all on function public.claim_queued_messages(integer, boolean) from public, anon, authenticated;
revoke all on function public.release_message_for_retry(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.claim_queued_messages(integer, boolean) to service_role;
grant execute on function public.release_message_for_retry(uuid, text, integer) to service_role;

commit;
