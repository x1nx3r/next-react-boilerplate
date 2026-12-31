import { describe, expect, it } from "vitest";
import {
  ADMIN_GROUP_PERMISSIONS,
  activeModuleHubHref,
  activeNavHref,
  APPROVAL_PERMISSIONS,
  adminGroup,
  adminNavItems,
  canSeeNavItem,
  filterModules,
  filterNavGroups,
  filterNavItems,
  filterSidebarNavGroups,
  findModuleBySlug,
  hiringNavItems,
  mainNavItems,
  meNavItems,
  moduleDefinitions,
  moduleHubHref,
  navGroups,
  payrollNavItems,
  peopleNavItems,
  settingsNavItems,
  shouldShowAdminGroup,
  type NavGroup,
  type NavItem,
  type NavUser,
} from "@/config/navigation";
import { ALL_PERMISSION_KEYS } from "@/lib/identity/permission-registry";

function allItems(groups: readonly NavGroup[]): NavItem[] {
  function flatten(items: NavItem[]): NavItem[] {
    return items.flatMap((item) => [
      item,
      ...(item.children ? flatten(item.children) : []),
    ]);
  }
  return groups.flatMap((group) => flatten(group.items));
}

const platformAdmin: NavUser = { permissions: [...ALL_PERMISSION_KEYS] };
const noPermissions: NavUser = { permissions: [] };

