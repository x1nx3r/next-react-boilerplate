# 0024 — Navigation hub and card-grid layout

- Status: superseded by [0025](0025-module-sidebar-with-submodule-hubs.md)
- Date: 2026-12-31

## Context

The desktop sidebar has grown into a full module directory: Platform Admin sees
31 items across 8 visible groups, Auditor 23 and HRD 16 (Performance is
temporarily hidden). That makes the persistent navigation noisy and duplicates
the role of module landing pages.

The boss's target sketch is a narrow left sidebar with a right-hand page that
has a section title, subtitles and 3-column rows of cards. The cards are
navigation shortcuts, so the sidebar only needs a few direct links.

The full inventory, route mapping and role counts are in
[`docs/hris/46-navigation-hub-survey.md`](../hris/46-navigation-hub-survey.md).

## Decision

Adopt a **hub-and-spoke navigation** model:

1. **Keep the sidebar short.** It contains only:
   - Dashboard (`/dashboard`)
   - Modules (`/modules`) — the card-grid hub
   - Approvals (`/approvals`) when the user has an approval permission

   Account menu, settings, notifications and the mobile bottom bar keep their
   current behaviour.

2. **Add a `/modules` hub page** with a page title, subtitle, and permission-
   filtered sections of clickable cards. Cards reuse the existing `NavItem`
   icons, labels, permission checks and order; the hub adds only section
   grouping and short descriptions. Responsive grid: 1 column on mobile,
   2 on tablet, 3 on desktop.

3. **Hub sections:**
   - My workspace: My profile, My attendance, My leave, My payslips
   - People: Directory, Organization
   - Attendance & leave: Attendance, Leave types, Attendance settings
   - Payroll: Periods & runs, Salary components, Payroll settings,
     Compensations, Adjustments, Payslips
   - Hiring: Vacancies, Pipeline, Candidates, Interviews, Offers
   - Performance: Cycles, My performance, Team reviews, Competency,
     Development, Career — hidden while the existing Performance group has
     `hidden: true`
   - Reports: Reports, Exports
   - Administration: Users, Roles, Access scopes, Companies, Audit log,
     Workflows, Configuration

4. **Reuse existing guards and data.** Do not add new permissions. Filter
   cards with the existing `canSeeNavItem` / `filterNavItems` logic, hide
   empty sections, and preserve the `hidden` flag on navigation groups.
   Existing page guards, route URLs, mobile bottom navigation, `/me` hub,
   notification placement and post-login redirects do not change.

5. **Preserve module context.** Breadcrumbs remain the in-page context.
   `Modules` in the sidebar stays available on module routes; selecting a card
   navigates to the existing route unchanged.

## Consequences

- Sidebar clutter drops from up to 31 links to at most 3 direct destinations.
- Module discovery moves to a consistent card grid grouped by domain; roles
  with fewer permissions see a smaller, automatically filtered hub.
- The Performance kill switch remains one `hidden` flag in
  `src/config/navigation.ts` and hides both sidebar and hub.
- Implementation needs new hub copy (section subtitles and card descriptions)
  in both `en.json` and `id.json`, an updated `ui-hardening-w8d` ledger count,
  and tests for permission filtering/empty-section hiding.
- The `/dashboard` overview remains the desktop landing page; the hub is an
  explicit destination from the sidebar, not a replacement for dashboard
  charts/analytics.

## Follow-up implementation checklist

1. Add a `HUB_SECTIONS` / `filterHubSections` model in
   `src/config/navigation.ts` derived from existing nav items.
2. Add `/modules` page and card component using existing `Card` primitives,
   Altics icons and semantic tokens.
3. Reduce the sidebar to Dashboard, Modules and conditional Approvals; keep
   `filterSidebarNavGroups` and update navigation tests.
4. Add both-locale hub strings, update the UI-hardening ledger, and add
   source/unit tests for permission filtering and the hidden Performance flag.
5. Verify responsive layout (375px, tablet, desktop), keyboard focus and empty
   states, then update manual screenshots if the implemented UI changes the
   documented navigation.
