import { describe, expect, it } from "vitest";
import {
  companyFormDefaults,
  companyFormSchema,
  createCompanySchema,
  isValidCompanyTimeZone,
  normalizeCompanyCode,
  normalizeCompanyCurrency,
  setCompanyStatusSchema,
  updateCompanySchema,
} from "@/lib/platform/company-schemas";

describe("company schemas", () => {
  it("accepts the default form values", () => {
    const parsed = createCompanySchema.safeParse({
      ...companyFormDefaults,
      code: "jkt",
      name: "PT Jakarta",
      currency: "idr",
    });
    expect(parsed.success).toBe(true);
  });

  it("validates code, timezone and currency", () => {
    const parsed = companyFormSchema.safeParse({
      code: "-bad code",
      name: "",
      timezone: "Mars/Olympus",
      currency: "RP",
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const paths = parsed.error.issues.map((issue) => issue.path.join("."));
    expect(paths).toContain("code");
    expect(paths).toContain("name");
    expect(paths).toContain("timezone");
    expect(paths).toContain("currency");
  });

  it("checks IANA timezones and normalizes codes", () => {
    expect(isValidCompanyTimeZone("Asia/Jakarta")).toBe(true);
    expect(isValidCompanyTimeZone("UTC")).toBe(true);
    expect(isValidCompanyTimeZone("")).toBe(false);
    expect(isValidCompanyTimeZone("Not/A_Timezone")).toBe(false);
    expect(normalizeCompanyCode("  stc_1 ")).toBe("STC_1");
    expect(normalizeCompanyCurrency(" idr ")).toBe("IDR");
  });

  it("omits code and companyId from edit fields", () => {
    expect(Object.keys(updateCompanySchema.shape).sort()).toEqual([
      "companyId",
      "currency",
      "name",
      "timezone",
    ]);
  });

  it("allows only known company statuses", () => {
    expect(
      setCompanyStatusSchema.safeParse({
        companyId: "company-1",
        status: "INACTIVE",
      }).success,
    ).toBe(true);
    expect(
      setCompanyStatusSchema.safeParse({
        companyId: "company-1",
        status: "ARCHIVED",
      }).success,
    ).toBe(false);
  });
});
