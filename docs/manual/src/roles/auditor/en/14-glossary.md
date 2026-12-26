# Auditor glossary {#auditor-glossary}

Role-specific vocabulary for the Auditor manual. Shared definitions such as
access scope, approval workflow, audit event, demo account, export job, locale,
permission token and tenant appear in the [shared glossary](#glossary).

::: glossary
Audit log :: The read-only screen `/admin/audit` that lists append-only audit events for the tenant, supports actor/action/entity/date filters and expands each event's snapshots.
Audit event report :: The report key `audit.events` that exposes filtered audit events as a CSV or HTML export with sensitive payload keys redacted.
Export artifact :: The generated CSV or HTML file stored by a completed `ReportExportJob` and downloaded through a short-lived signed token.
Export job :: A `ReportExportJob` row with status `QUEUED`, `RUNNING`, `DONE`, `FAILED` or `EXPIRED`, listed in `/exports`.
Export retention :: The configured number of hours an export artifact remains downloadable; the seed default is 24 hours.
Signed download token :: An HMAC-signed URL issued by `createExportDownloadTokenAction`, valid for 5 minutes and bound to one export job and user.
Masking :: Field-level hiding driven by the permission groups; columns may be omitted from a report or cells rendered as `••••`.
Field group :: A masking group: `IDENTITY`, `CONTACT`, `FAMILY_EMERGENCY_EDUCATION`, `ADMINISTRATIVE`, `STATUTORY`, `BANK`, `PAYROLL` or `ASSESSMENT`.
Statutory fields :: NIK, NPWP, BPJS Kesehatan number and BPJS Ketenagakerjaan number; require `hris.statutory.view` and stay masked for the Auditor.
Bank fields :: Bank name, account number and account holder; require `hris.statutory.view` and stay masked for the Auditor.
Salary fields :: Gross, net, deductions, base salary and variance amounts; require `hris.salary.view` and stay masked for the Auditor.
Redaction :: Replacement of sensitive snapshot keys with `[REDACTED]` in audit payloads and exports.
Sensitive report :: A report whose definition sets `sensitive: true` or `exportPermission: "hris.export"`; export needs both `hris.report.export` and `hris.export`.
Saved view :: A named filter combination on a report; private views belong to the owner and shared views evaluate the viewer's own scope.
Report catalog :: The 13-entry catalog grouped into People, Attendance & leave, Payroll, Hiring, Performance, Identity and Audit.
Report key :: The stable identifier such as `employee.directory` or `audit.events` used in `/reports/<key>` and export requests.
Idempotency key :: A client request id attached to export and saved-view mutations so retries do not duplicate work.
Request ID :: A server-assigned identifier carried in errors and audit detail for tracing a request.
TENANT scope :: The Auditor default scope allowing reads for the STC company inside the STC tenant only (one seeded company).
Role code :: The system identifier for the role; the Auditor is `HRIS-ROLE-011`.
Seeded employee :: The Auditor demo user is linked to employee `STC-00011` and can read its own unmasked identity, contact and administrative fields.
Masked directory :: The `/people` directory view where colleagues' identity, contact and administrative cells render as `••••`.
Payslip printable view :: The `/payslips/[id]` page that formats a payslip for printing with masked totals for the Auditor.
Correction request :: An own attendance correction submitted from `/me/attendance/corrections` or `/attendance/corrections`; approval belongs to Attendance Admin or a manager.
Access review :: The `identity.access_review` report listing users, roles, scopes, expiring flags and expiry dates for review.
:::

The role-specific terms above complement the shared definitions. Commands,
routes, permission tokens and error codes are written in `code` formatting
throughout the manual so they can be matched against the application and the
API.
