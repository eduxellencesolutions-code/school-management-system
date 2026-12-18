begin;
drop function if exists public.group_recipient_counts(uuid);
drop function if exists public.message_recipients(uuid, uuid[], uuid[], integer);
commit;
