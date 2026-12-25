import { z } from "zod";
import type {
  MasterTypeValue,
  OrgUnitTypeValue,
  OrganizationTab,
  PositionStatusValue,
} from "./types";

export const ORGANIZATION_TAB_VALUES = [
  "tree",
  "positions",
  "masters",
] as const satisfies readonly OrganizationTab[];
export const ORG_UNIT_TYPE_VALUES = [
  "DIVISION",
  "DEPARTMENT",
  "TEAM",
] as const satisfies readonly OrgUnitTypeValue[];
export const POSITION_STATUS_VALUES = [
  "ACTIVE",
  "INACTIVE",
  "ARCHIVED",
] as const satisfies readonly PositionStatusValue[];
export const MASTER_TYPE_VALUES = [
  "JOB_FAMILY",
  "ROLE_CATEGORY",
  "LEVEL",
  "GRADE",
  "EMPLOYMENT_TYPE",
  "EMPLOYMENT_STATUS",
] as const satisfies readonly MasterTypeValue[];

const requiredId = z.string().trim().min(1, "validation.required");
const nullableId = requiredId.nullable();
const requiredText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(max, "validation.maxLength");

export const orgUnitFormSchema = z.object({
  companyId: requiredId,
  parentId: nullableId,
  type: z.enum(ORG_UNIT_TYPE_VALUES, { error: "validation.invalidStatus" }),
  name: requiredText(200),
  code: requiredText(64),
});
export type OrgUnitFormValues = z.infer<typeof orgUnitFormSchema>;
export const updateOrgUnitInputSchema = orgUnitFormSchema.extend({
  orgUnitId: requiredId,
});
export const archiveOrgUnitInputSchema = z.object({ orgUnitId: requiredId });

export const positionFormSchema = z.object({
  title: requiredText(200),
  orgUnitId: nullableId,
  jobFamilyId: nullableId,
  levelId: nullableId,
  gradeId: nullableId,
  status: z.enum(POSITION_STATUS_VALUES, { error: "validation.invalidStatus" }),
});
export type PositionFormValues = z.infer<typeof positionFormSchema>;
export const updatePositionInputSchema = positionFormSchema.extend({
  positionId: requiredId,
});
export const archivePositionInputSchema = z.object({ positionId: requiredId });

export const masterValueFormSchema = z.object({
  type: z.enum(MASTER_TYPE_VALUES, { error: "validation.invalidStatus" }),
  code: requiredText(64),
  name: requiredText(200),
  rank: z
    .number({ error: "organization.field.invalidRank" })
    .int("organization.field.invalidRank")
    .nullable(),
  description: z.string().trim().max(1000, "validation.maxLength"),
  parentId: nullableId,
  active: z.boolean(),
});
export type MasterValueFormValues = z.infer<typeof masterValueFormSchema>;
export const updateMasterValueInputSchema = masterValueFormSchema
  .omit({ type: true, code: true })
  .extend({ masterValueId: requiredId });
export const archiveMasterValueInputSchema = z.object({
  masterValueId: requiredId,
});

const ORGANIZATION_ERROR_CODES: readonly string[] = [
  "ORG_CYCLE_DETECTED",
  "ORG_DEPTH_EXCEEDED",
  "ORG_UNIT_CODE_CONFLICT",
  "VALIDATION_FAILED",
  "MASTER_IN_USE",
  "NOT_FOUND",
  "ASSIGNMENT_CONFLICT",
  "MANAGER_INACTIVE",
  "SELF_MANAGER_INVALID",
  "EMPLOYEE_DUPLICATE",
  "EMPLOYEE_CODE_CONFLICT",
  "FIELD_RESTRICTED",
];

/**
 * Maps a server-action error code to a translation key. Domain errors from the
 * people services surface as `organization.errors.<CODE>`; ActionError codes
 * (`errors.*`, `organization.*`) pass through unchanged.
 */
export function resolveOrganizationActionError(
  code: string | null | undefined,
): string {
  if (!code) return "errors.unexpected";
  if (code.startsWith("errors.") || code.startsWith("organization.")) {
    return code;
  }
  if (code === "FORBIDDEN_SCOPE" || code === "TENANT_SCOPE_VIOLATION") {
    return "errors.forbidden";
  }
  if (code === "UNAUTHORIZED" || code === "SESSION_REVOKED") {
    return "errors.unauthorized";
  }
  if (ORGANIZATION_ERROR_CODES.includes(code)) {
    return `organization.errors.${code}`;
  }
  return "errors.unexpected";
}
