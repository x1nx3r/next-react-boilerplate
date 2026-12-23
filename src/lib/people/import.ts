import { createHash } from "node:crypto";
import type {
  ImportStatus,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { getStorage, type StorageAdapter } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, DomainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { toJsonValue } from "@/lib/platform/json";
import { employeeModuleError } from "@/lib/people/employee-errors";
import { createEmployee, updateEmployeeProfile } from "@/lib/people/employees";
import type { CreateEmployeeInput } from "@/lib/people/employee-schemas";
import {
  resolveRequesterActor,
  serviceActorWithPermissions,
} from "@/lib/people/import-actor";
import { parseCsv, type CsvRecord } from "@/lib/people/import-csv";

export type ImportMode = "CREATE" | "UPDATE";

export type StartEmployeeImportInput = {
  bytes: Uint8Array | Buffer | string;
  fileName?: string;
  mimeType?: string;
  mode?: ImportMode | string;
  clientRequestId?: string;
};

export type ImportRowError = {
  row: number;
  code: string;
  message: string;
};

export type ImportJobView = {
  id: string;
  jobId: string;
  tenantId: string;
  entityType: string;
  status: ImportStatus;
  totalRows: number;
  successRows: number;
  errorRows: number;
  errors: ImportRowError[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  finishedAt: Date | null;
};

export type StartEmployeeImportOptions = {
  idempotencyKey?: string;
  scopeKey?: string;
  tx?: Prisma.TransactionClient;
  storage?: StorageAdapter;
};

export type RunEmployeeImportJobOptions = {
  tx?: Prisma.TransactionClient;
  db?: PrismaClient;
  storage?: StorageAdapter;
};

type DbClient = PrismaClient | Prisma.TransactionClient;

const EMPLOYEE_IMPORT_ENTITY = "EMPLOYEE";
const IMPORT_SCOPE_KEY = "POST /api/v1/employees/import";
const DEFAULT_MAX_UPLOAD_MB = 10;

const COLUMN_ALIASES: Record<string, string> = {
  employeecode: "employeeCode",
  legalname: "legalName",
  preferredname: "preferredName",
  personalemail: "personalEmail",
  email: "email",
  phone: "phone",
  startdate: "startDate",
  employmenttypecode: "employmentTypeCode",
  orgunitcode: "orgUnitCode",
  positiontitle: "positionTitle",
  nik: "nik",
  npwp: "npwp",
  bpjskesehatanno: "bpjsKesehatanNo",
  bpjstkno: "bpjsTkNo",
  bankname: "bankName",
  bankaccountnumber: "bankAccountNumber",
  bankaccountholder: "bankAccountHolder",
};

function importStorageKey(tenantId: string, jobId: string): string {
  return `tenants/${tenantId}/imports/${jobId}.csv`;
}

function normalizeBytes(input: StartEmployeeImportInput["bytes"]): Uint8Array {
  if (typeof input === "string") {
    return new Uint8Array(Buffer.from(input, "utf8"));
  }
  if (Buffer.isBuffer(input)) return new Uint8Array(input);
  if (input instanceof Uint8Array) return input;
  throw domainError("VALIDATION_FAILED", { file: "file_required" });
}

function assertCsvFormat(
  bytes: Uint8Array,
  fileName: string | undefined,
  mimeType: string | undefined,
): void {
  const unsupported = () =>
    employeeModuleError(
      "IMPORT_FORMAT_UNSUPPORTED",
      422,
      { file: "format_unsupported" },
      "Only CSV imports are supported.",
    );
  const name = (fileName ?? "").trim().toLowerCase();
  const dotIndex = name.lastIndexOf(".");
  const extension = dotIndex >= 0 ? name.slice(dotIndex) : "";
  if (extension && extension !== ".csv") throw unsupported();
  const mime = (mimeType ?? "").trim().toLowerCase();
  if (
    mime.includes("spreadsheet") ||
    mime.includes("pdf") ||
    mime.includes("zip")
  ) {
    throw unsupported();
  }
  const hasSignature = (...signature: number[]): boolean =>
    bytes.length >= signature.length &&
    signature.every((value, index) => bytes[index] === value);
  if (
    hasSignature(0x50, 0x4b) || // zip / xlsx
    hasSignature(0xd0, 0xcf) || // legacy xls
    hasSignature(0x25, 0x50, 0x44, 0x46) || // %PDF
    hasSignature(0x1f, 0x8b) || // gzip
    hasSignature(0x89, 0x50, 0x4e, 0x47) || // png
    hasSignature(0xff, 0xd8, 0xff) || // jpeg
    hasSignature(0x47, 0x49, 0x46, 0x38) // gif
  ) {
    throw unsupported();
  }
  if (bytes.includes(0)) throw unsupported();
}

function normalizeMode(mode: unknown): ImportMode {
  const value =
    typeof mode === "string" && mode.trim().length > 0
      ? mode.trim().toUpperCase()
      : "CREATE";
  if (value !== "CREATE" && value !== "UPDATE") {
    throw domainError(
      "VALIDATION_FAILED",
      { mode: "invalid_mode" },
      "Import mode must be CREATE or UPDATE.",
    );
  }
  return value;
}

function assertWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot start bulk imports.",
    );
  }
}

