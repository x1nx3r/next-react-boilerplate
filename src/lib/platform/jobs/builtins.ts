import { cleanupExpiredIdempotencyKeys } from "@/lib/platform/idempotency";
import { dispatchEvents } from "@/lib/platform/outbox";
import { registerJob } from "@/lib/platform/jobs/registry";
export function registerBuiltInJobs(): void {
  registerJob("outbox.dispatch", async (now) => dispatchEvents(now));
  registerJob("idempotency.cleanup", async (now) => {
    const deleted = await cleanupExpiredIdempotencyKeys(now);
    return { deleted };
  });
  registerJob("notification.retry", async (now) =>
    (await import("@/lib/notifications/notify")).retryFailedEmailNotifications(
      now,
    ),
  );
  registerJob("people.import", async (now) =>
    (await import("@/lib/people/import")).runEmployeeImportJob(now),
  );
  registerJob("export.process", async (now) =>
    (await import("@/lib/reporting/export")).runExportProcessJob(now),
  );
  registerJob("export.expire", async (now) =>
    (await import("@/lib/reporting/export")).runExportExpireJob(now),
  );
  registerJob("workflow.sla", async (now) =>
    (await import("@/lib/workflow/slaJob")).runWorkflowSlaJob(now),
  );
  registerJob("leave.accrual", async (now) =>
    (await import("@/lib/attendance/leave-accrual")).runLeaveAccrualJob(now),
  );
  registerJob("workflow.retryCompletions", async (now) =>
    (
      await import("@/lib/workflow/completionRetryJob")
    ).runWorkflowCompletionRetryJob(now),
  );
  registerJob("employment.applyScheduledEvents", async (now) =>
    (await import("@/lib/people/employment-events")).runApplyScheduledEventsJob(
      now,
    ),
  );
  registerJob("attendance.missingPunch", async (now) =>
    (
      await import("@/lib/attendance/missing-punch")
    ).runAttendanceMissingPunchJob(now),
  );
  registerJob("hiring.expireOffers", async (now) =>
    (await import("@/lib/hiring/offers")).expireOffers(now),
  );
  registerJob("hiring.interviewReminders", async (now) =>
    (await import("@/lib/hiring/interviews")).runInterviewReminders(now),
  );
  registerJob("identity.syncEmploymentStatus", async (now) =>
    (
      await import("@/lib/identity/provisioning")
    ).runIdentitySyncEmploymentStatusJob(now),
  );
}
