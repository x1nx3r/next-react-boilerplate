import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";

export type ListNotificationsOptions = {
  unreadOnly?: boolean;
  limit?: number;
  cursor?: string;
};

function requireActorIdentity(actor: ActorContext): void {
  if (!actor || typeof actor.userId !== "string" || !actor.tenantId) {
    throw domainError("UNAUTHORIZED");
  }
}

function assertWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify notifications.",
    );
  }
}

function encodeCursor(message: { createdAt: Date; id: string }): string {
  return `${message.createdAt.toISOString()}|${message.id}`;
}

function decodeCursor(
  cursor: string | undefined,
): { createdAt: Date; id: string } | null {
  if (!cursor) return null;
  const separator = cursor.lastIndexOf("|");
  if (separator <= 0) return null;
  const createdAt = new Date(cursor.slice(0, separator));
  const id = cursor.slice(separator + 1);
  if (Number.isNaN(createdAt.getTime()) || id.length === 0) return null;
  return { createdAt, id };
}

export async function listNotifications(
  actor: ActorContext,
  options: ListNotificationsOptions = {},
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  const db = tx ?? getPlatformPrisma();
  const limit = Math.min(Math.max(options.limit ?? 20, 1), TABLE_PAGE_SIZE_MAX);
  const where: Prisma.NotificationMessageWhereInput = {
    tenantId: actor.tenantId,
    userId: actor.userId,
    channel: "IN_APP",
    status: options.unreadOnly ? "SENT" : { in: ["SENT", "READ"] },
  };
  const decoded = decodeCursor(options.cursor);
  if (decoded) {
    where.AND = [
      {
        OR: [
          { createdAt: { lt: decoded.createdAt } },
          { createdAt: decoded.createdAt, id: { lt: decoded.id } },
        ],
      },
    ];
  }
  const rows = await db.notificationMessage.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const last = data[data.length - 1];
  return {
    data,
    nextCursor: hasMore && last ? encodeCursor(last) : null,
  };
}

export async function markNotificationRead(
  actor: ActorContext,
  notificationId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertWritable(actor);
  if (typeof notificationId !== "string" || notificationId.length === 0) {
    throw domainError("VALIDATION_FAILED", { id: "must_not_be_empty" });
  }
  const db = tx ?? getPlatformPrisma();
  const existing = await db.notificationMessage.findFirst({
    where: {
      id: notificationId,
      userId: actor.userId,
      tenantId: actor.tenantId,
    },
  });
  if (!existing) throw domainError("NOT_FOUND");
  if (existing.status === "READ") return existing;
  if (existing.status !== "SENT") {
    throw domainError("CONFLICT_STATE", {
      status: "must_be_sent_before_read",
    });
  }
  return db.notificationMessage.update({
    where: { id: existing.id },
    data: { status: "READ", readAt: new Date() },
  });
}

export async function markAllNotificationsRead(
  actor: ActorContext,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertWritable(actor);
  const db = tx ?? getPlatformPrisma();
  const result = await db.notificationMessage.updateMany({
    where: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      channel: "IN_APP",
      status: "SENT",
    },
    data: { status: "READ", readAt: new Date() },
  });
  return { updated: result.count };
}
