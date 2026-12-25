-- Snapshot the requesting actor's company scope for export authorization re-checks
ALTER TABLE "report_export_jobs" ADD COLUMN "requested_company_ids" JSONB;
