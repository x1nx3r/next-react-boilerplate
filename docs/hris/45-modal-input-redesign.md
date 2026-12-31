# 45 — Modal Input Redesign Tally & Implementation Plan

- Date: 2026-12-31
- Code checked: local `main` at `b822764`
- Scope: all application dialogs, sheets and alert dialogs under `src/app` and `src/components` (excluding `src/components/ui/*` primitives).
- Threshold: **≥5 field controls**, or a form with **dynamic/repeated rows** that makes the field count grow.
- Method: source audit of every `DialogContent` / `SheetContent` / `AlertDialogContent`, counting inputs, selects, switches, checkboxes, textareas, file fields and repeatable `useFieldArray` blocks. Custom field wrappers (`SelectField`, `PerformanceEmployeePicker`, `InterviewerPicker`, `SiteLocationPicker`) were inspected manually.
- Result: **28 modals flagged**. 40+ smaller confirmation/edit modals remain as modals.

## 1. Design direction

Do not apply one pattern to every modal.

| Form type                                                                   | Pattern                                            | Rule                                                                        |
| --------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------- |
| Ordered creation flow with dependencies                                     | **Wizard**                                         | Use when later choices depend on earlier ones; 3–5 steps; final review step |
| Editing an existing record with independent groups                          | **Full page with tabs or section navigation**      | Supports direct access, deep links, refresh/back, and per-tab validation    |
| Medium cohesive form (5–9 fields)                                           | **Wide modal with sections + 2-column layout**     | No wizard overhead; hide conditional/advanced fields until needed           |
| Repeated rows (pipeline, goals, plan items, allowance rows, workflow steps) | **Repeatable row/card editor**                     | Add/remove rows, per-row validation, sticky summary/totals                  |
| Mapping grids, permission matrices, map picker                              | **Full page or wide modal with dedicated section** | Do not compress into narrow dialogs                                         |
| 1–4 fields                                                                  | **Keep as modal**                                  | Minor layout cleanup only                                                   |

### Interaction rules for all redesigns

1. Every tab or wizard step shows an error indicator/count.
2. Invalid submission moves focus to the first invalid tab/step/field.
3. Wizards include a read-only review step with Edit links back to each step.
4. Page tabs/wizards use URL state (`?tab=`, `?step=`) so refresh and browser Back work.
5. Sticky footer: Back / Continue / Save / Cancel.
6. Dirty-state guard before leaving; disable backdrop close for multi-step forms.
7. Dialogs do not open inside dialogs; replace nested dialogs with inline panels or drawers.
8. Use semantic tokens and existing `Field` / `FieldGroup` / `FieldLabel` / `FieldError` primitives.
9. Preserve existing server actions and Zod schemas where possible; this is a UI architecture change, not an API redesign.
10. Keep all new strings in both `src/messages/en.json` and `src/messages/id.json`; update `tests/unit/ui-hardening-w8d.test.ts` key count and ledger.

## 2. Shared foundation to build first

### 2.1 UI primitives

- `FormPage` / `FormShell` — page header, section body, sticky footer, dirty guard, form error summary.
- `FormSection` — titled card/section with optional description and 1- or 2-column grid.
- `FormTabs` — tab navigation with error badges, keyboard/ARIA tab semantics, URL/query support.
- `FormWizard` — stepper header, step validation, Back/Continue, review step, URL step support.
- `RepeatableRowEditor` — add/remove row cards, row numbering, per-row error summary, optional reorder.
- `FormErrorSummary` — top-of-form summary listing fields/steps with links to focus.
- `FormSheet` (only for edit/detail side panels) — optional alternative to a full page for medium grouped forms.

### 2.2 Existing shared dependencies to reuse

- `react-hook-form` + `@hookform/resolvers/zod` + existing schemas.
- `next-safe-action` hooks and existing `*Action` server actions; do not duplicate server validation.
- `useClientRequestId` / `useTargetedMessage` helpers where already used by a form.
- `translateFieldError` / domain field-error translators; `FormAlert`; `DialogErrorBoundary` may be retired or reused inside page forms where useful.
- `PerformanceEmployeePicker`, `SiteLocationPicker`, `InterviewerPicker`, `FileUploadField`, `ClickableTableRow`.
- Server-side permission checks remain in each action; new pages must also check permission and redirect to `/403` before loading data.
- Next.js 16 routing: read `node_modules/next/dist/docs/` guidance before adding routes; `src/proxy.ts` remains optimistic redirect only.

### 2.3 Cross-cutting work packages

- **P0 — Foundation:** shared primitives above + unit tests (rendering, keyboard, validation/error focus, dirty guard).
- **P1 — Heavy forms:** M-01–M-06 + M-11 (full page/wizard).
- **P2 — Dynamic forms:** M-07–M-14 (wide modal or drawer with row editors / scoring tables).
- **P3 — Medium forms:** M-15–M-28 (wide modal sections, conditional fields, cleanup).
- **P4 — Verification:** i18n ledger, vitest, Playwright/manual checks, docs, accessibility/responsive checks.

## 3. Master tally

