import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { maskPersonFields } from "@/lib/identity/mask";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
  getDirectReportEmployeeIds,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { EMPLOYMENT_STATUS_VALUES } from "@/lib/people/employee-schemas";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";

export type ListEmployeesFilter = {
  q?: string;
  employeeCode?: string;
  name?: string;
  orgUnitId?: string;
  orgUnitIds?: readonly string[];
  positionTitle?: string;
  status?: string;
  statuses?: readonly string[];
  employmentTypeId?: string;
  contractExpiringBefore?: string | Date;
  cursor?: string;
  limit?: number;
  sort?: string;
  order?: string;
};

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = TABLE_PAGE_SIZE_MAX;
const SORT_FIELDS = new Set([
  "employeeCode",
  "legalName",
  "createdAt",
  "status",
  "orgUnit",
  "position",
]);

const PERSON_FIELDS = [
  "legalName",
  "preferredName",
  "dateOfBirth",
  "gender",
  "religion",
  "personalEmail",
  "phone",
  "address",
  "maritalStatus",
  "dependents",
  "emergencyContact",
  "education",
  "photoDocumentId",
  "nik",
  "npwp",
  "bpjsKesehatanNo",
  "bpjsTkNo",
  "bankName",
  "bankAccountNumber",
  "bankAccountHolder",
] as const;

function encodeCursor(id: string): string {
  return Buffer.from(JSON.stringify({ id }), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): string {
  const trimmed = cursor.trim();
  if (!trimmed) {
    throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(trimmed, "base64url").toString("utf8"),
    ) as { id?: unknown };
    if (typeof parsed.id === "string" && parsed.id.trim().length > 0) {
      return parsed.id.trim();
    }
  } catch {
    // Fall through to invalid_cursor for undecodable values.
  }
  throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
}

function parseSort(filters: ListEmployeesFilter): {
  field: string;
  direction: "asc" | "desc";
} {
  let field = "employeeCode";
  let direction: "asc" | "desc" = "asc";
  if (filters.sort !== undefined) {
    const raw = String(filters.sort).trim();
    if (raw.length > 0) {
      const [candidateField, candidateDirection] = raw.split(":");
      if (!SORT_FIELDS.has(candidateField ?? "")) {
        throw domainError("VALIDATION_FAILED", { sort: "not_allowed" });
      }
      field = candidateField;
      if (candidateDirection !== undefined && candidateDirection.length > 0) {
        if (candidateDirection !== "asc" && candidateDirection !== "desc") {
          throw domainError("VALIDATION_FAILED", { sort: "not_allowed" });
        }
        direction = candidateDirection;
      }
    }
  }
  if (filters.order !== undefined) {
    const rawOrder = String(filters.order).trim();
    if (rawOrder.length > 0) {
      if (rawOrder !== "asc" && rawOrder !== "desc") {
        throw domainError("VALIDATION_FAILED", { order: "not_allowed" });
      }
      direction = rawOrder;
    }
  }
  return { field, direction };
}

function orderByFor(
  field: string,
  direction: "asc" | "desc",
): Prisma.EmployeeOrderByWithRelationInput[] {
  switch (field) {
    case "legalName":
      return [{ person: { legalName: direction } }, { id: direction }];
    case "createdAt":
      return [{ createdAt: direction }, { id: direction }];
    case "status":
      return [{ status: direction }, { id: direction }];
    case "orgUnit":
      return [
        { employment: { orgUnit: { name: direction } } },
        { id: direction },
      ];
    case "position":
      return [
        { employment: { position: { title: direction } } },
        { id: direction },
      ];
    case "employeeCode":
    default:
      return [{ employeeCode: direction }, { id: direction }];
  }
}

function parseDateFilter(value: string | Date): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(
      Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
    );
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const parsed = new Date(`${trimmed}T00:00:00.000Z`);
      if (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === trimmed
      ) {
        return parsed;
      }
    }
  }
  throw domainError("VALIDATION_FAILED", {
    contractExpiringBefore: "validation.date",
  });
}