describe("navigation configuration", () => {
  it("defines the nine top-level groups from the spec in order", () => {
    expect(navGroups.map((group) => group.key)).toEqual([
      "home",
      "me",
      "people",
      "work",
      "payroll",
      "hiring",
      "performance",
      "reports",
      "admin",
    ]);
  });

  it("uses only canonical permission tokens", () => {
    const known = new Set(ALL_PERMISSION_KEYS);
    for (const permission of ADMIN_GROUP_PERMISSIONS) {
      expect(known.has(permission)).toBe(true);
    }
    for (const permission of adminGroup.permissions) {
      expect(known.has(permission)).toBe(true);
    }
    for (const group of navGroups) {
      for (const permission of group.permissions ?? []) {
        expect(known.has(permission)).toBe(true);
      }
    }
    for (const item of allItems(navGroups)) {
      for (const permission of item.permissions ?? []) {
        expect(known.has(permission)).toBe(true);
      }
    }
  });

  it("only links to routes that exist and has no dead links", () => {
    const allowed = new Set([
      "/dashboard",
      "/people",
      "/me/profile",
      "/me/attendance",
      "/me/leave",
      "/organization",
      "/attendance",
      "/leave/types",
      "/attendance/settings",
      "/approvals",
      "/notifications",
      "/payroll",
      "/payroll/components",
      "/payroll/settings",
      "/payroll/compensations",
      "/payroll/adjustments",
      "/payroll/payslips",
      "/me/payslips",
      "/admin/users",
      "/admin/roles",
      "/admin/access",
      "/admin/companies",
      "/admin/audit",
      "/admin/workflows",
      "/admin/configuration",
      "/hiring/vacancies",
      "/hiring/pipeline",
      "/hiring/candidates",
      "/hiring/interviews",
      "/hiring/offers",
      "/performance",
      "/performance/my",
      "/performance/team",
      "/performance/competency",
      "/performance/development",
      "/performance/career",
      "/reports",
      "/exports",
    ]);
    const hrefs = allItems(navGroups).map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of hrefs) {
      expect(allowed.has(href)).toBe(true);
    }
    for (const item of settingsNavItems) {
      expect(item.href.startsWith("/settings/")).toBe(true);
    }
    expect(mainNavItems.map((item) => item.href)).toEqual(["/dashboard"]);
  });

  it("renders the admin group only for users holding an admin token", () => {
    const admin = filterNavGroups(platformAdmin);
    expect(admin.map((group) => group.key)).toEqual([
      "home",
      "me",
      "people",
      "work",
      "payroll",
      "hiring",
      "performance",
      "reports",
      "admin",
    ]);
    const adminItems =
      admin.find((group) => group.key === "admin")?.items ?? [];
    expect(adminItems.map((item) => item.href)).toEqual([
      "/admin/users",
      "/admin/roles",
      "/admin/access",
      "/admin/companies",
      "/admin/audit",
      "/admin/workflows",
      "/admin/configuration",
    ]);
    expect(shouldShowAdminGroup(platformAdmin)).toBe(true);
  });

  it("hides the admin, people and me groups without permissions", () => {
    expect(filterNavGroups(noPermissions).map((group) => group.key)).toEqual([
      "home",
    ]);
    expect(filterNavItems(adminNavItems, noPermissions)).toEqual([]);
    expect(shouldShowAdminGroup(noPermissions)).toBe(false);
  });

  it("denies unknown tokens and items requiring a token the user lacks", () => {
    const unknownUser: NavUser = { permissions: ["hris.unknown.token"] };
    const usersItem = adminNavItems.find(
      (item) => item.href === "/admin/users",
    );
    expect(usersItem).toBeDefined();
    if (!usersItem) return;
    expect(canSeeNavItem(usersItem, unknownUser)).toBe(false);
    expect(canSeeNavItem(usersItem, noPermissions)).toBe(false);
    expect(canSeeNavItem(usersItem, platformAdmin)).toBe(true);
    expect(shouldShowAdminGroup(unknownUser)).toBe(false);
    const customItem: NavItem = {
      titleKey: "users",
      href: "/admin/users",
      icon: usersItem.icon,
      permissions: ["hris.unknown.token"],
    };
    expect(canSeeNavItem(customItem, unknownUser)).toBe(false);
    expect(filterNavItems([customItem], unknownUser)).toEqual([]);
  });

  it("shows each admin item only when its matching token is held", () => {
    const usersOnly: NavUser = {
      permissions: ["hris.identity.user.read"],
    };
    expect(
      filterNavItems(adminNavItems, usersOnly).map((item) => item.href),
    ).toEqual(["/admin/users"]);
    expect(shouldShowAdminGroup(usersOnly)).toBe(true);

    const auditOnly: NavUser = { permissions: ["hris.audit.read"] };
    expect(
      filterNavItems(adminNavItems, auditOnly).map((item) => item.href),
    ).toEqual(["/admin/audit"]);
    expect(shouldShowAdminGroup(auditOnly)).toBe(true);

    const accessOnly: NavUser = {
      permissions: ["hris.identity.access.manage"],
    };
    expect(
      filterNavItems(adminNavItems, accessOnly).map((item) => item.href),
    ).toEqual(["/admin/access"]);

    const rolesOnly: NavUser = {
      permissions: ["hris.identity.role.read"],
    };
    expect(
      filterNavItems(adminNavItems, rolesOnly).map((item) => item.href),
    ).toEqual(["/admin/roles"]);
    const workflowOnly: NavUser = {
      permissions: ["hris.workflow.config"],
    };
    expect(
      filterNavItems(adminNavItems, workflowOnly).map((item) => item.href),
    ).toEqual(["/admin/workflows"]);
    expect(
      filterNavGroups(workflowOnly).some((group) => group.key === "admin"),
    ).toBe(true);

    const configOnly: NavUser = {
      permissions: ["hris.config.manage"],
    };
    expect(
      filterNavItems(adminNavItems, configOnly).map((item) => item.href),
    ).toEqual(["/admin/companies", "/admin/configuration"]);
    expect(
      filterNavGroups(configOnly).some((group) => group.key === "admin"),
    ).toBe(true);
  });

  it("shows /approvals only with an approve token and keeps Notifications out of the sidebar", () => {
    expect(
      filterNavGroups(noPermissions).find((group) => group.key === "work"),
    ).toBeUndefined();
    const adminWork = filterNavGroups(platformAdmin).find(
      (group) => group.key === "work",
    );
    expect(adminWork?.items.map((item) => item.href)).toEqual(["/approvals"]);
    const approvals = adminWork?.items[0];
    expect(approvals?.titleKey).toBe("approvals");
    expect(approvals?.permissions).toEqual([...APPROVAL_PERMISSIONS]);
    expect(
      filterNavGroups(platformAdmin)
        .flatMap((group) => group.items)
        .some((entry) => entry.href === "/notifications"),
    ).toBe(false);
  });
  it("shows the organization item in the people group only with hris.org.read", () => {
    expect(peopleNavItems.map((item) => item.href)).toEqual([
      "/people",
      "/organization",
      "/attendance",
      "/leave/types",
      "/attendance/settings",
    ]);
    const organizationItem = peopleNavItems.find(
      (item) => item.href === "/organization",
    );
    expect(organizationItem?.titleKey).toBe("organization");
    expect(organizationItem?.permissions).toEqual(["hris.org.read"]);
    const orgReader: NavUser = {
      permissions: ["hris.org.read"],
    };
    const withOrg = filterNavGroups(orgReader);
    expect(withOrg.map((group) => group.key)).toEqual(["home", "people"]);
    expect(
      withOrg
        .find((group) => group.key === "people")
        ?.items.map((item) => item.href),
    ).toEqual(["/organization"]);
    expect(
      filterNavGroups(noPermissions).some((group) => group.key === "people"),
    ).toBe(false);
    const unknownUser: NavUser = { permissions: ["hris.unknown.token"] };
    expect(canSeeNavItem(organizationItem!, unknownUser)).toBe(false);
    expect(filterNavItems(peopleNavItems, unknownUser)).toEqual([]);
  });
  it("keeps HRD-style audit visibility without exposing role administration", () => {
    const hrdLike: NavUser = {
      permissions: [
        "hris.employee.read",
        "hris.audit.read",
        "hris.identity.user.read",
      ],
    };
    const groups = filterNavGroups(hrdLike);
    expect(groups.map((group) => group.key)).toEqual([
      "home",
      "people",
      "admin",
    ]);
    const adminItems =
      groups.find((group) => group.key === "admin")?.items ?? [];
    expect(adminItems.map((item) => item.href)).toEqual([
      "/admin/users",
      "/admin/audit",
    ]);
    expect(adminItems.some((item) => item.href === "/admin/roles")).toBe(false);
  });
  it("shows the People group only with hris.employee.read", () => {
    const selfOnly: NavUser = { permissions: ["hris.self.read"] };
    const selfGroups = filterNavGroups(selfOnly);
    expect(selfGroups.some((group) => group.key === "people")).toBe(false);
    expect(filterNavItems(peopleNavItems, selfOnly)).toEqual([]);
    const reader: NavUser = { permissions: ["hris.employee.read"] };
    const readerGroups = filterNavGroups(reader);
    expect(readerGroups.map((group) => group.key)).toEqual(["home", "people"]);
    const people = readerGroups.find((group) => group.key === "people");
    expect(people?.items.map((item) => item.href)).toEqual(["/people"]);
    expect(people?.items.map((item) => item.titleKey)).toEqual(["directory"]);
  });
  it("shows My profile, My attendance, My leave and My payslips with self/module tokens", () => {
    expect(filterNavGroups(noPermissions).some((g) => g.key === "me")).toBe(
      false,
    );
    expect(filterNavItems(meNavItems, noPermissions)).toEqual([]);
    const adminMeForAll = filterNavGroups(platformAdmin).find(
      (group) => group.key === "me",
    );
    expect(adminMeForAll?.items.map((item) => item.href)).toEqual([
      "/me/profile",
      "/me/attendance",
      "/me/leave",
      "/me/payslips",
    ]);
    expect(adminMeForAll?.items.map((item) => item.titleKey)).toEqual([
      "myProfile",
      "myAttendance",
      "myLeave",
      "myPayslips",
    ]);
    const myProfile = adminMeForAll?.items[0];
    expect(myProfile).toBeDefined();
    if (!myProfile) return;
    expect(myProfile.permissions).toEqual(["hris.self.read"]);
    expect(canSeeNavItem(myProfile, platformAdmin)).toBe(true);
    const selfReaderUser: NavUser = { permissions: ["hris.self.read"] };
    expect(canSeeNavItem(myProfile, selfReaderUser)).toBe(true);
    const selfMe = filterNavGroups(selfReaderUser).find(
      (group) => group.key === "me",
    );
    expect(selfMe?.items.map((item) => item.href)).toEqual([
      "/me/profile",
      "/me/attendance",
    ]);
    const payslipReader: NavUser = {
      permissions: ["hris.self.read", "hris.payroll.payslip.read"],
    };
    expect(
      filterNavGroups(payslipReader)
        .find((group) => group.key === "me")
        ?.items.map((item) => item.href),
    ).toEqual(["/me/profile", "/me/attendance", "/me/payslips"]);
    const attendanceOnly: NavUser = { permissions: ["hris.attendance.read"] };
    expect(
      filterNavGroups(attendanceOnly)
        .find((group) => group.key === "me")
        ?.items.map((item) => item.href),
    ).toEqual(["/me/attendance"]);
    const leaveOnly: NavUser = { permissions: ["hris.leave.read"] };
    expect(
      filterNavGroups(leaveOnly)
        .find((group) => group.key === "me")
        ?.items.map((item) => item.href),
    ).toEqual(["/me/leave"]);
    const finance: NavUser = {
      permissions: [
        "hris.payroll.period.read",
        "hris.payroll.run.read",
        "hris.payroll.finance.signoff",
        "hris.audit.read",
      ],
    };
    expect(filterNavGroups(finance).some((group) => group.key === "me")).toBe(
      false,
    );
    const adminMe = filterNavGroups(platformAdmin).find(
      (group) => group.key === "me",
    );
    const myAttendance = adminMe?.items.find(
      (item) => item.href === "/me/attendance",
    );
    expect(myAttendance?.permissions).toEqual([
      "hris.attendance.read",
      "hris.self.read",
    ]);
    expect(canSeeNavItem(myAttendance!, noPermissions)).toBe(false);
    expect(canSeeNavItem(myAttendance!, attendanceOnly)).toBe(true);
    expect(
      canSeeNavItem(myAttendance!, { permissions: ["hris.self.read"] }),
    ).toBe(true);
    const myLeave = adminMe?.items.find((item) => item.href === "/me/leave");
    expect(myLeave?.permissions).toEqual(["hris.leave.read"]);
    expect(canSeeNavItem(myLeave!, noPermissions)).toBe(false);
    expect(canSeeNavItem(myLeave!, selfReaderUser)).toBe(false);
    expect(canSeeNavItem(myLeave!, leaveOnly)).toBe(true);
    const meOnly: NavUser = { permissions: ["hris.self.update"] };
    expect(filterNavGroups(meOnly).some((g) => g.key === "me")).toBe(false);
    expect(meNavItems.map((item) => item.titleKey)).toEqual([
      "myProfile",
      "myAttendance",
      "myLeave",
      "myPayslips",
    ]);
  });
  it("shows payroll items in the payroll group in order and by token", () => {
    expect(payrollNavItems.map((item) => item.href)).toEqual([
      "/payroll",
      "/payroll/components",
      "/payroll/settings",
      "/payroll/compensations",
      "/payroll/adjustments",
      "/payroll/payslips",
    ]);
    const configAdmin: NavUser = {
      permissions: ["hris.config.manage"],
    };
    expect(
      filterNavItems(payrollNavItems, configAdmin).map((item) => item.href),
    ).toEqual(["/payroll/settings"]);
    const compReader: NavUser = {
      permissions: ["hris.payroll.compensation.read"],
    };
    expect(
      filterNavItems(payrollNavItems, compReader).map((item) => item.href),
    ).toEqual(["/payroll/compensations"]);
    const payrollAdmin: NavUser = {
      permissions: [
        "hris.payroll.period.read",
        "hris.payroll.run.read",
        "hris.payroll.component.read",
        "hris.payroll.adjustment.read",
        "hris.payroll.payslip.read",
      ],
    };
    const groups = filterNavGroups(payrollAdmin);
    expect(groups.map((group) => group.key)).toEqual(["home", "payroll"]);
    const payroll = groups.find((group) => group.key === "payroll");
    expect(payroll?.items.map((item) => item.href)).toEqual([
      "/payroll",
      "/payroll/components",
      "/payroll/adjustments",
      "/payroll/payslips",
    ]);
    const payslipOnly: NavUser = {
      permissions: ["hris.payroll.payslip.read"],
    };
    expect(
      filterNavItems(payrollNavItems, payslipOnly).map((item) => item.href),
    ).toEqual(["/payroll/payslips"]);
    const runOnly: NavUser = {
      permissions: ["hris.payroll.run.read"],
    };
    expect(
      filterNavItems(payrollNavItems, runOnly).map((item) => item.href),
    ).toEqual(["/payroll"]);
  });
  it("shows the attendance item in the people group only with attendance read", () => {
    const attendanceItem = peopleNavItems.find(
      (item) => item.href === "/attendance",
    );
    expect(attendanceItem?.titleKey).toBe("attendance");
    expect(attendanceItem?.permissions).toEqual(["hris.attendance.read"]);
    const attendanceAdmin: NavUser = {
      permissions: ["hris.attendance.schedule.manage"],
    };
    expect(
      filterNavGroups(attendanceAdmin).some((group) => group.key === "people"),
    ).toBe(false);
    const siteAdmin: NavUser = {
      permissions: ["hris.attendance.site.manage"],
    };
    expect(filterNavItems(peopleNavItems, siteAdmin)).toEqual([]);
    const readerOnly: NavUser = {
      permissions: ["hris.attendance.read"],
    };
    expect(
      filterNavItems(peopleNavItems, readerOnly).map((item) => item.href),
    ).toEqual(["/attendance"]);
    const leavePolicy: NavUser = {
      permissions: ["hris.leave.policy.manage"],
    };
    expect(
      filterNavItems(peopleNavItems, leavePolicy).map((item) => item.href),
    ).toEqual(["/leave/types", "/attendance/settings"]);
    const attendancePolicy: NavUser = {
      permissions: ["hris.attendance.policy.manage"],
    };
    expect(
      filterNavItems(peopleNavItems, attendancePolicy).map((item) => item.href),
    ).toEqual(["/attendance/settings"]);
  });

  it("places the hiring items in the spec order with permission gating", () => {
    const hiring = navGroups.find((group) => group.key === "hiring");
    expect(hiring?.titleKey).toBe("hiring");
    expect(hiring?.items.map((item) => item.href)).toEqual([
      "/hiring/vacancies",
      "/hiring/pipeline",
      "/hiring/candidates",
      "/hiring/interviews",
      "/hiring/offers",
    ]);
    expect(hiring?.items.map((item) => item.titleKey)).toEqual([
      "vacancies",
      "pipeline",
      "candidates",
      "interviews",
      "offers",
    ]);
    expect(hiringNavItems.map((item) => item.href)).toEqual([
      "/hiring/vacancies",
      "/hiring/pipeline",
      "/hiring/candidates",
      "/hiring/interviews",
      "/hiring/offers",
    ]);
    const recruiter: NavUser = {
      permissions: [
        "hris.hiring.vacancy.read",
        "hris.hiring.candidate.read",
        "hris.hiring.application.manage",
        "hris.hiring.offer.manage",
      ],
    };
    expect(
      filterNavGroups(recruiter)
        .find((group) => group.key === "hiring")
        ?.items.map((item) => item.href),
    ).toEqual([
      "/hiring/vacancies",
      "/hiring/pipeline",
      "/hiring/candidates",
      "/hiring/interviews",
      "/hiring/offers",
    ]);
    const vacancyOnly: NavUser = {
      permissions: ["hris.hiring.vacancy.read"],
    };
    expect(
      filterNavItems(hiringNavItems, vacancyOnly).map((item) => item.href),
    ).toEqual(["/hiring/vacancies", "/hiring/pipeline"]);
    const applicationOnly: NavUser = {
      permissions: ["hris.hiring.application.manage"],
    };
    expect(
      filterNavItems(hiringNavItems, applicationOnly).map((item) => item.href),
    ).toEqual(["/hiring/interviews"]);
    const scorecardOnly: NavUser = {
      permissions: ["hris.hiring.scorecard.submit"],
    };
    expect(filterNavItems(hiringNavItems, scorecardOnly)).toEqual([]);
    expect(
      filterNavGroups(noPermissions).some((group) => group.key === "hiring"),
    ).toBe(false);
  });

  it("places the performance items in the spec order with permission gating", () => {
    const performance = navGroups.find((group) => group.key === "performance");
    expect(performance?.titleKey).toBe("performance");
    expect(performance?.items.map((item) => item.href)).toEqual([
      "/performance",
      "/performance/my",
      "/performance/team",
      "/performance/competency",
      "/performance/development",
      "/performance/career",
    ]);
    expect(performance?.items.map((item) => item.titleKey)).toEqual([
      "cycles",
      "myPerformance",
      "teamReviews",
      "competency",
      "development",
      "career",
    ]);
    const employee: NavUser = {
      permissions: [
        "hris.performance.cycle.read",
        "hris.performance.assessment.self",
        "hris.performance.assessment.peer",
        "hris.competency.gap.read",
        "hris.developmentplan.manage",
      ],
    };
    const employeeItems = filterNavGroups(employee)
      .find((group) => group.key === "performance")
      ?.items.map((item) => item.href);
    expect(employeeItems).toEqual([
      "/performance/my",
      "/performance/competency",
      "/performance/development",
      "/performance/career",
    ]);
    const hrdOnly: NavUser = {
      permissions: [
        "hris.performance.cycle.manage",
        "hris.performance.calibrate",
        "hris.performance.cycle.read",
      ],
    };
    const hrdItems = filterNavGroups(hrdOnly).find(
      (group) => group.key === "performance",
    )?.items;
    expect(hrdItems?.map((item) => item.href)).toEqual([
      "/performance",
      "/performance/my",
      "/performance/career",
    ]);
    const manageWithoutRead: NavUser = {
      permissions: [
        "hris.performance.cycle.manage",
        "hris.performance.calibrate",
      ],
    };
    expect(
      filterNavGroups(manageWithoutRead).some(
        (group) => group.key === "performance",
      ),
    ).toBe(false);
    const teamGoalOnly: NavUser = {
      permissions: ["hris.performance.goal.manage"],
    };
    expect(
      filterNavItems(
        navGroups.find((g) => g.key === "performance")!.items,
        teamGoalOnly,
      ),
    ).toEqual([]);
    const teamGoalReader: NavUser = {
      permissions: [
        "hris.performance.goal.manage",
        "hris.performance.cycle.read",
      ],
    };
    expect(
      filterNavItems(
        navGroups.find((g) => g.key === "performance")!.items,
        teamGoalReader,
      ).map((item) => item.href),
    ).toEqual(["/performance/my", "/performance/team", "/performance/career"]);
    expect(
      filterNavGroups(noPermissions).some(
        (group) => group.key === "performance",
      ),
    ).toBe(false);
  });
});

