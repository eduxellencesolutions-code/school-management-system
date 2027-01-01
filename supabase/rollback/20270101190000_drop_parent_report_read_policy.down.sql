begin;
create policy "parents can view published reports for their linked children" on public.reports
  for select using (
    report_status = 'published'::text and deleted = false and type = 'broadsheet'::report_type
    and exists (select 1 from jsonb_array_elements(reports.report_data -> 'learners') rl(value)
                 where ((rl.value ->> 'learner_id')::uuid in (select get_my_linked_learner_ids())))
  );
commit;
