begin;
drop function if exists public.sync_contacts_from_learners(uuid);
drop function if exists public.normalize_phone_e164(text, text);
commit;
