# 0021 — OpenStreetMap embed for site geofence picking

- Status: accepted
- Date: 2026-12-29

## Context

Create/edit site forms required typing latitude and longitude manually. The
team asked for an OpenStreetMap embed geo picker for the coordinates.

## Decision

- Render OpenStreetMap raster tiles directly in the site dialog with a fixed
  16:10 Web Mercator view and a transparent click overlay that converts the
  click position to latitude/longitude. A native iframe embed was rejected
  because its embedded script/tile requests rendered blank in some browsers.
- Keep tile URLs on `https://tile.openstreetmap.org`; no map SDK or API key is
  added. Render the selected pin and geofence radius as overlays.
- Add explicit place search backed by Nominatim through an authenticated
  server route (`/api/v1/attendance/geocode`, `hris.attendance.site.manage`),
  with a per-actor rate limit, TTL cache, locale forwarding, viewbox bias and
  reverse geocoding for picked coordinates. Search runs on submit only, not
  per-keystroke autocomplete, to respect Nominatim usage policy.
- Add drag-to-pan, zoom/recenter controls, a “Use my location” geolocation
  action, selected result → pin/coordinates/address autofill, and keep manual
  latitude/longitude inputs authoritative. Provide an OpenStreetMap attribution
  link.
- Extend the application CSP `img-src` allowlist with
  `https://tile.openstreetmap.org` only; geocoding is server-side, so
  `connect-src` stays `'self'`.

## Consequences

- Admins can click the map to fill coordinates and still edit them manually.
- The browser must be able to reach `tile.openstreetmap.org` for map tiles; the
  coordinate fields and form continue to work without it.
