begin;
create or replace function public.prevent_final_score_edit()
returns trigger language plpgsql as $$
begin
  if old.is_final = true and new.is_final = true then
    raise exception 'Score is finalised. Contact your administrator to unlock it.';
  end if;
  return new;
end;
$$;
commit;
