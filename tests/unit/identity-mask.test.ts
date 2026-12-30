import { describe, expect, it } from "vitest";
import {
  AUDIT_REDACTED_KEYS,
  FIELD_GROUPS,
  canViewGroup,
  maskBankAccountNumber,
  maskNik,
  maskPersonFields,
  redactForAudit,
  type FieldGroup,
} from "@/lib/identity/mask";
import type { AuthorizeActor } from "@/lib/identity/authorize";

function actor(permissions: string[] = []): AuthorizeActor {
  return {
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
  };
}

const record = {
  id: "person-1",
  tenantId: "tenant-1",
  legalName: "Siti Rahma",
  preferredName: "Siti",
  dateOfBirth: new Date("1990-05-17T00:00:00.000Z"),
  gender: "FEMALE",
  religion: "ISLAM",
  photoDocumentId: "doc-photo-1",
  personalEmail: "siti.personal@example.com",
  phone: "+628123456789",
  address: { line: "Jl. Merdeka 1", city: "Karawang" },
  maritalStatus: "MARRIED",
  dependents: [{ name: "Anak Satu" }],
  emergencyContact: { name: "Budi", phone: "+62811111111" },
  education: [{ degree: "S1" }],
  employeeCode: "STC-00001",
  companyId: "company-1",
  orgUnitId: "org-eng",
  positionId: "pos-1",
  status: "ACTIVE",
  nik: "3173010101900001",
  npwp: "09.123.456.7-890.000",
  bpjsKesehatanNo: "0001234567890",
  bpjsTkNo: "2101123456789",
  bankName: "Bank Mandiri",
  bankAccountNumber: "1234567890123456",
  bankAccountHolder: "Siti Rahma",
  baseSalary: "15000000.00",
  salary: "14500000.00",
  allowances: { transport: 500000 },
  gross: "15500000.00",
  deductions: { tax: 1000000 },
  net: "14000000.00",
  scores: { communication: 4 },
  comments: "Strong performer",
  overallRating: "4.5",
  weightedScore: "4.2",
  calibratedRating: "4.3",
  calibrationNotes: "Calibration note",
};

const ALL_GROUP_FIELDS: string[] = Object.values(FIELD_GROUPS).flat();
const ALL_GROUPS: FieldGroup[] = Object.keys(FIELD_GROUPS) as FieldGroup[];

function fieldsOf(...groups: FieldGroup[]): string[] {
  return groups.flatMap((group) => [...FIELD_GROUPS[group]]);
}

