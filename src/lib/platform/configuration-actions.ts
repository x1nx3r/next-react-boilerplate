"use server";

import { revalidatePath } from "next/cache";
import {
  documentsConfigFormSchema,
  employmentConfigFormSchema,
  notificationConfigFormSchema,
  organizationConfigFormSchema,
  performanceConfigFormSchema,
} from "@/components/admin/configuration-settings";
import {
  normalizeActionError,
  permissionActionClient,
} from "@/lib/safe-action";
import {
  saveDocumentsSettings,
  saveEmploymentSettings,
  saveNotificationSettings,
  saveOrganizationSettings,
  savePerformanceSettings,
} from "./configuration-settings";

function rethrowConfigurationError(error: unknown): never {
  const mapped = normalizeActionError(error);
  if (mapped) throw mapped;
  throw error;
}

export const updateOrganizationSettingsAction = permissionActionClient(
  "hris.config.manage",
)
  .inputSchema(organizationConfigFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await saveOrganizationSettings(ctx.actor, parsedInput);
      revalidatePath("/admin/configuration");
      return { ok: true, ...result };
    } catch (error) {
      rethrowConfigurationError(error);
    }
  });

export const updateEmploymentSettingsAction = permissionActionClient(
  "hris.config.manage",
)
  .inputSchema(employmentConfigFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await saveEmploymentSettings(ctx.actor, parsedInput);
      revalidatePath("/admin/configuration");
      return { ok: true, ...result };
    } catch (error) {
      rethrowConfigurationError(error);
    }
  });

export const updatePerformanceSettingsAction = permissionActionClient(
  "hris.config.manage",
)
  .inputSchema(performanceConfigFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await savePerformanceSettings(ctx.actor, parsedInput);
      revalidatePath("/admin/configuration");
      return { ok: true, ...result };
    } catch (error) {
      rethrowConfigurationError(error);
    }
  });

export const updateDocumentsSettingsAction = permissionActionClient(
  "hris.config.manage",
)
  .inputSchema(documentsConfigFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await saveDocumentsSettings(ctx.actor, parsedInput);
      revalidatePath("/admin/configuration");
      return { ok: true, ...result };
    } catch (error) {
      rethrowConfigurationError(error);
    }
  });

export const updateNotificationSettingsAction = permissionActionClient(
  "hris.config.manage",
)
  .inputSchema(notificationConfigFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await saveNotificationSettings(ctx.actor, parsedInput);
      revalidatePath("/admin/configuration");
      return { ok: true, ...result };
    } catch (error) {
      rethrowConfigurationError(error);
    }
  });
