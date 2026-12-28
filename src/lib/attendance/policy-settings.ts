import {
  ATTENDANCE_POLICY_KEYS,
  LEAVE_POLICY_KEYS,
  attendancePolicyConfigValuesFromFields,
  attendancePolicyFieldsFromConfig,
  leavePolicyConfigValuesFromFields,
  leavePolicyFieldsFromConfig,
  policySettingValuesEqual,
  type AttendancePolicyFormValues,
  type AttendancePolicyKey,
  type LeavePolicyFormValues,
  type LeavePolicyKey,
} from "@/components/attendance/policy-settings";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  getConfig,
  invalidateConfigCache,
  requireConfigPermission,
  setConfig,
} from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

export type PolicySettingsSaveResult = {
  saved: number;
  savedKeys: string[];
};

async function savePolicyKeys(
  actor: ActorContext,
  input: {
    area: "ATTENDANCE" | "LEAVE";
    companyId: string | null;
    effectiveFrom: string;
    reason: string;
    keys: readonly string[];
    currentValues: Record<string, unknown>;
    desiredValues: Record<string, unknown>;
  },
): Promise<PolicySettingsSaveResult> {
  requireConfigPermission(actor, {
    area: input.area,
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
  const changedKeys = input.keys.filter(
    (key) =>
      !policySettingValuesEqual(
        input.currentValues[key],
        input.desiredValues[key],
      ),
  );
  if (changedKeys.length === 0) {
    return { saved: 0, savedKeys: [] };
  }
  await getPlatformPrisma().$transaction(async (tx) => {
    for (const key of changedKeys) {
      await setConfig(
        actor,
        {
          area: input.area,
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

export async function saveAttendancePolicySettings(
  actor: ActorContext,
  input: AttendancePolicyFormValues,
): Promise<PolicySettingsSaveResult> {
  const companyId = input.companyId ?? null;
  const entries = await Promise.all(
    ATTENDANCE_POLICY_KEYS.map(
      async (key) =>
        [
          key,
          await getConfig<unknown>(
            actor.tenantId,
            companyId,
            "ATTENDANCE",
            key,
          ),
        ] as const,
    ),
  );
  const raw = Object.fromEntries(entries) as Partial<
    Record<AttendancePolicyKey, unknown>
  >;
  return savePolicyKeys(actor, {
    area: "ATTENDANCE",
    companyId,
    effectiveFrom: input.effectiveFrom,
    reason: input.reason,
    keys: ATTENDANCE_POLICY_KEYS,
    currentValues: attendancePolicyConfigValuesFromFields(
      attendancePolicyFieldsFromConfig(raw),
    ) as unknown as Record<string, unknown>,
    desiredValues: attendancePolicyConfigValuesFromFields(
      input,
    ) as unknown as Record<string, unknown>,
  });
}

export async function saveLeavePolicySettings(
  actor: ActorContext,
  input: LeavePolicyFormValues,
): Promise<PolicySettingsSaveResult> {
  const companyId = input.companyId ?? null;
  const entries = await Promise.all(
    LEAVE_POLICY_KEYS.map(
      async (key) =>
        [
          key,
          await getConfig<unknown>(actor.tenantId, companyId, "LEAVE", key),
        ] as const,
    ),
  );
  const raw = Object.fromEntries(entries) as Partial<
    Record<LeavePolicyKey, unknown>
  >;
  return savePolicyKeys(actor, {
    area: "LEAVE",
    companyId,
    effectiveFrom: input.effectiveFrom,
    reason: input.reason,
    keys: LEAVE_POLICY_KEYS,
    currentValues: leavePolicyConfigValuesFromFields(
      leavePolicyFieldsFromConfig(raw),
    ) as unknown as Record<string, unknown>,
    desiredValues: leavePolicyConfigValuesFromFields(
      input,
    ) as unknown as Record<string, unknown>,
  });
}
