begin;
drop function if exists public.mark_addon_reminder(uuid, boolean, text);
drop function if exists public.claim_addon_reminders(integer);
drop table if exists public.addon_reminders;
commit;
