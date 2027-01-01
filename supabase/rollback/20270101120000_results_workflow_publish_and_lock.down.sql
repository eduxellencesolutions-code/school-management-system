-- Removes part 3 of the results workflow. Published data created by the workflow stays in its tables.
begin;
drop trigger if exists trg_report_guard_v3_workflow on public.reports;
drop trigger if exists trg_scores_c_results_workflow on public.scores;
drop function if exists public.rw_reports_guard();
drop function if exists public.rw_scores_trigger();
drop function if exists public.rw_scores_check(uuid, uuid, boolean);
drop function if exists public.rw_review_summary(uuid);
drop function if exists public.rw_update_remarks(uuid, uuid, text, text);
drop function if exists public.rw_reopen_for_correction(uuid);
drop function if exists public.rw_decide_correction(uuid, boolean, text);
drop function if exists public.rw_request_correction(uuid, text);
drop function if exists public.rw_publish(uuid);
-- the legacy publish automation patch is restored by re-creating trg_report_published_event from the baseline dump
commit;
