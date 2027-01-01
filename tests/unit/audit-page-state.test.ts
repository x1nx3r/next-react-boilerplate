import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DomainError } from "@/lib/platform/errors";

const mocks = vi.hoisted(() => ({
  requireActor: vi.fn(),
  listAuditEvents: vi.fn(),
  listIdentityUserOptions: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("REDIRECT");
  },
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  usePathname: () => "/admin/audit",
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
vi.mock("@/components/identity/audit-event-row", () => ({
  AuditEventRow: () => null,
}));
vi.mock("@/lib/audit/queries", () => ({
  listAuditEvents: (...args: unknown[]) => mocks.listAuditEvents(...args),
}));
vi.mock("@/lib/identity/actor", () => ({
  requireActor: () => mocks.requireActor(),
}));
vi.mock("@/lib/identity/queries", () => ({
  listIdentityUserOptions: () => mocks.listIdentityUserOptions(),
}));

import AuditPage from "@/app/(app)/admin/audit/page";

const actor = {
  userId: "user-1",
  tenantId: "tenant-1",
  companyIds: ["company-1"],
  permissions: new Set(["hris.audit.read"]),
  scopes: [],
  impersonation: null,
  requestId: "req-audit",
};

const event = {
  id: "event-1",
  occurredAt: new Date("2026-01-01T00:00:00.000Z"),
  actorUserId: null,
  action: "TEST",
  entityType: "user",
  entityId: "user-1",
  reason: null,
  requestId: null,
  ip: null,
  sensitive: false,
  before: null,
  after: null,
};

describe("audit invalid cursor reset", () => {
  it("resets history and shows page 1 with the invalid-cursor alert", async () => {
    mocks.requireActor.mockResolvedValue(actor);
    mocks.listIdentityUserOptions.mockResolvedValue([]);
    mocks.listAuditEvents
      .mockRejectedValueOnce(
        new DomainError("VALIDATION_FAILED", { cursor: "invalid_cursor" }),
      )
      .mockResolvedValueOnce({ data: [event], nextCursor: null });
    const element = await AuditPage({
      searchParams: Promise.resolve({
        cursor: "bad-cursor",
        history: "old-cursor",
      }),
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain(
      "The pagination cursor expired; showing the first page.",
    );
    expect(html).toContain('data-testid="table-pagination"');
    expect(html).toContain('href="/admin/audit"');
    expect(html).toContain('aria-label="Page 1"');
    expect(html).toMatch(/aria-current="page"[^>]*>1</);
    expect(html).not.toMatch(/aria-current="page"[^>]*>2</);
    expect(html).not.toContain("bad-cursor");
    expect(html).not.toContain("old-cursor");
  });

  it("forwards custom page sizes to listAuditEvents and preserves them in links", async () => {
    mocks.requireActor.mockResolvedValue(actor);
    mocks.listIdentityUserOptions.mockResolvedValue([]);
    mocks.listAuditEvents.mockResolvedValueOnce({
      data: [event],
      nextCursor: "next-cursor",
    });
    const element = await AuditPage({
      searchParams: Promise.resolve({ pageSize: "100" }),
    });
    expect(mocks.listAuditEvents).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ limit: 100 }),
    );
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain("pageSize=100");
    expect(html).toContain('aria-current="true"');
  });
});
