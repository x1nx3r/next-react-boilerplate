# 0023 — PWA launch entry point is My Attendance

- Status: accepted
- Date: 2026-12-29

## Context

The installed PWA opened `/`, which redirects signed-in users to `/dashboard`.
For mobile employees the primary installed-app task is clocking in and out on
`/me/attendance`, which is also the mobile post-login landing page.

## Decision

- Set the web app manifest `start_url` to `/me/attendance` while keeping the
  manifest `id`, `scope` and display mode unchanged so installed apps retain
  their identity and continue to work on every app route.
- Unauthenticated launches still pass through the session gate: `/me/attendance`
  redirects to `/login?next=/me/attendance`, and sign-in returns to My
  Attendance.
- The root `/` redirect and desktop post-login path are unchanged.

## Consequences

- Opening the installed PWA lands on My Attendance for signed-in employees.
- Existing installs pick up the new launch route when the browser refreshes
  the manifest.
- Browsers may take a launch/refresh cycle to apply the new manifest start URL
  to an already-installed shortcut.