describe("canViewGroup", () => {
  it("denies missing actors and unknown groups", () => {
    for (const group of ALL_GROUPS) {
      expect(canViewGroup(null, group)).toBe(false);
      expect(canViewGroup(undefined, group)).toBe(false);
    }
    expect(
      canViewGroup(actor(["hris.statutory.view"]), "UNKNOWN" as FieldGroup),
    ).toBe(false);
  });

  it("denies every group without tokens or identity flags", () => {
    const subject = actor([]);
    for (const group of ALL_GROUPS) {
      expect(canViewGroup(subject, group)).toBe(false);
    }
  });

  it("requires hris.statutory.view for STATUTORY and BANK", () => {
    const statutory = actor(["hris.statutory.view"]);
    expect(canViewGroup(statutory, "STATUTORY")).toBe(true);
    expect(canViewGroup(statutory, "BANK")).toBe(true);
    expect(canViewGroup(statutory, "PAYROLL")).toBe(false);
    expect(canViewGroup(statutory, "CONTACT", { isHr: true })).toBe(true);

    const fake = actor(["hris.statutory.view.fake", "statutory.view"]);
    expect(canViewGroup(fake, "STATUTORY")).toBe(false);
    expect(canViewGroup(fake, "BANK")).toBe(false);
  });

  it("requires hris.salary.view or self + payslip read for PAYROLL", () => {
    const salary = actor(["hris.salary.view"]);
    expect(canViewGroup(salary, "PAYROLL")).toBe(true);
    expect(canViewGroup(salary, "STATUTORY")).toBe(false);

    const payslip = actor(["hris.payroll.payslip.read"]);
    expect(canViewGroup(payslip, "PAYROLL")).toBe(false);
    expect(canViewGroup(payslip, "PAYROLL", { isSelf: true })).toBe(true);
    expect(
      canViewGroup(payslip, "PAYROLL", {
        subjectEmployeeId: "emp-1",
        actorEmployeeId: "emp-1",
      }),
    ).toBe(true);
    expect(
      canViewGroup(payslip, "PAYROLL", "emp-1", {
        actorEmployeeId: "emp-2",
      }),
    ).toBe(false);
  });

  it("allows CONTACT and FAMILY_EMERGENCY_EDUCATION for HR or self only", () => {
    const subject = actor([]);
    expect(canViewGroup(subject, "CONTACT", { isHr: true })).toBe(true);
    expect(canViewGroup(subject, "CONTACT", { isSelf: true })).toBe(true);
    expect(canViewGroup(subject, "CONTACT", "emp-1")).toBe(false);
    expect(canViewGroup(subject, "CONTACT", "emp-1", { isManager: true })).toBe(
      false,
    );
    expect(
      canViewGroup(subject, "FAMILY_EMERGENCY_EDUCATION", { isHr: true }),
    ).toBe(true);
    expect(
      canViewGroup(subject, "FAMILY_EMERGENCY_EDUCATION", { isSelf: true }),
    ).toBe(true);
    expect(
      canViewGroup(subject, "FAMILY_EMERGENCY_EDUCATION", { isManager: true }),
    ).toBe(false);
  });

  it("allows IDENTITY for HR, self or manager and ADMINISTRATIVE for all three", () => {
    const subject = actor([]);
    expect(canViewGroup(subject, "IDENTITY", { isHr: true })).toBe(true);
    expect(canViewGroup(subject, "IDENTITY", { isSelf: true })).toBe(true);
    expect(canViewGroup(subject, "IDENTITY", { isManager: true })).toBe(true);
    expect(canViewGroup(subject, "ADMINISTRATIVE", { isHr: true })).toBe(true);
    expect(canViewGroup(subject, "ADMINISTRATIVE", { isSelf: true })).toBe(
      true,
    );
    expect(canViewGroup(subject, "ADMINISTRATIVE", { isManager: true })).toBe(
      true,
    );
    expect(canViewGroup(actor(["hris.employee.read"]), "ADMINISTRATIVE")).toBe(
      false,
    );
  });

  it("requires scope flags plus a performance token (or config) for ASSESSMENT", () => {
    const none = actor([]);
    const cycle = actor(["hris.performance.cycle.read"]);
    expect(canViewGroup(cycle, "ASSESSMENT", { isManager: true })).toBe(true);
    expect(canViewGroup(cycle, "ASSESSMENT", { isSelf: true })).toBe(true);
    expect(canViewGroup(cycle, "ASSESSMENT", { isHr: true })).toBe(true);
    expect(canViewGroup(cycle, "ASSESSMENT")).toBe(false);
    expect(canViewGroup(none, "ASSESSMENT", { isHr: true })).toBe(false);
    expect(canViewGroup(none, "ASSESSMENT", { assessmentVisible: true })).toBe(
      true,
    );
    expect(
      canViewGroup(
        actor(["hris.performance.assessment.manager"]),
        "ASSESSMENT",
        {
          isManager: true,
        },
      ),
    ).toBe(true);
  });
});

