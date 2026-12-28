# Audit, identity and access reads {#finance-analyst-audit}

The Finance Analyst is a read-only observer of identity and audit data. It
holds `hris.audit.read`, `hris.identity.user.read`,
`hris.identity.role.read` and `hris.identity.permission.read`, which open the
audit log, the users directory, the roles list, the role detail permission
mapping, the Identity access review report and the Audit events report. None of
the manage or impersonate tokens is held.

## Audit log screen {#finance-analyst-audit-screen}

The screen is detailed field by field in
[Audit log](#finance-analyst-screen-audit). Key points for this role:

- `listAuditEvents` requires `hris.audit.read` and resolves the company filter
  from the actor's scopes. `finance@example.com` has a `COMPANY` scope for
  `STC`, so audit rows are filtered to `companyId in [STC company id]`
  (fail-closed when no company ids resolve).
- Filters accepted by the page: `actorUserId`, `action`, `entityType`,
  `entityId`, `from`, `to`, plus `cursor` and `history` for pagination. The
  actor select is populated only because the role also holds
  `hris.identity.user.read`; otherwise it degrades to a free-text input.
- The table returns up to `50` events per page ordered by `occurredAt desc,
id desc`, with a keyset cursor. A cursor that no longer matches produces the
  alert `The pagination cursor expired; showing the first page.` and the first
  page is re-fetched.
- Rows expand in place to show `Reason`, `Request ID`, `IP address`,
  `Sensitive` and the `Before` / `After` JSON snapshots. The page is
  append-only; the role has no edit, delete or export button here.

## Audit events report {#finance-analyst-audit-report}

The `audit.events` report is the tabular counterpart of the audit log. It
requires `hris.audit.read`, is flagged sensitive (so its export is disabled for
this role), and accepts eleven filters (actor user ID, actor, action, entity
type, entity, entity ID, from, to, date from, date to, limit). Columns:
`Audit Event Id`, `Occurred At`, `Action`, `Entity Type`, `Entity Id`,
`Actor User Id`, `Company Id`, `Request Id`, `Sensitive`, `Before`, `After`.
The underlying `auditEventsReport` query applies the same company-scoped audit
filter and accepts `limit` (numeric) to cap rows. Seeded result: 0 rows.

## Audit event catalogue relevant to finance {#finance-analyst-audit-events}

The seeded baseline has zero audit events; the actions below are written by
the Finance Analyst's own screens and by related payroll flows. Every row in
the table except `EXPORT_REQUESTED` carries the run or payslip company id and
therefore appears in the company-scoped `/admin/audit` and Audit events report;
`EXPORT_REQUESTED` is written with `company_id = NULL` and is filtered out of
those screens (see below).

::: table {#tbl-fin-audit-events caption="Audit events relevant to the Finance Analyst"}

| Action                   | Entity type       | Written by                                 | Sensitive | Snapshot summary                                                                                                                                                                                                                                                                |
| ------------------------ | ----------------- | ------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FINANCE_SIGN_OFF`       | `PayrollRun`      | `financeSignOff` / `financeSignOffAction`  | yes       | Before status `APPROVED`; after signer, timestamp and `totalNet`                                                                                                                                                                                                                |
| `PAYROLL_RUN_PAID`       | `PayrollRun`      | `recordPayout` with `SUCCEEDED`            | yes       | Payment attempt ID, reference, amount, total net, payslips updated                                                                                                                                                                                                              |
| `PAYROLL_PAYMENT_FAILED` | `PayrollRun`      | `recordPayout` with `FAILED` or `RETURNED` | yes       | Payment attempt ID, status, reference, amount, optional reason                                                                                                                                                                                                                  |
| `PAYSLIP_ACCESSED`       | `Payslip`         | `getPayslip` on detail or printable view   | yes       | Run ID, employee ID, own flag, masked flag                                                                                                                                                                                                                                      |
| `EXPORT_REQUESTED`       | report export job | `requestExport` / `requestExportAction`    | no        | Report key, format, redacted filter summary (the `q` value becomes `[REDACTED]`); written with `sensitive: definition.sensitive ?? false`, false for the two reports this role can export; `company_id` is NULL for this call, so company-scoped audit queries do not return it |
| `PAYROLL_RUN_FINALIZED`  | `PayrollRun`      | Payroll Officer finalize (not this role)   | yes       | Finalizer, payslip count, gross/net totals — visible to finance in the audit log                                                                                                                                                                                                |

:::

The audit log also shows other tenant events in company scope (identity,
role, employee and export lifecycle actions that carry a non-null company id)
as they occur. Export request audit rows written as `finance@example.com` have
`company_id = NULL`, so they do not appear in `/admin/audit` or
`/reports/audit.events` for this company-scoped role even after the export is
queued; live probes of `POST /api/v1/exports` returned 201 and wrote
`EXPORT_REQUESTED` rows with `sensitive=false` and `company_id = NULL`, while
both audit screens rendered 0 events / 0 rows.

## Users directory {#finance-analyst-users}

`/admin/users` reads `listIdentityUsers(actor, filters)`:

- The permission check is `hris.identity.user.read`. The query resolves
  allowed tenant ids from the actor's scope, filters users in the allowed
  tenant whose scope matches, and returns up to `100` users ordered by
  `createdAt desc`.
- Search matches email or name case-insensitively after trimming; status and
  account type filters use the normalize helper enums (statuses
  `PENDING_ACTIVATION`, `ACTIVE`, `SUSPENDED`, `REVOKED`; 12 account types
  including `FINANCE`).
- Because `listIdentityRoles` is also allowed by `hris.identity.role.read`,
  each user row shows its active role assignments as role-code badges (for
  example `HRIS-ROLE-009`, and `HRIS-ROLE-003` + `LEAVE_HR_HEAD` for the HR
  Head). The tooltip lists role name, start date and optional end date.
- Employee codes are masked by `maskPersonFields`: the actor's own row shows
  `STC-00009`, every other row shows `••••` with the tooltip `Hidden by field
access rules.` because the role is neither HR (`hris.employee.update`) nor
  the row subject nor a manager of the subject.
- No row menu is rendered (`UserRowActions` returns nothing without manage or
  impersonate permissions); the only header action is **Refresh**. No create,
  edit, status, role-assignment or impersonation dialog is reachable.

## Roles and permission catalog {#finance-analyst-roles}

`/admin/roles` and `/admin/roles/[id]` read `listIdentityRoles` and
`getIdentityRole`. The role holds `hris.identity.role.read` and
`hris.identity.permission.read` but not `hris.identity.role.manage`, so:

- the list shows all 12 roles with code, kind, description, permission count
  and user count; the **Create role** button is absent and rows offer only
  **View role**;
- the detail page shows the role summary card and the permissions grouped by
  module with each key and registry label; system roles carry the footer
  `System roles are shared across every tenant and cannot be edited or
deleted.`;
- the Finance role detail (`HRIS-ROLE-009`) lists 12 permissions across
  `AUDIT`, `IDENTITY`, `PAYROLL`, `REPORT` and `SALARY` and `1 users`;
- an unknown role id renders 404; an actor without `hris.identity.role.read`
  would be redirected to `/403`.

The permission catalog read also lets the role detail resolve permission
labels; the catalog has 100 tokens and is not editable from any screen.

## Identity access review report {#finance-analyst-access-review}

The `identity.access_review` report requires `hris.identity.user.read` (and
accepts `hris.identity.user.read` or `hris.audit.read` via `anyPermissions`),
so the Finance Analyst can view it and export it. It returns one row per
identity record type with columns: `Record Type`, `User Id`, `Name`, `Email`,
`Status`, `Account Type`, `Roles`, `Role codes`, `Scopes`, `Scope Types`,
`Company Ids`, `Expiring`, `Expires At`. Filters: `view`, `type`, `kind`,
`company ID`, `expiring within days`, `within days`. At the seeded baseline
the report returns **9 rows** of `USER_WITH_ROLES` records for company users.
The report is not flagged sensitive, so it appears in the `/exports` report
select alongside Employee headcount.

## Workflows and notification boundary {#finance-analyst-workflows-boundary}

::: table {#tbl-fin-workflows caption="Seeded workflow definitions and the Finance Analyst's reach"}

| Workflow type           | Seeded steps                                                                                                  | Finance Analyst reach                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `LEAVE_REQUEST`         | Manager, then HRD (`HRIS-ROLE-003`)                                                                           | None; `/approvals` redirects to `/403`                                                                                                                                                     |
| `ATTENDANCE_CORRECTION` | Manager, then HRD (`HRIS-ROLE-003`)                                                                           | None; no attendance tokens                                                                                                                                                                 |
| `EMPLOYMENT_EVENT`      | HRD (`HRIS-ROLE-003`)                                                                                         | None; no employee tokens                                                                                                                                                                   |
| `PAYROLL_ADJUSTMENT`    | Payroll owner (`HRIS-ROLE-004`, 48 h SLA), then finance (`HRIS-ROLE-009`, 48 h SLA), self-approval disallowed | The role is named as a step approver in the seeded definition, but it holds none of the `APPROVAL_PERMISSIONS` tokens, so no approval task UI is reachable and `/approvals` returns `/403` |
| `DEVELOPMENT_PLAN`      | Manager, then HRD (`HRIS-ROLE-003`)                                                                           | None; no performance or development tokens                                                                                                                                                 |

:::

- **Notifications:** the role can read and mark its own in-app notifications
  (`markNotificationReadAction`, `markAllNotificationsReadAction`). Seeded
  baseline: 0 notification messages. The seeded `payroll.payslip_available`
  template is sent to active users whose email matches a snapshot employee
  when a run is finalized, not to the Finance Analyst account.
- **Events:** finance sign-off writes only the audit event; a successful
  payout enqueues `payroll.payment.recorded`, and request export writes
  `EXPORT_REQUESTED`. The role cannot read the internal job runner endpoint
  (no admin tokens) and does not trigger job processing from the UI.
- **Domain event catalogue consumed by the app:** `payroll.payment.recorded`
  is registered in the event catalogue (`payroll` aggregate); in this build
  the built-in consumer registry registers only the onboarding consumer, so
  the payout event is recorded for dispatch without creating a notification for
  the Finance Analyst.