| ID   | Modal                      | File                                                       | Field count                                                                          | Proposed pattern                             |
| ---- | -------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------- |
| M-01 | `EditEmployeeDialog`       | `src/components/people/edit-employee-dialog.tsx`           | **24**                                                                               | Full page + tabs                             |
| M-02 | `VacancyDialog`            | `src/components/hiring/vacancy-dialog.tsx`                 | **9 base + 4 × pipeline rows + 4 × scorecard rows** (default 7 stages = ~37+)        | Wizard for create; page tabs for edit        |
| M-03 | `WorkflowDefinitionDialog` | `src/components/admin/workflow-definitions-manager.tsx`    | **3 global + 7 per step** (typically 2 steps ≈ 17+)                                  | Full page + step cards                       |
| M-04 | `SetGoalsDialog`           | `src/components/performance/goals-dialog.tsx`              | **employee + 6 per goal + rating-scale behavioral rows** (default ~12+ for one goal) | Full page / drawer + goal cards              |
| M-05 | `LeaveTypeDialog`          | `src/components/attendance/leave-type-dialog.tsx`          | **13** (including conditional fields + eligibility list)                             | Full page + tabs/sections                    |
| M-06 | `CycleDialog`              | `src/components/performance/cycle-dialog.tsx`              | **10**                                                                               | Wide modal sections (borderline page)        |
| M-07 | `ShiftDialog`              | `src/components/attendance/shift-dialog.tsx`               | **9**                                                                                | Wide modal sections                          |
| M-08 | `SiteDialog`               | `src/components/attendance/site-dialog.tsx`                | **8 + map picker**                                                                   | Wide modal sections + full-width map         |
| M-09 | `ScheduleDialog`           | `src/components/attendance/schedule-dialog.tsx`            | **8 groups** (2 checkbox lists)                                                      | Wide modal sections                          |
| M-10 | `CareerPathDialog`         | `src/components/performance/career-path-dialog.tsx`        | **7 base + 2 × next-role row** (default 9)                                           | Wide modal / drawer + repeatable rows        |
| M-11 | `DevelopmentPlanDialog`    | `src/components/performance/development-dialogs.tsx`       | **2 base + 5 per item + submit** (default 8)                                         | Page wizard (Setup → Items → Review)         |
| M-12 | `AssessmentDialog`         | `src/components/performance/assessment-dialog.tsx`         | **N criteria scores + comments** (`N + 1`)                                           | Wide modal scoring table; page if N large    |
| M-13 | `ScorecardDialog`          | `src/components/hiring/scorecard-dialog.tsx`               | **2N criteria (score + comment) + recommendation + notes**                           | Wide modal scoring table                     |
| M-14 | `CompensationDialog`       | `src/components/payroll/compensation-dialog.tsx`           | **3 base + 2 × allowance row**                                                       | Wide modal + repeatable allowance rows       |
| M-15 | `EventCreateDialog`        | `src/components/people/event-dialogs.tsx`                  | **5–8 depending on event type**                                                      | Wide modal with dynamic sections             |
| M-16 | `CreateUserDialog`         | `src/components/identity/create-user-dialog.tsx`           | **7 groups** (incl. 2 checkbox lists)                                                | Wide modal sections; optional 2-step wizard  |
| M-17 | `SalaryComponentDialog`    | `src/components/payroll/salary-component-dialog.tsx`       | **7**                                                                                | Wide modal sections                          |
| M-18 | `CreateOfferDialog`        | `src/components/hiring/offer-dialogs.tsx`                  | **6**                                                                                | Wide modal sections                          |
| M-19 | `AccessScopeFormDialog`    | `src/components/identity/access-scope-form-dialog.tsx`     | **6**                                                                                | Wide modal sections + conditional fields     |
| M-20 | `MasterDialog`             | `src/components/organization/master-dialog.tsx`            | **6**                                                                                | Wide modal sections                          |
| M-21 | `CompetencyDialog`         | `src/components/performance/competency-dialogs.tsx`        | **6**                                                                                | Wide modal sections                          |
| M-22 | `ScheduleInterviewDialog`  | `src/components/hiring/interview-dialogs.tsx`              | **6**                                                                                | Wide modal sections                          |
| M-23 | `UpdateInterviewDialog`    | `src/components/hiring/interview-dialogs.tsx`              | **5**                                                                                | Wide modal sections                          |
| M-24 | `EmployeeWfhPolicyDialog`  | `src/components/attendance/employee-wfh-policy-dialog.tsx` | **5**                                                                                | Wide modal sections + conditional quota days |
| M-25 | `RoleFormDialog`           | `src/components/identity/role-form-dialog.tsx`             | **4 + permission checklist grid**                                                    | Wide modal + permission grid                 |
| M-26 | `OrgUnitDialog`            | `src/components/organization/org-unit-dialog.tsx`          | **5**                                                                                | Wide modal sections                          |
| M-27 | `AdjustmentDialog`         | `src/components/payroll/adjustment-dialog.tsx`             | **5**                                                                                | Wide modal sections                          |
| M-28 | `MappingDialog`            | `src/components/performance/competency-dialogs.tsx`        | **5**                                                                                | Wide modal sections                          |

## 4. Per-modal details and implementation plans

### M-01 — EditEmployeeDialog

**Fields:** legal name, preferred name, personal email, phone, date of birth, gender, marital status, religion, address line/city/province/postal code, emergency contact name/phone, education school/level/year, NIK, NPWP, BPJS Kesehatan, BPJS Ketenagakerjaan, bank name/account number/holder (24).

**Dependencies**

- Trigger/caller: `src/app/(app)/people/[id]/page.tsx` (Edit button).
- Action: `updateEmployeeProfileAction` in `src/lib/people/ui-actions.ts` (`hris.employee.update`).
- Schema/helpers: `employeeProfileFormSchema`, `buildEmployeeProfilePatch`, `EMPLOYEE_PROFILE_FIELDS`, `GENDER_OPTIONS`, `isGenderOption`, `isMaskedField`, `MASKED_PLACEHOLDER`, `serverErrorMessageKey`, `serverFieldMessageKey` in `src/lib/people/ui-helpers.ts`.
- Data/masking: `EmployeeDetail`, `maskedFields`; server page loads via `getEmployee`.
- Translations: `people.edit`, `people.fields`, `people.genders`, `validation`.
- Tests: `tests/unit/people-profile-page.test.ts`, `people-ui-detail-page.test.ts`, `people-employee.test.ts`, `people-profile-dialogs.test.ts`.

**Proposed redesign:** Full page `/people/[id]/edit` with tabs: **Identity**, **Contact & Family**, **Education**, **Statutory**, **Bank**. Sticky footer with Save/Cancel; error badges on tabs; preserve masked/disabled fields per field group.

**Implementation plan**

1. Export reusable section components or one page-form component from the existing dialog logic; keep `employeeProfileFormSchema` and patch builder unchanged.
2. Add server page `src/app/(app)/people/[id]/edit/page.tsx`; guard `hris.employee.update`, load `getEmployee`, redirect on `NOT_FOUND`/scope errors, pass `initialValues` + `maskedFields`.
3. Add client form with `FormTabs`; split existing field JSX into five sections; preserve `FormAlert` handling and server field error mapping.
4. On success redirect back to `/people/[id]` (or show saved toast + stay); remove/replace `EditEmployeeDialog` trigger with `Button asChild` link to edit page.
5. Update any tests/source guards that look for `EditEmployeeDialog`; add page-level render/error-mapping tests.

### M-02 — VacancyDialog

**Fields:** title, company, headcount, position, org unit, employment type, hiring manager, description, requirements; pipeline rows (key, label, allow skip, terminal) × default 7 stages; scorecard rows (key, label, weight, max score) × N. Cascades org unit → position.

**Dependencies**

- Callers: `src/app/(app)/hiring/vacancies/page.tsx` (create + row edit), `src/app/(app)/hiring/vacancies/[id]/page.tsx` (edit).
- Actions: `createVacancyAction`, `updateVacancyAction` in `src/lib/hiring/ui-actions.ts`; server domain `src/lib/hiring/vacancies.ts`; `filterPositionsByOrgUnit`.
- Schemas/helpers: `vacancyFormSchema`, `buildVacancyPayload`, `buildVacancyUpdatePayload`, `resolveHiringActionError`, `vacancyFormDefaults`, `useClientRequestId`, `useTargetedMessage`, `HiringFormOptions`, `StageOption`.
- Server data: companies, positions, org units, employment types, employees, default pipeline (`listHiring*`).
- Translations: `hiring` (vacancies/form/errors), `validation`; route `/hiring/vacancies/[id]` already exists.
- Tests: `tests/unit/hiring-vacancies.test.ts`; source guards in `tests/unit/ui-hardening-w8d.test.ts`.

