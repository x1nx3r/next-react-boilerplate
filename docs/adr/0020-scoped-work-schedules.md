# 0020 — Scoped, effective-dated work schedules

- Status: accepted
- Date: 2026-12-29

## Context

Schedules were stored one row per employee. That made the schedule screen a
long employee list, made company/division policies hard to express, and made
changing a schedule mutate the row used to compute historical days.

## Decision

- `WorkSchedule` is company-scoped and targeted by one of:
  - `EMPLOYEE` — optional per-employee override
  - `ORG_UNIT` — one or more organization units (`TEAM`, `DEPARTMENT`,
    `DIVISION`) through `WorkScheduleOrgUnit`
  - `COMPANY` — company-wide
- No employment-level targeting.
- Resolution precedence on a work date: employee override → closest matching
  organization unit in the employee's `Employment.orgUnitId` ancestor chain
  (`TEAM` → `DEPARTMENT` → `DIVISION`) → company-wide schedule. Overlapping
  schedules are rejected only when they share the same scope target; different
  levels may overlap and precedence decides.
- Schedules are effective-dated and never edited in place. New schedules may
  start today or later. `changeSchedule` requires a strictly future effective
  date, ends the source schedule the day before, and creates a new row with
  the new target/scope/shift/work days. Direct edit and archive paths are
  removed.
- The missing-punch job resolves the effective schedule per active employee
  and work date rather than iterating schedule rows.
- Legacy per-employee rows are converted by migration: a company whose
  employees all share the same shift, work days and active state collapses to
  one company-wide schedule; ambiguous companies lose their per-employee rows.
- Seed data uses one company-wide baseline plus division-level schedules.

## Consequences

- Admin schedule UX is company/org-unit first, with employee overrides for
  exceptions and future-dated change history.
- Historical days remain stable because schedule changes only apply from the
  chosen future date.
- Shift deactivation checks only schedules that have not ended.
