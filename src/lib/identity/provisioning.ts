import type { Prisma, UserStatus } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { notify } from "@/lib/notifications/notify";
import {
  DEFAULT_TASK_REQUIREMENT,
  loadTaskRequirements,
} from "@/lib/onboarding/requirements";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import type { OutboxEvent } from "@/lib/platform/events/catalogue";
import { logUnexpectedError } from "@/lib/platform/logging";

export const DEFAULT_EMPLOYEE_ROLE_CODE = "HRIS-ROLE-008";
export const ALLOWED_EMAIL_DOMAINS_CONFIG_KEY = "allowed_email_domains";
const TENANT_ADMIN_ROLE_CODE = "HRIS-ROLE-002";
const PROVISIONING_ATTENTION_TEMPLATE = "identity.provisioning_attention";

const TERMINAL_EMPLOYMENT_STATUSES = new Set(["TERMINATED", "ARCHIVED"]);

export type ActivationGateReason =
  | "employee_not_found"
  | "tenant_inactive"
  | "company_inactive"
  | "employment_status_ineligible"
  | "email_missing"
  | "email_domain_not_allowed"
  | "onboarding_incomplete";

export type ActivationGateResult = {
  allowed: boolean;
  reasons: ActivationGateReason[];
  employmentStatus: string;
  emailDomain: string | null;
  allowedEmailDomains: string[];
  openRequiredTasks: string[];
};

export type ActivationGatePolicyInput = {
  tenantStatus: string;
  companyStatus: string;
  employmentStatus: string;
  email: string | null | undefined;
  allowedEmailDomains: unknown;
  onboardingGateEnabled: boolean;
  openRequiredTaskCodes: readonly string[];
};

export type IdentityEventHandlerOptions = {
  tx?: Prisma.TransactionClient;
  now?: Date;
};

export type IdentitySyncEmploymentStatusStats = {
  checked: number;
  revoked: number;
  activated: number;
  failed: number;
};

type EmployeeForProvisioning = Prisma.EmployeeGetPayload<{
  include: {
    person: true;
    employment: true;
    company: true;
    tenant: { select: { status: true } };
  };
}>;

type EmployeeForSync = Prisma.EmployeeGetPayload<{
  include: { person: true; employment: true; company: true };
}>;

type UserSummary = {
  id: string;
  email: string;
  status: UserStatus;
  tenantId: string | null;
  name: string;
};

