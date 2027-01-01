import { XLSX_CONTENT_TYPE } from "@/lib/export/xlsx";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { sanitizeFileName } from "@/lib/documents/documents";
import { getStorage, type StorageAdapter } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  can,
  requirePermission,
  PermissionError,
} from "@/lib/identity/authorize";
import {
  listUserIdsInActorScope,
  resolveReportCompanyHeader,
} from "@/lib/identity/report-queries";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, DomainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { resolveRequesterActor } from "@/lib/people/import-actor";
import { getReportDefinition } from "@/lib/reporting/catalog";
import {
  EXPORT_DOWNLOAD_TOKEN_TTL_SECONDS,
  signExportDownloadToken,
  verifyExportDownloadToken,
} from "@/lib/reporting/download";
import {
  normalizeReportFilters,
  parseReportFormat,
} from "@/lib/reporting/filters";
import {
  assertExportJobCompanyScope,
  stripRequestedCompanyScope,
  withRequestedCompanyScope,
} from "@/lib/reporting/export-scope";
import {
  runReportingMutation,
  type ReportingMutationOptions,
} from "@/lib/reporting/mutation";
import {
  canViewReport,
  runReport,
  runReportAllRows,
} from "@/lib/reporting/queries";
import { renderArtifactForFormat } from "@/lib/reporting/render";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";
type DbClient = PrismaClient | Prisma.TransactionClient;
type FilterInput = Record<string, unknown>;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = TABLE_PAGE_SIZE_MAX;
const DEFAULT_EXPORT_RETENTION_HOURS = 24;
const EXPORT_CLAIM_LEASE_MS = 10 * 60 * 1000;
export type ExportJobSummary = {
  id: string;
  jobId: string;
  reportKey: string;
  format: string;
  filters: FilterInput;
  status: string;
  rowCount: number | null;
  artifactExpiresAt: string | null;
  artifactReady: boolean;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};
export type RequestExportInput = {
  reportKey: string;
  format?: string;
  filters?: unknown;
  clientRequestId?: string;
  idempotencyKey?: string;
};
export type ExportListFilters = {
  reportKeys?: string[];
  formats?: string[];
  statuses?: string[];
  rowCountMin?: number;
  rowCountMax?: number;
  createdAtFrom?: string;
  createdAtTo?: string;
  expiresAtFrom?: string;
  expiresAtTo?: string;
};
export type ExportListSort = {
  key:
    "reportKey" | "format" | "status" | "rowCount" | "createdAt" | "expiresAt";
  direction: "asc" | "desc";
};
function parseExportDateBound(value: string, endOfDay: boolean): Date {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(
      `${trimmed}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`,
    );
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", { date: "invalid_date" });
  }
  return parsed;
}
export type RequestExportOptions = ReportingMutationOptions & {
  now?: Date;
};
export type ExportProcessOptions = {
  tx?: Prisma.TransactionClient;
  db?: PrismaClient;
  storage?: StorageAdapter;
};
export type ExportExpireOptions = ExportProcessOptions;
export type DownloadExportOptions = {
  tx?: Prisma.TransactionClient;
  now?: Date;
};
function assertWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot request exports.",
    );
  }
}
function filterSummaryForAudit(filters: FilterInput): FilterInput {
  const summary: FilterInput = {};
  for (const key of Object.keys(filters).sort()) {
    if (key === "q") {
      summary[key] = "[REDACTED]";
      continue;
    }
    const value = filters[key];
    if (value === undefined || value === null) continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      summary[key] = value;
    }
  }
  return summary;
}
function exportArtifactKey(
  tenantId: string,
  jobId: string,
  extension: "xlsx" | "html",
): string {
  return `tenants/${tenantId}/exports/${jobId}.${extension}`;
}
function runWithTransaction<T>(
  db: DbClient,
  tx: Prisma.TransactionClient | undefined,
  fn: (client: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (tx) return fn(tx);
  return (db as PrismaClient).$transaction(fn);
}
function resolveRetentionHours(
  tenantId: string,
  tx?: Prisma.TransactionClient,
): Promise<number> {
  return getConfig<number>(
    tenantId,
    null,
    "DOCUMENTS",
    "export_retention_hours",
    tx,
  ).then((configured) =>
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured > 0
      ? configured
      : DEFAULT_EXPORT_RETENTION_HOURS,
  );
}
export function requireExportPermissions(
  actor: ActorContext,
  reportKey: string,
): void {
  const definition = getReportDefinition(reportKey);
  if (!definition) throw domainError("REPORT_NOT_FOUND");
  requirePermission(actor, "hris.report.export", {
    tenantId: actor.tenantId,
  });
  if (!canViewReport(actor, definition)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      `Missing permission: ${definition.permission}`,
    );
  }
  if (definition.sensitive || definition.exportPermission === "hris.export") {
    requirePermission(actor, "hris.export", {
      tenantId: actor.tenantId,
    });
  }
}
function summarizeJob(
  job: {
    id: string;
    reportKey: string;
    format: string;
    filters: Prisma.JsonValue;
    status: string;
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
    artifactExpiresAt: job.artifactExpiresAt
      ? job.artifactExpiresAt.toISOString()
      : null,
    artifactReady:
      job.status === "DONE" &&
      typeof job.artifactStorageKey === "string" &&
      job.artifactStorageKey.length > 0 &&
      notExpired,
    error: job.error,
    createdAt: job.createdAt.toISOString(),
    startedAt: job.startedAt ? job.startedAt.toISOString() : null,
    finishedAt: job.finishedAt ? job.finishedAt.toISOString() : null,
  };
}
/**
 * Validates permission, scope and filters, inserts a QUEUED ReportExportJob
 * and audits EXPORT_REQUESTED with a redacted filter summary. Requires an
 * idempotency key (header/body route, or `idempotencyKey`/`clientRequestId`).
 */
