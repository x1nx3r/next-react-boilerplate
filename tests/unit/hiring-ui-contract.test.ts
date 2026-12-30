import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { requireHiringIdempotencyKey } from "@/lib/hiring/http";
import {
  cancelInterviewActionSchema,
  closeVacancyActionSchema,
  convertApplicationActionSchema,
  createOfferActionSchema,
  createOfferTemplateActionSchema,
  createVacancyActionSchema,
  moveStageActionSchema,
  scheduleInterviewActionSchema,
  sendOfferActionSchema,
  submitScorecardActionSchema,
  updateInterviewActionSchema,
  updateOfferTemplateActionSchema,
  updateVacancyActionSchema,
  vacancyActionSchema,
} from "@/components/hiring/schemas";

const root = process.cwd();
function read(relative: string): string {
  return readFileSync(path.join(root, relative), "utf8");
}
function flattenKeys(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(
    ([key, child]) => flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}
function walk(dir: string): string[] {
  const full = path.join(root, dir);
  if (!existsSync(full)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel));
    else if (entry.name === "route.ts") out.push(rel);
  }
  return out;
}

const HIRING_PAGES: Array<{
  path: string;
  tokens: string[];
  contents: string[];
}> = [
  {
    path: "src/app/(app)/hiring/vacancies/page.tsx",
    tokens: ["hris.hiring.vacancy.read", "hris.hiring.vacancy.edit"],
    contents: ["/hiring/vacancies/new", "/edit"],
  },
  {
    path: "src/app/(app)/hiring/vacancies/[id]/page.tsx",
    tokens: ["hris.hiring.vacancy.read", "hris.hiring.vacancy.edit"],
    contents: [
      "/edit",
      "PublishVacancyDialog",
      "HoldVacancyDialog",
      "CloseVacancyDialog",
      "ArchiveVacancyDialog",
    ],
  },
  {
    path: "src/app/(app)/hiring/vacancies/new/page.tsx",
    tokens: ["hris.hiring.vacancy.edit"],
    contents: ["VacancyForm", "PageHeader"],
  },
  {
    path: "src/app/(app)/hiring/vacancies/[id]/edit/page.tsx",
    tokens: ["hris.hiring.vacancy.edit"],
    contents: ["VacancyForm", "PageHeader"],
  },
  {
    path: "src/app/(app)/hiring/pipeline/page.tsx",
    tokens: ["hris.hiring.vacancy.read", "hris.hiring.application.manage"],
    contents: ["StageMoveDialog"],
  },
  {
    path: "src/app/(app)/hiring/candidates/page.tsx",
    tokens: ["hris.hiring.candidate.read"],
    contents: ["CandidateFilters"],
  },
  {
    path: "src/app/(app)/hiring/candidates/[id]/page.tsx",
    tokens: [
      "hris.hiring.candidate.read",
      "hris.hiring.application.manage",
      "hris.hiring.convert",
    ],
    contents: ["StageMoveDialog", "ConvertApplicationDialog"],
  },
  {
    path: "src/app/(app)/hiring/interviews/page.tsx",
    tokens: [
      "hris.hiring.application.manage",
      "hris.hiring.candidate.read",
      "hris.hiring.scorecard.submit",
    ],
    contents: [
      "ScheduleInterviewDialog",
      "UpdateInterviewDialog",
      "CancelInterviewDialog",
      "ScorecardDialog",
    ],
  },
  {
    path: "src/app/(app)/hiring/offers/page.tsx",
    tokens: ["hris.hiring.offer.manage", "hris.hiring.candidate.read"],
    contents: ["CreateOfferDialog", "SendOfferDialog", "OfferTemplateDialog"],
  },
];