type EventAuditInput = {
  tenantId: string;
  companyId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
};

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeEmail(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

function normalizeDomain(value: string): string | null {
  const trimmed = value.trim().toLowerCase().replace(/^@+/, "");
  if (!trimmed) return null;
  if (!/^[a-z0-9.-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function normalizeAllowedEmailDomains(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const domains = value
    .filter((item): item is string => typeof item === "string")
    .map(normalizeDomain)
    .filter((item): item is string => item !== null);
  return [...new Set(domains)].sort();
}

export function emailDomainOf(email: string | null | undefined): string | null {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at === normalized.length - 1) return null;
  const domain = normalized.slice(at + 1);
  return /^[a-z0-9.-]+$/.test(domain) ? domain : null;
}

function parsePayloadDate(value: unknown): Date | null {
  const text = readNonEmptyString(value);
  if (!text) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? `${text}T00:00:00.000Z`
    : text;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function utcDateOnly(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function isEffectiveNowOrPast(effectiveDate: Date, now: Date): boolean {
  return utcDateOnly(effectiveDate).getTime() <= utcDateOnly(now).getTime();
}

function formatDateOnly(date: Date): string {
  return utcDateOnly(date).toISOString().slice(0, 10);
}

/**
 * Pure activation gate policy. Deterministic so tests and callers can inspect
 * the exact blocking reasons without database state.
 */
export function evaluateActivationGatePolicy(
  input: ActivationGatePolicyInput,
): ActivationGateResult {
  const reasons: ActivationGateReason[] = [];
  const allowedEmailDomains = normalizeAllowedEmailDomains(
    input.allowedEmailDomains,
  );
  const emailDomain = emailDomainOf(input.email);
  if (input.tenantStatus !== "ACTIVE") reasons.push("tenant_inactive");
  if (input.companyStatus !== "ACTIVE") reasons.push("company_inactive");
  if (
    !input.employmentStatus ||
    TERMINAL_EMPLOYMENT_STATUSES.has(input.employmentStatus)
  ) {
    reasons.push("employment_status_ineligible");
  }
  if (!normalizeEmail(input.email)) {
    reasons.push("email_missing");
  } else if (
    allowedEmailDomains.length > 0 &&
    (!emailDomain || !allowedEmailDomains.includes(emailDomain))
  ) {
    reasons.push("email_domain_not_allowed");
  }
  const openRequiredTasks = [...new Set(input.openRequiredTaskCodes)].sort();
  if (input.onboardingGateEnabled && openRequiredTasks.length > 0) {
    reasons.push("onboarding_incomplete");
  }
  return {
    allowed: reasons.length === 0,
    reasons,
    employmentStatus: input.employmentStatus,
    emailDomain,
    allowedEmailDomains,
    openRequiredTasks,
  };
}

export async function evaluateActivationGate(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeId: string;
    email?: string | null;
    now?: Date;
  },
): Promise<ActivationGateResult> {
  const employee = await tx.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId },
    include: {
      person: true,
      employment: { include: { company: { select: { status: true } } } },
      company: { select: { status: true } },
      tenant: { select: { status: true } },
    },
  });
  if (!employee) {
    return {
      allowed: false,
      reasons: ["employee_not_found"],
      employmentStatus: "UNKNOWN",
      emailDomain: emailDomainOf(input.email),
      allowedEmailDomains: [],
      openRequiredTasks: [],
    };
  }
  const companyId = employee.employment?.companyId ?? employee.companyId;
  const employmentStatus = employee.employment?.status ?? employee.status;
  const companyStatus =
    employee.employment?.company?.status ?? employee.company.status;
  const email = input.email ?? employee.person.personalEmail ?? null;
  const configs = await Promise.all([
    getConfig<unknown>(
      input.tenantId,
      companyId,
      "EMPLOYMENT",
      ALLOWED_EMAIL_DOMAINS_CONFIG_KEY,
      tx,
    ),
    getConfig<unknown>(
      input.tenantId,
      companyId,
      "EMPLOYMENT",
      "onboarding_gate_activation",
      tx,
    ),
  ]);
  const allowedEmailDomains = configs[0];
  const onboardingGateEnabled = configs[1] === true;
  let openRequiredTasks: string[] = [];
  if (onboardingGateEnabled) {
    const openTasks = await tx.onboardingTask.findMany({
      where: {
        tenantId: input.tenantId,
        employeeId: employee.id,
        status: { notIn: ["COMPLETED", "WAIVED"] },
      },
      select: { taskCode: true },
    });
    if (openTasks.length > 0) {
      const requirements = await loadTaskRequirements(tx, {
        tenantId: input.tenantId,
        employeeId: employee.id,
        taskCodes: openTasks.map((task) => task.taskCode),
      });
      openRequiredTasks = openTasks
        .map((task) => task.taskCode)
        .filter(
          (code) =>
            (requirements.get(code) ?? DEFAULT_TASK_REQUIREMENT).required,
        )
        .sort();
    }
  }
  return evaluateActivationGatePolicy({
    tenantStatus: employee.tenant.status,
    companyStatus,
    employmentStatus,
    email,
    allowedEmailDomains,
    onboardingGateEnabled,
    openRequiredTaskCodes: openRequiredTasks,
  });
}

async function writeEventAuditOnce(
  tx: Prisma.TransactionClient,
  event: OutboxEvent,
  input: EventAuditInput,
): Promise<boolean> {
  const existing = await tx.auditEvent.findFirst({
    where: {
      tenantId: input.tenantId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      requestId: event.id,
    },
    select: { id: true },
  });
  if (existing) return false;
  await writeAudit(tx, {
    tenantId: input.tenantId,
    companyId: input.companyId ?? null,
    actorUserId: null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    before: input.before,
    after: input.after,
    reason: input.reason ?? null,
    requestId: event.id,
  });
  return true;
}

async function notifyTenantAdmins(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employee: EmployeeForProvisioning | EmployeeForSync;
    reason: string;
    email: string | null;
  },
): Promise<void> {
  try {
    const admins = await tx.user.findMany({
      where: {
        tenantId: input.tenantId,
        status: "ACTIVE",
        OR: [
          { accountType: "TENANT_ADMIN" },
          {
            userRoles: {
              some: {
                effectiveTo: null,
                role: { code: TENANT_ADMIN_ROLE_CODE },
              },
            },
          },
        ],
      },
      select: { id: true },
    });
    const userIds = [...new Set(admins.map((admin) => admin.id))];
    if (userIds.length === 0) return;
    await notify(
      {
        tenantId: input.tenantId,
        userIds,
        templateCode: PROVISIONING_ATTENTION_TEMPLATE,
        channels: ["IN_APP"],
        variables: {
          employee_id: input.employee.id,
          employee_name: input.employee.person.legalName,
          reason: input.reason,
          email: input.email ?? "",
        },
        fallbackTemplate: {
          subject: "Employee identity provisioning needs attention",
          body: "Identity provisioning for employee {{employee_name}} ({{employee_id}}) needs attention: {{reason}}.",
          locale: "en",
        },
      },
      tx,
    );
  } catch (error) {
    logUnexpectedError("identity.provisioning.notify", error);
  }
}

