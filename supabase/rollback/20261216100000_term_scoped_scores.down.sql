-- Fails on purpose if two terms already hold scores for the same learner, course and component.
begin;
drop trigger if exists trg_scores_b_period_guard on public.scores;
drop trigger if exists trg_scores_a_set_term on public.scores;
drop function if exists public.scores_period_guard();
drop function if exists public.scores_set_term();
alter table public.scores add constraint scores_learner_id_subject_id_component_id_key unique (learner_id, subject_id, component_id);
alter table public.scores drop constraint if exists scores_learner_subject_component_term_key;
alter table public.scores alter column term_id drop not null;
commit;
