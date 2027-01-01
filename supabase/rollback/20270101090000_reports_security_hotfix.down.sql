-- Re-opens the preview/payment bypass and the unarchive-to-published route. Diagnostic use only.
begin;
drop trigger if exists trg_report_guard_v1 on public.reports;
drop trigger if exists trg_report_guard_v2_payment on public.reports;
drop policy if exists groups_select_principal on public.groups;
drop function if exists public.guard_broadsheet_report_transition();
drop function if exists public.guard_report_payment();
drop function if exists public.report_generation_allowed(uuid, uuid, uuid);
commit;