async function recordProvisioningAttention(
  tx: Prisma.TransactionClient,
  event: OutboxEvent,
  employee: EmployeeForProvisioning,
  input: {
    reason:
      | "missing_email"
      | "cross_tenant_email_conflict"
      | "email_linked_other_person";
    email: string | null;
    existingUserId?: string | null;
  },
): Promise<boolean> {
  const action =
    input.reason === "missing_email"
      ? "IDENTITY_PROVISIONING_SKIPPED"
      : "IDENTITY_PROVISIONING_CONFLICT";
  const auditWritten = await writeEventAuditOnce(tx, event, {
    tenantId: event.tenantId,
    companyId: employee.employment?.companyId ?? employee.companyId,
    action,
    entityType: "Employee",
    entityId: employee.id,
    after: {
      employeeId: employee.id,
      personId: employee.personId,
      email: input.email,
      reason: input.reason,
      existingUserId: input.existingUserId ?? null,
      eventType: event.eventType,
    },
    reason: input.reason,
  });
  if (auditWritten) {
    await notifyTenantAdmins(tx, {
      tenantId: event.tenantId,
      employee,
      reason: input.reason,
      email: input.email,
    });
  }
  return auditWritten;
}

async function ensureDefaultEmployeeRole(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    companyId: string;
    now: Date;
    assignedBy?: string | null;
  },
): Promise<{ roleId: string | null; created: boolean }> {
  const role = await tx.role.findFirst({
    where: { tenantId: null, code: DEFAULT_EMPLOYEE_ROLE_CODE },
    select: { id: true },
  });
  if (!role) return { roleId: null, created: false };
  const active = await tx.userRole.findMany({
    where: { userId: input.userId, roleId: role.id, effectiveTo: null },
    select: { id: true, companyId: true, effectiveFrom: true },
  });
  if (active.some((row) => row.companyId === input.companyId)) {
    return { roleId: role.id, created: false };
  }
  for (const row of active) {
    const endAt =
      row.effectiveFrom.getTime() > input.now.getTime()
        ? row.effectiveFrom
        : input.now;
    await tx.userRole.update({
      where: { id: row.id },
      data: { effectiveTo: endAt },
    });
  }
  await tx.userRole.create({
    data: {
      userId: input.userId,
      roleId: role.id,
      companyId: input.companyId,
      effectiveFrom: input.now,
      effectiveTo: null,
      assignedBy: input.assignedBy ?? null,
    },
  });
  return { roleId: role.id, created: true };
}

async function ensureOwnAccessScope(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    companyId: string;
    now: Date;
  },
): Promise<{ scopeId: string; created: boolean }> {
  const active = await tx.accessScope.findMany({
    where: {
      userId: input.userId,
      scopeType: "OWN",
      effectiveTo: null,
      effectiveFrom: { lte: input.now },
    },
    select: { id: true, companyId: true, effectiveFrom: true },
  });
  const current = active.find((scope) => scope.companyId === input.companyId);
  if (current) return { scopeId: current.id, created: false };
  for (const scope of active) {
    const endAt =
      scope.effectiveFrom.getTime() > input.now.getTime()
        ? scope.effectiveFrom
        : input.now;
    await tx.accessScope.update({
      where: { id: scope.id },
      data: { effectiveTo: endAt },
    });
  }
  const created = await tx.accessScope.create({
    data: {
      userId: input.userId,
      scopeType: "OWN",
      companyId: input.companyId,
      effectiveFrom: input.now,
      effectiveTo: null,
    },
    select: { id: true },
  });
  return { scopeId: created.id, created: true };
}

function userNeedsGateActivation(
  status: string,
): status is "PENDING_ACTIVATION" | "REVOKED" | "ACTIVE" {
  return (
    status === "PENDING_ACTIVATION" ||
    status === "REVOKED" ||
    status === "ACTIVE"
  );
}

/**
 * Provision or reuse the user account linked to an employee from an
 * employee.created / employment.started outbox event. Replays are idempotent:
 * state and audits change only when the event actually changes state.
 */