describe("sidebar visibility", () => {
  it("keeps modules in the sidebar and links each to its own hub", () => {
    expect(navGroups.find((group) => group.key === "performance")?.hidden).toBe(
      true,
    );
    expect(moduleDefinitions.map((module) => module.slug)).toEqual([
      "my-workspace",
      "people",
      "attendance-leave",
      "payroll",
      "hiring",
      "performance",
      "reports",
      "administration",
    ]);
    const adminSidebar = filterSidebarNavGroups(platformAdmin);
    expect(adminSidebar.map((group) => group.key)).toEqual([
      "home",
      "modules",
      "work",
    ]);
    expect(adminSidebar[0].items.map((item) => item.href)).toEqual([
      "/dashboard",
    ]);
    expect(adminSidebar[1].items.map((item) => item.href)).toEqual([
      "/modules/my-workspace",
      "/modules/people",
      "/modules/attendance-leave",
      "/modules/payroll",
      "/modules/hiring",
      "/modules/reports",
      "/modules/administration",
    ]);
    expect(adminSidebar[2].items.map((item) => item.href)).toEqual([
      "/approvals",
    ]);
    expect(
      filterSidebarNavGroups(noPermissions).map((group) => group.key),
    ).toEqual(["home"]);
    expect(
      filterSidebarNavGroups({
        permissions: [
          "hris.self.read",
          "hris.attendance.read",
          "hris.leave.read",
          "hris.payroll.payslip.read",
        ],
      })
        .find((group) => group.key === "modules")
        ?.items.map((item) => item.href),
    ).toEqual([
      "/modules/my-workspace",
      "/modules/attendance-leave",
      "/modules/payroll",
    ]);
  });

  it("filters module hub cards by permission and hides performance", () => {
    expect(
      moduleDefinitions.find((module) => module.key === "performance")?.hidden,
    ).toBe(true);
    const adminModules = filterModules(platformAdmin);
    expect(adminModules.map((module) => module.key)).toEqual([
      "myWorkspace",
      "people",
      "attendanceLeave",
      "payroll",
      "hiring",
      "reports",
      "administration",
    ]);
    expect(adminModules.map((module) => module.items.length)).toEqual([
      4, 2, 3, 6, 5, 2, 7,
    ]);
    const employeeModules = filterModules({
      permissions: [
        "hris.self.read",
        "hris.attendance.read",
        "hris.leave.read",
        "hris.payroll.payslip.read",
      ],
    });
    expect(employeeModules.map((module) => module.key)).toEqual([
      "myWorkspace",
      "attendanceLeave",
      "payroll",
    ]);
    expect(employeeModules.map((module) => module.items.length)).toEqual([
      4, 1, 1,
    ]);
    expect(filterModules({ permissions: [] })).toEqual([]);
    expect(findModuleBySlug("people")?.key).toBe("people");
    expect(moduleHubHref(findModuleBySlug("attendance-leave")!)).toBe(
      "/modules/attendance-leave",
    );
    expect(findModuleBySlug("missing")).toBeNull();
  });

  it("maps submodule routes to the owning sidebar module", () => {
    expect(activeModuleHubHref("/people")).toBe("/modules/people");
    expect(activeModuleHubHref("/people/employee-1/edit")).toBe(
      "/modules/people",
    );
    expect(activeModuleHubHref("/admin/roles/new")).toBe(
      "/modules/administration",
    );
    expect(activeModuleHubHref("/me/attendance")).toBe("/modules/my-workspace");
    expect(activeModuleHubHref("/performance/my")).toBeNull();
    expect(activeModuleHubHref("/dashboard")).toBeNull();
  });
});

