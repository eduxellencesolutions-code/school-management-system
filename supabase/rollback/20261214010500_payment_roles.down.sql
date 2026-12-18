begin;
do $do$
declare
  f text; d text; d2 text;
  n_public text := $n$public.get_my_role() is distinct from 'admin'$n$;
  repl     text := $r$coalesce(public.get_my_role()::text, '') not in ('admin','principal','proprietor','school_admin')$r$;
begin
  foreach f in array array['create_k12_payment_quote', 'cancel_k12_payment_quote'] loop
    select pg_get_functiondef(p.oid) into d
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f;
    if d is not null then
      d2 := replace(d, repl, n_public);
      if d2 <> d then execute d2; end if;
    end if;
  end loop;
end $do$;
commit;
