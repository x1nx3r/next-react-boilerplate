#!/usr/bin/env node
/**
 * Verifies the role manual foundation and every role package generically:
 * source layout, published PDF internals, determinism, manifest/coverage
 * consistency and PII hygiene. Exit code 0 only when every check passes.
 *
 * Usage:
 *   node scripts/manual/verify.mjs                 # all roles
 *   node scripts/manual/verify.mjs --role <role>   # one role
 *   node scripts/manual/verify.mjs --no-rebuild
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
  LOCALE_LABEL,
  LOCALE_NAME,
  MANUAL_ROOT,
  REPO_ROOT,
  ROLE_CATALOG,
  ROLES_ROOT,
  SCREENSHOT_ROOT,
  SHARED_ROOT,
  distPathFor,
} from "./lib/roles.mjs";
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const A4_TOLERANCE = 1.5;
const FIXED_DATE = "D:20260101000000+00'00'";
const SEEDED_DEMO_EMAILS = new Set(
  ROLE_CATALOG.map((role) => role.demoAccount),
);
const SHARED_EXPECTED_STRINGS = {
  en: [
    "How to use this manual",
    "Logging in",
    "Navigation and permission model",
    "Common errors",
    "Glossary",
    "Screenshot and annotation conventions",
    "Table 1 — Seeded demo accounts",
    "Table 2 — Sidebar groups and their contents",
    "Table 3 — System roles",
    "Table 4 — Common page-level errors",
    "Access scope",
    "STC HRIS · ROLE MANUAL SERIES",
  ],
  id: [
    "Cara menggunakan panduan ini",
    "Masuk ke aplikasi",
    "Navigasi dan model izin",
    "Kesalahan umum",
    "Glosarium",
    "Konvensi tangkapan layar dan anotasi",
    "Tabel 1 — Akun demo hasil seed",
    "Tabel 2 — Grup sidebar dan isinya",
    "Tabel 3 — Peran sistem",
    "Tabel 4 — Kesalahan tingkat halaman",
    "Cakupan akses",
    "STC HRIS · SERI PANDUAN PERAN",
  ],
};
const SAMPLE_EXPECTED_STRINGS = {
  en: [
    "Sample Role Manual",
    "Sample role at a glance",
    "Sample workflow",
    "Sample role glossary",
    "Table 5 — Sample capabilities",
    "Figure 1 — Sample dashboard wireframe",
    "Figure 2 — Sample annotated panel",
    "COPIED BY ROLE SLICES",
    "KEEP FIGURES HONEST",
    "NO REAL DATA",
  ],
  id: [
    "Panduan Peran Contoh",
    "Sekilas peran contoh",
    "Alur kerja contoh",
    "Glosarium peran contoh",
    "Tabel 5 — Kemampuan contoh",
    "Gambar 1 — Wireframe dasbor contoh",
    "Gambar 2 — Panel contoh beranotasi",
    "DISALIN OLEH SLICE PERAN",
    "JAGA KEJUJURAN GAMBAR",
    "TANPA DATA NYATA",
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
const VIEWPORT_NAMES = new Set(["desktop", "mobile"]);
function parseArgs(argv) {
  const options = { role: null, rebuild: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--role") {
      options.role = argv[i + 1];
      i += 1;
    } else if (arg === "--no-rebuild") {
      options.rebuild = false;
    } else if (arg === "--rebuild") {
      options.rebuild = true;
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
let currentRole = null;
function prefix() {
  return currentRole ? `${currentRole} ` : "";
}
function check(name, condition, detail) {
  const label = `${prefix()}${name}`;
  if (condition) {
    checks.push(label);
  } else {
    failures.push(detail ? `${label}: ${detail}` : label);
  }
}
function hasNormalized(text, needle) {
  return squash(text).includes(squash(needle));
}
function listRoleIdsOnDisk() {
  if (!fs.existsSync(ROLES_ROOT)) return [];
  return fs
    .readdirSync(ROLES_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(ROLES_ROOT, name, "role.json")))
    .sort();
}
function markdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => path.join(dir, name));
}
function readRolePackage(roleId) {
  const roleDir = path.join(ROLES_ROOT, roleId);
  const roleJsonPath = path.join(roleDir, "role.json");
  const roleJson = JSON.parse(fs.readFileSync(roleJsonPath, "utf8"));
  const catalog = ROLE_CATALOG.find((entry) => entry.id === roleId) ?? null;
  return {
    id: roleId,
    dir: roleDir,
    json: roleJson,
    catalog,
    status: roleJson.status ?? "skeleton",
    baseVersion: roleJson.baseVersion ?? BASE_VERSION,
    title: {
      en: roleJson.title?.en ?? catalog?.title.en ?? roleId,
      id: roleJson.title?.id ?? catalog?.title.id ?? roleId,
    },
    summary: roleJson.summary ?? { en: "", id: "" },
    audience: roleJson.audience ?? { en: "", id: "" },
    roleCodes: roleJson.roleCodes ?? catalog?.roleCodes ?? [],
    demoAccount: roleJson.demoAccount ?? catalog?.demoAccount ?? "",
  };
}
function manualTitleFor(role, locale) {
  const roleTitle = role.title[locale];
  return locale === "en"
    ? /role$/i.test(roleTitle)
      ? `${roleTitle} Manual`
      : `${roleTitle} Role Manual`
    : /^peran\b/i.test(roleTitle)
      ? `Panduan ${roleTitle}`
      : `Panduan Peran ${roleTitle}`;
}
function stripCodeFences(text) {
  return text.replace(/```[\s\S]*?```/g, "").replace(/~~~[\s\S]*?~~~/g, "");
}
function stripMarkdownHeading(text) {
  return text
    .replace(/\{#[^}]*\}/g, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
function applyPlaceholders(text, role, locale) {
  const values = {
    roleTitle: role.title[locale],
    manualTitle: manualTitleFor(role, locale),
    roleCodes: role.roleCodes.join(", "),
    demoAccount: role.demoAccount,
    baseVersion: role.baseVersion,
    locale,
    localeLabel: LOCALE_LABEL[locale],
    localeName: LOCALE_NAME[locale],
    summary: role.summary[locale] ?? "",
    audience: role.audience[locale] ?? "",
  };
  return text.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (whole, key) =>
    key in values ? values[key] : whole,
  );
}
function parseDirectiveAttrs(attrText) {
  const attrs = {};
  for (const match of attrText.matchAll(
    /([A-Za-z0-9_-]+)=(?:"([^"]*)"|'([^']*)')/g,
  )) {
    attrs[match[1]] = match[2] ?? match[3] ?? "";
  }
  return attrs;
}
function extractDirectives(role, locale, kind) {
  const sharedFiles = markdownFiles(path.join(SHARED_ROOT, locale));
  const roleFiles = markdownFiles(path.join(role.dir, locale));
  const files = [
    ...sharedFiles.filter((file) => path.basename(file).startsWith("00-")),
    ...sharedFiles.filter((file) => !path.basename(file).startsWith("00-")),
    ...roleFiles,
  ];
  const items = [];
  const re = new RegExp(`^:::[ \\t]*${kind}\\b([^\\n]*)`, "gm");
  for (const file of files) {
    const source = applyPlaceholders(
      stripCodeFences(fs.readFileSync(file, "utf8")),
      role,
      locale,
    );
    for (const match of source.matchAll(re)) {
      items.push(parseDirectiveAttrs(match[1]));
    }
  }
  return items;
}
function extractFigures(role, locale) {
  const directives = extractDirectives(role, locale, "figure").map((attrs) => ({
    alt: attrs.alt ?? "",
    caption: attrs.caption ?? "",
  }));
  const standalone = [];
  const files = markdownFiles(path.join(role.dir, locale));
  for (const file of files) {
    const source = stripCodeFences(fs.readFileSync(file, "utf8"));
    for (const match of source.matchAll(
      /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
    )) {
      standalone.push({ alt: match[1] ?? "", caption: match[3] ?? "" });
    }
  }
  return [...directives, ...standalone];
}
function extractTables(role, locale) {
  return extractDirectives(role, locale, "table").map((attrs) => ({
    caption: attrs.caption ?? "",
  }));
}
function extractHeadings(role, locale) {
  const sharedFiles = markdownFiles(path.join(SHARED_ROOT, locale)).filter(
    (file) => !path.basename(file).startsWith("00-"),
  );
  const roleFiles = markdownFiles(path.join(role.dir, locale));
  const headings = [];
  for (const file of [...sharedFiles, ...roleFiles]) {
    const source = applyPlaceholders(
      stripCodeFences(fs.readFileSync(file, "utf8")),
      role,
      locale,
    );
    for (const match of source.matchAll(/^(#{1,3})\s+(.+?)\s*#*\s*$/gm)) {
      const title = stripMarkdownHeading(match[2]);
      if (title) headings.push({ level: match[1].length, title });
    }
  }
  return headings;
}
function checkSharedLayout() {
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
  check(
    "docs/manual/README.md exists",
    fs.existsSync(path.join(MANUAL_ROOT, "README.md")),
  );
  check(
    "docs/manual/evidence/foundation.md exists",
    fs.existsSync(path.join(EVIDENCE_ROOT, "foundation.md")),
  );
  check(
    "docs/manual/evidence/tooling-fix.md exists",
    fs.existsSync(path.join(EVIDENCE_ROOT, "tooling-fix.md")),
  );
}
function checkRoleSource(roleId) {
  const roleDir = path.join(ROLES_ROOT, roleId);
  const roleJsonPath = path.join(roleDir, "role.json");
  check(`role.json exists`, fs.existsSync(roleJsonPath));
  if (!fs.existsSync(roleJsonPath)) return null;
  let role = null;
  try {
    role = readRolePackage(roleId);
  } catch (error) {
    check(`role.json parses`, false, error.message);
    return null;
  }
  check(
    `status is skeleton or published`,
    role.status === "skeleton" || role.status === "published",
    `status=${role.status}`,
  );
  check(`has EN+ID titles`, Boolean(role.title.en && role.title.id));
  check(`baseVersion`, role.baseVersion === BASE_VERSION);
  check(
    `has EN+ID summary and audience`,
    Boolean(
      role.summary.en &&
      role.summary.id &&
      role.audience.en &&
      role.audience.id,
    ),
  );
  if (role.catalog) {
    const actualCodes = [...(role.roleCodes ?? [])].sort();
    const catalogCodes = [...role.catalog.roleCodes].sort();
    check(
      `roleCodes match catalog`,
      JSON.stringify(actualCodes) === JSON.stringify(catalogCodes),
      `${JSON.stringify(role.roleCodes)} != ${JSON.stringify(role.catalog.roleCodes)}`,
    );
    check(
      `demoAccount matches catalog`,
      role.demoAccount === role.catalog.demoAccount,
      `${role.demoAccount} != ${role.catalog.demoAccount}`,
    );
  }
  const conventionsPath = path.join(roleDir, "conventions.md");
  check(`conventions.md exists`, fs.existsSync(conventionsPath));
  if (fs.existsSync(conventionsPath)) {
    const conventions = fs.readFileSync(conventionsPath, "utf8");
    check(
      `conventions names coverage command`,
      conventions.includes(`coverage.mjs --role ${roleId}`),
    );
    const ownsDist = conventions.includes(`docs/manual/dist/${roleId}/`);
    const ownsEvidence =
      roleId === "sample-role" ||
      conventions.includes(`docs/manual/evidence/${roleId}.md`);
    check(`conventions names owned paths`, ownsDist && ownsEvidence);
  }
  for (const locale of ["en", "id"]) {
    const localeDir = path.join(roleDir, locale);
    const files = markdownFiles(localeDir);
    check(`${locale} has at least one chapter`, files.length >= 1);
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      check(
        `${locale}/${path.basename(file)} non-empty`,
        content.trim().length > 40,
      );
    }
  }
  return role;
}
function pathMatchesRoute(shotPath, route) {
  const clean = (value) => {
    const withoutQuery = String(value).split(/[?#]/)[0];
    return withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, "") : "/";
  };
  const shotSegments = clean(shotPath).split("/").filter(Boolean);
  const routeSegments = clean(route).split("/").filter(Boolean);
  if (shotSegments.length !== routeSegments.length) return false;
  return routeSegments.every((segment, index) =>
    /^\[.+\]$/.test(segment)
      ? Boolean(shotSegments[index])
      : segment === shotSegments[index],
  );
}
function validateAnnotations(label, annotations) {
  if (annotations === undefined) return;
  check(`${label} annotations is an array`, Array.isArray(annotations));
  if (!Array.isArray(annotations)) return;
  annotations.forEach((item, index) => {
    const entry = `${label} annotation ${index + 1}`;
    check(`${entry} is an object`, Boolean(item) && typeof item === "object");
    if (!item || typeof item !== "object") return;
    check(
      `${entry} type is valid`,
      ["box", "arrow", "label"].includes(item.type),
      `type=${item.type}`,
    );
    if (item.type === "box") {
      check(
        `${entry} has numeric geometry`,
        [item.x, item.y, item.w, item.h].every(
          (value) => typeof value === "number" && Number.isFinite(value),
        ),
      );
    } else if (item.type === "arrow") {
      check(
        `${entry} has from/to points`,
        Array.isArray(item.from) &&
          item.from.length === 2 &&
          item.from.every((value) => typeof value === "number") &&
          Array.isArray(item.to) &&
          item.to.length === 2 &&
          item.to.every((value) => typeof value === "number"),
      );
    } else if (item.type === "label") {
      check(
        `${entry} has position and text`,
        typeof item.x === "number" &&
          typeof item.y === "number" &&
          typeof item.text === "string" &&
          item.text.length > 0,
      );
    }
  });
}
function checkCoverageAndManifest(role) {
  const manifestPath = path.join(role.dir, "screenshots.json");
  const hasManifest = fs.existsSync(manifestPath);
  if (!hasManifest && role.status !== "published") return;
  if (role.catalog) {
    let report = null;
    try {
      const output = execFileSync(
        process.execPath,
        [
          path.join(REPO_ROOT, "scripts", "manual", "coverage.mjs"),
          "--role",
          role.id,
          "--json",
        ],
        {
          cwd: REPO_ROOT,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      report = JSON.parse(output);
    } catch (error) {
      check(`coverage.mjs --role ${role.id} --json runs`, false, error.message);
    }
    if (report) {
      check(`coverage role id matches`, report.role?.id === role.id);
      check(
        `coverage role title matches package`,
        report.role?.title?.en === role.title.en &&
          report.role?.title?.id === role.title.id,
        `${JSON.stringify(report.role?.title)} != ${JSON.stringify(role.title)}`,
      );
      check(
        `coverage roleCodes match package`,
        JSON.stringify([...(report.role?.roleCodes ?? [])].sort()) ===
          JSON.stringify([...(role.roleCodes ?? [])].sort()),
      );
      check(
        `coverage demoAccount matches package`,
        report.role?.demoAccount === role.demoAccount,
      );
      const gaps = report.gaps ?? {};
      check(
        `coverage has no missing role codes`,
        Array.isArray(gaps.missingRoleCodes) &&
          gaps.missingRoleCodes.length === 0,
        JSON.stringify(gaps.missingRoleCodes),
      );
      check(
        `coverage demo account exists in seed`,
        gaps.demoAccountMissingFromSeed !== true,
      );
      check(
        `coverage has no missing nav routes`,
        Array.isArray(gaps.navRoutesMissing) &&
          gaps.navRoutesMissing.length === 0,
        JSON.stringify(gaps.navRoutesMissing),
      );
      for (const key of [
        "unknownNavTokens",
        "unknownPageTokens",
        "unknownActionTokens",
      ]) {
        check(
          `coverage has no ${key}`,
          Array.isArray(gaps[key]) && gaps[key].length === 0,
          JSON.stringify(gaps[key]),
        );
      }
      if (hasManifest) {
        let manifest = null;
        try {
          manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
        } catch (error) {
          check(`screenshots.json parses`, false, error.message);
        }
        if (manifest) {
          check(
            `screenshots.json role matches`,
            manifest.role === role.id,
            `role=${manifest.role}`,
          );
          check(
            `screenshots.json has shots`,
            Array.isArray(manifest.shots) && manifest.shots.length > 0,
          );
          const shots = Array.isArray(manifest.shots) ? manifest.shots : [];
          const names = new Set();
          const routes = [
            ...(report.pages?.reachable ?? []),
            ...(report.pages?.direct ?? []),
          ].map((page) => page.route);
          shots.forEach((shot, index) => {
            const label = `shot ${shot?.name ?? index + 1}`;
            check(
              `${label} has unique name`,
              Boolean(shot?.name) && !names.has(shot.name),
            );
            if (shot?.name) names.add(shot.name);
            check(
              `${label} path starts with /`,
              typeof shot?.path === "string" && shot.path.startsWith("/"),
              `path=${shot?.path}`,
            );
            if (typeof shot?.path === "string") {
              check(
                `${label} path is reachable for the role`,
                routes.some((route) => pathMatchesRoute(shot.path, route)),
                shot.path,
              );
            }
            if (shot?.locales !== undefined) {
              check(
                `${label} locales valid`,
                Array.isArray(shot.locales) &&
                  shot.locales.length > 0 &&
                  shot.locales.every((locale) => ["en", "id"].includes(locale)),
                JSON.stringify(shot.locales),
              );
            }
            if (shot?.viewports !== undefined) {
              check(
                `${label} viewports valid`,
                Array.isArray(shot.viewports) &&
                  shot.viewports.length > 0 &&
                  shot.viewports.every((viewport) =>
                    VIEWPORT_NAMES.has(viewport),
                  ),
                JSON.stringify(shot.viewports),
              );
            }
            validateAnnotations(label, shot?.annotations);
          });
        }
      }
    }
  }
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
function checkPdf(role, locale) {
  const pdfPath = distPathFor(role.id, locale);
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
    info.pageCount >= 2,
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
    info.outline.length >= 8,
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
  const manualTitle = manualTitleFor(role, locale);
  check(
    `${locale} metadata Title mentions role manual`,
    metadata.Title?.includes(manualTitle),
    `${metadata.Title} !~ ${manualTitle}`,
  );
  const allText = info.pages.map((page) => page.text).join("\n");
  for (const needle of SHARED_EXPECTED_STRINGS[locale]) {
    check(
      `${locale} text contains shared "${needle}"`,
      hasNormalized(allText, needle),
    );
  }
  if (role.id === "sample-role") {
    for (const needle of SAMPLE_EXPECTED_STRINGS[locale]) {
      check(
        `${locale} text contains sample "${needle}"`,
        hasNormalized(allText, needle),
      );
    }
  }
  check(
    `${locale} text contains role title "${role.title[locale]}"`,
    hasNormalized(allText, role.title[locale]),
  );
  for (const [label, value] of [
    ["summary", role.summary[locale]],
    ["audience", role.audience[locale]],
  ]) {
    if (value) {
      check(
        `${locale} text contains role ${label}`,
        hasNormalized(allText, value),
      );
    }
  }
  const headerNeedle = `${role.title[locale]} · ${LOCALE_LABEL[locale]} · ${role.baseVersion}`;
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
  const headings = extractHeadings(role, locale);
  for (const heading of headings) {
    check(
      `${locale} text contains heading "${heading.title}"`,
      hasNormalized(allText, heading.title),
    );
    if (heading.level <= 2) {
      check(
        `${locale} outline has heading "${heading.title}"`,
        info.outline.some((entry) =>
          hasNormalized(entry.title ?? "", heading.title),
        ),
      );
    }
  }
  const figures = extractFigures(role, locale);
  const tables = extractTables(role, locale);
  const figureLabel = locale === "en" ? "Figure" : "Gambar";
  const tableLabel = locale === "en" ? "Table" : "Tabel";
  figures.forEach((figure, index) => {
    if (figure.caption) {
      check(
        `${locale} text contains ${figureLabel} ${index + 1} caption`,
        hasNormalized(
          allText,
          `${figureLabel} ${index + 1} — ${figure.caption}`,
        ),
      );
    }
    if (figure.alt) {
      check(
        `${locale} alt text present for ${figureLabel} ${index + 1}`,
        info.alt.some((alt) => hasNormalized(alt, figure.alt)),
      );
    }
  });
  tables.forEach((table, index) => {
    if (table.caption) {
      check(
        `${locale} text contains ${tableLabel} ${index + 1} caption`,
        hasNormalized(allText, `${tableLabel} ${index + 1} — ${table.caption}`),
      );
    }
  });
  if (figures.length > 0) {
    check(
      `${locale} has embedded images for figures`,
      info.images.length >= figures.length,
      `images=${info.images.length}, figures=${figures.length}`,
    );
    check(
      `${locale} images have positive dimensions`,
      info.images.every((image) => image.width > 0 && image.height > 0),
    );
  }
  if (role.id === "sample-role") {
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
  }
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
  const bodyStartPages = info.outline
    .filter((entry) => entry.depth === 0 && entry.page > 0)
    .map((entry) => entry.page);
  check(`${locale} outline has body chapters`, bodyStartPages.length > 0);
  if (bodyStartPages.length > 0) {
    const firstBodyPage = Math.min(...bodyStartPages);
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
  }
  checkPii(
    `${locale} PDF`,
    `${allText}\n${Object.values(metadata).join("\n")}`,
  );
  return { pdfPath, buffer, info };
}
function missingShotSources(role) {
  const extensions = ["", ".png", ".jpg", ".jpeg", ".webp", ".svg"];
  const missing = new Set();
  const files = [
    ...markdownFiles(path.join(SHARED_ROOT, "en")),
    ...markdownFiles(path.join(SHARED_ROOT, "id")),
    ...markdownFiles(path.join(role.dir, "en")),
    ...markdownFiles(path.join(role.dir, "id")),
  ];
  for (const file of files) {
    const source = stripCodeFences(fs.readFileSync(file, "utf8"));
    const srcs = [];
    for (const match of source.matchAll(/^:::[ \t]*figure\b([^\n]*)/gm)) {
      const attrs = parseDirectiveAttrs(match[1]);
      if (attrs.src) srcs.push(attrs.src);
    }
    for (const match of source.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) {
      srcs.push(match[1]);
    }
    for (const src of srcs) {
      if (!src.startsWith("shot:")) continue;
      const rest = src.slice("shot:".length).replace(/^\/+/, "");
      const base = path.join(SCREENSHOT_ROOT, rest);
      const found = extensions.some((extension) =>
        fs.existsSync(`${base}${extension}`),
      );
      if (!found) missing.add(rest);
    }
  }
  return [...missing];
}
function checkRolePdfs(role) {
  const mustExist = role.status === "published";
  const presentLocales = [];
  for (const locale of ["en", "id"]) {
    const pdfPath = distPathFor(role.id, locale);
    const exists = fs.existsSync(pdfPath);
    if (mustExist || exists) {
      checkPdf(role, locale);
    }
    if (exists) presentLocales.push(locale);
  }
  return presentLocales;
}
function checkDeterminism(role, presentLocales) {
  if (presentLocales.length === 0) return;
  const missingShots = missingShotSources(role);
  if (missingShots.length > 0) {
    check(
      `deterministic rebuild has all referenced screenshot assets`,
      false,
      `missing capture cache for ${missingShots.join(", ")}; run node scripts/manual/capture.mjs --role ${role.id}`,
    );
    return;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "manual-verify-"));
  try {
    let built = false;
    try {
      execFileSync(
        process.execPath,
        [
          path.join(REPO_ROOT, "scripts", "manual", "build.mjs"),
          "--role",
          role.id,
          "--out",
          tmpDir,
        ],
        { cwd: REPO_ROOT, stdio: "pipe" },
      );
      built = true;
    } catch (error) {
      check(
        `deterministic rebuild runs`,
        false,
        String(error.stderr ?? error.message ?? error).slice(0, 400),
      );
    }
    if (!built) return;
    const hash = (file) =>
      crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    for (const locale of presentLocales) {
      const committed = distPathFor(role.id, locale);
      const rebuilt = path.join(tmpDir, `manual-${role.id}-${locale}.pdf`);
      if (!fs.existsSync(committed) || !fs.existsSync(rebuilt)) {
        check(`deterministic rebuild ${locale}`, false, "missing pdf");
        continue;
      }
      const committedHash = hash(committed);
      const rebuiltHash = hash(rebuilt);
      check(
        `deterministic rebuild ${locale} byte-identical (${committedHash.slice(0, 12)}…)`,
        committedHash === rebuiltHash,
        `${committedHash.slice(0, 12)} != ${rebuiltHash.slice(0, 12)}`,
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
      "Usage: node scripts/manual/verify.mjs [--role <role>] [--rebuild|--no-rebuild]",
    );
    return;
  }
  checkSharedLayout();
  const allRoleIds = listRoleIdsOnDisk();
  for (const catalogRole of ROLE_CATALOG) {
    check(
      `role directory ${catalogRole.id} exists`,
      allRoleIds.includes(catalogRole.id),
    );
  }
  const roleIds = options.role ? [options.role] : allRoleIds;
  if (options.role && !allRoleIds.includes(options.role)) {
    check(`role ${options.role} exists`, false, "missing role.json");
  }
  for (const roleId of roleIds) {
    if (!allRoleIds.includes(roleId)) continue;
    currentRole = roleId;
    const role = checkRoleSource(roleId);
    if (!role) continue;
    if (
      role.status === "published" ||
      fs.existsSync(path.join(role.dir, "screenshots.json"))
    ) {
      checkCoverageAndManifest(role);
    }
    if (role.id === "sample-role") {
      check(
        "is published",
        role.status === "published",
        `status=${role.status}`,
      );
      check(
        "screenshot manifest exists",
        fs.existsSync(path.join(role.dir, "screenshots.json")),
      );
    }
    const presentLocales = checkRolePdfs(role);
    const shouldRebuild = options.rebuild ?? Boolean(options.role);
    if (shouldRebuild) checkDeterminism(role, presentLocales);
  }
  currentRole = null;
  for (const name of checks) console.log(`ok - ${name}`);
  for (const failure of failures) console.error(`FAIL - ${failure}`);
  console.log(
    `\nverify: ${checks.length} checks passed, ${failures.length} failed`,
  );
  if (failures.length > 0) process.exitCode = 1;
}
main();
