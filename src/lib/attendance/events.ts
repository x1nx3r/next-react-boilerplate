import { createHash } from "node:crypto";
import { ulid } from "ulid";
import type { AttendanceEvent } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { sanitizeFileName } from "@/lib/documents/documents";
import { getStorage } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError, domainError, moduleError } from "@/lib/platform/errors";
import {
  assertEmployeeAccessible,
  loadAttendanceEmployee,
  loadEventsForWorkDate,
  resolveInstantContext,
  resolveOwnEmployee,
  type AttendanceDb,
  type AttendanceEmployee,
} from "./context";
import { classifyAttendanceWorkDate, recomputeAttendanceDay } from "./day";
import { checkGeofence } from "./rules";
import {
  assertActorWritable,
  checkPunchSchema,
  ingestEventItemSchema,
  isUniqueViolation,
  manualEventSchema,
  parseDateTimeInput,
  parseWithSchema,
  requireActorIdentity,
  type CheckPunchInput,
  type IngestEventItemInput,
  type ManualEventInput,
} from "./schemas";
import {
  serializeAttendanceEvent,
  type AttendanceDayView,
  type AttendanceEventView,
} from "./serialize";
import {
  dateOnlyStringFromUtcDate,
  localMidnightUtc,
  resolveWorkDateForInstant,
  utcDateFromDateOnly,
} from "./time";

export type AttendancePhotoInput = {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
};

export type PunchCommandOptions = {
  key?: string;
  photo?: AttendancePhotoInput | null;
  tx?: AttendanceDb;
  now?: Date;
};

export type PunchResult = {
  event: AttendanceEventView;
  day: AttendanceDayView;
};

export type ManualEventCommandOptions = {
  key?: string;
  tx?: AttendanceDb;
  now?: Date;
};

const ACTIVE_EMPLOYMENT_STATUSES = new Set([
  "ACTIVE",
  "PROBATION",
  "NOTICE_PERIOD",
]);
const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

function withOptionalDb<T>(
  tx: AttendanceDb | undefined,
  run: (db: AttendanceDb) => Promise<T>,
): Promise<T> {
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}

function assertActiveEmployment(employee: AttendanceEmployee): void {
  const status = employee.employment?.status ?? employee.status;
  if (
    !ACTIVE_EMPLOYMENT_STATUSES.has(employee.status) ||
    !ACTIVE_EMPLOYMENT_STATUSES.has(status)
  ) {
    throw attendanceErrorWithStatus("EMPLOYMENT_INACTIVE", 409, {
      employeeId: "inactive",
    });
  }
}

function attendanceErrorWithStatus(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
) {
  return moduleError(code, httpStatus, fields, message);
}

