import { describe, expect, it } from "vitest";
import {
  REDACTED_VALUE as MASK_REDACTED,
  AUDIT_REDACTED_KEYS,
  redactForAudit,
} from "@/lib/identity/mask";
import {
  REDACTED_VALUE as AUDIT_REDACTED,
  SENSITIVE_AUDIT_KEYS,
  redactSensitiveFields,
} from "@/lib/audit/write";
import {
  isSensitiveAuditKey,
  normalizeRedactionKey,
  redactSensitiveFields as sharedRedact,
} from "@/lib/platform/redaction";

const SECRET_VALUES = [
  "Siti Rahma",
  "Siti",
  "Budi Candidate",
  "candidate@example.com",
  "siti.personal@example.com",
  "user@example.com",
  "+628123456789",
  "3173010101900001",
  "09.123.456.7-890.000",
  "0001234567890",
  "2101123456789",
  "1234567890123456",
  "Bank Mandiri",
  "15000000.00",
  "14500000.00",
  "15500000.00",
  "14000000.00",
  "Strong performer",
  "Calibration note",
  "Evaluation note secret",
  "25.000.000",
];

const PAYLOAD = {
  safeNote: "keep me",
  legalName: "Siti Rahma",
  preferredName: "Siti",
  fullName: "Budi Candidate",
  candidateName: "Budi Candidate",
  personalEmail: "siti.personal@example.com",
  email: "user@example.com",
  phone: "+628123456789",
  nik: "3173010101900001",
  npwp: "09.123.456.7-890.000",
  bpjsKesehatanNo: "0001234567890",
  bpjsTkNo: "2101123456789",
  bankName: "Bank Mandiri",
  bankAccountNumber: "1234567890123456",
  bankAccountHolder: "Siti Rahma",
  baseSalary: "15000000.00",
  salary: "14500000.00",
  gross: "15500000.00",
  net: "14000000.00",
  scores: { communication: 5 },
  comments: "Strong performer",
  overallRating: "4.5",
  calibratedRating: "4.3",
  calibrationNotes: "Calibration note",
  evaluationNote: "Evaluation note secret",
  offeredSalary: "25000000",
  offerAmount: "25.000.000",
  totalCompensation: "25.000.000",
  nested: {
    candidate_name: "Budi Candidate",
    bank_account_number: "1234567890123456",
    offer_salary: "25000000",
    BPJS_TK_NO: "2101123456789",
    safe: "visible",
  },
  list: [
    { fullName: "Budi Candidate", candidateName: "Budi Candidate" },
    "plain-string",
    null,
  ],
};

describe("shared audit redaction", () => {
  it("uses one key list for identity mask and audit writer", () => {
    expect(AUDIT_REDACTED_KEYS).toBe(SENSITIVE_AUDIT_KEYS);
    expect(MASK_REDACTED).toBe(AUDIT_REDACTED);
    expect(MASK_REDACTED).toBe("[REDACTED]");
    for (const key of [
      "candidateName",
      "fullName",
      "legalName",
      "personalEmail",
      "email",
      "nik",
      "bankAccountNumber",
      "baseSalary",
      "scores",
      "calibrationNotes",
      "offeredSalary",
    ]) {
      expect(SENSITIVE_AUDIT_KEYS).toContain(key);
      expect(isSensitiveAuditKey(key)).toBe(true);
    }
    expect(normalizeRedactionKey("Bank_Account-Number")).toBe(
      "bankaccountnumber",
    );
    expect(isSensitiveAuditKey("safeNote")).toBe(false);
  });

  it("redacts identity, contact, statutory, bank, payroll, assessment and offer values identically", () => {
    const viaAudit = redactSensitiveFields(PAYLOAD) as Record<string, unknown>;
    const viaMask = redactForAudit(PAYLOAD) as Record<string, unknown>;
    expect(viaAudit).toEqual(viaMask);
    expect(viaAudit).toEqual(sharedRedact(PAYLOAD));
    expect(viaAudit.safeNote).toBe("keep me");
    expect(viaAudit.nested).toMatchObject({
      candidate_name: "[REDACTED]",
      bank_account_number: "[REDACTED]",
      offer_salary: "[REDACTED]",
      BPJS_TK_NO: "[REDACTED]",
      safe: "visible",
    });
    expect(viaAudit.list).toEqual([
      { fullName: "[REDACTED]", candidateName: "[REDACTED]" },
      "plain-string",
      null,
    ]);
    const serialized = JSON.stringify(viaAudit);
    for (const secret of SECRET_VALUES) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("does not mutate the input payload", () => {
    const input = {
      candidateName: "Budi Candidate",
      nested: { bankAccountNumber: "1234567890123456" },
    };
    const redacted = sharedRedact(input) as Record<string, unknown>;
    expect(input.candidateName).toBe("Budi Candidate");
    expect(redacted.candidateName).toBe("[REDACTED]");
    expect(redacted).not.toBe(input);
  });
});
