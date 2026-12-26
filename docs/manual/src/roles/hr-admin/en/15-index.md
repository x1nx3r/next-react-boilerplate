# Index and quick reference {#hr-admin-index}

This index maps the manual chapters, reachable routes and key terms to their explanations. Use PDF bookmarks or internal links to jump to the referenced anchors.

## Manual chapters {#hr-admin-index-chapters}

- [HR Admin role overview](#hr-admin-overview) — role facts, capabilities and cannot-do list.
- [Screen and field reference](#hr-admin-screens) — every reachable screen, dialog and field.
- [Pages, actions and permission matrix](#hr-admin-pages-and-actions) — navigation map, 55-token matrix, reachable pages/actions and API audit.
- [Workflows and cross-module handoffs](#hr-admin-workflows) — daily tasks, handoffs, audit and notifications.
- [Troubleshooting, validation and errors](#hr-admin-troubleshooting) — 403/404, validation rules, error codes, empty states and FAQ.
- [HR Admin role glossary](#hr-admin-glossary) — role-specific vocabulary.

## Route index {#hr-admin-index-routes}

::: table {#hr-admin-index-routes-table caption="Route quick index with purpose and capability"}

| Route                                    | Purpose                     | Primary capability                                                  |
| ---------------------------------------- | --------------------------- | ------------------------------------------------------------------- |
| `/dashboard`                             | Personal dashboard fallback | Account summary/settings shortcuts                                  |
| `/people`                                | Employee directory          | Search/filter/list employees                                        |
| `/people/new`                            | New employee                | Create person + employee + employment                               |
| `/people/[id]`                           | Employee profile            | Profile, timeline, documents, onboarding tabs                       |
| `/people/[id]?tab=timeline`              | Employment timeline         | Create/cancel employment events                                     |
| `/people/[id]?tab=documents`             | Employee documents          | Upload/download versioned documents                                 |
| `/people/[id]?tab=onboarding`            | Onboarding checklist        | Generate, complete and waive tasks                                  |
| `/organization`                          | Organisation tree           | Units hierarchy and occupancy                                       |
| `/organization?tab=positions`            | Positions                   | Create/edit/archive positions                                       |
| `/organization?tab=masters`              | Master data                 | Manage master values by type                                        |
| `/attendance`                            | Attendance administration   | Sites (default tab)                                                 |
| `/attendance?tab=shifts`                 | Attendance administration   | Shifts                                                              |
| `/attendance?tab=schedules`              | Attendance administration   | Schedules                                                           |
| `/attendance/days`                       | Attendance days             | Filtered computed days                                              |
| `/attendance/exceptions`                 | Attendance exceptions       | Missing-punch exceptions                                            |
| `/attendance/corrections`                | Attendance corrections      | Submit/list/decide corrections                                      |
| `/corrections/bulk`                      | Bulk corrections            | Dry-run/apply up to 200 rows                                        |
| `/corrections/[correctionId]/decision`   | Correction decision         | Approve/reject/return with comment                                  |
| `/me/profile`                            | My profile                  | Read summary + self-service edits                                   |
| `/me/attendance`                         | My attendance               | Punch, history, quota                                               |
| `/me/attendance/corrections`             | My correction requests      | Submit/track own corrections                                        |
| `/me/leave`                              | My leave                    | Balances, own requests, cancel override                             |
| `/me/payslips`                           | My payslips                 | Own payslip list                                                    |
| `/approvals`                             | Approvals centre            | Pending/completed tasks                                             |
| `/approvals/[id]`                        | Approval detail             | Workflow, request, decision, timeline                               |
| `/notifications`                         | Notifications               | Inbox, unread filter, mark read                                     |
| `/payroll/payslips`                      | Payslips                    | Company-scope payslip list                                          |
| `/payroll/payslips/[id]`                 | Payslip detail              | Summary, deductions, download/print                                 |
| `/payslips/[id]`                         | Printable payslip           | Standalone print view                                               |
| `/performance`                           | Performance cycles          | Cycle list, create/publish/close                                    |
| `/performance/cycles/[id]`               | Cycle detail                | Configuration, progress, reviews, goals                             |
| `/performance/my`                        | My performance              | Own goals, self, peers, result                                      |
| `/performance/team`                      | Team reviews                | Goals, assessments, peer assignments                                |
| `/performance/competency`                | Competency                  | Gaps (default tab)                                                  |
| `/performance/competency?tab=frameworks` | Competency                  | Frameworks and competencies                                         |
| `/performance/competency?tab=mappings`   | Competency                  | Position competency mappings                                        |
| `/performance/development`               | Development plans           | Create/submit/close plans                                           |
| `/performance/career`                    | Career                      | Readiness view and career paths                                     |
| `/reports`                               | Reports catalog             | Accessible report cards                                             |
| `/reports/[key]`                         | Report detail               | Filters, result, saved views, export                                |
| `/exports`                               | Exports                     | Export jobs, status, downloads                                      |
| `/admin/audit`                           | Audit log                   | Read-only audit events                                              |
| `/careers/[tenant]`                      | Public career portal        | Published vacancy list (tenant code, e.g. `STC`)                    |
| `/careers/[tenant]/jobs/[id]`            | Public job detail           | Vacancy description and candidate apply entry                       |
| `/careers/[tenant]/me/profile`           | Candidate profile area      | Candidate profile; HRD session sees candidate-account-required card |
| `/settings/profile`                      | Profile settings            | Account profile                                                     |
| `/settings/password`                     | Password settings           | Change password                                                     |
| `/settings/appearance`                   | Appearance settings         | Theme, language, color theme                                        |
| `/settings/security`                     | Security settings           | Two-factor authentication                                           |

:::

## Permission quick index {#hr-admin-index-permissions}

- People validation tokens — [permission matrix people](#hr-admin-permission-matrix-people).
- Attendance/leave/payroll/work tokens — [permission matrix attendance](#hr-admin-permission-matrix-attendance).
- Performance/report/admin tokens — [permission matrix other](#hr-admin-permission-matrix-other).
- API-only surfaces — [route and API audit](#hr-admin-route-api-audit).
- Missing permissions and 403 routes — [403 table](#hr-admin-403-table) and [cannot-do list](#hr-admin-cannot-do-list).

## Error and state quick index {#hr-admin-index-states}

- Validation rules — [validation rules](#hr-admin-validation-rules).
- Common/auth/workflow errors — [common error codes](#hr-admin-error-codes-common).
- People/organisation errors — [people error codes](#hr-admin-error-codes-people).
- Attendance/leave errors — [attendance error codes](#hr-admin-error-codes-attendance).
- Performance/reporting errors — [performance error codes](#hr-admin-error-codes-performance).
- Empty states — [empty lists and initial states](#hr-admin-troubleshooting-empty-states).
- FAQ — [frequently asked questions](#hr-admin-faq).
- Glossary — [role glossary](#hr-admin-glossary) and [shared glossary](#glossary).
