# 31 — Timeline and work allocation

Relative effort only. No calendar dates or durations: a point is one unit of
slice size at the scale used in `30-delivery-plan.md` (<= 8 points per slice;
one developer session). Weights are best-effort, re-estimated at the end of
each wave from actual slice sizes.

## 1. Wave roll-up (programme = 200 points)

| Wave      | Scope                                       | Points  | Share    | Exit gate              |
| --------- | ------------------------------------------- | ------- | -------- | ---------------------- |
| 0         | Platform + identity + RBAC + seed           | 32      | 16%      | Admin flows E2E green  |
| 1         | HRIS core (people, org, events, onboarding) | 35      | 17.5%    | E2E-001 green          |
| 2         | Attendance and leave                        | 35      | 17.5%    | E2E-002/003 green      |
| 3         | Payroll                                     | 34      | 17%      | E2E-004 green          |
| 4         | Hiring                                      | 22      | 11%      | E2E-005 green          |
| 5         | Performance, competency, career             | 24      | 12%      | E2E-006/007 green      |
| 6         | Reporting and exports                       | 12      | 6%       | E2E-008 green          |
| ×         | Cross-cutting reserve                       | 6       | 3%       | i18n, a11y, seed, docs |
| **Total** |                                             | **200** | **100%** |                        |

## 2. Wave 0 slice allocation (32 points)

| Slice | Title                                           | Pts | Share of wave | Parallel batch | Depends          |
| ----- | ----------------------------------------------- | --- | ------------- | -------------- | ---------------- |
| W0.1  | Foundation schema, tenancy, identity core, seed | 9   | 28%           | A              | —                |
| W0.2  | Authorization engine, scopes, masking           | 4   | 13%           | B              | W0.1             |
| W0.3  | Audit, idempotency, outbox, jobs                | 5   | 16%           | B              | W0.1             |
| W0.5  | Config, documents, notifications                | 4   | 13%           | B              | W0.1             |
| W0.4  | Workflow engine                                 | 5   | 16%           | C              | W0.1, W0.3       |
| W0.6  | Identity administration UI and shell            | 5   | 16%           | C              | W0.1, W0.2, W0.3 |

Batch A runs first alone (it defines the schema everyone else compiles
against). Batch B is the first parallel fan-out (three slices, disjoint
directories). Batch C runs once B's dependencies are merged.

## 3. Wave 1 slice allocation (35 points)

| Slice | Title                                       | Pts | Parallel batch | Depends          |
| ----- | ------------------------------------------- | --- | -------------- | ---------------- |
| W1.1  | People core                                 | 6   | A              | W0               |
| W1.2  | Organization and masters                    | 4   | A              | W0               |
| W1.3  | Employment events and timeline              | 6   | B              | W1.1, W1.2, W0.4 |
| W1.4  | Onboarding checklist                        | 3   | B              | W1.1, W0.4       |
| W1.5  | Bulk import/export                          | 3   | B              | W1.1, W0.3       |
| W1.6  | People UI: directory, profile, self-service | 6   | B              | W1.1, W1.2       |
| W1.7  | Organization UI                             | 3   | B              | W1.2             |
| W1.8  | Timeline, events, onboarding UI             | 4   | C              | W1.3, W1.4, W1.6 |

## 4. Wave 2 slice allocation (35 points)

| Slice | Title                                         | Pts | Parallel batch | Depends          |
| ----- | --------------------------------------------- | --- | -------------- | ---------------- |
| W2.1  | Sites, shifts, schedules                      | 4   | A              | W1.2             |
| W2.4  | Leave types, balances, accrual                | 6   | A              | W0               |
| W2.2  | Punch events, day computation, missing punch  | 8   | B              | W2.1             |
| W2.5  | Leave requests, tiered workflow, side effects | 6   | B              | W2.4, W0.4       |
| W2.3  | Corrections and decision workflow             | 5   | C              | W2.2, W0.4       |
| W2.6  | Attendance and leave UI                       | 6   | D              | W2.2, W2.3, W2.5 |

## 5. Wave 3 slice allocation (34 points)

| Slice | Title                                   | Pts | Parallel batch | Depends |
| ----- | --------------------------------------- | --- | -------------- | ------- |
| W3.1  | Components and compensation             | 4   | A              | W0      |
| W3.2  | Periods, runs, calculation engine       | 9   | B              | W3.1    |
| W3.6  | Variance and monthly value              | 4   | C              | W3.2    |
| W3.3  | Verification, finalize, payslip, payout | 6   | C              | W3.2    |
| W3.4  | Post-final adjustments and concurrency  | 4   | D              | W3.3    |
| W3.5  | Payroll UI                              | 7   | D              | W3.3    |

## 6. Wave 4 slice allocation (22 points)

| Slice | Title                                      | Pts | Parallel batch | Depends    |
| ----- | ------------------------------------------ | --- | -------------- | ---------- |
| W4.1  | Vacancies and career portal API            | 5   | A              | W0         |
| W4.2  | Candidate accounts, applications, pipeline | 6   | B              | W4.1       |
| W4.3  | Interviews and scorecards                  | 4   | C              | W4.2       |
| W4.4  | Offers and conversion                      | 5   | D              | W4.3, W1.1 |
| W4.5  | Hiring UI and portal pages                 | 2   | E              | W4.1..W4.4 |

## 7. Wave 5 slice allocation (24 points)

| Slice | Title                                        | Pts | Parallel batch | Depends    |
| ----- | -------------------------------------------- | --- | -------------- | ---------- |
| W5.1  | Cycles, goals, versions, publication         | 5   | A              | W0         |
| W5.2  | Assessments, aggregation, calibration, close | 6   | B              | W5.1       |
| W5.3  | Competency, gaps, development plans          | 5   | B              | W5.1, W0.4 |
| W5.4  | Career paths, readiness, talent stub         | 3   | C              | W5.1       |
| W5.5  | Performance UI                               | 5   | D              | W5.1..W5.4 |

## 8. Wave 6 slice allocation (12 points)

| Slice | Title                                  | Pts | Parallel batch | Depends    |
| ----- | -------------------------------------- | --- | -------------- | ---------- |
| W6.1  | Report catalog and queries             | 5   | A              | W0..W5     |
| W6.2  | Export pipeline                        | 4   | B              | W6.1       |
| W6.3  | Reports UI, saved views, export center | 3   | C              | W6.1, W6.2 |

## 9. Tracking

At the close of each wave the master records planned vs actual points per
slice in the wave's merge summary and re-baselines the remaining waves. A
slice that exceeds its allocation is split before the next wave, not after.
