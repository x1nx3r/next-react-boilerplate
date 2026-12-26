# Auditor index {#auditor-index}

Quick lookup for the Auditor manual. Entries group routes, report keys,
actions, permission tokens, error codes and key concepts with links to the
detailed section.

## Page and route index {#auditor-index-routes}

- **`/admin/audit`** — audit log; see [Audit log screen](#auditor-screen-audit) and [Audit workflow](#auditor-wf-audit-log).
- **`/admin/roles`**, **`/admin/roles/[id]`** — role catalog and detail; see [Identity workflow](#auditor-wf-identity).
- **`/admin/users`** — identity accounts; see [Users fields](#auditor-screen-users).
- **`/admin/access`** — forbidden (403); see [Forbidden routes](#auditor-forbidden-routes).
- **`/approvals`**, **`/approvals/[id]`** — forbidden (403/404).
- **`/attendance`**, **`/attendance/days`**, **`/attendance/corrections`**, **`/attendance/exceptions`** — attendance context; see [Attendance screens](#auditor-screen-attendance).
- **`/dashboard`** — dashboard; see [Dashboard fields](#auditor-screen-dashboard).
- **`/exports`** — export job center; see [Exports fields](#auditor-screen-exports).
- **`/hiring/vacancies`**, **`/hiring/vacancies/[id]`**, **`/hiring/pipeline`**, **`/hiring/candidates`**, **`/hiring/candidates/[id]`**, **`/hiring/interviews`**, **`/hiring/offers`** — hiring reads; see [Hiring screens](#auditor-screen-hiring).
- **`/me/attendance`**, **`/me/attendance/corrections`**, **`/me/leave`**, **`/me/payslips`**, **`/me/profile`** — self-service; see [My attendance fields](#tbl-screen-me-attendance).
- **`/notifications`** — own notifications; see [Notifications fields](#auditor-screen-notifications).
- **`/organization`** — organization tree, positions, master data; see [Organization screen](#auditor-screen-org).
- **`/payroll`**, **`/payroll/runs/[id]`**, **`/payroll/adjustments`**, **`/payroll/payslips`**, **`/payroll/payslips/[id]`**, **`/payslips/[id]`** — payroll reads; see [Payroll screens](#auditor-screen-payroll).
- **`/people`**, **`/people/[id]`** — masked directory and profile; see [Directory workflow](#auditor-wf-directory).
- **`/performance/my`**, **`/performance/competency`**, **`/performance/career`** — performance reads; see [Performance screens](#auditor-screen-performance).
- **`/performance`**, **`/performance/cycles/[id]`**, **`/performance/team`**, **`/performance/development`**, **`/performance/competency?tab=frameworks`**, **`/performance/my?tab=self`** — forbidden (403).
- **`/reports`**, **`/reports/[key]`** — report catalog and detail; see [Report detail fields](#auditor-screen-report-detail).
- **`/settings`** (redirect), **`/settings/profile`**, **`/settings/password`**, **`/settings/appearance`**, **`/settings/security`** — account settings; see [Settings screens](#auditor-screen-settings).

## Report key index {#auditor-index-reports}

- **`audit.events`** — audit export report; [Audit export workflow](#auditor-wf-audit-export).
- **`attendance.recap`** — attendance recap; [Report reference](#auditor-wf-report-reference).
- **`employee.directory`** — masked employee directory report; [Employee directory figure](#fig-auditor-report-directory).
- **`employee.headcount`** — monthly headcount aggregate; [Headcount figure](#fig-auditor-report-headcount).
- **`hiring.candidates`** — candidate list with contact columns; [Report columns](#auditor-screen-report-detail).
- **`hiring.pipeline`** — hiring pipeline counts.
- **`identity.access_review`** — users, roles and scopes; [Identity access review figure](#fig-auditor-report-identity).
- **`leave.balances`** — leave balances; [Leave balances figure](#fig-auditor-report-leave-balances).
- **`leave.recap`** — leave requests recap.
- **`payroll.summary`** — payroll summary with salary columns omitted; [Payroll summary figure](#fig-auditor-report-payroll-summary).
- **`payroll.variance`** — payroll variance with amount columns omitted.
- **`performance.competency_gap`** — competency gap report.
- **`performance.rating_distribution`** — rating distribution report.

## Action and permission index {#auditor-index-actions}

- **`createExportDownloadTokenAction`** — mint 5-minute download token; [Actions](#auditor-action-matrix).
- **`createSavedViewAction`**, **`updateSavedViewAction`**, **`deleteSavedViewAction`** — saved views; [Saved views](#auditor-wf-views).
- **`markNotificationReadAction`**, **`markAllNotificationsReadAction`** — notifications; [Notifications workflow](#auditor-wf-notifications).
- **`refreshIdentityUsersAction`** — refresh Users list; [Identity workflow](#auditor-wf-identity).
- **`requestExportAction`** — queue export job; [Exports workflow](#auditor-wf-exports).
- **`setLocale`** — store `locale` cookie; [Sign in and orient](#auditor-wf-start).
- **`updateProfileAction`** — own profile settings; [Settings workflow](#auditor-wf-settings).
- **`hris.audit.read`** — audit log and exports listing; [Permission tokens](#auditor-permission-tokens).
- **`hris.report.export`** + **`hris.export`** — export and sensitive export; [Report reference](#auditor-wf-report-reference).
- **`hris.statutory.view`**, **`hris.salary.view`** — fields the Auditor does not hold; [Masking troubleshooting](#auditor-ts-masking).

## Error and concept index {#auditor-index-concepts}

- **403 Access denied** — [403 troubleshooting](#auditor-ts-403).
- **`EXPORT_EXPIRED`**, **`EXPORT_NOT_READY`**, **`URL_EXPIRED`** — [Export errors](#tbl-ts-error-codes-2).
- **`FILTER_NOT_ALLOWED`**, **`RANGE_TOO_LARGE`**, **`REPORT_NOT_FOUND`** — [Validation errors](#tbl-ts-error-codes-1).
- **`FORBIDDEN_SCOPE`**, **`TENANT_SCOPE_VIOLATION`** — [Scope troubleshooting](#auditor-ts-403).
- **Masking**, **field group**, **statutory**, **bank**, **salary** — [Glossary](#auditor-glossary) and [Masking](#auditor-ts-masking).
- **Role code `HRIS-ROLE-011`**, **demo account**, **TENANT scope** — [Role facts](#auditor-facts).
- **Audit event**, **export job**, **saved view**, **signed download token** — [Auditor glossary](#auditor-glossary) and [shared glossary](#glossary).
