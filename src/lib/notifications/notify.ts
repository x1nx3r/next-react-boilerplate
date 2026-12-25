import { logUnexpectedError } from "@/lib/platform/logging";
import type { Prisma } from "@/generated/prisma/client";
import { sendNotificationEmail } from "@/lib/notifications/email";
import {
  getTemplate,
  renderTemplate,
  type NotificationChannelValue,
} from "@/lib/notifications/templates";
import { getConfigValue } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { toJsonValue } from "@/lib/platform/json";

export type NotifyFallbackTemplate = {
  subject?: string | null;
  body: string;
  locale?: string;
};
export type NotifyInput = {
  tenantId: string;
  userIds: readonly string[];
  templateCode: string;
  variables?: Record<string, unknown>;
  channels?: readonly NotificationChannelValue[];
  mandatory?: boolean;
  locale?: string;
  fallbackTemplate?: NotifyFallbackTemplate;
};

export type NotificationSummary = {
  created: number;
  sent: number;
  failed: number;
  skipped: number;
};

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    // Only persist short machine codes; SMTP/transport messages can contain
    // recipient addresses or provider internals.
    if (/^[a-z][a-z0-9_]{0,63}$/.test(message)) return message;
  }
  return "delivery_failed";
}

function resolveLocale(
  input: NotifyInput,
  variables: Record<string, unknown>,
): string {
  if (typeof input.locale === "string" && input.locale.trim().length > 0) {
    return input.locale.trim().toLowerCase();
  }
  const variableLocale = variables.locale;
  if (typeof variableLocale === "string" && variableLocale.trim().length > 0) {
    return variableLocale.trim().toLowerCase();
  }
  return "en";
}

async function emailEnabledFor(
  tenantId: string,
  tx?: Prisma.TransactionClient,
): Promise<boolean> {
  const value = (await getConfigValue(
    tenantId,
    null,
    "NOTIFICATION",
    "email_enabled",
    tx,
  )) as boolean | null;
  return value === true;
}

/**
 * Creates per-recipient NotificationMessage rows. Failures are captured on the
 * message row (FAILED/SKIPPED) and never thrown to the caller.
 */
