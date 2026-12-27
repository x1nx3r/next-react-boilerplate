# Index and quick reference {#payroll-officer-index}

This chapter is the lookup index for the Payroll Officer manual: a document
map, the route index, every permission token held, an error-code quick index,
the figure index and the screenshot manifest.

## Document map {#payroll-officer-doc-map}

::: table {#tbl-po-docmap caption="Document map"}

| Chapter                                 | Anchor                             | Contents                                                                          |
| --------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------- |
| Role overview                           | `#payroll-officer-overview`        | Role facts, capabilities, cannot-do list, scope                                   |
| Reachable pages and actions             | `#payroll-officer-pages`           | Navigation map, permission matrix, pages, report access, actions, API, coverage   |
| Daily workflows                         | `#payroll-officer-workflows`       | Step-by-step tasks with figures and callouts                                      |
| Troubleshooting                         | `#payroll-officer-troubleshooting` | 403s, empty states, validation, error codes, FAQ                                  |
| Role glossary                           | `#payroll-officer-glossary`        | Role-specific vocabulary                                                          |
| Screen reference                        | `#payroll-officer-screens`         | Field-by-field tour, states and unreachable routes                                |
| Payroll lifecycle and services          | `#payroll-officer-lifecycle`       | State machine, segregation of duties, calculation, payslips, adjustments, exports |
| Index and quick reference               | `#payroll-officer-index`           | This chapter                                                                      |
| Shared: Logging in                      | `#login`                           | Accounts, sign-in, session safety                                                 |
| Shared: Navigation and permission model | `#navigation-and-permissions`      | Sidebar groups, roles, scopes, 403                                                |
| Shared: Common errors                   | `#common-errors`                   | Generic HTTP and form errors                                                      |
| Shared: Glossary                        | `#glossary`                        | Shared vocabulary                                                                 |

:::

## Route index {#payroll-officer-route-index}

::: table {#tbl-po-route-index caption="Route index for reachable pages"}

| Route                    | Guard or behaviour                                                                    | Purpose                                                           |
| ------------------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `/approvals`             | session + any approval permission (`hris.payroll.run.approve` held); `/403` otherwise | Assigned leave/correction tasks (empty for this role)             |
| `/dashboard`             | session; personal fallback                                                            | Personal profile dashboard                                        |
| `/exports`               | `hris.report.view` + export/audit                                                     | Export jobs, request Employee headcount, download ready artifacts |
| `/me/payslips`           | `payslip.read` + live `self.read`                                                     | Redirects to `/403` for this role                                 |
| `/notifications`         | session                                                                               | Own notifications, mark read/all                                  |
| `/payroll`               | `period.read` or `run.read`                                                           | Payroll periods and runs                                          |
| `/payroll/adjustments`   | `adjustment.read` or `adjust`                                                         | Adjustment history and Create adjustment                          |
| `/payroll/payslips`      | `payslip.read`                                                                        | Company payslips list                                             |
| `/payroll/payslips/[id]` | `payslip.read`                                                                        | Payslip detail                                                    |
| `/payroll/runs/[id]`     | `run.read`                                                                            | Run detail, workflow controls, review, variance, monthly value    |
| `/payslips/[id]`         | `payslip.read`                                                                        | Printable payslip                                                 |
| `/reports`               | `report.view`                                                                         | Report catalog (4 visible reports)                                |
| `/reports/[key]`         | `report.view` + definition permission                                                 | Report filters, results, saved views and export                   |
| `/settings`              | session                                                                               | Redirects to `/settings/profile`                                  |
| `/settings/appearance`   | session                                                                               | Theme, language, colour theme                                     |
| `/settings/password`     | session                                                                               | Change own password                                               |
| `/settings/profile`      | session                                                                               | Update own profile                                                |
| `/settings/security`     | session                                                                               | Two-factor authentication                                         |

:::

## Permission token index {#payroll-officer-permission-index}

::: table {#tbl-po-perm-index-1 caption="Permission tokens held (1 of 2)"}

| Token                              | Family  | Registry label                      |
| ---------------------------------- | ------- | ----------------------------------- |
| `hris.payroll.period.read`         | Payroll | read payroll periods                |
| `hris.payroll.period.manage`       | Payroll | open/close payroll periods          |
| `hris.payroll.component.read`      | Payroll | read salary components              |
| `hris.payroll.component.manage`    | Payroll | manage salary components            |
| `hris.payroll.compensation.read`   | Payroll | read compensation records           |
| `hris.payroll.compensation.manage` | Payroll | manage effective-dated compensation |
| `hris.payroll.run.read`            | Payroll | read runs, items, variance          |
| `hris.payroll.run.execute`         | Payroll | create run, calculate               |
| `hris.payroll.run.verify`          | Payroll | verify run                          |
| `hris.payroll.run.approve`         | Payroll | approve run (Payroll Owner tier)    |
| `hris.payroll.finalize`            | Payroll | finalize run (Owner tier)           |

:::

::: table {#tbl-po-perm-index-2 caption="Permission tokens held (2 of 2)"}

| Token                             | Family    | Registry label                                          |
| --------------------------------- | --------- | ------------------------------------------------------- |
| `hris.payroll.paid`               | Payroll   | record payout                                           |
| `hris.payroll.adjust`             | Payroll   | create post-final adjustments                           |
| `hris.payroll.adjustment.read`    | Payroll   | read adjustments                                        |
| `hris.payroll.payslip.read`       | Payroll   | read payslips in scope (own/team/company by data scope) |
| `hris.payroll.monthlyvalue.read`  | Payroll   | read monthly value / total reward                       |
| `hris.payroll.integration.manage` | Payroll   | payroll integration status and retry                    |
| `hris.salary.view`                | Salary    | unmask salary fields                                    |
| `hris.statutory.view`             | Statutory | unmask NIK/NPWP/BPJS/bank fields                        |
| `hris.report.view`                | Report    | view reports in scope                                   |
| `hris.report.export`              | Report    | request report exports                                  |

:::

## Error code index {#payroll-officer-error-index}

::: table {#tbl-po-error-index-1 caption="Error codes (1 of 2)"}

| Code                             | Short meaning and chapter                                 |
| -------------------------------- | --------------------------------------------------------- |
| `CONFLICT_STATE`                 | State conflict or stale version; refresh; chapter 13      |
| `VALIDATION_FAILED`              | Invalid field payload; fix highlighted inputs; chapter 13 |
| `NOT_FOUND`                      | Record or artifact missing; chapter 13                    |
| `FORBIDDEN_SCOPE`                | Permission or scope denied; chapter 11 and 13             |
| `TENANT_SCOPE_VIOLATION`         | Record in another tenant; chapter 13                      |
| `UNAUTHORIZED`                   | Session required; chapter 13                              |
| `INPUT_DATA_MISSING`             | Employee lacks employment/compensation; chapter 13        |
| `FINANCE_APPROVAL_REQUIRED`      | Finalize before finance sign-off; chapter 13              |
| `AMOUNT_MISMATCH`                | Payout amount differs from total net; chapter 13          |
| `SELF_APPROVAL_FORBIDDEN`        | Requester approves/finalizes own run; chapter 16          |
| `SEPARATION_OF_DUTIES_VIOLATION` | Same actor performed conflicting step; chapter 16         |

:::

::: table {#tbl-po-error-index-2 caption="Error codes (2 of 2)"}

| Code                                                                    | Short meaning and chapter                      |
| ----------------------------------------------------------------------- | ---------------------------------------------- |
| `ADJUSTMENT_ALREADY_EXISTS`                                             | Open adjustment for run+employee; chapter 13   |
| `IDEMPOTENCY_CONFLICT`                                                  | Retried key with different payload; chapter 16 |
| `INTERNAL_ERROR`                                                        | Unexpected server error; chapter 13            |
| `REPORT_NOT_FOUND`                                                      | Unknown report key; chapter 13                 |
| `FILTER_NOT_ALLOWED`                                                    | Filter not supported by definition; chapter 13 |
| `RANGE_TOO_LARGE`                                                       | Date range over 366 days; chapter 13           |
| `REPORT_VIEW_CONFLICT`                                                  | Duplicate saved view name; chapter 13          |
| `EXPORT_FORMAT_UNSUPPORTED`                                             | Only CSV and HTML accepted; chapter 13         |
| `EXPORT_NOT_READY`                                                      | Artifact not ready; chapter 13                 |
| `EXPORT_EXPIRED` / `URL_EXPIRED`                                        | Artifact or signed link expired; chapter 13    |
| `errors.emailInUse` / `errors.incorrectPassword` / `errors.invalidCode` | Self-service and 2FA errors; chapter 13        |

:::

## Figure index {#payroll-officer-figure-index}

::: table {#tbl-po-figure-index caption="Figure index"}

| Figure | Anchor                        | Caption                                                                                            |
| ------ | ----------------------------- | -------------------------------------------------------------------------------------------------- |
| 1      | `#fig-po-dashboard`           | Payroll Officer dashboard personal view with profile card (1), contact details (2) and sidebar (3) |
| 2      | `#fig-po-payroll`             | Periods and runs screen with the periods card (1) and runs card (2) on the clean seed              |
| 3      | `#fig-po-mobile-payroll`      | Payroll screen at the mobile viewport (390 × 844)                                                  |
| 4      | `#fig-po-payslips`            | Payslips screen on the clean seed with the empty-state panel (1)                                   |
| 5      | `#fig-po-adjustments`         | Adjustments screen with Create adjustment (1) and empty history (2)                                |
| 6      | `#fig-po-report-summary`      | Payroll summary report with action buttons (1) and supported filters (2)                           |
| 7      | `#fig-po-report-variance`     | Payroll variance report on the empty seeded payroll baseline                                       |
| 8      | `#fig-po-report-rating`       | Performance rating distribution report with the masked Rating field                                |
| 9      | `#fig-po-notifications`       | Notifications page with filters (1) and empty state (2)                                            |
| 10     | `#fig-po-approvals`           | Approvals screen for the Payroll Officer with only leave/correction tasks                          |
| 11     | `#fig-po-exports`             | Exports screen with Request export (1) and empty jobs (2)                                          |
| 12     | `#fig-po-report-mobile`       | Payroll summary report at the mobile viewport (390 × 844)                                          |
| 13     | `#fig-po-settings-profile`    | Profile settings form for payroll@example.com                                                      |
| 14     | `#fig-po-settings-password`   | Password settings form                                                                             |
| 15     | `#fig-po-settings-appearance` | Appearance settings with theme, language and colour theme pickers                                  |
| 16     | `#fig-po-settings-security`   | Security settings with two-factor authentication disabled (1)                                      |

:::

## Screenshot manifest {#payroll-officer-screenshot-manifest}

The manifest declares 25 shots: 15 base shots captured in desktop+mobile and
EN+ID (60 WebP files) and 10 annotated desktop shots captured in EN+ID (20 raw
and 20 annotated WebP files), for **100 committed WebP files** under
`assets/screenshots/<locale>/<viewport>/`. Figures reference the committed
assets, never the ignored capture cache.

::: table {#tbl-po-shots-base caption="Screenshot manifest — base shots"}

| Shot name                   | Path                                       | Viewports       | Locales | Annotations | Referenced as          |
| --------------------------- | ------------------------------------------ | --------------- | ------- | ----------- | ---------------------- |
| `dashboard`                 | `/dashboard`                               | desktop, mobile | en, id  | no          | base assets            |
| `payroll`                   | `/payroll`                                 | desktop, mobile | en, id  | no          | base and mobile figure |
| `payroll-adjustments`       | `/payroll/adjustments`                     | desktop, mobile | en, id  | no          | base assets            |
| `payroll-payslips`          | `/payroll/payslips`                        | desktop, mobile | en, id  | no          | base assets            |
| `reports`                   | `/reports`                                 | desktop, mobile | en, id  | no          | base assets            |
| `report-payroll-summary`    | `/reports/payroll.summary`                 | desktop, mobile | en, id  | no          | mobile figure          |
| `report-payroll-variance`   | `/reports/payroll.variance`                | desktop, mobile | en, id  | no          | figure 7               |
| `report-performance-rating` | `/reports/performance.rating_distribution` | desktop, mobile | en, id  | no          | figure 8               |
| `exports`                   | `/exports`                                 | desktop, mobile | en, id  | no          | base assets            |
| `notifications`             | `/notifications`                           | desktop, mobile | en, id  | no          | base assets            |
| `approvals`                 | `/approvals`                               | desktop, mobile | en, id  | no          | base assets            |
| `settings-profile`          | `/settings/profile`                        | desktop, mobile | en, id  | no          | figure 13              |
| `settings-password`         | `/settings/password`                       | desktop, mobile | en, id  | no          | figure 14              |
| `settings-appearance`       | `/settings/appearance`                     | desktop, mobile | en, id  | no          | figure 15              |
| `settings-security`         | `/settings/security`                       | desktop, mobile | en, id  | no          | base assets            |

:::

::: table {#tbl-po-shots-annotated caption="Screenshot manifest — annotated desktop shots"}

| Shot name                       | Path                       | Viewports | Locales | Annotations | Referenced as |
| ------------------------------- | -------------------------- | --------- | ------- | ----------- | ------------- |
| `dashboard-annotated`           | `/dashboard`               | desktop   | en, id  | 3 boxes     | figure 1      |
| `payroll-annotated`             | `/payroll`                 | desktop   | en, id  | 2 boxes     | figure 2      |
| `payroll-adjustments-annotated` | `/payroll/adjustments`     | desktop   | en, id  | 2 boxes     | figure 5      |
| `payroll-payslips-annotated`    | `/payroll/payslips`        | desktop   | en, id  | 1 box       | figure 4      |
| `reports-annotated`             | `/reports`                 | desktop   | en, id  | 2 boxes     | base asset    |
| `report-summary-annotated`      | `/reports/payroll.summary` | desktop   | en, id  | 2 boxes     | figure 6      |
| `exports-annotated`             | `/exports`                 | desktop   | en, id  | 2 boxes     | figure 11     |
| `notifications-annotated`       | `/notifications`           | desktop   | en, id  | 2 boxes     | figure 9      |
| `approvals-annotated`           | `/approvals`               | desktop   | en, id  | 2 boxes     | figure 10     |
| `settings-security-annotated`   | `/settings/security`       | desktop   | en, id  | 1 box       | figure 16     |

:::
