# 52 — Professional XLSX report exports

- Date: 2027-01-01
- Status: deployed to trial (`859ab10`); production not deployed yet
- Builds on: [`51-data-table-p3-p4-migration.md`](51-data-table-p3-p4-migration.md)

## 1. Library and packaging

- Report XLSX generation now uses **ExcelJS `4.4.0`** (MIT) instead of the
  minimal in-house OOXML writer. The custom writer (`src/lib/export/xlsx.ts`)
  remains for the legacy People directory export and its existing tests.
- `next.config.ts` marks `exceljs` as a Next `serverExternalPackages` entry so
  the standalone build keeps it server-side instead of bundling its optional
  streaming readers through Turbopack. The traced standalone output includes
  `exceljs` and its runtime dependencies.
- `package.json` scopes overrides to ExcelJS:
  - `unzipper` `0.12.5` (clears the Zip Slip advisory on the dependency chain).
  - `uuid` `11.1.1` (clears the buffer-bounds advisory).
    After the overrides, `npm audit --omit=dev` no longer reports advisories on
    the ExcelJS dependency chain. Existing unrelated repository advisories are
    unchanged.
- `renderReportXlsx` and `renderArtifactForFormat` are now async because
  ExcelJS writes the ZIP package asynchronously; the export processor awaits
  the artifact before storage upload.

## 2. Workbook structure

Every report export produces three sheets:

1. **`Summary`**
   - Branded title bar (`#0D253D`) with the humanized report title.
   - Company and tenant line.
   - Report key line.
   - Red `CONFIDENTIAL` banner when the report is sensitive.
   - Report Information block: report title, key, period, generated timestamp
     (UTC), rows exported, export job ID, classification.
   - Active Filters table with humanized filter labels and formatted values.
   - Columns Included glossary: display label, field key, data type and
     Standard/Sensitive classification. Only visible result columns are listed,
     so permission-restricted and masked columns never leak into the summary.
   - Portrait print setup, gridlines hidden, footer with page numbers.

2. **`Report`**
   - Header row keeps raw field keys as cell values for backward compatibility
     with existing downloads, tests and machine consumers. Each header cell has
     a cell note with its display label.
   - Deep navy header with white bold text, purple bottom accent border, wrapped
     headers and a 30 pt row height.
   - Frozen header row and first column, autofilter across the header range,
     hidden gridlines.
   - Banded rows (`#F8FAFC` every second row), light borders, Calibri 10 body
     text.
   - Numeric and currency columns right-aligned with number formats
     (`#,##0.##`, `#,##0.00`); dates/datetimes centered with date formats;
     text/long text/code columns wrap.
   - Typed cells for values already returned as numbers/booleans; string values
     stay text so IDs, codes, bank accounts, statutory numbers and salary
     strings keep their leading zeros and exact decimal representation.
   - Status/flag cells receive subtle semantic fills:
     - green for positive states (`ACTIVE`, `PAID`, `APPROVED`, `DONE`, ...),
     - red for negative states (`FAILED`, `REJECTED`, `EXPIRED`, `REVOKED`,
       flagged true, ...),
     - neutral gray for pending/draft states,
     - amber for pending/warning values.
   - Column widths computed from type and sampled cell content with per-type
     minimum/maximum bounds.
   - Landscape print setup: A4, fit to one page wide, repeat header row,
     header/footer with company, report title, generated time, confidentiality
     and page numbers.

3. **`Metadata`**
   - Existing machine keys remain byte-for-byte compatible:
     `report`, `reportKey`, `exportJobId`, `generatedAt`, `rowCount`, `filters`.
   - Added safe context keys: `companyName`, `tenantName`, `sensitive`.
   - Styled header, frozen header row, wrapped values, autofilter, hidden
     gridlines and print setup.

## 3. Compatibility and safety

- `Report` sheet headers remain raw field keys (`employeeCode`, `legalName`,
  ...) and cell string values remain unchanged, so existing XLSX consumers,
  reporting parity tests and legacy-vs-report comparisons keep working.
- `Metadata` field order and exact values used by tests/automation remain
  intact; new fields append after the original six.
- Sensitive/restricted fields never enter the Summary glossary or filters
  beyond the existing sanitized report filters.
- Formula-like strings such as `=SUM(A1:A2)` are written as plain strings,
  not formulas.
- ExcelJS writes shared strings; the test helper now resolves
  `xl/sharedStrings.xml` (`t="s"`) while still supporting the custom writer's
  inline strings.

## 4. Verification

- `make lint` passes (ESLint, i18n parity, Prettier, TypeScript).
- `npm run build` passes with `exceljs` externalized for the server bundle.
- Report XLSX tests:
  - `tests/unit/reporting-xlsx.test.ts` loads the generated workbook through
    ExcelJS and asserts sheet order, Summary branding/content, frozen panes,
    autofilter, print setup, widths, header styling/notes, numeric alignment
    and formats, status fills, whitespace preservation and formula-like string
    safety.
  - Existing `xlsx.test.ts` (custom writer), `reporting-catalog.test.ts`,
    `reporting-db.test.ts` (export processing, masking/privacy parity) and
    `people-export.test.ts` all pass.
- Performance check: rendering 5,000 rows × 10 columns completed in ~0.64 s
  locally (output ~214 KB).

## 5. Scope notes

- This change covers report export artifacts (`/reports/[key]`, export requests
  and downloads). The legacy People directory export (`src/lib/people/export.ts`)
  continues to use the existing lightweight writer and raw report conventions.
- ExcelJS syntax/highlighting is applied with explicit styles rather than
  Excel conditional-formatting rules so the colors render consistently in
  Excel, LibreOffice and Google Sheets.