export async function provisionIdentityFromEvent(
  tx: Prisma.TransactionClient,
  event: OutboxEvent,
  now: Date = new Date(),
): Promise<{
  status: "not_found" | "skipped" | "conflict" | "provisioned";
  employeeId?: string;
  userId?: string;
  email?: string | null;
  auditWritten?: boolean;
  changed?: boolean;
  activation?: ActivationGateResult;
}> {
  const payload = event.payload as Record<string, unknown>;
  const employeeId =
    readNonEmptyString(payload.employeeId) ?? event.aggregateId;
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId: event.tenantId },
    include: {
      person: true,
      employment: true,
      company: true,
      tenant: { select: { status: true } },
    },
  });
  if (!employee) return { status: "not_found" };

  const personEmail = normalizeEmail(employee.person.personalEmail);
  const personLinks = await tx.identityLink.findMany({
    where: {
      tenantId: event.tenantId,
      provider: "PASSWORD",
      OR: [{ personId: employee.personId }, { employeeId: employee.id }],
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          status: true,
          tenantId: true,
          name: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }],
  });
  const preferredLink =
    personLinks.find((link) => link.revokedAt === null) ??
    personLinks[0] ??
    null;

  let link: (typeof personLinks)[number] | null = preferredLink;
  let user: UserSummary | null = link?.user ?? null;

  if (user && user.tenantId !== event.tenantId) {
    const existingUserId = user.id;
    await recordProvisioningAttention(tx, event, employee, {
      reason: "cross_tenant_email_conflict",
      email: user.email,
      existingUserId,
    });
    return {
      status: "conflict",
      employeeId: employee.id,
      userId: existingUserId,
      email: user.email,
    };
  }

  if (!user) {
    if (!personEmail) {
      const auditWritten = await recordProvisioningAttention(
        tx,
        event,
        employee,
        { reason: "missing_email", email: null },
      );
      return {
        status: "skipped",
        employeeId: employee.id,
        email: null,
        auditWritten,
      };
    }
    const existingUser = await tx.user.findFirst({
      where: { email: { equals: personEmail, mode: "insensitive" } },
      select: {
        id: true,
        email: true,
        status: true,
        tenantId: true,
        name: true,
      },
    });
    if (existingUser) {
      if (existingUser.tenantId !== event.tenantId) {
        const auditWritten = await recordProvisioningAttention(
          tx,
          event,
          employee,
          {
            reason: "cross_tenant_email_conflict",
            email: personEmail,
            existingUserId: existingUser.id,
          },
        );
        return {
          status: "conflict",
          employeeId: employee.id,
          userId: existingUser.id,
          email: personEmail,
          auditWritten,
        };
      }
      const existingUserLinks = await tx.identityLink.findMany({
        where: {
          userId: existingUser.id,
          tenantId: event.tenantId,
          provider: "PASSWORD",
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              status: true,
              tenantId: true,
              name: true,
            },
          },
        },
        orderBy: [{ createdAt: "desc" }],
      });
      const dangling = existingUserLinks.find(
        (row) => row.personId === null && row.employeeId === null,
      );
      const conflicting = existingUserLinks.find(
        (row) => !(row.personId === null && row.employeeId === null),
      );
      if (conflicting) {
        const auditWritten = await recordProvisioningAttention(
          tx,
          event,
          employee,
          {
            reason: "email_linked_other_person",
            email: personEmail,
            existingUserId: existingUser.id,
          },
        );
        return {
          status: "conflict",
          employeeId: employee.id,
          userId: existingUser.id,
          email: personEmail,
          auditWritten,
        };
      }
      user = existingUser;
      link = dangling ?? null;
    }
  }

  const email = user ? user.email : personEmail;
  if (!email) {
    const auditWritten = await recordProvisioningAttention(
      tx,
      event,
      employee,
      { reason: "missing_email", email: null },
    );
    return {
      status: "skipped",
      employeeId: employee.id,
      email: null,
      auditWritten,
    };
  }

  const activation = await evaluateActivationGate(tx, {
    tenantId: event.tenantId,
    employeeId: employee.id,
    email,
    now,
  });
  const companyId = employee.employment?.companyId ?? employee.companyId;

  let createdUser = false;
  let statusBefore: string | null = null;
  let statusChanged = false;
  let targetStatus: UserStatus;
  if (!user) {
    targetStatus = activation.allowed ? "ACTIVE" : "PENDING_ACTIVATION";
    const created = await tx.user.create({
      data: {
        name:
          employee.person.preferredName?.trim() || employee.person.legalName,
        email,
        tenantId: event.tenantId,
        accountType: "EMPLOYEE",
        status: targetStatus,
        emailVerified: false,
      },
      select: {
        id: true,
        email: true,
        status: true,
        tenantId: true,
        name: true,
      },
    });
    createdUser = true;
    user = created;
  } else {
    statusBefore = user.status;
    if (user.status === "SUSPENDED") {
      targetStatus = "SUSPENDED";
    } else if (userNeedsGateActivation(user.status)) {
      targetStatus = activation.allowed ? "ACTIVE" : "PENDING_ACTIVATION";
    } else {
      targetStatus = user.status;
    }
    if (targetStatus !== user.status) {
      await tx.user.update({
        where: { id: user.id },
        data: { status: targetStatus },
      });
      statusChanged = true;
      user = { ...user, status: targetStatus };
    }
  }

  const existingBySubject = await tx.identityLink.findUnique({
    where: {
      tenantId_provider_externalSubject: {
        tenantId: event.tenantId,
        provider: "PASSWORD",
        externalSubject: user.id,
      },
    },
  });
  const linkToUpdate = link ?? existingBySubject ?? null;
  const linkChanged = !linkToUpdate
    ? true
    : linkToUpdate.personId !== employee.personId ||
      linkToUpdate.employeeId !== employee.id ||
      linkToUpdate.revokedAt !== null ||
      linkToUpdate.emailSnapshot !== email;
  if (linkToUpdate) {
    if (linkChanged) {
      await tx.identityLink.update({
        where: { id: linkToUpdate.id },
        data: {
          userId: user.id,
          emailSnapshot: email,
          personId: employee.personId,
          employeeId: employee.id,
          revokedAt: null,
        },
      });
    }
  } else {
    await tx.identityLink.create({
      data: {
        userId: user.id,
        tenantId: event.tenantId,
        provider: "PASSWORD",
        externalSubject: user.id,
        emailSnapshot: email,
        personId: employee.personId,
        employeeId: employee.id,
      },
    });
  }

  const roleResult = await ensureDefaultEmployeeRole(tx, {
    userId: user.id,
    companyId,
    now,
  });
  const scopeResult = await ensureOwnAccessScope(tx, {
    userId: user.id,
    companyId,
    now,
  });
  const changed =
    createdUser ||
    statusChanged ||
    linkChanged ||
    roleResult.created ||
    scopeResult.created;

  if (changed) {
    await writeEventAuditOnce(tx, event, {
      tenantId: event.tenantId,
      companyId,
      action: "IDENTITY_USER_PROVISIONED",
      entityType: "User",
      entityId: user.id,
      before: createdUser
        ? null
        : {
            status: statusBefore,
            linkId: linkToUpdate?.id ?? null,
          },
      after: {
        userId: user.id,
        email,
        employeeId: employee.id,
        personId: employee.personId,
        employeeCode: employee.employeeCode,
        companyId,
        createdUser,
        reusedAccount: !createdUser,
        statusBefore,
        statusAfter: user.status,
        rehire: payload.rehire === true,
        roleId: roleResult.roleId,
        scopeId: scopeResult.scopeId,
        activation: {
          allowed: activation.allowed,
          reasons: activation.reasons,
          employmentStatus: activation.employmentStatus,
          emailDomain: activation.emailDomain,
          allowedEmailDomains: activation.allowedEmailDomains,
          openRequiredTasks: activation.openRequiredTasks,
        },
        eventType: event.eventType,
        eventId: event.id,
      },
      reason:
        activation.reasons.length > 0 ? activation.reasons.join(",") : null,
    });
  }

  return {
    status: "provisioned",
    employeeId: employee.id,
    userId: user.id,
    email,
    changed,
    activation,
  };
}

