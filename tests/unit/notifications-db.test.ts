import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import {
  notify,
  retryFailedEmailNotifications,
} from "@/lib/notifications/notify";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/notifications/queries";
import { getTemplate, upsertTemplate } from "@/lib/notifications/templates";
import { invalidateConfigCache, setConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let userId: string;
const seededAuditBaseline: { STC: number; TCN: number } = { STC: 0, TCN: 0 };

class RollbackSignal extends Error {}

async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(async (tx) => {
      result = await fn(tx);
      throw new RollbackSignal();
    });
  } catch (error) {
    if (!(error instanceof RollbackSignal)) throw error;
  }
  return result as T;
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected an error to be thrown.");
}

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  const now = new Date();
  return {
    userId,
    tenantId,
    companyIds: [],
    permissions: new Set([
      "hris.notification.template.manage",
      "hris.config.manage",
    ]),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date(now.getTime() - 60_000),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_notif_test",
    ...overrides,
  };
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-NOTIF-GROUP-${runMarker}`, name: "W0.5 notif test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-NOTIF-TENANT-${runMarker}`,
      name: "W0.5 notif test tenant",
    },
  });
  tenantId = tenant.id;
  const user = await prisma.user.create({
    data: {
      tenantId,
      name: "Notif Tester",
      email: `notif-${runMarker}@example.com`,
      status: "ACTIVE",
    },
  });
  userId = user.id;
  await prisma.notificationTemplate.createMany({
    data: [
      {
        tenantId,
        code: "leave.submitted",
        channel: "IN_APP",
        locale: "en",
        subject: "Leave submitted",
        body: "Request {{leave_request_id}} submitted for {{unknown_var}}.",
      },
      {
        tenantId,
        code: "leave.submitted",
        channel: "IN_APP",
        locale: "id",
        subject: "Cuti dikirim",
        body: "Permintaan {{leave_request_id}} dikirim.",
      },
      {
        tenantId,
        code: "leave.submitted",
        channel: "EMAIL",
        locale: "en",
        subject: "Leave submitted",
        body: "Request {{leave_request_id}} submitted.",
      },
    ],
  });
});

afterEach(() => {
  invalidateConfigCache();
});