describe("hiring UI page reachability, guards and single h1", () => {
  it("guards every hiring page with a documented permission token and /403", () => {
    for (const page of HIRING_PAGES) {
      const source = read(page.path);
      expect(source, page.path).toContain("requireActor()");
      expect(source, page.path).toContain('redirect("/403")');
      for (const token of page.tokens) {
        expect(source, `${page.path} ${token}`).toContain(token);
      }
      for (const component of page.contents) {
        expect(source, `${page.path} ${component}`).toContain(component);
      }
    }
  });

  it("renders exactly one h1 via PageHeader and never a raw h1", () => {
    for (const page of HIRING_PAGES) {
      const source = read(page.path);
      expect(source, page.path).toContain("PageHeader");
      expect(source, page.path).not.toMatch(/<h1[\s>]/);
    }
    for (const careersPage of [
      "src/app/careers/[tenant]/page.tsx",
      "src/app/careers/[tenant]/jobs/[id]/page.tsx",
      "src/app/careers/[tenant]/me/profile/page.tsx",
    ]) {
      const source = read(careersPage);
      expect(source, careersPage).toContain("PageHeader");
      expect(source, careersPage).not.toMatch(/<h1[\s>]/);
    }
  });

  it("ships loading and error boundaries for hiring and career portal routes", () => {
    for (const route of [
      "src/app/(app)/hiring",
      "src/app/(app)/hiring/vacancies/[id]",
      "src/app/(app)/hiring/candidates/[id]",
      "src/app/careers",
    ]) {
      expect(existsSync(path.join(root, route, "loading.tsx")), route).toBe(
        true,
      );
      expect(existsSync(path.join(root, route, "error.tsx")), route).toBe(true);
    }
  });

  it("redirects page-level scope and tenant errors to /403, not the error boundary", () => {
    const source = read("src/lib/hiring/ui-page.ts");
    expect(source).toContain("FORBIDDEN_SCOPE");
    expect(source).toContain("TENANT_SCOPE_VIOLATION");
    expect(source).toContain('redirect("/403")');
    expect(source).toContain("notFound()");
  });
});

describe("hiring UI navigation, i18n parity and icon hygiene", () => {
  it("wires the hiring nav group to permission-gated routes", () => {
    const source = read("src/config/navigation.ts");
    expect(source).toContain("hiringNavItems");
    expect(source).toContain("items: hiringNavItems");
    for (const href of [
      "/hiring/vacancies",
      "/hiring/pipeline",
      "/hiring/candidates",
      "/hiring/interviews",
      "/hiring/offers",
    ]) {
      expect(source).toContain(href);
    }
    expect(source).toContain("hris.hiring.vacancy.read");
    expect(source).toContain("hris.hiring.candidate.read");
    expect(source).toContain("hris.hiring.application.manage");
    expect(source).toContain("hris.hiring.offer.manage");
  });

  it("keeps en and id hiring catalogues in lockstep", () => {
    const en = JSON.parse(read("src/messages/en.json")) as Record<
      string,
      unknown
    >;
    const idn = JSON.parse(read("src/messages/id.json")) as Record<
      string,
      unknown
    >;
    const enKeys = flattenKeys(en.hiring).sort();
    const idKeys = flattenKeys(idn.hiring).sort();
    expect(enKeys.length).toBeGreaterThan(100);
    expect(idKeys).toEqual(enKeys);
    for (const value of Object.values(en.hiring as Record<string, unknown>)) {
      expect(typeof value === "object" && value !== null).toBe(true);
    }
    for (const key of [
      "vacancies",
      "pipeline",
      "candidates",
      "interviews",
      "offers",
    ]) {
      expect((en.nav as Record<string, unknown>)[key]).toBeTruthy();
      expect((idn.nav as Record<string, unknown>)[key]).toBeTruthy();
    }
    for (const code of [
      "PIPELINE_CONFIG_INVALID",
      "VACANCY_CLOSED",
      "DUPLICATE_APPLICATION",
      "STAGE_TRANSITION_INVALID",
      "SCORECARD_INCOMPLETE",
      "TEMPLATE_NOT_FOUND",
      "CHANNEL_DISABLED",
      "IDENTITY_AMBIGUOUS",
      "RATE_LIMITED",
    ]) {
      expect((en.errors as Record<string, unknown>)[code]).toBeTruthy();
      expect((idn.errors as Record<string, unknown>)[code]).toBeTruthy();
    }
    for (const loc of [en, idn]) {
      const placeholders = (
        (loc.hiring as Record<string, unknown>).templates as Record<
          string,
          unknown
        >
      ).placeholders as string;
      expect(placeholders).toContain("'{{candidate_name}}'");
      expect(placeholders).toContain("'{{salary}}'");
    }
    for (const key of ["editTitle", "editDescription", "saved"]) {
      expect(
        (
          (en.careers as Record<string, unknown>).profile as Record<
            string,
            unknown
          >
        )[key],
      ).toBeTruthy();
      expect(
        (
          (idn.careers as Record<string, unknown>).profile as Record<
            string,
            unknown
          >
        )[key],
      ).toBeTruthy();
    }
  });

  it("uses only Altics icons in hiring UI files", () => {
    const dirs = ["src/components/hiring", "src/app/(app)/hiring"];
    const files: string[] = [];
    const collect = (dir: string) => {
      for (const entry of readdirSync(path.join(root, dir), {
        withFileTypes: true,
      })) {
        const rel = path.join(dir, entry.name);
        if (entry.isDirectory()) collect(rel);
        else if (/\.(ts|tsx)$/.test(entry.name)) files.push(rel);
      }
    };
    dirs.forEach(collect);
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const source = read(file);
      expect(source, file).not.toContain("lucide-react");
    }
    const iconSources = files.filter((file) =>
      read(file).includes("@x1nx3r/altics-react-icons"),
    );
    expect(iconSources.length).toBeGreaterThan(0);
  });
});

