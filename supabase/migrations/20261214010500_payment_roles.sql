-- Let principals, proprietors and school admins (not only 'admin') start and cancel K-12 payments.
begin;

do $do$
declare
  f text; d text; d2 text;
  n_public text := $n$public.get_my_role() is distinct from 'admin'$n$;
  n_plain  text := $n$get_my_role() is distinct from 'admin'$n$;
  repl     text := $r$coalesce(public.get_my_role()::text, '') not in ('admin','principal','proprietor','school_admin')$r$;
begin
  foreach f in array array['create_k12_payment_quote', 'cancel_k12_payment_quote'] loop
    select pg_get_functiondef(p.oid) into d
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f;
    if d is null then raise exception 'function % not found', f; end if;
    d2 := replace(replace(d, n_public, repl), n_plain, repl);
    if d2 = d then
      raise notice '% : role check pattern not found (already patched or different wording)', f;
    else
      execute d2;
      raise notice '% patched', f;
    end if;
  end loop;
end $do$;

commit;