async function storeAttendancePhoto(
  db: AttendanceDb,
  actor: ActorContext,
  employee: AttendanceEmployee,
  photo: AttendancePhotoInput,
): Promise<string> {
  const mimeType = photo.mimeType.trim().toLowerCase();
  if (!IMAGE_MIME_TYPES.has(mimeType)) {
    throw domainError("VALIDATION_FAILED", { photo: "not_allowed_mime_type" });
  }
  if (!(photo.bytes instanceof Uint8Array) || photo.bytes.byteLength === 0) {
    throw domainError("VALIDATION_FAILED", { photo: "file_required" });
  }
  const maxMb =
    (await getConfig<number>(
      actor.tenantId,
      employee.companyId,
      "DOCUMENTS",
      "max_upload_mb",
      db,
    )) ?? 10;
  if (photo.bytes.byteLength > maxMb * 1024 * 1024) {
    throw domainError("VALIDATION_FAILED", { photo: "too_large" });
  }
  const documentType = await db.documentType.findFirst({
    where: {
      tenantId: actor.tenantId,
      code: "ATTENDANCE_PHOTO",
      active: true,
    },
    select: { id: true, retentionDays: true },
  });
  if (!documentType) {
    throw attendanceErrorWithStatus("DOCUMENT_TYPE_NOT_ALLOWED", 422, {
      documentTypeCode: "ATTENDANCE_PHOTO",
    });
  }
  const documentId = ulid();
  const versionId = ulid();
  const fileName = sanitizeFileName(photo.fileName || "attendance-photo.jpg");
  const storageKey = `tenants/${actor.tenantId}/documents/${documentId}/v1-${fileName}`;
  const checksumSha256 = createHash("sha256").update(photo.bytes).digest("hex");
  await getStorage().put(storageKey, photo.bytes);
  try {
    await db.document.create({
      data: {
        id: documentId,
        tenantId: actor.tenantId,
        companyId: employee.companyId,
        documentTypeId: documentType.id,
        entityType: "EMPLOYEE",
        entityId: employee.id,
        title: "Attendance photo",
        retentionDays: documentType.retentionDays ?? null,
        createdBy: actor.userId,
      },
    });
    await db.documentVersion.create({
      data: {
        id: versionId,
        tenantId: actor.tenantId,
        documentId,
        versionNumber: 1,
        storageKey,
        fileName,
        mimeType,
        sizeBytes: photo.bytes.byteLength,
        checksumSha256,
        status: "CURRENT",
        uploadedBy: actor.userId,
      },
    });
    await db.document.update({
      where: { id: documentId },
      data: { currentVersionId: versionId },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: employee.companyId,
      action: "DOCUMENT_UPLOADED",
      entityType: "Document",
      entityId: documentId,
      after: {
        documentTypeCode: "ATTENDANCE_PHOTO",
        entityType: "EMPLOYEE",
        entityId: employee.id,
        versionNumber: 1,
        fileName,
        mimeType,
        sizeBytes: photo.bytes.byteLength,
        checksumSha256,
      },
    });
    return documentId;
  } catch (error) {
    await getStorage()
      .delete(storageKey)
      .catch(() => undefined);
    throw error;
  }
}

async function countWfhDaysInMonth(
  db: AttendanceDb,
  input: {
    tenantId: string;
    employeeId: string;
    workDate: string;
    timezone: string;
    shift: { crossesMidnight: boolean; endMinute: number } | null;
  },
): Promise<number> {
  const monthStart = `${input.workDate.slice(0, 8)}01`;
  const [year, month] = monthStart.split("-").map(Number);
  const nextMonth = new Date(Date.UTC(year, month, 1));
  const nextMonthString = dateOnlyStringFromUtcDate(nextMonth);
  const events = await db.attendanceEvent.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      workMode: "WFH",
      normalizedStatus: "VALID",
      occurredAt: {
        gte: localMidnightUtc(monthStart, input.timezone),
        lt: localMidnightUtc(nextMonthString, input.timezone),
      },
    },
    select: { occurredAt: true },
  });
  const dates = new Set<string>();
  for (const event of events) {
    const resolved = resolveWorkDateForInstant(
      event.occurredAt,
      input.timezone,
      input.shift,
    );
    if (resolved !== input.workDate) dates.add(resolved);
  }
  return dates.size;
}