async function revokeEmployeeIdentityAccess(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employee: EmployeeForSync;
    status: string;
    effectiveDate: Date;
    now: Date;
    event?: OutboxEvent;
  },
): Promise<{ checked: number; revoked: number }> {
  const links = await tx.identityLink.findMany({
    where: { tenantId: input.tenantId, employeeId: input.employee.id },
    include: {
      user: { select: { id: true, status: true } },
    },
  });
  if (links.length === 0) return { checked: 0, revoked: 0 };
  const byUser = new Map<
    string,
    { userId: string; userStatus: string; linkIds: string[] }
  >();
  for (const link of links) {
    const entry = byUser.get(link.userId) ?? {
      userId: link.userId,
      userStatus: link.user.status,
      linkIds: [],
    };
    entry.linkIds.push(link.id);
    byUser.set(link.userId, entry);
  }
  let revoked = 0;
  for (const entry of byUser.values()) {
    let changed = false;
    if (entry.userStatus !== "REVOKED") {
      await tx.user.update({
        where: { id: entry.userId },
        data: { status: "REVOKED" },
      });
      changed = true;
    }
    const deletedSessions = await tx.session.deleteMany({
      where: { userId: entry.userId },
    });
    if (deletedSessions.count > 0) changed = true;
    const revokedInvitations = await tx.userInvitation.updateMany({
      where: { userId: entry.userId, usedAt: null, revokedAt: null },
      data: { revokedAt: input.now },
    });
    if (revokedInvitations.count > 0) changed = true;
    const activeRoles = await tx.userRole.findMany({
      where: { userId: entry.userId, effectiveTo: null },
      select: { id: true, effectiveFrom: true },
    });
    for (const role of activeRoles) {
      const endAt =
        role.effectiveFrom.getTime() > input.now.getTime()
          ? role.effectiveFrom
          : input.now;
      await tx.userRole.update({
        where: { id: role.id },
        data: { effectiveTo: endAt },
      });
      changed = true;
    }
    const activeScopes = await tx.accessScope.findMany({
      where: { userId: entry.userId, effectiveTo: null },
      select: { id: true, effectiveFrom: true },
    });
    for (const scope of activeScopes) {
      const endAt =
        scope.effectiveFrom.getTime() > input.now.getTime()
          ? scope.effectiveFrom
          : input.now;
      await tx.accessScope.update({
        where: { id: scope.id },
        data: { effectiveTo: endAt },
      });
      changed = true;
    }
    const activeLinks = await tx.identityLink.findMany({
      where: { id: { in: entry.linkIds }, revokedAt: null },
      select: { id: true },
    });
    if (activeLinks.length > 0) {
      await tx.identityLink.updateMany({
        where: { id: { in: activeLinks.map((row) => row.id) } },
        data: { revokedAt: input.now },
      });
      changed = true;
    }
    if (!changed) continue;
    revoked += 1;
    const companyId =
      input.employee.employment?.companyId ?? input.employee.companyId;
    const reason = `employment_${input.status.toLowerCase()}`;
    const auditInput: EventAuditInput = {
      tenantId: input.tenantId,
      companyId,
      action: "IDENTITY_ACCESS_REVOKED",
      entityType: "User",
      entityId: entry.userId,
      before: {
        status: entry.userStatus,
        activeUserRoles: activeRoles.length,
        activeAccessScopes: activeScopes.length,
        sessionsDeleted: deletedSessions.count,
        activeInvitationsRevoked: revokedInvitations.count,
        activeLinks: activeLinks.length,
      },
      after: {
        userId: entry.userId,
        status: "REVOKED",
        employeeId: input.employee.id,
        employmentStatus: input.status,
        effectiveDate: formatDateOnly(input.effectiveDate),
        eventType: input.event?.eventType ?? "identity.syncEmploymentStatus",
        eventId: input.event?.id ?? null,
      },
      reason,
    };
    if (input.event) {
      await writeEventAuditOnce(tx, input.event, auditInput);
    } else {
      await writeAudit(tx, {
        tenantId: auditInput.tenantId,
        companyId: auditInput.companyId ?? null,
        actorUserId: null,
        action: auditInput.action,
        entityType: auditInput.entityType,
        entityId: auditInput.entityId,
        before: auditInput.before,
        after: auditInput.after,
        reason: auditInput.reason ?? null,
        requestId: "identity.syncEmploymentStatus",
      });
    }
  }
  return { checked: links.length, revoked };
}

