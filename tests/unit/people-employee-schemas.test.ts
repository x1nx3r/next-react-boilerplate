import { describe, expect, it } from "vitest";
import {
  createEmployeeSchema,
  employeeProfilePatchSchema,
  findRestrictedSelfFields,
  rehireEmployeeSchema,
  resolveSelfServiceFields,
} from "@/lib/people/employee-schemas";
import { formatEmployeeCode } from "@/lib/people/numbering";

const VALID_CREATE = {
  legalName: "Ayu Lestari",
  personalEmail: "ayu@example.com",
  nik: "3273010101010001",
  npwp: "01.234.567.8-901.000",
  bankName: "Bank Mandiri",
  bankAccountNumber: "1234567890",
  bankAccountHolder: "Ayu Lestari",
  employmentTypeId: "01J00000000000000000000001",
  startDate: "2026-01-15",
  orgUnitId: "01J00000000000000000000002",
  positionId: "01J00000000000000000000003",
};

describe("formatEmployeeCode", () => {
  it("zero-pads the sequence and omits the year when yearFlag is false", () => {
    expect(
      formatEmployeeCode(
        { prefix: "STC-", sequenceLength: 5, yearFlag: false },
        7,
      ),
    ).toBe("STC-00007");
    expect(
      formatEmployeeCode(
        { prefix: "EMP-", sequenceLength: 3, yearFlag: false },
        1234,
      ),
    ).toBe("EMP-1234");
  });

  it("appends the year when yearFlag is true", () => {
    expect(
      formatEmployeeCode(
        { prefix: "EMP-", sequenceLength: 4, yearFlag: true },
        42,
        2026,
      ),
    ).toBe("EMP-0042-2026");
  });

  it("rejects non-positive sequences", () => {
    expect(() =>
      formatEmployeeCode(
        { prefix: "EMP-", sequenceLength: 4, yearFlag: false },
        0,
      ),
    ).toThrow();
  });
});

describe("employee zod schemas", () => {
  it("accepts a valid create payload and normalises dates to UTC midnight", () => {
    const result = createEmployeeSchema.parse({
      ...VALID_CREATE,
      npwp: "0123456789012345",
      dateOfBirth: "1990-04-20",
      religion: "Islam",
    });
    expect(result.legalName).toBe("Ayu Lestari");
    expect(result.religion).toBe("Islam");
    expect(result.startDate.toISOString()).toBe("2026-01-15T00:00:00.000Z");
    expect(result.dateOfBirth?.toISOString()).toBe("1990-04-20T00:00:00.000Z");
  });

  it("validates optional religion on profile patches", () => {
    expect(
      employeeProfilePatchSchema.safeParse({ religion: "Katolik" }).success,
    ).toBe(true);
    expect(
      employeeProfilePatchSchema.safeParse({ religion: "x".repeat(81) })
        .success,
    ).toBe(false);
  });

  it("accepts 15 and 16 digit NPWP values and rejects malformed statutory values", () => {
    expect(
      createEmployeeSchema.safeParse({
        ...VALID_CREATE,
        npwp: "012345678901234",
      }).success,
    ).toBe(true);
    expect(
      createEmployeeSchema.safeParse({
        ...VALID_CREATE,
        npwp: "0123456789012345",
      }).success,
    ).toBe(true);
    expect(
      createEmployeeSchema.safeParse({ ...VALID_CREATE, nik: "12345" }).success,
    ).toBe(false);
    expect(
      createEmployeeSchema.safeParse({
        ...VALID_CREATE,
        npwp: "12.345.6789-012.345",
      }).success,
    ).toBe(false);
    expect(
      createEmployeeSchema.safeParse({
        ...VALID_CREATE,
        bankAccountNumber: "123-456",
      }).success,
    ).toBe(false);
    expect(
      createEmployeeSchema.safeParse({
        ...VALID_CREATE,
        personalEmail: "not-an-email",
      }).success,
    ).toBe(false);
  });

  it("validates patch schemas and rehire payloads", () => {
    expect(employeeProfilePatchSchema.safeParse({}).success).toBe(false);
    expect(
      employeeProfilePatchSchema.safeParse({ phone: "08123456789" }).success,
    ).toBe(true);
    expect(
      employeeProfilePatchSchema.safeParse({ nik: "3273010101010001" }).success,
    ).toBe(true);
    expect(
      rehireEmployeeSchema.safeParse({
        employmentTypeId: "01J00000000000000000000001",
        startDate: "2026-02-01",
        orgUnitId: "01J00000000000000000000002",
        positionId: "01J00000000000000000000003",
      }).success,
    ).toBe(true);
  });
});

describe("self-service field whitelist", () => {
  it("maps the default config photo alias to photoDocumentId", () => {
    const fields = resolveSelfServiceFields(undefined);
    expect(fields).toEqual([
      "phone",
      "address",
      "emergencyContact",
      "education",
      "photoDocumentId",
    ]);
    expect(resolveSelfServiceFields(["phone", "photo"])).toEqual([
      "phone",
      "photoDocumentId",
    ]);
    expect(resolveSelfServiceFields([])).toEqual([]);
  });

  it("finds restricted keys using the canonical whitelist", () => {
    const allowed = resolveSelfServiceFields(["phone", "photo"]);
    expect(
      findRestrictedSelfFields({ phone: "0812", photo: "doc-1" }, allowed),
    ).toEqual([]);
    expect(
      findRestrictedSelfFields(
        { phone: "0812", employeeCode: "X", nik: "1" },
        allowed,
      ),
    ).toEqual(["employeeCode", "nik"]);
  });
});