**Proposed redesign:** Wizard on `/hiring/vacancies/new`: **1 Basics** (title/company/headcount/employment type), **2 Assignment** (org unit → position cascade + hiring manager), **3 Pipeline** (repeatable stage cards), **4 Scorecard & Review** (criteria cards + read-only summary). Editing uses `/hiring/vacancies/[id]/edit` with tabs using the same section components.

**Implementation plan**

1. Extract form sections from `VacancyDialog` into `vacancy-form-sections.tsx` or equivalent; keep schemas/helpers and server actions.
2. Add `FormWizard`-based client page for create; keep state in one `react-hook-form` instance so Back preserves values; validate step fields before advancing; final step shows summary + errors.
3. Add edit page with `FormTabs` (Details / Assignment / Pipeline / Scorecard); pass `vacancy` + `formOptions` from server queries; default pipeline fetched server-side.
4. Replace create/edit dialog triggers with links to new routes; keep `VacancyDialog` only if a legacy export is still imported during transition, then remove after tests update.
5. Add tests for wizard step validation, org-unit/position filtering/reset, and route creation; preserve existing DB tests for `createVacancy`/`updateVacancy`.

### M-03 — WorkflowDefinitionDialog

**Fields:** require approval switch, scope company select, allow self approval checkbox; per step: key, mode, approver source, role/user (conditional), SLA hours, escalate after hours, escalation role. Steps repeatable.

**Dependencies**

- Caller: `src/app/(app)/admin/workflows/page.tsx` via `WorkflowDefinitionsManager`.
- Action: `saveWorkflowDefinitionAction` in `src/lib/workflow/actions.ts` (`hris.workflow.config`).
- Helpers: `src/components/admin/workflow-definition-helpers.ts` (`formValuesFromDefinition`, `buildWorkflowConfigPayload`, `emptyWorkflowStep`, `workflowFormSchema`, `WORKFLOW_STEP_MODES`, `WORKFLOW_APPROVER_SOURCES`).
- Data: rows + companies/users/roles passed from admin page.
- Translations: `admin.workflows`, `approvals`, `validation`.

**Proposed redesign:** Full page `/admin/workflows/[type]`: **General** section (approval required, scope company, self-approval) + **Approval Steps** repeatable step cards. Each step card shows key/mode/source plus conditional role/user and escalation controls; add/remove step.

**Implementation plan**

1. Move form logic from `WorkflowDefinitionsManager` dialog into a client page component; `WorkflowDefinitionsManager` becomes a link/list to detail pages (or card link to edit page).
2. Add server page for `/admin/workflows/[type]` guarded by `hris.workflow.config` and load current definition/config + companies/users/roles.
3. Render global `FormSection`, then `RepeatableRowEditor` for steps; live summary of selected approver in card header.
4. Preserve existing `saveWorkflowDefinitionAction` payload and revalidate paths; replace dialog trigger with link.
5. Add tests for route guards, conditional role/user fields and step add/remove/validation.

### M-04 — SetGoalsDialog

**Fields:** employee picker; per goal: title, weight, target value, unit, measurement method, description, plus behavioral textareas for each rating level (rating scale configurable; default 5 → 2+ fields per goal); add/remove goals.

**Dependencies**

- Callers: `src/components/performance/team-roster-row.tsx` and `src/app/(app)/performance/team/page.tsx`.
- Actions: `setGoalsAction` (`hris.performance.goal.manage`), `changeGoalTargetAction`; `src/lib/performance/ui-actions.ts`.
- Schemas/helpers: `setGoalsFormSchemaFor`, `buildGoalActionPayload`, `sumWeights`, `parseRequiredNumberInput`, `useClientRequestId`; `PerformanceEmployeePicker`; `performance` translations.
- Types: `EmployeeOption`, `GoalView`; cycle/ratingScale come from performance cycle page/server.

**Proposed redesign:** Full page or large drawer `/performance/team/goals` (route TBD based on navigation). Employee header/picker; repeatable **goal cards** with sections: Goal details, Measurement, Behavioral anchors (collapsible per rating level); sticky total weight indicator and validation summary.

**Implementation plan**

1. Build `GoalCard` section from existing goal fieldset; use `RepeatableRowEditor` or draggable cards; move behavioral anchors into collapsible section to shorten default view.
2. Add page/drawer entry from team roster “Set goals” action; keep cycle context and fixed employee support.
3. Validate weight total and per-goal schema on submit; show error badges per goal card; preserve `setGoalsAction`.
4. Update tests/source guards for `SetGoalsDialog` usage; add interaction tests for add/remove goal, total weight, nested behavioral fields.

### M-05 — LeaveTypeDialog

**Fields:** code, name, unit, accrual method, annual quota, carry-forward cap, expiry %/expiry date/attachment threshold (conditional), paid, requires attachment, payroll impact, eligible employment types checklist (13+ controls).

**Dependencies**

- Caller: `src/app/(app)/leave/types/page.tsx`.
- Actions: `createLeaveTypeAction`, `updateLeaveTypeAction` (`hris.leave.policy.manage`) in `src/lib/attendance/ui-actions.ts`.
- Schema/helpers: `leaveTypeFormSchema`, `resolveAttendanceActionError`, `LEAVE_TYPE_UNITS`, `LEAVE_TYPE_ACCRUAL_METHODS`, `generateClientRequestId`, `translateAttendanceFieldError`.
- Data: `employmentTypes` passed from page; `LeaveTypeView`.
- Translations: `attendance.leaveTypes`, `attendance`, `validation`.

**Proposed redesign:** Full page or large tabbed modal: **General** (code, name, unit, paid, payroll impact), **Accrual & Quota** (accrual, quota, carry-forward, expiry conditional fields), **Attachments & Eligibility** (attachment switches/threshold + employment-type checklist). Conditional expiry section appears only for carry-forward/expiry-enabled types.

**Implementation plan**

1. Split existing form into three section components; keep schema/action unchanged.
2. Add page route or wide tabbed form controlled by `?tab=`; provide create/edit links from `/leave/types`; preserve archive/status actions.
3. Add error badges per tab; keep field error mapping; collapse eligibility list behind searchable/scrollable checklist if long.
4. Update tests for leave-type create/update and source checks; verify i18n keys.

### M-06 — CycleDialog

**Fields:** name, company, period start/end, frequency, rating scale, KPI weight, competency weight, enable 360, enable calibration (10).

**Dependencies**

- Callers: `src/app/(app)/performance/page.tsx`, `src/app/(app)/performance/cycles/[id]/page.tsx`.
- Actions: `createCycleAction`, `updateCycleAction` (`hris.performance.cycle.manage`).
- Schema/helpers: `cycleFormSchema`, `buildCycleActionPayload`, `buildCycleUpdateActionPayload`, `cycleFormDefaults`, `sumWeights`, `useClientRequestId`.
- Translations: `performance`, `validation`.