async function activatePendingLinkedUsers(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employee: EmployeeForSync;
    now: Date;
    event?: OutboxEvent;
  },
): Promise<{ checked: number; activated: number }> {
  const links = await tx.identityLink.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employee.id,
      provider: "PASSWORD",
      revokedAt: null,
    },
    include: {
      user: {
        select: { id: true, email: true, status: true },
      },
    },
  });
  const users = new Map<
    string,
    { id: string; email: string; status: string }
  >();
  for (const link of links) {
    if (!users.has(link.userId)) users.set(link.userId, link.user);
  }
  let checked = 0;
  let activated = 0;
  const companyId =
    input.employee.employment?.companyId ?? input.employee.companyId;
  for (const user of users.values()) {
    if (user.status !== "PENDING_ACTIVATION") continue;
    checked += 1;
    const activation = await evaluateActivationGate(tx, {
      tenantId: input.tenantId,
      employeeId: input.employee.id,
      email: user.email,
      now: input.now,
    });
    if (activation.allowed) {
      await tx.user.update({
        where: { id: user.id },
        data: { status: "ACTIVE" },
      });
      const roleResult = await ensureDefaultEmployeeRole(tx, {
        userId: user.id,
        companyId,
        now: input.now,
      });
      const scopeResult = await ensureOwnAccessScope(tx, {
        userId: user.id,
        companyId,
        now: input.now,
      });
      const auditInput: EventAuditInput = {
        tenantId: input.tenantId,
        companyId,
        action: "IDENTITY_USER_ACTIVATED",
        entityType: "User",
        entityId: user.id,
        before: { status: user.status },
        after: {
          userId: user.id,
          status: "ACTIVE",
          employeeId: input.employee.id,
          companyId,
          roleId: roleResult.roleId,
          scopeId: scopeResult.scopeId,
          activation: {
            allowed: true,
            reasons: activation.reasons,
            employmentStatus: activation.employmentStatus,
            emailDomain: activation.emailDomain,
            allowedEmailDomains: activation.allowedEmailDomains,
            openRequiredTasks: activation.openRequiredTasks,
          },
          eventType: input.event?.eventType ?? "identity.syncEmploymentStatus",
          eventId: input.event?.id ?? null,
        },
        reason: null,
      };
      if (input.event) {
        await writeEventAuditOnce(tx, input.event, auditInput);
      } else {
        await writeAudit(tx, {
          tenantId: auditInput.tenantId,
          companyId: auditInput.companyId ?? null,
          actorUserId: null,
          action: auditInput.action,
          entityType: auditInput.entityType,
          entityId: auditInput.entityId,
          before: auditInput.before,
          after: auditInput.after,
          reason: null,
          requestId: "identity.syncEmploymentStatus",
        });
      }
      activated += 1;
    } else if (input.event) {
      await writeEventAuditOnce(tx, input.event, {
        tenantId: input.tenantId,
        companyId,
        action: "IDENTITY_ACTIVATION_BLOCKED",
        entityType: "User",
        entityId: user.id,
        before: { status: user.status },
        after: {
          userId: user.id,
          status: user.status,
          employeeId: input.employee.id,
          activation: {
            allowed: false,
            reasons: activation.reasons,
            employmentStatus: activation.employmentStatus,
            emailDomain: activation.emailDomain,
            allowedEmailDomains: activation.allowedEmailDomains,
            openRequiredTasks: activation.openRequiredTasks,
          },
          eventType: input.event.eventType,
          eventId: input.event.id,
        },
        reason: activation.reasons.join(","),
      });
    }
  }
  return { checked, activated };
}

