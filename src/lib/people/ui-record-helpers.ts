import { z } from "zod";

export const EMPLOYMENT_EVENT_TYPES = [
  "PROMOTION",
  "TRANSFER",
  "MANAGER_CHANGE",
  "CONTRACT_CHANGE",
  "STATUS_CHANGE",
  "PROBATION_CONFIRM",
  "RESIGNATION",
  "COMPANY_CHANGE",
] as const;
export type EmploymentEventType = (typeof EMPLOYMENT_EVENT_TYPES)[number];

export const EVENT_EMPLOYMENT_STATUSES = [
  "PREBOARDING",
  "PROBATION",
  "ACTIVE",
  "NOTICE_PERIOD",
  "TERMINATED",
  "ARCHIVED",
] as const;
export type EventEmploymentStatus = (typeof EVENT_EMPLOYMENT_STATUSES)[number];

const EVENT_DOCUMENT_REQUIRED_TYPES: ReadonlySet<string> = new Set([
  "PROMOTION",
  "TRANSFER",
  "COMPANY_CHANGE",
]);

const TERMINAL_ONBOARDING_STATUSES: ReadonlySet<string> = new Set([
  "COMPLETED",
  "WAIVED",
]);

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "validation.date")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "validation.date");

const optionalDateSchema = z.union([z.literal(""), dateOnlySchema]).optional();

const optionalIdSchema = z.string().trim().max(64, "validation.max").optional();

export const eventFormSchema = z
  .object({
    eventType: z.enum(EMPLOYMENT_EVENT_TYPES, {
      message: "validation.invalidValue",
    }),
    effectiveDate: dateOnlySchema,
    reason: z
      .string()
      .trim()
      .min(1, "validation.required")
      .max(1000, "validation.max"),
    documentId: z.string().trim().max(256, "validation.max").optional(),
    positionId: optionalIdSchema,
    orgUnitId: optionalIdSchema,
    managerEmployeeId: optionalIdSchema,
    companyId: optionalIdSchema,
    employmentTypeId: optionalIdSchema,
    status: z
      .union([
        z.literal(""),
        z.enum(EVENT_EMPLOYMENT_STATUSES, {
          message: "validation.invalidStatus",
        }),
      ])
      .optional(),
    contractEndDate: optionalDateSchema,
    endDate: optionalDateSchema,
    probationEndDate: optionalDateSchema,
  })
  .superRefine((value, ctx) => {
    const requireField = (field: keyof typeof value) => {
      const raw = value[field];
      if (typeof raw !== "string" || raw.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: "validation.required",
        });
      }
    };
    if (EVENT_DOCUMENT_REQUIRED_TYPES.has(value.eventType)) {
      requireField("documentId");
    }
    switch (value.eventType) {
      case "PROMOTION":
        requireField("positionId");
        break;
      case "TRANSFER":
        requireField("orgUnitId");
        break;
      case "MANAGER_CHANGE":
        requireField("managerEmployeeId");
        break;
      case "COMPANY_CHANGE":
        requireField("companyId");
        requireField("orgUnitId");
        requireField("positionId");
        break;
      case "CONTRACT_CHANGE":
        if (
          !value.contractEndDate &&
          !value.endDate &&
          !value.probationEndDate
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["contractEndDate"],
            message: "validation.required",
          });
        }
        break;
      case "STATUS_CHANGE":
        requireField("status");
        break;
      case "RESIGNATION":
        if (
          value.status &&
          value.status !== "NOTICE_PERIOD" &&
          value.status !== "TERMINATED"
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["status"],
            message: "validation.invalidStatus",
          });
        }
        break;
      default:
        break;
    }
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;

function eventTypeRequiresDocument(eventType: string): boolean {
  return EVENT_DOCUMENT_REQUIRED_TYPES.has(eventType);
}

export function eventTypeFields(eventType: string) {
  return {
    position: eventType === "PROMOTION" || eventType === "COMPANY_CHANGE",
    orgUnit: eventType === "TRANSFER" || eventType === "COMPANY_CHANGE",
    manager: eventType === "MANAGER_CHANGE",
    company: eventType === "COMPANY_CHANGE",
    employmentType: eventType === "COMPANY_CHANGE",
    contractDates: eventType === "CONTRACT_CHANGE",
    status: eventType === "STATUS_CHANGE" || eventType === "RESIGNATION",
    requiresDocument: eventTypeRequiresDocument(eventType),
  };
}

