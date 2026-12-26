#!/usr/bin/env node
/**
 * Builds role-manual PDFs from docs/manual/src.
 *
 * Usage:
 *   node scripts/manual/build.mjs --role sample-role
 *   node scripts/manual/build.mjs --all
 *   node scripts/manual/build.mjs --role platform-admin --locale en
 *   node scripts/manual/build.mjs --role employee --out /tmp/manual
 *
 * Stages: Markdown -> HTML (inlined fonts/assets) -> Chromium print-to-PDF
 * (two passes for TOC page numbers from the PDF outline) -> deterministic
 * metadata/finalization. Nothing is written outside the output directory and
 * the ignored build cache under .manus/manual/build.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { renderMarkdown } from "./lib/markdown.mjs";
import { inspectPdf, finalizePdf, squash } from "./lib/pdf.mjs";
import {
  BASE_VERSION,
  BUILD_CACHE_ROOT,
  LOCALES,
  LOCALE_LABEL,
  LOCALE_NAME,
  ROLES_ROOT,
  SCREENSHOT_ROOT,
  SHARED_ROOT,
  SRC_ROOT,
  distPathFor,
  roleById,
} from "./lib/roles.mjs";

const MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const LABELS = {
  en: {
    figure: "Figure",
    table: "Table",
    note: "Note",
    tip: "Tip",
    warning: "Warning",
    danger: "Danger",
    tocTitle: "Contents",
    tocIntro: "Page numbers match the PDF bookmarks.",
    roleCodes: "Role codes",
    demoAccount: "Demo account",
    localeLabel: "Manual locale",
    baseVersion: "Base version",
    pageOf: "Page",
    of: "of",
    coverBrand: "STC HRIS · Role Manual Series",
    coverBottomLeft: "Generated from docs/manual/src",
    coverBottomRight: "STC HRIS Role Manual Foundation",
    author: "STC HRIS",
  },
  id: {
    figure: "Gambar",
    table: "Tabel",
    note: "Catatan",
    tip: "Tips",
    warning: "Peringatan",
    danger: "Bahaya",
    tocTitle: "Daftar Isi",
    tocIntro: "Nomor halaman mengikuti bookmark PDF.",
    roleCodes: "Kode peran",
    demoAccount: "Akun demo",
    localeLabel: "Bahasa panduan",
    baseVersion: "Versi dasar",
    pageOf: "Halaman",
    of: "dari",
    coverBrand: "STC HRIS · Seri Panduan Peran",
    coverBottomLeft: "Dihasilkan dari docs/manual/src",
    coverBottomRight: "Fondasi Panduan Peran STC HRIS",
    author: "STC HRIS",
  },
};

function parseArgs(argv) {
  const options = { roles: [], all: false, locales: [...LOCALES], out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--role") {
      options.roles.push(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--role=")) {
      options.roles.push(arg.slice("--role=".length));
    } else if (arg === "--all") {
      options.all = true;
    } else if (arg === "--locale") {
      const value = argv[i + 1];
      i += 1;
      if (value === "both") options.locales = [...LOCALES];
      else if (LOCALES.includes(value)) options.locales = [value];
      else
        throw new Error(`Unknown locale "${value}" (expected en, id or both).`);
    } else if (arg.startsWith("--locale=")) {
      const value = arg.slice("--locale=".length);
      if (value === "both") options.locales = [...LOCALES];
      else if (LOCALES.includes(value)) options.locales = [value];
      else
        throw new Error(`Unknown locale "${value}" (expected en, id or both).`);
    } else if (arg === "--out") {
      options.out = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else {
      throw new Error(
        `Unknown argument "${arg}". Use --role <role>, --all, --locale en|id|both, --out <dir>.`,
      );
    }
  }
  return options;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function loadRole(roleId) {
  const catalog = roleById(roleId);
  const roleDir = path.join(ROLES_ROOT, roleId);
  const roleJsonPath = path.join(roleDir, "role.json");
  if (!fs.existsSync(roleJsonPath)) {
    throw new Error(
      `Missing ${path.relative(process.cwd(), roleJsonPath)}. Every role directory needs a role.json.`,
    );
  }
  const roleJson = readJson(roleJsonPath);
  const title = {
    en: roleJson.title?.en ?? catalog.title.en,
    id: roleJson.title?.id ?? catalog.title.id,
  };
  return {
    id: roleId,
    catalog,
    roleDir,
    title,
    status: roleJson.status ?? "skeleton",
    baseVersion: roleJson.baseVersion ?? BASE_VERSION,
    summary: roleJson.summary ?? { en: "", id: "" },
    audience: roleJson.audience ?? { en: "", id: "" },
    roleCodes: roleJson.roleCodes ?? catalog.roleCodes,
    demoAccount: roleJson.demoAccount ?? catalog.demoAccount,
  };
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

function loadStyles() {
  const cssPath = path.join(SHARED_ROOT, "styles", "manual.css");
  let css = fs.readFileSync(cssPath, "utf8");
  css = css.replace(/url\("\.\.\/fonts\/([^"]+)"\)/g, (whole, file) => {
    const fontPath = path.join(SHARED_ROOT, "fonts", file);
    if (!fs.existsSync(fontPath)) {
      throw new Error(
        `Missing font asset ${path.relative(process.cwd(), fontPath)}`,
      );
    }
    const data = fs.readFileSync(fontPath).toString("base64");
    return `url("data:font/woff2;base64,${data}")`;
  });
  return css;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function dataUrl(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext];
  if (!mime) throw new Error(`Unsupported image type "${ext}" (${filePath})`);
  return `data:${mime};base64,${fs.readFileSync(filePath).toString("base64")}`;
}

function resolveAsset(src, chapterPath, role) {
  if (src.startsWith("shot:")) {
    const rest = src.slice("shot:".length).replace(/^\/+/, "");
    const base = path.join(SCREENSHOT_ROOT, rest);
    const candidates = [
      base,
      ...Object.keys(MIME).map((ext) => `${base}${ext}`),
    ];
    const found = candidates.find(
      (candidate) =>
        fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
    );
    if (!found) {
      throw new Error(
        `Screenshot "${src}" not found in ${path.relative(process.cwd(), SCREENSHOT_ROOT)}. Run: node scripts/manual/capture.mjs --role ${role.id}`,
      );
    }
    return dataUrl(found);
  }
  if (/^(?:https?:|data:)/.test(src)) return src;
  const attempt = (base) => path.resolve(base, src);
  const chapterDir = chapterPath ? path.dirname(chapterPath) : SHARED_ROOT;
  const candidates = [
    attempt(chapterDir),
    attempt(role.roleDir),
    attempt(path.join(role.roleDir, "assets")),
    attempt(SHARED_ROOT),
    attempt(SRC_ROOT),
  ];
  const found = candidates.find(
    (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
  );
  if (!found) {
    throw new Error(
      `Asset "${src}" not found (chapter ${chapterPath ? path.relative(process.cwd(), chapterPath) : "cover"}). Looked relative to the chapter, role, role assets and shared dirs.`,
    );
  }
  const rel = path.relative(SRC_ROOT, found);
  if (rel.startsWith("..")) {
    throw new Error(`Asset "${src}" resolves outside docs/manual/src.`);
  }
  return dataUrl(found);
}

function markdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => path.join(dir, name));
}

function applyPlaceholders(text, values) {
  return text.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (whole, key) => {
    if (key in values) return values[key];
    throw new Error(`Unknown placeholder {{${key}}}`);
  });
}

function buildDocument({ role, locale, styles }) {
  const labels = LABELS[locale];
  const roleTitle = role.title[locale];
  const manualTitle =
    locale === "en"
      ? /role$/i.test(roleTitle)
        ? `${roleTitle} Manual`
        : `${roleTitle} Role Manual`
      : /^peran\b/i.test(roleTitle)
        ? `Panduan ${roleTitle}`
        : `Panduan Peran ${roleTitle}`;
  const placeholders = {
    roleTitle,
    manualTitle,
    roleCodes: role.roleCodes.join(", "),
    demoAccount: role.demoAccount,
    baseVersion: role.baseVersion,
    locale,
    localeLabel: LOCALE_LABEL[locale],
    localeName: LOCALE_NAME[locale],
    summary: role.summary?.[locale] ?? "",
    audience: role.audience?.[locale] ?? "",
  };
  const state = { figure: 0, table: 0 };
  const ids = new Set();
  const anchors = new Set();
  const errors = [];
  const links = [];
  const figures = [];
  const tables = [];
  const glossary = [];
  const headings = [];
  const renderOpts = (chapterPath) => ({
    labels,
    state,
    ids,
    errors,
    links,
    chapter: chapterPath ? path.relative(SRC_ROOT, chapterPath) : "cover",
    resolveAsset: (src) => resolveAsset(src, chapterPath, role),
  });

  const sharedLocaleDir = path.join(SHARED_ROOT, locale);
  const sharedFiles = markdownFiles(sharedLocaleDir);
  const coverFile = sharedFiles.find((file) =>
    path.basename(file).startsWith("00-"),
  );
  if (!coverFile) {
    throw new Error(
      `Missing cover chapter in ${path.relative(process.cwd(), sharedLocaleDir)} (expected 00-*.md).`,
    );
  }
  const sharedBodyFiles = sharedFiles.filter((file) => file !== coverFile);
  const roleLocaleDir = path.join(role.roleDir, locale);
  const roleFiles = markdownFiles(roleLocaleDir);
  if (roleFiles.length === 0) {
    throw new Error(
      `No chapters in ${path.relative(process.cwd(), roleLocaleDir)}. Add at least one NN-*.md chapter.`,
    );
  }

  const coverSource = applyPlaceholders(
    fs.readFileSync(coverFile, "utf8"),
    placeholders,
  ).trim();
  const coverResult = renderMarkdown(coverSource, renderOpts(coverFile));
  for (const anchor of coverResult.anchors) anchors.add(anchor);
  for (const heading of coverResult.headings) anchors.add(heading.id);
  const coverHtml = `
<section class="manual-cover" id="cover">
  <div class="cover__top">
    <span class="cover__brand">${escapeHtml(labels.coverBrand)}</span>
    <span class="cover__edition">${escapeHtml(LOCALE_LABEL[locale])} · ${escapeHtml(role.baseVersion)}</span>
  </div>
  <div class="cover__main">
    ${coverResult.html}
    <dl class="cover__meta">
      <dt>${escapeHtml(labels.roleCodes)}</dt><dd>${escapeHtml(role.roleCodes.join(", "))}</dd>
      <dt>${escapeHtml(labels.demoAccount)}</dt><dd>${escapeHtml(role.demoAccount)}</dd>
      <dt>${escapeHtml(labels.localeLabel)}</dt><dd>${escapeHtml(`${LOCALE_NAME[locale]} (${LOCALE_LABEL[locale]})`)}</dd>
      <dt>${escapeHtml(labels.baseVersion)}</dt><dd>${escapeHtml(role.baseVersion)}</dd>
    </dl>
  </div>
  <div class="cover__bottom">
    <span>${escapeHtml(labels.coverBottomLeft)}</span>
    <span>${escapeHtml(labels.coverBottomRight)}</span>
  </div>
</section>`;

  const chapterHtml = [];
  const chapterFiles = [...sharedBodyFiles, ...roleFiles];
  for (const file of chapterFiles) {
    const source = applyPlaceholders(
      fs.readFileSync(file, "utf8"),
      placeholders,
    ).trim();
    const result = renderMarkdown(source, renderOpts(file));
    for (const anchor of result.anchors) anchors.add(anchor);
    for (const heading of result.headings) {
      headings.push({
        ...heading,
        chapter: path.relative(SRC_ROOT, file),
      });
      anchors.add(heading.id);
    }
    figures.push(
      ...result.figures.map((figure) => ({
        ...figure,
        chapter: path.relative(SRC_ROOT, file),
      })),
    );
    tables.push(
      ...result.tables.map((table) => ({
        ...table,
        chapter: path.relative(SRC_ROOT, file),
      })),
    );
    glossary.push(...result.glossary);
    chapterHtml.push(
      `<section class="chapter" data-source="${escapeHtml(path.relative(SRC_ROOT, file))}">\n${result.html}</section>`,
    );
  }

  for (const link of links) {
    if (link.href.startsWith("#")) {
      const id = decodeURIComponent(link.href.slice(1));
      if (!anchors.has(id)) {
        errors.push(
          `Broken internal link "#${id}" in ${link.chapter}. Add the anchor or fix the link.`,
        );
      }
    } else if (!/^(?:https?:|mailto:|tel:)/.test(link.href)) {
      errors.push(`Unsupported link target "${link.href}" in ${link.chapter}.`);
    }
  }
  const toc = [];
  for (const heading of headings) {
    if (heading.level === 1) {
      toc.push({
        id: heading.id,
        title: heading.title,
        level: 1,
        sections: [],
      });
    } else if (heading.level === 2) {
      if (toc.length === 0) {
        toc.push({
          id: heading.id,
          title: heading.title,
          level: 1,
          sections: [],
        });
      } else {
        toc[toc.length - 1].sections.push({
          id: heading.id,
          title: heading.title,
          level: 2,
        });
      }
    }
  }
  const tocEntries = [];
  for (const entry of toc) {
    tocEntries.push({ id: entry.id, title: entry.title, level: 1 });
    for (const section of entry.sections) {
      tocEntries.push({ id: section.id, title: section.title, level: 2 });
    }
  }

  const metadata = {
    title: `${manualTitle} (${LOCALE_LABEL[locale]})`,
    author: labels.author,
    subject: role.summary?.[locale] ?? manualTitle,
    keywords: `STC HRIS, role manual, ${roleTitle}, ${role.id}, ${LOCALE_LABEL[locale]}, ${role.baseVersion}`,
  };

  const assemble = (pageNumbers) => {
    let flatIndex = 0;
    const rows = [];
    const rowAnchor = (entry, index) =>
      `<a class="toc__row" href="#${escapeHtml(entry.id)}"><span class="toc__text">${escapeHtml(entry.title)}</span><span class="toc__dots" aria-hidden="true"></span><span class="toc__page">${escapeHtml(pageNumbers[index] ?? "00")}</span></a>`;
    for (const entry of toc) {
      const chapterRow = rowAnchor(entry, flatIndex);
      flatIndex += 1;
      const sections = entry.sections.map((section) => {
        const row = `<li class="toc__item">${rowAnchor(section, flatIndex)}</li>`;
        flatIndex += 1;
        return row;
      });
      const sectionsHtml =
        sections.length > 0
          ? `<ol class="toc__sections">${sections.join("")}</ol>`
          : "";
      rows.push(`<li class="toc__chapter">${chapterRow}${sectionsHtml}</li>`);
    }
    const tocHtml = `<section class="toc" id="contents">
  <p class="toc__title">${escapeHtml(labels.tocTitle)}</p>
  <p class="toc__intro">${escapeHtml(labels.tocIntro)}</p>
  <ol class="toc__list toc__list--root">${rows.join("")}</ol>
</section>`;
    return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(metadata.title)}</title>
<meta name="author" content="${escapeHtml(metadata.author)}">
<meta name="description" content="${escapeHtml(metadata.subject)}">
<meta name="keywords" content="${escapeHtml(metadata.keywords)}">
<style>
${styles}
</style>
</head>
<body class="manual manual--${locale}">
${coverHtml}
${tocHtml}
<main class="manual-body">
${chapterHtml.join("\n")}
</main>
</body>
</html>`;
  };

  return {
    html: assemble,
    tocEntries,
    metadata,
    errors,
    figures,
    tables,
    glossary,
    headings,
    roleTitle,
    manualTitle,
    labels,
  };
}

function mapTocPages(tocEntries, info, skipText) {
  const outline = info.outline;
  const result = new Array(tocEntries.length).fill(null);
  let cursor = 0;
  let lastPage = 0;
  for (let i = 0; i < tocEntries.length; i += 1) {
    const wanted = squash(tocEntries[i].title);
    let matched = null;
    for (let j = cursor; j < outline.length; j += 1) {
      if (squash(outline[j].title) === wanted && outline[j].page != null) {
        matched = j;
        break;
      }
    }
    if (matched != null && outline[matched].page + 1 >= lastPage) {
      const pageNumber = outline[matched].page + 1;
      result[i] = pageNumber;
      lastPage = pageNumber;
      cursor = matched + 1;
      continue;
    }
    const skip = squash(skipText ?? "");
    for (let p = Math.max(0, lastPage - 1); p < info.pages.length; p += 1) {
      const pageText = squash(info.pages[p].text);
      if (skip && pageText.includes(skip)) continue;
      if (pageText.includes(wanted)) {
        result[i] = p + 1;
        lastPage = p + 1;
        break;
      }
    }
  }
  return result;
}

function headerFooterTemplates({
  locale,
  labels,
  manualTitle,
  roleTitle,
  baseVersion,
}) {
  const base =
    "width:100%;padding:0 18mm;font-family:Helvetica,Arial,sans-serif;font-size:7.5pt;color:#66707a;display:flex;justify-content:space-between;align-items:center;";
  const header = `<div style="${base}"><span style="font-weight:600;color:#161a1d;">${escapeHtml(manualTitle)}</span><span>${escapeHtml(roleTitle)} · ${escapeHtml(LOCALE_LABEL[locale])} · ${escapeHtml(baseVersion)}</span></div>`;
  const footer = `<div style="${base}"><span>STC HRIS · ${escapeHtml(roleTitle)}</span><span>${escapeHtml(labels.pageOf)} <span class="pageNumber"></span> ${escapeHtml(labels.of)} <span class="totalPages"></span></span></div>`;
  return { header, footer };
}

async function buildRoleLocale({ browserPage, role, locale, styles, outDir }) {
  const started = performance.now();
  const doc = buildDocument({ role, locale, styles });
  if (doc.errors.length > 0) {
    throw new Error(
      `Manual validation failed for ${role.id} (${locale}):\n- ${doc.errors.join("\n- ")}`,
    );
  }
  const templates = headerFooterTemplates({
    locale,
    labels: doc.labels,
    manualTitle: doc.manualTitle,
    roleTitle: doc.roleTitle,
    baseVersion: role.baseVersion,
  });
  const pdfOptions = {
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: templates.header,
    footerTemplate: templates.footer,
    outline: true,
    tagged: true,
    margin: { top: "24mm", bottom: "22mm", left: "18mm", right: "18mm" },
  };
  let pageNumbers = doc.tocEntries.map(() => "00");
  let lastPdf = null;
  let lastInfo = null;
  let html = "";
  for (let pass = 0; pass < 4; pass += 1) {
    html = doc.html(pageNumbers);
    await browserPage.setContent(html, { waitUntil: "load" });
    await browserPage.evaluate(() => document.fonts.ready);
    lastPdf = await browserPage.pdf(pdfOptions);
    lastInfo = inspectPdf(lastPdf);
    const mapped = mapTocPages(doc.tocEntries, lastInfo, doc.labels.tocIntro);
    const mappedStrings = mapped.map((value) =>
      value == null ? "00" : String(value),
    );
    const stable = mappedStrings.every(
      (value, index) => value === pageNumbers[index],
    );
    if (stable) break;
    pageNumbers = mappedStrings;
  }
  const finalBuffer = finalizePdf(lastPdf, doc.metadata);

  const cacheDir = path.join(BUILD_CACHE_ROOT, role.id);
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(
    path.join(cacheDir, `manual-${role.id}-${locale}.html`),
    doc.html(pageNumbers),
  );

  const outputDir = outDir ?? path.dirname(distPathFor(role.id, locale));
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `manual-${role.id}-${locale}.pdf`);
  fs.writeFileSync(outputPath, finalBuffer);
  const elapsed = Math.round(performance.now() - started);
  return {
    role: role.id,
    locale,
    output: path.relative(process.cwd(), outputPath),
    pages: lastInfo.pageCount,
    bytes: finalBuffer.length,
    outlineEntries: lastInfo.outline.length,
    figures: doc.figures.length,
    tables: doc.tables.length,
    ms: elapsed,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(`Usage:
  node scripts/manual/build.mjs --role <role> [--locale en|id|both] [--out <dir>]
  node scripts/manual/build.mjs --all
  node scripts/manual/build.mjs --role <role> --locale id

--all builds every role whose role.json has "status": "published".
Explicit --role builds any role under docs/manual/src/roles/ (skeleton preview).`);
    return;
  }
  let roleIds;
  if (options.all) {
    roleIds = listRoleIdsOnDisk().filter(
      (id) => loadRole(id).status === "published",
    );
    if (roleIds.length === 0) {
      throw new Error(
        'No published roles. Set "status": "published" in docs/manual/src/roles/<role>/role.json.',
      );
    }
  } else {
    if (options.roles.length === 0) {
      throw new Error("Pass --role <role> or --all. See --help.");
    }
    roleIds = [...new Set(options.roles)];
  }

  const styles = loadStyles();
  const executablePath =
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
    (fs.existsSync("/opt/chromium/chrome")
      ? "/opt/chromium/chrome"
      : undefined);
  const browser = await chromium.launch({
    executablePath,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const results = [];
  try {
    for (const roleId of roleIds) {
      const role = loadRole(roleId);
      const context = await browser.newContext({ deviceScaleFactor: 1 });
      const page = await context.newPage();
      for (const locale of options.locales) {
        const result = await buildRoleLocale({
          browserPage: page,
          role,
          locale,
          styles,
          outDir: options.out,
        });
        results.push(result);
        console.log(
          `built ${result.output} — ${result.pages} pages, ${Math.round(result.bytes / 1024)} KB, ${result.outlineEntries} bookmarks, ${result.ms} ms`,
        );
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(
    `done: ${results.length} PDF(s) in ${results.reduce((sum, r) => sum + r.ms, 0)} ms`,
  );
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
