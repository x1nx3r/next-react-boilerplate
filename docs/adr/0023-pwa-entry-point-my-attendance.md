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
- Existing installs may still launch with a cached `/` start URL. The signed-in
  root page therefore resolves the destination on the client using standalone
  display mode: installed apps go to `/me/attendance`, browsers go to
  `/dashboard`.
- Unauthenticated launches still pass through the session gate: `/me/attendance`
  redirects to `/login?next=/me/attendance`, and sign-in returns to My
  Attendance. Standalone display mode also selects My Attendance as the
  post-login fallback regardless of viewport width.
- The browser `/` redirect and desktop post-login path are otherwise unchanged.

## Consequences

- Opening the installed PWA lands on My Attendance for signed-in employees.
- Existing installs pick up the new launch route when the browser refreshes
  the manifest.
- Browsers may take a launch/refresh cycle to apply the new manifest start URL
  to an already-installed shortcut.
