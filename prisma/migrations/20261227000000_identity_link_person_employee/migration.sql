-- HRIS-ENT-005: IdentityLink links the login account to its Person/Employee
-- record. Backfill existing PASSWORD links by matching the login email to the
-- person's personal email inside the same tenant, then enforce the foreign keys.

ALTER TABLE "identity_links"
  ADD COLUMN "person_id" TEXT,
  ADD COLUMN "employee_id" TEXT;

UPDATE "identity_links" AS il
SET "employee_id" = matched."employee_id",
    "person_id" = matched."person_id"
FROM (
  SELECT DISTINCT ON (il2."id")
    il2."id" AS "link_id",
    e."id" AS "employee_id",
    p."id" AS "person_id"
  FROM "identity_links" AS il2
  JOIN "employees" AS e ON e."tenant_id" = il2."tenant_id"
  JOIN "persons" AS p
    ON p."id" = e."person_id"
   AND p."tenant_id" = e."tenant_id"
  WHERE il2."email_snapshot" IS NOT NULL
    AND p."personal_email" IS NOT NULL
    AND lower(p."personal_email") = lower(il2."email_snapshot")
  ORDER BY il2."id", e."created_at" ASC, e."id" ASC
) AS matched
WHERE il."id" = matched."link_id";

CREATE INDEX "identity_links_person_id_idx" ON "identity_links"("person_id");
CREATE INDEX "identity_links_employee_id_idx" ON "identity_links"("employee_id");

ALTER TABLE "identity_links"
  ADD CONSTRAINT "identity_links_person_id_fkey"
  FOREIGN KEY ("person_id") REFERENCES "persons"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "identity_links"
  ADD CONSTRAINT "identity_links_employee_id_fkey"
  FOREIGN KEY ("employee_id") REFERENCES "employees"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
