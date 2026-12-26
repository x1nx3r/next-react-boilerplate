import type {
  ExportFormat,
  ExportJobStatus,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { sanitizeFileName } from "@/lib/documents/documents";
import { getStorage, type StorageAdapter } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  can,
  PermissionError,
  requirePermission,
} from "@/lib/identity/authorize";
import { canViewGroup, maskPersonFields } from "@/lib/identity/mask";
import {
  employeeScopeWhere,
  getDirectReportEmployeeIds,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { requireExportPermissions } from "@/lib/reporting/export";
import {
  assertExportJobCompanyScope,
  stripRequestedCompanyScope,
  withRequestedCompanyScope,
} from "@/lib/reporting/export-scope";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, DomainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { toJsonValue } from "@/lib/platform/json";
import { employeeModuleError } from "@/lib/people/employee-errors";
import { EMPLOYMENT_STATUS_VALUES } from "@/lib/people/employee-schemas";
import { resolveRequesterActor } from "@/lib/people/import-actor";
import { serializeCsvRow } from "@/lib/people/import-csv";
import {
  isPersonManagerForRow,
  personDirectorySearchWhere,
  resolvePersonDirectorySearchScope,
  type PersonDirectorySearchScope,
} from "@/lib/people/report-queries";

export type ExportFormatValue = "CSV" | "XLSX" | "PDF";

export type EmployeeExportFilters = {
  q?: string;
  orgUnitId?: string;
  status?: string;
  employmentTypeId?: string;
  contractExpiringBefore?: string;
};

export type ExportJobSummary = {
  id: string;
  jobId: string;
  reportKey: string;
  format: ExportFormat;
  filters: Record<string, unknown>;
  status: ExportJobStatus;
  rowCount: number | null;
  artifactExpiresAt: Date | null;
  artifactReady: boolean;
  error: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
};

export type ExportDownload = {
  jobId: string;
  bytes: Uint8Array;
  fileName: string;
  contentType: string;
};

export type RequestEmployeeExportOptions = {
  idempotencyKey?: string;
  scopeKey?: string;
  tx?: Prisma.TransactionClient;
};

export type RunExportProcessJobOptions = {
  tx?: Prisma.TransactionClient;
  db?: PrismaClient;
  storage?: StorageAdapter;
  jobIds?: string[];
};

export type RunExportExpireJobOptions = RunExportProcessJobOptions;

export type ListExportJobsOptions = {
  limit?: number;
  cursor?: string;
  tx?: Prisma.TransactionClient;
};

export type DownloadExportJobOptions = {
  tx?: Prisma.TransactionClient;
  now?: Date;
  storage?: StorageAdapter;
};

type DbClient = PrismaClient | Prisma.TransactionClient;

const EMPLOYEE_DIRECTORY_REPORT_KEY = "employee.directory";
const EXPORT_REQUEST_SCOPE_KEY = "POST /api/v1/employees/exports";
const DEFAULT_EXPORT_RETENTION_HOURS = 24;
const EXPORT_CLAIM_LEASE_MS = 10 * 60 * 1000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const FILTER_KEYS = [
  "q",
  "orgUnitId",
  "status",
  "employmentTypeId",
  "contractExpiringBefore",
] as const;

function exportArtifactKey(tenantId: string, jobId: string): string {
  return `tenants/${tenantId}/exports/${jobId}.csv`;
}

function assertWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot request exports.",
    );
  }
}

function parseDateFilter(value: string): Date {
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
  throw domainError("VALIDATION_FAILED", {
    contractExpiringBefore: "validation.date",
  });
}