describe("maskPersonFields", () => {
  it("masks every group and never leaks real values for an unprivileged actor", () => {
    const result = maskPersonFields(record, actor([]));
    const data = result.data as Record<string, unknown>;

    expect(result.maskedFields).toEqual(ALL_GROUP_FIELDS);
    for (const field of ALL_GROUP_FIELDS) {
      expect(data[field]).toBeNull();
    }
    expect(data.id).toBe("person-1");
    expect(data.tenantId).toBe("tenant-1");

    const serialized = JSON.stringify(result.data);
    for (const secret of [
      "ISLAM",
      "3173010101900001",
      "09.123.456.7-890.000",
      "0001234567890",
      "1234567890123456",
      "Bank Mandiri",
      "15000000.00",
      "siti.personal@example.com",
      "+628123456789",
      "Strong performer",
      "1990-05-17",
    ]) {
      expect(serialized).not.toContain(secret);
    }
    expect(record.nik).toBe("3173010101900001");
  });

  it("does not mutate the input record", () => {
    const input = { nik: "3173010101900001", legalName: "Siti Rahma" };
    const result = maskPersonFields(input, actor([]));
    expect(input).toEqual({
      nik: "3173010101900001",
      legalName: "Siti Rahma",
    });
    expect(result.data).not.toBe(input);
    expect(result.data).toEqual({ nik: null, legalName: null });
  });

  it("unmasks statutory and bank with statutory token, still masks payroll", () => {
    const result = maskPersonFields(record, actor(["hris.statutory.view"]), {
      isHr: true,
    });
    const data = result.data as Record<string, unknown>;

    expect(result.maskedFields).toEqual(fieldsOf("PAYROLL", "ASSESSMENT"));
    expect(data.legalName).toBe("Siti Rahma");
    expect(data.personalEmail).toBe("siti.personal@example.com");
    expect(data.maritalStatus).toBe("MARRIED");
    expect(data.employeeCode).toBe("STC-00001");
    expect(data.nik).toBe("3173010101900001");
    expect(data.npwp).toBe("09.123.456.7-890.000");
    expect(data.bpjsKesehatanNo).toBe("0001234567890");
    expect(data.bpjsTkNo).toBe("2101123456789");
    expect(data.bankName).toBe("Bank Mandiri");
    expect(data.bankAccountNumber).toBe("1234567890123456");
    expect(data.baseSalary).toBeNull();
    expect(data.net).toBeNull();
    expect(data.scores).toBeNull();

    const serialized = JSON.stringify(result.data);
    expect(serialized).not.toContain("15000000.00");
    expect(serialized).not.toContain("Strong performer");
  });

  it("unmasks payroll with salary token but masks statutory and bank", () => {
    const result = maskPersonFields(record, actor(["hris.salary.view"]), {
      isHr: true,
    });
    const data = result.data as Record<string, unknown>;

    expect(result.maskedFields).toEqual(
      fieldsOf("STATUTORY", "BANK", "ASSESSMENT"),
    );
    expect(data.baseSalary).toBe("15000000.00");
    expect(data.allowances).toEqual({ transport: 500000 });
    expect(data.gross).toBe("15500000.00");
    expect(data.deductions).toEqual({ tax: 1000000 });
    expect(data.net).toBe("14000000.00");
    expect(data.nik).toBeNull();
    expect(data.bankAccountNumber).toBeNull();

    const serialized = JSON.stringify(result.data);
    expect(serialized).not.toContain("3173010101900001");
    expect(serialized).not.toContain("1234567890123456");
    expect(serialized).not.toContain("Bank Mandiri");
  });

  it("lets an employee see their own payroll with payslip read, not statutory data", () => {
    const result = maskPersonFields(
      record,
      actor(["hris.self.read", "hris.payroll.payslip.read"]),
      { isSelf: true },
    );
    const data = result.data as Record<string, unknown>;

    expect(result.maskedFields).toEqual(
      fieldsOf("STATUTORY", "BANK", "ASSESSMENT"),
    );
    expect(data.legalName).toBe("Siti Rahma");
    expect(data.personalEmail).toBe("siti.personal@example.com");
    expect(data.employeeCode).toBe("STC-00001");
    expect(data.baseSalary).toBe("15000000.00");
    expect(data.net).toBe("14000000.00");
    expect(data.nik).toBeNull();
    expect(data.bankAccountNumber).toBeNull();
  });

  it("does not give payslip read access to another employee's payroll", () => {
    const result = maskPersonFields(
      record,
      actor(["hris.payroll.payslip.read"]),
      { isSelf: false },
    );
    const data = result.data as Record<string, unknown>;
    expect(data.baseSalary).toBeNull();
    expect(result.maskedFields).toContain("baseSalary");
    expect(data.nik).toBeNull();
  });

  it("gives a manager name-only identity plus administrative fields", () => {
    const result = maskPersonFields(
      record,
      actor(["hris.employee.read", "hris.performance.cycle.read"]),
      { isManager: true },
    );
    const data = result.data as Record<string, unknown>;

    expect(data.legalName).toBe("Siti Rahma");
    expect(data.preferredName).toBe("Siti");
    expect(data.dateOfBirth).toBeNull();
    expect(data.gender).toBeNull();
    expect(data.photoDocumentId).toBeNull();
    expect(data.employeeCode).toBe("STC-00001");
    expect(data.orgUnitId).toBe("org-eng");
    expect(data.positionId).toBe("pos-1");
    expect(data.status).toBe("ACTIVE");
    expect(data.personalEmail).toBeNull();
    expect(data.phone).toBeNull();
    expect(data.maritalStatus).toBeNull();
    expect(data.nik).toBeNull();
    expect(data.bankAccountNumber).toBeNull();
    expect(data.baseSalary).toBeNull();
    expect(data.scores).toEqual({ communication: 4 });
    expect(result.maskedFields).toEqual([
      "dateOfBirth",
      "gender",
      "religion",
      "photoDocumentId",
      ...fieldsOf(
        "CONTACT",
        "FAMILY_EMERGENCY_EDUCATION",
        "STATUTORY",
        "BANK",
        "PAYROLL",
      ),
    ]);
  });

  it("keeps manager name-only identity even when manager has unmask tokens", () => {
    const result = maskPersonFields(
      record,
      actor(["hris.statutory.view", "hris.salary.view"]),
      { isManager: true },
    );
    const data = result.data as Record<string, unknown>;
    expect(data.legalName).toBe("Siti Rahma");
    expect(data.dateOfBirth).toBeNull();
    expect(data.personalEmail).toBeNull();
    expect(data.nik).toBe("3173010101900001");
    expect(data.bankAccountNumber).toBe("1234567890123456");
    expect(data.baseSalary).toBe("15000000.00");
    expect(result.maskedFields).toEqual([
      "dateOfBirth",
      "gender",
      "religion",
      "photoDocumentId",
      ...fieldsOf("CONTACT", "FAMILY_EMERGENCY_EDUCATION", "ASSESSMENT"),
    ]);
  });

  it("returns no masked fields when HR has all group tokens and visibility", () => {
    const result = maskPersonFields(
      record,
      actor([
        "hris.statutory.view",
        "hris.salary.view",
        "hris.performance.cycle.read",
      ]),
      { isHr: true },
    );
    expect(result.maskedFields).toEqual([]);
    expect(result.data).toEqual(record);
  });

  it("supports positional subjectEmployeeId with flag object", () => {
    const payslip = actor(["hris.payroll.payslip.read"]);
    const result = maskPersonFields(record, payslip, "emp-1", {
      actorEmployeeId: "emp-1",
    });
    const data = result.data as Record<string, unknown>;
    expect(data.baseSalary).toBe("15000000.00");
    expect(data.personalEmail).toBe("siti.personal@example.com");
    expect(data.nik).toBeNull();
  });

  it("handles sparse records and reports only present fields", () => {
    const result = maskPersonFields(
      { nik: null, legalName: "Siti", unknown: "keep" },
      actor([]),
    );
    expect(result.data).toEqual({
      nik: null,
      legalName: null,
      unknown: "keep",
    });
    expect(result.maskedFields).toEqual(["legalName", "nik"]);
  });
});

