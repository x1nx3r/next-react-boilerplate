"use server";
import { revalidatePath } from "next/cache";
import { ulid } from "ulid";
import { z } from "zod";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import {
  createEmployee,
  updateEmployeeProfile,
  updateSelfProfile,
} from "@/lib/people/employees";
import { GENDER_OPTIONS } from "@/lib/people/ui-helpers";
import {
  ActionError,
  authActionClient,
  permissionActionClient,
} from "@/lib/safe-action";

type ActionFailure = {
  ok: false;
  code: string;
  fields?: Record<string, string>;
};

function failureFromError(error: unknown): ActionFailure {
  if (error instanceof DomainError) {
    return {
      ok: false,
      code: error.code,
      ...(error.fields ? { fields: error.fields } : {}),
    };
  }
  if (error instanceof PermissionError) {
    return { ok: false, code: error.code };
  }
  if (error instanceof ActionError) {
    return { ok: false, code: error.code };
  }
  throw error;
}

const idString = z.string().trim().min(1).max(64);
const nullableText = (max: number) =>
  z.string().trim().max(max).nullable().optional();
const nullableDate = () =>
  z.union([z.string(), z.date()]).nullable().optional();
const gender = z.enum(GENDER_OPTIONS).nullable().optional();

const createEmployeeActionSchema = z.object({
  legalName: z.string().trim().min(1).max(200),
  preferredName: nullableText(120),
  personalEmail: nullableText(200),
  phone: nullableText(40),
  dateOfBirth: nullableDate(),
  gender,
  religion: nullableText(80),
  nik: nullableText(32),
  npwp: nullableText(32),
  bankName: nullableText(120),
  bankAccountNumber: nullableText(34),
  bankAccountHolder: nullableText(160),
  employmentTypeId: idString,
  orgUnitId: idString,
  positionId: idString,
  startDate: z.union([z.string(), z.date()]),
  probationEndDate: nullableDate(),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

const employeeProfilePatchActionSchema = z
  .object({
    legalName: z.string().trim().min(1).max(200).optional(),
    preferredName: nullableText(120),
    personalEmail: nullableText(200),
    phone: nullableText(40),
    dateOfBirth: nullableDate(),
    gender,
    religion: nullableText(80),
    maritalStatus: nullableText(80),
    nik: nullableText(32),
    npwp: nullableText(32),
    bpjsKesehatanNo: nullableText(32),
    bpjsTkNo: nullableText(32),
    bankName: nullableText(120),
    bankAccountNumber: nullableText(34),
    bankAccountHolder: nullableText(160),
    photoDocumentId: nullableText(64),
    employeeCode: z.string().optional(),
    status: z.string().optional(),
    orgUnitId: z.string().optional(),
    positionId: z.string().optional(),
    companyId: z.string().optional(),
    address: z.unknown().optional(),
    dependents: z.unknown().optional(),
    emergencyContact: z.unknown().optional(),
    education: z.unknown().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "validation.required",
  });

const updateEmployeeProfileActionSchema = z.object({
  employeeId: idString,
  patch: employeeProfilePatchActionSchema,
});

export const createEmployeeAction = permissionActionClient(
  "hris.employee.create",
)
  .inputSchema(createEmployeeActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { idempotencyKey, personalEmail, ...rest } = parsedInput;
    try {
      const result = await createEmployee(
        ctx.actor,
        {
          ...rest,
          personalEmail: personalEmail || null,
          probationEndDate: rest.probationEndDate ?? null,
        },
        { idempotencyKey: idempotencyKey ?? `ui_${ulid()}` },
      );
      revalidatePath("/people");
      return {
        ok: true as const,
        employeeId: result.employeeId,
        employeeCode: result.employeeCode,
      };
    } catch (error) {
      return failureFromError(error);
    }
  });

export const updateEmployeeProfileAction = permissionActionClient(
  "hris.employee.update",
)
  .inputSchema(updateEmployeeProfileActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await updateEmployeeProfile(
        ctx.actor,
        parsedInput.employeeId,
        parsedInput.patch as Record<string, unknown>,
      );
      revalidatePath("/people");
      revalidatePath(`/people/${parsedInput.employeeId}`);
      revalidatePath("/me/profile");
      return { ok: true as const, employeeId: result.employeeId };
    } catch (error) {
      return failureFromError(error);
    }
  });

export const updateSelfProfileAction = authActionClient
  .inputSchema(employeeProfilePatchActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await updateSelfProfile(
        ctx.actor,
        parsedInput as Record<string, unknown>,
      );
      revalidatePath("/me/profile");
      revalidatePath("/people");
      revalidatePath(`/people/${result.employeeId}`);
      return { ok: true as const };
    } catch (error) {
      return failureFromError(error);
    }
  });
