# Navigation, permissions and reachable actions {#finance-analyst-pages}

This chapter mirrors the output of
`node scripts/manual/coverage.mjs --role finance-analyst` at base version
`W9.0`: **12 permission tokens granted**, **13 visible navigation items**,
**19 reachable pages** (6 reachable only by direct URL guard, not linked from
the navigation) and **7 permission-gated server actions** out of 102 exported
actions. The navigation is computed from `src/config/navigation.ts` and the
permission registry in `src/lib/identity/permission-registry.ts`.

## Sidebar navigation map {#finance-analyst-navigation}

The sidebar shows only groups and items whose permission condition passes.
For `finance@example.com` the visible groups are **Home**, **Work**,
**Payroll**, **Reports**, **Administration** and **Settings** (the settings
items live in the account menu/settings layout rather than a sidebar group).
The persistent sidebar also shows the product name, the signed-in role label
`Finance`, the language switcher and the account block `Finance Analyst` /
`Finance`.

::: table {#tbl-fin-nav caption="Sidebar navigation items visible to the Finance Analyst"}

| Group          | Item (EN / ID)                    | Href                   | Permission condition                                                     |
| -------------- | --------------------------------- | ---------------------- | ------------------------------------------------------------------------ |
| Home           | Dashboard / Dasbor                | `/dashboard`           | none (unguarded item)                                                    |
| Work           | Notifications / Notifikasi        | `/notifications`       | none (unguarded item)                                                    |
| Payroll        | Periods & runs / Periode & proses | `/payroll`             | `hris.payroll.period.read` OR `hris.payroll.run.read`                    |
| Payroll        | Payslips / Slip gaji              | `/payroll/payslips`    | `hris.payroll.payslip.read`                                              |
| Reports        | Reports / Laporan                 | `/reports`             | `hris.report.view`                                                       |
| Reports        | Exports / Ekspor                  | `/exports`             | (`hris.report.export` OR `hris.audit.read`) AND group `hris.report.view` |
| Administration | Users / Pengguna                  | `/admin/users`         | `hris.identity.user.read`                                                |
| Administration | Roles / Peran                     | `/admin/roles`         | `hris.identity.role.read`                                                |
| Administration | Audit log / Log audit             | `/admin/audit`         | `hris.audit.read`                                                        |
| Settings       | Profile / Profil                  | `/settings/profile`    | none                                                                     |
| Settings       | Password / Kata sandi             | `/settings/password`   | none                                                                     |
| Settings       | Appearance / Tampilan             | `/settings/appearance` | none                                                                     |
| Settings       | Security / Keamanan               | `/settings/security`   | none                                                                     |

:::

The **Work** group shows only **Notifications** because the **Approvals** item
requires one of `hris.leave.approve`, `hris.attendance.correction.approve`,
`hris.developmentplan.approve` or `hris.payroll.run.approve`, none of which the
Finance Analyst holds. The **Payroll** group omits **Adjustments** because it
requires `hris.payroll.adjustment.read` or `hris.payroll.adjust`. The
**Administration** group omits **Access scopes** because it requires
`hris.identity.access.manage`. The **People**, **Me**, **Hiring** and
**Performance** groups are hidden entirely because the role holds none of
their read permissions.

::: figure {#fig-fin-dashboard-annotated src="assets/screenshots/en/desktop/dashboard-annotated.annotated.webp" alt="Annotated Finance Analyst dashboard with numbered boxes around the visible sidebar groups, the four stat cards, the two charts and the recent users table" caption="Visible navigation, dashboard metrics and recent users" width="100%"}
:::

## Permission matrix {#finance-analyst-permission-matrix}

The role grants 12 tokens. The registry contains 100 tokens in total; the
Finance Analyst's 12 are listed first, followed by the tokens whose absence
shapes the role's boundaries.

::: table {#tbl-fin-permissions caption="Permission tokens granted to HRIS-ROLE-009"}

| Token                           | Registry label                                          | Used by                                                                                               |
| ------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `hris.payroll.period.read`      | read payroll periods                                    | `/payroll` periods card; `payroll.period` reads in reports and API                                    |
| `hris.payroll.run.read`         | read runs, items, variance                              | `/payroll` runs card, `/payroll/runs/[id]`, `/reports/payroll.summary`, `/reports/payroll.variance`   |
| `hris.payroll.finance.signoff`  | Finance sign-off on APPROVED step                       | `/payroll/runs/[id]` finance sign-off control; `financeSignOffAction`                                 |
| `hris.payroll.paid`             | record payout                                           | `/payroll/runs/[id]` record payout control; `recordPayoutAction`                                      |
| `hris.payroll.payslip.read`     | read payslips in scope (own/team/company by data scope) | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`; payslip reports and API              |
| `hris.salary.view`              | unmask salary fields                                    | Run totals, payslip gross/net/deductions, payroll summary and variance columns, run variance          |
| `hris.report.view`              | view reports in scope                                   | Reports group and `/reports`, `/reports/[key]`; saved view actions                                    |
| `hris.report.export`            | request report exports                                  | Export buttons on `/reports/[key]` and `/exports`; `requestExportAction`; export download tokens      |
| `hris.audit.read`               | query/export audit events                               | `/admin/audit`, `/reports/audit.events`; `/exports` shows company export jobs; export download tokens |
| `hris.identity.user.read`       | list/read user accounts in scope                        | `/admin/users`, dashboard statistics branch, audit actor filter; `refreshIdentityUsersAction`         |
| `hris.identity.role.read`       | list roles and permission mappings                      | `/admin/roles`, `/admin/roles/[id]`; user list role badges                                            |
| `hris.identity.permission.read` | read the permission catalog                             | Role detail permission labels and the permission catalog read                                         |

:::

::: table {#tbl-fin-missing-permissions caption="Permission tokens that are not held and the boundary they enforce"}

| Token not held                                                                                                       | What its absence blocks                                                                                     |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `hris.payroll.period.manage`                                                                                         | Open period and Close period controls on `/payroll`                                                         |
| `hris.payroll.run.execute`                                                                                           | Create run and Calculate controls                                                                           |
| `hris.payroll.run.verify`                                                                                            | Verify control on a review run                                                                              |
| `hris.payroll.run.approve`                                                                                           | Approve control and the `/approvals` navigation item and page                                               |
| `hris.payroll.finalize`                                                                                              | Finalize control on an approved run                                                                         |
| `hris.payroll.adjustment.read`, `hris.payroll.adjust`                                                                | `/payroll/adjustments`, the run detail adjustments card and the Adjustments navigation item                 |
| `hris.payroll.monthlyvalue.read`                                                                                     | The Monthly value block on `/payroll/runs/[id]`                                                             |
| `hris.export`                                                                                                        | Sensitive report exports (Payroll summary, Payroll variance, Performance rating distribution, Audit events) |
| `hris.report.catalog.manage`                                                                                         | Sharing a saved view (only Private is offered)                                                              |
| `hris.performance.cycle.read`                                                                                        | The `rating` column of Performance rating distribution (masked)                                             |
| `hris.statutory.view`                                                                                                | NIK/NPWP/BPJS/bank columns of Employee directory (also hidden by report view permission)                    |
| `hris.document.read`                                                                                                 | Download document button on payslip detail                                                                  |
| `hris.self.read`                                                                                                     | `/me/profile` and every `/me/*` route, including `/me/payslips` (redirect to `/403`)                        |
| `hris.employee.read`, `hris.org.read`, `hris.attendance.read`, `hris.leave.read`                                     | People, organization, attendance and leave screens and reports                                              |
| `hris.identity.user.manage`, `hris.identity.role.manage`, `hris.identity.access.manage`, `hris.identity.impersonate` | User, role and access management and impersonation                                                          |

:::

## Reachable pages {#finance-analyst-reachable-pages}

The coverage matrix lists 19 reachable pages. Six are not linked from the
navigation and are reachable only through their page guard: `/admin/roles/[id]`,
`/me/payslips`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`, `/payslips/[id]`
and `/reports/[key]`.

::: table {#tbl-fin-pages caption="Reachable pages and guards for the Finance Analyst"}

| Route                    | Guard permission                               | Via         | Seeded state and notes                                                                                                            |
| ------------------------ | ---------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`             | `hris.identity.user.read`                      | nav + guard | Full admin dashboard branch because the role holds `hris.identity.user.read`                                                      |
| `/notifications`         | —                                              | nav         | Empty state (0 seeded notifications)                                                                                              |
| `/payroll`               | `hris.payroll.period.read`                     | nav + guard | Periods and runs cards, both empty; no Open/Create buttons                                                                        |
| `/payroll/payslips`      | `hris.payroll.payslip.read`                    | nav + guard | Empty state; amounts are not masked because the role holds `hris.salary.view`                                                     |
| `/payroll/payslips/[id]` | `hris.payroll.payslip.read`                    | guard       | No seeded payslips; detail route documented in the screen reference                                                               |
| `/payroll/runs/[id]`     | `hris.payroll.run.read`                        | guard       | No seeded runs; workflow controls, population, review and variance documented in the screen reference                             |
| `/payslips/[id]`         | `hris.payroll.payslip.read`                    | guard       | Printable payslip; no seeded payslips                                                                                             |
| `/me/payslips`           | `hris.payroll.payslip.read` + `hris.self.read` | guard       | Coverage reports the first guard token, but the page also requires `hris.self.read`, which is not held, so it redirects to `/403` |
| `/reports`               | `hris.report.view`                             | nav + guard | Six report cards in five module groups                                                                                            |
| `/reports/[key]`         | `hris.report.view`                             | guard       | Six report keys reachable; other keys either 404 or redirect to `/403`                                                            |
| `/exports`               | `hris.report.view`                             | nav + guard | Empty state; request export offers only non-sensitive reports                                                                     |
| `/admin/users`           | `hris.identity.user.read`                      | nav + guard | 12 seeded users; employee code masked on rows except `STC-00009`; Actions column empty for this role                              |
| `/admin/roles`           | `hris.identity.role.read`                      | nav + guard | 12 roles; only **View role** action                                                                                               |
| `/admin/roles/[id]`      | `hris.identity.role.read`                      | guard       | Role detail with permission mapping by module; system roles are read-only                                                         |
| `/admin/audit`           | `hris.audit.read`                              | nav + guard | Empty state (0 seeded audit events); company-scoped read-only trail                                                               |
| `/settings/profile`      | —                                              | nav         | Profile form prefilled with `Finance Analyst` / `finance@example.com`                                                             |
| `/settings/password`     | —                                              | nav         | Change-password card                                                                                                              |
| `/settings/appearance`   | —                                              | nav         | Theme, language and 38 color-theme cards                                                                                          |
| `/settings/security`     | —                                              | nav         | Two-factor authentication card, Disabled at seed                                                                                  |

:::

## Pages reachable by direct URL only {#finance-analyst-direct-pages}

These six routes appear in the coverage matrix but have no navigation item.
They still resolve when typed or linked from inside a screen, subject to their
page guards.

::: table {#tbl-fin-direct-pages caption="Reachable pages that are not linked from the navigation"}

| Route                    | Entry point for the user                                                   | Notes                                                                              |
| ------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `/admin/roles/[id]`      | Role name link and **View role** button on `/admin/roles`                  | Uses the role id (ULID) of the seeded role; system roles show the read-only footer |
| `/payroll/payslips/[id]` | **View** button on a payslip row                                           | Requires `hris.payroll.payslip.read`; writes a `PAYSLIP_ACCESSED` audit event      |
| `/payslips/[id]`         | **Print** button on a payslip row or **Printable view** on the detail page | Standalone printable layout; includes **Back to payslip** and **Print** controls   |
| `/payroll/runs/[id]`     | **View run** button on a run row                                           | Shows the workflow controls permitted for the role and run status                  |
| `/reports/[key]`         | **Open report** card button on `/reports`                                  | Six keys reachable; `employee.directory` redirects to `/403`                       |
| `/me/payslips`           | No link (navigation item hidden behind `hris.self.read`)                   | Redirects to `/403` for the Finance Analyst because `hris.self.read` is not held   |

:::

## Reachable server actions {#finance-analyst-actions}

Coverage scans exported server actions (`"use server"` modules) and reports
the actions whose permission tokens intersect the role's tokens: **7 of 102**.

::: table {#tbl-fin-actions caption="Permission-gated server actions reachable for the Finance Analyst"}

| Action                       | File                              | Permission held                | Trigger and behaviour                                                                                                                                |
| ---------------------------- | --------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `refreshIdentityUsersAction` | `src/lib/identity/actions.ts`     | `hris.identity.user.read`      | **Refresh** button on `/admin/users`; revalidates `/admin/users` and returns `{ ok: true }`                                                          |
| `financeSignOffAction`       | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.finance.signoff` | Confirm dialog on `/payroll/runs/[id]`; records sign-off, increments run version, writes `FINANCE_SIGN_OFF` audit                                    |
| `recordPayoutAction`         | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.paid`            | Payout dialog on `/payroll/runs/[id]`; records payment attempt, pays the run on success, writes `PAYROLL_RUN_PAID` or `PAYROLL_PAYMENT_FAILED` audit |
| `requestExportAction`        | `src/lib/reporting/ui-actions.ts` | `hris.report.export`           | **Request export** dialog on `/exports` or a report page; queues a `ReportExportJob` and revalidates `/exports` and the report                       |
| `createSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | **Save view** dialog on a report page; inserts a private saved view                                                                                  |
| `updateSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | **Edit** on an owned saved view; updates name and visibility (Private for this role)                                                                 |
| `deleteSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | **Delete** on an owned saved view; confirmed with an AlertDialog                                                                                     |

:::

## Session-only and reported-to-the-UI actions {#finance-analyst-session-actions}

Several actions used by the Finance Analyst screens carry no static permission
token in the coverage scan because they rely on the session and on data-level
authorization. They are reachable from the role's screens:

- `createExportDownloadTokenAction` (`src/lib/reporting/ui-actions.ts`) — the
  **Download** button on `/exports`; without a static token in the coverage
  scanner, but `createExportDownloadToken` re-checks the job, tenant, current
  export permissions and company scope, and issues a 300-second signed token.
- `updateProfileAction` (`src/lib/settings/actions.ts`) — **Save profile** on
  `/settings/profile`; updates the authenticated user's name, email, phone and
  job title, and sends a verification email when the email changes.
- `setLocale` (`src/lib/i18n/locale-actions.ts`) — the language selector on
  `/settings/appearance` and the top bar; writes the `locale` cookie.
- `markNotificationReadAction` and `markAllNotificationsReadAction`
  (`src/app/(app)/notifications/actions.ts`) — **Mark read** and **Mark all
  read** on `/notifications`; scoped to the actor's own notifications.
- Better Auth client calls (`authClient.changePassword`,
  `authClient.twoFactor.enable`, `authClient.twoFactor.verifyTotp`,
  `authClient.twoFactor.disable`) — the password and security forms; these call
  the auth route handler rather than a Next.js server action.

## Coverage gaps explained {#finance-analyst-gaps}

The coverage command reports no missing role codes, no missing demo account, no
navigation item without a page route and no unknown permission tokens in
navigation, page guards or actions. The remaining informational gaps are
explained here and require no product change for this role manual:

::: table {#tbl-fin-gaps caption="Coverage gaps reported for the Finance Analyst and their meaning"}

| Coverage gap category                      | Reported items                                                                                                                                                                                                      | Meaning for the Finance Analyst                                                                                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App pages without a permission token       | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security`                                                  | Notifications and settings are session-only self-service; `/approvals` additionally checks `APPROVAL_PERMISSIONS` at runtime and redirects to `/403`; `/me/attendance/corrections` stays hidden behind the Me group/nav guard |
| Server actions without a permission check  | Attendance, employee, hiring, performance and people actions, identity impersonation end, `confirmPasswordAction`, `createExportDownloadTokenAction`, `updateProfileAction`, `setLocale`, notification mark actions | Only the reporting download token, profile update, locale switch and notification mark actions are used by Finance Analyst screens; the rest are unreachable because their pages are forbidden                                |
| Reachable pages not linked from navigation | `/admin/roles/[id]`, `/me/payslips`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`, `/payslips/[id]`, `/reports/[key]`                                                                                             | Five are normal detail routes reached from a list or card; `/me/payslips` resolves to `/403` for this role because it also requires `hris.self.read`                                                                          |

:::

::: callout {type="note" title="Static guard reading for two-token pages"}
`/me/payslips` checks `hris.payroll.payslip.read` first and `hris.self.read`
second. The coverage scanner records only the first token, which is why the
route appears under reachable pages, while the live app redirects to `/403`
for the Finance Analyst. This manual follows the live behaviour and does not
capture `/me/payslips`.
:::
