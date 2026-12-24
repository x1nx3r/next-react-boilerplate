import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  activationGateStatus,
  buildEmploymentEventPayload,
  computeOnboardingProgress,
  EMPLOYMENT_EVENT_TYPES,
  eventFormDefaults,
  eventFormSchema,
  eventStatusVariant,
  eventTypeFields,
  formatFileSize,
  onboardingStatusVariant,
  onboardingTaskActionFlags,
  selectUsableCompanyOptions,
} from "@/lib/people/ui-record-helpers";
import {
  serverErrorMessageKey,
  serverFieldMessageKey,
} from "@/lib/people/ui-helpers";

function validValues(overrides: Record<string, unknown> = {}) {
  return {
    ...eventFormDefaults(),
    effectiveDate: "2026-06-15",
    reason: "Business need",
    ...overrides,
  };
}

describe("employment event form schema", () => {
  it("maps type-specific fields for every event type", () => {
    expect(eventTypeFields("PROMOTION")).toMatchObject({
      position: true,
      requiresDocument: true,
    });
    expect(eventTypeFields("TRANSFER")).toMatchObject({
      orgUnit: true,
      requiresDocument: true,
    });
    expect(eventTypeFields("MANAGER_CHANGE")).toMatchObject({
      manager: true,
      requiresDocument: false,
    });
    expect(eventTypeFields("CONTRACT_CHANGE")).toMatchObject({
      contractDates: true,
      requiresDocument: false,
    });
    expect(eventTypeFields("STATUS_CHANGE")).toMatchObject({
      status: true,
      requiresDocument: false,
    });
    expect(eventTypeFields("RESIGNATION")).toMatchObject({
      status: true,
      requiresDocument: false,
    });
    expect(eventTypeFields("PROBATION_CONFIRM")).toMatchObject({
      status: false,
      requiresDocument: false,
    });
    expect(eventTypeFields("COMPANY_CHANGE")).toMatchObject({
      company: true,
      orgUnit: true,
      position: true,
      employmentType: true,
      requiresDocument: true,
    });
  });

  it("requires documents only for promotion, transfer and company change", () => {
    expect(
      EMPLOYMENT_EVENT_TYPES.filter(
        (type) => eventTypeFields(type).requiresDocument,
      ),
    ).toEqual(["PROMOTION", "TRANSFER", "COMPANY_CHANGE"]);
  });

  it("accepts each event type with its required fields and document rule", () => {
    const cases: Array<Record<string, unknown>> = [
      { eventType: "PROMOTION", positionId: "pos-1", documentId: "doc-1" },
      { eventType: "TRANSFER", orgUnitId: "unit-1", documentId: "doc-1" },
      { eventType: "MANAGER_CHANGE", managerEmployeeId: "emp-2" },
      { eventType: "CONTRACT_CHANGE", contractEndDate: "2026-12-31" },
      {
        eventType: "STATUS_CHANGE",
        status: "ACTIVE",
      },
      { eventType: "PROBATION_CONFIRM" },
      { eventType: "RESIGNATION", status: "TERMINATED" },
      {
        eventType: "COMPANY_CHANGE",
        companyId: "company-2",
        orgUnitId: "unit-2",
        positionId: "pos-2",
        documentId: "doc-1",
      },
    ];
    for (const overrides of cases) {
      expect(
        eventFormSchema.safeParse(validValues(overrides)).success,
        `expected ${String(overrides.eventType)} to validate`,
      ).toBe(true);
    }
  });

  it("rejects missing type fields, missing documents and invalid dates", () => {
    const invalid: Array<Record<string, unknown>> = [
      { eventType: "PROMOTION", positionId: "pos-1" },
      { eventType: "PROMOTION", documentId: "doc-1" },
      { eventType: "TRANSFER", orgUnitId: "unit-1" },
      {
        eventType: "COMPANY_CHANGE",
        companyId: "c",
        orgUnitId: "u",
        positionId: "p",
      },
      { eventType: "MANAGER_CHANGE" },
      { eventType: "CONTRACT_CHANGE" },
      { eventType: "STATUS_CHANGE" },
      { eventType: "RESIGNATION", status: "ACTIVE" },
      {
        eventType: "PROMOTION",
        positionId: "p",
        documentId: "d",
        effectiveDate: "2026-02-30",
      },
      { eventType: "PROBATION_CONFIRM", reason: "   " },
      { eventType: "UNKNOWN" },
    ];
    for (const overrides of invalid) {
      expect(
        eventFormSchema.safeParse(validValues(overrides)).success,
        `expected ${String(overrides.eventType ?? "unknown")} to fail`,
      ).toBe(false);
    }
  });

  it("builds payloads without empty optional fields", () => {
    const promotion = buildEmploymentEventPayload({
      ...eventFormDefaults("PROMOTION"),
      effectiveDate: " 2026-06-15 ",
      reason: " Promotion ",
      documentId: " doc-1 ",
      positionId: " pos-1 ",
      orgUnitId: "",
      status: "",
      contractEndDate: "",
    });
    expect(promotion).toEqual({
      eventType: "PROMOTION",
      effectiveDate: "2026-06-15",
      reason: "Promotion",
      documentId: "doc-1",
      positionId: "pos-1",
    });
    const confirm = buildEmploymentEventPayload(
      eventFormDefaults("PROBATION_CONFIRM"),
    );
    expect(confirm).toEqual({
      eventType: "PROBATION_CONFIRM",
      effectiveDate: "",
      reason: "",
    });
  });

  it("returns safe dialog defaults for new forms", () => {
    const defaults = eventFormDefaults();
    expect(defaults).toMatchObject({
      eventType: "PROMOTION",
      effectiveDate: "",
      reason: "",
      documentId: "",
      positionId: "",
      status: "",
      contractEndDate: "",
    });
  });
});