export async function requestExport(
  actor: ActorContext,
  input: RequestExportInput,
  options: RequestExportOptions = {},
): Promise<ExportJobSummary> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  assertWritable(actor);
  const reportKey =
    typeof input?.reportKey === "string" ? input.reportKey.trim() : "";
  if (reportKey.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      reportKey: "must_not_be_empty",
    });
  }
  const definition = getReportDefinition(reportKey);
  if (!definition) throw domainError("REPORT_NOT_FOUND");
  requireExportPermissions(actor, reportKey);
  const format = parseReportFormat(input.format);
  const normalizedFilters = normalizeReportFilters(definition, input.filters);
  const idempotencyKey =
    options.idempotencyKey ?? input.idempotencyKey ?? input.clientRequestId;
  const mutationOptions: ReportingMutationOptions = {
    ...options,
    idempotencyKey,
  };
  const payload = {
    reportKey,
    format,
    filters: normalizedFilters,
  };
  const run = async (
    tx: Prisma.TransactionClient,
  ): Promise<ExportJobSummary> => {
    // Re-validate filter scope (explicit out-of-scope ids throw) before
    // queueing. Read one page only so validation does not duplicate the full
    // report work the background job will perform.
    await runReport(actor, reportKey, normalizedFilters, {
      tx,
      pagination: { limit: 1, offset: 0 },
    });
    const now = options.now ?? new Date();
    const job = await tx.reportExportJob.create({
      data: {
        tenantId: actor.tenantId,
        requestedBy: actor.userId,
        reportKey,
        format,
        filters: toJsonValue(
          withRequestedCompanyScope(normalizedFilters, actor.companyIds),
        ),
        origin: "REPORTING",
        status: "QUEUED",
      },
    });
    const filterSummary = filterSummaryForAudit(normalizedFilters);
    await writeAudit(tx, {
      ctx: actor,
      action: "EXPORT_REQUESTED",
      entityType: "ReportExportJob",
      entityId: job.id,
      after: {
        exportJobId: job.id,
        reportKey,
        format,
        filters: filterSummary,
        filterSummary,
        status: "QUEUED",
      },
      sensitive: definition.sensitive ?? false,
    });
    return summarizeJob(job, now);
  };
  const result = await runReportingMutation(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    "POST /api/v1/exports",
    payload,
    mutationOptions,
    run,
    201,
  );
  return result;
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
    // fall through to raw-id validation
  }
  if (/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return trimmed;
  throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
}
export async function listExports(
  actor: ActorContext,
  options: {
    limit?: number;
    cursor?: string;
    tx?: Prisma.TransactionClient;
    filters?: ExportListFilters;
    sort?: ExportListSort;
  } = {},
): Promise<{ data: ExportJobSummary[]; nextCursor: string | null }> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  const isAuditAdmin = can(actor, "hris.audit.read", {
    tenantId: actor.tenantId,
  });
  const canExport = can(actor, "hris.report.export", {
    tenantId: actor.tenantId,
  });
  if (!canExport && !isAuditAdmin) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission: hris.report.export",
    );
  }
  const rawLimit = Number(options.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const db = options.tx ?? getPlatformPrisma();
  const cursorId = options.cursor ? decodeCursor(options.cursor) : null;
  let requestedByFilter: string[] | null = [actor.userId];
  if (isAuditAdmin) {
    const scopedIds = await listUserIdsInActorScope(actor, options.tx);
    if (scopedIds === null) requestedByFilter = null;
    else {
      const ids = new Set(scopedIds);
      ids.add(actor.userId);
      requestedByFilter = [...ids];
    }
  }
  const now = new Date();
  const filters = options.filters ?? {};
  const where: Prisma.ReportExportJobWhereInput = {
    tenantId: actor.tenantId,
    ...(requestedByFilter ? { requestedBy: { in: requestedByFilter } } : {}),
  };
  const reportKeys = (filters.reportKeys ?? []).filter((key) => key.trim());
  if (reportKeys.length > 0) where.reportKey = { in: reportKeys };
  const formats = (filters.formats ?? []).filter(
    (format) => format === "XLSX" || format === "HTML",
  );
  if (formats.length > 0) {
    where.format = { in: formats as Array<"XLSX" | "HTML"> };
  }
  const statuses = (filters.statuses ?? []).filter((status) =>
    ["QUEUED", "RUNNING", "DONE", "FAILED", "EXPIRED"].includes(status),
  );
  if (statuses.length > 0) {
    where.OR = statuses.map((status) => {
      if (status === "EXPIRED") {
        return { status: "DONE" as const, artifactExpiresAt: { lte: now } };
      }
      if (status === "DONE") {
        return {
          status: "DONE" as const,
          OR: [{ artifactExpiresAt: null }, { artifactExpiresAt: { gt: now } }],
        };
      }
      return { status: status as "QUEUED" | "RUNNING" | "FAILED" };
    });
  }
  if (filters.rowCountMin !== undefined || filters.rowCountMax !== undefined) {
    where.rowCount = {
      ...(filters.rowCountMin !== undefined
        ? { gte: filters.rowCountMin }
        : {}),
      ...(filters.rowCountMax !== undefined
        ? { lte: filters.rowCountMax }
        : {}),
    };
  }
  if (filters.createdAtFrom || filters.createdAtTo) {
    where.createdAt = {
      ...(filters.createdAtFrom
        ? { gte: parseExportDateBound(filters.createdAtFrom, false) }
        : {}),
      ...(filters.createdAtTo
        ? { lte: parseExportDateBound(filters.createdAtTo, true) }
        : {}),
    };
  }
  if (filters.expiresAtFrom || filters.expiresAtTo) {
    where.artifactExpiresAt = {
      ...(filters.expiresAtFrom
        ? { gte: parseExportDateBound(filters.expiresAtFrom, false) }
        : {}),
      ...(filters.expiresAtTo
        ? { lte: parseExportDateBound(filters.expiresAtTo, true) }
        : {}),
    };
  }
  const direction = options.sort?.direction === "asc" ? "asc" : "desc";
  let orderBy: Prisma.ReportExportJobOrderByWithRelationInput[];
  switch (options.sort?.key) {
    case "reportKey":
      orderBy = [{ reportKey: direction }, { id: direction }];
      break;
    case "format":
      orderBy = [{ format: direction }, { id: direction }];
      break;
    case "status":
      orderBy = [{ status: direction }, { id: direction }];
      break;
    case "rowCount":
      orderBy = [{ rowCount: direction }, { id: direction }];
      break;
    case "createdAt":
      orderBy = [{ createdAt: direction }, { id: direction }];
      break;
    case "expiresAt":
      orderBy = [{ artifactExpiresAt: direction }, { id: direction }];
      break;
    default:
      orderBy = [{ createdAt: "desc" }, { id: "desc" }];
  }
  const jobs = await db.reportExportJob.findMany({
    where,
    orderBy,
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = jobs.length > limit;
  const page = hasNext ? jobs.slice(0, limit) : jobs;
  return {
    data: page.map((job) => summarizeJob(job, now)),
    nextCursor:
      hasNext && page.length > 0
        ? encodeCursor(page[page.length - 1].id)
        : null,
  };
}
async function assertJobAccess(
  actor: ActorContext,
  job: {
    tenantId: string;
    requestedBy: string;
    reportKey: string;
    origin: string;
    filters?: Prisma.JsonValue | FilterInput;
  },
  db: DbClient,
): Promise<void> {
  assertExportJobCompanyScope(actor, job);
  if (job.requestedBy === actor.userId) {
    // Re-check the requester's present permissions so a revoked role or
    // narrowed field/export grant cannot keep using a previously issued job
    // or signed download token.
    if (job.origin === "PEOPLE_EXPORT") {
      requirePermission(actor, "hris.bulk.export", {
        tenantId: actor.tenantId,
      });
    } else {
      requireExportPermissions(actor, job.reportKey);
    }
    return;
  }
  const isAuditAdmin = can(actor, "hris.audit.read", {
    tenantId: job.tenantId,
  });
  if (!isAuditAdmin) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Export job belongs to another user.",
    );
  }
  const scopedIds = await listUserIdsInActorScope(
    actor,
    db as Prisma.TransactionClient,
  );
  if (scopedIds !== null && !scopedIds.includes(job.requestedBy)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Export job requester is outside the actor's company scope.",
    );
  }
}
async function loadAuthorizedJob(
  actor: ActorContext,
  jobId: string,
  db: DbClient,
): Promise<{
  id: string;
  tenantId: string;
  requestedBy: string;
  reportKey: string;
  origin: string;
  format: string;
  filters: Prisma.JsonValue;
  status: string;
  rowCount: number | null;
  artifactStorageKey: string | null;
  artifactExpiresAt: Date | null;
  error: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
}> {
  if (typeof jobId !== "string" || jobId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { jobId: "must_not_be_empty" });
  }
  const job = await db.reportExportJob.findUnique({
    where: { id: jobId.trim() },
  });
  if (!job) throw domainError("NOT_FOUND");
  if (job.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  await assertJobAccess(actor, job, db);
  return job;
}
export async function getExportJob(
  actor: ActorContext,
  jobId: string,
  options: { tx?: Prisma.TransactionClient; now?: Date } = {},
): Promise<ExportJobSummary> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  const db = options.tx ?? getPlatformPrisma();
  const job = await loadAuthorizedJob(actor, jobId, db);
  return summarizeJob(job, options.now ?? new Date());
}
export async function createExportDownloadToken(
  actor: ActorContext,
  jobId: string,
  options: DownloadExportOptions = {},
): Promise<{ url: string; expiresAt: string }> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  const db = options.tx ?? getPlatformPrisma();
  const now = options.now ?? new Date();
  const job = await loadAuthorizedJob(actor, jobId, db);
  if (
    job.artifactExpiresAt &&
    job.artifactExpiresAt.getTime() <= now.getTime()
  ) {
    throw domainError("EXPORT_EXPIRED");
  }
  if (job.status !== "DONE" || !job.artifactStorageKey) {
    throw domainError(
      "NOT_FOUND",
      { export: "artifact_not_ready" },
      "Export artifact is not ready.",
    );
  }
  const expiresAt = new Date(
    now.getTime() + EXPORT_DOWNLOAD_TOKEN_TTL_SECONDS * 1000,
  ).toISOString();
  const token = signExportDownloadToken({
    type: "export",
    exportJobId: job.id,
    userId: actor.userId,
    tenantId: job.tenantId,
    expiresAt,
  });
  return { url: `/api/v1/files/${token}`, expiresAt };
}
export type AuthorizedExportDownload = {
  job: {
    id: string;
    tenantId: string;
    requestedBy: string;
    reportKey: string;
    format: string;
    rowCount: number | null;
    artifactStorageKey: string;
    artifactExpiresAt: Date | null;
    origin: string;
    filters: Prisma.JsonValue;
  };
  actor: ActorContext;
  db: DbClient;
  tx?: Prisma.TransactionClient;
  now: Date;
  definition: ReturnType<typeof getReportDefinition>;
};
/**
 * Verifies a signed export download token and authorizes the job for the
 * token principal (HMAC/shape/expiry, job binding, tenant, current permissions
 * and current company scope). Call this before any rate-limit bucket so an
 * invalid or out-of-scope token cannot consume a legitimate token's bucket.
 */