async function punchEvent(
  actor: ActorContext,
  eventType: "CLOCK_IN" | "CLOCK_OUT",
  rawInput: CheckPunchInput,
  options: PunchCommandOptions,
): Promise<PunchResult> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const input = parseWithSchema(checkPunchSchema, rawInput);
  const now = options.now ?? new Date();
  const key =
    typeof options.key === "string" && options.key.trim().length > 0
      ? options.key.trim()
      : null;
  return withOptionalDb(options.tx, async (db) => {
    const employee = await resolveOwnEmployee(db, actor);
    assertActiveEmployment(employee);
    if (key) {
      const existing = await db.attendanceEvent.findFirst({
        where: {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          eventType,
          sourceType: "MOBILE",
          idempotencyKey: key,
        },
      });
      if (existing) {
        const context = await resolveInstantContext(db, employee, now, {
          siteId: input.siteId ?? null,
          tenantId: actor.tenantId,
        });
        const day = await recomputeAttendanceDay(db, {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          workDate: context.workDateDate,
          now,
        });
        return { event: serializeAttendanceEvent(existing), day };
      }
    }
    const context = await resolveInstantContext(db, employee, now, {
      siteId: input.siteId ?? null,
      tenantId: actor.tenantId,
    });
    const workDayStatus = await classifyAttendanceWorkDate(
      db,
      employee,
      context.workDate,
      context.schedule,
    );
    if (!workDayStatus.isWorkingDay) {
      throw attendanceErrorWithStatus(
        "NON_WORKING_DAY",
        422,
        {
          workDate: context.workDate,
          kind: workDayStatus.nonWorkingKind ?? "NON_WORKING_DAY",
        },
        "Attendance is not allowed on a non-working day.",
      );
    }
    if (eventType === "CLOCK_OUT") {
      const dayEvents = await loadEventsForWorkDate(db, {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        workDate: context.workDate,
        timezone: context.timezone,
        shift: context.shift,
      });
      const sorted = dayEvents
        .filter(
          (event) =>
            event.eventType === "CLOCK_IN" || event.eventType === "CLOCK_OUT",
        )
        .sort(
          (a, b) =>
            a.occurredAt.getTime() - b.occurredAt.getTime() ||
            a.id.localeCompare(b.id),
        );
      const latest = sorted[sorted.length - 1];
      if (!latest || latest.eventType !== "CLOCK_IN") {
        throw attendanceErrorWithStatus("NO_OPEN_CHECK_IN", 409, {
          eventType: "no_open_check_in",
        });
      }
    }
    let siteId: string | null = null;
    let geofenceResult: AttendanceEvent["geofenceResult"] = null;
    const latitude = typeof input.latitude === "number" ? input.latitude : null;
    const longitude =
      typeof input.longitude === "number" ? input.longitude : null;
    const accuracyM = input.accuracyM ?? null;
    if (input.workMode === "WFO") {
      const site = context.site;
      if (
        !site ||
        site.latitude === null ||
        site.longitude === null ||
        site.latitude === undefined ||
        site.longitude === undefined
      ) {
        throw attendanceErrorWithStatus("GEOFENCE_NOT_CONFIGURED", 422, {
          siteId: site?.id ?? "not_configured",
        });
      }
      if (latitude === null || longitude === null) {
        throw domainError("VALIDATION_FAILED", {
          latitude: "must_not_be_empty",
          longitude: "must_not_be_empty",
        });
      }
      const siteLatitude = Number(site.latitude);
      const siteLongitude = Number(site.longitude);
      if (!Number.isFinite(siteLatitude) || !Number.isFinite(siteLongitude)) {
        throw attendanceErrorWithStatus("GEOFENCE_NOT_CONFIGURED", 422, {
          siteId: site.id,
        });
      }
      const check = checkGeofence({
        latitude,
        longitude,
        siteLatitude,
        siteLongitude,
        radiusM: site.radiusM,
        accuracyM,
      });
      if (!check.ok) {
        throw attendanceErrorWithStatus(
          "OUTSIDE_GEOFENCE",
          422,
          {
            distanceM: String(Math.round(check.distanceM)),
            allowedM: String(Math.round(check.allowedM)),
          },
          `Punch is ${Math.round(check.distanceM)}m outside the site geofence.`,
        );
      }
      siteId = site.id;
      geofenceResult = "INSIDE";
    } else {
      const wfhEnabled = await getConfig<boolean>(
        employee.tenantId,
        employee.companyId,
        "ATTENDANCE",
        "wfh_enabled",
        db,
      );
      if (wfhEnabled !== true) {
        throw attendanceErrorWithStatus("WFH_NOT_ELIGIBLE", 422, {
          workMode: "not_eligible",
        });
      }
      const quota =
        (await getConfig<number>(
          employee.tenantId,
          employee.companyId,
          "ATTENDANCE",
          "wfh_monthly_quota_days",
          db,
        )) ?? 4;
      if (Number.isFinite(quota) && quota > 0) {
        const used = await countWfhDaysInMonth(db, {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          workDate: context.workDate,
          timezone: context.timezone,
          shift: context.shift
            ? {
                crossesMidnight: context.shift.crossesMidnight,
                endMinute: context.shift.endMinute,
              }
            : null,
        });
        if (used >= quota) {
          throw attendanceErrorWithStatus("WFH_QUOTA_EXCEEDED", 422, {
            quota: String(quota),
          });
        }
      }
      siteId = null;
      geofenceResult = "NOT_APPLICABLE";
    }
    const duplicatePunch = await db.attendanceEvent.findFirst({
      where: {
        employeeId: employee.id,
        eventType,
        occurredAt: now,
        sourceType: "MOBILE",
      },
      select: { id: true, idempotencyKey: true },
    });
    if (duplicatePunch) {
      if (key && duplicatePunch.idempotencyKey === key) {
        const existing = await db.attendanceEvent.findUnique({
          where: { id: duplicatePunch.id },
        });
        if (existing) {
          const day = await recomputeAttendanceDay(db, {
            tenantId: employee.tenantId,
            employeeId: employee.id,
            workDate: context.workDateDate,
            now,
          });
          return { event: serializeAttendanceEvent(existing), day };
        }
      }
      throw attendanceErrorWithStatus(
        "CONFLICT_STATE",
        409,
        { event: "duplicate" },
        "A punch already exists for this employee, type and time.",
      );
    }
    const photoRequired =
      (await getConfig<boolean>(
        employee.tenantId,
        employee.companyId,
        "ATTENDANCE",
        "photo_required",
        db,
      )) ?? true;
    if (photoRequired && !options.photo) {
      throw attendanceErrorWithStatus("CAMERA_PERMISSION_REQUIRED", 422, {
        photo: "required",
      });
    }
    const photoDocumentId = options.photo
      ? await storeAttendancePhoto(db, actor, employee, options.photo)
      : null;
    let created: AttendanceEvent | null = null;
    await db.$executeRawUnsafe("SAVEPOINT attendance_punch_event");
    try {
      created = await db.attendanceEvent.create({
        data: {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          eventType,
          sourceType: "MOBILE",
          occurredAt: now,
          receivedAt: now,
          workMode: input.workMode,
          latitude,
          longitude,
          accuracyM,
          siteId,
          geofenceResult,
          photoDocumentId,
          normalizedStatus: "VALID",
          capturedOffline: input.capturedOffline ?? false,
          idempotencyKey: key,
          createdBy: actor.userId,
        },
      });
      await db.$executeRawUnsafe("RELEASE SAVEPOINT attendance_punch_event");
    } catch (error) {
      await db.$executeRawUnsafe(
        "ROLLBACK TO SAVEPOINT attendance_punch_event",
      );
      await db.$executeRawUnsafe("RELEASE SAVEPOINT attendance_punch_event");
      if (isUniqueViolation(error)) {
        const existing = await db.attendanceEvent.findFirst({
          where: {
            employeeId: employee.id,
            eventType,
            occurredAt: now,
            sourceType: "MOBILE",
          },
        });
        if (existing && key && existing.idempotencyKey === key) {
          const day = await recomputeAttendanceDay(db, {
            tenantId: employee.tenantId,
            employeeId: employee.id,
            workDate: context.workDateDate,
            now,
          });
          return { event: serializeAttendanceEvent(existing), day };
        }
        throw attendanceErrorWithStatus(
          "CONFLICT_STATE",
          409,
          { event: "duplicate" },
          "A punch already exists for this employee, type and time.",
        );
      }
      throw error;
    }
    if (!created) {
      throw attendanceErrorWithStatus("CONFLICT_STATE", 409, {
        event: "duplicate",
      });
    }
    await writeAudit(db, {
      ctx: actor,
      tenantId: employee.tenantId,
      companyId: employee.companyId,
      action:
        eventType === "CLOCK_IN"
          ? "ATTENDANCE_CHECKED_IN"
          : "ATTENDANCE_CHECKED_OUT",
      entityType: "AttendanceEvent",
      entityId: created.id,
      after: serializeAttendanceEvent(created),
      reason: input.workMode,
    });
    const day = await recomputeAttendanceDay(db, {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      workDate: context.workDateDate,
      now,
    });
    return { event: serializeAttendanceEvent(created), day };
  });
}

