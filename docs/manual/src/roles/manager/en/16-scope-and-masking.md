# Direct reports scope and masking {#manager-scope-masking}

Permissions decide _what_ Manager may do; the `DIRECT_REPORTS` access scope decides _which employees_ the role may touch, and field masking decides which attributes of those employees are readable. This chapter states both rules exactly as implemented in `src/lib/identity/scope.ts`, `src/lib/identity/mask.ts` and the module queries, with the seeded results observed in the live application.

## How the scope resolves {#mgr-scope-resolution}

1. `getActor` builds an `ActorContext` with the user's tenant, effective `scopes`, company ids and permission set. The seeded manager has one effective scope row: `scopeType = DIRECT_REPORTS`, `companyId = STC`, `effectiveFrom = 2024-01-01`, `effectiveTo = null`.
2. `resolveActorEmployeeId` reads the signed-in user's email (`manager@example.com`) and finds the employee in the same tenant whose `persons.personal_email` matches case-insensitively. In the seed that is `STC-00007` Engineering Manager.
3. For every `DIRECT_REPORTS` scope, the scope helper queries `reporting_assignments` with `type = PRIMARY`, `managerEmployeeId = actor employee id`, `effectiveFrom <= now` and (`effectiveTo IS NULL` OR `effectiveTo > now`). The resulting employee ids form the scope branch; the seed produces exactly one id: `STC-00008` Software Engineer.
4. `employeeScopeWhere` combines branches under the actor's tenant id. With no direct reports the branch list is empty and the query fails closed (`id in []`). `SECONDARY` assignments, employees whose assignment is outside its effective window, the manager's own employee row, departments, companies and other tenants are never included by `DIRECT_REPORTS`.
5. `assertEmployeeInScope` and `assertEmployeeAccessible` re-run the same predicate for detail routes, explicit `employeeId` filters and mutation inputs. A record outside the scope throws `FORBIDDEN_SCOPE`, which pages map to `/403`.
6. Self-service pages call `resolveActorEmployeeId` directly instead of applying the scope predicate, because they read the signed-in employee's own record.

## Which records Manager can see {#mgr-scope-included}