export async function authorizeExportDownloadToken(
  token: string,
  options: {
    now?: Date;
    tx?: Prisma.TransactionClient;
    expectedJobId?: string;
  } = {},
): Promise<AuthorizedExportDownload> {
  const now = options.now ?? new Date();
  const payload = verifyExportDownloadToken(token, now);
  const expectedJobId = options.expectedJobId?.trim();
  if (expectedJobId && payload.exportJobId !== expectedJobId) {
    throw domainError("NOT_FOUND");
  }
  const db = options.tx ?? getPlatformPrisma();
  const job = await db.reportExportJob.findUnique({
    where: { id: payload.exportJobId },
  });
  if (!job) throw domainError("NOT_FOUND");
  if (job.tenantId !== payload.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  const actor = await resolveRequesterActor(db as PrismaClient, {
    userId: payload.userId,
    tenantId: payload.tenantId,
    requestId: `export_download_${job.id}`,
    now,
  });
  if (!actor) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Export token principal is not active.",
    );
  }
  await assertJobAccess(actor, job, db);
  if (
    job.artifactExpiresAt &&
    job.artifactExpiresAt.getTime() <= now.getTime()
  ) {
    throw domainError("EXPORT_EXPIRED");
  }
  if (!job.artifactStorageKey) {
    throw domainError(
      "NOT_FOUND",
      { export: "artifact_not_ready" },
      "Export artifact is not ready.",
    );
  }
  return {
    job: {
      id: job.id,
      tenantId: job.tenantId,
      requestedBy: job.requestedBy,
      reportKey: job.reportKey,
      format: job.format,
      rowCount: job.rowCount,
      artifactStorageKey: job.artifactStorageKey,
      artifactExpiresAt: job.artifactExpiresAt,
      origin: job.origin,
      filters: job.filters,
    },
    actor,
    db,
    tx: options.tx,
    now,
    definition: getReportDefinition(job.reportKey),
  };
}
/** Reads the artifact bytes after authorization and writes the download audit. */
export async function completeAuthorizedExportDownload(
  authorized: AuthorizedExportDownload,
  options: { storage?: StorageAdapter } = {},
): Promise<{
  jobId: string;
  bytes: Uint8Array;
  fileName: string;
  contentType: string;
}> {
  const storage = options.storage ?? getStorage();
  const job = authorized.job;
  const bytes = await storage.get(job.artifactStorageKey);
  const extension = job.format === "HTML" ? "html" : "xlsx";
  const safeReportKey = job.reportKey.replace(/[^a-zA-Z0-9._-]/g, "-");
  const contentType =
    extension === "html" ? "text/html; charset=utf-8" : XLSX_CONTENT_TYPE;
  await runWithTransaction(authorized.db, authorized.tx, async (tx) => {
    await writeExportDownloadedAudit(
      tx,
      authorized.actor,
      job,
      authorized.definition?.sensitive ?? false,
    );
  });
  return {
    jobId: job.id,
    bytes: new Uint8Array(bytes),
    fileName: sanitizeFileName(
      `report-${safeReportKey}-${job.id}.${extension}`,
    ),
    contentType,
  };
}
export async function downloadExportArtifactByToken(
  token: string,
  options: {
    now?: Date;
    storage?: StorageAdapter;
    tx?: Prisma.TransactionClient;
    expectedJobId?: string;
  } = {},
): Promise<{
  jobId: string;
  bytes: Uint8Array;
  fileName: string;
  contentType: string;
}> {
  const authorized = await authorizeExportDownloadToken(token, {
    now: options.now,
    tx: options.tx,
    expectedJobId: options.expectedJobId,
  });
  return completeAuthorizedExportDownload(authorized, {
    storage: options.storage,
  });
}
/** Direct download for the requester or an audit admin; audits EXPORT_DOWNLOADED. */
export async function downloadExportJob(
  actor: ActorContext,
  jobId: string,
  options: DownloadExportOptions & { storage?: StorageAdapter } = {},
): Promise<{
  jobId: string;
  bytes: Uint8Array;
  fileName: string;
  contentType: string;
}> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  const db = options.tx ?? getPlatformPrisma();
  const now = options.now ?? new Date();
  const job = await loadAuthorizedJob(actor, jobId, db);
  if (
    job.artifactExpiresAt &&
    job.artifactExpiresAt.getTime() <= now.getTime()
  ) {
    throw domainError("EXPORT_EXPIRED");
  }
  if (job.status !== "DONE" || !job.artifactStorageKey) {
    throw domainError(
      "NOT_FOUND",
      { export: "artifact_not_ready" },
      "Export artifact is not ready.",
    );
  }
  const storage = options.storage ?? getStorage();
  const bytes = await storage.get(job.artifactStorageKey);
  const extension = job.format === "HTML" ? "html" : "xlsx";
  const safeReportKey = job.reportKey.replace(/[^a-zA-Z0-9._-]/g, "-");
  const contentType =
    extension === "html" ? "text/html; charset=utf-8" : XLSX_CONTENT_TYPE;
  const definition = getReportDefinition(job.reportKey);
  await runWithTransaction(db, options.tx, async (tx) => {
    await writeExportDownloadedAudit(
      tx,
      actor,
      job,
      definition?.sensitive ?? false,
    );
  });
  return {
    jobId: job.id,
    bytes: new Uint8Array(bytes),
    fileName: sanitizeFileName(
      `report-${safeReportKey}-${job.id}.${extension}`,
    ),
    contentType,
  };
}
async function writeExportDownloadedAudit(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  job: {
    id: string;
    tenantId: string;
    reportKey: string;
    format: string;
    rowCount: number | null;
  },
  sensitive: boolean,
): Promise<void> {
  await writeAudit(tx, {
    ctx: actor,
    action: "EXPORT_DOWNLOADED",
    entityType: "ReportExportJob",
    entityId: job.id,
    after: {
      exportJobId: job.id,
      reportKey: job.reportKey,
      format: job.format,
      rowCount: job.rowCount,
      status: "DONE",
    },
    sensitive,
  });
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
    format: string;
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
  let actor: ActorContext | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      actor = await resolveRequesterActor(db as PrismaClient, {
        userId: job.requestedBy,
        tenantId: job.tenantId,
        requestId: `job_export_${job.id}`,
        now,
      });
      if (!actor) {
        throw new PermissionError(
          "FORBIDDEN_SCOPE",
          "Export requester is not active.",
        );
      }
      const currentActor = actor;
      assertExportJobCompanyScope(currentActor, job);
      const definition = getReportDefinition(job.reportKey);
      if (!definition) {
        throw domainError("REPORT_NOT_FOUND");
      }
      requireExportPermissions(currentActor, job.reportKey);
      const filters = stripRequestedCompanyScope(job.filters);
      const result = await runReportAllRows(
        currentActor,
        job.reportKey,
        filters,
        { tx },
      );
      const companyFilter =
        typeof result.filters.companyId === "string"
          ? result.filters.companyId
          : null;
      const header = await resolveReportCompanyHeader(
        currentActor,
        job.tenantId,
        companyFilter,
        tx,
      );
      const format = job.format === "HTML" ? "HTML" : "XLSX";
      const artifact = await renderArtifactForFormat(
        {
          result,
          jobId: job.id,
          generatedAt: now,
          filters: result.filters,
          sensitive: definition.sensitive ?? false,
          companyName: header.companyName,
          tenantName: header.tenantName,
        },
        format,
      );
      const storageKey = exportArtifactKey(
        job.tenantId,
        job.id,
        artifact.extension,
      );
      await storage.put(storageKey, artifact.bytes);
      const retentionHours = await resolveRetentionHours(job.tenantId, tx);
      const expiresAt = new Date(
        now.getTime() + retentionHours * 60 * 60 * 1000,
      );
      await runWithTransaction(db, tx, async (client) => {
        await client.reportExportJob.update({
          where: { id: job.id },
          data: {
            status: "DONE",
            rowCount: result.rows.length,
            artifactStorageKey: storageKey,
            artifactExpiresAt: expiresAt,
            error: null,
            finishedAt: now,
          },
        });
        await writeAudit(client, {
          ctx: currentActor,
          action: "EXPORT_COMPLETED",
          entityType: "ReportExportJob",
          entityId: job.id,
          after: {
            exportJobId: job.id,
            reportKey: job.reportKey,
            format,
            rowCount: result.rows.length,
            artifactExpiresAt: expiresAt.toISOString(),
            status: "DONE",
          },
          sensitive: definition.sensitive ?? false,
        });
      });
      return true;
    } catch (error) {
      lastError = error;
    }
  }
  const code = errorCode(lastError);
  const ctx: ActorContext = actor ?? {
    userId: job.requestedBy,
    tenantId: job.tenantId,
    companyIds: [],
    permissions: new Set(),
    scopes: [],
    impersonation: null,
    requestId: `job_export_${job.id}`,
  };
  await runWithTransaction(db, tx, async (client) => {
    await client.reportExportJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        error: code,
        finishedAt: now,
        artifactStorageKey: null,
        artifactExpiresAt: null,
        rowCount: null,
      },
    });
    await writeAudit(client, {
      ctx,
      action: "EXPORT_FAILED",
      entityType: "ReportExportJob",
      entityId: job.id,
      after: {
        exportJobId: job.id,
        reportKey: job.reportKey,
        format: job.format,
        error: code,
        status: "FAILED",
      },
      reason: code,
    });
  });
  return false;
}
function isLegacyPeopleExportJob(job: {
  reportKey: string;
  origin?: string | null;
  filters: Prisma.JsonValue;
}): boolean {
  if (job.reportKey !== "employee.directory") return false;
  if (job.origin === "PEOPLE_EXPORT") return true;
  const filters =
    job.filters &&
    typeof job.filters === "object" &&
    !Array.isArray(job.filters)
      ? (job.filters as FilterInput)
      : {};
  return Object.prototype.hasOwnProperty.call(
    filters,
    "contractExpiringBefore",
  );
}
/**
 * export.process job: picks QUEUED ReportExportJobs, re-evaluates the
 * requester's current permission and scope, renders XLSX/HTML artifacts, and
 * audits EXPORT_COMPLETED (or EXPORT_FAILED after one automatic retry).
 * Legacy employee.directory jobs created by people/export keep using the
 * people export processor so their filter allowlist and bulk-export token
 * continue to work through the platform job runner.
 */
