-- Add HTML report export format (docs/hris/15-module-reporting §4; 90-pack-deviations D-07)
ALTER TYPE "ExportFormat" ADD VALUE IF NOT EXISTS 'HTML';
