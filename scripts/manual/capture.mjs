#!/usr/bin/env node
/**
 * Deterministic screenshot harness for the role manuals.
 *
 * Signs in with the seeded demo account for a role, applies a fixed theme and
 * locale, visits read-only pages from the role's screenshot manifest and writes
 * optimised WebP images into the ignored cache at
 * .manus/manual/screenshots/<role>/<locale>/<viewport>/<name>.webp
 * (plus <name>.annotated.webp when the manifest declares annotations).
 *
 * The harness only issues GET navigations after sign-in. Login creates an auth
 * session row; every session row created by the harness is deleted via Prisma
 * in a finally block, and with DATABASE_URL set the harness snapshots all
 * public tables (count + row md5) before/after and fails if the DB baseline
 * changed. Point --base-url at an app connected to that same seeded database.
 *
 * Usage:
 *   node scripts/manual/capture.mjs --role sample-role --base-url http://localhost:3000
 *   node scripts/manual/capture.mjs --role employee --only dashboard,my-profile
 *   node scripts/manual/capture.mjs --role auditor --locale id --viewport desktop
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";
import {
  DEMO_PASSWORD,
  ROLES_ROOT,
  SCREENSHOT_ROOT,
  roleById,
} from "./lib/roles.mjs";
import { diffSnapshots, openManualDb, snapshotDatabase } from "./lib/db.mjs";

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};
const LOCALES = ["en", "id"];

function parseArgs(argv) {
  const options = {
    role: null,
    baseUrl: process.env.MANUAL_BASE_URL ?? "http://localhost:3000",
    manifest: null,
    only: null,
    locales: [...LOCALES],
    viewports: Object.keys(VIEWPORTS),
    quiet: false,
    dbCheck: true,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      i += 1;
      return argv[i];
    };
    if (arg === "--role") options.role = next();
    else if (arg === "--base-url") options.baseUrl = next();
    else if (arg === "--manifest") options.manifest = path.resolve(next());
    else if (arg === "--only")
      options.only = next()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    else if (arg === "--locale") {
      const value = next();
      if (value === "both") options.locales = [...LOCALES];
      else if (LOCALES.includes(value)) options.locales = [value];
      else
        throw new Error(`Unknown locale "${value}" (expected en, id or both).`);
    } else if (arg === "--viewport") {
      const value = next();
      if (value === "both") options.viewports = Object.keys(VIEWPORTS);
      else if (value in VIEWPORTS) options.viewports = [value];
      else
        throw new Error(
          `Unknown viewport "${value}" (expected desktop, mobile or both).`,
        );
    } else if (arg === "--quiet") options.quiet = true;
    else if (arg === "--no-db-check") options.dbCheck = false;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else throw new Error(`Unknown argument "${arg}".`);
  }
  return options;
}

function loadRole(roleId) {
  const catalog = roleById(roleId);
  const roleJsonPath = path.join(ROLES_ROOT, roleId, "role.json");
  const roleJson = fs.existsSync(roleJsonPath)
    ? JSON.parse(fs.readFileSync(roleJsonPath, "utf8"))
    : {};
  return {
    id: roleId,
    demoAccount: roleJson.demoAccount ?? catalog.demoAccount,
  };
}

function loadManifest(options) {
  const manifestPath =
    options.manifest ?? path.join(ROLES_ROOT, options.role, "screenshots.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `No screenshot manifest at ${path.relative(process.cwd(), manifestPath)}. Create one with a "shots" array (see docs/manual/src/shared/en/06-screenshot-and-annotation-conventions.md).`,
    );
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (!Array.isArray(manifest.shots) || manifest.shots.length === 0) {
    throw new Error(
      `Manifest ${manifestPath} needs a non-empty "shots" array.`,
    );
  }
  const seen = new Set();
  for (const shot of manifest.shots) {
    if (!shot.name || !/^[a-z0-9][a-z0-9-]*$/.test(shot.name)) {
      throw new Error(
        `Invalid shot name "${shot.name}" (use lowercase kebab-case).`,
      );
    }
    if (seen.has(shot.name))
      throw new Error(`Duplicate shot name "${shot.name}".`);
    seen.add(shot.name);
    if (!shot.path || !shot.path.startsWith("/")) {
      throw new Error(
        `Shot "${shot.name}" needs an absolute app path starting with "/".`,
      );
    }
    for (const annotation of shot.annotations ?? []) {
      if (!["box", "arrow", "label"].includes(annotation.type)) {
        throw new Error(
          `Shot "${shot.name}" has unsupported annotation type "${annotation.type}".`,
        );
      }
    }
  }
  return { manifest, manifestPath };
}

async function uiSignIn(page, baseUrl, email) {
  await page.goto(new URL("/login?next=/dashboard", baseUrl).toString(), {
    waitUntil: "domcontentloaded",
  });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(DEMO_PASSWORD);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 30_000,
  });
}

async function signIn(context, page, baseUrl, email) {
  const response = await context.request
    .post(new URL("/api/auth/sign-in/email", baseUrl).toString(), {
      data: { email, password: DEMO_PASSWORD, rememberMe: true },
      headers: { Origin: baseUrl },
    })
    .catch(() => null);
  if (response && response.ok()) {
    await page.goto(new URL("/dashboard", baseUrl).toString(), {
      waitUntil: "domcontentloaded",
    });
    if (!new URL(page.url()).pathname.startsWith("/login")) return "api";
  }
  await uiSignIn(page, baseUrl, email);
  return "ui";
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function annotationSvg(width, height, annotations) {
  const scale = Math.max(1, Math.round(width / 480));
  const stroke = 2 + scale * 2;
  const fontSize = 12 + scale * 4;
  const badgeRadius = 12 + scale * 4;
  const parts = [];
  for (const item of annotations) {
    if (item.type === "box") {
      parts.push(
        `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" fill="none" stroke="#0f5c4b" stroke-width="${stroke}" rx="8"/>`,
      );
      if (item.label) {
        const cx = Math.max(badgeRadius + 2, item.x);
        const cy = Math.max(badgeRadius + 2, item.y);
        parts.push(
          `<circle cx="${cx}" cy="${cy}" r="${badgeRadius}" fill="#0f5c4b"/>`,
          `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="DejaVu Sans, Arial, sans-serif" font-size="${badgeRadius * 1.15}" font-weight="bold" fill="#ffffff">${escapeXml(item.label)}</text>`,
        );
      }
    } else if (item.type === "arrow") {
      const [x1, y1] = item.from;
      const [x2, y2] = item.to;
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = 10 + scale * 6;
      const p1 = `${x2},${y2}`;
      const p2 = `${x2 - head * Math.cos(angle - 0.45)},${y2 - head * Math.sin(angle - 0.45)}`;
      const p3 = `${x2 - head * Math.cos(angle + 0.45)},${y2 - head * Math.sin(angle + 0.45)}`;
      parts.push(
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#8a5a00" stroke-width="${stroke}" stroke-linecap="round"/>`,
        `<polygon points="${p1} ${p2} ${p3}" fill="#8a5a00"/>`,
      );
      if (item.label) {
        parts.push(renderLabel(item.label, x2, y2, width, height, fontSize));
      }
    } else if (item.type === "label") {
      parts.push(
        renderLabel(item.text ?? "", item.x, item.y, width, height, fontSize),
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`;
}

function renderLabel(text, x, y, width, height, fontSize) {
  const content = String(text ?? "");
  const padding = Math.round(fontSize * 0.6);
  const textWidth = Math.round(content.length * fontSize * 0.62);
  const boxWidth = textWidth + padding * 2;
  const boxHeight = Math.round(fontSize * 1.9);
  const left = Math.min(Math.max(4, x), Math.max(4, width - boxWidth - 4));
  const top = Math.min(
    Math.max(4, y - boxHeight / 2),
    Math.max(4, height - boxHeight - 4),
  );
  return [
    `<rect x="${left}" y="${top}" width="${boxWidth}" height="${boxHeight}" rx="6" fill="#fff4dc" stroke="#8a5a00" stroke-width="2"/>`,
    `<text x="${left + padding}" y="${top + boxHeight / 2}" dominant-baseline="central" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="bold" fill="#8a5a00">${escapeXml(content)}</text>`,
  ].join("");
}

async function captureShot(page, options, role, locale, viewport, shot) {
  const target = new URL(shot.path, options.baseUrl).toString();
  const response = await page.goto(target, {
    waitUntil: "load",
    timeout: 60_000,
  });
  if (response && response.status() >= 400) {
    throw new Error(
      `Shot "${shot.name}" returned HTTP ${response.status()} for ${role.id} (${locale}/${viewport}).`,
    );
  }
  await page
    .waitForLoadState("networkidle", { timeout: 10_000 })
    .catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content:
      "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;}",
  });
  const finalUrl = new URL(page.url());
  if (
    finalUrl.pathname.startsWith("/403") ||
    finalUrl.pathname.startsWith("/login")
  ) {
    throw new Error(
      `Shot "${shot.name}" for ${role.id} (${locale}/${viewport}) redirected to ${finalUrl.pathname}; the page is not reachable for this demo account.`,
    );
  }
  await page.waitForTimeout(150);
  const png = await page.screenshot({
    type: "png",
    fullPage: false,
    animations: "disabled",
  });
  const metadata = await sharp(png).metadata();
  const width = metadata.width ?? VIEWPORTS[viewport].width;
  const height = metadata.height ?? VIEWPORTS[viewport].height;
  const outDir = path.join(SCREENSHOT_ROOT, role.id, locale, viewport);
  fs.mkdirSync(outDir, { recursive: true });
  const relative = path.join(role.id, locale, viewport, `${shot.name}.webp`);
  const outputPath = path.join(SCREENSHOT_ROOT, relative);
  await sharp(png).webp({ quality: 82, effort: 4 }).toFile(outputPath);
  let annotatedPath = null;
  if (Array.isArray(shot.annotations) && shot.annotations.length > 0) {
    const svg = Buffer.from(annotationSvg(width, height, shot.annotations));
    annotatedPath = path.join(outDir, `${shot.name}.annotated.webp`);
    await sharp(png)
      .composite([{ input: svg, top: 0, left: 0 }])
      .webp({ quality: 82, effort: 4 })
      .toFile(annotatedPath);
  }
  return {
    role: role.id,
    shot: shot.name,
    locale,
    viewport,
    url: shot.path,
    file: path.relative(process.cwd(), outputPath),
    annotated: annotatedPath
      ? path.relative(process.cwd(), annotatedPath)
      : null,
    width,
    height,
    bytes: fs.statSync(outputPath).size,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(`Usage: node scripts/manual/capture.mjs --role <role> [--base-url URL] [--only a,b] [--locale en|id|both] [--viewport desktop|mobile|both]

Reads docs/manual/src/roles/<role>/screenshots.json, signs in with the seeded
demo account, visits each read-only page in EN and ID, applies annotations and
writes optimised WebP images under .manus/manual/screenshots/.`);
    return;
  }
  if (!options.role) throw new Error("Pass --role <role>. See --help.");
  const role = loadRole(options.role);
  const { manifest, manifestPath } = loadManifest(options);
  const shots = options.only
    ? manifest.shots.filter((shot) => options.only.includes(shot.name))
    : manifest.shots;
  if (shots.length === 0) {
    const known = manifest.shots.map((shot) => shot.name).join(", ");
    throw new Error(`No shots matched --only. Manifest has: ${known}.`);
  }

  const executablePath =
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
    (fs.existsSync("/opt/chromium/chrome")
      ? "/opt/chromium/chrome"
      : undefined);
  let prisma = null;
  let baselineBefore = null;
  let baselineAfter = null;
  let cleanupError = null;
  if (options.dbCheck) {
    prisma = await openManualDb();
    if (prisma) {
      baselineBefore = await snapshotDatabase(prisma);
      if (!options.quiet) {
        console.log(
          `db baseline before: tables=${baselineBefore.tableCount} rowsum=${baselineBefore.rowsum} digest=${baselineBefore.digest}`,
        );
      }
    } else if (!options.quiet) {
      console.log("db baseline check skipped: DATABASE_URL is not set");
    }
  }
  let demoUserId = null;
  let preSessionIds = new Set();
  let createdSessionIds = [];
  if (prisma) {
    const demoUser = await prisma.user.findUnique({
      where: { email: role.demoAccount },
      select: { id: true },
    });
    if (!demoUser) {
      await prisma.$disconnect();
      throw new Error(
        `Demo account ${role.demoAccount} was not found in the database at DATABASE_URL.`,
      );
    }
    demoUserId = demoUser.id;
    const existing = await prisma.session.findMany({
      where: { userId: demoUserId },
      select: { id: true },
    });
    preSessionIds = new Set(existing.map((row) => row.id));
  }
  const browser = await chromium.launch({
    executablePath,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const results = [];
  const failures = [];
  try {
    const loginContext = await browser.newContext();
    const loginPage = await loginContext.newPage();
    const method = await signIn(
      loginContext,
      loginPage,
      options.baseUrl,
      role.demoAccount,
    );
    const storage = await loginContext.storageState();
    await loginContext.close();
    const fixedCookieNames = new Set(["locale", "theme", "color-theme"]);
    const authCookies = storage.cookies.filter(
      (cookie) => !fixedCookieNames.has(cookie.name),
    );
    if (prisma) {
      const current = await prisma.session.findMany({
        where: { userId: demoUserId },
        select: { id: true },
      });
      createdSessionIds = current
        .map((row) => row.id)
        .filter((id) => !preSessionIds.has(id));
    }
    if (!options.quiet) {
      console.log(
        `signed in as ${role.demoAccount} via ${method === "api" ? "auth API" : "login form"} (session shared across captures)`,
      );
    }
    for (const locale of options.locales) {
      for (const viewport of options.viewports) {
        const context = await browser.newContext({
          viewport: VIEWPORTS[viewport],
          deviceScaleFactor: 1,
          colorScheme: "light",
          reducedMotion: "reduce",
          locale: locale === "id" ? "id-ID" : "en-US",
        });
        await context.addCookies([
          ...authCookies,
          { name: "locale", value: locale, url: options.baseUrl },
          { name: "theme", value: "light", url: options.baseUrl },
          { name: "color-theme", value: "default", url: options.baseUrl },
        ]);
        const page = await context.newPage();
        for (const shot of shots) {
          if (shot.locales && !shot.locales.includes(locale)) continue;
          if (shot.viewports && !shot.viewports.includes(viewport)) continue;
          try {
            const result = await captureShot(
              page,
              options,
              role,
              locale,
              viewport,
              shot,
            );
            results.push(result);
            if (!options.quiet)
              console.log(
                `captured ${result.file} (${result.width}x${result.height})`,
              );
          } catch (error) {
            failures.push(
              `${locale}/${viewport}/${shot.name}: ${error.message}`,
            );
          }
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
    if (prisma) {
      try {
        const current = await prisma.session.findMany({
          where: { userId: demoUserId },
          select: { id: true },
        });
        const toDelete = [
          ...new Set([
            ...createdSessionIds,
            ...current
              .map((row) => row.id)
              .filter((id) => !preSessionIds.has(id)),
          ]),
        ];
        if (toDelete.length > 0) {
          const deleted = await prisma.session.deleteMany({
            where: { id: { in: toDelete } },
          });
          if (!options.quiet) {
            console.log(
              `db cleanup: deleted ${deleted.count} auth session row(s) created by capture`,
            );
          }
        } else if (!options.quiet) {
          console.log("db cleanup: no auth session rows created by capture");
        }
        if (baselineBefore) {
          baselineAfter = await snapshotDatabase(prisma);
          const changes = diffSnapshots(baselineBefore, baselineAfter);
          if (!options.quiet) {
            console.log(
              `db baseline after: tables=${baselineAfter.tableCount} rowsum=${baselineAfter.rowsum} digest=${baselineAfter.digest}`,
            );
          }
          if (changes.length > 0) {
            cleanupError = `DB baseline changed after cleanup: ${changes
              .map(
                (change) =>
                  `${change.table}(${change.change}${change.before ? `:${change.before.count}->` : ":"}${change.after ? change.after.count : ""})`,
              )
              .join(", ")}`;
          } else if (!options.quiet) {
            console.log("db baseline: identical before and after capture");
          }
        }
      } catch (error) {
        cleanupError = `DB cleanup/baseline check failed: ${error.message}`;
      } finally {
        await prisma.$disconnect();
      }
    }
  }
  if (cleanupError) failures.push(cleanupError);
  console.log(
    `capture: ${results.length} image(s) for ${role.id} from ${path.relative(process.cwd(), manifestPath)}, ${failures.length} failed`,
  );
  for (const failure of failures) console.error(`FAIL - ${failure}`);
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