/** Whitelists directory filters; unknown keys are ignored. */
function normalizeEmployeeExportFilters(input: unknown): EmployeeExportFilters {
  if (input === undefined || input === null) return {};
  if (typeof input !== "object" || Array.isArray(input)) {
    throw domainError("VALIDATION_FAILED", {
      filters: "must_be_an_object",
    });
  }
  const source = input as Record<string, unknown>;
  const filters: EmployeeExportFilters = {};
  for (const key of FILTER_KEYS) {
    const value = source[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string") {
      throw domainError("VALIDATION_FAILED", { [key]: "must_be_a_string" });
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) continue;
    filters[key] = trimmed;
  }
  if (
    filters.status &&
    !(EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(filters.status)
  ) {
    throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
  }
  if (filters.contractExpiringBefore) {
    parseDateFilter(filters.contractExpiringBefore);
  }
  return filters;
}

function runWithTransaction<T>(
  db: DbClient,
  tx: Prisma.TransactionClient | undefined,
  fn: (client: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (tx) return fn(tx);
  return (db as PrismaClient).$transaction(fn);
}

/**
 * Requests an asynchronous `employee.directory` export for the actor. Only
 * CSV is rendered in this slice (XLSX/PDF binaries are a documented
 * deviation); other formats return EXPORT_FORMAT_UNSUPPORTED (422).
 */
export async function requestEmployeeExport(
  actor: ActorContext,
  filters: EmployeeExportFilters | Record<string, unknown> = {},
  format: ExportFormatValue | string = "CSV",
  options: RequestEmployeeExportOptions = {},
): Promise<string> {
  requirePermission(actor, "hris.bulk.export", {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertWritable(actor);
  const normalizedFormat =
    typeof format === "string" && format.trim().length > 0
      ? format.trim().toUpperCase()
      : "CSV";
  if (normalizedFormat !== "CSV") {
    throw employeeModuleError(
      "EXPORT_FORMAT_UNSUPPORTED",
      422,
      { format: "format_unsupported" },
      "Only CSV exports are supported.",
    );
  }
  const normalizedFilters = normalizeEmployeeExportFilters(filters);
  const rawKey = options.idempotencyKey;
  const key = rawKey !== undefined ? rawKey.trim() : undefined;
  if (rawKey !== undefined && !key) {
    throw domainError("VALIDATION_FAILED", {
      idempotencyKey: "must_not_be_empty",
    });
  }

  const run = async (tx: Prisma.TransactionClient): Promise<string> => {
    const job = await tx.reportExportJob.create({
      data: {
        tenantId: actor.tenantId,
        requestedBy: actor.userId,
        reportKey: EMPLOYEE_DIRECTORY_REPORT_KEY,
        format: "CSV",
        filters: toJsonValue(
          withRequestedCompanyScope(normalizedFilters, actor.companyIds),
        ),
        origin: "PEOPLE_EXPORT",
        status: "QUEUED",
      },
    });
    await writeAudit(tx, {
      ctx: actor,
      action: "EXPORT_REQUESTED",
      entityType: "ReportExportJob",
      entityId: job.id,
      after: {
        exportJobId: job.id,
        reportKey: EMPLOYEE_DIRECTORY_REPORT_KEY,
        format: "CSV",
        filters: normalizedFilters,
        rowCount: null,
      },
    });
    return job.id;
  };

  if (options.tx) return run(options.tx);
  if (key !== undefined) {
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: options.scopeKey ?? EXPORT_REQUEST_SCOPE_KEY,
        key,
        requestHash: hashRequest({
          reportKey: EMPLOYEE_DIRECTORY_REPORT_KEY,
          format: normalizedFormat,
          filters: normalizedFilters,
        }),
      },
      async (tx) => ({ status: 201, body: await run(tx) }),
    );
    return result.body;
  }
  return getPlatformPrisma().$transaction(run);
}

function toCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

function employeeExportWhere(
  scopeWhere: Prisma.EmployeeWhereInput,
  filters: EmployeeExportFilters,
  searchScope: PersonDirectorySearchScope,
): Prisma.EmployeeWhereInput {
  const and: Prisma.EmployeeWhereInput[] = [scopeWhere];
  if (filters.q) {
    and.push(personDirectorySearchWhere(searchScope, filters.q));
  }
  if (filters.orgUnitId) {
    and.push({ employment: { is: { orgUnitId: filters.orgUnitId } } });
  }
  if (filters.status) {
    and.push({
      status: filters.status as (typeof EMPLOYMENT_STATUS_VALUES)[number],
    });
  }
  if (filters.employmentTypeId) {
    and.push({
      employment: { is: { employmentTypeId: filters.employmentTypeId } },
    });
  }
  if (filters.contractExpiringBefore) {
    and.push({
      employment: {
        is: {
          contractEndDate: {
            not: null,
            lte: parseDateFilter(filters.contractExpiringBefore),
          },
        },
      },
    });
  }
  return { AND: and };
}

async function resolveRetentionHours(
  tenantId: string,
  tx?: Prisma.TransactionClient,
): Promise<number> {
  const configured = await getConfig<number>(
    tenantId,
    null,
    "DOCUMENTS",
    "export_retention_hours",
    tx,
  );
  return typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured > 0
    ? configured
    : DEFAULT_EXPORT_RETENTION_HOURS;
}

async function generateEmployeeDirectoryCsv(
  db: DbClient,
  tx: Prisma.TransactionClient | undefined,
  job: {
    id: string;
    tenantId: string;
    requestedBy: string;
    filters: Prisma.JsonValue;
  },
  now: Date,
): Promise<{
  bytes: Uint8Array;
  rowCount: number;
  expiresAt: Date;
  actor: ActorContext;
}> {
  const requestId = `req_export_${job.id}`;
  const actor = await resolveRequesterActor(db, {
    userId: job.requestedBy,
    tenantId: job.tenantId,
    requestId,
    now,
  });
  if (!actor || !can(actor, "hris.bulk.export", { tenantId: job.tenantId })) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Requester no longer has hris.bulk.export.",
    );
  }
  assertExportJobCompanyScope(actor, job);
  const filters = normalizeEmployeeExportFilters(
    stripRequestedCompanyScope(job.filters),
  );
  const scopeDb = db as unknown as ScopeDb;
  const scopeWhere = await employeeScopeWhere(actor, scopeDb);
  const [actorEmployeeId, directReportIds] = await Promise.all([
    resolveActorEmployeeId(actor, scopeDb),
    getDirectReportEmployeeIds(actor, scopeDb),
  ]);
  const isHr = can(actor, "hris.employee.update", {
    tenantId: actor.tenantId,
  });
  const searchScope = resolvePersonDirectorySearchScope(actor, {
    actorEmployeeId,
    directReportIds,
    isHr,
  });
  const employees = await db.employee.findMany({
    where: employeeExportWhere(scopeWhere, filters, searchScope),
    orderBy: [{ employeeCode: "asc" }, { id: "asc" }],
    select: {
      id: true,
      employeeCode: true,
      companyId: true,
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
          positionId: true,
          startDate: true,
          orgUnit: { select: { code: true, name: true } },
          position: { select: { title: true } },
          employmentType: { select: { code: true } },
        },
      },
    },
  });
  const statutoryVisible = canViewGroup(actor, "STATUTORY");
  const salaryVisible = canViewGroup(actor, "PAYROLL", { isSelf: false });
  const salaryByEmployee = new Map<string, string>();
  if (salaryVisible && employees.length > 0) {
    const compensations = await db.compensation.findMany({
      where: {
        employeeId: { in: employees.map((employee) => employee.id) },
        effectiveDate: { lte: now },
      },
      orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
      select: { employeeId: true, baseSalary: true },
    });
    for (const compensation of compensations) {
      if (!salaryByEmployee.has(compensation.employeeId)) {
        salaryByEmployee.set(
          compensation.employeeId,
          compensation.baseSalary.toString(),
        );
      }
    }
  }

  const columns = [
    "employeeCode",
    "legalName",
    "preferredName",
    "personalEmail",
    "phone",
    "status",
    "orgUnitCode",
    "orgUnitName",
    "positionTitle",
    "employmentTypeCode",
    "startDate",
  ];
  if (statutoryVisible) {
    columns.push(
      "nik",
      "npwp",
      "bpjsKesehatanNo",
      "bpjsTkNo",
      "bankName",
      "bankAccountNumber",
      "bankAccountHolder",
    );
  }
  if (salaryVisible) columns.push("baseSalary");

  const lines: string[] = [serializeCsvRow(columns)];
  const rows: string[] = [];
  for (const employee of employees) {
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
      employeeCode: employee.employeeCode,
      companyId: employee.companyId,
      orgUnitId: employee.employment?.orgUnitId ?? null,
      positionId: employee.employment?.positionId ?? null,
      status: employee.status,
      baseSalary: salaryByEmployee.get(employee.id) ?? null,
    };
    const masked = maskPersonFields(source, actor, {
      subjectEmployeeId: employee.id,
      actorEmployeeId,
      isHr,
      isSelf: actorEmployeeId === employee.id,
      isManager: isPersonManagerForRow(searchScope, employee.id),
    });
    const data = masked.data as Record<string, unknown>;
    // Employment summary cells belong to the ADMINISTRATIVE field group; when
    // maskPersonFields masks that group, do not bypass it with raw relations.
    const administrativeVisible = !masked.maskedFields.includes("status");
    const administrative = (value: unknown) =>
      administrativeVisible ? toCell(value) : "";
    const record: Record<string, string> = {
      employeeCode: toCell(data.employeeCode),
      legalName: toCell(data.legalName),
      preferredName: toCell(data.preferredName),
      personalEmail: toCell(data.personalEmail),
      phone: toCell(data.phone),
      status: toCell(data.status),
      orgUnitCode: administrative(employee.employment?.orgUnit?.code),
      orgUnitName: administrative(employee.employment?.orgUnit?.name),
      positionTitle: administrative(employee.employment?.position?.title),
      employmentTypeCode: administrative(
        employee.employment?.employmentType?.code,
      ),
      startDate: administrative(employee.employment?.startDate),
      nik: toCell(data.nik),
      npwp: toCell(data.npwp),
      bpjsKesehatanNo: toCell(data.bpjsKesehatanNo),
      bpjsTkNo: toCell(data.bpjsTkNo),
      bankName: toCell(data.bankName),
      bankAccountNumber: toCell(data.bankAccountNumber),
      bankAccountHolder: toCell(data.bankAccountHolder),
      baseSalary: toCell(data.baseSalary),
    };
    rows.push(serializeCsvRow(columns.map((column) => record[column] ?? "")));
  }
  const metadata = {
    report: EMPLOYEE_DIRECTORY_REPORT_KEY,
    exportJobId: job.id,
    generatedAt: now.toISOString(),
    rowCount: employees.length,
    filters,
  };
  lines.push(serializeCsvRow([`# ${JSON.stringify(metadata)}`]));
  lines.push(...rows);
  const content = `\uFEFF${lines.join("\n")}\n`;
  const bytes = new Uint8Array(Buffer.from(content, "utf8"));
  const retentionHours = await resolveRetentionHours(job.tenantId, tx);
  const expiresAt = new Date(now.getTime() + retentionHours * 60 * 60 * 1000);
  return { bytes, rowCount: employees.length, expiresAt, actor };
}

