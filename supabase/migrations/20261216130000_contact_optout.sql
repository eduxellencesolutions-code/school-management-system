-- Opt-out by link or by replying STOP. Blocks the contact on SMS and WhatsApp. The block is permanent (suppression rows are append-only).
begin;

create or replace function public.opt_out_contact(p_contact uuid, p_source text default 'optout_link')
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_org uuid; v_ch public.wallet_channel; v_rows int; v_new int := 0;
begin
  select organization_id into v_org from public.contacts where id = p_contact;
  if v_org is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  foreach v_ch in array array['sms', 'whatsapp']::public.wallet_channel[] loop
    insert into public.contact_suppression (organization_id, contact_id, channel, reason, source)
    values (v_org, p_contact, v_ch, 'Contact opted out', left(coalesce(nullif(trim(p_source), ''), 'optout_link'), 40))
    on conflict (contact_id, channel) do nothing;
    get diagnostics v_rows = row_count;
    v_new := v_new + v_rows;
  end loop;
  return jsonb_build_object('ok', true, 'newly_blocked', v_new);
end $$;

create or replace function public.opt_out_by_phone(p_phone text, p_source text default 'sms_reply')
returns integer language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare r record; n int := 0;
begin
  if coalesce(p_phone, '') !~ '^\+\d{8,15}$' then return 0; end if;
  for r in select id from public.contacts where phone_e164 = p_phone loop
    perform public.opt_out_contact(r.id, p_source);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.opt_out_contact(uuid, text) from public, anon, authenticated;
revoke all on function public.opt_out_by_phone(text, text) from public, anon, authenticated;
grant execute on function public.opt_out_contact(uuid, text) to service_role;
grant execute on function public.opt_out_by_phone(text, text) to service_role;

commit;
