-- Term-scoped scores: every score belongs to one term, Term 2 never touches Term 1, closed terms are read-only.
begin;

alter table public.scores
  add column if not exists term_id uuid references public.terms(id),
  add column if not exists session_id uuid references public.academic_sessions(id);

-- Backfill (the table is empty today; kept so the migration is safe if rows exist).
update public.scores s
   set term_id = coalesce(case when g.type::text = 'cohort' then g.term_id end, o.current_term_id)
  from public.subjects sb
  join public.groups g on g.id = sb.group_id
  left join public.organizations o on o.id = sb.organization_id
 where s.subject_id = sb.id and s.term_id is null;

update public.scores s set session_id = t.session_id
  from public.terms t where t.id = s.term_id and s.session_id is null;

-- Fills the term when the app does not send one: a university cohort uses its own term, a school class uses the school's current term.
create or replace function public.scores_set_term()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_found boolean; v_org uuid; v_gterm uuid; v_term_org uuid; v_session uuid;
begin
  select true, sb.organization_id, case when g.type::text = 'cohort' then g.term_id end
    into v_found, v_org, v_gterm
    from public.subjects sb join public.groups g on g.id = sb.group_id
   where sb.id = new.subject_id;
  if v_found is not true then raise exception 'Subject not found'; end if;

  if new.term_id is null then
    new.term_id := coalesce(
      v_gterm,
      case when v_org is not null
           then (select o.current_term_id from public.organizations o where o.id = v_org)
           else (select u.current_term_id from public.users u where u.id = auth.uid()) end);
  end if;
  if new.term_id is null then
    raise exception 'No current term is set. Set the current term in Settings > Academic Periods before entering scores.';
  end if;

  select t.organization_id, t.session_id into v_term_org, v_session from public.terms t where t.id = new.term_id;
  if v_org is not null and v_term_org is distinct from v_org then
    raise exception 'That term does not belong to this school';
  end if;
  if v_gterm is not null and new.term_id is distinct from v_gterm then
    raise exception 'Scores for this course belong to the term of its cohort';
  end if;
  new.session_id := coalesce(new.session_id, v_session);
  return new;
end;
$$;

-- Closed or archived terms are read-only; a score can never be moved to another term, student, course or component.
-- Approved corrections (edux_correction_grants for this transaction) and cascading deletes are allowed through.
create or replace function public.scores_period_guard()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_term uuid; v_status text;
begin
  if exists (select 1 from public.edux_correction_grants g where g.txid = txid_current()) then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if new.term_id is distinct from old.term_id or new.learner_id is distinct from old.learner_id
       or new.subject_id is distinct from old.subject_id or new.component_id is distinct from old.component_id then
      raise exception 'A score cannot be moved to another term, student, course or component';
    end if;
    if new.score is not distinct from old.score then
      return new;
    end if;
  end if;
  v_term := case when tg_op = 'DELETE' then old.term_id else new.term_id end;
  select t.status into v_status from public.terms t where t.id = v_term;
  if v_status in ('closed', 'archived') then
    raise exception 'This term is closed. Scores can only change through an approved correction.';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_scores_a_set_term on public.scores;
create trigger trg_scores_a_set_term before insert on public.scores
  for each row execute function public.scores_set_term();

drop trigger if exists trg_scores_b_period_guard on public.scores;
create trigger trg_scores_b_period_guard before insert or update or delete on public.scores
  for each row execute function public.scores_period_guard();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'scores_learner_subject_component_term_key') then
    alter table public.scores add constraint scores_learner_subject_component_term_key
      unique (learner_id, subject_id, component_id, term_id);
  end if;
end $$;

alter table public.scores drop constraint if exists scores_learner_id_subject_id_component_id_key;

do $$
begin
  if not exists (select 1 from public.scores where term_id is null) then
    alter table public.scores alter column term_id set not null;
  end if;
end $$;

create index if not exists scores_term_subject_idx on public.scores (term_id, subject_id);

commit;
