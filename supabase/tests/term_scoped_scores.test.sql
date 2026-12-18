-- Term-scoped scores. Rolls back. If a fixture insert fails on a missing required column, send me the error.
begin;

do $t$
declare
  v_org uuid; v_s uuid; v_t1 uuid; v_t2 uuid; v_tpl uuid; v_comp uuid; v_g uuid; v_sub uuid; v_l1 uuid; v_l2 uuid;
  n int; sc numeric; ok boolean; v_user uuid;
begin
  select id into v_org from public.organizations where name = '__SCHOOL_BILLING_TEST__';
  assert v_org is not null, 'test organization __SCHOOL_BILLING_TEST__ missing';
  select id into v_user from public.users limit 1;
  assert v_user is not null, 'at least one user is needed for entered_by';

  insert into public.academic_sessions (organization_id, name, start_date, end_date, status)
    values (v_org, 'TS 2026/27', '2026-09-01', '2027-07-31', 'active') returning id into v_s;
  insert into public.terms (session_id, organization_id, name, start_date, end_date, status, is_active)
    values (v_s, v_org, 'TS Term 1', '2026-09-01', '2026-12-15', 'active', true) returning id into v_t1;
  insert into public.terms (session_id, organization_id, name, start_date, end_date, status, is_active)
    values (v_s, v_org, 'TS Term 2', '2027-01-05', '2027-04-10', 'active', true) returning id into v_t2;
  insert into public.assessment_templates (organization_id, name) values (v_org, 'TS template') returning id into v_tpl;
  insert into public.assessment_components (template_id, name, max_score, sequence) values (v_tpl, 'Exam', 100, 1) returning id into v_comp;
  insert into public.groups (organization_id, name, type) values (v_org, 'TS Class', 'class') returning id into v_g;
  insert into public.subjects (organization_id, group_id, name, template_id) values (v_org, v_g, 'TS Maths', v_tpl) returning id into v_sub;
  insert into public.learners (organization_id, group_id, first_name, last_name) values (v_org, v_g, 'Ada', 'Test') returning id into v_l1;
  insert into public.learners (organization_id, group_id, first_name, last_name) values (v_org, v_g, 'Bo', 'Test') returning id into v_l2;

  -- Term 1: the term is filled from the school's current term.
  update public.organizations set current_term_id = v_t1 where id = v_org;
  insert into public.scores (learner_id, subject_id, component_id, score, entered_by) values (v_l1, v_sub, v_comp, 40, v_user);
  select count(*) into n from public.scores where learner_id = v_l1 and term_id = v_t1 and score = 40;
  assert n = 1, 'a score entered in Term 1 is stored against Term 1';

  -- Term 2: entering scores creates new records and leaves Term 1 alone.
  update public.organizations set current_term_id = v_t2 where id = v_org;
  insert into public.scores (learner_id, subject_id, component_id, score, entered_by) values (v_l1, v_sub, v_comp, 70, v_user);
  select count(*) into n from public.scores where learner_id = v_l1 and subject_id = v_sub and component_id = v_comp;
  assert n = 2, 'Term 2 entry creates a separate record';
  select score into sc from public.scores where learner_id = v_l1 and term_id = v_t1;
  assert sc = 40, 'Term 1 score is unchanged by Term 2 entry';
  select score into sc from public.scores where learner_id = v_l1 and term_id = v_t2;
  assert sc = 70, 'Term 2 score is stored separately';
  select count(*) into n from public.scores where subject_id = v_sub and term_id = v_t2;
  assert n = 1, 'filtering by term returns only that term';

  -- An explicit term is accepted.
  insert into public.scores (learner_id, subject_id, component_id, score, term_id, entered_by) values (v_l2, v_sub, v_comp, 55, v_t1, v_user);

  -- Duplicate in the same term is rejected.
  ok := false;
  begin insert into public.scores (learner_id, subject_id, component_id, score, term_id, entered_by) values (v_l2, v_sub, v_comp, 56, v_t1, v_user);
  exception when unique_violation then ok := true; end;
  assert ok, 'the same score cannot be entered twice in one term';

  -- A score cannot be moved to another term.
  ok := false;
  begin update public.scores set term_id = v_t1 where learner_id = v_l1 and term_id = v_t2;
  exception when others then ok := true; end;
  assert ok, 'a score cannot be moved to another term';

  -- Closing Term 1 makes it read-only.
  update public.terms set status = 'closed' where id = v_t1;

  ok := false;
  begin update public.scores set score = 99 where learner_id = v_l1 and term_id = v_t1;
  exception when others then ok := true; end;
  assert ok, 'closed term blocks edits';

  ok := false;
  begin delete from public.scores where learner_id = v_l1 and term_id = v_t1;
  exception when others then ok := true; end;
  assert ok, 'closed term blocks deletes';

  ok := false;
  begin insert into public.scores (learner_id, subject_id, component_id, score, term_id, entered_by) values (v_l2, v_sub, v_comp, 10, v_t1, v_user);
  exception when others then ok := true; end;
  assert ok, 'closed term blocks new scores';

  select score into sc from public.scores where learner_id = v_l1 and term_id = v_t1;
  assert sc = 40, 'Term 1 history is intact after closing';

  -- Term 2 stays editable.
  update public.scores set score = 75 where learner_id = v_l1 and term_id = v_t2;
  select score into sc from public.scores where learner_id = v_l1 and term_id = v_t2;
  assert sc = 75, 'the open term can still be edited';

  -- No current term: entry is refused instead of guessing.
  update public.organizations set current_term_id = null where id = v_org;
  ok := false;
  begin insert into public.scores (learner_id, subject_id, component_id, score, entered_by) values (v_l2, v_sub, v_comp, 60, v_user);
  exception when others then ok := true; end;
  assert ok, 'score entry needs a current term';

  assert not exists (select 1 from pg_constraint where conname = 'scores_learner_id_subject_id_component_id_key'), 'old unique key removed';
  assert exists (select 1 from pg_constraint where conname = 'scores_learner_subject_component_term_key'), 'new unique key present';
  assert (select is_nullable from information_schema.columns where table_name = 'scores' and column_name = 'term_id') = 'NO', 'term is required';

  raise notice 'ALL TERM SCORE TESTS PASSED';
end
$t$;

rollback;
