import { logUnexpectedError } from "@/lib/platform/logging";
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
async function findCandidateUserId(
  tx: Prisma.TransactionClient,
  tenantId: string,
  candidateId: string,
): Promise<string | null> {
  const candidate = await tx.candidate.findFirst({
    where: { id: candidateId, tenantId },
    select: { externalSubject: true },
  });
  if (!candidate?.externalSubject) return null;
  const user = await tx.user.findFirst({
    where: {
      id: candidate.externalSubject,
      tenantId,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  return user?.id ?? null;
}

async function findEmployeeUserIds(
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeIds: readonly string[],
): Promise<string[]> {
  if (employeeIds.length === 0) return [];
  const employees = await tx.employee.findMany({
    where: { tenantId, id: { in: [...new Set(employeeIds)] } },
    select: { id: true, person: { select: { personalEmail: true } } },
  });
  const emails = employees
    .map((employee) => employee.person.personalEmail?.trim().toLowerCase())
    .filter((email): email is string => Boolean(email));
  if (emails.length === 0) return [];
  const users = await tx.user.findMany({
    where: {
      tenantId,
      status: "ACTIVE",
      OR: emails.map((email) => ({
        email: { equals: email, mode: "insensitive" as const },
      })),
    },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

async function findRoleUserIds(
  tx: Prisma.TransactionClient,
  tenantId: string,
  companyId: string | null,
  roleCodes: readonly string[],
): Promise<string[]> {
  if (roleCodes.length === 0) return [];
  const now = new Date();
  const assignments = await tx.userRole.findMany({
    where: {
      role: { code: { in: [...roleCodes] } },
      effectiveFrom: { lte: now },
      AND: [
        { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
        {
          OR: [{ companyId: null }, ...(companyId ? [{ companyId }] : [])],
        },
      ],
      user: { tenantId, status: "ACTIVE" },
    },
    select: { userId: true },
  });
  return [...new Set(assignments.map((assignment) => assignment.userId))];
}

async function sendHiringNotification(
  tx: Prisma.TransactionClient,
  input: Parameters<typeof notify>[0],
): Promise<void> {
  try {
    await notify(input, tx);
  } catch (error) {
    logUnexpectedError("hiring.notification", error);
  }
}

export async function notifyInterviewEvent(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    candidateId: string;
    applicationId: string;
    interviewId: string;
    vacancyTitle: string;
    scheduledAt: Date;
    interviewerEmployeeIds: readonly string[];
    templateCode: string;
    fallbackSubject: string;
    fallbackBody: string;
  },
): Promise<void> {
  const variables = {
    interview_id: input.interviewId,
    application_id: input.applicationId,
    vacancy_title: input.vacancyTitle,
    scheduled_at: input.scheduledAt.toISOString(),
  };
  const candidateUserId = await findCandidateUserId(
    tx,
    input.tenantId,
    input.candidateId,
  );
  if (candidateUserId) {
    await sendHiringNotification(tx, {
      tenantId: input.tenantId,
      userIds: [candidateUserId],
      templateCode: input.templateCode,
      variables,
      channels: ["EMAIL"],
      locale: "en",
      fallbackTemplate: {
        subject: input.fallbackSubject,
        body: input.fallbackBody,
        locale: "en",
      },
    });
  }
  const interviewerUserIds = await findEmployeeUserIds(
    tx,
    input.tenantId,
    input.interviewerEmployeeIds,
  );
  if (interviewerUserIds.length > 0) {
    await sendHiringNotification(tx, {
      tenantId: input.tenantId,
      userIds: interviewerUserIds,
      templateCode: input.templateCode,
      variables,
      channels: ["IN_APP"],
      locale: "en",
      fallbackTemplate: {
        subject: input.fallbackSubject,
        body: input.fallbackBody,
        locale: "en",
      },
    });
  }
}

export async function notifyOfferSent(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    candidateId: string;
    applicationId: string;
    offerId: string;
    vacancyTitle: string;
    deliveryChannel: "EMAIL" | "PORTAL";
  },
): Promise<void> {
  const candidateUserId = await findCandidateUserId(
    tx,
    input.tenantId,
    input.candidateId,
  );
  if (!candidateUserId) return;
  const channels =
    input.deliveryChannel === "EMAIL"
      ? (["EMAIL", "IN_APP"] as const)
      : (["IN_APP"] as const);
  await sendHiringNotification(tx, {
    tenantId: input.tenantId,
    userIds: [candidateUserId],
    templateCode: "offer.sent",
    variables: {
      offer_id: input.offerId,
      application_id: input.applicationId,
      vacancy_title: input.vacancyTitle,
    },
    channels: [...channels],
    locale: "en",
    fallbackTemplate: {
      subject: "Offer letter sent",
      body: "Your offer letter for {{vacancy_title}} has been sent.",
      locale: "en",
    },
  });
}

export async function notifyOfferExpired(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    companyId: string | null;
    offerId: string;
    applicationId: string;
    vacancyTitle: string;
    createdByUserId?: string | null;
  },
): Promise<void> {
  const roleUsers = await findRoleUserIds(tx, input.tenantId, input.companyId, [
    "HRIS-ROLE-005",
    "HRIS-ROLE-003",
  ]);
  const userIds = new Set(roleUsers);
  if (input.createdByUserId) {
    const creator = await tx.user.findFirst({
      where: {
        id: input.createdByUserId,
        tenantId: input.tenantId,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (creator) userIds.add(creator.id);
  }
  if (userIds.size === 0) return;
  await sendHiringNotification(tx, {
    tenantId: input.tenantId,
    userIds: [...userIds],
    templateCode: "offer.expired",
    variables: {
      offer_id: input.offerId,
      application_id: input.applicationId,
      vacancy_title: input.vacancyTitle,
    },
    channels: ["IN_APP"],
    locale: "en",
    fallbackTemplate: {
      subject: "Offer expired",
      body: "Offer {{offer_id}} for {{vacancy_title}} has expired.",
      locale: "en",
    },
  });
}

export async function notifyApplicationConverted(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    companyId: string | null;
    applicationId: string;
    employeeId: string;
    employeeCode: string;
    vacancyTitle: string;
  },
): Promise<void> {
  const userIds = await findRoleUserIds(tx, input.tenantId, input.companyId, [
    "HRIS-ROLE-003",
    "HRIS-ROLE-005",
  ]);
  if (userIds.length === 0) return;
  await sendHiringNotification(tx, {
    tenantId: input.tenantId,
    userIds,
    templateCode: "application.converted",
    variables: {
      application_id: input.applicationId,
      employee_id: input.employeeId,
      employee_code: input.employeeCode,
      vacancy_title: input.vacancyTitle,
    },
    channels: ["IN_APP"],
    locale: "en",
    fallbackTemplate: {
      subject: "Candidate converted",
      body: "Application {{application_id}} was converted to employee {{employee_code}}.",
      locale: "en",
    },
  });
}
