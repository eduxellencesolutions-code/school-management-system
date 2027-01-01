begin;
create or replace function public.trg_report_published_event()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_was text;
begin
  begin
    if tg_op = 'UPDATE' then v_was := old.report_status; end if;
    if new.report_status = 'published' and v_was is distinct from 'published'
       and new.term_id is not null and (new.group_id is not null or new.learner_id is not null)
       and exists (select 1 from public.message_automation_settings s where s.organization_id = new.organization_id and s.results_enabled) then
      insert into public.message_automation_events (organization_id, trigger_type, dedupe_key, payload, run_after)
      values (new.organization_id, 'result_published',
              'result:' || new.term_id || ':' || coalesce(new.learner_id::text, new.group_id::text),
              jsonb_build_object('report_id', new.id, 'term_id', new.term_id, 'group_id', new.group_id, 'learner_id', new.learner_id),
              now() + interval '15 minutes')
      on conflict (organization_id, dedupe_key) do nothing;
    end if;
  exception when others then
    null;
  end;
  return new;
end;
$$;
commit;
