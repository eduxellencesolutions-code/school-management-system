-- Staff account invitations: one-time codes, stored only as HMAC hashes.
-- Access is server-only (service role). RLS is on with no policies, so the
-- anon and authenticated roles can never read or write this table directly.
create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null,
  staff_number text not null,
  email text,
  phone text,
  intended_role text not null check (intended_role in ('teacher','lecturer','assistant','principal')),
  code_hash text not null,
  status text not null default 'pending' check (status in ('pending','redeemed','revoked')),
  expires_at timestamptz not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  send_count integer not null default 0,
  last_sent_at timestamptz,
  redeemed_at timestamptz,
  redeemed_user_id uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  reissued_from uuid references public.staff_invitations(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists staff_invitations_code_hash_key
  on public.staff_invitations (code_hash);

create unique index if not exists staff_invitations_pending_staff_number_key
  on public.staff_invitations (organization_id, lower(staff_number))
  where status = 'pending';

create unique index if not exists staff_invitations_pending_email_key
  on public.staff_invitations (organization_id, lower(email))
  where status = 'pending' and email is not null;

create index if not exists staff_invitations_org_status_idx
  on public.staff_invitations (organization_id, status, created_at desc);

alter table public.staff_invitations enable row level security;
revoke all on public.staff_invitations from anon, authenticated;
