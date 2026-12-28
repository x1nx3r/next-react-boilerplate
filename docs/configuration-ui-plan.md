# Configuration UI plan

## Goal

Every value that affects product behavior should be editable from a guarded
screen, not only from `/api/v1`. The work ships one surface at a time so each
screen has its own permissions, validation, audit trail and tests.

## Principles

- Use domain screens, not one raw JSON key-value editor.
- Gate pages with the read permission and mutations with the manage permission.
- Keep mutations in Server Actions; keep API routes for external callers.
- Show archived records separately and never hard-delete configuration rows.
- Use company overrides only where the config engine already supports them.
- Collect a reason for config writes that need audit context.
- Keep one primary table per screen and put URL state on filters and tabs.
- Add both `en` and `id` messages for every user-facing string.
- Add unit tests for schemas, helpers and actions, plus page-level checks.

## Delivery order

| Step | Surface                                          | Route                                         | Read permission                                        | Manage permission                                           | Status  |
| ---- | ------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------- | ------- |
| 1    | Payroll salary components                        | `/payroll/components`                         | `hris.payroll.component.read`                          | `hris.payroll.component.manage`                             | Done    |
| 2    | Payroll policy settings and compensation records | `/payroll/settings`, `/payroll/compensations` | `hris.config.manage`, `hris.payroll.compensation.read` | `hris.config.manage`, `hris.payroll.compensation.manage`    | Done    |
| 3    | Leave and attendance policy                      | `/leave/types`, `/attendance/settings`        | `hris.leave.read`, `hris.attendance.read`              | `hris.leave.policy.manage`, `hris.attendance.policy.manage` | Done    |
| 4    | Workflow definitions and delegations             | `/admin/workflows`                            | `hris.workflow.config`                                 | `hris.workflow.config`, `hris.workflow.delegate`            | Planned |
| 5    | Hiring configuration                             | `/hiring/settings`                            | `hris.hiring.vacancy.read`                             | `hris.hiring.config.manage`, `hris.hiring.portal.manage`    | Planned |
| 6    | Notification templates                           | `/admin/notification-templates`               | `hris.notification.template.manage`                    | `hris.notification.template.manage`                         | Planned |
| 7    | Onboarding templates                             | `/people/onboarding-templates`                | `hris.onboarding.read`                                 | `hris.onboarding.manage`                                    | Planned |
| 8    | Employee numbering and reporting assignments     | `/admin/numbering`, `/people/assignments`     | `hris.numbering.configure`, `hris.employee.read`       | `hris.numbering.configure`, `hris.assignment.manage`        | Planned |
| 9    | Remaining platform configuration                 | `/admin/configuration`                        | `hris.config.manage`                                   | `hris.config.manage`                                        | Done    |
| 10   | Tenant, company and document type masters        | `/admin/tenants`, `/admin/document-types`     | `hris.config.manage`                                   | `hris.config.manage`                                        | Planned |

## Step details

### 1. Payroll salary components

- List salary components with type, category, PPh 21 flag, default amount and
  status.
- Filter by active/archived status.
- Create and edit components with code, name, type, taxable flag, default
  amount, BPJS category and PPh 21 flag.
- Archive and restore without deleting rows.
- Reuse `upsertSalaryComponent` and `updateSalaryComponent`; add Server Actions
  for the UI and `revalidatePath`.

Acceptance:

- Payroll role with `hris.payroll.component.manage` can create, edit, archive
  and restore components.
- Read-only roles can view the list and cannot mutate it.
- Component codes stay immutable after creation.
- API and UI validation use the same rules.
- `make lint`, unit tests and trial build pass.

### 2. Payroll policy settings and compensation records (folded step 3 into step 2)

- Edit `PAYROLL.proration_method`, `tax_method`, `monthlyization_method`,
  `variance_threshold`, `bpjs_rates`, `ptkp_table`, `ter_table`,
  `payslip_password_policy`, and `payment_enabled`.
- Support tenant default and optional company override with effective date and
  reason; write only keys whose canonical values changed.
- Typed BPJS rate inputs and PTKP table; dynamic TER brackets with overlap
  validation.
- List effective-dated compensation per employee and company; create new
  effective-dated rows with optional allowance rows; keep history append-only.
- Mask base salary and allowances without `hris.salary.view`.
- Link from employee profile and payroll navigation.
- Register `variance_threshold` and `monthlyization_method` with defaults and
  document them in `docs/hris/03-platform.md`.

### 3. Leave and attendance policy

- Leave types: create, edit, archive; quotas, accrual method, carry-forward and
  attachment rules.
- Leave policy keys: approval tiers, carry-forward defaults, backdating.
- Attendance policy keys: late tolerance, photo requirement, geofence radius,
  correction window, WFH toggle and quota, holidays, offline mode and device
  registry.
- Leave balance adjustments in an employee-scoped workflow with reason.

### 4. Workflow definitions and delegations

- List workflow types with active version, step count and last update.
- Structured step editor: order, key, mode, approver source, role/user,
  SLA hours, escalation hours and self-approval rule.
- Delegation list with create and revoke actions.

### 5. Hiring configuration

- Edit sources, default pipeline, public stage labels and offer expiry days.
- Edit reusable document types used during conversion.
- Link to existing offer template management rather than duplicating it.

### 6. Notification templates

- List by code, channel, locale and active state.
- Edit subject/body with placeholder hints and preview from sample variables.
- Guard mandatory templates from accidental deletion.

### 7. Onboarding templates

- List templates by company and employment type.
- Create/edit templates and order tasks with required/conditional flags.
- Archive templates without deleting completed employee tasks.

### 8. Employee numbering and reporting assignments

- Edit active employee code template: prefix, sequence length, yearly reset and
  next sequence.
- List, create and end reporting assignments; provide a change-manager flow
  with effective dates and reason.

### 9. Remaining platform configuration

Group remaining config entries by domain with domain-specific inputs:

- Organization: `max_org_depth`.
- Employment: probation days, contract alert window, working week,
  self-service fields, onboarding activation gate, allowed email domains.
- Performance: rating scale, ten-point scale toggle, default weights,
  calibration and 360 defaults, peer anonymity.
- Documents: max upload size, export retention, reusable document types.
- Notification: email enabled.
- Payroll: `variance_threshold`, `monthlyization_method` if not covered in
  step 2.

Delivered as `/admin/configuration` with domain tabs, tenant/company scope,
typed forms, effective date and reason, changed-key diff writes and audit.

### 10. Tenant, company and document type masters

- Decide whether these stay intentionally seeded-only; if not, add guarded CRUD
  screens with archive semantics.
- Document types require a separate screen for code, name, sensitivity and
  active state.