function buildMaskSource(
  person: {
    legalName: string;
    preferredName: string | null;
    dateOfBirth: Date | null;
    gender: string | null;
    religion: string | null;
    personalEmail: string | null;
    phone: string | null;
    address: unknown;
    maritalStatus: string | null;
    dependents: unknown;
    emergencyContact: unknown;
    education: unknown;
    photoDocumentId: string | null;
    nik: string | null;
    npwp: string | null;
    bpjsKesehatanNo: string | null;
    bpjsTkNo: string | null;
    bankName: string | null;
    bankAccountNumber: string | null;
    bankAccountHolder: string | null;
  },
  employee: { employeeCode: string; companyId: string; status: string },
  employment: { orgUnitId: string | null; positionId: string | null } | null,
): Record<string, unknown> {
  const source: Record<string, unknown> = {};
  for (const field of PERSON_FIELDS) {
    source[field] = person[field];
  }
  source.employeeCode = employee.employeeCode;
  source.companyId = employee.companyId;
  source.orgUnitId = employment?.orgUnitId ?? null;
  source.positionId = employment?.positionId ?? null;
  source.status = employee.status;
  return source;
}

/**
 * Lists employees inside the actor's data scope. Filters are whitelisted;
 * cursor pagination defaults to 20 rows (max 100) with a whitelisted sort.
 * Rows return only summary fields, with identity/administrative masking and
 * maskedFields when the caller lacks the appropriate view flags.
 */
