import {
  PAYROLL_SETTING_KEYS,
  payrollSettingValuesEqual,
  payrollSettingsConfigValuesFromFields,
  payrollSettingsFieldsFromConfig,
  type PayrollSettingKey,
  type PayrollSettingsFormValues,
} from "@/components/payroll/settings";
import { requirePermission } from "@/lib/identity/authorize";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  getConfig,
  invalidateConfigCache,
  setConfig,
} from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

export type PayrollSettingsSaveResult = {
  saved: number;
  savedKeys: PayrollSettingKey[];
};

/**
 * Saves only the PAYROLL config keys whose canonical values changed.
 * Company scope writes company overrides; tenant scope writes tenant defaults.
 */
export async function savePayrollSettings(
  actor: ActorContext,
  input: PayrollSettingsFormValues,
): Promise<PayrollSettingsSaveResult> {
  const companyId = input.companyId ?? null;
  requirePermission(actor, "hris.config.manage", {
    tenantId: actor.tenantId,
    companyId,
  });
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot change configuration.",
    );
  }
  if (companyId) {
    const company = await getPlatformPrisma().company.findFirst({
      where: { id: companyId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!company) throw domainError("TENANT_SCOPE_VIOLATION");
  }
  const rawEntries = await Promise.all(
    PAYROLL_SETTING_KEYS.map(
      async (key) =>
        [
          key,
          await getConfig<unknown>(actor.tenantId, companyId, "PAYROLL", key),
        ] as const,
    ),
  );
  const raw = Object.fromEntries(rawEntries) as Partial<
    Record<PayrollSettingKey, unknown>
  >;
  const currentValues = payrollSettingsConfigValuesFromFields(
    payrollSettingsFieldsFromConfig(raw),
  );
  const desiredValues = payrollSettingsConfigValuesFromFields(input);
  const changedKeys = PAYROLL_SETTING_KEYS.filter(
    (key) => !payrollSettingValuesEqual(currentValues[key], desiredValues[key]),
  );
  if (changedKeys.length === 0) {
    return { saved: 0, savedKeys: [] };
  }
  await getPlatformPrisma().$transaction(async (tx) => {
    for (const key of changedKeys) {
      await setConfig(
        actor,
        {
          area: "PAYROLL",
          key,
          value: desiredValues[key],
          companyId,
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
