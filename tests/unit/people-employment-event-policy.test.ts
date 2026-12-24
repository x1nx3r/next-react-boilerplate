import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/platform/errors";
import {
  assertEmploymentTransition,
  assertEventDocument,
  isEffectiveDateDue,
  requiresEventDocument,
  resolveResignationStatus,
  utcDateOnly,
  validateEffectiveDate,
} from "@/lib/people/employment-event-policy";

function capture(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError to be thrown.");
}

describe("employment event policy", () => {
  const now = new Date("2026-06-15T10:30:00.000Z");

  it("accepts today, future dates and dates up to 30 days in the past", () => {
    expect(
      validateEffectiveDate(
        new Date("2026-06-15T00:00:00.000Z"),
        now,
      ).toISOString(),
    ).toBe("2026-06-15T00:00:00.000Z");
    expect(
      validateEffectiveDate(
        new Date("2026-07-01T00:00:00.000Z"),
        now,
      ).toISOString(),
    ).toBe("2026-07-01T00:00:00.000Z");
    expect(
      validateEffectiveDate(
        new Date("2026-05-16T00:00:00.000Z"),
        now,
      ).toISOString(),
    ).toBe("2026-05-16T00:00:00.000Z");
    expect(
      utcDateOnly(new Date("2026-06-15T23:59:59.000Z")).toISOString(),
    ).toBe("2026-06-15T00:00:00.000Z");
  });

  it("rejects dates more than 30 days in the past with EFFECTIVE_DATE_INVALID", () => {
    const error = capture(() =>
      validateEffectiveDate(new Date("2026-05-15T00:00:00.000Z"), now),
    );
    expect(error.code).toBe("EFFECTIVE_DATE_INVALID");
    expect(error.httpStatus).toBe(422);
    expect(error.fields?.effectiveDate).toBe("too_old");
    const invalid = capture(() =>
      validateEffectiveDate(new Date("not-a-date"), now),
    );
    expect(invalid.code).toBe("EFFECTIVE_DATE_INVALID");
  });

  it("compares effective dates by calendar day", () => {
    expect(isEffectiveDateDue(new Date("2026-06-15T00:00:00.000Z"), now)).toBe(
      true,
    );
    expect(isEffectiveDateDue(new Date("2026-06-14T00:00:00.000Z"), now)).toBe(
      true,
    );
    expect(isEffectiveDateDue(new Date("2026-06-16T00:00:00.000Z"), now)).toBe(
      false,
    );
    expect(
      isEffectiveDateDue(
        new Date("2026-06-26T00:00:00.000Z"),
        new Date("2026-06-25T18:00:00.000Z"),
        "Asia/Jakarta",
      ),
    ).toBe(true);
    expect(
      isEffectiveDateDue(
        new Date("2026-06-26T00:00:00.000Z"),
        new Date("2026-06-25T16:00:00.000Z"),
        "Asia/Jakarta",
      ),
    ).toBe(false);
  });

  it("requires documents only for PROMOTION, TRANSFER and COMPANY_CHANGE", () => {
    for (const type of ["PROMOTION", "TRANSFER", "COMPANY_CHANGE"]) {
      expect(requiresEventDocument(type)).toBe(true);
      const missing = capture(() => assertEventDocument(type, undefined));
      expect(missing.code).toBe("EVENT_DOCUMENT_REQUIRED");
      expect(missing.httpStatus).toBe(422);
      expect(missing.fields?.documentId).toBe("required");
      expect(capture(() => assertEventDocument(type, "   ")).code).toBe(
        "EVENT_DOCUMENT_REQUIRED",
      );
      expect(() => assertEventDocument(type, "doc-1")).not.toThrow();
    }
    for (const type of [
      "MANAGER_CHANGE",
      "CONTRACT_CHANGE",
      "STATUS_CHANGE",
      "PROBATION_CONFIRM",
      "RESIGNATION",
    ]) {
      expect(requiresEventDocument(type)).toBe(false);
      expect(() => assertEventDocument(type, undefined)).not.toThrow();
    }
  });

  it("enforces the employment status transition table", () => {
    expect(() =>
      assertEmploymentTransition("PREBOARDING", "PROBATION"),
    ).not.toThrow();
    expect(() =>
      assertEmploymentTransition("PREBOARDING", "ACTIVE"),
    ).not.toThrow();
    expect(() =>
      assertEmploymentTransition("PROBATION", "ACTIVE"),
    ).not.toThrow();
    expect(() =>
      assertEmploymentTransition("PROBATION", "TERMINATED"),
    ).not.toThrow();
    expect(() =>
      assertEmploymentTransition("ACTIVE", "NOTICE_PERIOD"),
    ).not.toThrow();
    expect(() =>
      assertEmploymentTransition("NOTICE_PERIOD", "ACTIVE"),
    ).not.toThrow();
    expect(() =>
      assertEmploymentTransition("TERMINATED", "ARCHIVED"),
    ).not.toThrow();
    for (const [from, to] of [
      ["ACTIVE", "ACTIVE"],
      ["TERMINATED", "ACTIVE"],
      ["PREBOARDING", "TERMINATED"],
      ["ARCHIVED", "ACTIVE"],
      ["ACTIVE", "PREBOARDING"],
    ] as const) {
      const error = capture(() => assertEmploymentTransition(from, to));
      expect(error.code).toBe("CONFLICT_STATE");
      expect(error.httpStatus).toBe(409);
      expect(error.fields?.status).toBe("invalid_transition");
    }
  });

  it("resolves resignation target statuses", () => {
    expect(resolveResignationStatus(undefined)).toBe("NOTICE_PERIOD");
    expect(resolveResignationStatus(null)).toBe("NOTICE_PERIOD");
    expect(resolveResignationStatus("")).toBe("NOTICE_PERIOD");
    expect(resolveResignationStatus("NOTICE_PERIOD")).toBe("NOTICE_PERIOD");
    expect(resolveResignationStatus("TERMINATED")).toBe("TERMINATED");
    const error = capture(() => resolveResignationStatus("ACTIVE"));
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.fields?.status).toBe("must_be_notice_period_or_terminated");
  });
});
