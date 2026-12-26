# Glossary {#glossary}

Shared vocabulary used across every role manual.

::: glossary
Access scope :: The set of records a user may touch (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, `TENANT`, `ASSIGNED`, `GROUP`). Combined with permissions, it determines what a role can see and change.
Approval workflow :: A multi-step review attached to leave, attendance correction, development plan or payroll run.
Attendance correction :: A request to fix a missing or incorrect attendance day, afterwards approved or rejected by an authorised approver.
Audit event :: An immutable record of a sensitive action such as a role change, export or impersonation.
Base version :: The application build a manual documents (printed on the cover and in the page header).
Company :: The legal employer inside a tenant; payroll, attendance and employee records belong to a company.
Demo account :: A seeded account from `prisma/seed.ts`, all using the password `password`, used for screenshots and walkthroughs.
Export job :: An asynchronous request to produce a masked extract of report or HR data.
HRIS :: Human Resource Information System — the application documented by this manual.
Locale :: The interface language, stored in the `locale` cookie (`en` or `id`).
Organisation unit :: A node in the organisation tree (department, division, team) used for reporting and scope.
Permission token :: A `hris.<module>.<action>` string checked by page guards and server actions.
Role :: A named bundle of permission tokens (`HRIS-ROLE-001` … `HRIS-ROLE-011`, plus the tenant-scoped `LEAVE_HR_HEAD`).
Tenant :: A customer boundary that groups companies; access never crosses a tenant unless the role is platform group scoped.
:::
