-- FR-143/AC-158/AC-910/BR-005: Person dry-run purge guard and anonymization marker.
ALTER TABLE "persons"
  ADD COLUMN "legal_hold" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "anonymized_at" TIMESTAMP(3);

CREATE INDEX "persons_tenant_id_anonymized_at_idx" ON "persons"("tenant_id", "anonymized_at");
