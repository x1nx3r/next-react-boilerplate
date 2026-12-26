#!/usr/bin/env node
/**
 * Verifies the W9.0 manual foundation: source layout, sample PDF internals,
 * determinism and PII hygiene. Exit code 0 only when every check passes.
 *
 * Usage: node scripts/manual/verify.mjs [--role sample-role] [--no-rebuild]
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inspectPdf, squash } from "./lib/pdf.mjs";
import {
  BASE_VERSION,
  EVIDENCE_ROOT,
  MANUAL_ROOT,
  ROLE_CATALOG,
  ROLES_ROOT,
  SHARED_ROOT,
  SLICE_ROLE_IDS,
  distPathFor,
} from "./lib/roles.mjs";

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const A4_TOLERANCE = 1.5;
const FIXED_DATE = "D:20260101000000+00'00'";
const SEEDED_DEMO_EMAILS = new Set(
  ROLE_CATALOG.map((role) => role.demoAccount),
);

const EXPECTED_STRINGS = {
  en: [
    "Sample Role Manual",
    "How to use this manual",
    "Logging in",
    "Navigation and permission model",
    "Common errors",
    "Glossary",
    "Screenshot and annotation conventions",
    "Sample role at a glance",
    "Sample workflow",
    "Sample role glossary",
    "Table 1 — Seeded demo accounts",
    "Table 2 — Sidebar groups and their contents",
    "Table 3 — System roles",
    "Table 4 — Common page-level errors",
    "Table 5 — Sample capabilities",
    "Figure 1 — Sample dashboard wireframe",
    "Figure 2 — Sample annotated panel",
    "COPIED BY ROLE SLICES",
    "KEEP FIGURES HONEST",
    "NO REAL DATA",
    "Access scope",
    "STC HRIS · ROLE MANUAL SERIES",
  ],
  id: [
    "Panduan Peran Contoh",
    "Cara menggunakan panduan ini",
    "Masuk ke aplikasi",
    "Navigasi dan model izin",
    "Kesalahan umum",
    "Glosarium",
    "Konvensi tangkapan layar dan anotasi",
    "Sekilas peran contoh",
    "Alur kerja contoh",
    "Glosarium peran contoh",
    "Tabel 1 — Akun demo hasil seed",
    "Tabel 2 — Grup sidebar dan isinya",
    "Tabel 3 — Peran sistem",
    "Tabel 4 — Kesalahan tingkat halaman",
    "Tabel 5 — Kemampuan contoh",
    "Gambar 1 — Wireframe dasbor contoh",
    "Gambar 2 — Panel contoh beranotasi",
    "DISALIN OLEH SLICE PERAN",
    "JAGA KEJUJURAN GAMBAR",
    "TANPA DATA NYATA",
    "Cakupan akses",
    "STC HRIS · SERI PANDUAN PERAN",
  ],
};

const SHARED_CHAPTERS = [
  ["00-cover.md", null],
  ["01-how-to-use.md", "how-to-use"],
  ["02-login.md", "login"],
  ["03-navigation-and-permissions.md", "navigation-and-permissions"],
  ["04-common-errors.md", "common-errors"],
  ["05-glossary.md", "glossary"],
  ["06-screenshot-and-annotation-conventions.md", "screenshot-conventions"],
];

function parseArgs(argv) {
  const options = { role: "sample-role", rebuild: true };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--role") {
      options.role = argv[i + 1];
      i += 1;
    } else if (arg === "--no-rebuild") {
      options.rebuild = false;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else {
      throw new Error(`Unknown argument "${arg}".`);
    }
  }
  return options;
}

const checks = [];
const failures = [];

function check(name, condition, detail) {
  if (condition) {
    checks.push(name);
  } else {
    failures.push(detail ? `${name}: ${detail}` : name);
  }
}

function hasNormalized(text, needle) {
  return squash(text).includes(squash(needle));
}

function checkSourceLayout() {
  for (const locale of ["en", "id"]) {
    for (const [file, anchor] of SHARED_CHAPTERS) {
      const chapterPath = path.join(SHARED_ROOT, locale, file);
      const exists = fs.existsSync(chapterPath);
      check(`shared/${locale}/${file} exists`, exists);
      if (!exists) continue;
      const content = fs.readFileSync(chapterPath, "utf8");
      if (file === "00-cover.md") {
        check(
          `shared/${locale}/${file} has cover placeholders`,
          content.includes("{{manualTitle}}") &&
            content.includes("{{summary}}"),
        );
      } else {
        check(
          `shared/${locale}/${file} non-trivial`,
          content.trim().length > 60,
        );
      }
      if (anchor) {
        check(
          `shared/${locale}/${file} defines #${anchor}`,
          content.includes(`{#${anchor}}`),
        );
      }
    }
  }
  const stylePath = path.join(SHARED_ROOT, "styles", "manual.css");
  check("shared/styles/manual.css exists", fs.existsSync(stylePath));
  if (fs.existsSync(stylePath)) {
    const css = fs.readFileSync(stylePath, "utf8");
    for (const needle of [
      "@page",
      "Inter",
      "Instrument Serif",
      "break-before: page",
    ]) {
      check(`manual.css contains ${needle}`, css.includes(needle));
    }
  }
  for (const font of [
    "Inter-latin.woff2",
    "Inter-Italic-latin.woff2",
    "InstrumentSerif-400-latin.woff2",
    "OFL-Inter.txt",
    "OFL-InstrumentSerif.txt",
  ]) {
    check(
      `font asset ${font}`,
      fs.existsSync(path.join(SHARED_ROOT, "fonts", font)),
    );
  }
  for (const role of SLICE_ROLE_IDS) {
    const roleDir = path.join(ROLES_ROOT, role);
    const roleJsonPath = path.join(roleDir, "role.json");
    check(`role ${role}/role.json exists`, fs.existsSync(roleJsonPath));
    if (fs.existsSync(roleJsonPath)) {
      let roleJson = null;
      try {
        roleJson = JSON.parse(fs.readFileSync(roleJsonPath, "utf8"));
      } catch (error) {
        check(`role ${role}/role.json parses`, false, error.message);
      }
      if (roleJson) {
        check(
          `role ${role} has EN+ID titles`,
          Boolean(roleJson.title?.en && roleJson.title?.id),
        );
        check(
          `role ${role} status is skeleton`,
          roleJson.status === "skeleton",
          `status=${roleJson.status}`,
        );
        check(
          `role ${role} baseVersion`,
          roleJson.baseVersion === BASE_VERSION,
        );
      }
    }
    const conventionsPath = path.join(roleDir, "conventions.md");
    check(`role ${role}/conventions.md exists`, fs.existsSync(conventionsPath));
    if (fs.existsSync(conventionsPath)) {
      const conventions = fs.readFileSync(conventionsPath, "utf8");
      check(
        `role ${role} conventions names coverage command`,
        conventions.includes(`coverage.mjs --role ${role}`),
      );
      check(
        `role ${role} conventions names owned paths`,
        conventions.includes(`docs/manual/dist/${role}/`) &&
          conventions.includes(`docs/manual/evidence/${role}.md`),
      );
    }
    for (const locale of ["en", "id"]) {
      const localeDir = path.join(roleDir, locale);
      const files = fs.existsSync(localeDir)
        ? fs.readdirSync(localeDir).filter((name) => name.endsWith(".md"))
        : [];
      check(`role ${role}/${locale} has a skeleton chapter`, files.length >= 1);
      if (files.length > 0) {
        const content = fs.readFileSync(path.join(localeDir, files[0]), "utf8");
        check(
          `role ${role}/${locale} skeleton non-empty`,
          content.trim().length > 40,
        );
      }
    }
  }
  const sampleJsonPath = path.join(ROLES_ROOT, "sample-role", "role.json");
  check("sample-role/role.json exists", fs.existsSync(sampleJsonPath));
  if (fs.existsSync(sampleJsonPath)) {
    const sample = JSON.parse(fs.readFileSync(sampleJsonPath, "utf8"));
    check("sample-role is published", sample.status === "published");
  }
  check(
    "sample-role screenshot manifest exists",
    fs.existsSync(path.join(ROLES_ROOT, "sample-role", "screenshots.json")),
  );
  check(
    "docs/manual/README.md exists",
    fs.existsSync(path.join(MANUAL_ROOT, "README.md")),
  );
  check(
    "docs/manual/evidence/foundation.md exists",
    fs.existsSync(path.join(EVIDENCE_ROOT, "foundation.md")),
  );
}

function extractEmails(text) {
  return text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
}

function checkPii(label, text) {
  const emails = extractEmails(text);
  const unexpected = [
    ...new Set(emails.filter((email) => !SEEDED_DEMO_EMAILS.has(email))),
  ];
  check(
    `${label}: no unexpected emails`,
    unexpected.length === 0,
    unexpected.join(", "),
  );
  for (const [name, pattern] of [
    ["secret marker", /BETTER_AUTH_SECRET/],
    ["database url", /postgresql:\/\/[^\s)]+/],
    ["api key shape", /\b(?:sk|pk)_[A-Za-z0-9]{16,}\b/],
    ["bearer token", /\bBearer\s+[A-Za-z0-9._-]{20,}/],
    ["long phone number", /\+\d{10,}/],
  ]) {
    check(`${label}: no ${name}`, !pattern.test(text));
  }
}

function checkPdf(roleId, locale) {
  const pdfPath = distPathFor(roleId, locale);
  check(
    `${locale} PDF exists: ${path.relative(process.cwd(), pdfPath)}`,
    fs.existsSync(pdfPath),
  );
  if (!fs.existsSync(pdfPath)) return null;
  const buffer = fs.readFileSync(pdfPath);
  check(
    `${locale} PDF header`,
    buffer.subarray(0, 5).toString("latin1") === "%PDF-",
  );
  const info = inspectPdf(buffer);
  check(
    `${locale} has pages`,
    info.pageCount > 0,
    `pageCount=${info.pageCount}`,
  );
  check(
    `${locale} has substantial pages`,
    info.pageCount >= 8,
    `pageCount=${info.pageCount}`,
  );
  for (const page of info.pages) {
    const widthOk = Math.abs(page.width - A4_WIDTH) <= A4_TOLERANCE;
    const heightOk = Math.abs(page.height - A4_HEIGHT) <= A4_TOLERANCE;
    check(
      `${locale} page ${page.index} is A4 (${page.width.toFixed(1)}x${page.height.toFixed(1)}pt)`,
      widthOk && heightOk,
    );
  }
  check(
    `${locale} outline present`,
    info.outline.length > 0,
    `entries=${info.outline.length}`,
  );
  check(
    `${locale} outline substantial`,
    info.outline.length >= 20,
    `entries=${info.outline.length}`,
  );
  for (const entry of info.outline) {
    check(
      `${locale} bookmark page in range: ${entry.title}`,
      entry.page != null && entry.page >= 0 && entry.page < info.pageCount,
    );
  }
  const metadata = info.metadata;
  for (const field of ["Title", "Author", "Subject", "Keywords"]) {
    check(
      `${locale} metadata ${field}`,
      Boolean(metadata[field] && metadata[field].trim().length > 0),
    );
  }
  check(
    `${locale} metadata CreationDate normalized`,
    metadata.CreationDate === FIXED_DATE,
    metadata.CreationDate,
  );
  check(
    `${locale} metadata ModDate normalized`,
    metadata.ModDate === FIXED_DATE,
    metadata.ModDate,
  );
  check(
    `${locale} metadata Author`,
    metadata.Author === "STC HRIS",
    metadata.Author,
  );
  check(
    `${locale} metadata Title mentions role`,
    metadata.Title?.includes(
      locale === "en" ? "Sample Role Manual" : "Panduan Peran Contoh",
    ),
    metadata.Title,
  );
  const allText = info.pages.map((page) => page.text).join("\n");
  for (const needle of EXPECTED_STRINGS[locale]) {
    check(
      `${locale} text contains "${needle}"`,
      hasNormalized(allText, needle),
    );
  }
  const headerNeedle =
    locale === "en" ? "Sample Role · EN · W9.0" : "Peran Contoh · ID · W9.0";
  check(
    `${locale} running header has role + locale + base version`,
    hasNormalized(allText, headerNeedle),
  );
  const pageLabel = locale === "en" ? "Page 1 of" : "Halaman 1 dari";
  const totalLabel =
    locale === "en"
      ? `Page ${info.pageCount} of ${info.pageCount}`
      : `Halaman ${info.pageCount} dari ${info.pageCount}`;
  check(
    `${locale} footer page 1 of N`,
    hasNormalized(allText, `${pageLabel} ${info.pageCount}`),
  );
  check(`${locale} footer last page`, hasNormalized(allText, totalLabel));
  check(
    `${locale} cover brand`,
    hasNormalized(
      allText,
      locale === "en"
        ? "STC HRIS · ROLE MANUAL SERIES"
        : "STC HRIS · SERI PANDUAN PERAN",
    ),
  );
  check(
    `${locale} has embedded images`,
    info.images.length >= 2,
    `images=${info.images.length}`,
  );
  check(
    `${locale} images are large enough`,
    info.images.every((image) => image.width >= 1000 && image.height >= 600),
  );
  check(
    `${locale} image alt text in tagged PDF`,
    info.alt.length >= 2 && info.alt.some((alt) => /wireframe/i.test(alt)),
    `alt=${JSON.stringify(info.alt)}`,
  );
  check(`${locale} tagged PDF`, info.tagged);
  check(`${locale} PDF lang`, info.lang === locale, info.lang);
  const interFonts = info.fonts.filter((font) =>
    font.baseFont.includes("Inter"),
  );
  const instrumentFonts = info.fonts.filter((font) =>
    font.baseFont.includes("InstrumentSerif"),
  );
  check(`${locale} embeds Inter`, interFonts.length > 0);
  check(`${locale} embeds Instrument Serif`, instrumentFonts.length > 0);
  check(
    `${locale} all fonts embedded`,
    info.fonts.every((font) => font.embedded),
    info.fonts
      .filter((font) => !font.embedded)
      .map((font) => font.baseFont)
      .join(", "),
  );
  check(
    `${locale} internal links present`,
    info.linkAnnots.some((link) => link.internal),
  );
  check(
    `${locale} all link annotations are internal`,
    info.linkAnnots.every((link) => !link.external && link.internal),
  );
  // TOC page numbers must match the PDF outline for every chapter/section.
  const firstBodyPage = Math.min(
    ...info.outline
      .filter((entry) => entry.depth === 0 && entry.page > 0)
      .map((entry) => entry.page),
  );
  const tocText = info.pages
    .slice(1, firstBodyPage)
    .map((page) => page.text)
    .join("\n");
  const tocSquashed = squash(tocText);
  check(
    `${locale} TOC has no placeholder "00" entries`,
    !/(?:^|[^0-9])00(?:[^0-9]|$)/.test(tocSquashed),
  );
  for (const entry of info.outline) {
    if (entry.depth > 1) continue;
    if (entry.depth === 0 && entry.page === 0) continue;
    const expected = `${squash(entry.title)}${entry.page + 1}`;
    check(
      `${locale} TOC page ${entry.page + 1} for "${entry.title}"`,
      tocSquashed.includes(expected),
      expected,
    );
  }
  checkPii(
    `${locale} PDF`,
    `${allText}\n${Object.values(metadata).join("\n")}`,
  );
  return { pdfPath, buffer, info };
}

function checkDeterminism(roleId) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "manual-verify-"));
  try {
    execFileSync(
      process.execPath,
      [
        path.join(MANUAL_ROOT, "..", "..", "scripts", "manual", "build.mjs"),
        "--role",
        roleId,
        "--out",
        tmpDir,
      ],
      { stdio: "pipe" },
    );
    for (const locale of ["en", "id"]) {
      const committed = distPathFor(roleId, locale);
      const rebuilt = path.join(tmpDir, `manual-${roleId}-${locale}.pdf`);
      const hash = (file) =>
        crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
      if (!fs.existsSync(committed) || !fs.existsSync(rebuilt)) {
        check(`deterministic rebuild ${locale}`, false, "missing pdf");
        continue;
      }
      const same = hash(committed) === hash(rebuilt);
      check(
        `deterministic rebuild ${locale} byte-identical (${hash(committed).slice(0, 12)}…)`,
        same,
        `${hash(committed).slice(0, 12)} != ${hash(rebuilt).slice(0, 12)}`,
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(
      "Usage: node scripts/manual/verify.mjs [--role sample-role] [--no-rebuild]",
    );
    return;
  }
  checkSourceLayout();
  for (const locale of ["en", "id"]) {
    checkPdf(options.role, locale);
  }
  if (options.rebuild) checkDeterminism(options.role);

  for (const name of checks) console.log(`ok - ${name}`);
  for (const failure of failures) console.error(`FAIL - ${failure}`);
  console.log(
    `\nverify: ${checks.length} checks passed, ${failures.length} failed`,
  );
  if (failures.length > 0) process.exitCode = 1;
}

main();
