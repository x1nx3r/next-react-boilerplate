# Index {#employee-index}

A compact lookup for the Employee manual. Detailed descriptions live in
[Pages, screens and actions](#employee-pages) and
[Troubleshooting and error reference](#employee-troubleshooting).

## Route index {#employee-route-index}

::: table {#employee-route-index-table caption="Route index for the Employee role"}

| Route                        | Section                                                           | Access outcome                   |
| ---------------------------- | ----------------------------------------------------------------- | -------------------------------- |
| `/dashboard`                 | [Dashboard](#employee-screen-dashboard)                           | Personal dashboard               |
| `/me/profile`                | [My profile](#employee-screen-profile)                            | Own profile + edit whitelist     |
| `/me/attendance`             | [My attendance](#employee-screen-attendance)                      | Punch, history, quota            |
| `/me/attendance/corrections` | [Attendance corrections](#employee-screen-attendance-corrections) | Own corrections                  |
| `/me/leave`                  | [My leave](#employee-screen-leave)                                | Balances, requests, cancel       |
| `/me/leave/new`              | [Request leave](#employee-screen-leave-new)                       | Leave form                       |
| `/me/payslips`               | [My payslips](#employee-screen-payslips)                          | Own payslips                     |
| `/payroll/payslips`          | [My payslips](#employee-screen-payslips)                          | Own payslips                     |
| `/payroll/payslips/[id]`     | [Payslip detail](#employee-screen-payslip-detail)                 | Own detail, others 403           |
| `/payslips/[id]`             | [Payslip detail](#employee-screen-payslip-detail)                 | Own printable, others 403        |
| `/notifications`             | [Notifications](#employee-screen-notifications)                   | Own messages                     |
| `/performance/my`            | [My performance](#employee-screen-performance-my)                 | Goals, self, peers, result       |
| `/performance/competency`    | [Competency](#employee-screen-competency)                         | Gap results only                 |
| `/performance/development`   | [Development plans](#employee-screen-development)                 | Own plans                        |
| `/performance/career`        | [Career](#employee-screen-career)                                 | Descriptive readiness            |
| `/settings`                  | [Settings profile](#employee-screen-settings-profile)             | Redirects to profile             |
| `/settings/profile`          | [Settings profile](#employee-screen-settings-profile)             | Account profile                  |
| `/settings/password`         | [Settings password](#employee-screen-settings-password)           | Change password                  |
| `/settings/appearance`       | [Settings appearance](#employee-screen-settings-appearance)       | Theme, language, palette         |
| `/settings/security`         | [Settings security](#employee-screen-settings-security)           | Two-factor authentication        |
| `/attendance`                | [Attendance admin](#employee-screen-attendance-admin)             | Read-only sites/shifts/schedules |
| `/attendance/days`           | [Attendance admin](#employee-screen-attendance-admin)             | Read-only own days               |
| `/attendance/corrections`    | [Attendance admin](#employee-screen-attendance-admin)             | Legacy correction form           |
| `/attendance/exceptions`     | [Attendance admin](#employee-screen-attendance-admin)             | Read-only own exceptions         |
| `/403`                       | [Out-of-scope routes](#employee-screen-403)                       | Access denied                    |

:::

## Permission token index {#employee-token-index}

::: table {#employee-token-index-table caption="Permission token lookup for HRIS-ROLE-008"}

| Token                              | Matrix entry                                     | Used on                                                                |
| ---------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------- |
| `hris.self.read`                   | [Permission matrix](#employee-permission-matrix) | `/me/profile`, `/me/payslips`                                          |
| `hris.self.update`                 | [Permission matrix](#employee-permission-matrix) | `updateSelfProfileAction`                                              |
| `hris.timeline.read`               | [Permission matrix](#employee-permission-matrix) | Timeline queries (no employee UI route)                                |
| `hris.attendance.read`             | [Permission matrix](#employee-permission-matrix) | `/me/attendance`, `/me/attendance/corrections`, `/attendance/**`       |
| `hris.leave.read`                  | [Permission matrix](#employee-permission-matrix) | `/me/leave`, quota section                                             |
| `hris.leave.request`               | [Permission matrix](#employee-permission-matrix) | `/me/leave/new`, `submitLeaveAction`, `cancelLeaveAction`, attachments |
| `hris.performance.cycle.read`      | [Permission matrix](#employee-permission-matrix) | `/performance/my`, `/performance/career`                               |
| `hris.performance.assessment.self` | [Permission matrix](#employee-permission-matrix) | Self assessment tab/action                                             |
| `hris.performance.assessment.peer` | [Permission matrix](#employee-permission-matrix) | Peer reviews tab/action                                                |
| `hris.competency.gap.read`         | [Permission matrix](#employee-permission-matrix) | `/performance/competency` gaps                                         |
| `hris.developmentplan.manage`      | [Permission matrix](#employee-permission-matrix) | `/performance/development`, plan actions                               |
| `hris.payroll.payslip.read`        | [Permission matrix](#employee-permission-matrix) | `/me/payslips`, `/payroll/payslips`, detail, printable                 |

:::

## Action index {#employee-action-index}

::: table {#employee-action-index-table caption="Server action and endpoint lookup for the Employee role"}

| Action / endpoint                   | Permission or scope                | Section                                      |
| ----------------------------------- | ---------------------------------- | -------------------------------------------- |
| `submitLeaveAction`                 | `hris.leave.request`               | [Static actions](#employee-static-actions)   |
| `submitSelfAssessmentAction`        | `hris.performance.assessment.self` | [Static actions](#employee-static-actions)   |
| `submitPeerAssessmentAction`        | `hris.performance.assessment.peer` | [Static actions](#employee-static-actions)   |
| `createDevelopmentPlanAction`       | `hris.developmentplan.manage`      | [Static actions](#employee-static-actions)   |
| `updateDevelopmentPlanAction`       | `hris.developmentplan.manage`      | [Static actions](#employee-static-actions)   |
| `submitDevelopmentPlanAction`       | `hris.developmentplan.manage`      | [Static actions](#employee-static-actions)   |
| `closeDevelopmentPlanAction`        | `hris.developmentplan.manage`      | [Static actions](#employee-static-actions)   |
| `createCorrectionAction`            | Own scope                          | [Runtime actions](#employee-runtime-actions) |
| `cancelLeaveAction`                 | Own scope + `hris.leave.request`   | [Runtime actions](#employee-runtime-actions) |
| `updateSelfProfileAction`           | `hris.self.update` + whitelist     | [Runtime actions](#employee-runtime-actions) |
| `updateProfileAction`               | Own account (session)              | [Runtime actions](#employee-runtime-actions) |
| `markNotificationReadAction`        | Own notification                   | [Runtime actions](#employee-runtime-actions) |
| `markAllNotificationsReadAction`    | Own notifications                  | [Runtime actions](#employee-runtime-actions) |
| `setLocale`                         | Session                            | [Runtime actions](#employee-runtime-actions) |
| `confirmPasswordAction`             | Session                            | [Runtime actions](#employee-runtime-actions) |
| `POST /api/v1/attendance/check-in`  | Own employee                       | [Runtime actions](#employee-runtime-actions) |
| `POST /api/v1/attendance/check-out` | Own employee                       | [Runtime actions](#employee-runtime-actions) |
| `POST /api/v1/leave/attachments`    | `hris.leave.request`               | [Runtime actions](#employee-runtime-actions) |
| `submitCorrection` (inline)         | Own employee                       | [Runtime actions](#employee-runtime-actions) |

:::

## Error code index {#employee-error-index}

::: table {#employee-error-index-table caption="Error code quick lookup"}

| Code                                                                                                                                                                                                         | Area                | Detailed entry                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- | --------------------------------------------------------------------------------------- |
| `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`, `CAMERA_PERMISSION_REQUIRED`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`, `NO_OPEN_CHECK_IN`, `EMPLOYMENT_INACTIVE`, `CONFLICT_STATE`                           | Punch               | [Punch errors](#employee-error-attendance-punch)                                        |
| `CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`                                                                                                                                                     | Correction          | [Correction errors](#employee-error-correction)                                         |
| `NO_WORKING_DAYS`, `INSUFFICIENT_LEAVE_BALANCE`, `LEAVE_OVERLAP`, `ATTACHMENT_REQUIRED`, `LEAVE_TYPE_INACTIVE`, `LEAVE_TYPE_NOT_ELIGIBLE`, `BACKDATING_NOT_ALLOWED`, `REASON_REQUIRED`, `OVERRIDE_FORBIDDEN` | Leave               | [Leave errors](#employee-error-leave)                                                   |
| `FIELD_RESTRICTED`, `errors.emailInUse`, `validation.*`                                                                                                                                                      | Profile / settings  | [Profile and settings errors](#employee-error-profile-settings)                         |
| `ASSESSMENT_WINDOW_CLOSED`, `SCORE_OUT_OF_RANGE`, `WEIGHT_CONFIG_INVALID`                                                                                                                                    | Performance         | [Performance errors](#employee-error-performance)                                       |
| `DOCUMENT_TYPE_NOT_ALLOWED`, `IDEMPOTENCY_CONFLICT`, `VALIDATION_FAILED`, `NOT_FOUND`, `FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`, `UNAUTHORIZED`                                                           | Shared across areas | [Leave errors](#employee-error-leave), [Punch errors](#employee-error-attendance-punch) |

:::

## Figure index {#employee-figure-index}

::: table {#employee-figure-index-table caption="Figure anchors used in this manual"}

| Figure                                                          | Section                                                           |
| --------------------------------------------------------------- | ----------------------------------------------------------------- |
| [Dashboard](#fig-employee-dashboard-en)                         | [Role overview](#employee-overview)                               |
| [Mobile dashboard](#fig-employee-dashboard-mobile)              | [Dashboard](#employee-screen-dashboard)                           |
| [My profile](#fig-employee-profile-desktop)                     | [My profile](#employee-screen-profile)                            |
| [My attendance desktop](#fig-employee-attendance-desktop)       | [My attendance](#employee-screen-attendance)                      |
| [My attendance mobile](#fig-employee-attendance-mobile)         | [My attendance](#employee-screen-attendance)                      |
| [Corrections mobile](#fig-employee-corrections-mobile)          | [Attendance corrections](#employee-screen-attendance-corrections) |
| [My leave](#fig-employee-leave-desktop)                         | [My leave](#employee-screen-leave)                                |
| [Request leave](#fig-employee-leave-new-desktop)                | [Request leave](#employee-screen-leave-new)                       |
| [My payslips](#fig-employee-payslips-desktop)                   | [My payslips](#employee-screen-payslips)                          |
| [My performance](#fig-employee-performance-desktop)             | [My performance](#employee-screen-performance-my)                 |
| [Competency](#fig-employee-competency-desktop)                  | [Competency](#employee-screen-competency)                         |
| [Development plans](#fig-employee-development-desktop)          | [Development plans](#employee-screen-development)                 |
| [Career](#fig-employee-career-desktop)                          | [Career](#employee-screen-career)                                 |
| [Settings security](#fig-employee-security-desktop)             | [Settings security](#employee-screen-settings-security)           |
| [Attendance admin](#fig-employee-attendance-admin-desktop)      | [Attendance admin](#employee-screen-attendance-admin)             |
| [WFO check-in workflow](#fig-employee-workflow-checkin-en)      | [WFO check-in](#employee-workflow-checkin-wfo)                    |
| [Correction workflow](#fig-employee-workflow-correction-en)     | [Correction workflow](#employee-workflow-correction)              |
| [SICK attachment workflow](#fig-employee-workflow-leave-new-en) | [SICK attachment](#employee-workflow-sick-attachment)             |

:::