**Proposed redesign:** Wide modal (max-w-2xl/3xl) with two sections: **Schedule & Scope** and **Scoring & Calibration**; weights side by side with live sum validation; switches grouped. If more settings appear later, promote to page.

**Implementation plan:** Split current fields into `FormSection`s, add visible weight total + validation hint, reset conditional state on open; preserve action callbacks. Add tests for weight sum error/focus. No new route needed.

### M-07 — ShiftDialog

**Fields:** code, name, company, start/end time, crosses midnight, break minutes, late tolerance, active (9).

**Dependencies:** caller attendance admin page; actions `createShiftAction`/`updateShiftAction` (`hris.attendance.schedule.manage`); schema `shiftFormSchema`; helpers `minutesToTime`, `parseRequiredNumber`, `translateAttendanceFieldError`; translations `attendance.shiftDialog`, `attendance`.

**Proposed redesign:** Wide modal two sections: **Identity** (code/name/company/active) and **Schedule** (start/end, overnight switch, break, late tolerance); time fields side by side; overnight explanation inline.

**Implementation plan:** Rearrange existing fields, move to wider dialog, keep form state/schema/action; add helper text for crosses-midnight; test required fields/time normalization.

### M-08 — SiteDialog

**Fields:** company, name, address, map picker + search, timezone, radius, latitude, longitude, active (8 fields + map).

**Dependencies:** caller attendance admin page; actions `createSiteAction`/`updateSiteAction` (`hris.attendance.site.manage`); schema `siteFormSchema`; helpers `parseOptionalNumber`, `translateAttendanceFieldError`; `SiteLocationPicker`; translations `attendance.siteDialog`, `attendance`.

**Proposed redesign:** Wide modal or page with **Site** section (company/name/address/active), **Geofence** section (full-width map picker, timezone, radius, lat/lng pair), sticky footer. Map gets full row and does not share a row with standalone inputs. If phone map use is important, promote to page.

**Implementation plan:** Split sections, make map full width, keep OSM picker component; review whether direct lat/lng inputs stay visible (operational requirement from B-04 is only hide employee punch fields; admin site map coordinates remain intentional). Keep action/schema; add test for coordinate round-trip.

### M-09 — ScheduleDialog

**Fields:** company, scope type, org-unit checklist (conditional), employee, shift, effective from/to, working-day checklist (8 field groups).

**Dependencies:** caller attendance admin page; actions `createScheduleAction`/`changeScheduleAction` (`hris.attendance.schedule.manage`); schema `scheduleFormSchema`; `WORK_DAYS`, `attendanceDayKey`, `translateAttendanceFieldError`; options props companies/employees/orgUnits/shifts; translations `attendance.scheduleDialog`, `attendance.days`.

**Proposed redesign:** Wide modal with three sections: **Scope** (company/scope type/conditional org unit or employee), **Timing** (shift/from/to), **Working days** (7-day checkbox grid). Use conditional fields and clear no-shift state.

**Implementation plan:** Group fields; conditionally render org-unit/employee fields instead of showing both; replace workday inline list with grid; keep `changeScheduleAction` semantics and date validation; add tests for scope-specific fields.

### M-10 — CareerPathDialog

**Fields:** from position, job family, next-role rows (position + notes per row; default 1), min performance rating, max competency gap, min tenure, max open development plans, active (7 + 2/row).

**Dependencies:** caller performance/career page; action `upsertCareerPathAction` (`hris.careerpath.manage`); schemas `careerPathFormSchema`, helpers `buildNextRolesPayload`, `buildReadinessCriteriaPayload`, `careerPathSummary`, `parseOptionalNumberInput`; types positions/job families; translations `performance`.

**Proposed redesign:** Wide modal or drawer with **Path** (from position, job family, active), **Next roles** repeatable row cards, **Readiness criteria** collapsible/advanced section (4 optional number inputs).

**Implementation plan:** Extract next-role row component using existing `useFieldArray`; move criteria into collapsible **Advanced readiness criteria** section (collapsed if existing criteria empty/default); add per-row remove; preserve payload builders in `./helpers`; add validation tests.

### M-11 — DevelopmentPlanDialog

**Fields:** employee, cycle, repeatable plan item rows (action, type, target date, competency, success measure = 5/row), submit-now switch (default 8).

**Dependencies:** caller performance/development page; actions `createDevelopmentPlanAction`, `updateDevelopmentPlanAction`, `submitDevelopmentPlanAction`, `closeDevelopmentPlanAction` (`hris.developmentplan.manage`); schema `developmentPlanFormSchema`, `buildDevelopmentPlanItems`, `resolvePerformanceActionError`; `PerformanceEmployeePicker`; types Employees/Cycles/Competencies; translations `performance`.

**Proposed redesign:** Full-page 3-step wizard: **1 Setup** (employee/cycle), **2 Plan items** (repeatable cards), **3 Review & submit** (summary + submit now switch). Edit can open the same page with prefilled items; if route complexity is undesirable, use large drawer with step tabs.

**Implementation plan**

1. Extract `PlanItemCard` from existing fieldset; keep `planItems()` normalization and validation.
2. Add page `/performance/development/new` (and edit route) with `FormWizard`; step 1 validates employee/cycle, step 2 validates item fields, step 3 read-only summary + submit flag.
3. Replace dialog trigger on development page with link; keep close-plan dialog separate (already small).
4. Add tests for wizard validation, item add/remove, create vs update paths, and submit action.

### M-12 — AssessmentDialog

**Fields:** one numeric score per criterion + comments (`N + 1`).

**Dependencies:** callers performance team/my/cycle review pages; actions `submitSelfAssessmentAction`, `submitManagerAssessmentAction`, `submitPeerAssessmentAction`; schema `assessmentFormSchemaFor`, `parseRequiredNumberInput`, `resolvePerformanceActionError`; translations `performance`.

**Proposed redesign:** Wide modal with a compact **scoring table** (criterion, weight, score input) + comments textarea; sticky footer. If criterion count grows above about 8, use a full page/drawer section with grouped criteria. Rating scale hint visible per row.

**Implementation plan:** Replace vertical list with table/card rows; show weight total; keep hidden `criterionId` fields and schema; add keyboard/focus test; preserve review-type-specific title/description and actions.

### M-13 — ScorecardDialog

**Fields:** per criterion score + comment (2N), recommendation select, notes textarea (`2N + 2`).

**Dependencies:** caller `src/app/(app)/hiring/interviews/page.tsx`; action `submitScorecardAction` (`hris.hiring.scorecard.submit`); schema `scorecardFormSchemaFor`, `buildScorecardPayload`, `SCORECARD_RECOMMENDATION_VALUES`, `resolveHiringActionError`; `InterviewView`, `ScorecardCriterionConfig`; translations `hiring`, `validation`.

**Proposed redesign:** Wide modal with criterion rows in a compact table (criterion, max score, score input, comment), then recommendation + notes sections. For long criteria lists, allow scrolling within body but keep footer sticky.

