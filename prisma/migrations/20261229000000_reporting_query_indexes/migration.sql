-- Reporting query performance: trigram search indexes and covering filter indexes.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "persons_legal_name_trgm_idx"
  ON "persons" USING gin ("legal_name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "persons_preferred_name_trgm_idx"
  ON "persons" USING gin ("preferred_name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "persons_personal_email_trgm_idx"
  ON "persons" USING gin ("personal_email" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "employees_employee_code_trgm_idx"
  ON "employees" USING gin ("employee_code" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "candidates_full_name_trgm_idx"
  ON "candidates" USING gin ("full_name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "candidates_email_trgm_idx"
  ON "candidates" USING gin ("email" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "candidates_phone_trgm_idx"
  ON "candidates" USING gin ("phone" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "audit_events_tenant_id_occurred_at_id_idx"
  ON "audit_events"("tenant_id", "occurred_at", "id");
CREATE INDEX IF NOT EXISTS "leave_requests_tenant_id_created_at_id_idx"
  ON "leave_requests"("tenant_id", "created_at", "id");
CREATE INDEX IF NOT EXISTS "payroll_items_tenant_id_run_id_type_idx"
  ON "payroll_items"("tenant_id", "run_id", "type");
CREATE INDEX IF NOT EXISTS "payroll_items_tenant_id_run_id_employee_id_component_code_idx"
  ON "payroll_items"("tenant_id", "run_id", "employee_id", "component_code");
CREATE INDEX IF NOT EXISTS "payslips_tenant_id_run_id_idx"
  ON "payslips"("tenant_id", "run_id");
CREATE INDEX IF NOT EXISTS "saved_report_views_tenant_id_report_key_updated_at_idx"
  ON "saved_report_views"("tenant_id", "report_key", "updated_at");
