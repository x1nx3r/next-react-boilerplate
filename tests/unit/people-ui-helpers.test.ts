import { describe, expect, it } from "vitest";
import {
  buildCreateEmployeeInput,
  buildEmployeeProfilePatch,
  buildPeopleHref,
  createEmployeeFormDefaults,
  createEmployeeFormSchema,
  displayFieldValue,
  employeeProfileFormDefaults,
  flattenOrgTreeOptions,
  formatDetailValue,
  isMaskedField,
  MASKED_PLACEHOLDER,
  parsePeopleSearchParams,
  serverErrorMessageKey,
  serverFieldMessageKey,
} from "@/lib/people/ui-helpers";

describe("people directory helpers", () => {
  it("whitelists search params and drops unknown values", () => {
    const parsed = parsePeopleSearchParams({
      q: "  Ayu  ",
      orgUnitId: "unit_01-abc",
      status: "ACTIVE",
      cursor: "abc123",
      history: "_,abc123",
    });
    expect(parsed).toEqual({
      q: "Ayu",
      orgUnitId: "unit_01-abc",
      status: "ACTIVE",
      cursor: "abc123",
      history: ["", "abc123"],
    });
  });
  it("drops invalid org ids, statuses and trims long queries", () => {
    const parsed = parsePeopleSearchParams({
      q: ["x".repeat(150), "second"],
      orgUnitId: "bad id/../",
      status: "NOT_A_STATUS",
      cursor: "",
      history: "",
    });
    expect(parsed.q).toBe("x".repeat(120));
    expect(parsed.orgUnitId).toBe("");
    expect(parsed.status).toBe("");
    expect(parsed.cursor).toBeNull();
    expect(parsed.history).toEqual([]);
  });
  it("builds directory hrefs and encodes the cursor history root", () => {
    expect(buildPeopleHref({})).toBe("/people");
    expect(
      buildPeopleHref({
        q: " Ayu ",
        orgUnitId: "unit1",
        status: "ACTIVE",
        cursor: "next",
        history: ["", "next"],
      }),
    ).toBe(
      "/people?q=Ayu&orgUnitId=unit1&status=ACTIVE&cursor=next&history=_%2Cnext",
    );
  });
});

describe("masking display helpers", () => {
  it("renders masked fields as bullets regardless of the raw value", () => {
    expect(isMaskedField(["nik"], "nik")).toBe(true);
    expect(isMaskedField(undefined, "nik")).toBe(false);
    expect(displayFieldValue(null, ["nik"], "nik")).toBe(MASKED_PLACEHOLDER);
    expect(displayFieldValue("3273010101010001", ["nik"], "nik")).toBe(
      MASKED_PLACEHOLDER,
    );
    expect(displayFieldValue("Ayu", ["nik"], "legalName")).toBe("Ayu");
  });
  it("formats empty and nested values for display", () => {
    expect(displayFieldValue(null, undefined, "phone")).toBe("—");
    expect(displayFieldValue("   ", undefined, "phone")).toBe("—");
    expect(formatDetailValue({ line: "Jl. Merdeka 1", city: "Karawang" })).toBe(
      "Jl. Merdeka 1, Karawang",
    );
    expect(formatDetailValue([{ school: "UI" }, { school: "ITB" }])).toBe(
      "UI; ITB",
    );
    expect(formatDetailValue(new Date("2026-01-15T00:00:00.000Z"))).toBe(
      "2026-01-15",
    );
  });
});

