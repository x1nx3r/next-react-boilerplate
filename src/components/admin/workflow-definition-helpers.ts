import { z } from "zod";

export const WORKFLOW_DEFINITION_TYPES = [
  "LEAVE_REQUEST",
  "ATTENDANCE_CORRECTION",
  "EMPLOYMENT_EVENT",
  "PAYROLL_ADJUSTMENT",
  "DEVELOPMENT_PLAN",
  "VACANCY_PUBLISH",
  "ONBOARDING_WAIVER",
] as const;
export type WorkflowDefinitionTypeValue =
  (typeof WORKFLOW_DEFINITION_TYPES)[number];

export const WORKFLOW_STEP_MODES = ["SEQUENTIAL", "PARALLEL"] as const;
export type WorkflowStepModeValue = (typeof WORKFLOW_STEP_MODES)[number];
export const WORKFLOW_APPROVER_SOURCES = ["MANAGER", "ROLE", "USER"] as const;
export type WorkflowApproverSourceValue =
  (typeof WORKFLOW_APPROVER_SOURCES)[number];

export type WorkflowConfigStep = {
  key: string;
  mode: WorkflowStepModeValue;
  approverSource: WorkflowApproverSourceValue;
  roleCode?: string;
  userId?: string;
  assigneeStrategy?: "ANY";
  slaHours?: number;
  escalateAfterHours?: number;
  escalationRoleCode?: string;
};

export type WorkflowDefinitionConfigValue = {
  steps: WorkflowConfigStep[];
  allowSelfApproval: boolean;
  scopeCompanyId?: string;
};

export type ActiveWorkflowDefinitionView = {
  id: string;
  version: number;
  updatedAt: string;
  config: WorkflowDefinitionConfigValue;
};

export type WorkflowDefinitionAdminRow = {
  type: WorkflowDefinitionTypeValue;
  active: ActiveWorkflowDefinitionView | null;
  fallbackConfig: WorkflowDefinitionConfigValue | null;
  versionCount: number;
};

export type WorkflowStepFormValues = {
  key: string;
  mode: WorkflowStepModeValue;
  approverSource: WorkflowApproverSourceValue;
  roleCode: string;
  userId: string;
  slaHours: string;
  escalateAfterHours: string;
  escalationRoleCode: string;
};

export type WorkflowFormValues = {
  requireApproval: boolean;
  allowSelfApproval: boolean;
  scopeCompanyId: string;
  steps: WorkflowStepFormValues[];
};

export function emptyWorkflowStep(): WorkflowStepFormValues {
  return {
    key: "manager",
    mode: "SEQUENTIAL",
    approverSource: "MANAGER",
    roleCode: "",
    userId: "",
    slaHours: "",
    escalateAfterHours: "",
    escalationRoleCode: "",
  };
}

function stepToForm(step: WorkflowConfigStep): WorkflowStepFormValues {
  return {
    key: step.key,
    mode: step.mode,
    approverSource: step.approverSource,
    roleCode: step.roleCode ?? "",
    userId: step.userId ?? "",
    slaHours: step.slaHours !== undefined ? String(step.slaHours) : "",
    escalateAfterHours:
      step.escalateAfterHours !== undefined
        ? String(step.escalateAfterHours)
        : "",
    escalationRoleCode: step.escalationRoleCode ?? "",
  };
}

export function formValuesFromDefinition(
  row: WorkflowDefinitionAdminRow,
): WorkflowFormValues {
  const activeConfig = row.active?.config ?? null;
  const activeHasSteps = (activeConfig?.steps.length ?? 0) > 0;
  const sourceConfig = activeHasSteps
    ? activeConfig
    : (row.fallbackConfig ?? activeConfig);
  const sourceSteps = sourceConfig?.steps ?? [];
  return {
    requireApproval: activeHasSteps,
    allowSelfApproval: activeConfig?.allowSelfApproval ?? false,
    scopeCompanyId: activeConfig?.scopeCompanyId ?? "",
    steps:
      sourceSteps.length > 0
        ? sourceSteps.map(stepToForm)
        : [emptyWorkflowStep()],
  };
}

export function buildWorkflowConfigPayload(
  values: WorkflowFormValues,
): WorkflowDefinitionConfigValue {
  const steps: WorkflowConfigStep[] = values.requireApproval
    ? values.steps.map((step) => {
        const cleaned: WorkflowConfigStep = {
          key: step.key.trim(),
          mode: step.mode,
          approverSource: step.approverSource,
          assigneeStrategy: "ANY",
        };
        if (step.approverSource === "ROLE") {
          cleaned.roleCode = step.roleCode.trim();
        }
        if (step.approverSource === "USER") {
          cleaned.userId = step.userId.trim();
        }
        const sla = step.slaHours.trim();
        if (sla.length > 0) cleaned.slaHours = Number(sla);
        const escalate = step.escalateAfterHours.trim();
        if (escalate.length > 0) cleaned.escalateAfterHours = Number(escalate);
        const escalationRole = step.escalationRoleCode.trim();
        if (escalationRole.length > 0) {
          cleaned.escalationRoleCode = escalationRole;
        }
        return cleaned;
      })
    : [];
  const config: WorkflowDefinitionConfigValue = {
    steps,
    allowSelfApproval: values.allowSelfApproval,
  };
  const scopeCompanyId = values.scopeCompanyId.trim();
  if (scopeCompanyId.length > 0) config.scopeCompanyId = scopeCompanyId;
  return config;
}

const workflowStepFormSchema = z.object({
  key: z.string(),
  mode: z.enum(WORKFLOW_STEP_MODES),
  approverSource: z.enum(WORKFLOW_APPROVER_SOURCES),
  roleCode: z.string(),
  userId: z.string(),
  slaHours: z.string(),
  escalateAfterHours: z.string(),
  escalationRoleCode: z.string(),
});

function validatePositiveHours(
  value: string,
  index: number,
  field: "slaHours" | "escalateAfterHours",
  ctx: z.RefinementCtx,
) {
  const trimmed = value.trim();
  if (trimmed.length === 0) return;
  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["steps", index, field],
      message: "validation.positive",
    });
  }
}

export const workflowFormSchema = z
  .object({
    requireApproval: z.boolean(),
    allowSelfApproval: z.boolean(),
    scopeCompanyId: z.string(),
    steps: z.array(workflowStepFormSchema),
  })
  .superRefine((values, ctx) => {
    if (!values.requireApproval) return;
    if (values.steps.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["steps"],
        message: "admin.workflows.validation.stepsRequired",
      });
      return;
    }
    const seenKeys = new Map<string, number>();
    values.steps.forEach((step, index) => {
      const key = step.key.trim();
      const normalizedKey = key.toLowerCase();
      if (key.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", index, "key"],
          message: "validation.required",
        });
      } else if (key.length > 64) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", index, "key"],
          message: "validation.maxLength",
        });
      } else if (seenKeys.has(normalizedKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", index, "key"],
          message: "admin.workflows.validation.duplicateKey",
        });
      } else {
        seenKeys.set(normalizedKey, index);
      }
      if (step.approverSource === "ROLE" && step.roleCode.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", index, "roleCode"],
          message: "validation.required",
        });
      }
      if (step.approverSource === "USER" && step.userId.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", index, "userId"],
          message: "validation.required",
        });
      }
      validatePositiveHours(step.slaHours, index, "slaHours", ctx);
      validatePositiveHours(
        step.escalateAfterHours,
        index,
        "escalateAfterHours",
        ctx,
      );
    });
  });