export function eventFormDefaults(
  eventType: EmploymentEventType = "PROMOTION",
): EventFormValues {
  return {
    eventType,
    effectiveDate: "",
    reason: "",
    documentId: "",
    positionId: "",
    orgUnitId: "",
    managerEmployeeId: "",
    companyId: "",
    employmentTypeId: "",
    status: "",
    contractEndDate: "",
    endDate: "",
    probationEndDate: "",
  };
}

function trimmedOrUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : undefined;
}

function trimmedOrNull(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : undefined;
}

export type EmploymentEventPayload = {
  eventType: EmploymentEventType;
  effectiveDate: string;
  reason: string;
  documentId?: string | null;
  positionId?: string | null;
  orgUnitId?: string | null;
  managerEmployeeId?: string | null;
  companyId?: string | null;
  employmentTypeId?: string | null;
  status?: EventEmploymentStatus;
  contractEndDate?: string | null;
  endDate?: string | null;
  probationEndDate?: string | null;
};

export function buildEmploymentEventPayload(
  values: EventFormValues,
): EmploymentEventPayload {
  const payload: EmploymentEventPayload = {
    eventType: values.eventType,
    effectiveDate: values.effectiveDate.trim(),
    reason: values.reason.trim(),
  };
  const documentId = trimmedOrUndefined(values.documentId);
  if (documentId !== undefined) payload.documentId = documentId;
  const positionId = trimmedOrUndefined(values.positionId);
  if (positionId !== undefined) payload.positionId = positionId;
  const orgUnitId = trimmedOrUndefined(values.orgUnitId);
  if (orgUnitId !== undefined) payload.orgUnitId = orgUnitId;
  const managerEmployeeId = trimmedOrUndefined(values.managerEmployeeId);
  if (managerEmployeeId !== undefined) {
    payload.managerEmployeeId = managerEmployeeId;
  }
  const companyId = trimmedOrUndefined(values.companyId);
  if (companyId !== undefined) payload.companyId = companyId;
  const employmentTypeId = trimmedOrUndefined(values.employmentTypeId);
  if (employmentTypeId !== undefined) {
    payload.employmentTypeId = employmentTypeId;
  }
  if (values.status && values.status.length > 0) {
    payload.status = values.status as EventEmploymentStatus;
  }
  const contractEndDate = trimmedOrNull(values.contractEndDate);
  if (contractEndDate !== undefined) payload.contractEndDate = contractEndDate;
  const endDate = trimmedOrNull(values.endDate);
  if (endDate !== undefined) payload.endDate = endDate;
  const probationEndDate = trimmedOrNull(values.probationEndDate);
  if (probationEndDate !== undefined) {
    payload.probationEndDate = probationEndDate;
  }
  return payload;
}

export const employmentEventPayloadSchema = z.object({
  eventType: z.enum(EMPLOYMENT_EVENT_TYPES, {
    message: "validation.invalidValue",
  }),
  effectiveDate: z.union([z.string().trim().min(1), z.date()]),
  reason: z.string().trim().min(1).max(1000),
  documentId: z.string().trim().max(256).nullable().optional(),
  positionId: z.string().trim().max(64).nullable().optional(),
  orgUnitId: z.string().trim().max(64).nullable().optional(),
  managerEmployeeId: z.string().trim().max(64).nullable().optional(),
  companyId: z.string().trim().max(64).nullable().optional(),
  employmentTypeId: z.string().trim().max(64).nullable().optional(),
  status: z
    .enum(EVENT_EMPLOYMENT_STATUSES, { message: "validation.invalidStatus" })
    .optional(),
  contractEndDate: z.union([z.string().trim(), z.date(), z.null()]).optional(),
  endDate: z.union([z.string().trim(), z.date(), z.null()]).optional(),
  probationEndDate: z.union([z.string().trim(), z.date(), z.null()]).optional(),
});

