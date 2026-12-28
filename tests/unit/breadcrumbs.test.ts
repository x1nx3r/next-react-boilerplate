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
  it("makes the group crumb a clickable link to an accessible parent page", () => {
    pathnameState.value = "/performance/career";
    const html = renderToStaticMarkup(
      createElement(Breadcrumbs, {
        permissions: ["hris.performance.cycle.read"],
      }),
    );
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('href="/performance/my"');
    expect(html).toContain(">Kinerja</a>");
    expect(html).toContain(">Karier</span>");
  });

  it("uses the group root when the actor can open it", () => {
    pathnameState.value = "/performance/career";
    const html = renderToStaticMarkup(
      createElement(Breadcrumbs, {
        permissions: [
          "hris.performance.cycle.read",
          "hris.performance.cycle.manage",
        ],
      }),
    );
    expect(html).toContain('href="/performance"');
  });
});
