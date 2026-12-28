-- CreateEnum
CREATE TYPE "ScheduleScopeType" AS ENUM ('EMPLOYEE', 'ORG_UNIT', 'COMPANY');

-- Add scope columns while legacy rows still exist
ALTER TABLE "work_schedules" ADD COLUMN "company_id" TEXT;
ALTER TABLE "work_schedules" ADD COLUMN "scope_type" "ScheduleScopeType";
ALTER TABLE "work_schedules" ALTER COLUMN "employee_id" DROP NOT NULL;

UPDATE "work_schedules" AS s
SET "company_id" = e."company_id"
FROM "employees" AS e
WHERE e."id" = s."employee_id";

-- Collapse legacy per-employee schedules into one company-wide schedule when
-- every employee in the company shares the same shift, work days and active
-- state. Ambiguous companies lose their per-employee rows.
CREATE TEMP TABLE "schedule_company_conversion" AS
SELECT
  s."tenant_id",
  s."company_id",
  (array_agg(s."id" ORDER BY s."id"))[1] AS "keep_id",
  MIN(s."effective_from") AS "effective_from",
  CASE
    WHEN bool_or(s."effective_to" IS NULL) THEN NULL
    ELSE MAX(s."effective_to")
  END AS "effective_to",
  COUNT(
    DISTINCT COALESCE(s."shift_id", '') || '|' ||
    array_to_string(s."work_days", ',') || '|' ||
    s."active"::text
  ) AS "variants"
FROM "work_schedules" AS s
GROUP BY s."tenant_id", s."company_id";

DELETE FROM "work_schedules" AS s
USING "schedule_company_conversion" AS c
WHERE s."tenant_id" = c."tenant_id"
  AND s."company_id" IS NOT DISTINCT FROM c."company_id"
  AND (c."variants" > 1 OR s."id" <> c."keep_id");

UPDATE "work_schedules" AS s
SET
  "scope_type" = 'COMPANY',
  "employee_id" = NULL,
  "effective_from" = c."effective_from",
  "effective_to" = c."effective_to"
FROM "schedule_company_conversion" AS c
WHERE c."variants" = 1
  AND s."id" = c."keep_id";

DROP TABLE "schedule_company_conversion";

ALTER TABLE "work_schedules" ALTER COLUMN "company_id" SET NOT NULL;
ALTER TABLE "work_schedules" ALTER COLUMN "scope_type" SET NOT NULL;

ALTER TABLE "work_schedules"
  ADD CONSTRAINT "work_schedules_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "work_schedules"
  ADD CONSTRAINT "work_schedules_scope_target_check" CHECK (
    ("scope_type" = 'EMPLOYEE' AND "employee_id" IS NOT NULL) OR
    ("scope_type" = 'COMPANY' AND "employee_id" IS NULL) OR
    ("scope_type" = 'ORG_UNIT' AND "employee_id" IS NULL)
  );

CREATE INDEX "work_schedules_company_id_scope_type_effective_from_idx"
  ON "work_schedules"("company_id", "scope_type", "effective_from");

CREATE TABLE "work_schedule_org_units" (
  "schedule_id" TEXT NOT NULL,
  "org_unit_id" TEXT NOT NULL,
  CONSTRAINT "work_schedule_org_units_pkey" PRIMARY KEY ("schedule_id", "org_unit_id")
);

CREATE INDEX "work_schedule_org_units_org_unit_id_idx"
  ON "work_schedule_org_units"("org_unit_id");

ALTER TABLE "work_schedule_org_units"
  ADD CONSTRAINT "work_schedule_org_units_schedule_id_fkey"
  FOREIGN KEY ("schedule_id") REFERENCES "work_schedules"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_schedule_org_units"
  ADD CONSTRAINT "work_schedule_org_units_org_unit_id_fkey"
  FOREIGN KEY ("org_unit_id") REFERENCES "organization_units"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