**Implementation plan:** Refactor criterion map into rows with labels; keep schema/payload unchanged; add `FormErrorSummary` if >3 criteria; ensure recommendation and notes are visible after criteria; add test for per-criterion errors.

### M-14 — CompensationDialog

**Fields:** employee picker, effective date, base salary, repeatable allowance rows (code + amount per row), add/remove row.

**Dependencies:** caller payroll/compensations page; action `createCompensationAction` (`hris.payroll.compensation.manage`); schema `compensationFormSchema`; helpers `generateClientRequestId`, `resolvePayrollActionError`, `translatePayrollFieldError`; `PerformanceEmployeePicker`; translations `payroll.compensations`, `payroll`, `validation`.

**Proposed redesign:** Wide modal with **Employee & Salary** section, **Allowances** repeatable row editor (table-like rows with add/remove), optional empty state; sticky footer. Keep no allowances default.

**Implementation plan:** Replace inline row markup with `RepeatableRowEditor`, add row index + remove accessible labels, keep `useFieldArray`; test add/remove and error mapping; no new route needed.

### M-15 — EventCreateDialog

**Fields:** event type, effective date, reason, document, plus event-specific fields: position (PROMOTION), org unit (TRANSFER), manager (MANAGER_CHANGE), company/org unit/position/employment type (COMPANY_CHANGE), status (STATUS_CHANGE/RESIGNATION), contract/end/probation dates (CONTRACT_CHANGE) → **5–8 fields**.

**Dependencies:** caller `profile-timeline-tab.tsx` / people profile page; actions `createEmploymentEventAction`, `cancelEmploymentEventAction`; helpers `eventTypeFields`, `eventFormDefaults`, `eventFormSchema`, `buildEmploymentEventPayload`, `filterPositionsByOrgUnit`; translations `people.detail.events`, `people.statuses`, `validation`.

**Proposed redesign:** Wide modal with **Event** section (type/effective date/reason/document) and **Event details** section rendering only fields for selected type; preserve org unit → position cascade; add inline explanation for effective dates. Keep as modal; no wizard because event type drives a single conditional branch.

**Implementation plan:** Group dynamic fields under section headers; disable/reset irrelevant fields on type change; keep current action/schema; add tests for field visibility per event type and position filtering.

### M-16 — CreateUserDialog

**Fields:** employee link, name, email, account type, initial password, company checklist, role checklist (7 groups).

**Dependencies:** caller admin/users page; actions `createIdentityUserAction`, `createUserInvitationAction` (`hris.identity.user.manage`); schema `createUserSchema`, `ACCOUNT_TYPES`; `InvitationLinkPanel`; types companies/employees/roles; translations `users.createDialog`, `users.invitation`, `enums.accountTypes`, `validation`.

**Proposed redesign:** Wide modal with sections **Account** (employee/name/email/account type/password) and **Access** (company + role checkbox lists, searchable/filtered role list). Optional 2-step wizard **Account → Access** if user testing shows role/company selection is too dense; prefer sections first.

**Implementation plan:** Split fields into sections; move password/email helper copy under fields; make role/company lists scrollable with selected count; preserve invitation panel flow after creation; keep permission checks in action; add test for company/role selection.

### M-17 — SalaryComponentDialog

**Fields:** code, name, type, default amount, BPJS category, taxable switch, PPh21 switch (7).

**Dependencies:** caller payroll/components page; actions `createSalaryComponentAction`, `updateSalaryComponentAction`; schema `salaryComponentFormSchema`, `SALARY_COMPONENT_TYPE_VALUES`, `BPJS_CATEGORY_FORM_VALUES`; helpers payroll error translators; translations `payroll.components`, `payroll`, `validation`.

**Proposed redesign:** Wide modal two sections: **Component** (code/name/type/default amount) and **Tax & BPJS** (BPJS category, taxable, PPh21 flags); hide/disable BPJS when type is deduction where appropriate per existing form logic.

**Implementation plan:** Group existing fields, keep conditional behavior and schema; add helper descriptions; test type switch resets/visibility.

### M-18 — CreateOfferDialog

**Fields:** application, template, offered salary, status, proposed start date, expiry date (6).

**Dependencies:** caller hiring/offers page; action `createOfferAction` (`hris.hiring.offer.manage`); schema/helpers `createOfferFormSchema`, `buildCreateOfferPayload`, `OFFER_CREATE_STATUS_VALUES`, `resolveHiringActionError`; types offer templates/views; translations `hiring`, `validation`.

**Proposed redesign:** Wide modal sections **Candidate & Template** and **Package & Dates**; place salary + dates in 2-column grid; helper text for expiry; keep status select with default. No wizard.

**Implementation plan:** Group fields, ensure template selection updates defaults without clobbering user entries; keep action/schema; add test for default template selection and validation.

### M-19 — AccessScopeFormDialog

**Fields:** user (create mode), scope type, company, org unit, effective from, effective to (6).

**Dependencies:** caller admin/access page; actions `createAccessScopeAction`, `updateAccessScopeAction` (`hris.identity.access.manage`); schemas `accessScopeFieldsSchema`, `SCOPE_TYPES`; translations `access`, `enums.scopeTypes`, `validation`; user/company/org options.

**Proposed redesign:** Wide modal sections **Target** (user/scope type/company/org unit; conditional company/org unit per scope type) and **Effective window** (from/to dates); explain which scopes need company/org unit.

**Implementation plan:** Group and conditionally hide irrelevant target selects; keep existing `normalizeEffectiveDates` server handling; add helper copy; test scope-type conditional fields and date validation.

### M-20 — MasterDialog

**Fields:** code, name, rank, parent, description, active (6).

**Dependencies:** caller organization page masters tab; actions `createMasterValueAction`, `updateMasterValueAction` (`hris.master.manage`); schema `masterValueFormSchema`; helper `buildMasterParentOptions`, `translateOrganizationFieldError`; translations `organization.masters`, `organization`, `validation`.

**Proposed redesign:** Wide modal sections **Value** (code/name/rank/parent) and **Details** (description/active); order rank beside code; active switch in footer/description row.

**Implementation plan:** Rearrange fields; keep `MasterTypeValue` fixed by tab; preserve parent filtering; add tests for edit/create form defaults.

### M-21 — CompetencyDialog

**Fields:** framework, code, category, name, description, levels JSON (6).

**Dependencies:** caller performance/competency page; action `upsertCompetencyAction` (`hris.competency.framework.manage`); schema `competencyFormSchema`, `parseCompetencyLevelsJson`; translations `performance`, `validation`; frameworks/categories.

**Proposed redesign:** Wide modal sections **Identity** (framework/code/category/name) and **Definition** (description, levels); replace raw JSON textarea presentation with helper text + example, or structured level rows if scope allows (keep JSON schema for now).

**Implementation plan:** Group fields and validate JSON with inline errors; keep schema/action; add test for invalid JSON error and edit defaults.

### M-22 — ScheduleInterviewDialog

**Fields:** application, scheduled at, duration minutes, mode, location/URL, interviewers checklist (6).