describe("profile form helpers", () => {
  it("round-trips address, emergency contact and education JSON", () => {
    const defaults = employeeProfileFormDefaults({
      address: { line: "Jl. A", city: "Bogor" },
      emergencyContact: { name: "Ibu", phone: "0812" },
      education: [{ school: "UI", level: "S1" }],
    });
    expect(defaults.addressLine).toBe("Jl. A");
    expect(defaults.addressCity).toBe("Bogor");
    expect(defaults.emergencyName).toBe("Ibu");
    expect(defaults.emergencyPhone).toBe("0812");
    expect(defaults.educationSchool).toBe("UI");
    expect(defaults.educationLevel).toBe("S1");
    const patch = buildEmployeeProfilePatch(defaults, [
      "address",
      "emergencyContact",
      "education",
    ]);
    expect(patch).toEqual({
      address: { line: "Jl. A", city: "Bogor" },
      emergencyContact: { name: "Ibu", phone: "0812" },
      education: [{ school: "UI", level: "S1" }],
    });
    const cleared = buildEmployeeProfilePatch(createEmployeeFormDefaults(), [
      "address",
      "emergencyContact",
      "education",
    ]);
    expect(cleared).toEqual({
      address: null,
      emergencyContact: null,
      education: null,
    });
  });
  it("maps person records to profile form defaults", () => {
    const defaults = employeeProfileFormDefaults({
      legalName: "Ayu",
      dateOfBirth: new Date("1990-04-20T00:00:00.000Z"),
      gender: "FEMALE",
      address: { line: "Jl. Merdeka 1", city: "Karawang" },
      emergencyContact: { name: "Ibu", phone: "0812" },
      education: [{ school: "UI", level: "S1", year: "2012" }],
      nik: null,
    });
    expect(defaults.legalName).toBe("Ayu");
    expect(defaults.dateOfBirth).toBe("1990-04-20");
    expect(defaults.gender).toBe("FEMALE");
    expect(defaults.addressLine).toBe("Jl. Merdeka 1");
    expect(defaults.addressCity).toBe("Karawang");
    expect(defaults.emergencyName).toBe("Ibu");
    expect(defaults.educationSchool).toBe("UI");
    expect(defaults.educationYear).toBe("2012");
    expect(defaults.nik).toBe("");
  });
  it("builds create payloads with null for blank optional fields", () => {
    const values = {
      ...createEmployeeFormDefaults(),
      legalName: " Ayu Lestari ",
      personalEmail: "ayu@example.com",
      dateOfBirth: "1990-04-20",
      gender: "FEMALE" as const,
      nik: "3273010101010001",
      employmentTypeId: "type1",
      orgUnitId: "unit1",
      positionId: "pos1",
      startDate: "2026-01-15",
    };
    const payload = buildCreateEmployeeInput(values);
    expect(payload.legalName).toBe("Ayu Lestari");
    expect(payload.preferredName).toBeNull();
    expect(payload.gender).toBe("FEMALE");
    expect(payload.probationEndDate).toBeNull();
    expect(payload.startDate).toBe("2026-01-15");
  });
  it("builds profile patches only for requested fields", () => {
    const values = {
      ...createEmployeeFormDefaults(),
      legalName: "Ayu",
      phone: " 0812 ",
      addressLine: "Jl. Merdeka 1",
      addressCity: "Karawang",
      emergencyName: "Ibu",
      educationSchool: "UI",
    };
    const patch = buildEmployeeProfilePatch(values, [
      "phone",
      "address",
      "emergencyContact",
      "education",
    ]);
    expect(patch).toEqual({
      phone: "0812",
      address: { line: "Jl. Merdeka 1", city: "Karawang" },
      emergencyContact: { name: "Ibu" },
      education: [{ school: "UI" }],
    });
    expect(patch).not.toHaveProperty("legalName");
  });
  it("validates NIK, NPWP, bank digits and dates", () => {
    const base = {
      ...createEmployeeFormDefaults(),
      legalName: "Ayu",
      employmentTypeId: "type1",
      orgUnitId: "unit1",
      positionId: "pos1",
      startDate: "2026-01-15",
    };
    expect(createEmployeeFormSchema.safeParse(base).success).toBe(true);
    expect(
      createEmployeeFormSchema.safeParse({ ...base, nik: "123" }).success,
    ).toBe(false);
    expect(
      createEmployeeFormSchema.safeParse({ ...base, npwp: "123" }).success,
    ).toBe(false);
    expect(
      createEmployeeFormSchema.safeParse({
        ...base,
        bankAccountNumber: "12ab",
      }).success,
    ).toBe(false);
    expect(
      createEmployeeFormSchema.safeParse({ ...base, startDate: "2026-02-30" })
        .success,
    ).toBe(false);
  });
});

describe("org tree and error mapping helpers", () => {
  it("flattens active org tree nodes with depth", () => {
    const options = flattenOrgTreeOptions([
      {
        orgUnitId: "u1",
        name: "HQ",
        code: "HQ",
        status: "ACTIVE",
        children: [
          {
            orgUnitId: "u2",
            name: "Engineering",
            code: "ENG",
            status: "ACTIVE",
            children: [],
          },
          {
            orgUnitId: "u3",
            name: "Old",
            code: "OLD",
            status: "ARCHIVED",
            children: [],
          },
        ],
      },
    ]);
    expect(options).toEqual([
      { id: "u1", name: "HQ", code: "HQ", depth: 0 },
      { id: "u2", name: "Engineering", code: "ENG", depth: 1 },
    ]);
  });
  it("maps domain error codes and field values to message keys", () => {
    expect(serverErrorMessageKey("EMPLOYEE_DUPLICATE")).toBe(
      "errors.EMPLOYEE_DUPLICATE",
    );
    expect(serverErrorMessageKey("FIELD_RESTRICTED")).toBe(
      "errors.FIELD_RESTRICTED",
    );
    expect(serverErrorMessageKey("FORBIDDEN_SCOPE")).toBe("errors.forbidden");
    expect(serverErrorMessageKey("SOMETHING_NEW")).toBe("errors.unexpected");
    expect(serverFieldMessageKey("validation.nik", "VALIDATION_FAILED")).toBe(
      "validation.nik",
    );
    expect(
      serverFieldMessageKey("identity_already_registered", "VALIDATION_FAILED"),
    ).toBe("errors.IDENTITY_ALREADY_REGISTERED");
    expect(
      serverFieldMessageKey("employment_controlled", "CONFLICT_STATE"),
    ).toBe("errors.CONFLICT_STATE");
  });
});
