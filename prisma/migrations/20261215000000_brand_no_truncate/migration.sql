-- Five-lens review 2026-12-15, D-086 (replaces the TRUNCATE part of D-061). brand_append_only is FOR EACH ROW, and row
-- triggers do not fire on TRUNCATE, so one statement could empty the event log, the submissions or the rule-set versions.
-- D-061 left TRUNCATE alone "as AuditEvent does"; the template's v1.7.0 core_hardening (audit A-12) has since refused it
-- for AuditEvent. The same guard here, with the same exemptions: a *_test database (test helpers empty every table) unless
-- app.truncate_guard = 'strict', or a session that opts in with SET LOCAL app.allow_truncate = 'on'.
CREATE FUNCTION brand_no_truncate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.allow_truncate', true) = 'on'
     OR (current_database() LIKE '%\_test' AND current_setting('app.truncate_guard', true) IS DISTINCT FROM 'strict') THEN
    RETURN NULL;
  END IF;
  RAISE EXCEPTION '% is append-only: TRUNCATE refused (SET LOCAL app.allow_truncate = ''on'' to override)', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "SubmissionEvent_no_truncate" BEFORE TRUNCATE ON "SubmissionEvent" FOR EACH STATEMENT EXECUTE FUNCTION brand_no_truncate();
CREATE TRIGGER "Submission_no_truncate" BEFORE TRUNCATE ON "Submission" FOR EACH STATEMENT EXECUTE FUNCTION brand_no_truncate();
CREATE TRIGGER "RuleSetVersion_no_truncate" BEFORE TRUNCATE ON "RuleSetVersion" FOR EACH STATEMENT EXECUTE FUNCTION brand_no_truncate();
