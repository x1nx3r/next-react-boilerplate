import { describe, expect, it } from "vitest";
import {
  REDACTED_VALUE,
  SENSITIVE_AUDIT_KEYS,
  redactSensitiveFields,
} from "@/lib/audit/write";

describe("audit redaction", () => {
  it("deep-redacts every sensitive key in objects and arrays", () => {
    const input = {
      safeNote: "Ada",
      fullName: "Ada",
      candidateName: "Ada Candidate",
      legalName: "Ada Lovelace",
      preferredName: "Ada",
      dateOfBirth: "1990-01-01",
      gender: "FEMALE",
      photo: "photo-key",
      photoDocumentId: "doc-1",
      phone: "08123456789",
      phoneNumber: "08123456789",
      personalEmail: "ada@example.com",
      email: "ada@example.com",
      address: { city: "Jakarta" },
      maritalStatus: "SINGLE",
      dependents: [{ name: "kid" }],
      emergencyContact: { name: "Bob" },
      education: [{ school: "example" }],
      overallRating: "4.5",
      calibratedRating: "5",
      weightedScore: "4.4",
      scores: { self: 4, manager: 5 },
      rating: "4",
      comments: "reviewer comment",
      calibrationNotes: "calibration note",
      offeredSalary: 25_000_000,
      nik: "3171000000000001",
      npwp: "123",
      bpjsKesehatanNo: "bpjs-k",
      bpjsTkNo: "bpjs-tk",
      bankAccountNumber: "1234567890",
      bankAccountHolder: "Ada",
      bankName: "BCA",
      baseSalary: 10_000_000,
      defaultAmount: 500_000,
      salary: 12_000_000,
      gross: 13_000_000,
      net: 11_000_000,
      totalGross: 45_000_000,
      totalNet: 40_000_000,
      totalEmployerCost: 50_000_000,
      allowances: [{ type: "transport", amount: 500_000 }],
      deductions: [{ type: "tax", amount: 100_000 }],
      compensation: 12_000_000,
      grossAmount: 13_000_000,
      netAmount: 11_000_000,
      amount: 500_000,
      takeHomePay: 11_000_000,
      taxableIncome: 9_000_000,
      pph21: 100_000,
      bonus: 1_000_000,
      overtimePay: 200_000,
      nested: {
        deeper: [
          {
            bank_account_number: "999",
            bpjs_kesehatan_no: "x",
            note: "keep me",
          },
        ],
      },
    };
    const redacted = redactSensitiveFields(input) as Record<string, unknown>;
    for (const key of SENSITIVE_AUDIT_KEYS) {
      if (Object.prototype.hasOwnProperty.call(input, key)) {
        expect(redacted[key]).toBe(REDACTED_VALUE);
      }
    }
    expect(redacted.candidateName).toBe(REDACTED_VALUE);
    expect(redacted.safeNote).toBe("Ada");
    expect(redacted.nested).toEqual({
      deeper: [
        {
          bank_account_number: REDACTED_VALUE,
          bpjs_kesehatan_no: REDACTED_VALUE,
          note: "keep me",
        },
      ],
    });
    // the input payload is not mutated
    expect(input.nik).toBe("3171000000000001");
    expect(Object.keys(redacted).length).toBe(Object.keys(input).length);
  });

  it("explicitly redacts payroll defaultAmount and totalEmployerCost", () => {
    const redacted = redactSensitiveFields({
      defaultAmount: "500000.00",
      totalEmployerCost: "7082000.00",
      safeNote: "keep",
    }) as Record<string, unknown>;
    expect(redacted.defaultAmount).toBe(REDACTED_VALUE);
    expect(redacted.totalEmployerCost).toBe(REDACTED_VALUE);
    expect(redacted.safeNote).toBe("keep");
    expect(SENSITIVE_AUDIT_KEYS).toContain("defaultAmount");
    expect(SENSITIVE_AUDIT_KEYS).toContain("totalEmployerCost");
  });
  it("leaves non-sensitive values and dates intact", () => {
    const date = new Date("2026-01-01T00:00:00.000Z");
    const redacted = redactSensitiveFields({
      name: "Safe",
      occurredAt: date,
      count: 2,
      active: false,
    }) as Record<string, unknown>;
    expect(redacted).toEqual({
      name: "Safe",
      occurredAt: date,
      count: 2,
      active: false,
    });
  });
});
