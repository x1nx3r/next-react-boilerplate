import {
  AlarmClockCheckIcon as MyAttendance,
  AlarmClockIcon as Attendance,
  BarChart02Icon as Reports,
  CalendarIcon as MyLeave,
  CheckCircleIcon as Approvals,
  BarChartSquare03Icon as PerformanceCycles,
  FileDownload01Icon as Exports,
  Grid01Icon as Modules,
  Briefcase01Icon as HiringVacancies,
  CalendarCheck01Icon as HiringInterviews,
  ClipboardIcon as LeaveTypes,
  Columns03Icon as HiringPipeline,
  Building06Icon as Companies,
  Building07Icon as Building,
  ClipboardCheckIcon as ClipboardCheck,
  GitBranch01Icon as Workflows,
  GraduationHat01Icon as Competency,
  Key01Icon as KeyRound,
  LayoutGrid01Icon as LayoutGrid,
  Lock01Icon as Lock,
  PaletteIcon as Palette,
  ReceiptIcon as Receipt,
  Rocket01Icon as Development,
  RouteIcon as Career,
  Coins01Icon as PayrollCompensations,
  Scale01Icon as Scale,
  Settings01Icon as PayrollSettings,
  Settings02Icon as Configuration,
  ShieldTickIcon as ShieldCheck,
  Sliders01Icon as AttendanceSettings,
  Sliders02Icon as SalaryComponents,
  Target03Icon as MyPerformance,
  Wallet01Icon as Wallet,
  UserCircleIcon as UserCircle,
  Users01Icon as Users,
  Users02Icon as Directory,
  Users03Icon as TeamReviews,
  UsersCheckIcon as HiringCandidates,
  Send01Icon as HiringOffers,
} from "@x1nx3r/altics-react-icons";
import { can, hasAny } from "@/lib/identity/authorize";
import type { AppIcon } from "@/types/icon";

export type NavTitleKey =
  | "dashboard"
  | "settings"
  | "directory"
  | "myProfile"
  | "myAttendance"
  | "attendanceHistory"
  | "myLeave"
  | "myPayslips"
  | "approvals"
  | "periodsRuns"
  | "salaryComponents"
  | "payrollSettings"
  | "payrollCompensations"
  | "payrollAdjustments"
  | "payslips"
  | "users"
  | "roles"
  | "administration"
  | "profile"
  | "password"
  | "appearance"
  | "security"
  | "home"
  | "organization"
  | "attendance"
  | "leaveTypes"
  | "attendanceSettings"
  | "people"
  | "me"
  | "work"
  | "payroll"
  | "hiring"
  | "vacancies"
  | "pipeline"
  | "candidates"
  | "interviews"
  | "offers"
  | "performance"
  | "cycles"
  | "myPerformance"
  | "teamReviews"
  | "competency"
  | "development"
  | "career"
  | "reports"
  | "exports"
  | "access"
  | "companies"
  | "audit"
  | "configuration"
  | "workflows"
  | "notifications"
  | "modules"
  | "myWorkspace"
  | "attendanceLeave";

export type NavItem = {
  titleKey: NavTitleKey;
  href: string;
  icon: AppIcon;
  permissions?: string[];
  /**
   * Conjunctive groups: every group must have at least one matching
   * permission. Use alongside `permissions` (disjunctive) to mirror page
   * guards that require multiple tokens.
   */
  permissionGroups?: string[][];
  children?: NavItem[];
};

export type NavUser = {
  permissions: string[];
};

export type NavGroupKey =
  | "home"
  | "modules"
  | "people"
  | "me"
  | "work"
  | "payroll"
  | "hiring"
  | "performance"
  | "reports"
  | "admin";

export type NavGroup = {
  key: NavGroupKey;
  titleKey: NavTitleKey;
  icon?: AppIcon;
  permissions?: string[];
  /** Hide the group from the main sidebar while keeping routes and guards active. */
  hidden?: boolean;
  items: NavItem[];
};

export type ModuleKey =
  | "myWorkspace"
  | "people"
  | "attendanceLeave"
  | "payroll"
  | "hiring"
  | "performance"
  | "reports"
  | "administration";

export type ModuleDefinition = {
  key: ModuleKey;
  slug: string;
  titleKey: NavTitleKey;
  icon: AppIcon;
  hidden?: boolean;
  items: NavItem[];
};

/** Temporary feature flag for the Performance module group. */
export const PERFORMANCE_NAV_HIDDEN = true;

export const mainNavItems: NavItem[] = [
  {
    titleKey: "dashboard",
    href: "/dashboard",
    icon: LayoutGrid,
  },
];

