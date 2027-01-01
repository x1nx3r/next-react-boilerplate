import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireActor: vi.fn(),
  listCandidates: vi.fn(),
  listVacancies: vi.fn(),
  listHiringSourcesForActor: vi.fn(),
  listHiringCompanies: vi.fn(),
  listHiringPositions: vi.fn(),
  listHiringOrgUnits: vi.fn(),
  listHiringEmploymentTypes: vi.fn(),
  listHiringEmployees: vi.fn(),
  listHiringDefaultPipeline: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("REDIRECT");
  },
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  usePathname: () => "/hiring",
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
vi.mock("@/components/hiring/vacancy-dialog", () => ({
  VacancyDialog: () => null,
}));
vi.mock("@/components/hiring/queries", () => ({
  listHiringSourcesForActor: (...args: unknown[]) =>
    mocks.listHiringSourcesForActor(...args),
  listHiringCompanies: (...args: unknown[]) =>
    mocks.listHiringCompanies(...args),
  listHiringPositions: (...args: unknown[]) =>
    mocks.listHiringPositions(...args),
  listHiringOrgUnits: (...args: unknown[]) => mocks.listHiringOrgUnits(...args),
  listHiringEmploymentTypes: (...args: unknown[]) =>
    mocks.listHiringEmploymentTypes(...args),
  listHiringEmployees: (...args: unknown[]) =>
    mocks.listHiringEmployees(...args),
  listHiringDefaultPipeline: (...args: unknown[]) =>
    mocks.listHiringDefaultPipeline(...args),
}));
vi.mock("@/lib/hiring/candidate-queries", () => ({
  listCandidates: (...args: unknown[]) => mocks.listCandidates(...args),
}));
vi.mock("@/lib/hiring/vacancy-queries", () => ({
  listVacancies: (...args: unknown[]) => mocks.listVacancies(...args),
}));
vi.mock("@/lib/identity/actor", () => ({
  requireActor: () => mocks.requireActor(),
}));

import HiringCandidatesPage from "@/app/(app)/hiring/candidates/page";
import HiringVacanciesPage from "@/app/(app)/hiring/vacancies/page";

const actor = {
  userId: "user-1",
  tenantId: "tenant-1",
  companyIds: ["company-1"],
  permissions: new Set([
    "hris.hiring.candidate.read",
    "hris.hiring.vacancy.read",
  ]),
  scopes: [],
  impersonation: null,
  requestId: "req-hiring-pagination",
};

function hrefForLabel(html: string, label: string): string | undefined {
  const anchor = [...html.matchAll(/<a\b[^>]*>/g)]
    .map((match) => match[0])
    .find((tag) => tag.includes(`aria-label="${label}"`));
  return anchor ? /href="([^"]+)"/.exec(anchor)?.[1] : undefined;
}

function searchParamsFromHref(href: string): Record<string, string> {
  const url = new URL(href.replaceAll("&amp;", "&"), "http://localhost");
  return Object.fromEntries(url.searchParams.entries());
}

async function renderHtml(
  page: (props: {
    searchParams: Promise<Record<string, string>>;
  }) => Promise<ReactElement>,
  params: Record<string, string>,
): Promise<string> {
  return renderToStaticMarkup(
    await page({ searchParams: Promise.resolve(params) }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireActor.mockResolvedValue(actor);
  mocks.listHiringSourcesForActor.mockResolvedValue([]);
  mocks.listVacancies.mockResolvedValue({ data: [], nextCursor: null });
  mocks.listHiringCompanies.mockResolvedValue([]);
  mocks.listHiringPositions.mockResolvedValue([]);
  mocks.listHiringOrgUnits.mockResolvedValue([]);
  mocks.listHiringEmploymentTypes.mockResolvedValue([]);
  mocks.listHiringEmployees.mockResolvedValue([]);
  mocks.listHiringDefaultPipeline.mockResolvedValue([]);
});

describe("hiring cursor pagination", () => {
  it("follows next and previous links through real candidates pages", async () => {
    mocks.listCandidates.mockResolvedValue({
      data: [],
      nextCursor: "cursor-1",
    });
    const page1 = await renderHtml(HiringCandidatesPage, {});
    expect(page1).toContain('data-testid="table-pagination"');
    expect(page1).toMatch(/aria-label="Page 1"[^>]*>1</);
    const nextHref = /href="([^"]*cursor=cursor-1[^"]*)"/.exec(page1)?.[1];
    expect(nextHref).toBeDefined();
    expect(nextHref).toContain("history=_");
    const page2 = await renderHtml(
      HiringCandidatesPage,
      searchParamsFromHref(nextHref!),
    );
    expect(page2).toMatch(/aria-label="Page 2"[^>]*>2</);
    expect(page2).toMatch(/aria-current="page"[^>]*>2</);
    expect(page2).toContain('href="/hiring/candidates"');
    expect(page2).toContain('aria-label="Previous"');
    expect(page2).toContain('aria-label="Next"');
    const prevHref = hrefForLabel(page2, "Previous");
    expect(prevHref).toBe("/hiring/candidates");
    const pageBack = await renderHtml(
      HiringCandidatesPage,
      searchParamsFromHref(prevHref!),
    );
    expect(pageBack).toMatch(/aria-label="Page 1"[^>]*>1</);
  });

  it("follows next and previous links through real vacancies pages", async () => {
    mocks.listVacancies.mockResolvedValueOnce({
      data: [],
      nextCursor: "cursor-1",
    });
    const page1 = await renderHtml(HiringVacanciesPage, {});
    expect(page1).toContain('data-testid="table-pagination"');
    expect(page1).toMatch(/aria-label="Page 1"[^>]*>1</);
    const nextHref = /href="([^"]*cursor=cursor-1[^"]*)"/.exec(page1)?.[1];
    expect(nextHref).toBeDefined();
    expect(nextHref).toContain("history=_");
    mocks.listVacancies.mockResolvedValue({
      data: [],
      nextCursor: "cursor-2",
    });
    const page2 = await renderHtml(
      HiringVacanciesPage,
      searchParamsFromHref(nextHref!),
    );
    expect(page2).toMatch(/aria-label="Page 2"[^>]*>2</);
    expect(page2).toMatch(/aria-current="page"[^>]*>2</);
    expect(page2).toContain('href="/hiring/vacancies"');
    expect(page2).toContain('aria-label="Previous"');
    expect(page2).toContain('aria-label="Next"');
    expect(page2).toContain("history=_%2Ccursor-1");
    const prevHref = hrefForLabel(page2, "Previous");
    expect(prevHref).toBe("/hiring/vacancies");
    const pageBack = await renderHtml(
      HiringVacanciesPage,
      searchParamsFromHref(prevHref!),
    );
    expect(pageBack).toMatch(/aria-label="Page 1"[^>]*>1</);
  });

  it("forwards custom page sizes to hiring queries and cursor links", async () => {
    mocks.listCandidates.mockResolvedValueOnce({
      data: [],
      nextCursor: "cursor-1",
    });
    const page = await renderHtml(HiringCandidatesPage, { pageSize: "100" });
    expect(mocks.listCandidates).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.objectContaining({ limit: 100 }),
    );
    const nextHref = /href="([^"]*cursor=cursor-1[^"]*)"/.exec(page)?.[1];
    expect(nextHref).toBeDefined();
    expect(nextHref).toContain("pageSize=100");
    expect(page).toContain('aria-current="true"');
  });
});
