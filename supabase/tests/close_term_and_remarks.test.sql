-- close_term looks at the term being closed; remark caching function is installed with the right privileges. Rolls back.
begin;
do $t$
begin
  assert pg_get_functiondef('public.close_term(uuid,boolean)'::regprocedure) like '%s.term_id = p_term_id%', 'close_term checks scores for this term only';
  assert exists (select 1 from pg_proc where proname = 'set_score_remark' and pronamespace = 'public'::regnamespace), 'set_score_remark installed';
  assert has_function_privilege('authenticated', 'public.set_score_remark(uuid,uuid,uuid,text,text)', 'execute'), 'signed-in users can save remarks';
  assert not has_function_privilege('anon', 'public.set_score_remark(uuid,uuid,uuid,text,text)', 'execute'), 'anonymous users cannot';
  raise notice 'ALL CLOSE TERM AND REMARK TESTS PASSED';
end
$t$;
rollback;
