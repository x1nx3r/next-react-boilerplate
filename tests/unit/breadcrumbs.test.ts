// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const pathnameState = vi.hoisted(() => ({ value: "/performance/career" }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameState.value,
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    (
      ({
        dashboard: "Dasbor",
        administration: "Administrasi",
        roles: "Peran",
        people: "Karyawan",
        directory: "Direktori",
        performance: "Kinerja",
        career: "Karier",
      }) as Record<string, string>
    )[key] ?? key,
}));

vi.mock("next/link", async () => {
  const React = await import("react");
  return {
    default: ({
      href,
      children,
      ...props
    }: {
      href?: string;
      children?: React.ReactNode;
      [key: string]: unknown;
    }) => React.createElement("a", { href: href ?? "", ...props }, children),
  };
});

import { Breadcrumbs } from "@/components/app-shell/breadcrumbs";

describe("breadcrumbs", () => {
  it("links the module crumb to the module hub and the leaf to its page", () => {
    pathnameState.value = "/admin/roles/new";
    const html = renderToStaticMarkup(
      createElement(Breadcrumbs, {
        permissions: ["hris.identity.role.read"],
      }),
    );
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('href="/modules/administration"');
    expect(html).toContain(">Administrasi</a>");
    expect(html).toContain('href="/admin/roles"');
    expect(html).toContain(">Peran</a>");
  });

  it("keeps the leaf current on its own page", () => {
    pathnameState.value = "/people";
    const html = renderToStaticMarkup(
      createElement(Breadcrumbs, {
        permissions: ["hris.employee.read"],
      }),
    );
    expect(html).toContain('href="/modules/people"');
    expect(html).toContain(">Direktori</span>");
  });

  it("does not link a hidden module hub", () => {
    pathnameState.value = "/performance/career";
    const html = renderToStaticMarkup(
      createElement(Breadcrumbs, {
        permissions: ["hris.performance.cycle.read"],
      }),
    );
    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain('href="/modules/performance"');
    expect(html).toContain(">Kinerja</span>");
    expect(html).toContain(">Karier</span>");
  });
});