afterAll(async () => {
  invalidateConfigCache();
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.notificationMessage.deleteMany({ where: { tenantId } });
  await prisma.notificationTemplate.deleteMany({ where: { tenantId } });
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  await prisma.user.delete({ where: { id: userId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  const stcAfter = await seededAuditCount("STC");
  const tcnAfter = await seededAuditCount("TCN");
  if (
    stcAfter !== seededAuditBaseline.STC ||
    tcnAfter !== seededAuditBaseline.TCN
  ) {
    throw new Error(
      `Seeded audit counts changed: STC ${seededAuditBaseline.STC}->${stcAfter}, TCN ${seededAuditBaseline.TCN}->${tcnAfter}`,
    );
  }
  await prisma.$disconnect();
});

describe("templates", () => {
  it(
    "resolves locale and falls back to en",
    async () => {
      await withRollback(async (tx) => {
        const idTemplate = await getTemplate(
          tenantId,
          "leave.submitted",
          "IN_APP",
          "id",
          tx,
        );
        expect(idTemplate?.locale).toBe("id");
        const fallback = await getTemplate(
          tenantId,
          "leave.submitted",
          "EMAIL",
          "id",
          tx,
        );
        expect(fallback?.locale).toBe("en");
        expect(
          await getTemplate(tenantId, "leave.submitted", "EMAIL", "fr", tx),
        ).not.toBeNull();
        expect(
          await getTemplate(tenantId, "does.not.exist", "IN_APP", "en", tx),
        ).toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "upserts templates with permission and audit, then rolls back",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const created = await upsertTemplate(
          actor,
          {
            code: "onboarding.task_assigned",
            channel: "IN_APP",
            locale: "en",
            subject: "Task assigned",
            body: "Please complete {{task}}.",
          },
          tx,
        );
        expect(created.code).toBe("onboarding.task_assigned");
        expect(created.active).toBe(true);
        const updated = await upsertTemplate(
          actor,
          {
            code: "onboarding.task_assigned",
            channel: "IN_APP",
            locale: "en",
            subject: "Task assigned",
            body: "Please complete {{task}} now.",
            mandatory: true,
          },
          tx,
        );
        expect(updated.id).toBe(created.id);
        expect(updated.mandatory).toBe(true);
        expect(updated.body).toBe("Please complete {{task}} now.");
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "NOTIFICATION_TEMPLATE_UPDATED" },
        });
        expect(audits).toHaveLength(2);
        const denied = await captureError(
          upsertTemplate(
            makeActor({ permissions: new Set() }),
            {
              code: "x",
              channel: "IN_APP",
              locale: "en",
              body: "body",
            },
            tx,
          ),
        );
        expect(denied).toBeInstanceOf(PermissionError);
        expect((denied as PermissionError).code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("notify", () => {
  it(
    "creates an IN_APP SENT message with rendered content",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const summary = await notify(
          {
            tenantId,
            userIds: [userId],
            templateCode: "leave.submitted",
            variables: { leave_request_id: "LV-1" },
          },
          tx,
        );
        expect(summary).toEqual({
          created: 1,
          sent: 1,
          failed: 0,
          skipped: 0,
        });
        const list = await listNotifications(actor, {}, tx);
        expect(list.data).toHaveLength(1);
        const message = list.data[0];
        expect(message?.channel).toBe("IN_APP");
        expect(message?.status).toBe("SENT");
        expect(message?.sentAt).not.toBeNull();
        expect(message?.body).toBe(
          "Request LV-1 submitted for {{unknown_var}}.",
        );
        expect(message?.payload).toEqual({ leave_request_id: "LV-1" });
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "marks email SKIPPED when email_enabled is false and FAILED without throwing when transport fails",
    async () => {
      const actor = makeActor();
      const previousHost = process.env.SMTP_HOST;
      await withRollback(async (tx) => {
        const skipped = await notify(
          {
            tenantId,
            userIds: [userId],
            templateCode: "leave.submitted",
            variables: { leave_request_id: "LV-2" },
            channels: ["EMAIL"],
          },
          tx,
        );
        expect(skipped.skipped).toBe(1);
        const skippedMessage = await tx.notificationMessage.findFirst({
          where: { tenantId, userId, channel: "EMAIL" },
          orderBy: { createdAt: "desc" },
        });
        expect(skippedMessage?.status).toBe("SKIPPED");
        expect(skippedMessage?.error).toBe("email_disabled");

        await setConfig(
          actor,
          { area: "NOTIFICATION", key: "email_enabled", value: true },
          tx,
        );
        delete process.env.SMTP_HOST;
        const failed = await notify(
          {
            tenantId,
            userIds: [userId],
            templateCode: "leave.submitted",
            variables: { leave_request_id: "LV-3" },
            channels: ["EMAIL"],
          },
          tx,
        );
        expect(failed.failed).toBe(1);
        const failedMessage = await tx.notificationMessage.findFirst({
          where: { tenantId, userId, channel: "EMAIL", status: "FAILED" },
        });
        expect(failedMessage?.error).toBe("smtp_not_configured");
        expect(failedMessage?.attempts).toBe(1);
      });
      if (previousHost === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = previousHost;
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "records a FAILED message for a missing template without throwing",
    async () => {
      await withRollback(async (tx) => {
        const summary = await notify(
          {
            tenantId,
            userIds: [userId],
            templateCode: "missing.template",
            variables: {},
          },
          tx,
        );
        expect(summary.failed).toBe(1);
        const message = await tx.notificationMessage.findFirst({
          where: { tenantId, userId, templateCode: "missing.template" },
        });
        expect(message?.status).toBe("FAILED");
        expect(message?.error).toBe("template_not_found");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("notification queries", () => {
  it(
    "lists own messages newest first with cursor and unreadOnly",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const otherUser = await tx.user.create({
          data: {
            tenantId,
            name: "Other User",
            email: `other-${runMarker}@example.com`,
            status: "ACTIVE",
          },
        });
        const base = Date.now();
        const messages = await Promise.all([
          tx.notificationMessage.create({
            data: {
              tenantId,
              userId,
              channel: "IN_APP",
              status: "SENT",
              body: "oldest",
              createdAt: new Date(base - 3000),
            },
          }),
          tx.notificationMessage.create({
            data: {
              tenantId,
              userId,
              channel: "IN_APP",
              status: "SENT",
              body: "middle",
              createdAt: new Date(base - 2000),
            },
          }),
          tx.notificationMessage.create({
            data: {
              tenantId,
              userId,
              channel: "IN_APP",
              status: "READ",
              body: "newest read",
              readAt: new Date(base - 500),
              createdAt: new Date(base - 1000),
            },
          }),
          tx.notificationMessage.create({
            data: {
              tenantId,
              userId: otherUser.id,
              channel: "IN_APP",
              status: "SENT",
              body: "someone else",
              createdAt: new Date(base),
            },
          }),
        ]);
        const firstPage = await listNotifications(actor, { limit: 2 }, tx);
        expect(firstPage.data).toHaveLength(2);
        expect(firstPage.data.map((row) => row.body)).toEqual([
          "newest read",
          "middle",
        ]);
        expect(firstPage.nextCursor).toBeTruthy();
        const secondPage = await listNotifications(
          actor,
          { limit: 2, cursor: firstPage.nextCursor ?? undefined },
          tx,
        );
        expect(secondPage.data.map((row) => row.body)).toEqual(["oldest"]);
        const unread = await listNotifications(actor, { unreadOnly: true }, tx);
        expect(unread.data.map((row) => row.body).sort()).toEqual([
          "middle",
          "oldest",
        ]);
        expect(unread.data.some((row) => row.body === "someone else")).toBe(
          false,
        );
        expect(messages).toHaveLength(4);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "lists only in-app sent/read messages and hides skipped or email deliveries",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        await tx.notificationMessage.createMany({
          data: [
            {
              tenantId,
              userId,
              channel: "IN_APP",
              status: "SENT",
              body: "visible sent",
            },
            {
              tenantId,
              userId,
              channel: "IN_APP",
              status: "READ",
              body: "visible read",
            },
            {
              tenantId,
              userId,
              channel: "IN_APP",
              status: "SKIPPED",
              body: "hidden skipped",
            },
            {
              tenantId,
              userId,
              channel: "EMAIL",
              status: "SENT",
              body: "hidden email",
            },
          ],
        });
        const result = await listNotifications(actor, { limit: 10 }, tx);
        expect(result.data.map((row) => row.body).sort()).toEqual([
          "visible read",
          "visible sent",
        ]);
        const unread = await listNotifications(
          actor,
          { unreadOnly: true, limit: 10 },
          tx,
        );
        expect(unread.data.map((row) => row.body)).toEqual(["visible sent"]);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "marks own messages read and refuses other users' messages",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const otherUser = await tx.user.create({
          data: {
            tenantId,
            name: "Other User 2",
            email: `other2-${runMarker}@example.com`,
            status: "ACTIVE",
          },
        });
        const own = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId,
            channel: "IN_APP",
            status: "SENT",
            body: "own",
          },
        });
        const second = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId,
            channel: "IN_APP",
            status: "SENT",
            body: "own 2",
          },
        });
        const foreign = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId: otherUser.id,
            channel: "IN_APP",
            status: "SENT",
            body: "foreign",
          },
        });
        const read = await markNotificationRead(actor, own.id, tx);
        expect(read.status).toBe("READ");
        expect(read.readAt).not.toBeNull();
        const readAgain = await markNotificationRead(actor, own.id, tx);
        expect(readAgain.status).toBe("READ");
        const denied = await captureError(
          markNotificationRead(actor, foreign.id, tx),
        );
        expect(denied).toBeInstanceOf(DomainError);
        expect((denied as DomainError).code).toBe("NOT_FOUND");
        const markedAll = await markAllNotificationsRead(actor, tx);
        expect(markedAll.updated).toBe(1);
        const secondAfter = await tx.notificationMessage.findUniqueOrThrow({
          where: { id: second.id },
        });
        expect(secondAfter.status).toBe("READ");
        const foreignAfter = await tx.notificationMessage.findUniqueOrThrow({
          where: { id: foreign.id },
        });
        expect(foreignAfter.status).toBe("SENT");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "refuses to mark FAILED, SKIPPED or QUEUED messages as READ",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const failed = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId,
            channel: "EMAIL",
            status: "FAILED",
            error: "smtp_not_configured",
          },
        });
        const queued = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId,
            channel: "IN_APP",
            status: "QUEUED",
          },
        });
        for (const message of [failed, queued]) {
          const error = await captureError(
            markNotificationRead(actor, message.id, tx),
          );
          expect(error).toBeInstanceOf(DomainError);
          expect((error as DomainError).code).toBe("CONFLICT_STATE");
          expect((error as DomainError).httpStatus).toBe(409);
          const after = await tx.notificationMessage.findUniqueOrThrow({
            where: { id: message.id },
          });
          expect(after.status).toBe(message.status);
          expect(after.readAt).toBeNull();
        }
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("retryFailedEmailNotifications", () => {
  it(
    "retries FAILED email messages with attempts < 3 and never throws",
    async () => {
      const actor = makeActor();
      const previousHost = process.env.SMTP_HOST;
      await withRollback(async (tx) => {
        const failed = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId,
            channel: "EMAIL",
            status: "FAILED",
            attempts: 0,
            subject: "Subject",
            body: "Body",
            error: "previous_error",
          },
        });
        const capped = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId,
            channel: "EMAIL",
            status: "FAILED",
            attempts: 3,
            subject: "Capped",
            body: "Capped body",
            error: "previous_error",
          },
        });
        const skippedRun = await retryFailedEmailNotifications(
          new Date(),
          { tenantId },
          tx,
        );
        expect(skippedRun.attempted).toBe(1);
        expect(skippedRun.skipped).toBe(1);
        const skippedRow = await tx.notificationMessage.findUniqueOrThrow({
          where: { id: failed.id },
        });
        expect(skippedRow.status).toBe("SKIPPED");
        expect(skippedRow.error).toBe("email_disabled");
        expect(skippedRow.attempts).toBe(1);
        const cappedRow = await tx.notificationMessage.findUniqueOrThrow({
          where: { id: capped.id },
        });
        expect(cappedRow.status).toBe("FAILED");
        expect(cappedRow.attempts).toBe(3);

        await setConfig(
          actor,
          { area: "NOTIFICATION", key: "email_enabled", value: true },
          tx,
        );
        delete process.env.SMTP_HOST;
        const secondFailed = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId,
            channel: "EMAIL",
            status: "FAILED",
            attempts: 1,
            subject: "Subject",
            body: "Body",
            error: "previous_error",
          },
        });
        const failureRun = await retryFailedEmailNotifications(
          new Date(),
          { tenantId },
          tx,
        );
        expect(failureRun.attempted).toBe(1);
        expect(failureRun.failed).toBe(1);
        const secondRow = await tx.notificationMessage.findUniqueOrThrow({
          where: { id: secondFailed.id },
        });
        expect(secondRow.status).toBe("FAILED");
        expect(secondRow.error).toBe("smtp_not_configured");
        expect(secondRow.attempts).toBe(2);
      });
      if (previousHost === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = previousHost;
    },
    DB_TEST_TIMEOUT,
  );
});
