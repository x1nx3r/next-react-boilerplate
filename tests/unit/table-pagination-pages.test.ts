import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireActor: vi.fn(),
  listEmployees: vi.fn(),
  listDirectoryOrgUnits: vi.fn(),
  getUnreadNotificationCount: vi.fn(),
  listNotifications: vi.fn(),
  requireSession: vi.fn(),
  listIdentityUsers: vi.fn(),
  listIdentityCompanies: vi.fn(),
  listIdentityRoles: vi.fn(),
  listProvisionableEmployees: vi.fn(),
  listRelinkableEmployees: vi.fn(),
  listActiveImpersonations: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/people",
}));
vi.mock("next-intl/server", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "src/messages/en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (key: string): string | undefined => {
    const value = key
      .split(".")
      .reduce<unknown>(
        (current, segment) =>
          current && typeof current === "object"
            ? (current as Record<string, unknown>)[segment]
            : undefined,
        messages,
      );
    return typeof value === "string" ? value : undefined;
  };
  return {
    getTranslations: async (namespace?: string) => {
      return (key: string, values?: Record<string, unknown>) => {
        const template =
          resolve(namespace ? `${namespace}.${key}` : key) ?? key;
        return template.replace(/\{(\w+)\}/g, (_, name: string) =>
          String(values?.[name] ?? ""),
        );
      };
    },
    getLocale: async () => "en",
  };
});
vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "src/messages/en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (key: string): string | undefined => {
    const value = key
      .split(".")
      .reduce<unknown>(
        (current, segment) =>
          current && typeof current === "object"
            ? (current as Record<string, unknown>)[segment]
            : undefined,
        messages,
      );
    return typeof value === "string" ? value : undefined;
  };
  return {
    useTranslations: (namespace?: string) => (key: string) =>
      resolve(namespace ? `${namespace}.${key}` : key) ?? key,
  };
});
vi.mock("@/lib/identity/actor", () => ({
  requireActor: () => mocks.requireActor(),
}));
vi.mock("@/lib/people/employee-queries", () => ({
  listEmployees: (...args: unknown[]) => mocks.listEmployees(...args),
}));
vi.mock("@/lib/people/ui-queries", () => ({
  listDirectoryOrgUnits: (...args: unknown[]) =>
    mocks.listDirectoryOrgUnits(...args),
}));
vi.mock("@/components/people/masked-value", () => ({
  MaskedValue: () => null,
}));
vi.mock("@/lib/notifications/queries", () => ({
  listNotifications: (...args: unknown[]) => mocks.listNotifications(...args),
}));
vi.mock("@/components/notifications/queries", () => ({
  getUnreadNotificationCount: (...args: unknown[]) =>
    mocks.getUnreadNotificationCount(...args),
}));
vi.mock("@/components/notifications/mark-all-read-button", () => ({
  MarkAllReadButton: () => null,
}));
vi.mock("@/components/notifications/notification-feed", () => ({
  NotificationFeed: () => null,
}));
vi.mock("@/lib/identity/session", () => ({
  requireSession: () => mocks.requireSession(),
}));
vi.mock("@/lib/identity/queries", () => ({
  listIdentityUsers: (...args: unknown[]) => mocks.listIdentityUsers(...args),
  listIdentityCompanies: (...args: unknown[]) =>
    mocks.listIdentityCompanies(...args),
  listIdentityRoles: (...args: unknown[]) => mocks.listIdentityRoles(...args),
  listProvisionableEmployees: (...args: unknown[]) =>
    mocks.listProvisionableEmployees(...args),
  listRelinkableEmployees: (...args: unknown[]) =>
    mocks.listRelinkableEmployees(...args),
  listActiveImpersonations: (...args: unknown[]) =>
    mocks.listActiveImpersonations(...args),
}));
vi.mock("@/components/identity/create-user-dialog", () => ({
  CreateUserDialog: () => null,
}));
vi.mock("@/components/identity/stop-impersonation-button", () => ({
  StopImpersonationButton: () => null,
}));
vi.mock("@/components/identity/user-row-actions", () => ({
  UserRowActions: () => null,
}));
vi.mock("@/app/(app)/admin/users/refresh-button", () => ({
  RefreshUsersButton: () => null,
}));

import UsersPage from "@/app/(app)/admin/users/page";
import NotificationsPage from "@/app/(app)/notifications/page";
import PeoplePage from "@/app/(app)/people/page";

const actor = {
  userId: "user-1",
  tenantId: "tenant-1",
  companyIds: ["company-1"],
  permissions: new Set(["hris.employee.read", "hris.employee.update"]),
  scopes: [],
  impersonation: null,
  requestId: "req-pagination-pages",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireActor.mockResolvedValue(actor);
  mocks.listDirectoryOrgUnits.mockResolvedValue([]);
});

describe("paginated pages render the shared table footer", () => {
  it("renders /people with page-size links and cursor navigation", async () => {
    mocks.listEmployees.mockResolvedValue({
      data: [
        {
          employeeId: "emp-1",
          employeeCode: "EMP-1",
          legalName: "Alice",
          orgUnitId: null,
          positionId: null,
          positionTitle: "Engineer",
          status: "ACTIVE",
          maskedFields: [],
        },
      ],
      nextCursor: "next-cursor",
    });
    const element = await PeoplePage({
      searchParams: Promise.resolve({ pageSize: "10" }),
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain('data-testid="table-pagination"');
    expect(html).toContain("pageSize=10");
    expect(html).toContain("cursor=next-cursor");
    expect(html).toContain('aria-label="Page 1"');
  });

  it("renders /admin/users with page-size links and cursor navigation", async () => {
    mocks.requireActor.mockResolvedValue({
      ...actor,
      permissions: new Set(["hris.identity.user.read"]),
    });
    mocks.requireSession.mockResolvedValue({
      user: { accountType: "TENANT_ADMIN" },
    });
    mocks.listIdentityUsers.mockResolvedValue({
      data: [
        {
          id: "user-1",
          name: "Alice",
          email: "alice@example.com",
          accountType: "EMPLOYEE",
          status: "ACTIVE",
          jobTitle: null,
          tenantId: "tenant-1",
          userRoles: [],
          employee: null,
          accounts: [],
          userInvitations: [],
        },
      ],
      nextCursor: "next-cursor",
    });
    const element = await UsersPage({
      searchParams: Promise.resolve({ pageSize: "100" }),
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain('data-testid="table-pagination"');
    expect(html).toContain("pageSize=100");
    expect(html).toContain("cursor=next-cursor");
    expect(html).toContain('aria-label="Page 1"');
  });

  it("renders /notifications with page-size links and cursor navigation", async () => {
    mocks.getUnreadNotificationCount.mockResolvedValue(3);
    mocks.listNotifications.mockResolvedValue({
      data: [{ id: "notification-1" }],
      nextCursor: "next-cursor",
    });
    const element = await NotificationsPage({
      searchParams: Promise.resolve({ unreadOnly: "1", pageSize: "10" }),
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain('data-testid="table-pagination"');
    expect(html).toContain("unreadOnly=1");
    expect(html).toContain("pageSize=10");
    expect(html).toContain("cursor=next-cursor");
    expect(html).toContain('aria-label="Page 1"');
  });
});