describe("onboarding progress and action gating", () => {
  const tasks = [
    {
      id: "t1",
      taskCode: "CONTRACT",
      status: "COMPLETED",
      required: true,
    },
    { id: "t2", taskCode: "POLICY", status: "WAIVED", required: true },
    { id: "t3", taskCode: "ID_CARD", status: "ASSIGNED", required: true },
    { id: "t4", taskCode: "OPTIONAL", status: "NOT_STARTED", required: false },
  ];

  it("computes progress and open required task codes", () => {
    const progress = computeOnboardingProgress(tasks);
    expect(progress).toEqual({
      total: 4,
      completed: 1,
      waived: 1,
      done: 2,
      openRequired: 1,
      openRequiredCodes: ["ID_CARD"],
      percent: 50,
    });
    expect(computeOnboardingProgress([])).toMatchObject({
      total: 0,
      percent: 0,
      openRequired: 0,
    });
  });

  it("reports the activation gate state using W1.4 preboarding semantics", () => {
    expect(activationGateStatus({ enabled: false, openRequired: 2 })).toBe(
      "disabled",
    );
    expect(
      activationGateStatus({
        enabled: true,
        openRequired: 2,
        employmentStatus: "PREBOARDING",
      }),
    ).toBe("blocked");
    expect(
      activationGateStatus({
        enabled: true,
        openRequired: 0,
        employmentStatus: "PREBOARDING",
      }),
    ).toBe("clear");
    expect(
      activationGateStatus({
        enabled: true,
        openRequired: 2,
        employmentStatus: "PROBATION",
      }),
    ).toBe("not_applicable");
    expect(
      activationGateStatus({
        enabled: true,
        openRequired: 2,
        employmentStatus: "ACTIVE",
      }),
    ).toBe("not_applicable");
    expect(
      activationGateStatus({
        enabled: true,
        openRequired: 2,
        employmentStatus: "",
      }),
    ).toBe("not_applicable");
    expect(
      activationGateStatus({
        enabled: true,
        openRequired: 2,
        employmentStatus: null,
      }),
    ).toBe("not_applicable");
  });

  it("only advertises COMPANY_CHANGE targets that have selectable resources", () => {
    const companies = [
      { id: "company-a", code: "A", name: "Alpha", tenantId: "tenant-a" },
      { id: "company-b", code: "B", name: "Beta", tenantId: "tenant-b" },
      { id: "company-c", code: "C", name: "Gamma", tenantId: "tenant-c" },
      { id: "company-d", code: "D", name: "Delta", tenantId: "tenant-a" },
    ];
    const resources = {
      orgUnits: [
        { companyId: "company-a" },
        { companyId: "company-c" },
        { companyId: "company-d" },
      ],
      positions: [
        { companyId: "company-a", tenantId: "tenant-a" },
        { companyId: "company-c", tenantId: "tenant-c" },
        { companyId: null, tenantId: "tenant-a" },
      ],
      employmentTypes: [{ tenantId: "tenant-a" }],
    };
    expect(selectUsableCompanyOptions(companies, resources)).toEqual([
      { id: "company-a", label: "A · Alpha", tenantId: "tenant-a" },
      { id: "company-d", label: "D · Delta", tenantId: "tenant-a" },
    ]);
  });

  it("gates task actions by permission, ownership and self-service", () => {
    const ownerTask = {
      id: "t1",
      status: "ASSIGNED",
      ownerUserId: "user-self",
      ownerRole: "EMPLOYEE",
    };
    expect(
      onboardingTaskActionFlags(ownerTask, {
        actorUserId: "user-hr",
        isSelf: false,
        canManage: true,
        canSelfUpdate: false,
        canWaive: true,
      }),
    ).toEqual({ canComplete: true, canWaive: true });
    expect(
      onboardingTaskActionFlags(ownerTask, {
        actorUserId: "user-self",
        isSelf: true,
        canManage: false,
        canSelfUpdate: true,
        canWaive: false,
      }),
    ).toEqual({ canComplete: true, canWaive: false });
    expect(
      onboardingTaskActionFlags(ownerTask, {
        actorUserId: "user-manager",
        isSelf: false,
        canManage: false,
        canSelfUpdate: true,
        canWaive: false,
      }),
    ).toEqual({ canComplete: false, canWaive: false });
    expect(
      onboardingTaskActionFlags(ownerTask, {
        actorUserId: "user-auditor",
        isSelf: false,
        canManage: false,
        canSelfUpdate: false,
        canWaive: false,
      }),
    ).toEqual({ canComplete: false, canWaive: false });
    expect(
      onboardingTaskActionFlags(
        {
          id: "t2",
          status: "ASSIGNED",
          ownerUserId: null,
          ownerRole: "SELF",
        },
        {
          actorUserId: "user-self",
          isSelf: true,
          canManage: false,
          canSelfUpdate: true,
          canWaive: true,
        },
      ),
    ).toEqual({ canComplete: true, canWaive: true });
    expect(
      onboardingTaskActionFlags(
        {
          id: "t3",
          status: "ASSIGNED",
          ownerUserId: null,
          ownerRole: "HRD",
        },
        {
          actorUserId: "user-self",
          isSelf: true,
          canManage: false,
          canSelfUpdate: true,
          canWaive: false,
        },
      ),
    ).toEqual({ canComplete: false, canWaive: false });
    expect(
      onboardingTaskActionFlags(
        { ...ownerTask, status: "COMPLETED" },
        {
          actorUserId: "user-hr",
          isSelf: false,
          canManage: true,
          canSelfUpdate: false,
          canWaive: true,
        },
      ),
    ).toEqual({ canComplete: false, canWaive: false });
    expect(
      onboardingTaskActionFlags(
        { ...ownerTask, status: "WAIVED" },
        {
          actorUserId: "user-hr",
          isSelf: false,
          canManage: true,
          canSelfUpdate: false,
          canWaive: true,
        },
      ),
    ).toEqual({ canComplete: false, canWaive: false });
  });
});