export const peopleNavItems: NavItem[] = [
  {
    titleKey: "directory",
    href: "/people",
    icon: Directory,
    permissions: ["hris.employee.read"],
  },
  {
    titleKey: "organization",
    href: "/organization",
    icon: Building,
    permissions: ["hris.org.read"],
  },
  {
    titleKey: "attendance",
    href: "/attendance",
    icon: Attendance,
    permissions: ["hris.attendance.read"],
  },
  {
    titleKey: "leaveTypes",
    href: "/leave/types",
    icon: LeaveTypes,
    permissions: ["hris.leave.policy.manage"],
  },
  {
    titleKey: "attendanceSettings",
    href: "/attendance/settings",
    icon: AttendanceSettings,
    permissions: [
      "hris.config.manage",
      "hris.attendance.policy.manage",
      "hris.leave.policy.manage",
    ],
  },
];
export const meNavItems: NavItem[] = [
  {
    titleKey: "myProfile",
    href: "/me/profile",
    icon: UserCircle,
    permissions: ["hris.self.read"],
  },
  {
    titleKey: "myAttendance",
    href: "/me/attendance",
    icon: MyAttendance,
    permissions: ["hris.attendance.read", "hris.self.read"],
  },
  {
    titleKey: "myLeave",
    href: "/me/leave",
    icon: MyLeave,
    permissions: ["hris.leave.read"],
  },
  {
    titleKey: "myPayslips",
    href: "/me/payslips",
    icon: Receipt,
    permissionGroups: [["hris.self.read"], ["hris.payroll.payslip.read"]],
  },
];
export const payrollNavItems: NavItem[] = [
  {
    titleKey: "periodsRuns",
    href: "/payroll",
    icon: Wallet,
    permissions: ["hris.payroll.period.read", "hris.payroll.run.read"],
  },
  {
    titleKey: "salaryComponents",
    href: "/payroll/components",
    icon: SalaryComponents,
    permissions: ["hris.payroll.component.read"],
  },
  {
    titleKey: "payrollSettings",
    href: "/payroll/settings",
    icon: PayrollSettings,
    permissions: ["hris.config.manage"],
  },
  {
    titleKey: "payrollCompensations",
    href: "/payroll/compensations",
    icon: PayrollCompensations,
    permissions: ["hris.payroll.compensation.read"],
  },
  {
    titleKey: "payrollAdjustments",
    href: "/payroll/adjustments",
    icon: Scale,
    permissions: ["hris.payroll.adjustment.read", "hris.payroll.adjust"],
  },
  {
    titleKey: "payslips",
    href: "/payroll/payslips",
    icon: Receipt,
    permissions: ["hris.payroll.payslip.read"],
  },
];
export const APPROVAL_PERMISSIONS = [
  "hris.leave.approve",
  "hris.attendance.correction.approve",
  "hris.developmentplan.approve",
  "hris.payroll.run.approve",
] as const;

export const workNavItems: NavItem[] = [
  {
    titleKey: "approvals",
    href: "/approvals",
    icon: Approvals,
    permissions: [...APPROVAL_PERMISSIONS],
  },
];
export const hiringNavItems: NavItem[] = [
  {
    titleKey: "vacancies",
    href: "/hiring/vacancies",
    icon: HiringVacancies,
    permissions: ["hris.hiring.vacancy.read"],
  },
  {
    titleKey: "pipeline",
    href: "/hiring/pipeline",
    icon: HiringPipeline,
    permissions: ["hris.hiring.vacancy.read"],
  },
  {
    titleKey: "candidates",
    href: "/hiring/candidates",
    icon: HiringCandidates,
    permissions: ["hris.hiring.candidate.read"],
  },
  {
    titleKey: "interviews",
    href: "/hiring/interviews",
    icon: HiringInterviews,
    permissions: [
      "hris.hiring.candidate.read",
      "hris.hiring.application.manage",
    ],
  },
  {
    titleKey: "offers",
    href: "/hiring/offers",
    icon: HiringOffers,
    permissions: ["hris.hiring.offer.manage", "hris.hiring.candidate.read"],
  },
];
export const performanceNavItems: NavItem[] = [
  {
    titleKey: "cycles",
    href: "/performance",
    icon: PerformanceCycles,
    permissions: [
      "hris.performance.cycle.manage",
      "hris.performance.calibrate",
    ],
    permissionGroups: [["hris.performance.cycle.read"]],
  },
  {
    titleKey: "myPerformance",
    href: "/performance/my",
    icon: MyPerformance,
    permissions: ["hris.performance.cycle.read"],
  },
  {
    titleKey: "teamReviews",
    href: "/performance/team",
    icon: TeamReviews,
    permissions: [
      "hris.performance.assessment.manager",
      "hris.performance.goal.manage",
    ],
    permissionGroups: [["hris.performance.cycle.read"]],
  },
  {
    titleKey: "competency",
    href: "/performance/competency",
    icon: Competency,
    permissions: [
      "hris.competency.gap.read",
      "hris.competency.framework.manage",
      "hris.competency.mapping.manage",
    ],
  },
  {
    titleKey: "development",
    href: "/performance/development",
    icon: Development,
    permissions: ["hris.developmentplan.manage"],
  },
  {
    titleKey: "career",
    href: "/performance/career",
    icon: Career,
    permissions: ["hris.performance.cycle.read", "hris.careerpath.manage"],
  },
];
export const reportsNavItems: NavItem[] = [
  {
    titleKey: "reports",
    href: "/reports",
    icon: Reports,
    permissions: ["hris.report.view"],
  },
  {
    titleKey: "exports",
    href: "/exports",
    icon: Exports,
    permissions: ["hris.report.export", "hris.audit.read"],
    permissionGroups: [["hris.report.view"]],
  },
];
export const adminNavItems: NavItem[] = [
  {
    titleKey: "users",
    href: "/admin/users",
    icon: Users,
    permissions: ["hris.identity.user.read"],
  },
  {
    titleKey: "roles",
    href: "/admin/roles",
    icon: KeyRound,
    permissions: ["hris.identity.role.read"],
  },
  {
    titleKey: "access",
    href: "/admin/access",
    icon: Lock,
    permissions: ["hris.identity.access.manage"],
  },
  {
    titleKey: "companies",
    href: "/admin/companies",
    icon: Companies,
    permissions: ["hris.config.manage"],
  },
  {
    titleKey: "audit",
    href: "/admin/audit",
    icon: ClipboardCheck,
    permissions: ["hris.audit.read"],
  },
  {
    titleKey: "workflows",
    href: "/admin/workflows",
    icon: Workflows,
    permissions: ["hris.workflow.config"],
  },
  {
    titleKey: "configuration",
    href: "/admin/configuration",
    icon: Configuration,
    permissions: ["hris.config.manage"],
  },
];

