"use server";
import { revalidatePath } from "next/cache";
import {
  archiveMasterValueInputSchema,
  archiveOrgUnitInputSchema,
  archivePositionInputSchema,
  masterValueFormSchema,
  orgUnitFormSchema,
  resolveOrganizationActionError,
  updateMasterValueInputSchema,
  updateOrgUnitInputSchema,
  updatePositionInputSchema,
  positionFormSchema,
} from "@/components/organization/schemas";
import { prisma } from "@/lib/db/prisma";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import { ActionError, permissionActionClient } from "@/lib/safe-action";
import {
  archiveMasterValue,
  updateMasterValue,
  upsertMasterValue,
} from "./masters";
import { updateOrgUnit, createOrgUnit } from "./organization";
import { createPosition, updatePosition } from "./positions";

const ORGANIZATION_PATH = "/organization";

function rethrowActionError(error: unknown): never {
  if (error instanceof PermissionError) {
    throw new ActionError("errors.forbidden");
  }
  if (error instanceof DomainError) {
    if (
      error.code === "FORBIDDEN_SCOPE" ||
      error.code === "TENANT_SCOPE_VIOLATION"
    ) {
      throw new ActionError("errors.forbidden");
    }
    if (error.code === "UNAUTHORIZED") {
      throw new ActionError("errors.unauthorized");
    }
    throw new ActionError(resolveOrganizationActionError(error.code));
  }
  throw new ActionError("errors.unexpected");
}

export const createOrgUnitAction = permissionActionClient("hris.org.manage")
  .inputSchema(orgUnitFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await createOrgUnit(ctx.actor, parsedInput);
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });

export const updateOrgUnitAction = permissionActionClient("hris.org.manage")
  .inputSchema(updateOrgUnitInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { orgUnitId, ...input } = parsedInput;
    try {
      await updateOrgUnit(ctx.actor, orgUnitId, input);
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });

export const archiveOrgUnitAction = permissionActionClient("hris.org.manage")
  .inputSchema(archiveOrgUnitInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await updateOrgUnit(ctx.actor, parsedInput.orgUnitId, {
        status: "ARCHIVED",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });

export const createPositionAction = permissionActionClient(
  "hris.position.manage",
)
  .inputSchema(positionFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    let companyId: string | null = null;
    if (parsedInput.orgUnitId) {
      const unit = await prisma.organizationUnit.findFirst({
        where: { id: parsedInput.orgUnitId, tenantId: ctx.actor.tenantId },
        select: { companyId: true },
      });
      companyId = unit?.companyId ?? null;
    }
    try {
      await createPosition(ctx.actor, { companyId, ...parsedInput });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });

export const updatePositionAction = permissionActionClient(
  "hris.position.manage",
)
  .inputSchema(updatePositionInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { positionId, ...input } = parsedInput;
    try {
      await updatePosition(ctx.actor, positionId, input);
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });

export const archivePositionAction = permissionActionClient(
  "hris.position.manage",
)
  .inputSchema(archivePositionInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await updatePosition(ctx.actor, parsedInput.positionId, {
        status: "ARCHIVED",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });

export const createMasterValueAction = permissionActionClient(
  "hris.master.manage",
)
  .inputSchema(masterValueFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await upsertMasterValue(ctx.actor, {
        ...parsedInput,
        description:
          parsedInput.description.length > 0 ? parsedInput.description : null,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });

export const updateMasterValueAction = permissionActionClient(
  "hris.master.manage",
)
  .inputSchema(updateMasterValueInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { masterValueId, ...input } = parsedInput;
    try {
      await updateMasterValue(ctx.actor, masterValueId, {
        ...input,
        description: input.description.length > 0 ? input.description : null,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });

export const archiveMasterValueAction = permissionActionClient(
  "hris.master.manage",
)
  .inputSchema(archiveMasterValueInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await archiveMasterValue(ctx.actor, parsedInput.masterValueId);
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePath(ORGANIZATION_PATH);
    return { ok: true };
  });