**Dependencies:** caller hiring/interviews page; action `scheduleInterviewAction`; schema `interviewFormSchema`, `buildInterviewPayload`, `INTERVIEW_MODE_VALUES`, `resolveHiringActionError`; `InterviewerPicker`; translations `hiring.interviews`, `hiring`, `validation`.

**Proposed redesign:** Wide modal sections **Interview** (application/date/time/duration/mode) and **Logistics** (location/URL + interviewer picker); show mode-dependent location label; interviewer checklist as scrollable multi-select with selected chips.

**Implementation plan:** Group fields, improve interviewer picker with selected count/search if list grows, keep payload helper/schema; test mode conditional labels and payload.

### M-23 — UpdateInterviewDialog

**Fields:** scheduled at, duration, mode, location/URL, interviewers (5).

**Dependencies:** same interview schemas/actions; caller interviews list; action `updateInterviewAction`; uses `interviewEditFormSchema`, `buildInterviewUpdatePayload`, `InterviewerPicker`; translations `hiring`, `validation`.

**Proposed redesign:** Wide modal with same sections as M-22, prefilled; keep status/scorecard actions separate. Avoid one-line cramped grid.

**Implementation plan:** Share section component with M-22 where practical; preserve partial update schema; test existing values and validation.

### M-24 — EmployeeWfhPolicyDialog

**Fields:** effective date, WFH enabled switch, quota period, quota days, reason (5).

**Dependencies:** caller `profile-policy-tab.tsx` / employee profile attendance-leave tab; action `setEmployeeWfhPolicyAction`; schema `employeeWfhPolicyFormSchema`; translations `attendance.employeePolicy`, `attendance`, `validation`.

**Proposed redesign:** Wide modal with **Policy** section (effective date/enabled/quota period/quota days conditional) and **Reason** textarea. Hide quota fields when WFH disabled; explain `INHERIT` quota period.

**Implementation plan:** Add conditional rendering, keep action/schema; add tests for disabled/inherit states.

### M-25 — RoleFormDialog

**Fields:** code (create only), name, description, permission search, permission checkbox grid (grouped by module) — 4 text/filter fields + large permission matrix.

**Dependencies:** callers admin/roles list and detail pages; actions `createTenantRoleAction`, `updateTenantRoleAction` (`hris.identity.role.manage`); schema `roleFormSchema`, `isCustomRoleCode`, `groupPermissionsByModule`; system-role policy in `src/lib/identity/system-roles.ts`; `PermissionOption`; translations `roles`.

**Proposed redesign:** Wide modal (`max-w-3xl`) or dedicated page for role editing: **Role details** section + **Permissions** section with module tabs/search, select-all-per-module, selected count, and clear grouping. Keep code/name constraints (system roles read-only/disabled as currently implemented).

**Implementation plan:** Keep current role system guards; add module filter/selected count to permission grid; render `RoleFormDialog` unchanged API; add test for permission selection/search and system-role disabled fields.

### M-26 — OrgUnitDialog

**Fields:** company, type, code, name, parent (5).

**Dependencies:** caller organization page org tree; actions `createOrgUnitAction`, `updateOrgUnitAction` (`hris.org.manage`); schema `orgUnitFormSchema`, `ORG_UNIT_TYPE_VALUES`; helper `buildOrgParentOptions`; translations `organization`, `validation`.

**Proposed redesign:** Wide modal sections **Placement** (company/type/parent) and **Identity** (code/name); disable parent invalid options; show hierarchy hint.

**Implementation plan:** Group fields; preserve parent filtering and edit disabled company semantics if any; add render test.

### M-27 — AdjustmentDialog

**Fields:** run, employee, adjustment type, amount, reason (5).

**Dependencies:** caller payroll/adjustments page; action `createAdjustmentAction` (`hris.payroll.adjust`); schema `adjustmentFormSchema`; helpers `formatAdjustableRunOptionLabel`, `generateClientRequestId`; translations `payroll`, `validation`; adjustable runs options.

**Proposed redesign:** Wide modal sections **Target** (run/employee) and **Adjustment** (type/amount/reason); show selected run context summary; amount input with currency hint.

**Implementation plan:** Group fields; preserve run-dependent employee options and action; add test for default run selection.

### M-28 — MappingDialog

**Fields:** position, framework, competency, expected level, required switch (5).

**Dependencies:** caller performance/competency page; action `upsertMappingAction` (`hris.competency.mapping.manage`); schema `mappingFormSchema`; translations `performance`, `validation`; positions/frameworks/competencies.

**Proposed redesign:** Wide modal sections **Mapping** (position/framework/competency) and **Requirement** (expected level/required); show competency framework context near selected framework.

**Implementation plan:** Group fields; preserve filtering of competencies by framework; add test for dependent select filtering.

## 5. Dependencies and execution order

### 5.1 Dependency graph

1. **Shared primitives** (`FormPage`, `FormTabs`, `FormWizard`, `RepeatableRowEditor`, `FormErrorSummary`, section wrappers) must land before M-01–M-14.
2. **Page route + permissions** work must land with M-01, M-02, M-03, M-04, M-05, M-11; route guards need matching server actions and navigation/back links.
3. **Existing helpers/schemas remain the source of truth**:
   - People: `src/lib/people/ui-helpers.ts`, `ui-actions.ts`, `ui-record-helpers.ts`, `ui-record-actions.ts`.
   - Hiring: `src/components/hiring/schemas.ts`, `helpers.ts`, `ui-actions.ts`, `types.ts`, `use-client-request-id.ts`.
   - Attendance: `src/components/attendance/schemas.ts`, `helpers.ts`, `types.ts`, `ui-actions.ts`.
   - Performance: `src/components/performance/schemas.ts`, `helpers.ts`, `ui-actions.ts`, `types.ts`, `use-client-request-id.ts`.
   - Payroll: `src/components/payroll/schemas.ts`, `helpers.ts`, `ui-actions.ts`, `types.ts`.
   - Identity/org: `src/lib/identity/schemas.ts`, `src/lib/identity/actions.ts`, `src/components/organization/schemas.ts`, `helpers.ts`, `src/lib/people/ui-org-actions.ts`.
   - Workflow: `src/components/admin/workflow-definition-helpers.ts`, `src/lib/workflow/actions.ts`.
4. **Translations:** any new tab/step/section/validation/aria labels go in both locale files; UI hardening ledger in `tests/unit/ui-hardening-w8d.test.ts` currently tracks **3922** keys and an explicit added-key list.
5. **Tests/source guards to watch:**
   - `tests/unit/ui-hardening-w8d.test.ts` scans source files for hardcoded strings/links and checks key parity/count.
   - Page tests: `people-profile-page.test.ts`, `people-ui-detail-page.test.ts`, `attendance-decision-page.test.ts`, `audit-page-state.test.ts`, etc. mock imported components/queries.
   - DB tests are mostly unaffected because server actions/schemas stay unchanged; keep them passing without changing semantics.