describe("hiring UI output masking and idempotency envelope", () => {
  it("masks offered salary using maskedFields and the masked-value component", () => {
    const page = read("src/app/(app)/hiring/offers/page.tsx");
    expect(page).toContain("isFieldMasked");
    expect(page).toContain("HiringMaskedValue");
    expect(page).toContain("offeredSalary");
    const masked = read("src/components/hiring/masked-value.tsx");
    expect(masked).toContain("••••");
    expect(masked).toContain("aria-label");
  });

  it("requires client_request_id on every hiring UI action schema", () => {
    const schemas = [
      createVacancyActionSchema,
      updateVacancyActionSchema,
      vacancyActionSchema,
      closeVacancyActionSchema,
      moveStageActionSchema,
      scheduleInterviewActionSchema,
      updateInterviewActionSchema,
      cancelInterviewActionSchema,
      submitScorecardActionSchema,
      createOfferTemplateActionSchema,
      updateOfferTemplateActionSchema,
      createOfferActionSchema,
      sendOfferActionSchema,
      convertApplicationActionSchema,
    ];
    for (const schema of schemas) {
      expect(Object.keys(schema.shape)).toContain("client_request_id");
    }
  });

  it("accepts Idempotency-Key header or body client_request_id on any method", () => {
    const headerRequest = new Request("http://localhost/x", {
      method: "PATCH",
      headers: { "idempotency-key": " header-key " },
    });
    expect(requireHiringIdempotencyKey(headerRequest, {})).toBe("header-key");
    const bodyRequest = new Request("http://localhost/x", {
      method: "POST",
      body: JSON.stringify({ client_request_id: " body-key " }),
    });
    expect(
      requireHiringIdempotencyKey(bodyRequest, {
        client_request_id: " body-key ",
      }),
    ).toBe("body-key");
    const patchBodyRequest = new Request("http://localhost/x", {
      method: "PATCH",
    });
    expect(
      requireHiringIdempotencyKey(patchBodyRequest, {
        client_request_id: "patch-body-key",
      }),
    ).toBe("patch-body-key");
    const deleteBodyRequest = new Request("http://localhost/x", {
      method: "DELETE",
    });
    expect(
      requireHiringIdempotencyKey(deleteBodyRequest, {
        client_request_id: "delete-body-key",
      }),
    ).toBe("delete-body-key");
    expect(
      requireHiringIdempotencyKey(
        new Request("http://localhost/x", {
          method: "PATCH",
          headers: { "idempotency-key": "header-wins" },
        }),
        { client_request_id: "body-loses" },
      ),
    ).toBe("header-wins");
    try {
      requireHiringIdempotencyKey(
        new Request("http://localhost/x", { method: "POST" }),
        {},
      );
      expect.fail("missing idempotency key should throw");
    } catch (error) {
      expect((error as { code?: string }).code).toBe("VALIDATION_FAILED");
      expect((error as { fields?: Record<string, string> }).fields).toEqual({
        idempotencyKey: "required",
        client_request_id: "required",
      });
    }
  });

  it("every mutating hiring and public portal route enforces the idempotency key", () => {
    const routes = [
      ...walk("src/app/api/v1/hiring"),
      ...walk("src/app/api/v1/public"),
    ];
    expect(routes.length).toBeGreaterThan(20);
    const mutating = routes.filter((route) =>
      /export async function (POST|PATCH|PUT|DELETE)\b/.test(read(route)),
    );
    expect(mutating.length).toBeGreaterThan(15);
    for (const route of mutating) {
      const source = read(route);
      expect(source, route).toContain("requireHiringIdempotencyKey");
    }
    for (const route of routes) {
      const source = read(route);
      if (/export async function DELETE\b/.test(source)) {
        expect(source, route).toContain("requireHiringIdempotencyKey");
      }
    }
  });

  it("UI actions reference the same API scope keys as the route handlers", () => {
    const actions = read("src/lib/hiring/ui-actions.ts");
    for (const scope of [
      "POST /api/v1/hiring/vacancies",
      "PATCH /api/v1/hiring/vacancies/",
      "POST /api/v1/hiring/applications/",
      "POST /api/v1/hiring/interviews",
      "PATCH /api/v1/hiring/interviews/",
      "POST /api/v1/hiring/offer-templates",
      "POST /api/v1/hiring/offers",
      "POST /api/v1/hiring/offers/",
    ]) {
      expect(actions).toContain(scope);
    }
  });
});
