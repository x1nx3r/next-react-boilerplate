# PWA baseline

The app ships the installability configuration only. On HTTPS, browsers can
install it to the home screen with the STC icon and open it in a standalone
window.

## Configuration

- Manifest: `src/app/manifest.ts` → `/manifest.webmanifest`
  - name: `Employee Platform - STC`
  - short name: `STC Employee`
  - standalone display, `start_url` `/me/attendance`, `scope` `/`
  - root `/` resolves the signed-in launch destination on the client so
    installs with a cached `/` start URL still open `/me/attendance`;
    post-login also treats standalone mode as mobile for the default path
  - icons: `/icons/icon-192.png`, `/icons/icon-512.png`,
    `/icons/icon-maskable-512.png`
- Apple touch icon: `src/app/apple-icon.png` (180×180, white background)
- Root metadata: `appleWebApp`, `applicationName`, and light/dark
  `themeColor` in `src/app/layout.tsx`
- The unauthenticated proxy allows exactly `/manifest.webmanifest`; every
  other app route keeps the existing session gate.

## Regenerating icons

Icons are generated from `public/stc-logo.png`:

```bash
node scripts/generate-pwa-icons.mjs
```

The script writes `public/icons/icon-192.png`,
`public/icons/icon-512.png`, `public/icons/icon-maskable-512.png` and
`src/app/apple-icon.png`. The maskable and Apple icons are padded on white so
the logo stays inside the safe zone.

## Not included yet

- Service worker and offline fallback
- Offline attendance queue
- Web push notifications

When a service worker is added, it must not cache authenticated HTML, RSC
payloads, API responses or employee data. Cache only public static assets and
a public offline page. See ADR 0017.