describe("profile display helpers and error keys", () => {
  it("formats byte sizes and maps statuses to badge variants", () => {
    expect(formatFileSize(null)).toBe("—");
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
    expect(eventStatusVariant("APPLIED")).toBe("default");
    expect(eventStatusVariant("PENDING_APPROVAL")).toBe("secondary");
    expect(eventStatusVariant("SCHEDULED")).toBe("outline");
    expect(eventStatusVariant("CANCELLED")).toBe("destructive");
    expect(onboardingStatusVariant("COMPLETED")).toBe("default");
    expect(onboardingStatusVariant("WAIVED")).toBe("secondary");
    expect(onboardingStatusVariant("ASSIGNED")).toBe("outline");
  });

  it("maps event, onboarding and document error codes in both locales", () => {
    const catalogues = {
      en: JSON.parse(readFileSync("src/messages/en.json", "utf8")),
      id: JSON.parse(readFileSync("src/messages/id.json", "utf8")),
    };
    function messageAt(messages: unknown, key: string): unknown {
      return key.split(".").reduce<unknown>((current, part) => {
        if (!current || typeof current !== "object") return undefined;
        return (current as Record<string, unknown>)[part];
      }, messages);
    }
    const codes = [
      "EVENT_DOCUMENT_REQUIRED",
      "EFFECTIVE_DATE_INVALID",
      "ONBOARDING_INCOMPLETE",
      "APPROVAL_REQUIRED",
      "DOCUMENT_TYPE_NOT_ALLOWED",
      "URL_EXPIRED",
      "UNAUTHORIZED",
    ];
    const fieldValues = [
      "required",
      "must_not_be_empty",
      "too_old",
      "invalid_date",
      "archived",
      "invalid_status",
      "not_allowed",
      "file_required",
      "file_too_large",
      "invalid_base64",
      "document_type_not_allowed",
      "invalid_transition",
      "not_cancellable",
      "waiver_requires_approval",
      "incomplete",
    ];
    for (const [locale, messages] of Object.entries(catalogues)) {
      for (const code of codes) {
        const key = serverErrorMessageKey(code);
        expect(
          typeof messageAt(messages, key),
          `${locale} missing ${key}`,
        ).toBe("string");
      }
      for (const value of fieldValues) {
        const key = serverFieldMessageKey(value, "VALIDATION_FAILED");
        expect(
          typeof messageAt(messages, key),
          `${locale} missing ${key}`,
        ).toBe("string");
      }
    }
  });

  it("keeps en/id key parity for the new profile tabs", () => {
    const en = JSON.parse(readFileSync("src/messages/en.json", "utf8"));
    const id = JSON.parse(readFileSync("src/messages/id.json", "utf8"));
    function flatten(value: unknown, prefix = ""): string[] {
      if (!value || typeof value !== "object") return [prefix];
      return Object.entries(value as Record<string, unknown>).flatMap(
        ([key, child]) =>
          flatten(child, prefix.length > 0 ? `${prefix}.${key}` : key),
      );
    }
    const enKeys = new Set(flatten(en));
    const idKeys = new Set(flatten(id));
    expect([...enKeys].filter((key) => !idKeys.has(key))).toEqual([]);
    expect([...idKeys].filter((key) => !enKeys.has(key))).toEqual([]);
    const catalogues = { en, id };
    function messageAt(messages: unknown, key: string): unknown {
      return key.split(".").reduce<unknown>((current, part) => {
        if (!current || typeof current !== "object") return undefined;
        return (current as Record<string, unknown>)[part];
      }, messages);
    }
    const localizedLabelKeys = [
      "people.detail.events.types.JOIN",
      "people.detail.events.types.REHIRE",
      "people.detail.events.types.PROMOTION",
      "people.detail.events.types.COMPANY_CHANGE",
      "people.detail.events.statuses.PENDING_APPROVAL",
      "people.detail.events.statuses.SCHEDULED",
      "people.detail.events.statuses.APPLIED",
      "people.detail.events.statuses.REJECTED",
      "people.detail.events.statuses.CANCELLED",
      "people.detail.onboarding.gate.notApplicable",
      "people.detail.onboarding.gate.statuses.not_applicable",
      "people.detail.onboarding.statuses.NOT_STARTED",
      "people.detail.onboarding.statuses.ASSIGNED",
      "people.detail.onboarding.statuses.IN_PROGRESS",
      "people.detail.onboarding.statuses.COMPLETED",
      "people.detail.onboarding.statuses.WAIVED",
      "people.statuses.PREBOARDING",
      "people.statuses.PROBATION",
      "people.statuses.ACTIVE",
      "people.statuses.NOTICE_PERIOD",
      "people.statuses.TERMINATED",
      "people.statuses.ARCHIVED",
      "people.detail.timeline.title",
      "people.detail.documents.uploadTitle",
      "people.detail.onboarding.gate.title",
    ];
    for (const key of localizedLabelKeys) {
      expect(enKeys.has(key), `en missing ${key}`).toBe(true);
      expect(idKeys.has(key), `id missing ${key}`).toBe(true);
      expect(typeof messageAt(catalogues.en, key), `en non-string ${key}`).toBe(
        "string",
      );
      expect(typeof messageAt(catalogues.id, key), `id non-string ${key}`).toBe(
        "string",
      );
    }
    expect(messageAt(catalogues.en, "people.statuses.ACTIVE")).toBe("Active");
    expect(messageAt(catalogues.id, "people.statuses.ACTIVE")).toBe("Aktif");
  });
});
