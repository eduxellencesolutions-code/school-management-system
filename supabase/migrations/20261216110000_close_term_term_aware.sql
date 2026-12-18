-- close_term: the "no scores" warning now looks at the term being closed. Everything else is unchanged.
begin;
CREATE OR REPLACE FUNCTION public.close_term(p_term_id uuid, p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_term record;
  v_org_id uuid;
  v_is_owner boolean;
  v_blockers jsonb := '[]'::jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_unlocked_reports int;
  v_students_no_scores int;
BEGIN
  SELECT id, session_id, organization_id, status INTO v_term
  FROM terms WHERE id = p_term_id FOR UPDATE;

  IF v_term.id IS NULL THEN
    RAISE EXCEPTION 'Term not found';
  END IF;
  IF v_term.status = 'closed' OR v_term.status = 'archived' THEN
    RAISE EXCEPTION 'Term is already closed';
  END IF;

  v_org_id := v_term.organization_id;

  SELECT EXISTS (
    SELECT 1 FROM users WHERE id = auth.uid() AND organization_id = v_org_id AND role IN ('admin','school_admin')
  ) INTO v_is_owner;

  IF NOT v_is_owner AND NOT has_platform_permission(auth.uid(), 'academic.emergency_override') THEN
    RAISE EXCEPTION 'You do not have permission to close this term';
  END IF;

  SELECT count(*) INTO v_unlocked_reports
  FROM reports
  WHERE term_id = p_term_id AND coalesce(locked, false) = false AND coalesce(deleted, false) = false;

  IF v_unlocked_reports > 0 THEN
    v_blockers := v_blockers || jsonb_build_object(
      'code', 'unlocked_reports',
      'message', v_unlocked_reports || ' report(s) for this term are not yet locked/finalized'
    );
  END IF;

  -- Warning: active students in this school with no scores entered in THIS term.
  SELECT count(*) INTO v_students_no_scores
  FROM learners l
  WHERE l.organization_id = v_org_id AND l.is_active = true
    AND NOT EXISTS (
      SELECT 1 FROM scores s
      WHERE s.learner_id = l.id AND s.term_id = p_term_id
    );

  IF v_students_no_scores > 0 THEN
    v_warnings := v_warnings || jsonb_build_object(
      'code', 'students_no_scores',
      'message', v_students_no_scores || ' active student(s) have no scores entered this term'
    );
  END IF;

  IF jsonb_array_length(v_blockers) > 0 AND NOT p_force THEN
    RETURN jsonb_build_object('closed', false, 'blockers', v_blockers, 'warnings', v_warnings);
  END IF;

  UPDATE terms
  SET status = 'closed', is_active = false, closed_at = now(), closed_by = auth.uid()
  WHERE id = p_term_id;

  INSERT INTO audit_logs (user_id, action, table_name, record_id, old_data, new_data)
  VALUES (auth.uid(), 'term_closed', 'terms', p_term_id,
    jsonb_build_object('status', v_term.status),
    jsonb_build_object('status', 'closed', 'forced', p_force, 'blockers_overridden', v_blockers));

  RETURN jsonb_build_object('closed', true, 'blockers', '[]'::jsonb, 'warnings', v_warnings);
END;
$function$;
commit;
