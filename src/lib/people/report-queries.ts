import { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import {
  maskPersonFields,
  personSearchPolicy,
  type PersonSearchGroups,
} from "@/lib/identity/mask";
import {
  employeeScopeWhere,
  resolveEmployeeScopeIdentity,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { EMPLOYMENT_STATUS_VALUES } from "@/lib/people/employee-schemas";
import {
  sliceReportPage,
  type ReportPageRequest,
} from "@/lib/reporting/pagination";
import {
  applyReportRowQuery,
  reportDateFilter,
  reportDateRange,
  reportList,
  reportNumberRange,
  reportSort,
  reportText,
} from "@/lib/reporting/query";
import type { TableQueryState } from "@/lib/table/query";
type DbClient = Prisma.TransactionClient;
type FilterInput = Record<string, unknown>;
function filterString(
  filters: FilterInput,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = filters[key];
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    } else if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
  }
  return undefined;
}
function parseDateFilter(value: string, field: string): Date {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00.000Z`);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === trimmed
    ) {
      return parsed;
    }
  } else {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
}
async function assertOrgUnitFilter(
  db: DbClient,
  actor: ActorContext,
  orgUnitId: string,
): Promise<void> {
  const unit = await db.organizationUnit.findUnique({
    where: { id: orgUnitId },
    select: { tenantId: true, companyId: true },
  });
  if (!unit) return;
  if (unit.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (!actor.companyIds.includes(unit.companyId)) {
    throw domainError("FORBIDDEN_SCOPE");
  }
}
async function assertEmploymentTypeFilter(
  db: DbClient,
  actor: ActorContext,
  employmentTypeId: string,
): Promise<void> {
  const value = await db.masterValue.findUnique({
    where: { id: employmentTypeId },
    select: { tenantId: true },
  });
  if (value && value.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
}
function statusFilter(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!(EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(value)) {
    throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
  }
  return value;
}
function dateOnly(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}
function monthBounds(monthStart: Date): { start: Date; end: Date } {
  const start = new Date(
    Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth(), 1),
  );
  const end = new Date(
    Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0),
  );
  return { start, end };
}
function monthList(filters: FilterInput): Date[] {
  const yearRaw = filters.year ?? filters.periodYear;
  let fromValue = filterString(filters, "from", "startDate", "dateFrom");
  let toValue = filterString(filters, "to", "endDate", "dateTo");
  const dateValue = filterString(filters, "date", "asOfDate");
  if (yearRaw !== undefined && yearRaw !== null && yearRaw !== "") {
    const year = Number(yearRaw);
    if (!Number.isInteger(year) || year < 1900 || year > 2200) {
      throw domainError("VALIDATION_FAILED", { year: "invalid_year" });
    }
    if (!fromValue) fromValue = `${year}-01-01`;
    if (!toValue) toValue = `${year}-12-31`;
  }
  if (!fromValue && !toValue && dateValue) {
    const date = parseDateFilter(dateValue, "date");
    return [monthBounds(date).start];
  }
  if (!fromValue && !toValue) {
    return [monthBounds(new Date()).start];
  }
  const from = fromValue ? parseDateFilter(fromValue, "from") : null;
  const to = toValue ? parseDateFilter(toValue, "to") : null;
  const anchor = from ?? to ?? new Date();
  const startMonth = monthBounds(anchor).start;
  const endAnchor = to ?? from ?? new Date();
  const endMonth = monthBounds(endAnchor).start;
  if (startMonth.getTime() > endMonth.getTime()) {
    throw domainError("VALIDATION_FAILED", { to: "must_be_on_or_after_from" });
  }
  const months: Date[] = [];
  let cursor = startMonth;
  let guard = 0;
  while (cursor.getTime() <= endMonth.getTime() && guard < 240) {
    months.push(cursor);
    cursor = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1),
    );
    guard += 1;
  }
  return months;
}
export type PersonDirectorySearchScope = {
  actorEmployeeId: string | null;
  directReportIds: string[];
  managerRowClauses: Prisma.EmployeeWhereInput[];
  policy: ReturnType<typeof personSearchPolicy>;
};
/**
 * Resolves the per-row search/masking visibility for a directory query:
 * HR sees all rows, self rows expose their own record, and manager rows
 * (active direct-report assignments only, matching the people list/export
 * masking rule) expose identity and administrative fields.
 */
export function resolvePersonDirectorySearchScope(
  actor: ActorContext,
  input: {
    actorEmployeeId: string | null;
    directReportIds: string[];
    isHr: boolean;
  },
): PersonDirectorySearchScope {
  const managerRowClauses: Prisma.EmployeeWhereInput[] =
    input.directReportIds.map((id) => ({ id }));
  return {
    ...input,
    managerRowClauses,
    policy: personSearchPolicy(actor, { isHr: input.isHr }),
  };
}
export function isPersonManagerForRow(
  scope: PersonDirectorySearchScope,
  employeeId: string,
): boolean {
  return scope.directReportIds.includes(employeeId);
}
export function personDirectorySearchWhere(
  scope: PersonDirectorySearchScope,
  q: string,
): Prisma.EmployeeWhereInput {
  const clauses: Prisma.EmployeeWhereInput[] = [];
  const addGroup = (
    group: keyof PersonSearchGroups,
    fields: Prisma.EmployeeWhereInput[],
  ): void => {
    if (scope.policy.allRows[group]) {
      clauses.push({ OR: fields });
      return;
    }
    if (scope.policy.selfRow[group] && scope.actorEmployeeId) {
      clauses.push({
        AND: [{ id: scope.actorEmployeeId }, { OR: fields }],
      });
    }
    if (scope.policy.managerRow[group] && scope.managerRowClauses.length > 0) {
      clauses.push({
        AND: [{ OR: scope.managerRowClauses }, { OR: fields }],
      });
    }
  };
  addGroup("administrative", [
    { employeeCode: { contains: q, mode: "insensitive" } },
  ]);
  addGroup("identity", [
    { person: { legalName: { contains: q, mode: "insensitive" } } },
    { person: { preferredName: { contains: q, mode: "insensitive" } } },
  ]);
  addGroup("contact", [
    { person: { personalEmail: { contains: q, mode: "insensitive" } } },
  ]);
  return clauses.length > 0 ? { OR: clauses } : { id: { in: [] } };
}
async function loadLatestSalaryMap(
  db: DbClient,
  tenantId: string,
  employeeIds: readonly string[],
  now: Date,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (employeeIds.length === 0) return map;
  const compensations = await db.$queryRaw<
    Array<{ employeeId: string; baseSalary: string }>
  >`
    SELECT DISTINCT ON (c.employee_id)
      c.employee_id AS "employeeId",
      c.base_salary::text AS "baseSalary"
    FROM compensations c
    WHERE c.tenant_id = ${tenantId}
      AND c.employee_id IN (${Prisma.join(employeeIds)})
      AND c.effective_date <= ${now}
    ORDER BY c.employee_id, c.effective_date DESC, c.created_at DESC
  `;
  for (const compensation of compensations) {
    map.set(
      compensation.employeeId,
      new Prisma.Decimal(compensation.baseSalary).toString(),
    );
  }
  return map;
}

export async function employeeDirectoryReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
  maskedFields?: string[];
}> {
  requirePermission(actor, "hris.employee.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const scopeDb = db as unknown as ScopeDb;
  const scopeIdentity = await resolveEmployeeScopeIdentity(actor, scopeDb);
  const scopeWhere = await employeeScopeWhere(actor, scopeDb, scopeIdentity);
  const { actorEmployeeId, directReportIds } = scopeIdentity;
  const isHr = can(actor, "hris.employee.update", {
    tenantId: actor.tenantId,
  });
  const searchScope = resolvePersonDirectorySearchScope(actor, {
    actorEmployeeId,
    directReportIds,
    isHr,
  });
  const and: Prisma.EmployeeWhereInput[] = [scopeWhere];
  const q = filterString(filters, "q");
  if (q) {
    and.push(personDirectorySearchWhere(searchScope, q));
  }
  const orgUnitId = filterString(filters, "orgUnitId");
  if (orgUnitId) {
    await assertOrgUnitFilter(db, actor, orgUnitId);
    and.push({ employment: { is: { orgUnitId } } });
  }
  const status = statusFilter(filterString(filters, "status"));
  if (status) {
    and.push({ status: status as (typeof EMPLOYMENT_STATUS_VALUES)[number] });
  }
  const employmentTypeId = filterString(filters, "employmentTypeId");
  if (employmentTypeId) {
    await assertEmploymentTypeFilter(db, actor, employmentTypeId);
    and.push({ employment: { is: { employmentTypeId } } });
  }

  const employeeCodeFilter = reportText(tableQuery, "employeeCode");
  if (employeeCodeFilter) {
    and.push({
      employeeCode: { contains: employeeCodeFilter, mode: "insensitive" },
    });
  }
  const personTextKeys = [
    "legalName",
    "preferredName",
    "personalEmail",
    "phone",
    "nik",
    "npwp",
    "bpjsKesehatanNo",
    "bpjsTkNo",
    "bankName",
    "bankAccountNumber",
    "bankAccountHolder",
  ] as const;
  for (const key of personTextKeys) {
    const value = reportText(tableQuery, key);
    if (value) {
      and.push({
        person: { [key]: { contains: value, mode: "insensitive" } },
      } as Prisma.EmployeeWhereInput);
    }
  }
  const orgUnitCodeFilter = reportText(tableQuery, "orgUnitCode");
  if (orgUnitCodeFilter) {
    and.push({
      employment: {
        is: {
          orgUnit: {
            code: { contains: orgUnitCodeFilter, mode: "insensitive" },
          },
        },
      },
    });
  }
  const orgUnitNameFilter = reportText(tableQuery, "orgUnitName");
  if (orgUnitNameFilter) {
    and.push({
      employment: {
        is: {
          orgUnit: {
            name: { contains: orgUnitNameFilter, mode: "insensitive" },
          },
        },
      },
    });
  }
  const positionTitleFilter = reportText(tableQuery, "positionTitle");
  if (positionTitleFilter) {
    and.push({
      employment: {
        is: {
          position: {
            title: { contains: positionTitleFilter, mode: "insensitive" },
          },
        },
      },
    });
  }
  const employmentTypeCodeFilter = reportText(tableQuery, "employmentTypeCode");
  if (employmentTypeCodeFilter) {
    and.push({
      employment: {
        is: {
          employmentType: {
            code: {
              contains: employmentTypeCodeFilter,
              mode: "insensitive",
            },
          },
        },
      },
    });
  }
  const tableStatuses = reportList(tableQuery, "status").filter((value) =>
    (EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(value),
  );
  if (tableStatuses.length > 0) {
    and.push({
      status: {
        in: tableStatuses as Array<(typeof EMPLOYMENT_STATUS_VALUES)[number]>,
      },
    });
  }
  const startDateRange = reportDateFilter(
    reportDateRange(tableQuery, "startDate"),
  );
  if (startDateRange) {
    and.push({ employment: { is: { startDate: startDateRange } } });
  }

  const where: Prisma.EmployeeWhereInput = { AND: and };
  const sort = reportSort(tableQuery);
  const sortDirection = sort?.direction === "asc" ? "asc" : "desc";
  let orderBy: Prisma.EmployeeOrderByWithRelationInput[] = [
    { employeeCode: "asc" },
    { id: "asc" },
  ];
  if (sort && sort.key !== "baseSalary") {
    let primary: Prisma.EmployeeOrderByWithRelationInput | null = null;
    switch (sort.key) {
      case "employeeCode":
        primary = { employeeCode: sortDirection };
        break;
      case "legalName":
        primary = { person: { legalName: sortDirection } };
        break;
      case "preferredName":
        primary = { person: { preferredName: sortDirection } };
        break;
      case "personalEmail":
        primary = { person: { personalEmail: sortDirection } };
        break;
      case "phone":
        primary = { person: { phone: sortDirection } };
        break;
      case "status":
        primary = { status: sortDirection };
        break;
      case "orgUnitCode":
        primary = { employment: { orgUnit: { code: sortDirection } } };
        break;
      case "orgUnitName":
        primary = { employment: { orgUnit: { name: sortDirection } } };
        break;
      case "positionTitle":
        primary = { employment: { position: { title: sortDirection } } };
        break;
      case "employmentTypeCode":
        primary = {
          employment: { employmentType: { code: sortDirection } },
        };
        break;
      case "startDate":
        primary = { employment: { startDate: sortDirection } };
        break;
      case "nik":
        primary = { person: { nik: sortDirection } };
        break;
      case "npwp":
        primary = { person: { npwp: sortDirection } };
        break;
      case "bpjsKesehatanNo":
        primary = { person: { bpjsKesehatanNo: sortDirection } };
        break;
      case "bpjsTkNo":
        primary = { person: { bpjsTkNo: sortDirection } };
        break;
      case "bankName":
        primary = { person: { bankName: sortDirection } };
        break;
      case "bankAccountNumber":
        primary = { person: { bankAccountNumber: sortDirection } };
        break;
      case "bankAccountHolder":
        primary = { person: { bankAccountHolder: sortDirection } };
        break;
      default:
        primary = null;
    }
    if (primary) orderBy = [primary, { id: sortDirection }];
  }

  const employeeSelect = {
    id: true,
    employeeCode: true,
    status: true,
    person: {
      select: {
        legalName: true,
        preferredName: true,
        personalEmail: true,
        phone: true,
        nik: true,
        npwp: true,
        bpjsKesehatanNo: true,
        bpjsTkNo: true,
        bankName: true,
        bankAccountNumber: true,
        bankAccountHolder: true,
      },
    },
    employment: {
      select: {
        orgUnitId: true,
        startDate: true,
        orgUnit: { select: { code: true, name: true } },
        position: { select: { title: true } },
        employmentType: { select: { id: true, code: true } },
      },
    },
  } satisfies Prisma.EmployeeSelect;
  type DirectoryEmployee = Prisma.EmployeeGetPayload<{
    select: typeof employeeSelect;
  }>;

  const now = new Date();
  const salaryVisible = can(actor, "hris.salary.view", {
    tenantId: actor.tenantId,
  });
  const salaryRange = salaryVisible
    ? reportNumberRange(tableQuery, "baseSalary")
    : undefined;
  const hasSalaryFilter =
    salaryRange?.min !== undefined || salaryRange?.max !== undefined;
  const hasSalaryControl =
    salaryVisible && (hasSalaryFilter || sort?.key === "baseSalary");
  let totalCount = 0;
  let employees: DirectoryEmployee[] = [];
  let salaryByEmployee = new Map<string, string>();
  if (hasSalaryControl) {
    const idRows = await db.employee.findMany({
      where,
      orderBy:
        sort?.key === "baseSalary"
          ? [{ employeeCode: "asc" }, { id: "asc" }]
          : orderBy,
      select: { id: true },
    });
    const allIds = idRows.map((row) => row.id);
    salaryByEmployee = await loadLatestSalaryMap(
      db,
      actor.tenantId,
      allIds,
      now,
    );
    let matchedIds = allIds.filter((id) => {
      if (!hasSalaryFilter) return true;
      const value = salaryByEmployee.get(id);
      if (value === undefined) return false;
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return false;
      if (salaryRange?.min !== undefined && numeric < salaryRange.min) {
        return false;
      }
      if (salaryRange?.max !== undefined && numeric > salaryRange.max) {
        return false;
      }
      return true;
    });
    if (sort?.key === "baseSalary") {
      const order = new Map(allIds.map((id, index) => [id, index]));
      const direction = sort.direction === "asc" ? 1 : -1;
      matchedIds = [...matchedIds].sort((left, right) => {
        const leftValue = Number(salaryByEmployee.get(left));
        const rightValue = Number(salaryByEmployee.get(right));
        const leftNull = !Number.isFinite(leftValue);
        const rightNull = !Number.isFinite(rightValue);
        if (leftNull || rightNull) {
          if (leftNull && rightNull) {
            return (order.get(left) ?? 0) - (order.get(right) ?? 0);
          }
          return leftNull ? 1 : -1;
        }
        if (leftValue !== rightValue) {
          return (leftValue - rightValue) * direction;
        }
        return (order.get(left) ?? 0) - (order.get(right) ?? 0);
      });
    }
    totalCount = matchedIds.length;
    const offset = page?.offset ?? 0;
    const limit = page?.limit ?? matchedIds.length;
    const pageIds = matchedIds.slice(offset, offset + limit);
    const pageRows =
      pageIds.length > 0
        ? await db.employee.findMany({
            where: { AND: [where, { id: { in: pageIds } }] },
            select: employeeSelect,
          })
        : [];
    const byId = new Map(pageRows.map((row) => [row.id, row]));
    employees = pageIds
      .map((id) => byId.get(id))
      .filter((row): row is DirectoryEmployee => Boolean(row));
  } else {
    const [count, rows] = await Promise.all([
      db.employee.count({ where }),
      db.employee.findMany({
        where,
        orderBy,
        ...(page ? { skip: page.offset, take: page.limit } : {}),
        select: employeeSelect,
      }),
    ]);
    totalCount = count;
    employees = rows;
    salaryByEmployee = salaryVisible
      ? await loadLatestSalaryMap(
          db,
          actor.tenantId,
          employees.map((employee) => employee.id),
          now,
        )
      : new Map();
  }

  const allMaskedFields = new Set<string>();
  const rows = employees.map((employee) => {
    const source: Record<string, unknown> = {
      legalName: employee.person.legalName,
      preferredName: employee.person.preferredName,
      personalEmail: employee.person.personalEmail,
      phone: employee.person.phone,
      nik: employee.person.nik,
      npwp: employee.person.npwp,
      bpjsKesehatanNo: employee.person.bpjsKesehatanNo,
      bpjsTkNo: employee.person.bpjsTkNo,
      bankName: employee.person.bankName,
      bankAccountNumber: employee.person.bankAccountNumber,
      bankAccountHolder: employee.person.bankAccountHolder,
      baseSalary: salaryByEmployee.get(employee.id) ?? null,
      employeeCode: employee.employeeCode,
      orgUnitId: employee.employment?.orgUnitId ?? null,
      status: employee.status,
    };
    const masked = maskPersonFields(source, actor, {
      subjectEmployeeId: employee.id,
      actorEmployeeId,
      isSelf: actorEmployeeId === employee.id,
      isHr,
      isManager: isPersonManagerForRow(searchScope, employee.id),
    });
    for (const field of masked.maskedFields) allMaskedFields.add(field);
    const data = masked.data as Record<string, unknown>;
    const administrativeVisible = !masked.maskedFields.includes("status");
    const administrative = (value: unknown) =>
      administrativeVisible ? (value ?? null) : null;
    if (!administrativeVisible) {
      for (const field of [
        "orgUnitId",
        "orgUnitCode",
        "orgUnitName",
        "positionTitle",
        "employmentTypeId",
        "employmentTypeCode",
        "startDate",
      ]) {
        allMaskedFields.add(field);
      }
    }
    return {
      employeeId: employee.id,
      employeeCode: data.employeeCode,
      legalName: data.legalName,
      preferredName: data.preferredName,
      personalEmail: data.personalEmail,
      phone: data.phone,
      status: data.status,
      orgUnitId: administrative(data.orgUnitId),
      orgUnitCode: administrative(employee.employment?.orgUnit?.code),
      orgUnitName: administrative(employee.employment?.orgUnit?.name),
      positionTitle: administrative(employee.employment?.position?.title),
      employmentTypeId: administrative(employee.employment?.employmentType?.id),
      employmentTypeCode: administrative(
        employee.employment?.employmentType?.code,
      ),
      startDate: administrative(dateOnly(employee.employment?.startDate)),
      nik: data.nik,
      npwp: data.npwp,
      bpjsKesehatanNo: data.bpjsKesehatanNo,
      bpjsTkNo: data.bpjsTkNo,
      bankName: data.bankName,
      bankAccountNumber: data.bankAccountNumber,
      bankAccountHolder: data.bankAccountHolder,
      baseSalary: data.baseSalary,
    };
  });
  return {
    rows,
    total: page ? totalCount : rows.length,
    asOf: now.toISOString(),
    maskedFields: [...allMaskedFields],
  };
}

export async function employeeHeadcountReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requirePermission(actor, "hris.report.view", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const scopeWhere = await employeeScopeWhere(actor, db as unknown as ScopeDb);
  const and: Prisma.EmployeeWhereInput[] = [scopeWhere];
  const orgUnitId = filterString(filters, "orgUnitId");
  if (orgUnitId) {
    await assertOrgUnitFilter(db, actor, orgUnitId);
    and.push({ employment: { is: { orgUnitId } } });
  }
  const employmentTypeId = filterString(filters, "employmentTypeId");
  if (employmentTypeId) {
    await assertEmploymentTypeFilter(db, actor, employmentTypeId);
    and.push({ employment: { is: { employmentTypeId } } });
  }
  const status = statusFilter(filterString(filters, "status"));
  if (status) {
    and.push({ status: status as (typeof EMPLOYMENT_STATUS_VALUES)[number] });
  }
  const tableStatuses = reportList(tableQuery, "status").filter((value) =>
    (EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(value),
  );
  if (tableStatuses.length > 0) {
    and.push({
      status: {
        in: tableStatuses as Array<(typeof EMPLOYMENT_STATUS_VALUES)[number]>,
      },
    });
  }
  if (!status && tableStatuses.length === 0) {
    and.push({ status: { notIn: ["TERMINATED", "ARCHIVED"] } });
  }
  const tableOrgUnitCode = reportText(tableQuery, "orgUnitCode");
  if (tableOrgUnitCode) {
    and.push({
      employment: {
        is: {
          orgUnit: {
            code: { contains: tableOrgUnitCode, mode: "insensitive" },
          },
        },
      },
    });
  }
  const tableOrgUnitName = reportText(tableQuery, "orgUnitName");
  if (tableOrgUnitName) {
    and.push({
      employment: {
        is: {
          orgUnit: {
            name: { contains: tableOrgUnitName, mode: "insensitive" },
          },
        },
      },
    });
  }
  const tableEmploymentTypeCode = reportText(tableQuery, "employmentTypeCode");
  if (tableEmploymentTypeCode) {
    and.push({
      employment: {
        is: {
          employmentType: {
            code: {
              contains: tableEmploymentTypeCode,
              mode: "insensitive",
            },
          },
        },
      },
    });
  }
  const employees = await db.employee.findMany({
    where: { AND: and },
    select: {
      id: true,
      status: true,
      employment: {
        select: {
          orgUnitId: true,
          employmentTypeId: true,
          startDate: true,
          endDate: true,
          orgUnit: { select: { code: true, name: true } },
          employmentType: { select: { code: true } },
        },
      },
    },
  });
  const months = monthList(filters);
  const now = new Date();
  const rows: Array<Record<string, unknown>> = [];
  for (const month of months) {
    const bounds = monthBounds(month);
    const groups = new Map<
      string,
      {
        orgUnitId: string | null;
        orgUnitCode: string | null;
        orgUnitName: string | null;
        status: string;
        employmentTypeId: string | null;
        employmentTypeCode: string | null;
        headcount: number;
      }
    >();
    for (const employee of employees) {
      const employment = employee.employment;
      if (employment) {
        if (employment.startDate.getTime() > bounds.end.getTime()) continue;
        if (
          employment.endDate &&
          employment.endDate.getTime() < bounds.start.getTime()
        ) {
          continue;
        }
      }
      const key = [
        employment?.orgUnitId ?? "",
        employee.status,
        employment?.employmentTypeId ?? "",
      ].join("|");
      const existing = groups.get(key);
      if (existing) {
        existing.headcount += 1;
      } else {
        groups.set(key, {
          orgUnitId: employment?.orgUnitId ?? null,
          orgUnitCode: employment?.orgUnit?.code ?? null,
          orgUnitName: employment?.orgUnit?.name ?? null,
          status: employee.status,
          employmentTypeId: employment?.employmentTypeId ?? null,
          employmentTypeCode: employment?.employmentType?.code ?? null,
          headcount: 1,
        });
      }
    }
    const monthLabel = `${bounds.start.getUTCFullYear()}-${String(
      bounds.start.getUTCMonth() + 1,
    ).padStart(2, "0")}`;
    for (const group of groups.values()) {
      rows.push({ month: monthLabel, ...group });
    }
  }
  rows.sort((left, right) => {
    const byMonth = String(left.month).localeCompare(String(right.month));
    if (byMonth !== 0) return byMonth;
    return String(left.orgUnitId ?? "").localeCompare(
      String(right.orgUnitId ?? ""),
    );
  });
  const filteredRows = applyReportRowQuery(rows, tableQuery, [
    { key: "month", type: "code" },
    { key: "orgUnitId", type: "code" },
    { key: "orgUnitCode", type: "code" },
    { key: "orgUnitName", type: "text" },
    { key: "status", type: "enum" },
    { key: "employmentTypeId", type: "code" },
    { key: "employmentTypeCode", type: "code" },
    { key: "headcount", type: "number" },
  ]);
  if (!page) {
    return {
      rows: filteredRows,
      total: filteredRows.length,
      asOf: now.toISOString(),
    };
  }
  const sliced = sliceReportPage(filteredRows, page);
  return { rows: sliced.rows, total: sliced.total, asOf: now.toISOString() };
}
