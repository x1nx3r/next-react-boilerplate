# Reachable pages, navigation and actions {#attendance-admin-pages}

Everything in this chapter is generated from the product sources with
`node scripts/manual/coverage.mjs --role attendance-admin` and verified against
the live seeded app signed in as `attendance@example.com`. Shared navigation
rules are in [Navigation and permission model](#navigation-and-permissions).

## Navigation map {#attendance-admin-navigation}

The sidebar for the Attendance Admin renders five groups and twelve items. A
group appears only when at least one of its items matches a held permission;
item visibility uses any-of semantics on the item's permission list.

::: table {#tbl-adm-nav caption="Navigation map for the Attendance Admin"}

| Group    | Item          | Route                  | Visible when                                                       |
| -------- | ------------- | ---------------------- | ------------------------------------------------------------------ |
| Home     | Dashboard     | `/dashboard`           | — (always visible)                                                 |
| People   | Directory     | `/people`              | `hris.employee.read`                                               |
| People   | Attendance    | `/attendance`          | `hris.attendance.read`                                             |
| Me       | My attendance | `/me/attendance`       | `hris.attendance.read` OR `hris.self.read`                         |
| Me       | My leave      | `/me/leave`            | `hris.leave.read`                                                  |
| Work     | Notifications | `/notifications`       | — (always visible)                                                 |
| Reports  | Reports       | `/reports`             | `hris.report.view`                                                 |
| Reports  | Exports       | `/exports`             | (`hris.report.export` OR `hris.audit.read`) AND `hris.report.view` |
| Settings | Profile       | `/settings/profile`    | — (settings menu, always visible)                                  |
| Settings | Password      | `/settings/password`   | — (settings menu, always visible)                                  |
| Settings | Appearance    | `/settings/appearance` | — (settings menu, always visible)                                  |
| Settings | Security      | `/settings/security`   | — (settings menu, always visible)                                  |

:::

Items that are **not** shown in the sidebar for this role: My profile
(`/me/profile`), My payslips (`/me/payslips`), Approvals (`/approvals`),
Payroll (`/payroll*`), Hiring (`/hiring*`), Performance (`/performance*`),
Organization (`/organization`), and Administration
(`/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit`). No group is
rendered empty.

## Permission matrix {#attendance-admin-permissions}

`HRIS-ROLE-010` grants **10 permission tokens** in the registry
(`src/lib/identity/permission-registry.ts`). The table lists every held token
with its registry module, action, label and the surfaces that check it.

::: table {#tbl-adm-permissions caption="Permission tokens held by the Attendance Admin"}

| Token                              | Module     | Action             | Registry label                                                 | Checked by                                                                                                                     |
| ---------------------------------- | ---------- | ------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `hris.attendance.read`             | attendance | `read`             | read attendance events/days/history in scope                   | `/attendance`, `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`, `/me/attendance`, attendance read APIs |
| `hris.attendance.schedule.manage`  | attendance | `schedule.manage`  | shifts and employee schedules                                  | Shift and schedule dialogs, archive actions, schedules/shifts write APIs                                                       |
| `hris.attendance.site.manage`      | attendance | `site.manage`      | sites and geofences                                            | Site dialog, archive action, geofence write APIs                                                                               |
| `hris.attendance.policy.manage`    | attendance | `policy.manage`    | attendance policy config (late threshold, WFH, photo, offline) | No screen or guarded API in this build (no-op token for this slice)                                                            |
| `hris.attendance.correction.admin` | attendance | `correction.admin` | admin/bulk corrections                                         | `/corrections/bulk`, admin correction for another employee, manual event API                                                   |
| `hris.attendance.event.ingest`     | attendance | `event.ingest`     | device/agent event ingestion (service accounts)                | `POST /api/v1/attendance/events`                                                                                               |
| `hris.employee.read`               | employee   | `read`             | read employee records in scope                                 | `/people`, `/people/[id]`, `employee.directory` report                                                                         |
| `hris.report.view`                 | report     | `view`             | run and save reports in scope                                  | `/reports`, `/reports/[key]`, `/exports`, saved views                                                                          |
| `hris.report.export`               | report     | `export`           | request report exports                                         | `/exports`, `requestExportAction`, export dialog                                                                               |
| `hris.leave.read`                  | leave      | `read`             | read leave requests and balances in scope                      | `/me/leave`, `leave.balances` and `leave.recap` reports                                                                        |

:::

The following tokens are intentionally **not** held, and the surfaces that
depend on them stay hidden or return `/403`:

::: table {#tbl-adm-missing-tokens caption="Relevant tokens not held by the Attendance Admin"}

| Token                                             | Consequence for this role                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------- |
| `hris.attendance.correction.approve`              | Cannot decide corrections; decision route and decision API return 403           |
| `hris.leave.approve`                              | Cannot decide leave; `/approvals` returns 403                                   |
| `hris.leave.request`                              | Cannot submit leave; `/me/leave/new` returns 403, no request button             |
| `hris.leave.override`                             | Cannot cancel or override leave requests                                        |
| `hris.self.read`                                  | Not needed for `/me/attendance` because `hris.attendance.read` satisfies the OR |
| `hris.employee.create` / `.update`                | No New employee button; `/people/new` returns 403                               |
| `hris.statutory.view` / `hris.salary.view`        | Statutory, bank and salary fields stay masked                                   |
| `hris.export`                                     | Sensitive report exports stay disabled                                          |
| `hris.identity.*` / `hris.audit.read`             | Administration group hidden; `/admin/*` returns 403                             |
| `hris.config.manage`                              | Cannot change attendance policy config through `/api/v1/config`                 |
| `hris.org.read`, payroll/hiring/performance reads | Their modules are hidden and direct URLs return 403                             |

:::

## Reachable pages {#attendance-admin-pages-table}

`coverage.mjs` reports **18 reachable pages**: 12 are reachable through the
navigation (and most also pass their page guard) and 6 are reachable only
through their page guard, not linked from the sidebar.

::: table {#tbl-adm-pages caption="Reachable pages for the Attendance Admin"}

| Route                     | Group | Guard permission                   | Via         |
| ------------------------- | ----- | ---------------------------------- | ----------- |
| `/attendance`             | app   | `hris.attendance.read`             | nav + guard |
| `/attendance/corrections` | app   | `hris.attendance.read`             | guard only  |
| `/attendance/days`        | app   | `hris.attendance.read`             | guard only  |
| `/attendance/exceptions`  | app   | `hris.attendance.read`             | guard only  |
| `/corrections/bulk`       | app   | `hris.attendance.correction.admin` | guard only  |
| `/dashboard`              | app   | `hris.identity.user.read`          | nav only    |
| `/exports`                | app   | `hris.report.view`                 | nav + guard |
| `/me/attendance`          | app   | `hris.attendance.read`             | nav + guard |
| `/me/leave`               | app   | `hris.leave.read`                  | nav + guard |
| `/notifications`          | app   | — (session only)                   | nav only    |
| `/people`                 | app   | `hris.employee.read`               | nav + guard |
| `/people/[id]`            | app   | `hris.employee.read`               | guard only  |
| `/reports`                | app   | `hris.report.view`                 | nav + guard |
| `/reports/[key]`          | app   | `hris.report.view`                 | guard only  |
| `/settings/appearance`    | app   | — (session only)                   | nav only    |
| `/settings/password`      | app   | — (session only)                   | nav only    |
| `/settings/profile`       | app   | — (session only)                   | nav only    |
| `/settings/security`      | app   | — (session only)                   | nav only    |

:::

Notes that distinguish the static table from live behavior:

- `/dashboard` has no `hris.identity.user.read` guard redirect; without that
  token it renders the personal profile dashboard variant (name, email, role,
  status, job title, phone, role/status/security cards and settings links)
  instead of the user statistics dashboard.
- `/attendance` uses the `tab` query parameter: `tab=sites` (default),
  `tab=shifts`, `tab=schedules`. All three tabs live on the same route and
  all three are reachable for this role.
- `/attendance/days`, `/attendance/corrections` and `/attendance/exceptions`
  are linked from the `/attendance` header buttons; they are reachable by
  guard even though they are not sidebar items.
- `/corrections/bulk` is linked from the **Bulk corrections** button on
  `/attendance/corrections` when `hris.attendance.correction.admin` is held.
- `/people/[id]` is reached from a directory row link; `/reports/[key]` is
  reached from a report card in the catalog.
- `/settings` redirects to `/settings/profile`; all four settings pages exist
  and are reachable without a permission token because they require only a
  live session.
- The six guard-only pages match the coverage gap
  "Reachable pages not linked from navigation": `/attendance/corrections`,
  `/attendance/days`, `/attendance/exceptions`, `/corrections/bulk`,
  `/people/[id]`, `/reports/[key]`.

## Reachable server actions {#attendance-admin-actions}

`coverage.mjs` scans exported async functions in `"use server"` files and
reports **13 reachable server actions of 102** for this role. Each matched
action checks permission tokens held by `HRIS-ROLE-010`.

::: table {#tbl-adm-actions caption="Reachable server actions for the Attendance Admin"}

| Action                  | File                               | Permission held                   | Screen or trigger                        |
| ----------------------- | ---------------------------------- | --------------------------------- | ---------------------------------------- |
| `createSiteAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`     | Create site dialog                       |
| `updateSiteAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`     | Edit site dialog                         |
| `archiveSiteAction`     | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`     | Archive site confirmation                |
| `createShiftAction`     | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Create shift dialog                      |
| `updateShiftAction`     | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Edit shift dialog                        |
| `archiveShiftAction`    | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Archive shift confirmation               |
| `createScheduleAction`  | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Create schedule dialog                   |
| `updateScheduleAction`  | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Edit schedule dialog                     |
| `archiveScheduleAction` | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Archive schedule confirmation            |
| `requestExportAction`   | `src/lib/reporting/ui-actions.ts`  | `hris.report.export`              | Report detail and Exports export dialogs |
| `createSavedViewAction` | `src/lib/reporting/ui-actions.ts`  | `hris.report.view`                | Save view dialog on a report             |
| `updateSavedViewAction` | `src/lib/reporting/ui-actions.ts`  | `hris.report.view`                | Edit saved view dialog                   |
| `deleteSavedViewAction` | `src/lib/reporting/ui-actions.ts`  | `hris.report.view`                | Delete saved view confirmation           |

:::

### Inline and unguarded actions on reachable screens {#attendance-admin-inline-actions}

The coverage scanner counts exported actions only. Several reachable surfaces
submit through inline server actions declared inside `page.tsx`, or through
session-scoped actions that carry no permission token (reported in the
coverage gaps as "Server actions without a permission check"). They are still
part of the role's reachable behavior:

::: table {#tbl-adm-inline-actions caption="Inline and session-scoped actions reachable by the Attendance Admin"}

| Action                            | Where                                           | Guard                                                 | Used from                                            |
| --------------------------------- | ----------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| `submitCorrection` (inline)       | `src/app/(app)/attendance/corrections/page.tsx` | Calls `createCorrection` (self or `correction.admin`) | Correction request form on `/attendance/corrections` |
| `submitBulk` (inline)             | `src/app/(app)/corrections/bulk/page.tsx`       | Calls `bulkAdminCorrection` (`correction.admin`)      | Bulk corrections form on `/corrections/bulk`         |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`              | `authActionClient` (self only)                        | Correction form on `/me/attendance/corrections`      |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`               | `authActionClient` + export ownership checks          | Download button on `/exports`                        |
| `updateProfileAction`             | `src/lib/settings/actions.ts`                   | `authActionClient` (own profile only)                 | Profile form on `/settings/profile`                  |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`        | `authActionClient` (own notifications)                | **Mark read** on `/notifications`                    |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`        | `authActionClient` (own notifications)                | **Mark all read** on `/notifications`                |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`                | `authActionClient` (session preference)               | Language selector on `/settings/appearance`          |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts`      | `authActionClient`                                    | Password confirmation before 2FA changes             |

:::

::: callout {type="note" title="Why the coverage count is 13"}

Only exported actions whose source contains a permission call for a held
token are counted as "reachable server actions". The inline actions above are
validated by the domain service they call (for example `createCorrection`
checks `hris.attendance.correction.admin` when targeting another employee) and
the session-scoped actions are bounded by the signed-in actor. The full
unfiltered gap list from `coverage.mjs` is reproduced in
[Coverage summary](#attendance-admin-coverage).

:::

## API surface {#attendance-admin-api}

The attendance API mirrors the screens and checks the same permissions close
to the data. Attendance Admin can use the read endpoints, the site/shift/
schedule write endpoints, correction creation, bulk admin corrections, manual
event creation, event ingestion and self check-in/check-out. Correction
decision endpoints require `hris.attendance.correction.approve` and return
403 for this role. Write endpoints accept an idempotency key (header or
`client_request_id`) and replay the original response on a retry with the
same key.

::: table {#tbl-adm-api caption="Attendance API endpoints usable by the Attendance Admin"}

| Method   | Endpoint                                                 | Permission                                 | Notes                                                              |
| -------- | -------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| `GET`    | `/api/v1/attendance/days`                                | `hris.attendance.read`                     | Filters `employeeId`, `from`, `to`, `status`, `limit`, `cursor`    |
| `GET`    | `/api/v1/attendance/days/[employeeId]/[workDate]`        | `hris.attendance.read`                     | One computed day for an accessible employee                        |
| `GET`    | `/api/v1/attendance/events`                              | `hris.attendance.read`                     | Filters `employeeId`, `from`, `to`, `eventType`, `limit`, `cursor` |
| `POST`   | `/api/v1/attendance/events`                              | `hris.attendance.event.ingest`             | Body `events` array; per-item idempotent ingestion                 |
| `POST`   | `/api/v1/attendance/events/manual`                       | `hris.attendance.correction.admin`         | Manual CLOCK_IN/CLOCK_OUT correction for an accessible employee    |
| `GET`    | `/api/v1/attendance/exceptions`                          | `hris.attendance.read`                     | Filters `employeeId`, `workDate`, `status`                         |
| `GET`    | `/api/v1/attendance/corrections`                         | `hris.attendance.read`                     | Filters `employeeId`, `from`, `to`, `status`, `limit`, `cursor`    |
| `POST`   | `/api/v1/attendance/corrections`                         | self or `hris.attendance.correction.admin` | Creates a `PENDING` correction and starts the correction workflow  |
| `GET`    | `/api/v1/attendance/corrections/[correctionId]`          | `hris.attendance.read`                     | One correction in tenant and scope                                 |
| `POST`   | `/api/v1/attendance/corrections/bulk`                    | `hris.attendance.correction.admin`         | Body `reason`, `rows` (max 200), `dryRun`                          |
| `POST`   | `/api/v1/attendance/corrections/[correctionId]/decision` | `hris.attendance.correction.approve`       | Not usable by this role (403)                                      |
| `POST`   | `/api/v1/attendance/check-in`                            | session (own employee)                     | Header/idempotency key required                                    |
| `POST`   | `/api/v1/attendance/check-out`                           | session (own employee)                     | Header/idempotency key required                                    |
| `GET`    | `/api/v1/attendance/geofences`                           | `hris.attendance.read`                     | Lists sites in company scope                                       |
| `POST`   | `/api/v1/attendance/geofences`                           | `hris.attendance.site.manage`              | Creates a work site                                                |
| `GET`    | `/api/v1/attendance/geofences/[siteId]`                  | `hris.attendance.read`                     | One work site                                                      |
| `PATCH`  | `/api/v1/attendance/geofences/[siteId]`                  | `hris.attendance.site.manage`              | Updates a work site                                                |
| `DELETE` | `/api/v1/attendance/geofences/[siteId]`                  | `hris.attendance.site.manage`              | Archives a work site (refused when in use)                         |
| `GET`    | `/api/v1/attendance/shifts`                              | `hris.attendance.read`                     | Filters `companyId`, `active`                                      |
| `POST`   | `/api/v1/attendance/shifts`                              | `hris.attendance.schedule.manage`          | Creates a shift                                                    |
| `GET`    | `/api/v1/attendance/shifts/[shiftId]`                    | `hris.attendance.read`                     | One shift                                                          |
| `PATCH`  | `/api/v1/attendance/shifts/[shiftId]`                    | `hris.attendance.schedule.manage`          | Updates a shift                                                    |
| `DELETE` | `/api/v1/attendance/shifts/[shiftId]`                    | `hris.attendance.schedule.manage`          | Archives a shift (refused when used by an active schedule)         |
| `GET`    | `/api/v1/attendance/schedules`                           | `hris.attendance.read`                     | Filters `employeeId`, `shiftId`, `active`                          |
| `POST`   | `/api/v1/attendance/schedules`                           | `hris.attendance.schedule.manage`          | Creates a schedule                                                 |
| `GET`    | `/api/v1/attendance/schedules/[scheduleId]`              | `hris.attendance.read`                     | One schedule                                                       |
| `PATCH`  | `/api/v1/attendance/schedules/[scheduleId]`              | `hris.attendance.schedule.manage`          | Updates a schedule                                                 |
| `DELETE` | `/api/v1/attendance/schedules/[scheduleId]`              | `hris.attendance.schedule.manage`          | Archives a schedule                                                |

:::

## Coverage summary {#attendance-admin-coverage}

`node scripts/manual/coverage.mjs --role attendance-admin` reports the
following matrix. Every gap listed in the tool output is either explained by
the role boundary or is a product-wide note that is not specific to this
slice.

::: table {#tbl-adm-coverage-summary caption="Coverage matrix summary"}

| Metric                                                | Value                                                                                                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role codes                                            | `HRIS-ROLE-010`                                                                                                                                                    |
| Demo account                                          | `attendance@example.com`                                                                                                                                           |
| Permission tokens granted                             | 10                                                                                                                                                                 |
| Reachable navigation items                            | 12                                                                                                                                                                 |
| Reachable pages                                       | 18 (6 via direct guard, not in nav)                                                                                                                                |
| Reachable server actions                              | 13 of 102                                                                                                                                                          |
| Missing role codes in registry                        | none                                                                                                                                                               |
| Demo account missing from `prisma/seed.ts`            | no                                                                                                                                                                 |
| Nav items without page route (role visible)           | none                                                                                                                                                               |
| Unknown permission tokens in navigation/pages/actions | none                                                                                                                                                               |
| App pages without a permission token                  | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security` |
| Server actions without a permission check             | 16 (see the list below)                                                                                                                                            |
| Reachable pages not linked from navigation            | `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/corrections/bulk`, `/people/[id]`, `/reports/[key]`                                     |

:::

The 16 server actions that carry no permission call inside the scanned source
are product-wide helpers: `src/lib/attendance/me-actions.ts#createCorrectionAction`,
`src/lib/attendance/me-actions.ts#cancelLeaveAction`,
`src/lib/auth/confirm-password-actions.ts#confirmPasswordAction`,
`src/lib/hiring/ui-actions.ts#moveApplicationStageAction`,
`src/lib/i18n/locale-actions.ts#setLocale`,
`src/lib/identity/actions.ts#endMyImpersonationAction`,
`src/lib/people/ui-actions.ts#updateSelfProfileAction`,
`src/lib/people/ui-record-actions.ts#completeOnboardingTaskAction`,
`src/lib/people/ui-record-actions.ts#waiveOnboardingTaskAction`,
`src/lib/people/ui-record-actions.ts#generateOnboardingTasksAction`,
`src/lib/performance/ui-actions.ts#assignPeerReviewersAction`,
`src/lib/performance/ui-actions.ts#computeGapsAction`,
`src/lib/reporting/ui-actions.ts#createExportDownloadTokenAction`,
`src/lib/settings/actions.ts#updateProfileAction`,
`src/app/(app)/notifications/actions.ts#markNotificationReadAction`,
`src/app/(app)/notifications/actions.ts#markAllNotificationsReadAction`.
Only the self-service, settings, locale, notification and export-download
helpers are reachable for this role; the rest belong to modules this role
cannot open (`/hiring`, `/performance`, `/people/new`, administration).

## Out-of-scope and 403 boundaries {#attendance-admin-boundaries}

Direct navigation to a route whose guard token this role does not hold
redirects to `/403` (HTTP 200 with the 403 page). The live seeded app confirmed
these redirects for the role:

::: table {#tbl-adm-out-of-scope caption="Routes outside the Attendance Admin boundary"}

| Route group                | Routes                                                                                                                                                           | Live result                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Approvals                  | `/approvals`, `/approvals/[id]`                                                                                                                                  | `/approvals` → `/403`; unknown id → 404         |
| Correction decision        | `/corrections/[correctionId]/decision`                                                                                                                           | Redirect to `/403` (needs `correction.approve`) |
| Leave self-service request | `/me/leave/new`                                                                                                                                                  | Redirect to `/403` (needs `hris.leave.request`) |
| Own profile/payslips       | `/me/profile`, `/me/payslips`                                                                                                                                    | Redirect to `/403`                              |
| New employee               | `/people/new`                                                                                                                                                    | Redirect to `/403`                              |
| Administration             | `/admin/access`, `/admin/audit`, `/admin/roles`, `/admin/roles/[id]`, `/admin/users`                                                                             | Redirect to `/403`                              |
| Organization               | `/organization`                                                                                                                                                  | Redirect to `/403`                              |
| Payroll                    | `/payroll`, `/payroll/adjustments`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`                                                          | Redirect to `/403`                              |
| Hiring                     | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers`       | Redirect to `/403`                              |
| Performance                | `/performance`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career`, `/performance/cycles/[id]` | Redirect to `/403`                              |

:::

### Coverage-omitted pages that still exist in the app {#attendance-admin-coverage-omitted}

`coverage.mjs` omits pages from the reachable list when they have no guard
permission call in their source and are not sidebar items. Two such pages
matter for this role and are documented here textually; they are **not** in
`screenshots.json`:

- **`/me/attendance/corrections`** — an unguarded app page (session only) that
  renders the self-service correction form and the actor's own correction
  list. It is reachable in the live app and is linked from `/me/attendance`
  via **Correction requests**; the form submits `createCorrectionAction`.
  Because coverage classifies it as an app page without a permission token
  and not in navigation, it is excluded from the screenshot manifest and
  figure set, but it is a real self-service surface.
- **`/settings`** — redirects to `/settings/profile`; listed as an unguarded
  app page by the scanner and not separately reachable as content.
- **`/notifications`** — sidebar item with no permission token; it appears in
  the reachable list through navigation, so it is documented and captured
  normally.
  The remaining unguarded app pages in the scanner output (`/approvals`,
  `/settings/appearance`, `/settings/password`, `/settings/profile`,
  `/settings/security`) are either guarded in live behavior (`/approvals` → 403)
  or are the session-only settings pages that are already in the reachable
  table.
