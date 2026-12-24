import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  PermissionError,
  can,
  requirePermission,
} from "@/lib/identity/authorize";
import { getDirectReportEmployeeIds } from "@/lib/identity/scope";
import { notify } from "@/lib/notifications/notify";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { enqueueEvent } from "@/lib/platform/outbox";
import {
  SHINE_COMPETENCY_TEMPLATE,
  computeCompetencyGap,
  extractCompetencyLevel,
  isLeveledCompetency,
  isValidCompetencyLevels,
} from "@/lib/performance/calc";
import {
  computeCompetencyGapsSchema,
  parsePerformanceInput,
  upsertCompetencyFrameworkSchema,
  upsertCompetencyMappingSchema,
  upsertCompetencySchema,
  type ComputeCompetencyGapsInput,
  type ComputeCompetencyGapsParsed,
  type UpsertCompetencyFrameworkInput,
  type UpsertCompetencyFrameworkParsed,
  type UpsertCompetencyInput,
  type UpsertCompetencyMappingInput,
  type UpsertCompetencyMappingParsed,
  type UpsertCompetencyParsed,
} from "@/lib/performance/schemas";
import {
  assertPerformanceWritable,
  runPerformanceMutation,
  type PerformanceCommandOptions,
} from "@/lib/performance/service";
import {
  serializeCompetency,
  serializeCompetencyFramework,
  serializeCompetencyGap,
  serializeCompetencyMapping,
} from "@/lib/performance/serialize";
const FRAMEWORK_MANAGE = "hris.competency.framework.manage";
const MAPPING_MANAGE = "hris.competency.mapping.manage";
const GAP_READ = "hris.competency.gap.read";
const SUBMITTED_REVIEW_STATUSES = [
  "SUBMITTED",
  "IN_REVIEW",
  "CALIBRATED",
  "FINAL",
] as const;
function templateRequested(parsed: UpsertCompetencyFrameworkParsed): boolean {
  return (
    parsed.cloneTemplate === "SHINE" ||
    parsed.cloneTemplate === true ||
    parsed.template === "SHINE" ||
    parsed.template === true ||
    parsed.cloneShine === true ||
    parsed.cloneShineTemplate === true ||
    parsed.clone === "SHINE" ||
    parsed.clone === true ||
    parsed.cloneFromTemplate === "SHINE" ||
    parsed.templateCode === "SHINE"
  );
}
function assertLevelsValid(levels: unknown) {
  if (levels === undefined || levels === null) return;
  if (!isValidCompetencyLevels(levels)) {
    throw domainError("VALIDATION_FAILED", { levels: "invalid_levels" });
  }
}
async function resolveFramework(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  frameworkId: string,
) {
  const framework = await tx.competencyFramework.findFirst({
    where: { id: frameworkId, tenantId: actor.tenantId },
  });
  if (framework) return framework;
  const probe = await tx.competencyFramework.findUnique({
    where: { id: frameworkId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("NOT_FOUND");
}
async function resolveCompetency(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  competencyId: string,
) {
  const competency = await tx.competency.findFirst({
    where: { id: competencyId, tenantId: actor.tenantId },
  });
  if (competency) return competency;
  const probe = await tx.competency.findUnique({
    where: { id: competencyId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("NOT_FOUND");
}
async function resolvePosition(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  positionId: string,
) {
  const position = await tx.position.findFirst({
    where: { id: positionId, tenantId: actor.tenantId },
    select: { id: true, companyId: true },
  });
  if (position) {
    if (
      position.companyId &&
      !(actor.companyIds ?? []).includes(position.companyId)
    ) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    return position;
  }
  const probe = await tx.position.findUnique({
    where: { id: positionId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("VALIDATION_FAILED", { positionId: "not_found" });
}
async function resolveUserIdForEmployee(
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
): Promise<string | null> {
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { person: { select: { personalEmail: true } } },
  });
  const email = employee?.person?.personalEmail?.trim();
  if (!email) return null;
  const user = await tx.user.findFirst({
    where: {
      tenantId,
      status: "ACTIVE",
      email: { equals: email, mode: "insensitive" },
    },
    select: { id: true },
  });
  return user?.id ?? null;
}
async function writeFrameworkAudit(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  before: unknown,
  after: unknown,
  entityType: string,
  entityId: string,
) {
  await writeAudit(tx, {
    ctx: actor,
    action: "COMPETENCY_FRAMEWORK_UPDATED",
    entityType,
    entityId,
    before: before ?? null,
    after,
  });
}
async function upsertFrameworkInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  parsed: UpsertCompetencyFrameworkParsed,
) {
  const cloneShine = templateRequested(parsed);
  const wantsFrameworkUpdate =
    parsed.id !== undefined ||
    parsed.name !== undefined ||
    parsed.status !== undefined ||
    parsed.competencies !== undefined ||
    cloneShine;
  if (!wantsFrameworkUpdate) {
    throw domainError("VALIDATION_FAILED", { name: "validation.required" });
  }
  let framework;
  let before: unknown = null;
  if (parsed.id) {
    const existing = await resolveFramework(tx, actor, parsed.id);
    const existingCompetencies = await tx.competency.findMany({
      where: { frameworkId: existing.id, tenantId: actor.tenantId },
      orderBy: { code: "asc" },
    });
    before = serializeCompetencyFramework(existing, existingCompetencies);
    framework = await tx.competencyFramework.update({
      where: { id: existing.id },
      data: {
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
      },
    });
  } else {
    const name =
      parsed.name ?? (cloneShine ? "SHINE Competency Framework" : "");
    if (!name || name.trim().length === 0) {
      throw domainError("VALIDATION_FAILED", { name: "validation.required" });
    }
    framework = await tx.competencyFramework.create({
      data: {
        tenantId: actor.tenantId,
        name,
        status: parsed.status ?? "ACTIVE",
      },
    });
  }
  const upsertedCompetencyIds: string[] = [];
  const upsertOne = async (input: {
    id?: string;
    code: string;
    name: string;
    category?: string | null;
    description?: string | null;
    levels?: unknown;
  }) => {
    assertLevelsValid(input.levels);
    let existing = null as Awaited<
      ReturnType<typeof tx.competency.findFirst>
    > | null;
    if (input.id) {
      const byId = await tx.competency.findFirst({
        where: { id: input.id, tenantId: actor.tenantId },
      });
      if (!byId) {
        const probe = await tx.competency.findUnique({
          where: { id: input.id },
          select: { tenantId: true },
        });
        if (probe && probe.tenantId !== actor.tenantId) {
          throw domainError("TENANT_SCOPE_VIOLATION");
        }
        throw domainError("NOT_FOUND");
      }
      if (byId.frameworkId !== framework.id) {
        throw domainError("VALIDATION_FAILED", {
          competencyId: "framework_mismatch",
        });
      }
      existing = byId;
    } else {
      existing = await tx.competency.findFirst({
        where: {
          tenantId: actor.tenantId,
          frameworkId: framework.id,
          code: input.code,
        },
      });
    }
    const codeOwner = await tx.competency.findFirst({
      where: {
        tenantId: actor.tenantId,
        frameworkId: framework.id,
        code: input.code,
        ...(existing ? { id: { not: existing.id } } : {}),
      },
      select: { id: true },
    });
    if (codeOwner) {
      throw domainError("CONFLICT_STATE", { code: "duplicate_code" });
    }
    const data = {
      code: input.code,
      name: input.name,
      category: input.category ?? null,
      description: input.description ?? null,
      levels:
        input.levels === undefined
          ? (existing?.levels ?? undefined)
          : input.levels === null
            ? undefined
            : toJsonValue(input.levels),
    };
    const row = existing
      ? await tx.competency.update({
          where: { id: existing.id },
          data,
        })
      : await tx.competency.create({
          data: {
            tenantId: actor.tenantId,
            frameworkId: framework.id,
            ...data,
          },
        });
    upsertedCompetencyIds.push(row.id);
    return row;
  };
  if (cloneShine) {
    for (const template of SHINE_COMPETENCY_TEMPLATE) {
      await upsertOne({
        code: template.code,
        name: template.name,
        category: template.category,
        description: template.description,
        levels: template.levels,
      });
    }
  }
  for (const input of parsed.competencies ?? []) {
    await upsertOne(input);
  }
  const competencies = await tx.competency.findMany({
    where: { tenantId: actor.tenantId, frameworkId: framework.id },
    orderBy: { code: "asc" },
  });
  const serialized = serializeCompetencyFramework(framework, competencies);
  await writeFrameworkAudit(
    tx,
    actor,
    before,
    {
      ...serialized,
      upsertedCompetencyIds,
    },
    "CompetencyFramework",
    framework.id,
  );
  return serialized;
}
export async function upsertCompetencyFramework(
  actor: ActorContext,
  input: UpsertCompetencyFrameworkInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, FRAMEWORK_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(upsertCompetencyFrameworkSchema, input);
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/competency-frameworks",
    input,
    rawOptions,
    200,
    (tx) => upsertFrameworkInTx(tx, actor, parsed),
  );
}
async function upsertCompetencyInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  parsed: UpsertCompetencyParsed,
) {
  assertLevelsValid(parsed.levels);
  let existing = null as Awaited<
    ReturnType<typeof tx.competency.findFirst>
  > | null;
  let before: unknown = null;
  if (parsed.id) {
    existing = await resolveCompetency(tx, actor, parsed.id);
    before = serializeCompetency(existing);
  }
  const frameworkId = parsed.frameworkId ?? existing?.frameworkId;
  if (!frameworkId) {
    throw domainError("VALIDATION_FAILED", {
      frameworkId: "validation.required",
    });
  }
  const code = parsed.code ?? existing?.code;
  const name = parsed.name ?? existing?.name;
  if (!code) {
    throw domainError("VALIDATION_FAILED", { code: "validation.required" });
  }
  if (!name) {
    throw domainError("VALIDATION_FAILED", { name: "validation.required" });
  }
  const framework = await resolveFramework(tx, actor, frameworkId);
  if (parsed.id && existing && existing.frameworkId !== framework.id) {
    throw domainError("VALIDATION_FAILED", {
      frameworkId: "immutable_on_update",
    });
  }
  if (!existing) {
    const byCode = await tx.competency.findFirst({
      where: {
        tenantId: actor.tenantId,
        frameworkId: framework.id,
        code,
      },
    });
    if (byCode) {
      existing = byCode;
      before = serializeCompetency(byCode);
    }
  }
  const codeOwner = await tx.competency.findFirst({
    where: {
      tenantId: actor.tenantId,
      frameworkId: framework.id,
      code,
      ...(existing ? { id: { not: existing.id } } : {}),
    },
    select: { id: true },
  });
  if (codeOwner) {
    throw domainError("CONFLICT_STATE", { code: "duplicate_code" });
  }
  const data = {
    code,
    name,
    ...(parsed.category !== undefined
      ? { category: parsed.category ?? null }
      : {}),
    ...(parsed.description !== undefined
      ? { description: parsed.description ?? null }
      : {}),
    ...(parsed.levels !== undefined
      ? {
          levels:
            parsed.levels === null ? undefined : toJsonValue(parsed.levels),
        }
      : {}),
  };
  const row = existing
    ? await tx.competency.update({ where: { id: existing.id }, data })
    : await tx.competency.create({
        data: {
          tenantId: actor.tenantId,
          frameworkId: framework.id,
          ...data,
        },
      });
  const serialized = serializeCompetency(row);
  await writeFrameworkAudit(
    tx,
    actor,
    before,
    serialized,
    "Competency",
    row.id,
  );
  return serialized;
}
export async function upsertCompetency(
  actor: ActorContext,
  input: UpsertCompetencyInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, FRAMEWORK_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(upsertCompetencySchema, input);
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/competencies",
    input,
    rawOptions,
    200,
    (tx) => upsertCompetencyInTx(tx, actor, parsed),
  );
}
async function upsertMappingInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  parsed: UpsertCompetencyMappingParsed,
) {
  await resolvePosition(tx, actor, parsed.positionId);
  const framework = await resolveFramework(tx, actor, parsed.frameworkId);
  const competency = await resolveCompetency(tx, actor, parsed.competencyId);
  if (competency.frameworkId !== framework.id) {
    throw domainError("VALIDATION_FAILED", {
      competencyId: "framework_mismatch",
    });
  }
  const leveled = isLeveledCompetency(competency.levels);
  if (
    !leveled &&
    parsed.expectedLevel !== undefined &&
    parsed.expectedLevel !== null
  ) {
    throw domainError("VALIDATION_FAILED", {
      expectedLevel: "only_for_leveled_competency",
    });
  }
  const existing = await tx.competencyMapping.findFirst({
    where: {
      tenantId: actor.tenantId,
      positionId: parsed.positionId,
      frameworkId: framework.id,
      competencyId: competency.id,
    },
  });
  const data = {
    expectedLevel:
      parsed.expectedLevel === undefined
        ? (existing?.expectedLevel ?? null)
        : parsed.expectedLevel,
    required: parsed.required ?? existing?.required ?? true,
  };
  const row = existing
    ? await tx.competencyMapping.update({
        where: { id: existing.id },
        data,
      })
    : await tx.competencyMapping.create({
        data: {
          tenantId: actor.tenantId,
          positionId: parsed.positionId,
          frameworkId: framework.id,
          competencyId: competency.id,
          ...data,
        },
      });
  const serialized = serializeCompetencyMapping(row);
  await writeAudit(tx, {
    ctx: actor,
    action: "COMPETENCY_MAPPING_UPDATED",
    entityType: "CompetencyMapping",
    entityId: row.id,
    before: existing ? serializeCompetencyMapping(existing) : null,
    after: serialized,
  });
  return serialized;
}
export async function upsertCompetencyMapping(
  actor: ActorContext,
  input: UpsertCompetencyMappingInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, MAPPING_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(upsertCompetencyMappingSchema, input);
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/competency-mappings",
    input,
    rawOptions,
    200,
    (tx) => upsertMappingInTx(tx, actor, parsed),
  );
}
async function computeGapsInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  parsed: ComputeCompetencyGapsParsed,
) {
  const canManage = can(actor, MAPPING_MANAGE, {
    tenantId: actor.tenantId,
  });
  const canReadGaps = can(actor, GAP_READ, {
    tenantId: actor.tenantId,
  });
  if (!canManage && !canReadGaps) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Computing competency gaps requires gap read access or mapping management.",
    );
  }
  const directReportIds = await getDirectReportEmployeeIds(actor, tx as never);
  if (!canManage && directReportIds.length === 0) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Computing competency gaps requires mapping management or a team.",
    );
  }
  let cycleId: string | null = null;
  let cycleCompanyId: string | null = null;
  if (parsed.cycleId) {
    const cycle = await tx.performanceCycle.findFirst({
      where: { id: parsed.cycleId, tenantId: actor.tenantId },
      select: { id: true, companyId: true },
    });
    if (!cycle) {
      const probe = await tx.performanceCycle.findUnique({
        where: { id: parsed.cycleId },
        select: { tenantId: true },
      });
      if (probe && probe.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
      throw domainError("NOT_FOUND");
    }
    if (!(actor.companyIds ?? []).includes(cycle.companyId)) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    cycleId = cycle.id;
    cycleCompanyId = cycle.companyId;
  }
  const employeeWhere: Prisma.EmployeeWhereInput = {
    tenantId: actor.tenantId,
  };
  if (parsed.employeeId) {
    const employee = await tx.employee.findFirst({
      where: { id: parsed.employeeId, tenantId: actor.tenantId },
      select: { id: true, companyId: true },
    });
    if (!employee) {
      const probe = await tx.employee.findUnique({
        where: { id: parsed.employeeId },
        select: { tenantId: true },
      });
      if (probe && probe.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
      throw domainError("NOT_FOUND");
    }
    if (canManage) {
      if (!(actor.companyIds ?? []).includes(employee.companyId)) {
        throw domainError("FORBIDDEN_SCOPE");
      }
    } else if (!directReportIds.includes(employee.id)) {
      throw new PermissionError("FORBIDDEN_SCOPE", "Employee is outside team.");
    }
    if (cycleCompanyId && employee.companyId !== cycleCompanyId) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    employeeWhere.id = employee.id;
  } else if (canManage) {
    employeeWhere.companyId = { in: [...(actor.companyIds ?? [])] };
  } else {
    employeeWhere.id = { in: directReportIds };
  }
  if (cycleCompanyId) {
    employeeWhere.companyId = cycleCompanyId;
  }
  if (parsed.positionId) {
    await resolvePosition(tx, actor, parsed.positionId);
  }
  const employees = await tx.employee.findMany({
    where: employeeWhere,
    include: { employment: { select: { positionId: true } } },
    orderBy: { id: "asc" },
  });
  const targetEmployees = parsed.positionId
    ? employees.filter(
        (employee) => employee.employment?.positionId === parsed.positionId,
      )
    : employees;
  const positions = [
    ...new Set(
      targetEmployees
        .map((employee) => employee.employment?.positionId)
        .filter((positionId): positionId is string => Boolean(positionId)),
    ),
  ];
  if (positions.length === 0) {
    return {
      cycleId,
      positionId: parsed.positionId ?? null,
      processedEmployees: 0,
      employeeIds: [] as string[],
      gaps: [],
      incompleteCount: 0,
    };
  }
  const mappings = await tx.competencyMapping.findMany({
    where: { tenantId: actor.tenantId, positionId: { in: positions } },
    include: { competency: true },
    orderBy: [{ positionId: "asc" }, { id: "asc" }],
  });
  const mappingsByPosition = new Map<string, typeof mappings>();
  for (const mapping of mappings) {
    const group = mappingsByPosition.get(mapping.positionId);
    if (group) group.push(mapping);
    else mappingsByPosition.set(mapping.positionId, [mapping]);
  }
  const now = new Date();
  const serializedGaps: ReturnType<typeof serializeCompetencyGap>[] = [];
  const touchedEmployeeIds: string[] = [];
  let incompleteCount = 0;
  for (const employee of targetEmployees) {
    const positionId = employee.employment?.positionId;
    if (!positionId) continue;
    const positionMappings = mappingsByPosition.get(positionId);
    if (!positionMappings || positionMappings.length === 0) continue;
    const reviews = await tx.performanceReview.findMany({
      where: {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        status: { in: [...SUBMITTED_REVIEW_STATUSES] },
        ...(cycleId ? { cycleId } : {}),
      },
      select: { scores: true, submittedAt: true, createdAt: true, id: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    reviews.sort((left, right) => {
      const leftAt = (left.submittedAt ?? left.createdAt).getTime();
      const rightAt = (right.submittedAt ?? right.createdAt).getTime();
      return rightAt - leftAt;
    });
    const gapIds: string[] = [];
    let employeeIncomplete = 0;
    for (const mapping of positionMappings) {
      let currentLevel: number | null = null;
      for (const review of reviews) {
        const extracted =
          extractCompetencyLevel(review.scores, mapping.competencyId) ??
          extractCompetencyLevel(review.scores, mapping.competency.code);
        if (extracted !== null) {
          currentLevel = extracted;
          break;
        }
      }
      const leveled = isLeveledCompetency(mapping.competency.levels);
      const expectedLevel = leveled
        ? mapping.expectedLevel
        : (mapping.expectedLevel ?? (mapping.required ? 1 : 0));
      const result = computeCompetencyGap({
        expectedLevel,
        currentLevel,
        required: mapping.required,
        leveled,
      });
      if (result.incomplete) employeeIncomplete += 1;
      const context = toJsonValue({
        incomplete: result.incomplete,
        mappingId: mapping.id,
        frameworkId: mapping.frameworkId,
        positionId,
        leveled,
        required: mapping.required,
        source: result.incomplete ? "missing_current_level" : "assessment",
      });
      const existing = await tx.competencyGap.findFirst({
        where: {
          tenantId: actor.tenantId,
          employeeId: employee.id,
          competencyId: mapping.competencyId,
          cycleId,
        },
        orderBy: { computedAt: "desc" },
      });
      const data = {
        expectedLevel: result.expectedLevel,
        currentLevel: result.currentLevel,
        gap: result.gap,
        status: "OPEN" as const,
        computedAt: now,
        context,
      };
      const gap = existing
        ? await tx.competencyGap.update({
            where: { id: existing.id },
            data,
          })
        : await tx.competencyGap.create({
            data: {
              tenantId: actor.tenantId,
              employeeId: employee.id,
              cycleId,
              competencyId: mapping.competencyId,
              ...data,
            },
          });
      gapIds.push(gap.id);
      serializedGaps.push(serializeCompetencyGap(gap));
    }
    incompleteCount += employeeIncomplete;
    touchedEmployeeIds.push(employee.id);
    await enqueueEvent(tx, {
      tenantId: actor.tenantId,
      eventType: "competency.gap.generated",
      aggregateType: "Employee",
      aggregateId: employee.id,
      payload: {
        employeeId: employee.id,
        cycleId,
        positionId,
        gapIds,
        incompleteCount: employeeIncomplete,
      },
      correlationId: actor.requestId,
    });
    await writeAudit(tx, {
      ctx: actor,
      companyId: employee.companyId,
      action: "COMPETENCY_GAPS_COMPUTED",
      entityType: "Employee",
      entityId: employee.id,
      after: {
        employeeId: employee.id,
        cycleId,
        positionId,
        gapIds,
        incompleteCount: employeeIncomplete,
      },
    });
    const userId = await resolveUserIdForEmployee(
      tx,
      actor.tenantId,
      employee.id,
    );
    if (userId) {
      await notify(
        {
          tenantId: actor.tenantId,
          userIds: [userId],
          templateCode: "competency.gap.generated",
          channels: ["IN_APP"],
          variables: {
            employee_id: employee.id,
            gap_count: gapIds.length,
            incomplete_count: employeeIncomplete,
          },
        },
        tx,
      );
    }
  }
  return {
    cycleId,
    positionId: parsed.positionId ?? null,
    processedEmployees: touchedEmployeeIds.length,
    employeeIds: touchedEmployeeIds,
    gaps: serializedGaps,
    incompleteCount,
  };
}
export async function computeCompetencyGaps(
  actor: ActorContext,
  input: ComputeCompetencyGapsInput = {},
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(computeCompetencyGapsSchema, input);
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/competency-gaps",
    input,
    rawOptions,
    200,
    (tx) => computeGapsInTx(tx, actor, parsed),
  );
}