describe("masking helpers", () => {
  it("fully redacts NIK and bank account values to null", () => {
    expect(maskNik("3173010101900001")).toBeNull();
    expect(maskNik(null)).toBeNull();
    expect(maskBankAccountNumber("1234567890123456")).toBeNull();
    expect(maskBankAccountNumber(undefined)).toBeNull();
  });
});

describe("redactForAudit", () => {
  it("redacts every sensitive key in nested objects and arrays", () => {
    const payload = {
      legalName: "Siti Rahma",
      candidateName: "Budi Candidate",
      nik: "3173010101900001",
      npwp: "09.123.456.7-890.000",
      bpjsKesehatanNo: "0001234567890",
      bpjsTkNo: "2101123456789",
      bankAccountNumber: "1234567890123456",
      bankAccountHolder: "Siti Rahma",
      bankName: "Bank Mandiri",
      baseSalary: "15000000.00",
      salary: "14500000.00",
      gross: "15500000.00",
      net: "14000000.00",
      allowances: [{ transport: 500000 }],
      deductions: { tax: 1000000 },
      nested: {
        employee: {
          nik: "3173010101900002",
          bank_account_number: "9999999999999999",
          BPJS_TK_NO: "2101123456788",
          safe: "visible",
        },
        list: [
          { npwp: "09.999.999.9-999.000", baseSalary: "20000000.00" },
          "plain-string",
          null,
        ],
      },
    };

    const redacted = redactForAudit(payload);

    for (const key of AUDIT_REDACTED_KEYS) {
      if (Object.prototype.hasOwnProperty.call(payload, key)) {
        expect(redacted[key as keyof typeof redacted]).toBe("[REDACTED]");
      }
    }
    expect(redacted.legalName).toBe("[REDACTED]");
    expect(redacted.nested.employee).toEqual({
      nik: "[REDACTED]",
      bank_account_number: "[REDACTED]",
      BPJS_TK_NO: "[REDACTED]",
      safe: "visible",
    });
    expect(redacted.nested.list).toEqual([
      { npwp: "[REDACTED]", baseSalary: "[REDACTED]" },
      "plain-string",
      null,
    ]);

    const serialized = JSON.stringify(redacted);
    for (const secret of [
      "3173010101900001",
      "09.123.456.7-890.000",
      "0001234567890",
      "2101123456789",
      "1234567890123456",
      "15000000.00",
      "14500000.00",
      "15500000.00",
      "14000000.00",
      "3173010101900002",
      "9999999999999999",
      "20000000.00",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("deep-clones without mutating the original payload", () => {
    const payload = {
      nik: "3173010101900001",
      nested: { bankAccountNumber: "1234567890123456", safe: { value: 1 } },
      list: [{ gross: "100.00" }],
    };
    const redacted = redactForAudit(payload);

    expect(redacted).not.toBe(payload);
    expect(redacted.nested).not.toBe(payload.nested);
    expect(redacted.nested.safe).not.toBe(payload.nested.safe);
    expect(redacted.list).not.toBe(payload.list);
    expect(payload.nik).toBe("3173010101900001");
    expect(payload.nested.bankAccountNumber).toBe("1234567890123456");
    expect(payload.nested.safe).toEqual({ value: 1 });
    expect(payload.list[0].gross).toBe("100.00");
  });

  it("passes primitives through and preserves dates and nulls", () => {
    expect(redactForAudit("text")).toBe("text");
    expect(redactForAudit(42)).toBe(42);
    expect(redactForAudit(null)).toBeNull();
    expect(redactForAudit(undefined)).toBeUndefined();

    const date = new Date("2026-01-02T03:04:05.000Z");
    const result = redactForAudit({ date, missing: null });
    expect(result.date).toEqual(date);
    expect(result.date).not.toBe(date);
    expect(result.missing).toBeNull();
  });

  it("serializes objects with toJSON before key redaction", () => {
    const result = redactForAudit({
      gross: { toJSON: () => "99.00" },
      amount: { toJSON: () => "42.00" },
    });
    expect(result).toEqual({ gross: "[REDACTED]", amount: "[REDACTED]" });
  });
});
