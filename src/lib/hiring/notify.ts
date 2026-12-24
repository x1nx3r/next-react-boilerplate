import type { Prisma } from "@/generated/prisma/client";
import type { ApplicationStatus } from "@/generated/prisma/client";
import { getPublicStageLabels } from "@/lib/hiring/config";
import { resolvePublicStageLabel } from "@/lib/hiring/state";
import { notify } from "@/lib/notifications/notify";
import { getTemplate } from "@/lib/notifications/templates";
/**
 * Sends a generic portal message to the candidate linked to the application.
 * Uses the tenant's active `application.stage_changed` template (seeded in
 * en/id) and falls back to a built-in generic template when a tenant has no
 * template row. Internal notes and scores are never included; only the public
 * stage label is passed.
 */
export async function notifyCandidateStageChanged(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    candidateId: string;
    applicationId: string;
    vacancyTitle: string;
    stage: string;
    status: ApplicationStatus;
  },
): Promise<void> {
  const candidate = await tx.candidate.findFirst({
    where: { id: input.candidateId, tenantId: input.tenantId },
    select: { externalSubject: true },
  });
  if (!candidate?.externalSubject) return;
  const user = await tx.user.findFirst({
    where: {
      id: candidate.externalSubject,
      tenantId: input.tenantId,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  if (!user) return;
  let locale = "en";
  let template = await getTemplate(
    input.tenantId,
    "application.stage_changed",
    "IN_APP",
    locale,
    tx,
  );
  if (!template) {
    locale = "id";
    template = await getTemplate(
      input.tenantId,
      "application.stage_changed",
      "IN_APP",
      locale,
      tx,
    );
  }
  const resolvedLocale = template ? locale : "en";
  const labels = await getPublicStageLabels(input.tenantId, tx);
  const stageLabel = resolvePublicStageLabel({
    stage: input.stage,
    status: input.status,
    labels,
  });
  await notify(
    {
      tenantId: input.tenantId,
      userIds: [user.id],
      templateCode: "application.stage_changed",
      variables: {
        application_id: input.applicationId,
        vacancy_title: input.vacancyTitle,
        stage_label: stageLabel,
      },
      channels: ["IN_APP"],
      locale: resolvedLocale,
      fallbackTemplate: {
        subject: "Application status updated",
        body: "Your application for {{vacancy_title}} is now: {{stage_label}}.",
        locale: resolvedLocale,
      },
    },
    tx,
  );
}