::: table {#tbl-manager-scope-surfaces caption="Scope applied to each Manager surface"}

| Surface or query                                    | Scope rule                                                                 | Seeded result / evidence                                                       |
| --------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Dashboard                                           | Own user account summary                                                   | Engineering Manager profile, role and status cards                             |
| People directory (`/people`)                        | `employeeScopeWhere` — active PRIMARY direct reports only                  | 1 row: `STC-00008`                                                             |
| Person detail (`/people/[id]`)                      | `assertEmployeeInScope`; direct reports only; own id excluded              | `STC-00008` 200; any other employee or `STC-00007` 403                         |
| Team attendance days/exceptions/corrections         | `employeeScopeWhere` for lists; explicit `employeeId` must be in scope     | 0 rows seeded; direct report's id accepted, other ids 403                      |
| Correction submission form                          | Own employee (`resolveOwnEmployee`) because no employee selector exists    | Creates a correction for `STC-00007`; own list is `/me/attendance/corrections` |
| Approvals (`/approvals`)                            | Workflow tasks assigned to the actor's user id                             | 0 rows seeded; direct-report leave/correction tasks would appear               |
| Leave balances / leave recap reports                | `employeeScopeWhere`                                                       | Leave balances returns 3 rows for `STC-00008`; leave recap 0 rows              |
| Attendance recap report                             | `employeeScopeWhere`                                                       | 0 rows; no attendance days seeded                                              |
| Employee headcount report                           | `employeeScopeWhere`                                                       | 1 row: 2026-01 ENG ACTIVE FULL_TIME headcount 1                                |
| Employee directory report                           | `employeeScopeWhere` plus per-row manager mask policy                      | 1 row: `STC-00008`; 10 masked fields listed                                    |
| Team reviews, goals and reviews                     | Direct reports in the cycle company                                        | 0 rows seeded; no published cycles                                             |
| Competency gaps page                                | Self plus `employeeScopeWhere` (direct reports)                            | 0 rows seeded                                                                  |
| Development plans page                              | Self plus `employeeScopeWhere` (direct reports)                            | 0 rows seeded; New plan employee selector lists `STC-00007` and `STC-00008`    |
| Career page                                         | Self plus direct-report selector; readiness per selected employee          | Default `STC-00007`; selector includes `STC-00008`                             |
| Payslips list (`/payroll/payslips`)                 | Own employee only when the actor has no company-wide scope                 | 0 rows seeded; team rows are never returned                                    |
| Payslip detail / printable                          | Own employee or company-wide scope; otherwise `FORBIDDEN_SCOPE`            | Direct-report payslip id would redirect `/403`; own id allowed                 |
| My profile / My attendance / My leave / My payslips | Own employee record                                                        | `STC-00007` values and own 2026 leave balances                                 |
| Notifications                                       | Own user id                                                                | 0 rows seeded                                                                  |
| Saved report views                                  | Own private views plus shared views; application re-evaluates viewer scope | 0 rows seeded; Create dialog offers Private only                               |

:::

## Masking groups and Manager visibility {#mgr-masking-groups}

Masking follows the field groups in `src/lib/identity/mask.ts`. A manager who is neither HR nor the subject sees identity fields narrowed to names, plus administrative and assessment fields; contact, family, statutory and bank groups are hidden. On the manager's own self-service record the self context exposes identity, contact and family groups, while statutory and bank remain hidden because the role lacks `hris.statutory.view`.

::: table {#tbl-manager-masking-matrix caption="Field groups and visibility for Manager"}

| Field group                  | Fields                                                                             | Direct report | Self record       | Notes                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------- | ------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| Identity                     | legalName, preferredName, dateOfBirth, gender, photoDocumentId                     | Names only    | Visible           | DOB, gender and photo are masked on direct reports                                       |
| Contact                      | personalEmail, phone, address                                                      | Masked        | Visible           | Requires HR or self context                                                              |
| Family, emergency, education | maritalStatus, dependents, emergencyContact, education                             | Masked        | Visible           | Requires HR or self context                                                              |
| Administrative               | employeeCode, companyId, orgUnitId, positionId, status                             | Visible       | Visible           | Manager and HR context expose these fields                                               |
| Statutory                    | nik, npwp, bpjsKesehatanNo, bpjsTkNo                                               | Masked        | Masked            | Requires `hris.statutory.view`                                                           |
| Bank                         | bankName, bankAccountNumber, bankAccountHolder                                     | Masked        | Masked            | Requires `hris.statutory.view`; NIK and bank account values mask to null even if exposed |
| Payroll                      | baseSalary, salary, allowances, gross, deductions, net                             | Masked        | Masked in profile | Requires `hris.salary.view`; own payslip lines are governed separately by payslip scope  |
| Assessment                   | scores, comments, overallRating, weightedScore, calibratedRating, calibrationNotes | Visible       | Visible           | Allowed by `hris.performance.cycle.read` or assessment tokens held                       |

:::

## Masked fields shown by surface {#mgr-masked-field-lists}

::: table {#tbl-manager-masked-lists caption="Exact masked-field lists on Manager screens"}

| Surface                                 | Alert text and hidden fields                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct report profile                   | **Some fields are masked for your role: Date of birth, Gender, Photo document, Personal email, Phone, Address, Marital status, Dependents, Emergency contact, Education, NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number, Bank name, Bank account number, Bank account holder.** Values render `••••`.                          |
| My profile (self)                       | **Some fields are masked for your role: NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number, Bank name, Bank account number, Bank account holder.** Contact, address, emergency contact and education are visible and editable.                                                                                                     |
| Employee directory report               | **Some fields are masked for your role** / **Values your role cannot read are omitted: Bank Account Holder, Bank Account Number, Bank Name, Base Salary, Bpjs Kesehatan No, Bpjs Tk No, Nik, Npwp, Personal Email, Phone.** Employee Id, Employee Code, Legal Name, Preferred Name, Status, Org Unit, Position and Start Date remain visible. |
| My payslips / Payslips / payslip detail | **Amounts are masked for your role.** or **Payslip amounts are masked for your role.** when a row is masked; masked values render `••••`. Own personal-scope rows are unmasked; team rows are not returned.                                                                                                                                   |
| No masking                              | Attendance administration, My attendance, My leave balances, Notifications, Settings, Career readiness, Team reviews and Development plans show no masked-fields alert in the seeded state.                                                                                                                                                   |

:::

## Search and report filtering under scope {#mgr-scope-search}

The directory search policy derives from the same group rules: manager rows are searchable on **administrative** fields (employee code) and **identity** name fields (legal and preferred name); contact fields such as personal email are not searchable for a manager. In the live directory, searching `Software` returns the direct report; rows outside the scope are never searched. Report filters are applied on top of the scope: passing an out-of-scope `employeeId` to a scoped report or list returns `FORBIDDEN_SCOPE` or an empty result, and unsupported filter keys return `FILTER_NOT_ALLOWED`.

## Scope boundary scenarios {#mgr-scope-boundaries}

::: table {#tbl-manager-scope-boundaries caption="Scope and masking boundary scenarios for Manager"}

| Scenario                                                          | Expected outcome                                                                                           |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Open `/people/<STC-00008 id>`                                     | 200; profile with masked alert and visible name, code, organisation, position and reporting line           |
| Open `/people/<colleague id>` or `/people/<own STC-00007 id>`     | `/403` (`FORBIDDEN_SCOPE`); `DIRECT_REPORTS` excludes non-reports and self                                 |
| Search directory for a colleague's name or email                  | No row returned; scope restricts the query, and contact search is not available for manager rows           |
| Filter attendance days by an in-scope employee id                 | Accepted; returns no rows in the seeded baseline                                                           |
| Filter attendance days by an out-of-scope employee id             | `FORBIDDEN_SCOPE`; the filter input must be an employee in scope                                           |
| Submit correction on `/attendance/corrections`                    | Creates correction for `STC-00007` (own); it appears in `/me/attendance/corrections`, not in the team list |
| Decide a correction assigned to another manager or another tenant | `FORBIDDEN_SCOPE` or `TENANT_SCOPE_VIOLATION` (403) on the decision page or action                         |
| Open a direct report's payslip by id                              | `FORBIDDEN_SCOPE` → `/403`; payslips require own employee or company-wide scope                            |
| Open own payslip by id                                            | Allowed when rows exist; `PAYSLIP_ACCESSED` audit records `own: true`                                      |
| Run `employee.directory` or `leave.balances` report               | Rows limited to `STC-00008`; sensitive columns omitted with masked alert                                   |
| Open reports for payroll, hiring, identity or audit               | Definition permission not held → `/403`                                                                    |
| Submit leave request for self                                     | `/me/leave/new` redirects `/403`; `hris.leave.request` not granted                                         |
| Approve own leave, correction or development plan                 | `SELF_APPROVAL_FORBIDDEN` (403); workflow definitions set `allowSelfApproval: false`                       |
| Change own employee profile on `/me/profile`                      | Allowed for whitelisted self-service fields; statutory and bank fields stay masked                         |
| Change own role, scope or employee record from admin screens      | Administration routes are not reachable; identity tokens absent                                            |

:::

::: callout {type="warning" title="Masking is server-side"}
| Masked values are nulled in the query layer with `maskPersonFields` before a page renders; hiding a field in the browser is not the protection. The masked-fields alert is informational, while the actual values never reach the page payload for hidden fields. |

:::
