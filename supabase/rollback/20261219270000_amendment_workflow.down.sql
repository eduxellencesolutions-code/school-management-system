-- Rollback for Migration 9.
-- Step 1: re-run the "create or replace" blocks for register_student_courses, drop_registered_course (Migration 6)
--         and _course_prereq_ok (Migration 7) from your repo to restore the previous engine.
-- Step 2: then run the statements below.
begin;
drop function if exists public.get_student_registration_status(uuid);
drop function if exists public.cancel_registration_amendment(uuid);
drop function if exists public.registry_decide_amendment(uuid, boolean, text, integer);
drop function if exists public.adviser_decide_amendment(uuid, boolean, text);
drop function if exists public.request_registration_amendment(uuid, text, text, uuid, integer);
drop table if exists public.registration_exceptions;
drop table if exists public.registration_amendment_requests;
drop table if exists public.adviser_assignments;
drop table if exists public.registration_policies;
drop function if exists public._prereq_waived(uuid, uuid);
drop function if exists public._reg_extra_units(uuid, uuid);
drop function if exists public._reg_window_exception(uuid, uuid);
drop function if exists public._is_adviser_for(uuid);
commit;