async function resolveMaxUploadBytes(
  tenantId: string,
  tx?: Prisma.TransactionClient,
): Promise<number> {
  const configured = await getConfig<number>(
    tenantId,
    null,
    "DOCUMENTS",
    "max_upload_mb",
    tx,
  );
  const limitMb =
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured > 0
      ? configured
      : DEFAULT_MAX_UPLOAD_MB;
  return Math.floor(limitMb * 1024 * 1024);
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
 * Validates a CSV upload, stores it for the background job and creates the
 * QUEUED ImportJob with the start audit row. Supports Idempotency-Key /
 * client_request_id replay through withIdempotency.
 */
export async function startEmployeeImport(
  actor: ActorContext,
  input: StartEmployeeImportInput,
  options: StartEmployeeImportOptions = {},
): Promise<string> {
  requirePermission(actor, "hris.bulk.import", {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertWritable(actor);
  const bytes = normalizeBytes(input.bytes);
  if (bytes.byteLength === 0) {
    throw domainError("VALIDATION_FAILED", { file: "file_required" });
  }
  const mode = normalizeMode(input.mode);
  assertCsvFormat(bytes, input.fileName, input.mimeType);
  const maxBytes = await resolveMaxUploadBytes(actor.tenantId, options.tx);
  if (bytes.byteLength > maxBytes) {
    throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
  }
  const parsed = parseCsv(bytes);
  const totalRows = parsed.totalRows;
  const storage = options.storage ?? getStorage();
  const rawKey =
    options.idempotencyKey !== undefined
      ? options.idempotencyKey
      : input.clientRequestId;
  const key = rawKey !== undefined ? rawKey.trim() : undefined;
  if (rawKey !== undefined && !key) {
    throw domainError("VALIDATION_FAILED", {
      idempotencyKey: "must_not_be_empty",
    });
  }

  const run = async (tx: Prisma.TransactionClient): Promise<string> => {
    const job = await tx.importJob.create({
      data: {
        tenantId: actor.tenantId,
        entityType: EMPLOYEE_IMPORT_ENTITY,
        status: "QUEUED",
        totalRows,
        successRows: 0,
        errorRows: 0,
        createdBy: actor.userId,
      },
    });
    const storageKey = importStorageKey(actor.tenantId, job.id);
    await storage.put(storageKey, bytes);
    await writeAudit(tx, {
      ctx: actor,
      action: "BULK_IMPORT_STARTED",
      entityType: "ImportJob",
      entityId: job.id,
      after: {
        importJobId: job.id,
        entityType: EMPLOYEE_IMPORT_ENTITY,
        mode,
        fileName: input.fileName ?? null,
        mimeType: input.mimeType ?? null,
        sizeBytes: bytes.byteLength,
        totalRows,
        storageKey,
        clientRequestId: key ?? null,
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
        scopeKey: options.scopeKey ?? IMPORT_SCOPE_KEY,
        key,
        requestHash: hashRequest({
          entityType: EMPLOYEE_IMPORT_ENTITY,
          mode,
          fileName: input.fileName ?? null,
          bytesHash: createHash("sha256").update(bytes).digest("hex"),
        }),
      },
      async (tx) => ({ status: 201, body: await run(tx) }),
    );
    return result.body;
  }
  return getPlatformPrisma().$transaction(run);
}

function normalizeColumnKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function mapHeaderColumns(header: string[]): Array<string | null> {
  return header.map((name) => COLUMN_ALIASES[normalizeColumnKey(name)] ?? null);
}

function validateHeaderColumns(
  mode: ImportMode,
  columns: Array<string | null>,
): void {
  const present = new Set(columns.filter((value): value is string => !!value));
  const missing: string[] = [];
  if (mode === "CREATE") {
    for (const required of [
      "legalName",
      "startDate",
      "employmentTypeCode",
      "orgUnitCode",
      "positionTitle",
    ]) {
      if (!present.has(required)) missing.push(required);
    }
    if (!present.has("personalEmail") && !present.has("email")) {
      missing.push("personalEmail");
    }
  } else {
    if (!present.has("employeeCode")) missing.push("employeeCode");
    const safeColumns = [
      "legalName",
      "preferredName",
      "personalEmail",
      "email",
      "phone",
      "nik",
      "npwp",
      "bankName",
      "bankAccountNumber",
      "bankAccountHolder",
      "bpjsKesehatanNo",
      "bpjsTkNo",
    ];
    if (!safeColumns.some((column) => present.has(column))) {
      missing.push("legalName");
    }
  }
  if (missing.length > 0) {
    throw domainError(
      "VALIDATION_FAILED",
      { header: "missing_columns" },
      `Missing required columns: ${missing.join(", ")}.`,
    );
  }
}

function canonicalRow(
  record: CsvRecord,
  columns: Array<string | null>,
): Record<string, string> {
  const values: Record<string, string> = {};
  for (let index = 0; index < columns.length; index += 1) {
    const column = columns[index];
    if (!column) continue;
    if (Object.prototype.hasOwnProperty.call(values, column)) continue;
    values[column] = (record.cells[index] ?? "").trim();
  }
  return values;
}

function requireValue(values: Record<string, string>, key: string): string {
  const value = values[key] ?? "";
  if (!value) {
    throw domainError(
      "VALIDATION_FAILED",
      { [key]: "required" },
      `${key} is required.`,
    );
  }
  return value;
}

async function resolveOrgUnit(db: DbClient, tenantId: string, code: string) {
  const unit = await db.organizationUnit.findFirst({
    where: {
      tenantId,
      status: "ACTIVE",
      code: { equals: code, mode: "insensitive" },
    },
    select: { id: true, companyId: true },
  });
  if (!unit) {
    throw domainError(
      "VALIDATION_FAILED",
      { orgUnitCode: "invalid_or_inactive" },
      `Unknown or inactive org unit code "${code}".`,
    );
  }
  return unit;
}

async function resolveEmploymentType(
  db: DbClient,
  tenantId: string,
  code: string,
) {
  const master = await db.masterValue.findFirst({
    where: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      active: true,
      code: { equals: code, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (!master) {
    throw domainError(
      "VALIDATION_FAILED",
      { employmentTypeCode: "invalid_or_inactive" },
      `Unknown or inactive employment type code "${code}".`,
    );
  }
  return master;
}

async function resolvePosition(
  db: DbClient,
  tenantId: string,
  companyId: string,
  title: string,
) {
  const position = await db.position.findFirst({
    where: {
      tenantId,
      status: "ACTIVE",
      title: { equals: title, mode: "insensitive" },
      OR: [{ companyId }, { companyId: null }],
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!position) {
    throw domainError(
      "VALIDATION_FAILED",
      { positionTitle: "invalid_or_inactive" },
      `Unknown or inactive position "${title}".`,
    );
  }
  return position;
}

async function createImportRow(
  db: DbClient,
  actor: ActorContext,
  tenantId: string,
  values: Record<string, string>,
  rowTx: Prisma.TransactionClient | undefined,
): Promise<void> {
  const legalName = requireValue(values, "legalName");
  const personalEmail = values.personalEmail || values.email;
  if (!personalEmail) {
    throw domainError(
      "VALIDATION_FAILED",
      { personalEmail: "required" },
      "personalEmail (or email) is required.",
    );
  }
  const startDate = requireValue(values, "startDate");
  const employmentTypeCode = requireValue(values, "employmentTypeCode");
  const orgUnitCode = requireValue(values, "orgUnitCode");
  const positionTitle = requireValue(values, "positionTitle");
  const orgUnit = await resolveOrgUnit(db, tenantId, orgUnitCode);
  const employmentType = await resolveEmploymentType(
    db,
    tenantId,
    employmentTypeCode,
  );
  const position = await resolvePosition(
    db,
    tenantId,
    orgUnit.companyId,
    positionTitle,
  );
  const input: CreateEmployeeInput = {
    legalName,
    personalEmail,
    startDate,
    orgUnitId: orgUnit.id,
    positionId: position.id,
    employmentTypeId: employmentType.id,
    ...(values.preferredName ? { preferredName: values.preferredName } : {}),
    ...(values.phone ? { phone: values.phone } : {}),
    ...(values.nik ? { nik: values.nik } : {}),
    ...(values.npwp ? { npwp: values.npwp } : {}),
    ...(values.bpjsKesehatanNo
      ? { bpjsKesehatanNo: values.bpjsKesehatanNo }
      : {}),
    ...(values.bpjsTkNo ? { bpjsTkNo: values.bpjsTkNo } : {}),
    ...(values.bankName ? { bankName: values.bankName } : {}),
    ...(values.bankAccountNumber
      ? { bankAccountNumber: values.bankAccountNumber }
      : {}),
    ...(values.bankAccountHolder
      ? { bankAccountHolder: values.bankAccountHolder }
      : {}),
  };
  await createEmployee(actor, input, rowTx);
}

async function updateImportRow(
  db: DbClient,
  actor: ActorContext,
  tenantId: string,
  values: Record<string, string>,
  rowTx: Prisma.TransactionClient | undefined,
): Promise<void> {
  const employeeCode = requireValue(values, "employeeCode");
  const employee = await db.employee.findFirst({
    where: { tenantId, employeeCode },
    select: { id: true },
  });
  if (!employee) {
    throw domainError(
      "NOT_FOUND",
      { employeeCode: "not_found" },
      `Employee code "${employeeCode}" was not found.`,
    );
  }
  const patch: Record<string, unknown> = {};
  const directFields = [
    "legalName",
    "preferredName",
    "phone",
    "nik",
    "npwp",
    "bankName",
    "bankAccountNumber",
    "bankAccountHolder",
    "bpjsKesehatanNo",
    "bpjsTkNo",
  ];
  for (const field of directFields) {
    const value = values[field];
    if (value) patch[field] = value;
  }
  const personalEmail = values.personalEmail || values.email;
  if (personalEmail) patch.personalEmail = personalEmail;
  if (Object.keys(patch).length === 0) {
    throw domainError(
      "VALIDATION_FAILED",
      { row: "no_updatable_fields" },
      "Row has no updatable profile fields.",
    );
  }
  await updateEmployeeProfile(actor, employee.id, patch, rowTx);
}

function toRowError(row: number, error: unknown): ImportRowError {
  if (error instanceof DomainError) {
    let message = error.message;
    if (error.fields && Object.keys(error.fields).length > 0) {
      const details = Object.entries(error.fields)
        .map(([key, value]) => `${key}: ${value}`)
        .join("; ");
      message = `${message} (${details})`;
    }
    return { row, code: error.code, message };
  }
  if (
    error &&
    typeof error === "object" &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    const typed = error as { code: string; message: string };
    return { row, code: typed.code, message: typed.message };
  }
  return {
    row,
    code: "INTERNAL_ERROR",
    message: error instanceof Error ? error.message : String(error),
  };
}

async function finalizeImportJob(
  db: DbClient,
  tx: Prisma.TransactionClient | undefined,
  jobId: string,
  actor: ActorContext,
  input: {
    status: ImportStatus;
    totalRows: number;
    successRows: number;
    errorRows: number;
    errors: ImportRowError[];
    now: Date;
  },
): Promise<void> {
  await runWithTransaction(db, tx, async (client) => {
    await client.importJob.update({
      where: { id: jobId },
      data: {
        status: input.status,
        totalRows: input.totalRows,
        successRows: input.successRows,
        errorRows: input.errorRows,
        errors: toJsonValue(input.errors),
        finishedAt: input.now,
      },
    });
    await writeAudit(client, {
      ctx: actor,
      action: "BULK_IMPORT_COMPLETED",
      entityType: "ImportJob",
      entityId: jobId,
      after: {
        importJobId: jobId,
        status: input.status,
        totalRows: input.totalRows,
        successRows: input.successRows,
        errorRows: input.errorRows,
        errorCount: input.errors.length,
      },
    });
  });
}

async function processImportJob(
  db: DbClient,
  tx: Prisma.TransactionClient | undefined,
  storage: StorageAdapter,
  job: {
    id: string;
    tenantId: string;
    totalRows: number;
    createdBy: string;
  },
  now: Date,
): Promise<ImportStatus> {
  await db.importJob.update({
    where: { id: job.id },
    data: { status: "RUNNING" },
  });
  const startedAudit = await db.auditEvent.findFirst({
    where: {
      tenantId: job.tenantId,
      entityType: "ImportJob",
      entityId: job.id,
      action: "BULK_IMPORT_STARTED",
    },
    orderBy: { occurredAt: "desc" },
  });
  const startedAfter = (startedAudit?.after ?? null) as Record<
    string,
    unknown
  > | null;
  const mode: ImportMode =
    startedAfter?.mode === "UPDATE" ? "UPDATE" : "CREATE";
  const storageKey =
    typeof startedAfter?.storageKey === "string"
      ? startedAfter.storageKey
      : importStorageKey(job.tenantId, job.id);
  const requestId = startedAudit?.requestId ?? `req_import_${job.id}`;
  const requester = await resolveRequesterActor(db, {
    userId: job.createdBy,
    tenantId: job.tenantId,
    requestId,
    now,
  });
  if (
    !requester ||
    !can(requester, "hris.bulk.import", { tenantId: job.tenantId })
  ) {
    const actor: ActorContext = requester ?? {
      userId: job.createdBy,
      tenantId: job.tenantId,
      companyIds: [],
      permissions: new Set<string>(),
      scopes: [],
      impersonation: null,
      requestId,
    };
    const errors: ImportRowError[] = [
      {
        row: 0,
        code: "FORBIDDEN_SCOPE",
        message: "Requester can no longer run bulk imports.",
      },
    ];
    await finalizeImportJob(db, tx, job.id, actor, {
      status: "FAILED",
      totalRows: job.totalRows,
      successRows: 0,
      errorRows: job.totalRows,
      errors,
      now,
    });
    return "FAILED";
  }
  const actor = serviceActorWithPermissions(requester, [
    "hris.bulk.import",
    "hris.employee.create",
    "hris.employee.update",
    "hris.employee.read",
  ]);

  const failFile = async (
    code: string,
    message: string,
    totalRows = job.totalRows,
  ): Promise<ImportStatus> => {
    await finalizeImportJob(db, tx, job.id, actor, {
      status: "FAILED",
      totalRows,
      successRows: 0,
      errorRows: totalRows,
      errors: [{ row: 0, code, message }],
      now,
    });
    return "FAILED";
  };

  let bytes: Buffer;
  try {
    bytes = await storage.get(storageKey);
  } catch (error) {
    return failFile(
      "IMPORT_FILE_UNAVAILABLE",
      error instanceof Error ? error.message : "Import file is unavailable.",
    );
  }

  let parsed;
  try {
    parsed = parseCsv(new Uint8Array(bytes));
  } catch (error) {
    const normalized = toRowError(0, error);
    return failFile(normalized.code, normalized.message);
  }

  const columns = mapHeaderColumns(parsed.header);
  try {
    validateHeaderColumns(mode, columns);
  } catch (error) {
    const normalized = toRowError(0, error);
    return failFile(normalized.code, normalized.message, parsed.totalRows);
  }

  const errors: ImportRowError[] = [];
  let successRows = 0;
  const rowTx = tx;
  for (const record of parsed.records) {
    try {
      if (record.cells.length !== parsed.header.length) {
        throw domainError(
          "VALIDATION_FAILED",
          { row: "column_count_mismatch" },
          `Row has ${record.cells.length} columns; expected ${parsed.header.length}.`,
        );
      }
      const values = canonicalRow(record, columns);
      if (mode === "CREATE") {
        await createImportRow(db, actor, job.tenantId, values, rowTx);
      } else {
        await updateImportRow(db, actor, job.tenantId, values, rowTx);
      }
      successRows += 1;
    } catch (error) {
      errors.push(toRowError(record.row, error));
    }
  }

  const errorRows = errors.length;
  const status: ImportStatus =
    errorRows === 0 ? "DONE" : successRows === 0 ? "FAILED" : "PARTIAL";
  await finalizeImportJob(db, tx, job.id, actor, {
    status,
    totalRows: parsed.totalRows,
    successRows,
    errorRows,
    errors,
    now,
  });
  return status;
}

/**
 * `people.import` job: processes every QUEUED or RUNNING employee import. Each
 * row runs through the existing createEmployee/updateEmployeeProfile command
 * in its own transaction in production so one failing row never rolls back the
 * successful rows; tests may inject a transaction to exercise the same flow.
 */
export async function runEmployeeImportJob(
  now: Date = new Date(),
  options: RunEmployeeImportJobOptions = {},
): Promise<{
  processed: number;
  done: number;
  partial: number;
  failed: number;
  jobs: Array<{ jobId: string; status: ImportStatus }>;
}> {
  const db: DbClient = options.tx ?? options.db ?? getPlatformPrisma();
  const storage = options.storage ?? getStorage();
  const jobs = await db.importJob.findMany({
    where: {
      entityType: EMPLOYEE_IMPORT_ENTITY,
      status: { in: ["QUEUED", "RUNNING"] },
    },
    orderBy: { createdAt: "asc" },
    take: 25,
    select: { id: true, tenantId: true, totalRows: true, createdBy: true },
  });
  const results: Array<{ jobId: string; status: ImportStatus }> = [];
  for (const job of jobs) {
    let status: ImportStatus;
    try {
      status = await processImportJob(db, options.tx, storage, job, now);
    } catch (error) {
      const normalized = toRowError(0, error);
      const minimalActor: ActorContext = {
        userId: job.createdBy,
        tenantId: job.tenantId,
        companyIds: [],
        permissions: new Set<string>(),
        scopes: [],
        impersonation: null,
        requestId: `req_import_${job.id}`,
      };
      await finalizeImportJob(db, options.tx, job.id, minimalActor, {
        status: "FAILED",
        totalRows: job.totalRows,
        successRows: 0,
        errorRows: job.totalRows,
        errors: [normalized],
        now,
      });
      status = "FAILED";
    }
    results.push({ jobId: job.id, status });
  }
  return {
    processed: results.length,
    done: results.filter((item) => item.status === "DONE").length,
    partial: results.filter((item) => item.status === "PARTIAL").length,
    failed: results.filter((item) => item.status === "FAILED").length,
    jobs: results,
  };
}

function normalizeImportErrors(value: unknown): ImportRowError[] {
  if (!Array.isArray(value)) return [];
  const errors: ImportRowError[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (
      typeof record.row === "number" &&
      typeof record.code === "string" &&
      typeof record.message === "string"
    ) {
      errors.push({
        row: record.row,
        code: record.code,
        message: record.message,
      });
    }
  }
  return errors;
}

function toImportJobView(job: {
  id: string;
  tenantId: string;
  entityType: string;
  status: ImportStatus;
  totalRows: number;
  successRows: number;
  errorRows: number;
  errors: unknown;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  finishedAt: Date | null;
}): ImportJobView {
  return {
    id: job.id,
    jobId: job.id,
    tenantId: job.tenantId,
    entityType: job.entityType,
    status: job.status,
    totalRows: job.totalRows,
    successRows: job.successRows,
    errorRows: job.errorRows,
    errors: normalizeImportErrors(job.errors),
    createdBy: job.createdBy,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    finishedAt: job.finishedAt,
  };
}

/**
 * Reads one import job for the actor's tenant. Another tenant's job is
 * TENANT_SCOPE_VIOLATION; unknown ids are NOT_FOUND.
 */
export async function getImportJob(
  actor: ActorContext,
  jobId: string,
  tx?: Prisma.TransactionClient,
): Promise<ImportJobView> {
  requirePermission(actor, "hris.bulk.import", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (typeof jobId !== "string" || jobId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { jobId: "must_not_be_empty" });
  }
  const db: DbClient = tx ?? getPlatformPrisma();
  const job = await db.importJob.findUnique({ where: { id: jobId } });
  if (!job) throw domainError("NOT_FOUND");
  if (job.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  return toImportJobView(job);
}

export type ListImportJobsOptions = {
  limit?: number;
  cursor?: string;
  tx?: Prisma.TransactionClient;
};

const DEFAULT_IMPORT_LIST_LIMIT = 20;
const MAX_IMPORT_LIST_LIMIT = 100;

function encodeImportCursor(id: string): string {
  return Buffer.from(JSON.stringify({ id }), "utf8").toString("base64url");
}

function decodeImportCursor(cursor: string): string {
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

/** Lists employee import jobs in the actor's tenant, newest first. */
export async function listImportJobs(
  actor: ActorContext,
  options: ListImportJobsOptions = {},
): Promise<{ data: ImportJobView[]; nextCursor: string | null }> {
  requirePermission(actor, "hris.bulk.import", {
    tenantId: actor?.tenantId ?? undefined,
  });
  const rawLimit = options.limit ?? DEFAULT_IMPORT_LIST_LIMIT;
  const numericLimit = Number(rawLimit);
  const limit = Number.isFinite(numericLimit)
    ? Math.min(Math.max(Math.trunc(numericLimit), 1), MAX_IMPORT_LIST_LIMIT)
    : DEFAULT_IMPORT_LIST_LIMIT;
  const db: DbClient = options.tx ?? getPlatformPrisma();
  const cursorId = options.cursor ? decodeImportCursor(options.cursor) : null;
  const jobs = await db.importJob.findMany({
    where: { tenantId: actor.tenantId, entityType: EMPLOYEE_IMPORT_ENTITY },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = jobs.length > limit;
  const page = hasNext ? jobs.slice(0, limit) : jobs;
  return {
    data: page.map((job) => toImportJobView(job)),
    nextCursor:
      hasNext && page.length > 0
        ? encodeImportCursor(page[page.length - 1].id)
        : null,
  };
}
