-- Migration 8: allow elective groups that set only a minimum and/or maximum
begin;
alter table public.elective_groups drop constraint elective_groups_check;
alter table public.elective_groups add constraint elective_groups_check
  check (choose_count is not null or choose_credit_units is not null or min_select is not null or max_select is not null);
commit;