export async function listEmployees(
  actor: ActorContext,
  filters: ListEmployeesFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.employee.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    throw domainError("VALIDATION_FAILED", { filters: "must_be_an_object" });
  }
  const rawLimit = filters.limit ?? DEFAULT_LIMIT;
  const numericLimit = Number(rawLimit);
  const limit = Number.isFinite(numericLimit)
    ? Math.min(Math.max(Math.trunc(numericLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const sort = parseSort(filters);
  const db = tx ?? getPlatformPrisma();
  const scopeDb = db as unknown as ScopeDb;
  const scopeWhere = await employeeScopeWhere(actor, scopeDb);
  const and: Prisma.EmployeeWhereInput[] = [scopeWhere];

  if (typeof filters.q === "string" && filters.q.trim().length > 0) {
    const q = filters.q.trim();
    and.push({
      OR: [
        { employeeCode: { contains: q, mode: "insensitive" } },
        { person: { legalName: { contains: q, mode: "insensitive" } } },
        { person: { preferredName: { contains: q, mode: "insensitive" } } },
        { person: { personalEmail: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  if (
    typeof filters.employeeCode === "string" &&
    filters.employeeCode.trim().length > 0
  ) {
    and.push({
      employeeCode: {
        contains: filters.employeeCode.trim().slice(0, 120),
        mode: "insensitive",
      },
    });
  }
  if (typeof filters.name === "string" && filters.name.trim().length > 0) {
    const needle = filters.name.trim().slice(0, 120);
    and.push({
      person: {
        OR: [
          { legalName: { contains: needle, mode: "insensitive" } },
          { preferredName: { contains: needle, mode: "insensitive" } },
        ],
      },
    });
  }
  if (
    typeof filters.orgUnitId === "string" &&
    filters.orgUnitId.trim().length > 0
  ) {
    and.push({ employment: { is: { orgUnitId: filters.orgUnitId.trim() } } });
  }
  if (Array.isArray(filters.orgUnitIds) && filters.orgUnitIds.length > 0) {
    const orgUnitIds = [
      ...new Set(
        filters.orgUnitIds
          .map((id) => id.trim())
          .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id)),
      ),
    ].slice(0, 50);
    if (orgUnitIds.length > 0) {
      and.push({
        employment: { is: { orgUnitId: { in: orgUnitIds } } },
      });
    }
  }
  if (
    typeof filters.positionTitle === "string" &&
    filters.positionTitle.trim().length > 0
  ) {
    const needle = filters.positionTitle.trim().slice(0, 120);
    and.push({
      employment: {
        is: {
          position: {
            is: { title: { contains: needle, mode: "insensitive" } },
          },
        },
      },
    });
  }
  if (typeof filters.status === "string" && filters.status.trim().length > 0) {
    const status = filters.status.trim();
    if (!(EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(status)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    and.push({ status: status as (typeof EMPLOYMENT_STATUS_VALUES)[number] });
  }
  if (Array.isArray(filters.statuses) && filters.statuses.length > 0) {
    const statuses: Array<(typeof EMPLOYMENT_STATUS_VALUES)[number]> = [];
    for (const raw of filters.statuses) {
      const status = raw.trim();
      if (!(EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(status)) {
        throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
      }
      if (
        !statuses.includes(status as (typeof EMPLOYMENT_STATUS_VALUES)[number])
      ) {
        statuses.push(status as (typeof EMPLOYMENT_STATUS_VALUES)[number]);
      }
    }
    if (statuses.length > 0) and.push({ status: { in: statuses } });
  }
  if (
    typeof filters.employmentTypeId === "string" &&
    filters.employmentTypeId.trim().length > 0
  ) {
    and.push({
      employment: {
        is: { employmentTypeId: filters.employmentTypeId.trim() },
      },
    });
  }
  if (filters.contractExpiringBefore !== undefined) {
    const date = parseDateFilter(filters.contractExpiringBefore);
    and.push({
      employment: {
        is: { contractEndDate: { not: null, lte: date } },
      },
    });
  }

  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  if (cursorId) {
    const cursorEmployee = await db.employee.findFirst({
      where: { AND: [scopeWhere, { id: cursorId }] },
      select: { id: true },
    });
    if (!cursorEmployee) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const [actorEmployeeId, directReportIds] = await Promise.all([
    resolveActorEmployeeId(actor, scopeDb),
    getDirectReportEmployeeIds(actor, scopeDb),
  ]);
  const isHr = can(actor, "hris.employee.update");
  const employees = await db.employee.findMany({
    where: { AND: and },
    orderBy: orderByFor(sort.field, sort.direction),
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    select: {
      id: true,
      employeeCode: true,
      companyId: true,
      status: true,
      person: { select: { legalName: true, preferredName: true } },
      employment: {
        select: {
          orgUnitId: true,
          positionId: true,
          position: { select: { title: true } },
        },
      },
    },
  });
  const hasNext = employees.length > limit;
  const page = hasNext ? employees.slice(0, limit) : employees;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  const data = page.map((employee) => {
    const source = {
      employeeCode: employee.employeeCode,
      legalName: employee.person.legalName,
      orgUnitId: employee.employment?.orgUnitId ?? null,
      positionId: employee.employment?.positionId ?? null,
      status: employee.status,
    };
    const masked = maskPersonFields(source, actor, {
      subjectEmployeeId: employee.id,
      actorEmployeeId,
      isHr,
      isSelf: actorEmployeeId === employee.id,
      isManager: directReportIds.includes(employee.id),
    });
    const row: {
      employeeId: string;
      employeeCode: string | null;
      legalName: string | null;
      orgUnitId: string | null;
      positionTitle: string | null;
      status: string | null;
      maskedFields?: string[];
    } = {
      employeeId: employee.id,
      employeeCode: (masked.data.employeeCode as string | null) ?? null,
      legalName: (masked.data.legalName as string | null) ?? null,
      orgUnitId: (masked.data.orgUnitId as string | null) ?? null,
      positionTitle: masked.maskedFields.includes("positionId")
        ? null
        : (employee.employment?.position?.title ?? null),
      status: (masked.data.status as string | null) ?? null,
    };
    if (masked.maskedFields.length > 0) row.maskedFields = masked.maskedFields;
    return row;
  });
  return { data, nextCursor };
}

export type EmployeeDetail = {
  employeeId: string;
  personId: string;
  person: Record<string, unknown>;
  employment: Record<string, unknown> | null;
  orgUnit: Record<string, unknown> | null;
  position: Record<string, unknown> | null;
  reportingLines: Array<Record<string, unknown>>;
  maskedFields: string[];
  [key: string]: unknown;
};

/**
 * Returns the employee detail with Person fields masked by the W0.2 field
 * groups (isSelf/isHr/isManager flags resolved from the actor), plus the
 * employment summary, org unit, position, active reporting lines and the
 * parallel maskedFields array. Existing employees in another tenant return
 * TENANT_SCOPE_VIOLATION; unknown ids return NOT_FOUND; employees outside the
 * actor's data scope return FORBIDDEN_SCOPE.
 */
export async function getEmployee(
  actor: ActorContext,
  employeeId: string,
  tx?: Prisma.TransactionClient,
): Promise<EmployeeDetail> {
  requirePermission(actor, "hris.employee.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { employeeId: "must_not_be_empty" });
  }
  const db = tx ?? getPlatformPrisma();
  const scopeDb = db as unknown as ScopeDb;
  const tenantProbe = await db.employee.findUnique({
    where: { id: employeeId },
    select: { tenantId: true },
  });
  if (!tenantProbe) throw domainError("NOT_FOUND");
  if (tenantProbe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  const now = new Date();
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    include: {
      person: true,
      employment: {
        include: { orgUnit: true, position: true, employmentType: true },
      },
      reportingAssignments: {
        where: {
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        include: {
          managerEmployee: {
            include: { person: { select: { legalName: true } } },
          },
        },
        orderBy: [{ type: "asc" }, { effectiveFrom: "desc" }],
      },
    },
  });
  if (!employee) throw domainError("NOT_FOUND");
  await assertEmployeeInScope(actor, employee.id, scopeDb);
  const [actorEmployeeId, directReportIds] = await Promise.all([
    resolveActorEmployeeId(actor, scopeDb),
    getDirectReportEmployeeIds(actor, scopeDb),
  ]);
  const isHr = can(actor, "hris.employee.update");
  const isSelf = actorEmployeeId === employee.id;
  const isManager = directReportIds.includes(employee.id);
  const employment = employee.employment;
  const source = buildMaskSource(
    employee.person,
    employee,
    employment
      ? {
          orgUnitId: employment.orgUnitId,
          positionId: employment.positionId,
        }
      : null,
  );
  const masked = maskPersonFields(source, actor, {
    subjectEmployeeId: employee.id,
    actorEmployeeId,
    isHr,
    isSelf,
    isManager,
  });
  const maskedData = masked.data as Record<string, unknown>;
  const personView: Record<string, unknown> = {
    id: employee.person.id,
    status: employee.person.status,
  };
  for (const field of PERSON_FIELDS) {
    personView[field] = maskedData[field] ?? null;
  }
  const orgUnitId = (maskedData.orgUnitId as string | null) ?? null;
  const positionId = (maskedData.positionId as string | null) ?? null;
  const orgUnit = employment?.orgUnit
    ? {
        id: employment.orgUnit.id,
        companyId: employment.orgUnit.companyId,
        parentId: employment.orgUnit.parentId,
        type: employment.orgUnit.type,
        name: employment.orgUnit.name,
        code: employment.orgUnit.code,
        status: employment.orgUnit.status,
      }
    : null;
  const position = employment?.position
    ? {
        id: employment.position.id,
        title: employment.position.title,
        companyId: employment.position.companyId,
        orgUnitId: employment.position.orgUnitId,
        status: employment.position.status,
      }
    : null;
  const employmentSummary = employment
    ? {
        id: employment.id,
        companyId: (maskedData.companyId as string | null) ?? null,
        orgUnitId,
        positionId,
        employmentTypeId: employment.employmentTypeId,
        startDate: employment.startDate,
        endDate: employment.endDate,
        contractEndDate: employment.contractEndDate,
        probationEndDate: employment.probationEndDate,
        status: (maskedData.status as string | null) ?? null,
        statusEffectiveAt: employment.statusEffectiveAt,
        version: employment.version,
      }
    : null;
  const reportingLines = employee.reportingAssignments.map((line) => ({
    id: line.id,
    managerEmployeeId: line.managerEmployeeId,
    type: line.type,
    effectiveFrom: line.effectiveFrom,
    effectiveTo: line.effectiveTo,
    note: line.note,
    managerName: line.managerEmployee.person.legalName,
  }));
  return {
    employeeId: employee.id,
    personId: employee.personId,
    ...maskedData,
    person: personView,
    employment: employmentSummary,
    orgUnit: orgUnitId ? orgUnit : null,
    position: positionId ? position : null,
    reportingLines,
    maskedFields: masked.maskedFields,
  };
}
