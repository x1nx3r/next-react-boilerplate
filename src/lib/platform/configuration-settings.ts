import {
  CONFIG_AREA_BY_DOMAIN,
  CONFIG_KEYS_BY_DOMAIN,
  configValuesEqual,
  documentsConfigValuesFromFields,
  documentsFieldsFromConfig,
  employmentConfigValuesFromFields,
  employmentFieldsFromConfig,
  notificationConfigValuesFromFields,
  notificationFieldsFromConfig,
  organizationConfigValuesFromFields,
  organizationFieldsFromConfig,
  performanceConfigValuesFromFields,
  performanceFieldsFromConfig,
  type DocumentsFormValues,
  type EmploymentFormValues,
  type NotificationFormValues,
  type OrganizationFormValues,
  type PerformanceFormValues,
} from "@/components/admin/configuration-settings";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  getConfig,
  invalidateConfigCache,
  requireConfigPermission,
  setConfig,
} from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

export type ConfigurationSaveResult = {
  saved: number;
  savedKeys: string[];
};

export async function listConfigurationCompanies(actor: ActorContext) {
  if (!actor.companyIds || actor.companyIds.length === 0) return [];
  return getPlatformPrisma().company.findMany({
    where: { tenantId: actor.tenantId, id: { in: actor.companyIds } },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
}

async function saveDomain(
  actor: ActorContext,
  input: {
    domain: keyof typeof CONFIG_AREA_BY_DOMAIN;
    companyId: string | null;
    effectiveFrom: string;
    reason: string;
    currentValues: Record<string, unknown>;
    desiredValues: Record<string, unknown>;
  },
): Promise<ConfigurationSaveResult> {
  const area = CONFIG_AREA_BY_DOMAIN[input.domain];
  const keys = CONFIG_KEYS_BY_DOMAIN[input.domain];
  requireConfigPermission(actor, {
    area,
    companyId: input.companyId,
    operation: "write",
  });
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot change configuration.",
    );
  }
  if (input.companyId) {
    const company = await getPlatformPrisma().company.findFirst({
      where: { id: input.companyId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!company) throw domainError("TENANT_SCOPE_VIOLATION");
  }
  const changedKeys = keys.filter(
    (key) =>
      !configValuesEqual(input.currentValues[key], input.desiredValues[key]),
  );
  if (changedKeys.length === 0) return { saved: 0, savedKeys: [] };
  await getPlatformPrisma().$transaction(async (tx) => {
    for (const key of changedKeys) {
      await setConfig(
        actor,
        {
          area,
          key,
          value: input.desiredValues[key],
          companyId: input.companyId,
          effectiveFrom: input.effectiveFrom,
          reason: input.reason,
        },
        tx,
      );
    }
  });
  invalidateConfigCache(actor.tenantId);
  return { saved: changedKeys.length, savedKeys: changedKeys };
}

async function loadDomainConfig(
  actor: ActorContext,
  domain: keyof typeof CONFIG_AREA_BY_DOMAIN,
  companyId: string | null,
): Promise<Record<string, unknown>> {
  const area = CONFIG_AREA_BY_DOMAIN[domain];
  const entries = await Promise.all(
    CONFIG_KEYS_BY_DOMAIN[domain].map(
      async (key) =>
        [
          key,
          await getConfig<unknown>(actor.tenantId, companyId, area, key),
        ] as const,
    ),
  );
  return Object.fromEntries(entries);
}

function meta(input: {
  companyId: string | null;
  effectiveFrom: string;
  reason: string;
}) {
  return {
    companyId: input.companyId ?? null,
    effectiveFrom: input.effectiveFrom,
    reason: input.reason,
  };
}

export async function saveOrganizationSettings(
  actor: ActorContext,
  input: OrganizationFormValues,
) {
  const companyId = input.companyId ?? null;
  const raw = await loadDomainConfig(actor, "organization", companyId);
  return saveDomain(actor, {
    domain: "organization",
    ...meta({ ...input, companyId }),
    currentValues: organizationConfigValuesFromFields(
      organizationFieldsFromConfig(raw),
    ),
    desiredValues: organizationConfigValuesFromFields(input),
  });
}

export async function saveEmploymentSettings(
  actor: ActorContext,
  input: EmploymentFormValues,
) {
  const companyId = input.companyId ?? null;
  const raw = await loadDomainConfig(actor, "employment", companyId);
  return saveDomain(actor, {
    domain: "employment",
    ...meta({ ...input, companyId }),
    currentValues: employmentConfigValuesFromFields(
      employmentFieldsFromConfig(raw),
    ),
    desiredValues: employmentConfigValuesFromFields(input),
  });
}

export async function savePerformanceSettings(
  actor: ActorContext,
  input: PerformanceFormValues,
) {
  const companyId = input.companyId ?? null;
  const raw = await loadDomainConfig(actor, "performance", companyId);
  return saveDomain(actor, {
    domain: "performance",
    ...meta({ ...input, companyId }),
    currentValues: performanceConfigValuesFromFields(
      performanceFieldsFromConfig(raw),
    ),
    desiredValues: performanceConfigValuesFromFields(input),
  });
}

export async function saveDocumentsSettings(
  actor: ActorContext,
  input: DocumentsFormValues,
) {
  const companyId = input.companyId ?? null;
  const raw = await loadDomainConfig(actor, "documents", companyId);
  return saveDomain(actor, {
    domain: "documents",
    ...meta({ ...input, companyId }),
    currentValues: documentsConfigValuesFromFields(
      documentsFieldsFromConfig(raw),
    ),
    desiredValues: documentsConfigValuesFromFields(input),
  });
}

export async function saveNotificationSettings(
  actor: ActorContext,
  input: NotificationFormValues,
) {
  const companyId = input.companyId ?? null;
  const raw = await loadDomainConfig(actor, "notification", companyId);
  return saveDomain(actor, {
    domain: "notification",
    ...meta({ ...input, companyId }),
    currentValues: notificationConfigValuesFromFields(
      notificationFieldsFromConfig(raw),
    ),
    desiredValues: notificationConfigValuesFromFields(input),
  });
}
