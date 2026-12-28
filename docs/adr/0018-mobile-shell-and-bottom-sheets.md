# 0018 — Mobile-first shell, Me/Work MVP and bottom sheets

- Status: accepted
- Date: 2026-12-28

## Context

The responsive desktop shell was usable on phones but not comfortable for the
daily employee tasks in the Me and Work sections. The mobile sidebar was an
off-canvas sheet that duplicated primary destinations, the header was crowded,
attendance actions sat behind a long desktop card, and tables such as payslips
required horizontal scrolling.

## Decision

- Add a mobile-only fixed bottom navigation with four permission-aware tabs:
  Attendance (`/me/attendance`), Leave (`/me/leave`), Work (Approvals for
  approvers, Notifications otherwise) and Me (`/me`).
- Add a `/me` hub page for profile, attendance, leave, payslips, account
  settings and sign out; keep the full sidebar accessible from the mobile
  header menu.
- Collapse the desktop sidebar by default and remember the `sidebar_state`
  cookie; mobile keeps the existing sidebar sheet behind the header menu.
- Use the existing `Sheet` primitive with `side="bottom"` for short mobile
  actions instead of centered dialogs: attendance punch, leave cancellation,
  and approval decisions. Long forms such as a new leave request remain
  dedicated pages.
- Keep desktop layouts, data flows, permissions and server actions unchanged;
  mobile behavior is layered with responsive classes and client components.

## Consequences

- Mobile users get primary destinations within thumb reach and bottom-sheet
  flows for camera/geolocation attendance and decisions.
- Desktop keeps the table/card layouts and sidebar behavior, with the sidebar
  starting collapsed until expanded.
- Other modules (People, Payroll, Hiring, Performance, Reports, Admin) remain
  reachable through the menu and are outside this mobile MVP.
