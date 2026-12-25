-- Distinguish legacy people export jobs from reporting export jobs
ALTER TABLE "report_export_jobs" ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'REPORTING';