describe("active navigation matching", () => {
  it("activates only the most specific sibling route", () => {
    const performanceItems = [
      { href: "/performance" },
      { href: "/performance/my" },
      { href: "/performance/team" },
      { href: "/performance/competency" },
    ];
    expect(activeNavHref("/performance/team", performanceItems)).toBe(
      "/performance/team",
    );
    expect(activeNavHref("/performance/team/123", performanceItems)).toBe(
      "/performance/team",
    );
    expect(activeNavHref("/performance/cycles/abc", performanceItems)).toBe(
      "/performance",
    );
    expect(activeNavHref("/performance", performanceItems)).toBe(
      "/performance",
    );
  });

  it("keeps root payroll inactive on sibling payroll pages", () => {
    const payrollItems = [
      { href: "/payroll" },
      { href: "/payroll/components" },
      { href: "/payroll/settings" },
      { href: "/payroll/compensations" },
      { href: "/payroll/adjustments" },
      { href: "/payroll/payslips" },
    ];
    expect(activeNavHref("/payroll/adjustments", payrollItems)).toBe(
      "/payroll/adjustments",
    );
    expect(activeNavHref("/payroll/runs/123", payrollItems)).toBe("/payroll");
    expect(activeNavHref("/payroll", payrollItems)).toBe("/payroll");
    expect(activeNavHref("/dashboard", payrollItems)).toBeNull();
  });
});
