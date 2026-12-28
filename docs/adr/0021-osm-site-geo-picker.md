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
- Provide zoom and recenter controls, a live selected-coordinate/radius badge,
  manual latitude/longitude inputs that remain authoritative, and an
  OpenStreetMap attribution link.
- Extend the application CSP `img-src` allowlist with
  `https://tile.openstreetmap.org` only.

## Consequences

- Admins can click the map to fill coordinates and still edit them manually.
- The browser must be able to reach `tile.openstreetmap.org` for map tiles; the
  coordinate fields and form continue to work without it.
