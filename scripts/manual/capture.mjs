#!/usr/bin/env node
/**
 * Deterministic screenshot harness for the role manuals.
 *
 * Signs in with the seeded demo account for a role, applies a fixed theme,
 * locale, timezone and frozen browser clock, visits read-only pages from the
 * role's screenshot manifest and writes optimised WebP images into the ignored
 * cache at
 * .manus/manual/screenshots/<role>/<locale>/<viewport>/<name>.webp
 * (plus <name>.annotated.webp when the manifest declares annotations).
 *
 * Determinism: browser Date/time is frozen at FIXED_TIME via Playwright's
 * clock API, the timezone is UTC, the locale/theme/colour scheme are fixed,
 * CSS animations/transitions and the caret are disabled, charts are given
 * time to settle, and the harness waits for network idle, fonts and decoded
 * images plus two identical consecutive frames before encoding WebP. Raw file
 * SHA-256 hashes are therefore stable across runs (verified by --self-test).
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
 *   node scripts/manual/capture.mjs --self-test --role sample-role
 */
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";
import {
  DEMO_PASSWORD,
  REPO_ROOT,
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
const FIXED_TIME = "2026-01-01T00:00:00.000Z";
const CAPTURE_CSS =
  "*,*::before,*::after{animation:none!important;animation-duration:0s!important;animation-delay:0s!important;transition:none!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important;scroll-behavior:auto!important}.recharts-wrapper,.recharts-surface,.recharts-surface *{animation:none!important;transition:none!important}";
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
    out: null,
    selfTest: false,
    keepTemp: false,
    fixedTime: FIXED_TIME,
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
    else if (arg === "--out") options.out = path.resolve(next());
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
    } else if (arg === "--fixed-time") {
      const value = next();
      if (!value || Number.isNaN(Date.parse(value))) {
        throw new Error(`Invalid --fixed-time "${value}" (expected ISO date).`);
      }
      options.fixedTime = new Date(value).toISOString();
    } else if (arg === "--quiet") options.quiet = true;
    else if (arg === "--no-db-check") options.dbCheck = false;
    else if (arg === "--self-test") options.selfTest = true;
    else if (arg === "--keep-temp") options.keepTemp = true;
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
function sha256(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
async function applyDeterministicContext(context, options) {
  await context.clock.setFixedTime(new Date(options.fixedTime).toISOString());
  await context.addInitScript(
    ({ css }) => {
      const inject = () => {
        if (
          !document.head ||
          document.getElementById("__manual-capture-style")
        ) {
          return;
        }
        const style = document.createElement("style");
        style.id = "__manual-capture-style";
        style.textContent = css;
        document.head.appendChild(style);
      };
      if (!inject()) {
        document.addEventListener("DOMContentLoaded", inject, { once: true });
      }
      const realRequestAnimationFrame =
        window.requestAnimationFrame.bind(window);
      let frameOffset = 0;
      window.requestAnimationFrame = (callback) =>
        realRequestAnimationFrame((timestamp) => {
          frameOffset += 10_000;
          callback(timestamp + frameOffset);
        });
    },
    { css: CAPTURE_CSS },
  );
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
async function waitForStableScreenshot(page) {
  const deadline = Date.now() + 5000;
  let previousHash = null;
  let lastPng = null;
  while (Date.now() <= deadline) {
    const png = await page.screenshot({
      type: "png",
      fullPage: false,
      animations: "disabled",
      caret: "hide",
    });
    const hash = sha256(png);
    lastPng = png;
    if (previousHash === hash) return png;
    previousHash = hash;
    await page.waitForTimeout(60);
  }
  return lastPng;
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
  await page.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    await Promise.all(
      Array.from(document.images).map(async (image) => {
        if (!image.complete) {
          await new Promise((resolve) => {
            image.addEventListener("load", resolve, { once: true });
            image.addEventListener("error", resolve, { once: true });
          });
        }
        if (typeof image.decode === "function") {
          await image.decode().catch(() => undefined);
        }
      }),
    );
  });
  await page.addStyleTag({ content: CAPTURE_CSS });
  const finalUrl = new URL(page.url());
  if (
    finalUrl.pathname.startsWith("/403") ||
    finalUrl.pathname.startsWith("/login")
  ) {
    throw new Error(
      `Shot "${shot.name}" for ${role.id} (${locale}/${viewport}) redirected to ${finalUrl.pathname}; the page is not reachable for this demo account.`,
    );
  }
  const png = await waitForStableScreenshot(page);
  const metadata = await sharp(png).metadata();
  const width = metadata.width ?? VIEWPORTS[viewport].width;
  const height = metadata.height ?? VIEWPORTS[viewport].height;
  const outputRoot = options.out ?? SCREENSHOT_ROOT;
  const outDir = path.join(outputRoot, role.id, locale, viewport);
  fs.mkdirSync(outDir, { recursive: true });
  const relativePath = path
    .join(role.id, locale, viewport, `${shot.name}.webp`)
    .split(path.sep)
    .join("/");
  const outputPath = path.join(outputRoot, relativePath);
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
    relativePath,
    file: path.relative(process.cwd(), outputPath),
    annotated: annotatedPath
      ? path.relative(process.cwd(), annotatedPath)
      : null,
    width,
    height,
    bytes: fs.statSync(outputPath).size,
    sha256: sha256(fs.readFileSync(outputPath)),
  };
}
function resolveExecutablePath() {
  return (
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
    (fs.existsSync("/opt/chromium/chrome") ? "/opt/chromium/chrome" : undefined)
  );
}
function formatBaseline(snapshot) {
  return snapshot
    ? `tables=${snapshot.tableCount} rowsum=${snapshot.rowsum} digest=${snapshot.digest}`
    : "skipped";
}
async function runCapture(options, role, manifest, manifestPath, shots) {
  const results = [];
  const failures = [];
  let prisma = null;
  let baselineBefore = null;
  let baselineAfter = null;
  let cleanupError = null;
  let browser = null;
  let demoUserId = null;
  let preSessionIds = new Set();
  let createdSessionIds = [];
  try {
    if (options.dbCheck) {
      prisma = await openManualDb();
      if (prisma) {
        baselineBefore = await snapshotDatabase(prisma);
        if (!options.quiet) {
          console.log(`db baseline before: ${formatBaseline(baselineBefore)}`);
        }
      } else if (!options.quiet) {
        console.log("db baseline check skipped: DATABASE_URL is not set");
      }
    }
    if (prisma) {
      const demoUser = await prisma.user.findUnique({
        where: { email: role.demoAccount },
        select: { id: true },
      });
      if (!demoUser) {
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
    browser = await chromium.launch({
      executablePath: resolveExecutablePath(),
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const loginContext = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      deviceScaleFactor: 1,
      colorScheme: "light",
      reducedMotion: "reduce",
      locale: "en-US",
      timezoneId: "UTC",
    });
    await applyDeterministicContext(loginContext, options);
    let storage = null;
    let method = "ui";
    try {
      const loginPage = await loginContext.newPage();
      method = await signIn(
        loginContext,
        loginPage,
        options.baseUrl,
        role.demoAccount,
      );
      storage = await loginContext.storageState();
    } finally {
      await loginContext.close().catch(() => undefined);
    }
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
          timezoneId: "UTC",
        });
        await applyDeterministicContext(context, options);
        await context.addCookies([
          ...authCookies,
          { name: "locale", value: locale, url: options.baseUrl },
          { name: "theme", value: "light", url: options.baseUrl },
          { name: "color-theme", value: "default", url: options.baseUrl },
        ]);
        const page = await context.newPage();
        await page.emulateMedia({
          colorScheme: "light",
          reducedMotion: "reduce",
        });
        try {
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
              if (!options.quiet) {
                console.log(
                  `captured ${result.file} (${result.width}x${result.height})`,
                );
              }
            } catch (error) {
              failures.push(
                `${locale}/${viewport}/${shot.name}: ${error.message}`,
              );
            }
          }
        } finally {
          await context.close().catch(() => undefined);
        }
      }
    }
  } catch (error) {
    failures.push(error.message ?? String(error));
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (error) {
        failures.push(`browser close failed: ${error.message}`);
      }
    }
    if (prisma) {
      try {
        if (demoUserId) {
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
        }
        if (baselineBefore) {
          baselineAfter = await snapshotDatabase(prisma);
          const changes = diffSnapshots(baselineBefore, baselineAfter);
          if (!options.quiet) {
            console.log(`db baseline after: ${formatBaseline(baselineAfter)}`);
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
        await prisma.$disconnect().catch(() => undefined);
      }
    }
  }
  if (cleanupError) failures.push(cleanupError);
  return {
    role: role.id,
    manifestPath,
    results,
    failures,
    baselineBefore,
    baselineAfter,
    dbIdentical: Boolean(
      baselineBefore &&
      baselineAfter &&
      diffSnapshots(baselineBefore, baselineAfter).length === 0,
    ),
    shotCount: shots.length,
  };
}
async function serverHealthy(baseUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const response = await fetch(new URL("/api/health", baseUrl).toString(), {
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
async function ensureSelfTestDatabase(role) {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "Self-test requires DATABASE_URL so the DB baseline before/after assertion can run.",
    );
  }
  try {
    execFileSync("bash", ["scripts/start-postgres.sh"], {
      cwd: REPO_ROOT,
      stdio: "pipe",
      timeout: 30_000,
    });
  } catch {
    // A remote database may already be reachable; connection checks below fail if not.
  }
  const demoExists = async () => {
    const prisma = await openManualDb();
    if (!prisma) return false;
    try {
      const user = await prisma.user.findUnique({
        where: { email: role.demoAccount },
        select: { id: true },
      });
      return Boolean(user);
    } catch {
      return false;
    } finally {
      await prisma.$disconnect().catch(() => undefined);
    }
  };
  if (await demoExists()) return;
  for (const script of ["db:migrate:deploy", "db:seed"]) {
    try {
      execFileSync("npm", ["run", script], {
        cwd: REPO_ROOT,
        stdio: "pipe",
        timeout: 120_000,
      });
    } catch (error) {
      throw new Error(
        `Self-test could not prepare the database (${script} failed): ${String(error.stderr ?? error.message ?? error).slice(-1500)}`,
      );
    }
  }
  if (!(await demoExists())) {
    throw new Error(
      `Self-test database is not seeded with ${role.demoAccount}.`,
    );
  }
}
async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    try {
      child.kill("SIGTERM");
    } catch {
      // already gone
    }
  }
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    sleep(5000),
  ]);
  if (child.exitCode === null) {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      try {
        child.kill("SIGKILL");
      } catch {
        // already gone
      }
    }
  }
}
async function ensureSelfTestServer(baseUrl, options) {
  if (await serverHealthy(baseUrl)) {
    console.log(
      `self-test: using existing app at ${baseUrl} (server wall-clock is not controlled by self-test)`,
    );
    return null;
  }
  const url = new URL(baseUrl);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname)) {
    throw new Error(
      `Self-test cannot start a local server for remote base URL ${baseUrl}.`,
    );
  }
  if (!fs.existsSync(path.join(REPO_ROOT, ".next"))) {
    console.log("self-test: .next missing; running production build first");
    execFileSync("npm", ["run", "build"], {
      cwd: REPO_ROOT,
      stdio: "inherit",
      env: { ...process.env, TZ: "UTC" },
      timeout: 240_000,
    });
  }
  const port = url.port || (url.protocol === "https:" ? "443" : "80");
  const nextBin = path.join(
    REPO_ROOT,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next",
  );
  const preloadPath = path.join(
    REPO_ROOT,
    "scripts",
    "manual",
    "lib",
    "frozen-clock.cjs",
  );
  const existingNodeOptions = (process.env.NODE_OPTIONS ?? "").trim();
  const nodeOptions = `${existingNodeOptions ? `${existingNodeOptions} ` : ""}--require ${preloadPath}`;
  const child = spawn(process.execPath, [nextBin, "start", "-p", port], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      TZ: "UTC",
      PORT: port,
      MANUAL_FIXED_TIME: options.fixedTime,
      NODE_OPTIONS: nodeOptions,
    },
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  let exitCode = null;
  child.stdout?.on("data", (chunk) => {
    logs += chunk;
  });
  child.stderr?.on("data", (chunk) => {
    logs += chunk;
  });
  child.on("exit", (code) => {
    exitCode = code;
  });
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (exitCode !== null) {
      throw new Error(
        `next start exited with code ${exitCode}: ${logs.slice(-1500)}`,
      );
    }
    if (await serverHealthy(baseUrl)) return child;
    await sleep(500);
  }
  await stopServer(child);
  throw new Error(
    `next start did not become healthy within 90s: ${logs.slice(-1500)}`,
  );
}
function listFilesRecursive(root, base = root) {
  if (!fs.existsSync(root)) return [];
  const files = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(full, base));
    } else if (entry.isFile()) {
      files.push(path.relative(base, full).split(path.sep).join("/"));
    }
  }
  return files.sort();
}
async function runSelfTest(options, role, manifest, manifestPath, shots) {
  const tempRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), `manual-capture-selftest-${role.id}-`),
  );
  const runDirs = [path.join(tempRoot, "run-1"), path.join(tempRoot, "run-2")];
  const reports = [];
  const failures = [];
  let server = null;
  try {
    await ensureSelfTestDatabase(role);
    server = await ensureSelfTestServer(options.baseUrl, options);
    for (let index = 0; index < runDirs.length; index += 1) {
      const dir = runDirs[index];
      fs.mkdirSync(dir, { recursive: true });
      console.log(`self-test: capture run ${index + 1}/${runDirs.length}`);
      const report = await runCapture(
        { ...options, out: dir, quiet: true },
        role,
        manifest,
        manifestPath,
        shots,
      );
      reports.push(report);
      const files = listFilesRecursive(dir);
      for (const file of files) {
        const hash = sha256(fs.readFileSync(path.join(dir, file)));
        console.log(`self-test run ${index + 1} hash ${hash}  ${file}`);
      }
      console.log(
        `self-test run ${index + 1}: ${report.results.length} image(s), ${report.failures.length} failure(s), db before=${formatBaseline(report.baselineBefore)} after=${formatBaseline(report.baselineAfter)}`,
      );
      for (const failure of report.failures) {
        failures.push(`run ${index + 1}: ${failure}`);
      }
    }
    const fileHashes = runDirs.map((dir) => {
      const map = new Map();
      for (const relative of listFilesRecursive(dir)) {
        map.set(relative, sha256(fs.readFileSync(path.join(dir, relative))));
      }
      return map;
    });
    const allFiles = [
      ...new Set([...fileHashes[0].keys(), ...fileHashes[1].keys()]),
    ].sort();
    let identical = 0;
    for (const relative of allFiles) {
      const first = fileHashes[0].get(relative);
      const second = fileHashes[1].get(relative);
      if (!first || !second) {
        failures.push(
          `file ${relative} missing in ${!first ? "run 1" : "run 2"}`,
        );
      } else if (first !== second) {
        failures.push(
          `hash mismatch for ${relative}: run1=${first} run2=${second}`,
        );
      } else {
        identical += 1;
        console.log(`self-test identical ${relative} sha256=${first}`);
      }
    }
    if (allFiles.length === 0) {
      failures.push("self-test captured no files");
    }
    if (options.dbCheck) {
      for (let index = 0; index < reports.length; index += 1) {
        const report = reports[index];
        if (!report.baselineBefore || !report.baselineAfter) {
          failures.push(`run ${index + 1}: DB baseline snapshot missing`);
          continue;
        }
        if (!report.dbIdentical) {
          const changes = diffSnapshots(
            report.baselineBefore,
            report.baselineAfter,
          );
          failures.push(
            `run ${index + 1}: DB baseline changed: ${changes
              .map(
                (change) =>
                  `${change.table}(${change.change}${change.before ? `:${change.before.count}->` : ":"}${change.after ? change.after.count : ""})`,
              )
              .join(", ")}`,
          );
        }
      }
      const firstBefore = reports[0]?.baselineBefore;
      for (let index = 1; index < reports.length; index += 1) {
        const current = reports[index]?.baselineBefore;
        if (
          firstBefore &&
          current &&
          (current.digest !== firstBefore.digest ||
            current.tableCount !== firstBefore.tableCount ||
            current.rowsum !== firstBefore.rowsum)
        ) {
          failures.push(
            `run ${index + 1}: DB baseline differs from run 1: ${formatBaseline(current)} vs ${formatBaseline(firstBefore)}`,
          );
        }
      }
      if (
        firstBefore &&
        reports.every(
          (report) =>
            report.dbIdentical &&
            report.baselineAfter.digest === firstBefore.digest &&
            report.baselineBefore.digest === firstBefore.digest,
        )
      ) {
        console.log(
          `self-test db baseline identical before/after and across runs: ${formatBaseline(firstBefore)}`,
        );
      }
    } else {
      console.log("self-test: DB baseline assertion skipped (--no-db-check)");
    }
    console.log(
      `self-test: ${allFiles.length} file(s) compared, ${identical} identical SHA-256 hash(es), ${failures.length} failed`,
    );
    if (failures.length > 0) {
      for (const failure of failures) console.error(`FAIL - ${failure}`);
      process.exitCode = 1;
    } else {
      console.log(
        "self-test: PASS (two consecutive captures produced identical image hashes and identical DB baseline)",
      );
    }
  } finally {
    if (server) await stopServer(server);
    if (options.keepTemp) {
      console.log(`self-test: kept temp directory ${tempRoot}`);
    } else {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  }
}
async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(`Usage: node scripts/manual/capture.mjs --role <role> [--base-url URL] [--only a,b] [--locale en|id|both] [--viewport desktop|mobile|both] [--out DIR] [--fixed-time ISO]
       node scripts/manual/capture.mjs --self-test --role <role> [--keep-temp]
Reads docs/manual/src/roles/<role>/screenshots.json, signs in with the seeded
demo account, visits each read-only page in EN and ID, applies annotations and
writes optimised WebP images under .manus/manual/screenshots/ (or --out DIR).
--self-test captures the role twice into temporary directories, compares raw
WebP SHA-256 hashes and asserts an identical DB baseline before/after each run;
it starts a local production server automatically when --base-url is down.`);
    return;
  }
  if (options.selfTest && !options.role) options.role = "sample-role";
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
  if (options.selfTest) {
    await runSelfTest(options, role, manifest, manifestPath, shots);
    return;
  }
  const report = await runCapture(options, role, manifest, manifestPath, shots);
  console.log(
    `capture: ${report.results.length} image(s) for ${role.id} from ${path.relative(process.cwd(), manifestPath)}, ${report.failures.length} failed`,
  );
  for (const failure of report.failures) {
    console.error(`FAIL - ${failure}`);
  }
  if (report.failures.length > 0) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
