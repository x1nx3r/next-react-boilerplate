# Demo guide

## Accounts

All demo accounts use the password `password` and belong to tenant/company
`STC` (seed data in `docs/hris/01-domain-model.md` §12).

| Role / account type | Email                        | What to look at                                           |
| ------------------- | ---------------------------- | --------------------------------------------------------- |
| Platform Admin      | `platform@example.com`       | Full platform/identity administration, impersonation      |
| Tenant Admin        | `tenant.admin@example.com`   | Tenant config, roles, org, masters, audit                 |
| HR Admin (HRD)      | `hrd@example.com`            | People, org, documents, onboarding, leave policy, reports |
| Payroll Officer     | `payroll@example.com`        | Payroll periods/runs, calculation, review, payslips       |
| Recruiter           | `recruiter@example.com`      | Vacancies, pipeline, candidates, interviews, offers       |
| Hiring Manager      | `hiring.manager@example.com` | Assigned requisitions, pipeline, scorecards, offer input  |
| Manager             | `manager@example.com`        | Direct reports, approvals, leave/correction, performance  |
| Employee            | `employee@example.com`       | Self-service profile, attendance, leave, payslips         |
| Finance             | `finance@example.com`        | Payroll finance sign-off, payout recording, reports       |
| Attendance Admin    | `attendance@example.com`     | Sites/geofences, shifts/schedules, corrections            |
| Auditor             | `auditor@example.com`        | Read-only audit log, reports and scoped module reads      |
| HR Head             | `hr.head@example.com`        | HRD plus `LEAVE_HR_HEAD` leave approval tier              |

## Suggested walkthrough

1. **Sign in** as `platform@example.com`; `/login` redirects to `/dashboard`.
   The dashboard shows admin totals for users who can read identity users and
   a personal view otherwise.
2. **Identity admin**: open `/admin/users`, `/admin/roles`, `/admin/access`
   and `/admin/audit`. Inspect roles (11 system + tenant custom
   `LEAVE_HR_HEAD`) and the permission matrix on `/admin/roles/[id]`.
3. **People**: as `hrd@example.com`, open `/people`, `/people/new` and
   `/people/[id]` for profile, timeline, documents and onboarding tabs;
   `/organization` has tree, positions and masters tabs.
4. **Attendance & leave**: as `employee@example.com`, use `/me/attendance`
   (today card, check-in/out, history, corrections) and `/me/leave` (quota,
   requests, request form). As `manager@example.com`, review `/approvals`.
5. **Payroll**: as `payroll@example.com`, open `/payroll`, create/calculate a
   run, verify it, then use `finance@example.com` for finance sign-off and
   finalize/payout controls; inspect `/payroll/payslips` and `/me/payslips`.
6. **Hiring**: as `recruiter@example.com`, open `/hiring/vacancies`, publish a
   vacancy, open the public `/careers/STC` portal, apply as a candidate and
   walk the pipeline, interviews/scorecards and offers screens.
7. **Performance**: as `hrd@example.com` or `manager@example.com`, open
   `/performance` and the cycle/assessment screens; `/performance/competency`,
   `/performance/development` and `/performance/career` cover competency and
   career features.
8. **Reporting**: open `/reports` (13 report keys), `/reports/[key]` and
   `/exports`; request an XLSX/HTML export and download it from the export
   center.
9. **Forbidden route**: sign in as a limited role and open an out-of-scope page
   such as `/admin/users`; it redirects to `/403`.
10. **Settings & 2FA**: `/settings/profile`, `/settings/password`,
    `/settings/appearance` (theme + 37 OpenCode palettes + locale) and
    `/settings/security` (TOTP enrollment with QR code and backup codes).

## Notes

- Verification and reset emails go to Mailpit at `http://localhost:8025` when
  the Compose stack runs; without SMTP the link is logged by the app.
- Candidate portal accounts are created through
  `POST /api/v1/public/[tenantCode]/candidate/register`; they hold no HRIS
  permissions.
- The seed is idempotent: `make db-seed` upserts by natural key and does not
  delete existing records.
- See `docs/hris/40-ops-runbook.md` for setup, jobs and backup commands.