function errorCode(error: unknown): string {
  if (error instanceof DomainError) return error.code;
  if (error instanceof PermissionError) return error.code;
  if (
    error &&
    typeof error === "object" &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return "INTERNAL_ERROR";
}

async function processExportJob(
  db: DbClient,
  tx: Prisma.TransactionClient | undefined,
  storage: StorageAdapter,
  job: {
    id: string;
    tenantId: string;
    requestedBy: string;
    reportKey: string;
    format: ExportFormat;
    filters: Prisma.JsonValue;
  },
  now: Date,
): Promise<boolean | null> {
  const staleBefore = new Date(now.getTime() - EXPORT_CLAIM_LEASE_MS);
  const claimed = await db.reportExportJob.updateMany({
    where: {
      id: job.id,
      OR: [
        { status: "QUEUED" },
        { status: "RUNNING", updatedAt: { lte: staleBefore } },
      ],
    },
    data: {
      status: "RUNNING",
      startedAt: now,
      finishedAt: null,
      error: null,
      updatedAt: now,
    },
  });
  if (claimed.count === 0) return null;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const generated = await generateEmployeeDirectoryCsv(db, tx, job, now);
      const storageKey = exportArtifactKey(job.tenantId, job.id);
      await storage.put(storageKey, generated.bytes);
      await runWithTransaction(db, tx, async (client) => {
        await client.reportExportJob.update({
          where: { id: job.id },
          data: {
            status: "DONE",
            rowCount: generated.rowCount,
            artifactStorageKey: storageKey,
            artifactExpiresAt: generated.expiresAt,
            error: null,
            finishedAt: now,
          },
        });
        await writeAudit(client, {
          ctx: generated.actor,
          action: "EXPORT_COMPLETED",
          entityType: "ReportExportJob",
          entityId: job.id,
          after: {
            exportJobId: job.id,
            reportKey: job.reportKey,
            format: job.format,
            rowCount: generated.rowCount,
            artifactStorageKey: storageKey,
            artifactExpiresAt: generated.expiresAt.toISOString(),
          },
        });
      });
      return true;
    } catch (error) {
      lastError = error;
    }
  }
  const code = errorCode(lastError);
  await runWithTransaction(db, tx, async (client) => {
    await client.reportExportJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        error: code,
        finishedAt: now,
        artifactStorageKey: null,
        artifactExpiresAt: null,
      },
    });
  });
  return false;
}

