-- Direct client edits can no longer change or unlock a finalised score. Return-for-correction and the other
-- server-side functions (which run as the database owner) still work.
begin;
create or replace function public.prevent_final_score_edit()
returns trigger language plpgsql as $$
begin
  if old.is_final is true and current_user in ('authenticated', 'anon') then
    if new.score is distinct from old.score then
      raise exception 'Score is finalised. Contact your administrator to unlock it.';
    end if;
    if new.is_final is not true then
      raise exception 'Only an approved return or correction can unlock a finalised score.';
    end if;
  end if;
  return new;
end;
$$;
commit;
