begin;
drop function if exists public.release_message_for_retry(uuid, text, integer);
drop function if exists public.claim_queued_messages(integer, boolean);
commit;
