import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  documentsConfigFormSchema,
  documentsConfigValuesFromFields,
  documentsFieldsFromConfig,
  employmentConfigFormSchema,
  employmentConfigValuesFromFields,
  employmentFieldsFromConfig,
  notificationConfigValuesFromFields,
  notificationFieldsFromConfig,
  organizationConfigFormSchema,
  organizationConfigValuesFromFields,
  organizationFieldsFromConfig,
  performanceConfigFormSchema,
  performanceConfigValuesFromFields,
  performanceFieldsFromConfig,
} from "@/components/admin/configuration-settings";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  setConfig: vi.fn(),
  invalidateConfigCache: vi.fn(),
  companyFindFirst: vi.fn(),
  transaction: vi.fn(),
  requireConfigPermission: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/platform/config", () => ({
  getConfig: mocks.getConfig,
  setConfig: mocks.setConfig,
  invalidateConfigCache: mocks.invalidateConfigCache,
  requireConfigPermission: mocks.requireConfigPermission,
}));
vi.mock("@/lib/platform/db", () => ({
  getPlatformPrisma: () => ({
    company: {
      findFirst: mocks.companyFindFirst,
      findMany: vi.fn().mockResolvedValue([]),
    },
    $transaction: mocks.transaction,
  }),
}));

import {
  saveDocumentsSettings,
  saveEmploymentSettings,
  saveNotificationSettings,
  saveOrganizationSettings,
  savePerformanceSettings,
} from "@/lib/platform/configuration-settings";

const defaults: Record<string, unknown> = {
  max_org_depth: 5,
  probation_default_days: 90,
  contract_alert_window: { amount: 30, unit: "DAYS" },
  working_week: [1, 2, 3, 4, 5],
  self_service_fields: [
    "phone",
    "address",
    "emergencyContact",
    "education",
    "photo",
  ],
  onboarding_gate_activation: false,
  allowed_email_domains: [],
  rating_scale: 5,
  default_weights: { kpi: 70, competency: 30 },
  calibration_enabled: false,
  enable_360: false,
  allow_ten_point_scale: false,
  peer_anonymous: true,
  max_upload_mb: 10,
  export_retention_hours: 24,
  reusable_document_types: ["CV", "CERTIFICATE", "OFFER_LETTER"],
  email_enabled: false,
};

const actor = {
  userId: "user-1",
  tenantId: "tenant-1",
  companyIds: ["company-1"],
  permissions: new Set(["hris.config.manage"]),
  scopes: [],
  impersonation: null,
  requestId: "req-1",
};

const meta = {
  companyId: null,
  effectiveFrom: "2026-12-28",
  reason: "Configuration update",
};

function employmentInput(overrides: Record<string, unknown> = {}) {
  return {
    ...employmentFieldsFromConfig(defaults),
    ...meta,
    ...overrides,
  };
}
function performanceInput(overrides: Record<string, unknown> = {}) {
  return {
    ...performanceFieldsFromConfig(defaults),
    ...meta,
    ...overrides,
  };
}
function documentsInput(overrides: Record<string, unknown> = {}) {
  return {
    ...documentsFieldsFromConfig(defaults),
    ...meta,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.setConfig.mockResolvedValue({});
  mocks.transaction.mockImplementation(async (run) => run({}));
  mocks.getConfig.mockImplementation(
    async (
      _tenantId: string,
      _companyId: string | null,
      _area: string,
      key: string,
    ) => defaults[key],
  );
});

