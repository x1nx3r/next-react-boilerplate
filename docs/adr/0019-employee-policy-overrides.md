# 0019 — Per-employee WFH and leave quota overrides

- Status: accepted
- Date: 2026-12-29

## Context

Tenant/company policy covered WFH enablement, one monthly WFH quota and
leave-type annual quotas, but there was no per-employee override. HR needed
exceptions per employee, weekly as well as monthly WFH quota periods, and
leave quotas per employee and period year. Existing leave balances and ledger
entries must stay intact.

## Decision

- Policy resolution is layered: employee overrides win, then company config,
  then tenant config, then code defaults. An employee WFH override can enable
  WFH even when company policy disables it.
- WFH policy supports either a monthly or weekly quota, resetting each period
  with no carry-forward. Weekly periods are Monday–Sunday calendar weeks in
  the site timezone. Employee overrides store effective-dated rows
  (`EmployeeWfhPolicy`) with nullable access, period and limit fields; null
  fields inherit policy. `0` days means unlimited, matching existing policy.
- WFH quota is counted from distinct valid `WFH` work dates in the current
  month or calendar week, excluding the work date being punched.
- Leave quota overrides are keyed by employee, leave type and period year
  (`EmployeeLeaveQuotaOverride`) with a decimal annual quota, reason,
  optimistic version and audit snapshots. Resolution uses the override when
  present, otherwise the leave type annual quota. The override drives accrual,
  request balance enforcement and displayed entitlement. Changing an override
  does not rewrite existing balance ledger rows or carry forward from another
  period.
- Permissions: WFH overrides require `hris.attendance.policy.manage` or
  `hris.config.manage`; leave quota overrides accept
  `hris.leave.policy.manage` or `hris.leave.balance.adjust`. Both require
  employee scope and a non-empty reason, and write immutable audit events.
- Employee profile `/people/[id]` gains an attendance & leave tab for these
  overrides. Tenant/company defaults remain on `/attendance/settings`.

## Consequences

- No override rows preserve existing behavior and require no data backfill.
- Adding a leave override changes future accrual targets and effective
  entitlement; existing `opening`, `granted`, `pending`, `used` and ledger
  history are untouched. Administrators use existing balance adjustments for
  explicit opening corrections.
- WFH quota changes apply on their effective work date without mid-period
  proration.