export const ADMIN_GROUP_PERMISSIONS: string[] = [
  "hris.identity.user.read",
  "hris.identity.role.read",
  "hris.identity.access.manage",
  "hris.audit.read",
  "hris.workflow.config",
  "hris.config.manage",
];

export const adminGroup = {
  labelKey: "administration" as const,
  icon: ShieldCheck,
  permissions: ADMIN_GROUP_PERMISSIONS,
};

/**
 * Top-level sidebar groups from docs/hris/20-ui-and-navigation.md §1. Groups
 * whose routes are not built yet stay empty and are filtered out by
 * filterNavGroups, so the sidebar never renders dead links.
 */
export const navGroups: NavGroup[] = [
  {
    key: "home",
    titleKey: "home",
    items: mainNavItems,
  },
  {
    key: "me",
    titleKey: "me",
    items: meNavItems,
  },
  {
    key: "people",
    titleKey: "people",
    items: peopleNavItems,
  },
  {
    key: "work",
    titleKey: "work",
    items: workNavItems,
  },
  {
    key: "payroll",
    titleKey: "payroll",
    items: payrollNavItems,
  },
  {
    key: "hiring",
    titleKey: "hiring",
    items: hiringNavItems,
  },
  {
    key: "performance",
    titleKey: "performance",
    hidden: PERFORMANCE_NAV_HIDDEN,
    items: performanceNavItems,
  },
  {
    key: "reports",
    titleKey: "reports",
    permissions: ["hris.report.view"],
    items: reportsNavItems,
  },
  {
    key: "admin",
    titleKey: "administration",
    icon: ShieldCheck,
    permissions: ADMIN_GROUP_PERMISSIONS,
    items: adminNavItems,
  },
];

function pickNavItems(
  items: readonly NavItem[],
  hrefs: readonly string[],
): NavItem[] {
  return hrefs.flatMap((href) => items.filter((item) => item.href === href));
}

export const moduleDefinitions: ModuleDefinition[] = [
  {
    key: "myWorkspace",
    slug: "my-workspace",
    titleKey: "myWorkspace",
    icon: UserCircle,
    items: meNavItems,
  },
  {
    key: "people",
    slug: "people",
    titleKey: "people",
    icon: Directory,
    items: pickNavItems(peopleNavItems, ["/people", "/organization"]),
  },
  {
    key: "attendanceLeave",
    slug: "attendance-leave",
    titleKey: "attendanceLeave",
    icon: Attendance,
    items: pickNavItems(peopleNavItems, [
      "/attendance",
      "/leave/types",
      "/attendance/settings",
    ]),
  },
  {
    key: "payroll",
    slug: "payroll",
    titleKey: "payroll",
    icon: Wallet,
    items: payrollNavItems,
  },
  {
    key: "hiring",
    slug: "hiring",
    titleKey: "hiring",
    icon: HiringVacancies,
    items: hiringNavItems,
  },
  {
    key: "performance",
    slug: "performance",
    titleKey: "performance",
    icon: PerformanceCycles,
    hidden: PERFORMANCE_NAV_HIDDEN,
    items: performanceNavItems,
  },
  {
    key: "reports",
    slug: "reports",
    titleKey: "reports",
    icon: Reports,
    items: reportsNavItems,
  },
  {
    key: "administration",
    slug: "administration",
    titleKey: "administration",
    icon: ShieldCheck,
    items: adminNavItems,
  },
];