export async function checkIn(
  actor: ActorContext,
  input: CheckPunchInput,
  options: PunchCommandOptions = {},
): Promise<PunchResult> {
  return punchEvent(actor, "CLOCK_IN", input, options);
}

export async function checkOut(
  actor: ActorContext,
  input: CheckPunchInput,
  options: PunchCommandOptions = {},
): Promise<PunchResult> {
  return punchEvent(actor, "CLOCK_OUT", input, options);
}

export type QuarantinedEvent = {
  eventId: string | null;
  code: string;
  fields?: Record<string, string>;
};

export type IngestResult = {
  accepted: number;
  rejected: number;
  quarantined: QuarantinedEvent[];
};

function quarantineFromError(
  eventId: string | null,
  error: unknown,
): QuarantinedEvent {
  if (error instanceof DomainError) {
    return {
      eventId,
      code: error.code,
      ...(error.fields ? { fields: error.fields } : {}),
    };
  }
  return { eventId, code: "VALIDATION_FAILED" };
}

export async function ingestAttendanceEvents(
  actor: ActorContext,
  input: { events: unknown[] },
  options: { tx?: AttendanceDb; now?: Date } = {},
): Promise<IngestResult> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  requirePermission(actor, "hris.attendance.event.ingest", {
    tenantId: actor.tenantId,
  });
  if (!Array.isArray(input?.events)) {
    throw domainError("VALIDATION_FAILED", { events: "must_be_an_array" });
  }
  const now = options.now ?? new Date();
  const events = input.events;
  return withOptionalDb(options.tx, async (db) => {
    const quarantined: QuarantinedEvent[] = [];
    let accepted = 0;
    const registryValue = await getConfig<unknown>(
      actor.tenantId,
      null,
      "ATTENDANCE",
      "device_registry",
      db,
    );
    const registeredDevices = new Set(
      Array.isArray(registryValue)
        ? registryValue.filter(
            (item): item is string => typeof item === "string",
          )
        : [],
    );
    const affectedDays = new Map<
      string,
      { employee: AttendanceEmployee; workDateDate: Date }
    >();
    for (const rawItem of events) {
      const rawId =
        rawItem &&
        typeof rawItem === "object" &&
        typeof (rawItem as { event_id?: unknown }).event_id === "string"
          ? (rawItem as { event_id: string }).event_id
          : null;
      const parsed = ingestEventItemSchema.safeParse(rawItem);
      if (!parsed.success) {
        const fields: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const path = issue.path.length > 0 ? issue.path.join(".") : "input";
          if (!fields[path]) fields[path] = issue.message || "invalid_value";
        }
        quarantined.push({
          eventId: rawId,
          code: "VALIDATION_FAILED",
          fields,
        });
        continue;
      }
      const item: IngestEventItemInput = parsed.data;
      try {
        const sourceType =
          item.sourceType ?? (item.deviceId ? "BIOMETRIC" : "IMPORT");
        if (item.deviceId && !registeredDevices.has(item.deviceId)) {
          quarantined.push({
            eventId: item.event_id,
            code: "DEVICE_NOT_REGISTERED",
            fields: { deviceId: item.deviceId },
          });
          continue;
        }
        if (sourceType === "BIOMETRIC" && !item.deviceId) {
          quarantined.push({
            eventId: item.event_id,
            code: "DEVICE_NOT_REGISTERED",
            fields: { deviceId: "missing" },
          });
          continue;
        }
        if (!item.employeeId && !item.employeeCode) {
          quarantined.push({
            eventId: item.event_id,
            code: "VALIDATION_FAILED",
            fields: { employeeId: "required" },
          });
          continue;
        }
        let employee: AttendanceEmployee | null = null;
        if (item.employeeId) {
          employee = await loadAttendanceEmployee(db, item.employeeId);
          if (!employee || employee.tenantId !== actor.tenantId)
            employee = null;
        } else if (item.employeeCode) {
          const row = await db.employee.findFirst({
            where: {
              tenantId: actor.tenantId,
              employeeCode: item.employeeCode,
            },
            include: { person: true, company: true, employment: true },
          });
          employee = row;
        }
        if (!employee) {
          quarantined.push({
            eventId: item.event_id,
            code: "EMPLOYEE_NOT_FOUND",
          });
          continue;
        }
        const ingestKey = `ingest:${item.event_id}`;
        const existingByKey = await db.attendanceEvent.findFirst({
          where: { tenantId: actor.tenantId, idempotencyKey: ingestKey },
          select: { id: true },
        });
        if (existingByKey) {
          accepted += 1;
          continue;
        }
        const occurredAt = parseDateTimeInput(item.occurredAt, "occurredAt");
        const duplicate = await db.attendanceEvent.findFirst({
          where: {
            employeeId: employee.id,
            eventType: item.eventType,
            occurredAt,
            sourceType,
          },
          select: { id: true },
        });
        if (duplicate) {
          accepted += 1;
          continue;
        }
        const context = await resolveInstantContext(db, employee, occurredAt, {
          siteId: item.siteId ?? null,
          tenantId: actor.tenantId,
        });
        await db.$executeRawUnsafe("SAVEPOINT attendance_ingest_event");
        try {
          await db.attendanceEvent.create({
            data: {
              tenantId: employee.tenantId,
              employeeId: employee.id,
              eventType: item.eventType,
              sourceType,
              occurredAt,
              receivedAt: now,
              workMode: item.workMode ?? null,
              latitude:
                typeof item.latitude === "number" ? item.latitude : null,
              longitude:
                typeof item.longitude === "number" ? item.longitude : null,
              accuracyM: item.accuracyM ?? null,
              siteId: item.siteId ?? null,
              deviceId: item.deviceId ?? null,
              rawPayloadRef: item.rawPayloadRef ?? null,
              normalizedStatus: "VALID",
              capturedOffline: item.capturedOffline ?? false,
              idempotencyKey: ingestKey,
              createdBy: actor.userId,
            },
          });
          await db.$executeRawUnsafe(
            "RELEASE SAVEPOINT attendance_ingest_event",
          );
        } catch (error) {
          await db.$executeRawUnsafe(
            "ROLLBACK TO SAVEPOINT attendance_ingest_event",
          );
          await db.$executeRawUnsafe(
            "RELEASE SAVEPOINT attendance_ingest_event",
          );
          if (isUniqueViolation(error)) {
            accepted += 1;
            continue;
          }
          throw error;
        }
        const dayKey = `${employee.id}|${context.workDate}`;
        if (!affectedDays.has(dayKey)) {
          affectedDays.set(dayKey, {
            employee,
            workDateDate: utcDateFromDateOnly(context.workDate),
          });
        }
        accepted += 1;
      } catch (error) {
        quarantined.push(quarantineFromError(item.event_id, error));
      }
    }
    for (const entry of affectedDays.values()) {
      await recomputeAttendanceDay(db, {
        tenantId: entry.employee.tenantId,
        employeeId: entry.employee.id,
        workDate: entry.workDateDate,
        now,
      });
    }
    if (accepted > 0) {
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: null,
        action: "ATTENDANCE_EVENTS_INGESTED",
        entityType: "AttendanceEventBatch",
        entityId: ulid(),
        after: {
          accepted,
          rejected: quarantined.length,
          quarantined: quarantined.length,
        },
      });
    }
    return {
      accepted,
      rejected: quarantined.length,
      quarantined,
    };
  });
}

