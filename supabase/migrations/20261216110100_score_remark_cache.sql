-- Saves an AI remark on a learner's scores for one term and remembers which score bucket it was written for.
begin;
create or replace function public.set_score_remark(
  p_learner_id uuid, p_subject_id uuid, p_term_id uuid, p_remark text, p_key text)
returns integer language plpgsql security invoker set search_path to 'public','pg_temp' as $$
declare n integer;
begin
  update public.scores
     set remarks = p_remark,
         metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('remark_key', p_key)
   where learner_id = p_learner_id and subject_id = p_subject_id and term_id = p_term_id;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.set_score_remark(uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.set_score_remark(uuid, uuid, uuid, text, text) to authenticated;
commit;
