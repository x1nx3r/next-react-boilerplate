# 14 — MOD-004 Performance, competency & career

Source requirements: FR-076..100 (pack). Module directory:
`src/lib/performance/`.

## 1. State model

- `PerformanceCycle`: `DRAFT -> PUBLISHED -> IN_PROGRESS -> CALIBRATION ->
FINALIZED -> CLOSED`; `CALIBRATION` is skipped when
  `enableCalibration = false`.
- `Goal`: `DRAFT -> ACTIVE -> CHANGED -> CLOSED`; target changes create a
  `GoalVersion` row, never overwrite.
- `PerformanceReview`: `DRAFT -> SUBMITTED -> IN_REVIEW -> CALIBRATED ->
FINAL` (calibration optional). Raw `scores` are never modified after
  submission; aggregates live in separate fields.
- `DevelopmentPlan`: `DRAFT -> ACTIVE -> COMPLETED -> CLOSED` (approval via
  `DEVELOPMENT_PLAN` workflow).

## 2. Commands

| Command                                                              | Permission                                                                                             | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createCycle` / `updateCycle`                                        | `hris.performance.cycle.manage`                                                                        | `weights` must sum to 100 (`WEIGHT_CONFIG_INVALID`), `ratingScale` 1–5 (1–10 only if tenant config `PERFORMANCE.allow_ten_point_scale`), `enable360`/`enableCalibration` flags; `population` JSON filter (company/org units/employment types); windows ordered.                                                                                                                                                                                                                                                        |
| `publishCycle`                                                       | `hris.performance.cycle.manage`                                                                        | Snapshots participating employees from the population; enqueues `performance.cycle.published`; notifies employees and managers; status `PUBLISHED` -> `IN_PROGRESS` when goals open.                                                                                                                                                                                                                                                                                                                                   |
| `setGoals`                                                           | `hris.performance.goal.manage` (manager of direct report or HRD)                                       | Goals for an employee in a published cycle; `weight` > 0, sum of weights per employee+cycle = 100 (`WEIGHT_CONFIG_INVALID`); every goal has a behavioral definition (`behavioralRef` JSON with descriptions per scale score); creates `Goal(ACTIVE)` + initial `GoalVersion`.                                                                                                                                                                                                                                          |
| `changeGoalTarget`                                                   | `hris.performance.goal.manage`                                                                         | Requires `reason`; appends `GoalVersion(effectiveFrom, targetValue, weight)`; sets status `CHANGED`; recalculates any existing achievement scores proportionally (section 3); audit `GOAL_TARGET_CHANGED`.                                                                                                                                                                                                                                                                                                             |
| `submitAssessment` (`POST /api/v1/performance/reviews`)              | self: `hris.performance.assessment.self`; manager: `...assessment.manager`; peer: `...assessment.peer` | `reviewType` SELF/MANAGER/PEER; SELF by the employee themself; MANAGER only by the active PRIMARY manager (or delegate) of the employee; PEER only by assigned reviewers (assignment stored in review `assignment` payload / `reviewerEmployeeId`); window must be open (`ASSESSMENT_WINDOW_CLOSED`); every score integer 1..`ratingScale` (`SCORE_OUT_OF_RANGE`); comment optional; idempotent submit (`client_request_id`); audit `SELF_ASSESSMENT_SUBMITTED`/`MANAGER_ASSESSMENT_SUBMITTED`/`REVIEW_360_SUBMITTED`. |
| `aggregateReview`                                                    | system / `manage`                                                                                      | Triggered when all required assessors submitted the manager (and self) reviews, or on demand by HRD. Computes `weightedScore` and `overallRating` (section 3); sets review `IN_REVIEW`; audit `RATING_AGGREGATED`.                                                                                                                                                                                                                                                                                                     |
| `calibrateReview`                                                    | `hris.performance.calibrate`                                                                           | Only when `enableCalibration`; sets `calibratedRating` + notes; status `CALIBRATED`; raw scores untouched; audit `CALIBRATION_APPLIED`.                                                                                                                                                                                                                                                                                                                                                                                |
| `closeCycle`                                                         | `hris.performance.cycle.manage`                                                                        | Requires all reviews in a resolved state or an explicit waiver decision per outstanding review (`CONFLICT_STATE` with list otherwise); finalizes reviews (`FINAL`, `overallRating` = calibrated or weighted); cycle `CLOSED`; audit `PERFORMANCE_CYCLE_CLOSED`.                                                                                                                                                                                                                                                        |
| `upsertCompetencyFramework` / `upsertCompetency`                     | `hris.competency.framework.manage`                                                                     | Framework name; competencies with unique `code` per framework, optional `levels` JSON (`[{ level, label, description }]`); clone `SHINE` seed template when requested; audit `COMPETENCY_FRAMEWORK_UPDATED`.                                                                                                                                                                                                                                                                                                           |
| `upsertCompetencyMapping`                                            | `hris.competency.mapping.manage`                                                                       | Maps competencies to a `Position` with `expectedLevel` (only for leveled competencies, else `VALIDATION_FAILED`) and `required`; audit.                                                                                                                                                                                                                                                                                                                                                                                |
| `computeCompetencyGaps` (`POST /api/v1/performance/competency-gaps`) | `hris.competency.mapping.manage` or manager for team                                                   | For each employee at a position with mappings: `currentLevel` from the latest competency assessment scores; `gap = expectedLevel - currentLevel` (null if missing data -> marked incomplete, no fake gap); upserts `CompetencyGap(OPEN)`; enqueues `competency.gap.generated`; audit.                                                                                                                                                                                                                                  |
| `createDevelopmentPlan` / `submitDevelopmentPlan`                    | `hris.developmentplan.manage` (self or manager)                                                        | Items `[{ action, type, targetDate, successMeasure, competencyId? }]`; at least one item with a target date (`VALIDATION_FAILED`); starts `DEVELOPMENT_PLAN` workflow; approver `hris.developmentplan.approve`; on approval `ACTIVE`; audit.                                                                                                                                                                                                                                                                           |
| `closeDevelopmentPlan`                                               | `hris.developmentplan.manage`                                                                          | `ACTIVE -> COMPLETED -> CLOSED` with evaluation note.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `upsertCareerPath`                                                   | `hris.careerpath.manage`                                                                               | Static config per position/job family: `nextRoles` JSON (position ids with notes), `readinessCriteria` JSON.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `getPromotionReadiness`                                              | `hris.performance.cycle.read` or own                                                                   | Descriptive only: shows performance rating, competency gaps, tenure (years in position), open development plans; never triggers promotion; missing data shows "insufficient data".                                                                                                                                                                                                                                                                                                                                     |
| `talentReview` commands                                              | `hris.talent.review`                                                                                   | Model + create/update endpoints may be stubbed after Wave 5 core; UI deferred (`EXTRA`).                                                                                                                                                                                                                                                                                                                                                                                                                               |

## 3. Calculations (pure functions in `src/lib/performance/calc/`)

- **Weighted score** (`br100`): `Σ(score_i * weight_i) / Σ(weight_i)` over
  applicable criteria. Weights are `Decimal @db.Decimal(9,4)`. Criteria with
  weight 0 are excluded from both numerator and denominator. Result rounded
  half-up to 2 decimals for display, stored with 4 decimals.
- **360 aggregation** (`br114`): reviewer scores are normalized per reviewer
  (their criteria weighted), then averaged with reviewer weights; missing
  reviewer submissions are excluded from the denominator and reported in the
  result (`missingReviewers[]`), never counted as 0.
- **Mid-cycle target change** (`br056`): when a goal has versions v1 (until
  date d) and v2 (from d), the final achievement score for the period is the
  duration-weighted proportion: `Σ(achievement_v * days_v) / Σ(days_v)`.
- **Composite rating**: `overallRating = kpiScore * (kpiWeight/100) +
competencyScore * (competencyWeight/100)` using cycle weights.
- **Competency gap** (`br058`): leveled: `expected - current`; binary:
  `required && current < expected ? 1 : 0`; missing -> `null` + incomplete.
- **Rating scale** (`br055`): default 1–5; 1–10 only when tenant config
  enables it; input must be integer within scale.

## 4. Visibility

- Employee sees own reviews (aggregate + own raw self), own gaps, own plans,
  career path for own position, and peer feedback only aggregated/anonymous
  (never reviewer identity for PEER reviews unless `PERFORMANCE.peer_anonymous`
  is set to false in tenant config).
- Manager sees direct reports' reviews, gaps, plans.
- HRD sees all in company; audit/reporting extend by scope.
- Calibration notes are HRD/calibrator only.
- Bonus feed: closed cycle results are readable by Payroll through
  `getCycleResultsForBonus` (no payout computed here).

## 5. Screens

- `/performance` (HRD: cycles list, create/publish/close dialog).
- `/performance/cycles/[id]`: participants, review progress, distribution,
  calibration table.
- `/performance/my`: my goals, self/peer assessment forms, my result.
- `/performance/team`: manager's reports and assessment forms.
- `/performance/competency`: frameworks, mappings, gap results.
- `/performance/development`: my/team development plans.
- `/performance/career`: career paths and readiness view.

## 6. Acceptance checks

1. Cycle config validates weights sum and windows; publish snapshots
   participants and enqueues `performance.cycle.published`.
2. Goals: weights must total 100; changing a target creates a version and
   recalculates proportionally while keeping original versions.
3. Self assessment by the employee; manager assessment by the PRIMARY manager
   only; scores outside the active scale are rejected (`SCORE_OUT_OF_RANGE`);
   closed window -> `ASSESSMENT_WINDOW_CLOSED`; resubmission is idempotent.
4. Aggregation matches the formulas with unit tests (weights, excluded zero
   weights, missing 360 reviewers excluded and reported); raw scores never
   overwritten.
5. Calibration disabled -> `CALIBRATION_NOT_ENABLED`; enabled -> calibrated
   rating stored separately and shown in final rating.
6. Closing a cycle with outstanding reviews and no waiver -> `CONFLICT_STATE`;
   after resolution reviews are FINAL and cycle CLOSED.
7. Competency gap generation skips positions without mappings and flags
   incomplete data instead of inventing gaps.
8. Development plan approval routes through the workflow; approval activates.
9. Peer reviewer identities are hidden in the employee's view by default.
10. Visibility: employee cannot read another employee's review
    (`FORBIDDEN_SCOPE`); manager limited to direct reports; HRD company scope.