describe("platform configuration mapping and schemas", () => {
  it("maps configuration defaults to forms and back", () => {
    expect(
      organizationConfigValuesFromFields(
        organizationFieldsFromConfig(defaults),
      ),
    ).toEqual({ max_org_depth: 5 });
    expect(
      employmentConfigValuesFromFields(
        employmentFieldsFromConfig({
          ...defaults,
          self_service_fields: ["phone", "photoDocumentId"],
          allowed_email_domains: ["Example.com"],
        }),
      ),
    ).toMatchObject({
      probation_default_days: 90,
      contract_alert_window: { amount: 30, unit: "DAYS" },
      working_week: [1, 2, 3, 4, 5],
      self_service_fields: ["phone", "photo"],
      allowed_email_domains: ["example.com"],
    });
    expect(
      performanceConfigValuesFromFields(performanceFieldsFromConfig(defaults)),
    ).toMatchObject({
      rating_scale: 5,
      default_weights: { kpi: 70, competency: 30 },
      peer_anonymous: true,
    });
    expect(
      documentsConfigValuesFromFields(documentsFieldsFromConfig(defaults)),
    ).toEqual({
      max_upload_mb: 10,
      export_retention_hours: 24,
      reusable_document_types: ["CERTIFICATE", "CV", "OFFER_LETTER"],
    });
    expect(
      notificationConfigValuesFromFields(
        notificationFieldsFromConfig(defaults),
      ),
    ).toEqual({ email_enabled: false });
  });

  it("validates domain-specific constraints", () => {
    expect(
      organizationConfigFormSchema.safeParse({
        max_org_depth: "5",
        ...meta,
      }).success,
    ).toBe(true);
    expect(
      organizationConfigFormSchema.safeParse({
        max_org_depth: "0",
        ...meta,
      }).success,
    ).toBe(false);
    expect(
      employmentConfigFormSchema.safeParse(
        employmentInput({
          allowed_email_domains: [
            { domain: "example.com" },
            { domain: "Example.com" },
          ],
        }),
      ).success,
    ).toBe(false);
    expect(
      employmentConfigFormSchema.safeParse(
        employmentInput({ working_week: [] }),
      ).success,
    ).toBe(false);
    expect(
      performanceConfigFormSchema.safeParse(
        performanceInput({
          default_kpi_weight: "60",
          default_competency_weight: "30",
        }),
      ).success,
    ).toBe(false);
    expect(
      performanceConfigFormSchema.safeParse(
        performanceInput({ rating_scale: "8", allow_ten_point_scale: false }),
      ).success,
    ).toBe(false);
    expect(
      performanceConfigFormSchema.safeParse(
        performanceInput({ rating_scale: "8", allow_ten_point_scale: true }),
      ).success,
    ).toBe(true);
    expect(
      documentsConfigFormSchema.safeParse(
        documentsInput({
          reusable_document_types: [{ code: "CV" }, { code: "cv" }],
        }),
      ).success,
    ).toBe(false);
    expect(
      documentsConfigFormSchema.safeParse(
        documentsInput({ reusable_document_types: [{ code: "bad code" }] }),
      ).success,
    ).toBe(false);
  });
});

describe("platform configuration save", () => {
  it("writes only changed values per domain", async () => {
    const org = await saveOrganizationSettings(actor, {
      ...organizationFieldsFromConfig(defaults),
      ...meta,
      max_org_depth: "6",
    });
    expect(org).toMatchObject({ saved: 1, savedKeys: ["max_org_depth"] });
    expect(mocks.setConfig).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({
        area: "ORGANIZATION",
        key: "max_org_depth",
        value: 6,
      }),
      {},
    );

    mocks.setConfig.mockClear();
    const employment = await saveEmploymentSettings(
      actor,
      employmentInput({ onboarding_gate_activation: true }),
    );
    expect(employment.saved).toBe(1);
    expect(employment.savedKeys).toEqual(["onboarding_gate_activation"]);

    const unchanged = await savePerformanceSettings(actor, performanceInput());
    expect(unchanged).toEqual({ saved: 0, savedKeys: [] });

    const documents = await saveDocumentsSettings(
      actor,
      documentsInput({ max_upload_mb: "20" }),
    );
    expect(documents.savedKeys).toEqual(["max_upload_mb"]);

    const notification = await saveNotificationSettings(actor, {
      ...notificationFieldsFromConfig(defaults),
      ...meta,
      email_enabled: true,
    });
    expect(notification.savedKeys).toEqual(["email_enabled"]);
  });
});
