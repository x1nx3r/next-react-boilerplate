import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resolveAttendanceActionError } from "@/components/attendance/schemas";
import { resolveOrganizationActionError } from "@/components/organization/schemas";
import { resolvePayrollActionError } from "@/components/payroll/helpers";
import { ERROR_REGISTRY } from "@/lib/platform/errors";
import { serverErrorMessageKey } from "@/lib/people/ui-helpers";

type Messages = {
  errors: Record<string, string>;
  attendance: { errors: Record<string, string> };
  organization: { errors: Record<string, string> };
};

const en = JSON.parse(readFileSync("src/messages/en.json", "utf8")) as Messages;
const id = JSON.parse(readFileSync("src/messages/id.json", "utf8")) as Messages;

function translationFor(
  catalogue: Record<string, unknown>,
  key: string,
): string | undefined {
  const parts = key.split(".");
  let current: unknown = catalogue;
  for (const part of parts) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : undefined;
}

describe("error translation catalogs", () => {
  it("defines every registry code in both locales", () => {
    for (const code of Object.keys(ERROR_REGISTRY)) {
      expect(en.errors?.[code], `en.errors.${code}`).toBeTruthy();
      expect(id.errors?.[code], `id.errors.${code}`).toBeTruthy();
    }
  });

  it("translates organization error keys to Indonesian in id.json", () => {
    for (const code of [
      "EMPLOYEE_CODE_CONFLICT",
      "EMPLOYEE_DUPLICATE",
      "FIELD_RESTRICTED",
      "ASSIGNMENT_CONFLICT",
      "MANAGER_INACTIVE",
      "SELF_MANAGER_INVALID",
    ]) {
      expect(id.organization?.errors?.[code], code).toBeTruthy();
      expect(id.organization.errors[code], code).not.toBe(
        en.organization?.errors?.[code],
      );
    }
  });
});

describe("shared action error key mapping", () => {
  const resolvers = [
    ["attendance", resolveAttendanceActionError],
    ["organization", resolveOrganizationActionError],
    ["payroll", resolvePayrollActionError],
    ["people", serverErrorMessageKey],
  ] as const;

  it("maps global codes identically across every UI resolver", () => {
    const cases: Array<[string, string]> = [
      ["UNAUTHORIZED", "errors.unauthorized"],
      ["SESSION_REVOKED", "errors.unauthorized"],
      ["FORBIDDEN_SCOPE", "errors.forbidden"],
      ["TENANT_SCOPE_VIOLATION", "errors.forbidden"],
      ["FIELD_RESTRICTED", "errors.FIELD_RESTRICTED"],
      ["RATE_LIMITED", "errors.RATE_LIMITED"],
      ["EXPORT_EXPIRED", "errors.EXPORT_EXPIRED"],
      ["AUDIT_UNAVAILABLE", "errors.AUDIT_UNAVAILABLE"],
    ];
    for (const [name, resolver] of resolvers) {
      for (const [code, expected] of cases) {
        const mapped = resolver(code);
        expect(mapped, `${name}:${code}`).toBe(expected);
        expect(translationFor(en, mapped), `en:${mapped}`).toBeTruthy();
        expect(translationFor(id, mapped), `id:${mapped}`).toBeTruthy();
      }
    }
  });

  it("keeps module namespaces translated in both locales", () => {
    const moduleCases: Array<[string, string]> = [
      [
        resolveAttendanceActionError("SITE_IN_USE"),
        "attendance.errors.SITE_IN_USE",
      ],
      [
        resolveAttendanceActionError("SELF_APPROVAL_FORBIDDEN"),
        "attendance.errors.SELF_APPROVAL_FORBIDDEN",
      ],
      [
        resolveOrganizationActionError("ORG_CYCLE_DETECTED"),
        "organization.errors.ORG_CYCLE_DETECTED",
      ],
      [
        resolvePayrollActionError("SELF_APPROVAL_FORBIDDEN"),
        "errors.SELF_APPROVAL_FORBIDDEN",
      ],
    ];
    for (const [key, expected] of moduleCases) {
      expect(key).toBe(expected);
      expect(translationFor(en, key), `en:${key}`).toBeTruthy();
      expect(translationFor(id, key), `id:${key}`).toBeTruthy();
    }
  });
});