export async function syncEmploymentStatusFromEvent(
  tx: Prisma.TransactionClient,
  event: OutboxEvent,
  now: Date = new Date(),
): Promise<{
  status: "not_found" | "deferred" | "revoked" | "activated" | "noop";
  checked?: number;
  revoked?: number;
  activated?: number;
}> {
  const payload = event.payload as Record<string, unknown>;
  const employeeId =
    readNonEmptyString(payload.employeeId) ?? event.aggregateId;
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId: event.tenantId },
    include: { person: true, employment: true, company: true },
  });
  if (!employee) return { status: "not_found" };
  const payloadStatus = readNonEmptyString(payload.status)?.toUpperCase();
  const status =
    event.eventType === "employee.terminated"
      ? "TERMINATED"
      : (payloadStatus ?? employee.employment?.status ?? employee.status);
  const effectiveDate =
    parsePayloadDate(payload.effectiveDate) ??
    employee.employment?.statusEffectiveAt ??
    employee.statusEffectiveAt ??
    now;
  if (TERMINAL_EMPLOYMENT_STATUSES.has(status)) {
    if (!isEffectiveNowOrPast(effectiveDate, now)) {
      return { status: "deferred" };
    }
    const result = await revokeEmployeeIdentityAccess(tx, {
      tenantId: event.tenantId,
      employee,
      status,
      effectiveDate,
      now,
      event,
    });
    return { status: "revoked", ...result };
  }
  if (status === "ACTIVE" || status === "PROBATION") {
    if (!isEffectiveNowOrPast(effectiveDate, now)) {
      return { status: "deferred" };
    }
    const result = await activatePendingLinkedUsers(tx, {
      tenantId: event.tenantId,
      employee,
      now,
      event,
    });
    return { status: "activated", ...result };
  }
  return { status: "noop" };
}

export async function syncAssignmentAccessScope(
  tx: Prisma.TransactionClient,
  event: OutboxEvent,
  now: Date = new Date(),
): Promise<{ status: "not_found" | "synced"; updated: number }> {
  const payload = event.payload as Record<string, unknown>;
  const employeeId =
    readNonEmptyString(payload.employeeId) ?? event.aggregateId;
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId: event.tenantId },
    include: { person: true, employment: true, company: true },
  });
  if (!employee) return { status: "not_found", updated: 0 };
  const companyId = employee.employment?.companyId ?? employee.companyId;
  const links = await tx.identityLink.findMany({
    where: {
      tenantId: event.tenantId,
      employeeId: employee.id,
      provider: "PASSWORD",
      revokedAt: null,
    },
    include: { user: { select: { id: true, status: true } } },
  });
  const users = new Map<string, { id: string; status: string }>();
  for (const link of links) {
    if (!users.has(link.userId)) users.set(link.userId, link.user);
  }
  let updated = 0;
  for (const user of users.values()) {
    if (user.status === "REVOKED") continue;
    const activeScopes = await tx.accessScope.findMany({
      where: {
        userId: user.id,
        scopeType: "OWN",
        effectiveTo: null,
        effectiveFrom: { lte: now },
      },
      select: { id: true, companyId: true, effectiveFrom: true },
    });
    if (activeScopes.some((scope) => scope.companyId === companyId)) {
      continue;
    }
    for (const scope of activeScopes) {
      const endAt =
        scope.effectiveFrom.getTime() > now.getTime()
          ? scope.effectiveFrom
          : now;
      await tx.accessScope.update({
        where: { id: scope.id },
        data: { effectiveTo: endAt },
      });
    }
    const created = await tx.accessScope.create({
      data: {
        userId: user.id,
        scopeType: "OWN",
        companyId,
        effectiveFrom: now,
        effectiveTo: null,
      },
      select: { id: true },
    });
    updated += 1;
    await writeEventAuditOnce(tx, event, {
      tenantId: event.tenantId,
      companyId,
      action: "IDENTITY_ACCESS_SYNCED",
      entityType: "AccessScope",
      entityId: created.id,
      before: {
        scopes: activeScopes.map((scope) => ({
          id: scope.id,
          companyId: scope.companyId,
          effectiveFrom: scope.effectiveFrom.toISOString(),
        })),
      },
      after: {
        userId: user.id,
        scopeType: "OWN",
        companyId,
        previousScopeIds: activeScopes.map((scope) => scope.id),
        employeeId: employee.id,
        eventType: event.eventType,
        eventId: event.id,
      },
      reason: "employment_assignment_changed",
    });
  }
  return { status: "synced", updated };
}