export function eventStatusVariant(
  status: string,
): "default" | "secondary" | "outline" | "destructive" {
  if (status === "APPLIED") return "default";
  if (status === "PENDING_APPROVAL") return "secondary";
  if (status === "SCHEDULED") return "outline";
  return "destructive";
}

export function onboardingStatusVariant(
  status: string,
): "default" | "secondary" | "outline" | "destructive" {
  if (status === "COMPLETED") return "default";
  if (status === "WAIVED") return "secondary";
  if (status === "IN_PROGRESS") return "outline";
  return "outline";
}

export type OnboardingTaskLike = {
  id?: string;
  status: string;
  required?: boolean;
  taskCode?: string;
  ownerUserId?: string | null;
  ownerRole?: string | null;
};

export type OnboardingProgress = {
  total: number;
  completed: number;
  waived: number;
  done: number;
  openRequired: number;
  openRequiredCodes: string[];
  percent: number;
};

export function computeOnboardingProgress(
  tasks: readonly OnboardingTaskLike[],
): OnboardingProgress {
  let completed = 0;
  let waived = 0;
  const openRequiredCodes: string[] = [];
  for (const task of tasks) {
    if (task.status === "COMPLETED") completed += 1;
    if (task.status === "WAIVED") waived += 1;
    if (
      task.required !== false &&
      !TERMINAL_ONBOARDING_STATUSES.has(task.status)
    ) {
      openRequiredCodes.push(task.taskCode ?? task.id ?? "unknown");
    }
  }
  const total = tasks.length;
  const done = completed + waived;
  return {
    total,
    completed,
    waived,
    done,
    openRequired: openRequiredCodes.length,
    openRequiredCodes: openRequiredCodes.sort(),
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
  };
}

export function activationGateStatus(input: {
  enabled: boolean;
  openRequired: number;
  employmentStatus?: string | null;
}): "disabled" | "blocked" | "clear" | "not_applicable" {
  if (!input.enabled) return "disabled";
  if (input.employmentStatus && input.employmentStatus !== "PREBOARDING") {
    return "not_applicable";
  }
  return input.openRequired > 0 ? "blocked" : "clear";
}

export type CompanyOptionCandidate = {
  id: string;
  code: string;
  name: string;
  tenantId: string;
};

export type CompanyOptionResources = {
  orgUnits: ReadonlyArray<{ companyId: string }>;
  positions: ReadonlyArray<{ companyId: string | null; tenantId: string }>;
  employmentTypes: ReadonlyArray<{ tenantId: string }>;
};

export function selectUsableCompanyOptions(
  companies: readonly CompanyOptionCandidate[],
  resources: CompanyOptionResources,
): Array<{ id: string; label: string; tenantId: string }> {
  return companies
    .filter(
      (company) =>
        resources.orgUnits.some((unit) => unit.companyId === company.id) &&
        resources.positions.some(
          (position) =>
            position.companyId === company.id ||
            (position.companyId === null &&
              position.tenantId === company.tenantId),
        ) &&
        resources.employmentTypes.some(
          (type) => type.tenantId === company.tenantId,
        ),
    )
    .map((company) => ({
      id: company.id,
      label: `${company.code} · ${company.name}`,
      tenantId: company.tenantId,
    }));
}

export type OnboardingTaskActionContext = {
  actorUserId: string;
  isSelf: boolean;
  canManage: boolean;
  canSelfUpdate: boolean;
  canWaive: boolean;
};

export function onboardingTaskActionFlags(
  task: OnboardingTaskLike,
  context: OnboardingTaskActionContext,
): { canComplete: boolean; canWaive: boolean } {
  if (TERMINAL_ONBOARDING_STATUSES.has(task.status)) {
    return { canComplete: false, canWaive: false };
  }
  const ownerRole = (task.ownerRole ?? "").trim().toUpperCase();
  const ownsTask =
    task.ownerUserId !== null && task.ownerUserId !== undefined
      ? task.ownerUserId === context.actorUserId
      : context.isSelf && (ownerRole === "EMPLOYEE" || ownerRole === "SELF");
  const canEdit =
    context.canManage || (context.isSelf && context.canSelfUpdate && ownsTask);
  return {
    canComplete: canEdit,
    canWaive: canEdit && context.canWaive,
  };
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
