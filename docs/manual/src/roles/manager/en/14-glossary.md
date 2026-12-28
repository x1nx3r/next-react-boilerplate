# Manager role glossary {#manager-glossary}

These definitions supplement the shared [Glossary](#glossary) with terms specific to the Manager role and its screens.

::: glossary
Direct report :: An employee with an active PRIMARY reporting assignment whose manager is the signed-in manager's employee record. The seeded Manager has one direct report, `STC-00008` Software Engineer.
Reporting assignment :: A dated link between an employee and a manager. `PRIMARY` assignments resolve the manager of record; only assignments whose effective window covers the current time count.
DIRECT_REPORTS scope :: The default data scope of `HRIS-ROLE-007`. It expands only to employees whose active PRIMARY report manager is the actor's employee record; it never includes the actor, secondary reports, departments or the whole company.
Manager employee record :: The employee row linked to the signed-in user's email inside the tenant. For the demo account it is `STC-00007` Engineering Manager, used by self-service screens.
Masked field :: A field a role cannot read. It renders as `••••` and is named in the alert that lists masked fields for the role.
Masked fields alert :: The read-only banner on a profile or report that names hidden fields, for example **Some fields are masked for your role: …** on the direct report profile.
Approval task :: A pending workflow step assigned to a user. Manager sees only tasks assigned to them; other assignees' tasks are refused with `FORBIDDEN_SCOPE`.
Leave tier :: One step in the `LEAVE_REQUEST` workflow. The seeded definition has a `manager` step followed by an `hrd` step, with self-approval disabled.
Attendance correction :: A request to fix a missing check-in, missing check-out or wrong punch time. Manager can submit an own correction and decide assigned direct-report corrections with `hris.attendance.correction.approve`.
Correction window :: The allowed age of a correction date. The seeded tenant config sets `correction_window_days` to 7 and rejects future dates.
Geofence :: The latitude/longitude radius around a work site used to validate punches. Filled sites seeded with a 150 m radius; the STC HQ site is in Karawang with timezone Asia/Jakarta.
Work-from-home quota :: Monthly WFH allowance governed by `wfh_enabled` and `wfh_monthly_quota_days` (seed: enabled, 4 days).
Published cycle :: A performance cycle visible to managers and employees. Only published cycles appear on My performance and Team reviews; the seeded baseline has none.
Goal weight :: The percentage weight of a performance goal. Weights for a configuration must total 100 or the save returns `WEIGHT_CONFIG_INVALID`.
Manager assessment :: The manager's scored review of a direct report in a performance cycle, submitted during the `IN_PROGRESS` window and audited as `MANAGER_ASSESSMENT_SUBMITTED`.
Peer reviewer :: An employee assigned to provide a 360 review for a subject in a cycle with `enable360`. Manager can assign reviewers when the cycle is active.
Competency gap :: The expected level minus current level for a competency mapped to a position. Incomplete data is flagged instead of producing an invented gap.
Development plan :: A set of growth actions with target dates, optional cycle and competency, owned by self or a direct report. Draft plans move through update, submit, approval and close.
Career readiness :: A descriptive promotion-readiness view (`Ready`, `Not ready`, `Insufficient data`) computed from rating, tenure and open plans; it never triggers a promotion.
Saved view :: A named filter combination on a report. Manager can save private views, apply shared views and edit or delete own views.
Exports out of scope :: Export jobs and downloads require `hris.report.export` (and `hris.export` for sensitive reports) plus the Exports page gate; Manager receives `/403` and a disabled Export control.

:::

Return to the [shared glossary](#glossary) for cross-role terms such as access scope, audit event, permission token, tenant and locale.
