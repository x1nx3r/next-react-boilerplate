import { describe, expect, it } from "vitest";
import {
  REDACTED_VALUE,
  SENSITIVE_AUDIT_KEYS,
  redactSensitiveFields,
} from "@/lib/audit/write";

describe("audit redaction", () => {
  it("deep-redacts every sensitive key in objects and arrays", () => {
    const input = {
      fullName: "Ada",
      nik: "3171000000000001",
      npwp: "123",
      bpjsKesehatanNo: "bpjs-k",
      bpjsTkNo: "bpjs-tk",
      bankAccountNumber: "1234567890",
      bankAccountHolder: "Ada",
      bankName: "BCA",
      baseSalary: 10_000_000,
      salary: 12_000_000,
      gross: 13_000_000,
      net: 11_000_000,
      allowances: [{ type: "transport", amount: 500_000 }],
      deductions: [{ type: "tax", amount: 100_000 }],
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
      expect(redacted[key]).toBe(REDACTED_VALUE);
    }
    expect(redacted.fullName).toBe("Ada");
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
