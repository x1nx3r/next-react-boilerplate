"use server";

import { revalidatePath } from "next/cache";
import {
  createCompany,
  setCompanyStatus,
  updateCompany,
} from "@/lib/platform/companies";
import {
  createCompanySchema,
  setCompanyStatusSchema,
  updateCompanySchema,
} from "@/lib/platform/company-schemas";
import { permissionActionClient, toActionError } from "@/lib/safe-action";

function revalidateCompanyViews() {
  revalidatePath("/admin/companies");
  revalidatePath("/admin/configuration");
  revalidatePath("/organization");
}

export const createCompanyAction = permissionActionClient("hris.config.manage")
  .inputSchema(createCompanySchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await createCompany(ctx.actor, parsedInput);
    } catch (error) {
      toActionError(error);
    }
    revalidateCompanyViews();
    return { ok: true as const };
  });

export const updateCompanyAction = permissionActionClient("hris.config.manage")
  .inputSchema(updateCompanySchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await updateCompany(ctx.actor, parsedInput);
    } catch (error) {
      toActionError(error);
    }
    revalidateCompanyViews();
    return { ok: true as const };
  });

export const setCompanyStatusAction = permissionActionClient(
  "hris.config.manage",
)
  .inputSchema(setCompanyStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await setCompanyStatus(ctx.actor, parsedInput);
    } catch (error) {
      toActionError(error);
    }
    revalidateCompanyViews();
    return { ok: true as const };
  });
