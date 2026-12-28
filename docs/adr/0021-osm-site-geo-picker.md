# 0021 — OpenStreetMap embed for site geofence picking

- Status: accepted
- Date: 2026-12-29

## Context

Create/edit site forms required typing latitude and longitude manually. The
team asked for an OpenStreetMap embed geo picker for the coordinates.

## Decision

- Render the OpenStreetMap `export/embed.html` map inside the site dialog with
  a fixed 16:10 aspect ratio and a transparent click overlay that converts the
  click position to latitude/longitude using Web Mercator interpolation.
- Keep Z/X/Y map tiles inside the OpenStreetMap iframe; no tile server, map SDK
  or API key is added to the application. The iframe must retain its default
  referrer behavior so OpenStreetMap tile requests are accepted.
- Provide zoom and recenter controls, a live selected-coordinate/radius badge,
  manual latitude/longitude inputs that remain authoritative, and an
  OpenStreetMap attribution link.
- Extend the application CSP `frame-src` allowlist with
  `https://www.openstreetmap.org` only.

## Consequences

- Admins can click the map to fill coordinates and still edit them manually.
- The browser must be able to reach `www.openstreetmap.org` for the map; the
  coordinate fields and form continue to work without it.
