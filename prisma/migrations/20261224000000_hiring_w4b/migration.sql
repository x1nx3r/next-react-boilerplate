-- W4.B hiring: application conversion link and scorecard versioning
ALTER TABLE "applications" ADD COLUMN "converted_employee_id" TEXT;
ALTER TABLE "scorecards" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX "applications_converted_employee_id_idx" ON "applications"("converted_employee_id");

ALTER TABLE "applications"
  ADD CONSTRAINT "applications_converted_employee_id_fkey"
  FOREIGN KEY ("converted_employee_id") REFERENCES "employees"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
