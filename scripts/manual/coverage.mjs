#!/usr/bin/env node
/**
 * Completeness matrix generator for role manuals.
 *
 * Reads src/config/navigation.ts, src/lib/identity/permission-registry.ts,
 * src/app/**\/page.tsx and the "use server" action files, then enumerates the
 * navigation, pages and server actions a demo role can reach plus the gaps in
 * the wiring. Static analysis; no database or running app required.
 *
 * Usage:
 *   node scripts/manual/coverage.mjs --role platform-admin
 *   node scripts/manual/coverage.mjs --role employee --json
 *   node scripts/manual/coverage.mjs --all
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import {
  REPO_ROOT,
  ROLE_CATALOG,
  SLICE_ROLE_IDS,
  roleById,
} from "./lib/roles.mjs";

const APP_DIR = path.join(REPO_ROOT, "src", "app");
const LIB_DIR = path.join(REPO_ROOT, "src", "lib");
const PERMISSION_FILE = path.join(
  REPO_ROOT,
  "src",
  "lib",
  "identity",
  "permission-registry.ts",
);
const NAVIGATION_FILE = path.join(REPO_ROOT, "src", "config", "navigation.ts");
const SEED_FILE = path.join(REPO_ROOT, "prisma", "seed.ts");

const PERMISSION_CALL_RE =
  /\b(?:can|hasPermission|requirePermission|canAny|requireAnyPermission|hasAnyPermission)\s*\(\s*[^,()]+,\s*["'](hris\.[a-z0-9_.]+)["']/g;

function parseArgs(argv) {
  const options = { roles: [], all: false, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--role") {
      options.roles.push(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--role=")) {
      options.roles.push(arg.slice("--role=".length));
    } else if (arg === "--all") {
      options.all = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else {
      throw new Error(`Unknown argument "${arg}".`);
    }
  }
  return options;
}

function evalTsModule(filePath, requireStub) {
  const source = fs.readFileSync(filePath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filePath,
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", output)(
    requireStub,
    mod,
    mod.exports,
  );
  return mod.exports;
}

function loadRegistry() {
  const registry = evalTsModule(PERMISSION_FILE, (id) => {
    throw new Error(`Unexpected import "${id}" in permission-registry.ts`);
  });
  return {
    permissions: registry.PERMISSION_REGISTRY,
    permissionKeys: new Set(
      registry.PERMISSION_REGISTRY.map((entry) => entry.key),
    ),
    roles: registry.SYSTEM_ROLE_SEEDS,
    leaveHrHead: registry.LEAVE_HR_HEAD_ROLE,
  };
}

function loadNavigation() {
  const dummyIcon = { __icon: true };
  const iconProxy = new Proxy(
    {},
    {
      get: () => dummyIcon,
    },
  );
  const authorizeStub = {
    can: (user, permission) => user.permissions.includes(permission),
    hasAny: (user, permissions) =>
      permissions.some((permission) => user.permissions.includes(permission)),
  };
  const nav = evalTsModule(NAVIGATION_FILE, (id) => {
    if (id.includes("altics-react-icons")) return iconProxy;
    if (id === "@/lib/identity/authorize") return authorizeStub;
    throw new Error(`Unexpected import "${id}" in navigation.ts`);
  });
  return {
    navGroups: nav.navGroups,
    settingsNavItems: nav.settingsNavItems,
    filterNavGroups: nav.filterNavGroups,
  };
}

function walkFiles(dir, predicate, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, predicate, results);
    else if (predicate(full)) results.push(full);
  }
  return results;
}

function routeFromPageFile(file) {
  const relDir = path.relative(APP_DIR, path.dirname(file));
  const segments = relDir
    .split(path.sep)
    .filter((segment) => segment && !/^\(.*\)$/.test(segment));
  const route = `/${segments.join("/")}`;
  return route === "/" ? "/" : route.replace(/\/$/, "");
}

function scanRoutes() {
  const files = walkFiles(APP_DIR, (file) =>
    file.endsWith(`${path.sep}page.tsx`),
  );
  const routes = files
    .map((file) => {
      const rel = path.relative(APP_DIR, file).split(path.sep).join("/");
      const source = fs.readFileSync(file, "utf8");
      const tokens = [];
      let match;
      PERMISSION_CALL_RE.lastIndex = 0;
      while ((match = PERMISSION_CALL_RE.exec(source))) {
        if (!tokens.includes(match[1])) tokens.push(match[1]);
      }
      return {
        route: routeFromPageFile(file),
        file: `src/app/${rel}`,
        group: rel.startsWith("(app)/")
          ? "app"
          : rel.startsWith("(auth)/")
            ? "auth"
            : rel.startsWith("(marketing)/")
              ? "marketing"
              : "public",
        dynamic: /\[[^\]]+\]/.test(rel),
        guard: tokens[0] ?? null,
        permissions: tokens,
        guarded: tokens.length > 0,
      };
    })
    .sort((a, b) => a.route.localeCompare(b.route));
  return routes;
}

function scanActions() {
  const files = [
    ...walkFiles(LIB_DIR, (file) => file.endsWith(".ts")),
    ...walkFiles(
      APP_DIR,
      (file) => file.endsWith(".ts") || file.endsWith(".tsx"),
    ),
  ].filter((file) => {
    const source = fs.readFileSync(file, "utf8");
    return /^["']use server["'];/m.test(source);
  });
  const actions = [];
  const exportRe =
    /export\s+(?:const\s+([A-Za-z0-9_]+)\s*=|async\s+function\s+([A-Za-z0-9_]+))/g;
  for (const file of files) {
    const rel = path.relative(REPO_ROOT, file).split(path.sep).join("/");
    const inline = rel.endsWith("page.tsx");
    const source = fs.readFileSync(file, "utf8");
    const positions = [];
    let match;
    exportRe.lastIndex = 0;
    while ((match = exportRe.exec(source))) {
      positions.push({ name: match[1] ?? match[2], index: match.index });
    }
    for (let i = 0; i < positions.length; i += 1) {
      const chunk = source.slice(
        positions[i].index,
        positions[i + 1]?.index ?? source.length,
      );
      const tokens = [];
      const addToken = (token) => {
        if (!tokens.includes(token)) tokens.push(token);
      };
      for (const clientMatch of chunk.matchAll(
        /\b\w*ActionClient\s*\(\s*["'](hris\.[a-z0-9_.]+)["']/g,
      )) {
        addToken(clientMatch[1]);
      }
      PERMISSION_CALL_RE.lastIndex = 0;
      let permMatch;
      while ((permMatch = PERMISSION_CALL_RE.exec(chunk))) {
        addToken(permMatch[1]);
      }
      actions.push({
        file: rel,
        name: positions[i].name,
        inline,
        permissions: tokens,
      });
    }
  }
  return actions;
}

function rolePermissions(roleCodes, registry) {
  const permissions = new Set();
  const missingCodes = [];
  for (const code of roleCodes) {
    if (code === registry.leaveHrHead.code) {
      for (const permission of registry.leaveHrHead.permissions)
        permissions.add(permission);
      continue;
    }
    const role = registry.roles.find((entry) => entry.code === code);
    if (!role) {
      missingCodes.push(code);
      continue;
    }
    for (const permission of role.permissions) permissions.add(permission);
  }
  return { permissions: [...permissions].sort(), missingCodes };
}

function collectNavTokens(nav) {
  const tokens = [];
  const visitItem = (item) => {
    for (const permission of item.permissions ?? []) tokens.push(permission);
    for (const group of item.permissionGroups ?? []) {
      for (const permission of group) tokens.push(permission);
    }
    for (const child of item.children ?? []) visitItem(child);
  };
  for (const group of nav.navGroups) {
    for (const permission of group.permissions ?? []) tokens.push(permission);
    for (const item of group.items) visitItem(item);
  }
  for (const item of nav.settingsNavItems) visitItem(item);
  return [...new Set(tokens)];
}

function navItemsForRole(nav, permissions) {
  const user = { permissions };
  const groups = nav.filterNavGroups(user, nav.navGroups);
  const items = [];
  for (const group of groups) {
    for (const item of group.items) {
      items.push({
        group: String(group.titleKey),
        title: String(item.titleKey),
        href: item.href,
        permissions: item.permissions ?? [],
        permissionGroups: item.permissionGroups ?? [],
      });
    }
  }
  for (const item of nav.settingsNavItems) {
    items.push({
      group: "settings",
      title: String(item.titleKey),
      href: item.href,
      permissions: item.permissions ?? [],
      permissionGroups: item.permissionGroups ?? [],
    });
  }
  return { groups: groups.map((group) => String(group.titleKey)), items };
}

function buildReport(
  roleId,
  registry,
  nav,
  routes,
  actions,
  navTokens,
  seedText,
) {
  const catalog = roleById(roleId);
  const { permissions, missingCodes } = rolePermissions(
    catalog.roleCodes,
    registry,
  );
  const permissionSet = new Set(permissions);
  const { groups, items } = navItemsForRole(nav, permissions);
  const navHrefs = new Set(items.map((item) => item.href));

  const navGaps = [];
  for (const group of nav.navGroups) {
    for (const item of group.items) {
      const hasRoute = routes.some((route) => route.route === item.href);
      if (!hasRoute)
        navGaps.push(
          `${item.href} (nav item "${String(item.titleKey)}" in "${String(group.titleKey)}")`,
        );
    }
  }
  for (const item of nav.settingsNavItems) {
    if (!routes.some((route) => route.route === item.href)) {
      navGaps.push(
        `${item.href} (settings nav item "${String(item.titleKey)}")`,
      );
    }
  }
  const missingRouteSet = new Set(navHrefs);
  const visibleNavGaps = [
    ...new Set(navGaps.filter((gap) => missingRouteSet.has(gap.split(" ")[0]))),
  ];

  const unknownNavTokens = navTokens.filter(
    (token) => !registry.permissionKeys.has(token),
  );
  const pageTokens = routes.flatMap((route) => route.permissions);
  const unknownPageTokens = [
    ...new Set(
      pageTokens.filter((token) => !registry.permissionKeys.has(token)),
    ),
  ];
  const actionTokens = actions.flatMap((action) => action.permissions);
  const unknownActionTokens = [
    ...new Set(
      actionTokens.filter((token) => !registry.permissionKeys.has(token)),
    ),
  ];

  const reachablePages = [];
  const directPages = [];
  const unreachablePages = [];
  for (const route of routes) {
    const viaNav = navHrefs.has(route.route);
    const viaGuard = route.guard != null && permissionSet.has(route.guard);
    const entry = {
      route: route.route,
      file: route.file,
      group: route.group,
      dynamic: route.dynamic,
      guard: route.guard,
      guarded: route.guarded,
      viaNav,
      viaGuard,
    };
    if (viaNav) {
      reachablePages.push(entry);
    } else if (viaGuard) {
      reachablePages.push(entry);
      directPages.push(entry);
    } else if (route.group === "app") {
      unreachablePages.push(entry);
    }
  }
  const reachableActions = actions
    .filter((action) =>
      action.permissions.some((token) => permissionSet.has(token)),
    )
    .map((action) => ({
      ...action,
      matched: action.permissions.filter((token) => permissionSet.has(token)),
    }));
  const unguardedActions = actions.filter(
    (action) => action.permissions.length === 0,
  );
  const unguardedPages = routes.filter(
    (route) => route.group === "app" && !route.guarded,
  );
  const routesMissingFromNav = reachablePages.filter((page) => !page.viaNav);
  const demoAccountInSeed = seedText.includes(`"${catalog.demoAccount}"`);

  return {
    role: {
      id: roleId,
      title: catalog.title,
      slice: catalog.slice,
      roleCodes: catalog.roleCodes,
      demoAccount: catalog.demoAccount,
    },
    permissions: { granted: permissions, count: permissions.length },
    navigation: { groups, items, count: items.length },
    pages: {
      reachable: reachablePages,
      direct: directPages,
      unreachable: unreachablePages,
      unguardedAppPages: unguardedPages,
      notInNav: routesMissingFromNav,
    },
    actions: {
      reachable: reachableActions,
      reachableCount: reachableActions.length,
      total: actions.length,
      unguarded: unguardedActions,
    },
    gaps: {
      missingRoleCodes: missingCodes,
      demoAccountMissingFromSeed: !demoAccountInSeed,
      navRoutesMissing: visibleNavGaps,
      unknownNavTokens,
      unknownPageTokens,
      unknownActionTokens,
      unguardedAppPages: unguardedPages.map((page) => page.route),
      actionsWithoutPermissionCheck: unguardedActions.map(
        (action) => `${action.file}#${action.name}`,
      ),
      reachablePagesNotInNav: routesMissingFromNav.map((page) => page.route),
    },
  };
}

function formatMarkdown(report) {
  const lines = [];
  const { role } = report;
  lines.push(
    `# Role manual coverage — ${role.title.en} (\`${role.id}\`, ${role.slice})`,
  );
  lines.push("");
  lines.push(
    `- Role codes: ${role.roleCodes.map((code) => `\`${code}\``).join(", ")}`,
  );
  lines.push(`- Demo account: \`${role.demoAccount}\` (password \`password\`)`);
  lines.push(`- Permission tokens granted: ${report.permissions.count}`);
  lines.push(`- Reachable navigation items: ${report.navigation.count}`);
  lines.push(
    `- Reachable pages: ${report.pages.reachable.length} (${report.pages.direct.length} via direct guard, not in nav)`,
  );
  lines.push(
    `- Reachable server actions: ${report.actions.reachableCount} of ${report.actions.total}`,
  );
  lines.push("");
  lines.push("## Navigation");
  lines.push("");
  lines.push("| Group | Item | Href | Permissions |");
  lines.push("| --- | --- | --- | --- |");
  for (const item of report.navigation.items) {
    const perms =
      item.permissions.length > 0
        ? item.permissions.map((p) => `\`${p}\``).join(", ")
        : "—";
    lines.push(
      `| ${item.group} | ${item.title} | \`${item.href}\` | ${perms} |`,
    );
  }
  lines.push("");
  lines.push("## Reachable pages");
  lines.push("");
  lines.push("| Route | Group | Guard permission | Via |");
  lines.push("| --- | --- | --- | --- |");
  for (const page of report.pages.reachable) {
    const via = [page.viaNav ? "nav" : null, page.viaGuard ? "guard" : null]
      .filter(Boolean)
      .join(" + ");
    lines.push(
      `| \`${page.route}\` | ${page.group} | ${page.guard ? `\`${page.guard}\`` : "—"} | ${via} |`,
    );
  }
  lines.push("");
  lines.push("## Reachable server actions");
  lines.push("");
  lines.push("| Action | File | Permissions held |");
  lines.push("| --- | --- | --- |");
  for (const action of report.actions.reachable) {
    lines.push(
      `| \`${action.name}\` | \`${action.file}\` | ${action.matched.map((p) => `\`${p}\``).join(", ")} |`,
    );
  }
  if (report.actions.reachable.length === 0) lines.push("| — | — | — |");
  lines.push("");
  lines.push("## Gaps");
  lines.push("");
  const gaps = report.gaps;
  const addGap = (label, values) => {
    lines.push(
      `- ${label}: ${values.length === 0 ? "none" : values.map((value) => `\`${value}\``).join(", ")}`,
    );
  };
  addGap("Missing role codes in registry", gaps.missingRoleCodes);
  addGap(
    "Demo account missing from prisma/seed.ts",
    gaps.demoAccountMissingFromSeed ? ["(missing)"] : [],
  );
  addGap("Nav items without page route (role visible)", gaps.navRoutesMissing);
  addGap("Unknown permission tokens in navigation", gaps.unknownNavTokens);
  addGap("Unknown permission tokens in page guards", gaps.unknownPageTokens);
  addGap("Unknown permission tokens in actions", gaps.unknownActionTokens);
  addGap("App pages without a permission token", gaps.unguardedAppPages);
  addGap(
    "Server actions without a permission check",
    gaps.actionsWithoutPermissionCheck,
  );
  addGap(
    "Reachable pages not linked from navigation",
    gaps.reachablePagesNotInNav,
  );
  lines.push("");
  lines.push(
    "> Static analysis: page guards use the first permission token in the",
  );
  lines.push(
    '> page source; actions are exported async functions in `"use server"` files.',
  );
  return lines.join("\n");
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(`Usage: node scripts/manual/coverage.mjs --role <role> [--json]
       node scripts/manual/coverage.mjs --all [--json]

Roles: ${ROLE_CATALOG.map((role) => role.id).join(", ")}`);
    return;
  }
  const roleIds = options.all ? SLICE_ROLE_IDS : options.roles;
  if (roleIds.length === 0)
    throw new Error("Pass --role <role> or --all. See --help.");

  const registry = loadRegistry();
  const nav = loadNavigation();
  const routes = scanRoutes();
  const actions = scanActions();
  const navTokens = collectNavTokens(nav);
  const seedText = fs.readFileSync(SEED_FILE, "utf8");
  const reports = roleIds.map((roleId) =>
    buildReport(roleId, registry, nav, routes, actions, navTokens, seedText),
  );
  if (options.json) {
    console.log(JSON.stringify(options.all ? reports : reports[0], null, 2));
  } else {
    console.log(reports.map(formatMarkdown).join("\n\n---\n\n"));
  }
}

main();