6. **Accessibility/mobile verification** after each batch: keyboard tab order, error focus, screen-reader step/tab labels, 375px viewport, no horizontal overflow, sticky footer not covering inputs.

### 5.2 Batches

| Batch  | Scope                                                                                                                 | Exit criteria                                                                                                                                                |
| ------ | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **P0** | Shared form primitives + tests                                                                                        | Tabs/wizard/row-editor demos or unit tests; i18n/typecheck/lint green                                                                                        |
| **P1** | M-01 EditEmployee, M-02 Vacancy, M-03 WorkflowDefinition, M-04 SetGoals, M-05 LeaveType, M-11 DevelopmentPlan         | Routes live, dialog triggers replaced, page/wizard tests added                                                                                               |
| **P2** | M-06 Cycle, M-07 Shift, M-08 Site, M-09 Schedule, M-10 CareerPath, M-12 Assessment, M-13 Scorecard, M-14 Compensation | Modal widths/sections/row editors implemented; existing actions unchanged                                                                                    |
| **P3** | M-15–M-28 medium modals                                                                                               | Sections, conditional fields, helper copy, permission grid cleanup                                                                                           |
| **P4** | Verification + docs                                                                                                   | `npm run check:i18n`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`; browser smoke tests; update docs/manual if UI copy/structure changed |

## 6. Risks and decisions

- **Route/navigation churn:** new pages need back-links to their list/detail context; avoid adding new sidebar items unless necessary.
- **URL state vs form state:** wizard/tab step belongs in URL query; form values stay in client state. Refresh preserves step but not unsaved form values unless draft saving is added later.
- **Validation hidden in inactive tabs/steps:** error counts/badges and focus redirect on submit are mandatory.
- **Nested dialogs:** do not migrate a modal into a page while keeping nested edit dialogs inside its rows; use inline row editors or drawers.
- **Role/system invariants:** RoleFormDialog changes must preserve `system-roles.ts` policy (`HRIS-ROLE-001` protected, system role names/codes fixed).
- **Position/org-unit cascades:** preserve existing `filterPositionsByOrgUnit` client rule and server validation when extracting Vacancy/Event forms.
- **Punch/site coordinates:** keep admin site geofence map/coordinate editor; B-04 only removed employee punch lat/lng inputs.
- **Manual docs:** update `docs/manual` screenshots/field references after layout changes where relevant.

## 7. Appendix — remaining modal inventory (not flagged)

### 7.1 Small edit/create modals (1–4 fields) — keep as modals

| Modal                                                  | File                                                                      | Fields      |
| ------------------------------------------------------ | ------------------------------------------------------------------------- | ----------- |
| `CompanyFormDialog`                                    | `src/components/admin/company-form-dialog.tsx`                            | 4           |
| `LeaveBalanceDialog`                                   | `src/components/attendance/leave-balance-dialog.tsx`                      | 4           |
| `ConvertApplicationDialog`                             | `src/components/hiring/convert-dialog.tsx`                                | 4           |
| `PositionDialog`                                       | `src/components/organization/position-dialog.tsx`                         | 4           |
| `AssignRoleDialog`                                     | `src/components/identity/assign-role-dialog.tsx`                          | 4           |
| `EditUserDialog`                                       | `src/components/identity/edit-user-dialog.tsx`                            | 4           |
| `OpenPeriodDialog`                                     | `src/components/payroll/open-period-dialog.tsx`                           | 4           |
| `RunStepControls` dialogs                              | `src/components/payroll/run-step-controls.tsx`                            | 0–4         |
| `ChangeGoalTargetDialog`                               | `src/components/performance/goals-dialog.tsx`                             | 4           |
| `EmployeeLeaveQuotaDialog`                             | `src/components/attendance/employee-leave-quota-dialog.tsx`               | 3           |
| `OfferTemplateDialog`                                  | `src/components/hiring/offer-dialogs.tsx`                                 | 3           |
| `ImpersonateDialog`                                    | `src/components/identity/impersonate-dialog.tsx`                          | 3           |
| `CreateRunDialog`                                      | `src/components/payroll/create-run-dialog.tsx`                            | 3           |
| `DocumentUploadDialog`                                 | `src/components/people/document-dialogs.tsx`                              | 3           |
| `FrameworkDialog`                                      | `src/components/performance/competency-dialogs.tsx`                       | 3           |
| `StageMoveDialog`                                      | `src/components/hiring/stage-move-dialog.tsx`                             | 2           |
| `CloseVacancyDialog`                                   | `src/components/hiring/vacancy-lifecycle-actions.tsx`                     | 2           |
| `RelinkUserDialog`                                     | `src/components/identity/relink-user-dialog.tsx`                          | 2           |
| `RevokeRoleDialog`                                     | `src/components/identity/revoke-role-dialog.tsx`                          | 2           |
| `ComputeGapsDialog`                                    | `src/components/performance/competency-dialogs.tsx`                       | 2           |
| `CloseCycleDialog`                                     | `src/components/performance/cycle-lifecycle-actions.tsx`                  | 2           |
| `CalibrateReviewDialog`                                | `src/components/performance/review-actions.tsx`                           | 2           |
| `ExportRequestDialog`                                  | `src/components/reporting/export-request-dialog.tsx`                      | 2           |
| `SavedViewDialog`                                      | `src/components/reporting/saved-view-dialogs.tsx`                         | 2           |
| `CancelInterviewDialog`                                | `src/components/hiring/interview-dialogs.tsx`                             | 1           |
| `SendOfferDialog`                                      | `src/components/hiring/offer-dialogs.tsx`                                 | 1           |
| `EventCancelDialog`                                    | `src/components/people/event-dialogs.tsx`                                 | 1           |
| `CompleteTaskDialog` / `WaiveTaskDialog`               | `src/components/people/onboarding-dialogs.tsx`                            | 1 each      |
| `CloseDevelopmentPlanDialog`                           | `src/components/performance/development-dialogs.tsx`                      | 1           |
| `AssignPeerReviewersDialog`                            | `src/components/performance/peer-assignments-dialog.tsx`                  | 1           |
| `DeleteSavedViewButton`                                | `src/components/reporting/saved-view-dialogs.tsx`                         | 0 (confirm) |
| Sheets: leave cancel / approval decision / punch photo | `leave-cancel-button.tsx`, `approval-decision-form.tsx`, `punch-card.tsx` | 1–2         |

### 7.2 Zero-field confirmation / status / action dialogs

`CompanyStatusButton`, `AttendanceArchiveButton`, `AttendancePunchPhoto`, `LeaveTypeStatusButton`, `PunchCard` photo sheet, `TransitionVacancyDialog`, `InvitationLinkDialog`, `RoleDeleteButton`, `UserRowActions` dialogs, `ArchiveButton` (organization), `ClosePeriodDialog`, `ConfirmDialog` (run step controls), `SalaryComponentStatusButton`, `PublishCycleDialog`, `SubmitPlanDialog`, `DeleteSavedViewButton`, `SecuritySettings`, sidebar mobile sheet.

These need no input redesign; keep as `AlertDialog` for destructive confirmations and as standard dialogs for compact status/link actions.

## 8. Second-pass complete modal tally (2026-12-31)

Re-audit of every `DialogContent`, `SheetContent` and `AlertDialogContent` in
`src/app` and `src/components` (excluding `src/components/ui`), after the
first redesign pass. This pass caught two gaps from the first tally:

- **M-25 RoleFormDialog** was still a modal permission matrix even though
  `/admin/roles/[id]` already existed. It is now full-page create/edit routes:
  `/admin/roles/new` and `/admin/roles/[id]/edit`.
- **M-29 PositionDialog** was omitted from the first tally. It actually has
  six controls (title, organization unit, job family, level, grade, status);
  it is now a `sm:max-w-2xl` dialog with **Position details** and
  **Classification** sections.

### 8.1 Full-page forms (no longer modals)

| ID   | Flow                               | Routes                                                               |
| ---- | ---------------------------------- | -------------------------------------------------------------------- |
| M-01 | Employee profile edit              | `/people/[id]/edit`                                                  |
| M-02 | Vacancy create/edit                | `/hiring/vacancies/new`, `/hiring/vacancies/[id]/edit`               |
| M-03 | Workflow definition                | `/admin/workflows/[type]`                                            |
| M-04 | Team goals                         | `/performance/team/goals`                                            |
| M-05 | Leave type create/edit             | `/leave/types/new`, `/leave/types/[id]/edit`                         |
| M-11 | Development plan create/edit       | `/performance/development/new`, `/performance/development/[id]/edit` |
| M-25 | Role create/edit + permission grid | `/admin/roles/new`, `/admin/roles/[id]/edit`                         |

Legacy modal exports for M-01, M-02, M-04, M-05 and M-11 remain only because
existing unit tests import them directly; the app no longer renders them.

### 8.2 Active modals at or above the threshold (kept as wide dialogs)

| ID   | Modal                   | Controls / structure                     | Pattern                                  |
| ---- | ----------------------- | ---------------------------------------- | ---------------------------------------- |
| M-06 | CycleDialog             | 10                                       | Wide sections, live weight total         |
| M-07 | ShiftDialog             | 9                                        | Wide sections, midnight hint             |
| M-08 | SiteDialog              | 8 + full-width map picker                | Wide sections + dedicated geofence card  |
| M-09 | ScheduleDialog          | 8 groups, two conditional checkbox lists | Three sections, conditional targets      |
| M-10 | CareerPathDialog        | 7 + repeatable next-role rows            | Repeatable rows, collapsible criteria    |
| M-12 | AssessmentDialog        | N criteria + comments                    | Wide scoring rows with weight/scale hint |
| M-13 | ScorecardDialog         | 2N criteria + recommendation + notes     | Wide scoring cards + error summary       |
| M-14 | CompensationDialog      | 3 + repeatable allowance rows            | Wide modal + repeatable row editor       |
| M-15 | EventCreateDialog       | 5–8 conditional fields                   | Wide sections, dynamic details           |
| M-16 | CreateUserDialog        | 7 groups incl. two checkbox lists        | Wide sections with selected counts       |
| M-17 | SalaryComponentDialog   | 7                                        | Wide Component + Tax & BPJS sections     |
| M-18 | CreateOfferDialog       | 6                                        | Wide Candidate & Package sections        |
| M-19 | AccessScopeFormDialog   | 6                                        | Wide Target + Effective window sections  |
| M-20 | MasterDialog            | 6                                        | Wide Value + Details sections            |
| M-21 | CompetencyDialog        | 6                                        | Wide Identity + Definition sections      |
| M-22 | ScheduleInterviewDialog | 6 incl. interviewer picker               | Wide Interview + Logistics sections      |
| M-23 | UpdateInterviewDialog   | 5 incl. interviewer picker               | Wide Interview + Logistics sections      |
| M-24 | EmployeeWfhPolicyDialog | 5                                        | Wide sections, conditional quota fields  |
| M-26 | OrgUnitDialog           | 5                                        | Wide Placement + Identity sections       |
| M-27 | AdjustmentDialog        | 5                                        | Wide Target + Adjustment sections        |
| M-28 | MappingDialog           | 5                                        | Wide Mapping + Requirement sections      |
| M-29 | PositionDialog          | 6                                        | Wide Position details + Classification   |

`AssignPeerReviewersDialog` is a selection picker rather than a scalar form:
it uses a wide `sm:max-w-3xl` dialog with selected chips, clear-all, search,
and a two-column scrollable checklist.

### 8.3 Active modals below the threshold (intentionally kept as modals)

| Module       | Dialogs and control counts                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin        | CompanyFormDialog (4)                                                                                                                                   |
| Attendance   | LeaveBalanceDialog (4), EmployeeLeaveQuotaDialog (3), Document/punch-photo viewers (0–1)                                                                |
| Hiring       | ConvertApplicationDialog (4), OfferTemplateDialog (3), StageMoveDialog (2), CloseVacancyDialog (2)                                                      |
| Identity     | AssignRoleDialog (4), EditUserDialog (4), ImpersonateDialog (3), RelinkUserDialog (2), RevokeRoleDialog (2)                                             |
| Organization | Position/OrgUnit referenced above; no other active form dialogs                                                                                         |
| Payroll      | OpenPeriodDialog (4), CreateRunDialog (3), RunStepControls payout (3), RunStepControls verify/confirm dialogs (0–1)                                     |
| People       | DocumentUploadDialog (3), CompleteTaskDialog (1), WaiveTaskDialog (1), EventCancelDialog (1)                                                            |
| Performance  | FrameworkDialog (3), ComputeGapsDialog (2), ChangeGoalTargetDialog (4), CloseCycleDialog (2), CalibrateReviewDialog (2), CloseDevelopmentPlanDialog (1) |
| Reporting    | ExportRequestDialog (2), SavedViewDialog (2)                                                                                                            |
| Settings     | Security settings dialogs (1–2)                                                                                                                         |
| Sheets       | Leave cancel sheet (1–2), approval decision sheet (1–2), mobile punch sheet (camera/photo capture), mobile sidebar sheet                                |

Zero-field confirmation, archive, publish, delete, status, invitation-link and
photo-preview dialogs remain standard `AlertDialog`/preview dialogs.

### 8.4 Rules applied in this pass

1. A form with a dedicated detail page and a large matrix/editor (role
   permissions) uses page routes, not a modal.
2. Any modal with 5+ controls is at least a wide (`sm:max-w-2xl`/`3xl`) dialog
   using titled sections; repeated rows use `RepeatableRowEditor`.
3. Selection-heavy modals use search + selected chips + scrollable grid +
   count instead of a flat checkbox list.
4. Every new section/action/search string is in both locale files and the
   UI-hardening ledger.