async function withTransaction<T>(
  options: IdentityEventHandlerOptions,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (options.tx) return run(options.tx);
  return getPlatformPrisma().$transaction((tx) => run(tx));
}

export async function handleIdentityProvisioningEvent(
  event: OutboxEvent,
  options: IdentityEventHandlerOptions = {},
) {
  return withTransaction(options, (tx) =>
    provisionIdentityFromEvent(tx, event, options.now ?? new Date()),
  );
}

export async function handleIdentityEmploymentStatusEvent(
  event: OutboxEvent,
  options: IdentityEventHandlerOptions = {},
) {
  return withTransaction(options, (tx) =>
    syncEmploymentStatusFromEvent(tx, event, options.now ?? new Date()),
  );
}

export async function handleIdentityEmployeeTerminatedEvent(
  event: OutboxEvent,
  options: IdentityEventHandlerOptions = {},
) {
  return withTransaction(options, (tx) =>
    syncEmploymentStatusFromEvent(tx, event, options.now ?? new Date()),
  );
}

export async function handleIdentityAssignmentEvent(
  event: OutboxEvent,
  options: IdentityEventHandlerOptions = {},
) {
  return withTransaction(options, (tx) =>
    syncAssignmentAccessScope(tx, event, options.now ?? new Date()),
  );
}

export type IdentitySyncJobOptions = {
  tx?: Prisma.TransactionClient;
  tenantId?: string;
};

/**
 * Scans linked employees for effective-dated terminations and revokes access,
 * then activates pending linked users whose activation gate now passes.
 * Safe to run repeatedly.
 */
export async function runIdentitySyncEmploymentStatusJob(
  now: Date = new Date(),
  options: IdentitySyncJobOptions = {},
): Promise<IdentitySyncEmploymentStatusStats> {
  const run = async (
    tx: Prisma.TransactionClient,
  ): Promise<IdentitySyncEmploymentStatusStats> => {
    const stats: IdentitySyncEmploymentStatusStats = {
      checked: 0,
      revoked: 0,
      activated: 0,
      failed: 0,
    };
    const baseWhere: Prisma.IdentityLinkWhereInput = {
      provider: "PASSWORD",
      revokedAt: null,
      employeeId: { not: null },
      ...(options.tenantId ? { tenantId: options.tenantId } : {}),
    };
    const terminatedLinks = await tx.identityLink.findMany({
      where: {
        ...baseWhere,
        employee: {
          is: {
            status: { in: ["TERMINATED", "ARCHIVED"] },
            statusEffectiveAt: { lte: now },
          },
        },
      },
      include: {
        employee: {
          include: { person: true, employment: true, company: true },
        },
      },
    });
    const terminatedEmployees = new Map<string, EmployeeForSync>();
    for (const link of terminatedLinks) {
      if (link.employee && !terminatedEmployees.has(link.employee.id)) {
        terminatedEmployees.set(link.employee.id, link.employee);
      }
    }
    for (const employee of terminatedEmployees.values()) {
      stats.checked += 1;
      try {
        const result = await revokeEmployeeIdentityAccess(tx, {
          tenantId: employee.tenantId,
          employee,
          status: employee.status,
          effectiveDate: employee.statusEffectiveAt,
          now,
        });
        stats.revoked += result.revoked;
      } catch (error) {
        stats.failed += 1;
        logUnexpectedError("identity.syncEmploymentStatus", error, {
          employeeId: employee.id,
        });
      }
    }
    const pendingLinks = await tx.identityLink.findMany({
      where: {
        ...baseWhere,
        user: { status: "PENDING_ACTIVATION" },
        employee: {
          is: {
            status: { notIn: ["TERMINATED", "ARCHIVED"] },
            statusEffectiveAt: { lte: now },
          },
        },
      },
      include: {
        employee: {
          include: { person: true, employment: true, company: true },
        },
      },
    });
    const pendingEmployees = new Map<string, EmployeeForSync>();
    for (const link of pendingLinks) {
      if (link.employee && !pendingEmployees.has(link.employee.id)) {
        pendingEmployees.set(link.employee.id, link.employee);
      }
    }
    for (const employee of pendingEmployees.values()) {
      stats.checked += 1;
      try {
        const result = await activatePendingLinkedUsers(tx, {
          tenantId: employee.tenantId,
          employee,
          now,
        });
        stats.activated += result.activated;
      } catch (error) {
        stats.failed += 1;
        logUnexpectedError("identity.syncEmploymentStatus", error, {
          employeeId: employee.id,
        });
      }
    }
    return stats;
  };
  if (options.tx) return run(options.tx);
  return getPlatformPrisma().$transaction((tx) => run(tx));
}