function isLegacyPeopleExportJob(job: {
  origin?: string | null;
  filters: Prisma.JsonValue;
}): boolean {
  if (job.origin === "PEOPLE_EXPORT") return true;
  const filters =
    job.filters &&
    typeof job.filters === "object" &&
    !Array.isArray(job.filters)
      ? (job.filters as Record<string, unknown>)
      : {};
  return Object.prototype.hasOwnProperty.call(
    filters,
    "contractExpiringBefore",
  );
}
/**
 * `export.process` job: picks QUEUED employee directory exports, re-evaluates
 * the requester's current permissions and scope, applies field masking and
 * writes the CSV artifact. Failures are retried once before FAILED is stored.
 * REPORTING-origin jobs stay on the reporting processor.
 */
export async function runExportProcessJob(
  now: Date = new Date(),
  options: RunExportProcessJobOptions = {},
): Promise<{
  processed: number;
  done: number;
  failed: number;
  jobs: Array<{ jobId: string; status: ExportJobStatus }>;
}> {
  const db: DbClient = options.tx ?? options.db ?? getPlatformPrisma();
  const storage = options.storage ?? getStorage();
  const staleBefore = new Date(now.getTime() - EXPORT_CLAIM_LEASE_MS);
  const jobs = await db.reportExportJob.findMany({
    where: {
      reportKey: EMPLOYEE_DIRECTORY_REPORT_KEY,
      ...(options.jobIds && options.jobIds.length > 0
        ? { id: { in: options.jobIds } }
        : {}),
      OR: [
        { status: "QUEUED" },
        { status: "RUNNING", updatedAt: { lte: staleBefore } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 25,
    select: {
      id: true,
      tenantId: true,
      requestedBy: true,
      reportKey: true,
      format: true,
      filters: true,
      origin: true,
    },
  });
  const results: Array<{ jobId: string; status: ExportJobStatus }> = [];
  for (const job of jobs) {
    if (!isLegacyPeopleExportJob(job)) continue;
    const ok = await processExportJob(db, options.tx, storage, job, now);
    if (ok === null) continue;
    results.push({ jobId: job.id, status: ok ? "DONE" : "FAILED" });
  }
  return {
    processed: results.length,
    done: results.filter((item) => item.status === "DONE").length,
    failed: results.filter((item) => item.status === "FAILED").length,
    jobs: results,
  };
}

/**
 * `export.expire` job: deletes artifacts whose retention window has passed and
 * clears artifactStorageKey so the row no longer points at deleted bytes.
 */
export async function runExportExpireJob(
  now: Date = new Date(),
  options: RunExportExpireJobOptions = {},
): Promise<{ checked: number; cleared: number; failed: number }> {
  const db: DbClient = options.tx ?? options.db ?? getPlatformPrisma();
  const storage = options.storage ?? getStorage();
  const expired = await db.reportExportJob.findMany({
    where: {
      artifactExpiresAt: { not: null, lte: now },
      artifactStorageKey: { not: null },
    },
    select: { id: true, artifactStorageKey: true },
  });
  let cleared = 0;
  let failed = 0;
  for (const job of expired) {
    try {
      if (job.artifactStorageKey) {
        await storage.delete(job.artifactStorageKey);
      }
      await db.reportExportJob.update({
        where: { id: job.id },
        data: { artifactStorageKey: null },
      });
      cleared += 1;
    } catch {
      failed += 1;
    }
  }
  return { checked: expired.length, cleared, failed };
}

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
    // Allow a raw job id when passed directly.
  }
  if (/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return trimmed;
  throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
}

function summarizeExportJob(
  job: {
    id: string;
    reportKey: string;
    format: ExportFormat;
    filters: Prisma.JsonValue;
    status: ExportJobStatus;
    rowCount: number | null;
    artifactStorageKey: string | null;
    artifactExpiresAt: Date | null;
    error: string | null;
    createdAt: Date;
    startedAt: Date | null;
    finishedAt: Date | null;
  },
  now: Date,
): ExportJobSummary {
  const notExpired =
    job.artifactExpiresAt === null ||
    job.artifactExpiresAt.getTime() > now.getTime();
  return {
    id: job.id,
    jobId: job.id,
    reportKey: job.reportKey,
    format: job.format,
    filters: stripRequestedCompanyScope(job.filters),
    status: job.status,
    rowCount: job.rowCount,
    artifactExpiresAt: job.artifactExpiresAt,
    artifactReady:
      job.status === "DONE" &&
      typeof job.artifactStorageKey === "string" &&
      job.artifactStorageKey.length > 0 &&
      notExpired,
    error: job.error,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
  };
}

/** Lists the actor's own employee directory export jobs, newest first. */
export async function listExportJobs(
  actor: ActorContext,
  options: ListExportJobsOptions = {},
): Promise<{ data: ExportJobSummary[]; nextCursor: string | null }> {
  requirePermission(actor, "hris.bulk.export", {
    tenantId: actor?.tenantId ?? undefined,
  });
  const rawLimit = options.limit ?? DEFAULT_LIMIT;
  const numericLimit = Number(rawLimit);
  const limit = Number.isFinite(numericLimit)
    ? Math.min(Math.max(Math.trunc(numericLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const db: DbClient = options.tx ?? getPlatformPrisma();
  const cursorId = options.cursor ? decodeCursor(options.cursor) : null;
  const jobs = await db.reportExportJob.findMany({
    where: { tenantId: actor.tenantId, requestedBy: actor.userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    select: {
      id: true,
      reportKey: true,
      format: true,
      filters: true,
      status: true,
      rowCount: true,
      artifactStorageKey: true,
      artifactExpiresAt: true,
      error: true,
      createdAt: true,
      startedAt: true,
      finishedAt: true,
    },
  });
  const hasNext = jobs.length > limit;
  const page = hasNext ? jobs.slice(0, limit) : jobs;
  const now = new Date();
  return {
    data: page.map((job) => summarizeExportJob(job, now)),
    nextCursor:
      hasNext && page.length > 0
        ? encodeCursor(page[page.length - 1].id)
        : null,
  };
}

/**
 * Downloads a DONE export artifact owned by the actor. Expired artifacts are
 * EXPORT_EXPIRED (410); other users' jobs are FORBIDDEN_SCOPE and other
 * tenants are TENANT_SCOPE_VIOLATION. Every download is audited.
 */
export async function downloadExportJob(
  actor: ActorContext,
  jobId: string,
  options: DownloadExportJobOptions = {},
): Promise<ExportDownload> {
  requirePermission(actor, "hris.bulk.export", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (typeof jobId !== "string" || jobId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { jobId: "must_not_be_empty" });
  }
  const db: DbClient = options.tx ?? getPlatformPrisma();
  const storage = options.storage ?? getStorage();
  const now = options.now ?? new Date();
  const job = await db.reportExportJob.findUnique({ where: { id: jobId } });
  if (!job) throw domainError("NOT_FOUND");
  if (job.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (job.requestedBy !== actor.userId) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Export job belongs to another user.",
    );
  }
  assertExportJobCompanyScope(actor, job);
  if (job.origin !== "PEOPLE_EXPORT") {
    requireExportPermissions(actor, job.reportKey);
  }
  if (
    job.artifactExpiresAt &&
    job.artifactExpiresAt.getTime() <= now.getTime()
  ) {
    throw employeeModuleError(
      "EXPORT_EXPIRED",
      410,
      undefined,
      "Export artifact has expired.",
    );
  }
  if (!job.artifactStorageKey) {
    throw domainError(
      "NOT_FOUND",
      { export: "artifact_not_ready" },
      "Export artifact is not ready.",
    );
  }
  const bytes = await storage.get(job.artifactStorageKey);
  await runWithTransaction(db, options.tx, async (client) => {
    await writeAudit(client, {
      ctx: actor,
      action: "EXPORT_DOWNLOADED",
      entityType: "ReportExportJob",
      entityId: job.id,
      after: {
        exportJobId: job.id,
        reportKey: job.reportKey,
        format: job.format,
        rowCount: job.rowCount,
      },
    });
  });
  return {
    jobId: job.id,
    bytes: new Uint8Array(bytes),
    fileName: sanitizeFileName(`employee-directory-${job.id}.csv`),
    contentType: "text/csv; charset=utf-8",
  };
}
