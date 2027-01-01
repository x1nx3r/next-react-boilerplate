import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
  getOrgSubtreeIds,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  sliceReportPage,
  type ReportPageRequest,
} from "@/lib/reporting/pagination";
import {
  applyReportRowQuery,
  reportDateFilter,
  reportDateTimeRange,
  reportNumberRange,
  reportRangeFilter,
  reportSort,
  reportStringValues,
  reportText,
} from "@/lib/reporting/query";
import type { TableQueryState } from "@/lib/table/query";
type DbClient = Prisma.TransactionClient;
type FilterInput = Record<string, unknown>;
const GAP_STATUSES = ["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const;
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
async function scopeOrgUnitIds(
  orgUnitId: string | undefined,
  db: DbClient,
  actor?: ActorContext,
): Promise<string[] | undefined> {
  if (!orgUnitId) return undefined;
  if (actor) {
    const unit = await db.organizationUnit.findUnique({
      where: { id: orgUnitId },
      select: { tenantId: true, companyId: true },
    });
    if (unit) {
      if (unit.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
      if (!actor.companyIds.includes(unit.companyId)) {
        throw domainError("FORBIDDEN_SCOPE");
      }
    }
  }
  const ids = await getOrgSubtreeIds(orgUnitId, db as unknown as ScopeDb);
  if (ids.length === 0) return [];
  return ids;
}
async function assertCompetencyFilter(
  db: DbClient,
  actor: ActorContext,
  competencyId: string,
): Promise<void> {
  const competency = await db.competency.findUnique({
    where: { id: competencyId },
    select: { tenantId: true },
  });
  if (competency && competency.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
}
async function assertCycleScope(
  db: DbClient,
  actor: ActorContext,
  cycleId: string,
): Promise<void> {
  const cycle = await db.performanceCycle.findUnique({
    where: { id: cycleId },
    select: { id: true, tenantId: true, companyId: true },
  });
  if (!cycle) throw domainError("NOT_FOUND");
  if (cycle.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (!actor.companyIds.includes(cycle.companyId)) {
    throw domainError("FORBIDDEN_SCOPE");
  }
}
export async function performanceRatingDistributionReport(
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
  const cycleId = filterString(filters, "cycleId", "cycle");
  if (cycleId) await assertCycleScope(db, actor, cycleId);
  const companyId = filterString(filters, "companyId");
  if (companyId && !actor.companyIds.includes(companyId)) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  const orgUnitId = filterString(filters, "orgUnitId");
  const orgUnitIds = await scopeOrgUnitIds(orgUnitId, db, actor);
  const scopeWhere = await employeeScopeWhere(actor, db as unknown as ScopeDb);
  let employeeWhere: Prisma.EmployeeWhereInput = scopeWhere;
  if (orgUnitIds !== undefined) {
    employeeWhere = {
      AND: [
        scopeWhere,
        {
          employment: {
            is:
              orgUnitIds.length > 0
                ? { orgUnitId: { in: orgUnitIds } }
                : { orgUnitId: { in: [] } },
          },
        },
      ],
    };
  }
  if (companyId) {
    employeeWhere = {
      AND: [employeeWhere, { companyId }],
    };
  }
  const orgUnitCodeFilter = reportText(tableQuery, "orgUnitCode");
  if (orgUnitCodeFilter) {
    employeeWhere = {
      AND: [
        employeeWhere,
        {
          employment: {
            is: {
              orgUnit: {
                code: { contains: orgUnitCodeFilter, mode: "insensitive" },
              },
            },
          },
        },
      ],
    };
  }
  const orgUnitNameFilter = reportText(tableQuery, "orgUnitName");
  if (orgUnitNameFilter) {
    employeeWhere = {
      AND: [
        employeeWhere,
        {
          employment: {
            is: {
              orgUnit: {
                name: { contains: orgUnitNameFilter, mode: "insensitive" },
              },
            },
          },
        },
      ],
    };
  }
  const where: Prisma.PerformanceReviewWhereInput = {
    tenantId: actor.tenantId,
    employee: { is: employeeWhere },
  };
  if (cycleId) where.cycleId = cycleId;
  const cycleNameFilter = reportText(tableQuery, "cycleName");
  if (cycleNameFilter) {
    where.AND = [
      { cycle: { name: { contains: cycleNameFilter, mode: "insensitive" } } },
    ];
  }
  const cycleRead = can(actor, "hris.performance.cycle.read", {
    tenantId: actor.tenantId,
  });
  const groups = new Map<
    string,
    {
      cycleId: string;
      cycleName: string | null;
      orgUnitId: string | null;
      orgUnitCode: string | null;
      orgUnitName: string | null;
      rating: number | string | null;
      count: number;
    }
  >();
  const batchSize = 500;
  let cursor: string | undefined;
  for (;;) {
    const reviews = await db.performanceReview.findMany({
      where,
      select: {
        id: true,
        cycleId: true,
        calibratedRating: true,
        overallRating: true,
        cycle: { select: { id: true, name: true } },
        employee: {
          select: {
            employment: {
              select: {
                orgUnitId: true,
                orgUnit: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { id: "asc" },
      take: batchSize,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const review of reviews) {
      const ratingValue = review.calibratedRating ?? review.overallRating;
      const rating =
        ratingValue === null
          ? "UNRATED"
          : Number(ratingValue.toDecimalPlaces(2).toString());
      const orgUnit = review.employee.employment?.orgUnit ?? null;
      const orgUnitKey = review.employee.employment?.orgUnitId ?? "";
      const key = [
        review.cycleId,
        orgUnitKey,
        rating === null ? "" : String(rating),
      ].join("\u0000");
      const existing = groups.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        groups.set(key, {
          cycleId: review.cycleId,
          cycleName: review.cycle.name,
          orgUnitId: review.employee.employment?.orgUnitId ?? null,
          orgUnitCode: orgUnit?.code ?? null,
          orgUnitName: orgUnit?.name ?? null,
          rating: cycleRead ? rating : null,
          count: 1,
        });
      }
    }
    if (reviews.length < batchSize) break;
    cursor = reviews[reviews.length - 1]?.id;
    if (!cursor) break;
  }
  const rows = applyReportRowQuery(
    [...groups.values()].sort(
      (left, right) =>
        left.cycleId.localeCompare(right.cycleId) ||
        String(left.orgUnitId ?? "").localeCompare(
          String(right.orgUnitId ?? ""),
        ) ||
        String(left.rating ?? "").localeCompare(String(right.rating ?? "")),
    ),
    tableQuery,
    [
      { key: "cycleName", type: "text" },
      { key: "orgUnitCode", type: "code" },
      { key: "orgUnitName", type: "text" },
      { key: "rating", type: "number" },
      { key: "count", type: "number" },
    ],
  );
  if (!page) {
    return { rows, total: rows.length, asOf: new Date().toISOString() };
  }
  const sliced = sliceReportPage(rows, page);
  return {
    rows: sliced.rows,
    total: sliced.total,
    asOf: new Date().toISOString(),
  };
}
export async function performanceCompetencyGapReport(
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
  requirePermission(actor, "hris.competency.gap.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const employeeId = filterString(filters, "employeeId", "employee");
  if (employeeId) {
    const employee = await db.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, tenantId: true },
    });
    if (!employee) throw domainError("NOT_FOUND");
    if (employee.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    await assertEmployeeInScope(actor, employeeId, db as unknown as ScopeDb);
  }
  const cycleId = filterString(filters, "cycleId", "cycle");
  if (cycleId) await assertCycleScope(db, actor, cycleId);
  const competencyId = filterString(filters, "competencyId");
  if (competencyId) await assertCompetencyFilter(db, actor, competencyId);
  const statusRaw = filterString(filters, "status");
  let status: (typeof GAP_STATUSES)[number] | undefined;
  if (statusRaw) {
    if (!(GAP_STATUSES as readonly string[]).includes(statusRaw)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    status = statusRaw as (typeof GAP_STATUSES)[number];
  }
  const orgUnitId = filterString(filters, "orgUnitId");
  const orgUnitIds = await scopeOrgUnitIds(orgUnitId, db, actor);
  const scopeWhere = await employeeScopeWhere(actor, db as unknown as ScopeDb);
  const employeeWhere: Prisma.EmployeeWhereInput = employeeId
    ? { id: employeeId }
    : {
        AND: [
          scopeWhere,
          ...(orgUnitIds !== undefined
            ? [
                {
                  employment: {
                    is:
                      orgUnitIds.length > 0
                        ? { orgUnitId: { in: orgUnitIds } }
                        : { orgUnitId: { in: [] } },
                  },
                } as Prisma.EmployeeWhereInput,
              ]
            : []),
        ],
      };
  const where: Prisma.CompetencyGapWhereInput = {
    tenantId: actor.tenantId,
    employee: { is: employeeWhere },
  };
  if (cycleId) where.cycleId = cycleId;
  if (competencyId) where.competencyId = competencyId;
  if (status) where.status = status;
  const extra: Prisma.CompetencyGapWhereInput[] = [];
  const employeeCodeFilter = reportText(tableQuery, "employeeCode");
  if (employeeCodeFilter) {
    extra.push({
      employee: {
        is: {
          employeeCode: { contains: employeeCodeFilter, mode: "insensitive" },
        },
      },
    });
  }
  const employeeNameFilter = reportText(tableQuery, "employeeName");
  if (employeeNameFilter) {
    extra.push({
      employee: {
        is: {
          person: {
            OR: [
              {
                preferredName: {
                  contains: employeeNameFilter,
                  mode: "insensitive",
                },
              },
              {
                legalName: {
                  contains: employeeNameFilter,
                  mode: "insensitive",
                },
              },
            ],
          },
        },
      },
    });
  }
  const orgUnitCodeFilter = reportText(tableQuery, "orgUnitCode");
  if (orgUnitCodeFilter) {
    extra.push({
      employee: {
        is: {
          employment: {
            is: {
              orgUnit: {
                code: { contains: orgUnitCodeFilter, mode: "insensitive" },
              },
            },
          },
        },
      },
    });
  }
  const orgUnitNameFilter = reportText(tableQuery, "orgUnitName");
  if (orgUnitNameFilter) {
    extra.push({
      employee: {
        is: {
          employment: {
            is: {
              orgUnit: {
                name: { contains: orgUnitNameFilter, mode: "insensitive" },
              },
            },
          },
        },
      },
    });
  }
  const competencyCodeFilter = reportText(tableQuery, "competencyCode");
  if (competencyCodeFilter) {
    extra.push({
      competency: {
        is: {
          code: { contains: competencyCodeFilter, mode: "insensitive" },
        },
      },
    });
  }
  const competencyNameFilter = reportText(tableQuery, "competencyName");
  if (competencyNameFilter) {
    extra.push({
      competency: {
        is: {
          name: { contains: competencyNameFilter, mode: "insensitive" },
        },
      },
    });
  }
  const expectedRange = reportRangeFilter(
    reportNumberRange(tableQuery, "expectedLevel"),
  );
  if (expectedRange) extra.push({ expectedLevel: expectedRange });
  const currentRange = reportRangeFilter(
    reportNumberRange(tableQuery, "currentLevel"),
  );
  if (currentRange) extra.push({ currentLevel: currentRange });
  const gapRange = reportRangeFilter(reportNumberRange(tableQuery, "gap"));
  if (gapRange) extra.push({ gap: gapRange });
  const tableStatuses = reportStringValues(tableQuery, "status").filter(
    (value) => (GAP_STATUSES as readonly string[]).includes(value),
  );
  if (tableStatuses.length > 0) {
    extra.push({
      status: {
        in: tableStatuses as Array<(typeof GAP_STATUSES)[number]>,
      },
    });
  }
  const computedRange = reportDateFilter(
    reportDateTimeRange(tableQuery, "computedAt"),
  );
  if (computedRange) extra.push({ computedAt: computedRange });
  if (extra.length > 0) {
    const existing = Array.isArray(where.AND)
      ? where.AND
      : where.AND
        ? [where.AND]
        : [];
    where.AND = [...existing, ...extra];
  }
  const sort = reportSort(tableQuery);
  const direction = sort?.direction === "asc" ? "asc" : "desc";
  let orderBy: Prisma.CompetencyGapOrderByWithRelationInput[] = [{ id: "asc" }];
  if (sort) {
    let primary: Prisma.CompetencyGapOrderByWithRelationInput | null = null;
    switch (sort.key) {
      case "employeeCode":
        primary = { employee: { employeeCode: direction } };
        break;
      case "employeeName":
        primary = { employee: { person: { legalName: direction } } };
        break;
      case "orgUnitCode":
        primary = {
          employee: { employment: { orgUnit: { code: direction } } },
        };
        break;
      case "orgUnitName":
        primary = {
          employee: { employment: { orgUnit: { name: direction } } },
        };
        break;
      case "competencyCode":
        primary = { competency: { code: direction } };
        break;
      case "competencyName":
        primary = { competency: { name: direction } };
        break;
      case "expectedLevel":
        primary = { expectedLevel: direction };
        break;
      case "currentLevel":
        primary = { currentLevel: direction };
        break;
      case "gap":
        primary = { gap: direction };
        break;
      case "status":
        primary = { status: direction };
        break;
      case "computedAt":
        primary = { computedAt: direction };
        break;
      default:
        primary = null;
    }
    if (primary) orderBy = [primary, { id: direction }];
  }
  const [total, gaps] = await Promise.all([
    page ? db.competencyGap.count({ where }) : Promise.resolve(0),
    db.competencyGap.findMany({
      where,
      include: {
        employee: {
          select: {
            employeeCode: true,
            person: { select: { legalName: true, preferredName: true } },
            employment: {
              select: {
                orgUnitId: true,
                orgUnit: { select: { code: true, name: true } },
              },
            },
          },
        },
        competency: { select: { code: true, name: true } },
      },
      orderBy,
      ...(page ? { skip: page.offset, take: page.limit } : {}),
    }),
  ]);
  const rows = gaps.map((gap) => ({
    gapId: gap.id,
    employeeId: gap.employeeId,
    employeeCode: gap.employee.employeeCode,
    employeeName:
      gap.employee.person.preferredName ?? gap.employee.person.legalName,
    orgUnitId: gap.employee.employment?.orgUnitId ?? null,
    orgUnitCode: gap.employee.employment?.orgUnit?.code ?? null,
    orgUnitName: gap.employee.employment?.orgUnit?.name ?? null,
    cycleId: gap.cycleId,
    competencyId: gap.competencyId,
    competencyCode: gap.competency.code,
    competencyName: gap.competency.name,
    expectedLevel: gap.expectedLevel,
    currentLevel: gap.currentLevel,
    gap: gap.gap,
    status: gap.status,
    computedAt: gap.computedAt.toISOString(),
  }));
  return {
    rows,
    total: page ? total : rows.length,
    asOf: new Date().toISOString(),
  };
}
