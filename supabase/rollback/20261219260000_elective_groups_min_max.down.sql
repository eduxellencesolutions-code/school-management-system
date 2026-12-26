-- Rollback for Migration 8
begin;
alter table public.elective_groups drop constraint elective_groups_check;
alter table public.elective_groups add constraint elective_groups_check
  check (choose_count is not null or choose_credit_units is not null);
commit;
