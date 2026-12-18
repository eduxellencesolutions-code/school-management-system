-- Principals may also file billing disputes (they could already pay; this keeps the two in step).
begin;

drop policy if exists billing_disputes_school_insert on public.billing_disputes;
create policy billing_disputes_school_insert on public.billing_disputes
  for insert to authenticated
  with check (
    organization_id = (select u.organization_id from public.users u where u.id = auth.uid())
    and (select u.role::text from public.users u where u.id = auth.uid())
        = any (array['proprietor','admin','school_admin','principal'])
  );


drop policy if exists billing_disputes_school_update on public.billing_disputes;
create policy billing_disputes_school_update on public.billing_disputes
  for update to authenticated
  using (
    organization_id = (select u.organization_id from public.users u where u.id = auth.uid())
    and status = any (array['submitted'::dispute_status, 'additional_info_required'::dispute_status])
    and (select u.role::text from public.users u where u.id = auth.uid())
        = any (array['proprietor','admin','school_admin','principal'])
  );

commit;
