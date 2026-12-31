# 0025 — Module sidebar with per-module submodule hubs

- Status: accepted
- Date: 2026-12-31
- Supersedes: [0024](0024-navigation-hub-and-card-grid.md)

## Context

ADR 0024 proposed a single global `/modules` hub and a three-link sidebar
(Dashboard, Modules, Approvals). That removed the module-level structure the
boss sketch intends: **modules remain in the sidebar, and each module owns a
hub page where its submodules are cards**. The survey in
[`docs/hris/46-navigation-hub-survey.md`](../hris/46-navigation-hub-survey.md)
contains the inventory and role visibility counts.

## Decision

1. **Sidebar keeps modules as direct entries grouped under Modules.**
   - Home: Dashboard (`/dashboard`)
   - Modules: My workspace, People, Attendance & leave, Payroll, Hiring,
     Performance (hidden via `PERFORMANCE_NAV_HIDDEN`), Reports, Administration
   - Work: Approvals (`/approvals`) when the actor has an approval permission

   A module entry appears only when the actor can see at least one of its
   submodules. The sidebar renders the module group with at most 8 module
   entries (7 while Performance is hidden) instead of every submodule link.

2. **Each module has its own hub page `/modules/<slug>`.**
   The page shows the module title and description followed by a 1/2/3-column
   card grid of its submodules. Cards are real links to the existing routes;
   permissions reuse `canSeeNavItem`. Module slugs: `my-workspace`, `people`,
   `attendance-leave`, `payroll`, `hiring`, `performance`, `reports`,
   `administration`. `/modules` shows the first visible module hub.

3. **Submodule cards are grouped by module in `navigation.ts`.**
   `moduleDefinitions` owns the module metadata and submodule arrays;
   `filterModules` filters them by permission and the Performance flag.
   `navGroups` remains the route breadcrumb registry. `ModuleCard` renders
   consistent cards with icon, title, description and chevron.

4. **Preserve existing behavior.**
   Existing page URLs, permission guards, mobile bottom navigation, `/me`
   hub, notifications placement, and post-login landing (ADR 0023) do not
   change. Breadcrumbs resolve module hub routes and keep submodule context.

## Consequences

- Sidebar density drops from up to 31 links to 10 module entries plus
  Approvals and Dashboard while modules remain one click from their hub.
- Every module has a consistent, permission-filtered hub landing surface.
- Performance remains one flag (`PERFORMANCE_NAV_HIDDEN`) hiding its sidebar
  entry and module hub.
- New hub copy (module descriptions, section titles and card descriptions)
  exists in both `en.json` and `id.json`, with the UI-hardening ledger updated.
