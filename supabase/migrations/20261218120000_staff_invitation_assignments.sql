-- Staff invitations: class/subject assignments, signature, SMS link, and code scrubbing.
alter table public.staff_invitations
  add column if not exists assignments jsonb not null default '{}'::jsonb,
  add column if not exists signature_url text,
  add column if not exists sms_message_id uuid;

create index if not exists staff_invitations_sms_message_idx
  on public.staff_invitations (sms_message_id) where sms_message_id is not null;

-- Once the carrier has accepted (or finally rejected) an invitation SMS, remove the code from message history.
create or replace function public.scrub_staff_invite_sms_body()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status::text in ('submitted','sent','delivered','read','undelivered','failed')
     and new.body is distinct from '[invitation code removed]'
     and exists (select 1 from public.staff_invitations s where s.sms_message_id = new.id) then
    new.body := '[invitation code removed]';
  end if;
  return new;
end $$;

drop trigger if exists trg_scrub_staff_invite_sms_body on public.messages;
create trigger trg_scrub_staff_invite_sms_body
  before update on public.messages
  for each row execute function public.scrub_staff_invite_sms_body();