export async function manualEvent(
  actor: ActorContext,
  rawInput: ManualEventInput,
  options: ManualEventCommandOptions = {},
): Promise<PunchResult> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  requirePermission(actor, "hris.attendance.correction.admin", {
    tenantId: actor.tenantId,
  });
  const input = parseWithSchema(manualEventSchema, rawInput);
  const now = options.now ?? new Date();
  return withOptionalDb(options.tx, async (db) => {
    const employee = await assertEmployeeAccessible(
      db,
      actor,
      input.employeeId,
    );
    const occurredAt = parseDateTimeInput(input.occurredAt, "occurredAt");
    let correctsEventId: string | null = null;
    if (input.correctsEventId) {
      const original = await db.attendanceEvent.findFirst({
        where: {
          id: input.correctsEventId,
          tenantId: actor.tenantId,
          employeeId: employee.id,
        },
        select: { id: true },
      });
      if (!original) {
        throw attendanceErrorWithStatus("NOT_FOUND", 404, {
          correctsEventId: "not_found",
        });
      }
      correctsEventId = original.id;
    }
    const context = await resolveInstantContext(db, employee, occurredAt, {
      siteId: input.siteId ?? null,
      tenantId: actor.tenantId,
    });
    const key =
      typeof options.key === "string" && options.key.trim().length > 0
        ? `manual:${options.key.trim()}`
        : null;
    if (key) {
      const existing = await db.attendanceEvent.findFirst({
        where: {
          tenantId: actor.tenantId,
          employeeId: employee.id,
          idempotencyKey: key,
        },
      });
      if (existing) {
        const day = await recomputeAttendanceDay(db, {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          workDate: context.workDateDate,
          now,
        });
        return { event: serializeAttendanceEvent(existing), day };
      }
    }
    const duplicate = await db.attendanceEvent.findFirst({
      where: {
        employeeId: employee.id,
        eventType: input.eventType,
        occurredAt,
        sourceType: "ADMIN",
      },
      select: { id: true },
    });
    if (duplicate) {
      throw attendanceErrorWithStatus("CONFLICT_STATE", 409, {
        event: "duplicate",
      });
    }
    let created: AttendanceEvent | null = null;
    await db.$executeRawUnsafe("SAVEPOINT attendance_manual_event");
    try {
      created = await db.attendanceEvent.create({
        data: {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          eventType: input.eventType,
          sourceType: "ADMIN",
          occurredAt,
          receivedAt: now,
          workMode: input.workMode ?? null,
          siteId: input.siteId ?? context.site?.id ?? null,
          normalizedStatus: "VALID",
          correctsEventId,
          idempotencyKey: key,
          createdBy: actor.userId,
        },
      });
      await db.$executeRawUnsafe("RELEASE SAVEPOINT attendance_manual_event");
    } catch (error) {
      await db.$executeRawUnsafe(
        "ROLLBACK TO SAVEPOINT attendance_manual_event",
      );
      await db.$executeRawUnsafe("RELEASE SAVEPOINT attendance_manual_event");
      if (isUniqueViolation(error)) {
        throw attendanceErrorWithStatus("CONFLICT_STATE", 409, {
          event: "duplicate",
        });
      }
      throw error;
    }
    if (!created) {
      throw attendanceErrorWithStatus("CONFLICT_STATE", 409, {
        event: "duplicate",
      });
    }
    await writeAudit(db, {
      ctx: actor,
      tenantId: employee.tenantId,
      companyId: employee.companyId,
      action: "ATTENDANCE_CORRECTED",
      entityType: "AttendanceEvent",
      entityId: created.id,
      after: serializeAttendanceEvent(created),
      reason: input.reason ?? null,
    });
    const day = await recomputeAttendanceDay(db, {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      workDate: context.workDateDate,
      now,
    });
    return { event: serializeAttendanceEvent(created), day };
  });
}