export async function notify(
  input: NotifyInput,
  tx?: Prisma.TransactionClient,
): Promise<NotificationSummary> {
  const summary: NotificationSummary = {
    created: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
  };
  try {
    if (
      !input ||
      typeof input.tenantId !== "string" ||
      input.tenantId.length === 0 ||
      typeof input.templateCode !== "string" ||
      input.templateCode.trim().length === 0 ||
      !Array.isArray(input.userIds)
    ) {
      return summary;
    }
    const userIds = [
      ...new Set(
        input.userIds.filter(
          (id): id is string => typeof id === "string" && id.length > 0,
        ),
      ),
    ];
    if (userIds.length === 0) return summary;
    const channels: NotificationChannelValue[] =
      Array.isArray(input.channels) && input.channels.length > 0
        ? [...new Set(input.channels)]
        : ["IN_APP"];
    const variables = input.variables ?? {};
    const locale = resolveLocale(input, variables);
    const db = tx ?? getPlatformPrisma();
    const recipients = await db.user.findMany({
      where: { tenantId: input.tenantId, id: { in: userIds } },
      select: { id: true, email: true },
    });
    if (recipients.length === 0) return summary;
    const emailEnabled = channels.includes("EMAIL")
      ? await emailEnabledFor(input.tenantId, tx)
      : false;

    for (const recipient of recipients) {
      for (const channel of channels) {
        try {
          const rowTemplate = await getTemplate(
            input.tenantId,
            input.templateCode.trim(),
            channel,
            locale,
            tx,
          );
          const fallbackBody =
            typeof input.fallbackTemplate?.body === "string"
              ? input.fallbackTemplate.body
              : "";
          const template =
            rowTemplate ??
            (fallbackBody.trim().length > 0
              ? {
                  subject: input.fallbackTemplate?.subject ?? null,
                  body: fallbackBody,
                  locale: input.fallbackTemplate?.locale ?? locale,
                }
              : null);
          const payload = toJsonValue(variables);
          if (!template) {
            await db.notificationMessage.create({
              data: {
                tenantId: input.tenantId,
                userId: recipient.id,
                templateCode: input.templateCode.trim(),
                channel,
                status: "FAILED",
                locale,
                subject: null,
                body: null,
                payload,
                attempts: 0,
                error: "template_not_found",
              },
            });
            summary.created += 1;
            summary.failed += 1;
            continue;
          }
          const subject = template.subject
            ? renderTemplate(template.subject, variables)
            : null;
          const body = renderTemplate(template.body, variables);

          if (channel === "IN_APP") {
            await db.notificationMessage.create({
              data: {
                tenantId: input.tenantId,
                userId: recipient.id,
                templateCode: input.templateCode.trim(),
                channel,
                status: "SENT",
                locale: template.locale,
                subject,
                body,
                payload,
                attempts: 0,
                sentAt: new Date(),
              },
            });
            summary.created += 1;
            summary.sent += 1;
            continue;
          }

          if (!emailEnabled) {
            await db.notificationMessage.create({
              data: {
                tenantId: input.tenantId,
                userId: recipient.id,
                templateCode: input.templateCode.trim(),
                channel,
                status: "SKIPPED",
                locale: template.locale,
                subject,
                body,
                payload,
                attempts: 0,
                error: "email_disabled",
              },
            });
            summary.created += 1;
            summary.skipped += 1;
            continue;
          }

          try {
            await sendNotificationEmail({
              to: recipient.email,
              subject: subject ?? "",
              body,
            });
            await db.notificationMessage.create({
              data: {
                tenantId: input.tenantId,
                userId: recipient.id,
                templateCode: input.templateCode.trim(),
                channel,
                status: "SENT",
                locale: template.locale,
                subject,
                body,
                payload,
                attempts: 1,
                sentAt: new Date(),
              },
            });
            summary.created += 1;
            summary.sent += 1;
          } catch (error) {
            await db.notificationMessage.create({
              data: {
                tenantId: input.tenantId,
                userId: recipient.id,
                templateCode: input.templateCode.trim(),
                channel,
                status: "FAILED",
                locale: template.locale,
                subject,
                body,
                payload,
                attempts: 1,
                error: errorMessage(error),
              },
            });
            summary.created += 1;
            summary.failed += 1;
          }
        } catch (error) {
          summary.failed += 1;
          logUnexpectedError("notifications.channel", error, { channel });
        }
      }
    }
  } catch (error) {
    logUnexpectedError("notifications.notify", error);
  }
  return summary;
}

export type RetryOptions = { tenantId?: string };

/**
 * Retries FAILED email messages younger than 24h with attempts < 3.
 * Never throws; designed for the notification.retry job.
 */
export async function retryFailedEmailNotifications(
  now: Date = new Date(),
  options: RetryOptions = {},
  tx?: Prisma.TransactionClient,
): Promise<NotificationSummary & { attempted: number }> {
  const summary = {
    attempted: 0,
    created: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
  };
  try {
    const db = tx ?? getPlatformPrisma();
    const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const messages = await db.notificationMessage.findMany({
      where: {
        channel: "EMAIL",
        status: "FAILED",
        attempts: { lt: 3 },
        createdAt: { gt: cutoff },
        ...(options.tenantId ? { tenantId: options.tenantId } : {}),
      },
      include: { user: { select: { email: true, tenantId: true } } },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    for (const message of messages) {
      summary.attempted += 1;
      const attempts = message.attempts + 1;
      try {
        const emailEnabled = await emailEnabledFor(message.tenantId, tx);
        if (!emailEnabled) {
          await db.notificationMessage.update({
            where: { id: message.id },
            data: { status: "SKIPPED", error: "email_disabled", attempts },
          });
          summary.skipped += 1;
          continue;
        }
        if (!message.user || message.user.tenantId !== message.tenantId) {
          throw new Error("recipient_unavailable");
        }
        await sendNotificationEmail({
          to: message.user.email,
          subject: message.subject ?? "",
          body: message.body ?? "",
        });
        await db.notificationMessage.update({
          where: { id: message.id },
          data: { status: "SENT", sentAt: now, error: null, attempts },
        });
        summary.sent += 1;
      } catch (error) {
        await db.notificationMessage.update({
          where: { id: message.id },
          data: {
            status: "FAILED",
            error: errorMessage(error),
            attempts,
          },
        });
        summary.failed += 1;
      }
    }
  } catch (error) {
    logUnexpectedError("notifications.retry", error);
  }
  return summary;
}
