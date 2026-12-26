# Screenshot and annotation conventions {#screenshot-conventions}

## Capture harness {#capture-harness}

Screenshots are captured by `scripts/manual/capture.mjs`. The harness signs in
with the seeded demo account for the role, applies a fixed theme and locale,
visits the listed read-only pages and writes optimised WebP images into the
ignored cache under `.manus/manual/screenshots/`. It never edits source files.
The login temporarily creates an auth session row; in a `finally` block the
harness deletes every session row it created via Prisma and, when
`DATABASE_URL` is set, asserts that the database baseline (every public table's
row count and row hash) is identical before and after the run. Pass
`--no-db-check` to skip that assertion.

```sh
node scripts/manual/capture.mjs --role sample-role
```

### Deterministic output {#deterministic-capture}

Each capture freezes the browser clock at `2026-01-01T00:00:00.000Z` (override
with `--fixed-time`), pins the timezone to `UTC`, and fixes locale, light
theme, default colour theme and reduced motion. CSS animations/transitions and
the caret are disabled, chart animation is allowed to settle, and the harness
waits for network idle, fonts, decoded images and two identical consecutive
frames before it encodes WebP. Output files are compared by raw SHA-256.
Prove determinism for a role with the built-in self-test:

```sh
node scripts/manual/capture.mjs --self-test --role sample-role
```

The self-test captures the role twice into temporary directories, compares
every file SHA-256 (WebP and annotated WebP), asserts the database baseline is
identical before/after both runs and identical across runs, and removes the
temporary directories. If `--base-url` is not already serving an app, it starts
a local production server with `scripts/manual/lib/frozen-clock.cjs` preloaded
so server-rendered wall-clock values such as `As of {time}` do not vary between
runs. For a manually started server, load the same preload with
`NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs"` and
`MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z`.

## Viewports and locales {#viewports-and-locales}

Every listed page may be captured in four combinations:

- Desktop: viewport `1440x900`.
- Mobile: viewport `390x844`.
- Locales: `en` and `id` via the `locale` cookie.

The theme is fixed to light (`theme=light`) and the default colour theme
(`color-theme=default`) so screenshots do not drift between runs.

## Naming and cache {#naming}

Images are stored as:

```
.manus/manual/screenshots/<role>/<locale>/<viewport>/<name>.webp
```

An annotated variant is stored next to it as `<name>.annotated.webp`. Chapters
reference either variant with the `shot:` scheme:

```
::: figure {src="shot:sample-role/en/desktop/dashboard" alt="..." caption="..."}
:::
```

The build fails when a referenced screenshot is missing, so run the capture
harness before building a role manual.

## Annotation manifests {#annotation-manifests}

Annotations are declared in `docs/manual/src/roles/<role>/screenshots.json`
and applied by the harness — never by hand-editing images. Each entry names a
page, viewport, locale and a list of annotations:

```json
{
  "name": "dashboard",
  "path": "/dashboard",
  "annotations": [
    { "type": "box", "x": 24, "y": 120, "w": 320, "h": 180, "label": "1" },
    { "type": "arrow", "from": [640, 240], "to": [340, 200], "label": "2" },
    { "type": "label", "x": 640, "y": 320, "text": "Sidebar" }
  ]
}
```

- `box` — outline a region, optional numbered `label` badge.
- `arrow` — draw a pointer from `from` to `to`, optional label.
- `label` — place a text chip at `x`/`y`.

Coordinates are image pixels at device scale factor 1. Boxes use the accent
colour, arrows warning colour, and labels render as a small numbered badge.

## Privacy and alt text {#privacy}

- Only seeded demo data may appear: demo accounts, seeded employees and
  synthetic amounts. Never capture real names, emails, payroll values or tokens.
- Every figure needs descriptive `alt` text that states what the screenshot
  shows and why it matters; the build rejects figures without alt text.
- Keep the screenshot area free of browser chrome; the harness captures the
  page viewport only.