export function moduleHubHref(
  moduleDef: Pick<ModuleDefinition, "slug"> | string,
): string {
  const slug = typeof moduleDef === "string" ? moduleDef : moduleDef.slug;
  return `/modules/${slug}`;
}

export function findModuleBySlug(slug: string): ModuleDefinition | null {
  return (
    moduleDefinitions.find((definition) => definition.slug === slug) ?? null
  );
}

export function filterModules(
  user: NavUser,
  modules: readonly ModuleDefinition[] = moduleDefinitions,
): ModuleDefinition[] {
  return modules
    .filter((definition) => !definition.hidden)
    .map((definition) => ({
      ...definition,
      items: filterNavItems(definition.items, user),
    }))
    .filter((definition) => definition.items.length > 0);
}

export function canSeeNavItem(item: NavItem, user: NavUser): boolean {
  const permissionMatch = item.permissions?.length
    ? item.permissions.some((permission) => can(user, permission))
    : true;
  if (!permissionMatch) return false;
  return (item.permissionGroups ?? []).every(
    (group) =>
      group.length === 0 || group.some((permission) => can(user, permission)),
  );
}

export function filterNavItems(items: NavItem[], user: NavUser): NavItem[] {
  return items
    .filter((item) => canSeeNavItem(item, user))
    .map((item) => ({
      ...item,
      children: item.children ? filterNavItems(item.children, user) : undefined,
    }))
    .filter((item) => !item.children || item.children.length > 0);
}

export function canSeeNavGroup(group: NavGroup, user: NavUser): boolean {
  if (group.permissions?.length) {
    return hasAny(user, group.permissions);
  }
  return true;
}

export function filterNavGroups(
  user: NavUser,
  groups: readonly NavGroup[] = navGroups,
): NavGroup[] {
  return groups
    .filter((group) => canSeeNavGroup(group, user))
    .map((group) => ({
      ...group,
      items: filterNavItems(group.items, user),
    }))
    .filter((group) => group.items.length > 0);
}

export function filterSidebarNavGroups(user: NavUser): NavGroup[] {
  const moduleItems: NavItem[] = filterModules(user).map((definition) => ({
    titleKey: definition.titleKey,
    href: moduleHubHref(definition),
    icon: definition.icon,
  }));
  const groups: NavGroup[] = [
    {
      key: "home",
      titleKey: "home",
      items: mainNavItems,
    },
    ...(moduleItems.length > 0
      ? [
          {
            key: "modules" as const,
            titleKey: "modules" as const,
            icon: Modules,
            items: moduleItems,
          },
        ]
      : []),
    {
      key: "work",
      titleKey: "work",
      items: workNavItems,
    },
  ];
  return filterNavGroups(user, groups).filter((group) => !group.hidden);
}

/** Returns the hub href whose submodule contains the current pathname. */
export function activeModuleHubHref(pathname: string): string | null {
  const moduleDef = moduleDefinitions.find(
    (entry) =>
      !entry.hidden &&
      entry.items.some((item) => isActiveNavHref(pathname, item.href)),
  );
  return moduleDef ? moduleHubHref(moduleDef) : null;
}

export function shouldShowAdminGroup(user: NavUser): boolean {
  const hasGroupPermission = hasAny(user, adminGroup.permissions);
  return hasGroupPermission && filterNavItems(adminNavItems, user).length > 0;
}

export const settingsNavItems: NavItem[] = [
  {
    titleKey: "password",
    href: "/settings/password",
    icon: KeyRound,
  },
  {
    titleKey: "appearance",
    href: "/settings/appearance",
    icon: Palette,
  },
  {
    titleKey: "security",
    href: "/settings/security",
    icon: ShieldCheck,
  },
];

/**
 * Matches a pathname against a nav href. Root href "/" only matches exactly;
 * other hrefs match themselves or their nested detail routes.
 */
export function isActiveNavHref(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Returns the single most-specific active nav href for a pathname. This keeps
 * a section root (e.g. /performance or /payroll) from lighting up alongside a
 * sibling route such as /performance/team or /payroll/adjustments.
 */
export function activeNavHref(
  pathname: string,
  items: readonly Pick<NavItem, "href">[],
): string | null {
  let best: string | null = null;
  for (const item of items) {
    if (!isActiveNavHref(pathname, item.href)) continue;
    if (best === null || item.href.length > best.length) best = item.href;
  }
  return best;
}
