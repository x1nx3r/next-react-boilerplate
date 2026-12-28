# 0017 — Installable PWA baseline (config first)

- Status: accepted
- Date: 2026-12-28

## Context

The HRIS is a responsive web app served over HTTPS. It can be used on mobile
browsers, but it has no installable app metadata, no icon set for home-screen
installation and no offline behavior. The earlier delivery notes deferred
PWA/offline work. Caching authenticated pages or APIs in a service worker
would risk exposing employee data on shared devices, so the installability
baseline and any later offline layer must be handled separately.

## Decision

- Add `src/app/manifest.ts` with the STC app name, standalone display, root
  scope, theme/background colors and 192/512/maskable icons. (The launch
  `start_url` was later changed to `/me/attendance` by ADR 0023.)
- Generate the PWA icons and 180x180 Apple touch icon from the committed STC
  logo with `scripts/generate-pwa-icons.mjs`.
- Add root `viewport` theme colors and `appleWebApp` metadata so the installed
  shell uses the app branding.
- Allow only `/manifest.webmanifest` through the unauthenticated proxy gate.
- Do not add a service worker, offline cache or push notifications in this
  phase. Any future service worker must never cache authenticated HTML, RSC
  responses, API responses or employee data; it may cache only public static
  assets and a public offline fallback.

## Consequences

- On HTTPS, browsers can install the app to the home screen with the STC icon
  and standalone shell.
- Offline use, background sync and push notifications remain unavailable until
  a later, separately reviewed phase.
- Future service-worker work must preserve the private-data cache boundary
  above.