export async function runExportProcessJob(
  now: Date = new Date(),
  options: ExportProcessOptions = {},
): Promise<{
  processed: number;
  done: number;
  failed: number;
  jobs: Array<{ jobId: string; status: string }>;
}> {
  const db: DbClient = options.tx ?? options.db ?? getPlatformPrisma();
  const storage = options.storage ?? getStorage();
  const staleBefore = new Date(now.getTime() - EXPORT_CLAIM_LEASE_MS);
  const jobs = await db.reportExportJob.findMany({
    where: {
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
  const results: Array<{ jobId: string; status: string }> = [];
  const legacyJobIds: string[] = [];
  for (const job of jobs) {
    if (isLegacyPeopleExportJob(job)) {
      legacyJobIds.push(job.id);
      continue;
    }
    const ok = await processExportJob(db, options.tx, storage, job, now);
    if (ok === null) continue;
    results.push({ jobId: job.id, status: ok ? "DONE" : "FAILED" });
  }
  if (legacyJobIds.length > 0) {
    const { runExportProcessJob: runPeopleExportProcessJob } =
      await import("@/lib/people/export");
    const legacy = await runPeopleExportProcessJob(now, {
      tx: options.tx,
      db: options.db,
      storage,
      jobIds: legacyJobIds,
    });
    results.push(
      ...legacy.jobs.map((job) => ({
        jobId: job.jobId,
        status: job.status,
      })),
    );
  }
  return {
    processed: results.length,
    done: results.filter((item) => item.status === "DONE").length,
    failed: results.filter((item) => item.status === "FAILED").length,
    jobs: results,
  };
}
/**
 * export.expire job: deletes artifacts whose retention window has passed and
 * clears artifactStorageKey so download returns EXPORT_EXPIRED (410).
 */
export async function runExportExpireJob(
  now: Date = new Date(),
  options: ExportExpireOptions = {},
): Promise<{ checked: number; cleared: number; failed: number }> {
  const db: DbClient = options.tx ?? options.db ?? getPlatformPrisma();
  const storage = options.storage ?? getStorage();
  const expired = await db.reportExportJob.findMany({
    where: {
      artifactExpiresAt: { not: null, lte: now },
      artifactStorageKey: { not: null },
    },
    select: {
      id: true,
      tenantId: true,
      requestedBy: true,
      reportKey: true,
      format: true,
      artifactStorageKey: true,
    },
  });
  let cleared = 0;
  let failed = 0;
  for (const job of expired) {
    try {
      if (job.artifactStorageKey) {
        await storage.delete(job.artifactStorageKey);
      }
      await runWithTransaction(db, options.tx, async (client) => {
        await client.reportExportJob.update({
          where: { id: job.id },
          data: { artifactStorageKey: null },
        });
        await writeAudit(client, {
          ctx: {
            userId: job.requestedBy,
            tenantId: job.tenantId,
            companyIds: [],
            permissions: new Set(),
            scopes: [],
            impersonation: null,
            requestId: `job_export_expire_${job.id}`,
          },
          action: "EXPORT_EXPIRED",
          entityType: "ReportExportJob",
          entityId: job.id,
          after: {
            exportJobId: job.id,
            reportKey: job.reportKey,
            format: job.format,
            status: "EXPIRED",
          },
        });
      });
      cleared += 1;
    } catch {
      failed += 1;
    }
  }
  return { checked: expired.length, cleared, failed };
}
export { verifyExportDownloadToken };
