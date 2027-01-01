-- Parents can no longer read whole report rows (which hold every classmate's scores and remarks).
-- They read their own children's locked per-learner copy (published_learner_results) through the server routes.
-- Run this AFTER the new parent routes are deployed.
begin;

drop policy if exists "parents can view published reports for their linked children" on public.reports;

commit;
