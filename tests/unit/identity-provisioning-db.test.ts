import "dotenv/config";
import { afterEach, describe, expect, it } from "vitest";
import { ulid } from "ulid";
import type { Prisma } from "@/generated/prisma/client";
import {
  DEFAULT_EMPLOYEE_ROLE_CODE,
  evaluateActivationGatePolicy,
  handleIdentityAssignmentEvent,
  handleIdentityEmployeeTerminatedEvent,
  handleIdentityEmploymentStatusEvent,
  handleIdentityProvisioningEvent,
  runIdentitySyncEmploymentStatusJob,
} from "@/lib/identity/provisioning";
import { invalidateConfigCache } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import type { EventType, OutboxEvent } from "@/lib/platform/events/catalogue";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:55432/next_boilerplate_ws1?schema=public";

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();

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

const PAST = new Date("2020-01-01T00:00:00.000Z");
const NOW = new Date("2026-02-01T12:00:00.000Z");

async function seedOrg(
  tx: Prisma.TransactionClient,
  options: {
    tenantStatus?: "ACTIVE" | "INACTIVE";
    companyStatus?: "ACTIVE" | "INACTIVE";
  } = {},
) {
  const marker = ulid().toLowerCase();
  const group = await tx.group.create({
    data: { code: `IP-G-${marker}`, name: "Provisioning test group" },
  });
  const tenant = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: `IP-T-${marker}`,
      name: "Provisioning test tenant",
      status: options.tenantStatus ?? "ACTIVE",
    },
  });
  const company = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `IP-C-${marker}`,
      name: "Provisioning test company",
      status: options.companyStatus ?? "ACTIVE",
    },
  });
  return {
    marker,
    groupId: group.id,
    tenantId: tenant.id,
    companyId: company.id,
  };
}

async function seedEmployee(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    companyId: string;
    email: string | null;
    status?: "PREBOARDING" | "PROBATION" | "ACTIVE" | "TERMINATED" | "ARCHIVED";
    statusEffectiveAt?: Date;
    personId?: string;
    legalName?: string;
  },
) {
  const marker = ulid();
  const legalName = input.legalName ?? "Test Employee";
  const person = input.personId
    ? await tx.person.findUniqueOrThrow({ where: { id: input.personId } })
    : await tx.person.create({
        data: {
          tenantId: input.tenantId,
          legalName,
          personalEmail: input.email,
        },
      });
  const status = input.status ?? "PREBOARDING";
  const statusEffectiveAt = input.statusEffectiveAt ?? PAST;
  const employee = await tx.employee.create({
    data: {
      tenantId: input.tenantId,
      personId: person.id,
      employeeCode: `IP-EMP-${marker}`,
      companyId: input.companyId,
      status,
      statusEffectiveAt,
    },
  });
  const employment = await tx.employment.create({
    data: {
      tenantId: input.tenantId,
      employeeId: employee.id,
      companyId: input.companyId,
      startDate: statusEffectiveAt,
      status,
      statusEffectiveAt,
    },
  });
  return { person, employee, employment };
}

async function seedTenantAdmin(
  tx: Prisma.TransactionClient,
  tenantId: string,
  marker: string,
) {
  const role = await tx.role.findFirstOrThrow({
    where: { tenantId: null, code: "HRIS-ROLE-002" },
    select: { id: true },
  });
  const admin = await tx.user.create({
    data: {
      tenantId,
      name: "Tenant Admin",
      email: `admin-${marker}@example.com`,
      status: "ACTIVE",
      accountType: "TENANT_ADMIN",
    },
  });
  await tx.userRole.create({
    data: {
      userId: admin.id,
      roleId: role.id,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  return admin;
}

function makeEvent(input: {
  tenantId: string;
  eventType: EventType;
  employeeId: string;
  aggregateId?: string;
  aggregateType?: string;
  id?: string;
  payload?: Record<string, unknown>;
  occurredAt?: Date;
}): OutboxEvent {
  const id = input.id ?? ulid();
  const occurredAt = input.occurredAt ?? NOW;
  const aggregateId = input.aggregateId ?? input.employeeId;
  return {
    id,
    tenantId: input.tenantId,
    eventType: input.eventType,
    aggregateType: input.aggregateType ?? "Employee",
    aggregateId,
    payload: {
      eventId: id,
      occurredAt: occurredAt.toISOString(),
      producer: "people",
      tenantId: input.tenantId,
      entityId: aggregateId,
      schemaVersion: 1,
      correlationId: null,
      employeeId: input.employeeId,
      ...(input.payload ?? {}),
    },
    schemaVersion: 1,
    correlationId: null,
    occurredAt,
    status: "PENDING",
    attempts: 0,
    availableAt: occurredAt,
    processedAt: null,
    lastError: null,
    createdAt: occurredAt,
  };
}

afterEach(() => {
  invalidateConfigCache();
});

describe("identity provisioning activation gate policy", () => {
  it("returns deterministic reasons for inactive org, domain and onboarding blocks", () => {
    const result = evaluateActivationGatePolicy({
      tenantStatus: "INACTIVE",
      companyStatus: "INACTIVE",
      employmentStatus: "TERMINATED",
      email: "person@other.test",
      allowedEmailDomains: ["example.com"],
      onboardingGateEnabled: true,
      openRequiredTaskCodes: ["SIGN_CONTRACT", "TAX_FORM", "SIGN_CONTRACT"],
    });
    expect(result.allowed).toBe(false);
    expect(result.reasons).toEqual([
      "tenant_inactive",
      "company_inactive",
      "employment_status_ineligible",
      "email_domain_not_allowed",
      "onboarding_incomplete",
    ]);
    expect(result.openRequiredTasks).toEqual(["SIGN_CONTRACT", "TAX_FORM"]);
    expect(result.allowedEmailDomains).toEqual(["example.com"]);

    const allowed = evaluateActivationGatePolicy({
      tenantStatus: "ACTIVE",
      companyStatus: "ACTIVE",
      employmentStatus: "PREBOARDING",
      email: "Person@Example.com",
      allowedEmailDomains: ["@example.com"],
      onboardingGateEnabled: true,
      openRequiredTaskCodes: [],
    });
    expect(allowed.allowed).toBe(true);
    expect(allowed.reasons).toEqual([]);
    expect(allowed.emailDomain).toBe("example.com");
  });
});

describe("identity provisioning from employment events", () => {
  it(
    "provisions user, PASSWORD IdentityLink, default EMPLOYEE role and OWN scope on employee.created",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        const email = `alice-${org.marker}@example.com`;
        const seeded = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email,
        });
        const event = makeEvent({
          tenantId: org.tenantId,
          eventType: "employee.created",
          employeeId: seeded.employee.id,
        });

        const result = await handleIdentityProvisioningEvent(event, {
          tx,
          now: NOW,
        });
        expect(result.status).toBe("provisioned");
        expect(result.userId).toBeTruthy();

        const user = await tx.user.findUniqueOrThrow({
          where: { id: result.userId ?? "" },
          include: { userRoles: true, accessScopes: true, identityLinks: true },
        });
        expect(user.email).toBe(email);
        expect(user.tenantId).toBe(org.tenantId);
        expect(user.accountType).toBe("EMPLOYEE");
        expect(user.status).toBe("ACTIVE");
        expect(user.identityLinks).toHaveLength(1);
        const link = user.identityLinks[0];
        expect(link?.provider).toBe("PASSWORD");
        expect(link?.personId).toBe(seeded.person.id);
        expect(link?.employeeId).toBe(seeded.employee.id);
        expect(link?.emailSnapshot).toBe(email);
        expect(link?.revokedAt).toBeNull();

        const employeeRole = await tx.role.findFirstOrThrow({
          where: { tenantId: null, code: DEFAULT_EMPLOYEE_ROLE_CODE },
          select: { id: true },
        });
        expect(user.userRoles).toHaveLength(1);
        expect(user.userRoles[0]?.roleId).toBe(employeeRole.id);
        expect(user.userRoles[0]?.companyId).toBe(org.companyId);
        expect(user.userRoles[0]?.effectiveTo).toBeNull();
        expect(user.accessScopes).toHaveLength(1);
        expect(user.accessScopes[0]?.scopeType).toBe("OWN");
        expect(user.accessScopes[0]?.companyId).toBe(org.companyId);
        expect(user.accessScopes[0]?.effectiveTo).toBeNull();

        const audits = await tx.auditEvent.findMany({
          where: {
            tenantId: org.tenantId,
            action: "IDENTITY_USER_PROVISIONED",
            entityId: user.id,
          },
        });
        expect(audits).toHaveLength(1);
        const after = audits[0]?.after as Record<string, unknown>;
        expect(after.employeeId).toBe(seeded.employee.id);
        expect(after.reusedAccount).toBe(false);
        expect((after.activation as Record<string, unknown>).allowed).toBe(
          true,
        );
        expect((after.activation as Record<string, unknown>).reasons).toEqual(
          [],
        );
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "provisions the same way on employment.started",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        const email = `started-${org.marker}@example.com`;
        const seeded = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email,
          status: "ACTIVE",
        });
        const event = makeEvent({
          tenantId: org.tenantId,
          eventType: "employment.started",
          employeeId: seeded.employee.id,
          payload: {
            personId: seeded.person.id,
            employmentId: seeded.employment.id,
            companyId: org.companyId,
          },
        });
        const result = await handleIdentityProvisioningEvent(event, {
          tx,
          now: NOW,
        });
        expect(result.status).toBe("provisioned");
        const user = await tx.user.findUniqueOrThrow({
          where: { id: result.userId ?? "" },
          include: { identityLinks: true, userRoles: true, accessScopes: true },
        });
        expect(user.status).toBe("ACTIVE");
        expect(user.identityLinks).toHaveLength(1);
        expect(user.userRoles).toHaveLength(1);
        expect(user.accessScopes).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "is idempotent on duplicate event replays",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        const email = `replay-${org.marker}@example.com`;
        const seeded = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email,
        });
        const event = makeEvent({
          tenantId: org.tenantId,
          eventType: "employee.created",
          employeeId: seeded.employee.id,
        });

        const first = await handleIdentityProvisioningEvent(event, {
          tx,
          now: NOW,
        });
        const second = await handleIdentityProvisioningEvent(event, {
          tx,
          now: new Date(NOW.getTime() + 60_000),
        });
        expect(first.status).toBe("provisioned");
        expect(second.status).toBe("provisioned");
        expect(second.changed).toBe(false);

        expect(await tx.user.count({ where: { tenantId: org.tenantId } })).toBe(
          1,
        );
        expect(
          await tx.identityLink.count({ where: { tenantId: org.tenantId } }),
        ).toBe(1);
        expect(
          await tx.userRole.count({
            where: { userId: first.userId ?? "" },
          }),
        ).toBe(1);
        expect(
          await tx.accessScope.count({
            where: { userId: first.userId ?? "" },
          }),
        ).toBe(1);
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_USER_PROVISIONED",
            },
          }),
        ).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "does not create a user when the person email is missing; audits and notifies tenant admins",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        const admin = await seedTenantAdmin(tx, org.tenantId, org.marker);
        const seeded = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email: null,
        });
        const event = makeEvent({
          tenantId: org.tenantId,
          eventType: "employee.created",
          employeeId: seeded.employee.id,
        });

        const first = await handleIdentityProvisioningEvent(event, {
          tx,
          now: NOW,
        });
        expect(first.status).toBe("skipped");
        expect(await tx.user.count({ where: { tenantId: org.tenantId } })).toBe(
          1,
        );
        expect(
          await tx.identityLink.count({
            where: { tenantId: org.tenantId, employeeId: seeded.employee.id },
          }),
        ).toBe(0);

        const audits = await tx.auditEvent.findMany({
          where: {
            tenantId: org.tenantId,
            action: "IDENTITY_PROVISIONING_SKIPPED",
          },
        });
        expect(audits).toHaveLength(1);
        expect((audits[0]?.after as Record<string, unknown>).reason).toBe(
          "missing_email",
        );
        const messages = await tx.notificationMessage.findMany({
          where: {
            tenantId: org.tenantId,
            userId: admin.id,
            templateCode: "identity.provisioning_attention",
          },
        });
        expect(messages).toHaveLength(1);
        expect(messages[0]?.channel).toBe("IN_APP");
        expect(messages[0]?.status).toBe("SENT");
        expect(messages[0]?.body).toContain("missing_email");

        await handleIdentityProvisioningEvent(event, { tx, now: NOW });
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_PROVISIONING_SKIPPED",
            },
          }),
        ).toBe(1);
        expect(
          await tx.notificationMessage.count({
            where: {
              tenantId: org.tenantId,
              userId: admin.id,
              templateCode: "identity.provisioning_attention",
            },
          }),
        ).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "refuses to link an existing user from another tenant by email (BR-002)",
    async () => {
      await withRollback(async (tx) => {
        const orgA = await seedOrg(tx);
        const orgB = await seedOrg(tx);
        const adminA = await seedTenantAdmin(tx, orgA.tenantId, orgA.marker);
        const sharedEmail = `shared-${orgA.marker}@example.com`;
        const otherUser = await tx.user.create({
          data: {
            tenantId: orgB.tenantId,
            name: "Other Tenant User",
            email: sharedEmail,
            status: "ACTIVE",
            accountType: "EMPLOYEE",
          },
        });
        const seeded = await seedEmployee(tx, {
          tenantId: orgA.tenantId,
          companyId: orgA.companyId,
          email: sharedEmail,
        });
        const event = makeEvent({
          tenantId: orgA.tenantId,
          eventType: "employee.created",
          employeeId: seeded.employee.id,
        });

        const result = await handleIdentityProvisioningEvent(event, {
          tx,
          now: NOW,
        });
        expect(result.status).toBe("conflict");
        const stillOther = await tx.user.findUniqueOrThrow({
          where: { id: otherUser.id },
          include: { identityLinks: true },
        });
        expect(stillOther.tenantId).toBe(orgB.tenantId);
        expect(stillOther.identityLinks).toHaveLength(0);
        expect(
          await tx.user.count({ where: { tenantId: orgA.tenantId } }),
        ).toBe(1);
        expect(
          await tx.identityLink.count({
            where: { tenantId: orgA.tenantId, employeeId: seeded.employee.id },
          }),
        ).toBe(0);

        const audits = await tx.auditEvent.findMany({
          where: {
            tenantId: orgA.tenantId,
            action: "IDENTITY_PROVISIONING_CONFLICT",
          },
        });
        expect(audits).toHaveLength(1);
        expect((audits[0]?.after as Record<string, unknown>).reason).toBe(
          "cross_tenant_email_conflict",
        );
        expect(
          (audits[0]?.after as Record<string, unknown>).existingUserId,
        ).toBe(otherUser.id);
        expect(
          await tx.notificationMessage.count({
            where: {
              tenantId: orgA.tenantId,
              userId: adminA.id,
              templateCode: "identity.provisioning_attention",
            },
          }),
        ).toBe(1);

        await handleIdentityProvisioningEvent(event, { tx, now: NOW });
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: orgA.tenantId,
              action: "IDENTITY_PROVISIONING_CONFLICT",
            },
          }),
        ).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "blocks activation with PENDING_ACTIVATION and reasons for inactive company, disallowed domain and ineligible employment",
    async () => {
      await withRollback(async (tx) => {
        // Inactive company.
        const inactiveOrg = await seedOrg(tx, { companyStatus: "INACTIVE" });
        const inactiveEmployee = await seedEmployee(tx, {
          tenantId: inactiveOrg.tenantId,
          companyId: inactiveOrg.companyId,
          email: `inactive-${inactiveOrg.marker}@example.com`,
          status: "ACTIVE",
        });
        const inactiveResult = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: inactiveOrg.tenantId,
            eventType: "employee.created",
            employeeId: inactiveEmployee.employee.id,
          }),
          { tx, now: NOW },
        );
        expect(inactiveResult.status).toBe("provisioned");
        const inactiveUser = await tx.user.findUniqueOrThrow({
          where: { id: inactiveResult.userId ?? "" },
        });
        expect(inactiveUser.status).toBe("PENDING_ACTIVATION");
        expect(inactiveResult.activation?.reasons).toEqual([
          "company_inactive",
        ]);

        // Disallowed email domain.
        const domainOrg = await seedOrg(tx);
        await tx.configEntry.create({
          data: {
            tenantId: domainOrg.tenantId,
            area: "EMPLOYMENT",
            key: "allowed_email_domains",
            value: ["example.com"],
            effectiveFrom: PAST,
            createdBy: "test",
          },
        });
        const badDomainEmployee = await seedEmployee(tx, {
          tenantId: domainOrg.tenantId,
          companyId: domainOrg.companyId,
          email: `blocked-${domainOrg.marker}@other.test`,
          status: "ACTIVE",
        });
        const badDomainResult = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: domainOrg.tenantId,
            eventType: "employee.created",
            employeeId: badDomainEmployee.employee.id,
          }),
          { tx, now: NOW },
        );
        expect(badDomainResult.status).toBe("provisioned");
        expect(badDomainResult.activation?.reasons).toEqual([
          "email_domain_not_allowed",
        ]);
        expect(
          (
            await tx.user.findUniqueOrThrow({
              where: { id: badDomainResult.userId ?? "" },
            })
          ).status,
        ).toBe("PENDING_ACTIVATION");

        const goodDomainEmployee = await seedEmployee(tx, {
          tenantId: domainOrg.tenantId,
          companyId: domainOrg.companyId,
          email: `allowed-${domainOrg.marker}@example.com`,
          status: "ACTIVE",
        });
        const goodDomainResult = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: domainOrg.tenantId,
            eventType: "employee.created",
            employeeId: goodDomainEmployee.employee.id,
          }),
          { tx, now: NOW },
        );
        expect(goodDomainResult.activation?.allowed).toBe(true);
        expect(
          (
            await tx.user.findUniqueOrThrow({
              where: { id: goodDomainResult.userId ?? "" },
            })
          ).status,
        ).toBe("ACTIVE");

        // Terminated employment is ineligible.
        const ineligibleOrg = await seedOrg(tx);
        const terminatedEmployee = await seedEmployee(tx, {
          tenantId: ineligibleOrg.tenantId,
          companyId: ineligibleOrg.companyId,
          email: `terminated-${ineligibleOrg.marker}@example.com`,
          status: "TERMINATED",
        });
        const ineligibleResult = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: ineligibleOrg.tenantId,
            eventType: "employee.created",
            employeeId: terminatedEmployee.employee.id,
          }),
          { tx, now: NOW },
        );
        expect(ineligibleResult.activation?.reasons).toEqual([
          "employment_status_ineligible",
        ]);
        expect(
          (
            await tx.user.findUniqueOrThrow({
              where: { id: ineligibleResult.userId ?? "" },
            })
          ).status,
        ).toBe("PENDING_ACTIVATION");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces the onboarding activation gate on provisioning and status change activation",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        await tx.configEntry.create({
          data: {
            tenantId: org.tenantId,
            area: "EMPLOYMENT",
            key: "onboarding_gate_activation",
            value: true,
            effectiveFrom: PAST,
            createdBy: "test",
          },
        });
        const email = `gate-${org.marker}@example.com`;
        const seeded = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email,
          status: "PREBOARDING",
        });
        const firstTask = await tx.onboardingTask.create({
          data: {
            tenantId: org.tenantId,
            employeeId: seeded.employee.id,
            taskCode: "SIGN_CONTRACT",
            title: "Sign contract",
            status: "NOT_STARTED",
          },
        });
        const provisionEvent = makeEvent({
          tenantId: org.tenantId,
          eventType: "employee.created",
          employeeId: seeded.employee.id,
        });
        const provisioned = await handleIdentityProvisioningEvent(
          provisionEvent,
          { tx, now: NOW },
        );
        expect(provisioned.status).toBe("provisioned");
        expect(provisioned.activation?.reasons).toEqual([
          "onboarding_incomplete",
        ]);
        expect(provisioned.activation?.openRequiredTasks).toEqual([
          "SIGN_CONTRACT",
        ]);
        const userId = provisioned.userId ?? "";
        expect(
          (await tx.user.findUniqueOrThrow({ where: { id: userId } })).status,
        ).toBe("PENDING_ACTIVATION");

        const secondTask = await tx.onboardingTask.create({
          data: {
            tenantId: org.tenantId,
            employeeId: seeded.employee.id,
            taskCode: "TAX_FORM",
            title: "Tax form",
            status: "NOT_STARTED",
          },
        });
        const blockedStatusEvent = makeEvent({
          tenantId: org.tenantId,
          eventType: "employment.status.changed",
          employeeId: seeded.employee.id,
          payload: {
            previousStatus: "PREBOARDING",
            status: "ACTIVE",
            effectiveDate: "2026-02-01",
          },
        });
        const blocked = await handleIdentityEmploymentStatusEvent(
          blockedStatusEvent,
          { tx, now: NOW },
        );
        expect(blocked.status).toBe("activated");
        expect(blocked.activated).toBe(0);
        expect(
          (await tx.user.findUniqueOrThrow({ where: { id: userId } })).status,
        ).toBe("PENDING_ACTIVATION");
        const blockedAudit = await tx.auditEvent.findMany({
          where: {
            tenantId: org.tenantId,
            action: "IDENTITY_ACTIVATION_BLOCKED",
            entityId: userId,
          },
        });
        expect(blockedAudit).toHaveLength(1);
        const blockedAfter = blockedAudit[0]?.after as Record<string, unknown>;
        expect(
          (blockedAfter.activation as Record<string, unknown>).reasons,
        ).toEqual(["onboarding_incomplete"]);
        expect(
          (blockedAfter.activation as Record<string, unknown>)
            .openRequiredTasks,
        ).toEqual(["SIGN_CONTRACT", "TAX_FORM"]);

        // Replay of the blocked event does not duplicate the audit.
        await handleIdentityEmploymentStatusEvent(blockedStatusEvent, {
          tx,
          now: NOW,
        });
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_ACTIVATION_BLOCKED",
              entityId: userId,
            },
          }),
        ).toBe(1);

        await tx.onboardingTask.update({
          where: { id: firstTask.id },
          data: { status: "COMPLETED", completedAt: NOW },
        });
        await tx.onboardingTask.update({
          where: { id: secondTask.id },
          data: { status: "WAIVED", waiverReason: "test" },
        });
        const activateEvent = makeEvent({
          tenantId: org.tenantId,
          eventType: "employment.status.changed",
          employeeId: seeded.employee.id,
          payload: {
            previousStatus: "PREBOARDING",
            status: "ACTIVE",
            effectiveDate: "2026-02-01",
          },
        });
        const activated = await handleIdentityEmploymentStatusEvent(
          activateEvent,
          { tx, now: NOW },
        );
        expect(activated.activated).toBe(1);
        expect(
          (await tx.user.findUniqueOrThrow({ where: { id: userId } })).status,
        ).toBe("ACTIVE");
        const activatedAudits = await tx.auditEvent.findMany({
          where: {
            tenantId: org.tenantId,
            action: "IDENTITY_USER_ACTIVATED",
            entityId: userId,
          },
        });
        expect(activatedAudits).toHaveLength(1);
        expect(
          (
            (activatedAudits[0]?.after as Record<string, unknown>)
              .activation as Record<string, unknown>
          ).allowed,
        ).toBe(true);

        await handleIdentityEmploymentStatusEvent(activateEvent, {
          tx,
          now: NOW,
        });
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_USER_ACTIVATED",
              entityId: userId,
            },
          }),
        ).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "revokes sessions, roles, scopes and the link on termination idempotently",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        const email = `terminate-${org.marker}@example.com`;
        const seeded = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email,
          status: "ACTIVE",
        });
        const provisioned = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: org.tenantId,
            eventType: "employee.created",
            employeeId: seeded.employee.id,
          }),
          { tx, now: NOW },
        );
        const userId = provisioned.userId ?? "";
        await tx.session.create({
          data: {
            id: `sess-${ulid()}`,
            userId,
            token: `tok-${ulid()}`,
            expiresAt: new Date(NOW.getTime() + 86_400_000),
          },
        });
        await tx.employee.update({
          where: { id: seeded.employee.id },
          data: { status: "TERMINATED", statusEffectiveAt: NOW },
        });
        await tx.employment.update({
          where: { id: seeded.employment.id },
          data: { status: "TERMINATED", statusEffectiveAt: NOW },
        });

        const statusEvent = makeEvent({
          tenantId: org.tenantId,
          eventType: "employment.status.changed",
          employeeId: seeded.employee.id,
          payload: {
            previousStatus: "ACTIVE",
            status: "TERMINATED",
            effectiveDate: "2026-02-01",
          },
        });
        const revoked = await handleIdentityEmploymentStatusEvent(statusEvent, {
          tx,
          now: NOW,
        });
        expect(revoked.status).toBe("revoked");
        expect(revoked.revoked).toBe(1);

        const user = await tx.user.findUniqueOrThrow({
          where: { id: userId },
          include: {
            sessions: true,
            userRoles: true,
            accessScopes: true,
            identityLinks: true,
          },
        });
        expect(user.status).toBe("REVOKED");
        expect(user.sessions).toHaveLength(0);
        expect(user.userRoles).toHaveLength(1);
        expect(user.userRoles[0]?.effectiveTo?.getTime()).toBe(NOW.getTime());
        expect(user.accessScopes).toHaveLength(1);
        expect(user.accessScopes[0]?.effectiveTo?.getTime()).toBe(
          NOW.getTime(),
        );
        expect(user.identityLinks[0]?.revokedAt?.getTime()).toBe(NOW.getTime());
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_ACCESS_REVOKED",
              entityId: userId,
            },
          }),
        ).toBe(1);

        await handleIdentityEmploymentStatusEvent(statusEvent, {
          tx,
          now: new Date(NOW.getTime() + 60_000),
        });
        const terminatedEvent = makeEvent({
          tenantId: org.tenantId,
          eventType: "employee.terminated",
          employeeId: seeded.employee.id,
          payload: { effectiveDate: "2026-02-01", reason: "RESIGNATION" },
        });
        await handleIdentityEmployeeTerminatedEvent(terminatedEvent, {
          tx,
          now: new Date(NOW.getTime() + 60_000),
        });
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_ACCESS_REVOKED",
              entityId: userId,
            },
          }),
        ).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "reuses the existing account, link, role and scope on rehire",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        const email = `rehire-${org.marker}@example.com`;
        const original = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email,
          status: "ACTIVE",
        });
        const provisioned = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: org.tenantId,
            eventType: "employee.created",
            employeeId: original.employee.id,
          }),
          { tx, now: NOW },
        );
        const userId = provisioned.userId ?? "";
        const terminationTime = new Date(NOW.getTime() + 60_000);
        await tx.employee.update({
          where: { id: original.employee.id },
          data: { status: "TERMINATED", statusEffectiveAt: terminationTime },
        });
        await tx.employment.update({
          where: { id: original.employment.id },
          data: { status: "TERMINATED", statusEffectiveAt: terminationTime },
        });
        await handleIdentityEmployeeTerminatedEvent(
          makeEvent({
            tenantId: org.tenantId,
            eventType: "employee.terminated",
            employeeId: original.employee.id,
            payload: {
              effectiveDate: "2026-02-01",
              reason: "RESIGNATION",
            },
          }),
          { tx, now: terminationTime },
        );
        expect(
          (await tx.user.findUniqueOrThrow({ where: { id: userId } })).status,
        ).toBe("REVOKED");

        const rehireTime = new Date(NOW.getTime() + 120_000);
        const rehired = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email,
          status: "PREBOARDING",
          statusEffectiveAt: rehireTime,
          personId: original.person.id,
        });
        const rehireResult = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: org.tenantId,
            eventType: "employee.created",
            employeeId: rehired.employee.id,
            payload: { rehire: true },
          }),
          { tx, now: rehireTime },
        );
        expect(rehireResult.status).toBe("provisioned");
        expect(rehireResult.userId).toBe(userId);
        expect(await tx.user.count({ where: { tenantId: org.tenantId } })).toBe(
          1,
        );
        const user = await tx.user.findUniqueOrThrow({
          where: { id: userId },
          include: {
            userRoles: true,
            accessScopes: true,
            identityLinks: true,
          },
        });
        expect(user.status).toBe("ACTIVE");
        expect(user.identityLinks).toHaveLength(1);
        expect(user.identityLinks[0]?.employeeId).toBe(rehired.employee.id);
        expect(user.identityLinks[0]?.personId).toBe(original.person.id);
        expect(user.identityLinks[0]?.revokedAt).toBeNull();
        expect(user.userRoles).toHaveLength(2);
        expect(
          user.userRoles.filter((row) => row.effectiveTo === null),
        ).toHaveLength(1);
        expect(
          user.userRoles.find((row) => row.effectiveTo === null)?.companyId,
        ).toBe(org.companyId);
        expect(user.accessScopes).toHaveLength(2);
        expect(
          user.accessScopes.filter((row) => row.effectiveTo === null),
        ).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "moves the OWN access scope on employment.assignment.changed preserving history",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        const companyB = await tx.company.create({
          data: {
            tenantId: org.tenantId,
            groupId: org.groupId,
            code: `IP-CB-${org.marker}`,
            name: "Second company",
          },
        });
        const seeded = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email: `assign-${org.marker}@example.com`,
          status: "ACTIVE",
        });
        const provisioned = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: org.tenantId,
            eventType: "employee.created",
            employeeId: seeded.employee.id,
          }),
          { tx, now: NOW },
        );
        const userId = provisioned.userId ?? "";
        const moveTime = new Date(NOW.getTime() + 60_000);
        await tx.employment.update({
          where: { id: seeded.employment.id },
          data: { companyId: companyB.id },
        });
        await tx.employee.update({
          where: { id: seeded.employee.id },
          data: { companyId: companyB.id },
        });
        const event = makeEvent({
          tenantId: org.tenantId,
          eventType: "employment.assignment.changed",
          employeeId: seeded.employee.id,
          aggregateType: "ReportingAssignment",
          aggregateId: `assignment-${org.marker}`,
          payload: {
            employeeId: seeded.employee.id,
            effectiveDate: "2026-02-02",
          },
          occurredAt: moveTime,
        });
        const result = await handleIdentityAssignmentEvent(event, {
          tx,
          now: moveTime,
        });
        expect(result.status).toBe("synced");
        expect(result.updated).toBe(1);
        const scopes = await tx.accessScope.findMany({
          where: { userId, scopeType: "OWN" },
          orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
        });
        expect(scopes).toHaveLength(2);
        expect(scopes[0]?.companyId).toBe(org.companyId);
        expect(scopes[0]?.effectiveTo?.getTime()).toBe(moveTime.getTime());
        expect(scopes[1]?.companyId).toBe(companyB.id);
        expect(scopes[1]?.effectiveTo).toBeNull();
        expect(scopes[1]?.effectiveFrom.getTime()).toBe(moveTime.getTime());
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_ACCESS_SYNCED",
            },
          }),
        ).toBe(1);

        const replay = await handleIdentityAssignmentEvent(event, {
          tx,
          now: new Date(moveTime.getTime() + 60_000),
        });
        expect(replay.updated).toBe(0);
        expect(
          await tx.accessScope.count({ where: { userId, scopeType: "OWN" } }),
        ).toBe(2);
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_ACCESS_SYNCED",
            },
          }),
        ).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "background job revokes effective-dated terminated employees and activates pending users when the gate passes",
    async () => {
      await withRollback(async (tx) => {
        const org = await seedOrg(tx);
        // Effective-dated termination after NOW.
        const terminated = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email: `job-term-${org.marker}@example.com`,
          status: "ACTIVE",
        });
        const terminatedProvisioned = await handleIdentityProvisioningEvent(
          makeEvent({
            tenantId: org.tenantId,
            eventType: "employee.created",
            employeeId: terminated.employee.id,
          }),
          { tx, now: NOW },
        );
        const terminatedUserId = terminatedProvisioned.userId ?? "";
        await tx.session.create({
          data: {
            id: `sess-${ulid()}`,
            userId: terminatedUserId,
            token: `tok-${ulid()}`,
            expiresAt: new Date(NOW.getTime() + 86_400_000),
          },
        });
        const effectiveAt = new Date("2026-03-10T00:00:00.000Z");
        await tx.employee.update({
          where: { id: terminated.employee.id },
          data: { status: "TERMINATED", statusEffectiveAt: effectiveAt },
        });
        await tx.employment.update({
          where: { id: terminated.employment.id },
          data: { status: "TERMINATED", statusEffectiveAt: effectiveAt },
        });

        // Pending activation account whose gate passes (company gate not set).
        const pending = await seedEmployee(tx, {
          tenantId: org.tenantId,
          companyId: org.companyId,
          email: `job-pending-${org.marker}@example.com`,
          status: "PROBATION",
        });
        const pendingUserId = (
          await tx.user.create({
            data: {
              tenantId: org.tenantId,
              name: "Pending Employee",
              email: `job-pending-${org.marker}@example.com`,
              status: "PENDING_ACTIVATION",
              accountType: "EMPLOYEE",
            },
          })
        ).id;
        await tx.identityLink.create({
          data: {
            userId: pendingUserId,
            tenantId: org.tenantId,
            provider: "PASSWORD",
            externalSubject: pendingUserId,
            emailSnapshot: `job-pending-${org.marker}@example.com`,
            personId: pending.person.id,
            employeeId: pending.employee.id,
          },
        });

        const beforeEffective = new Date("2026-03-01T00:00:00.000Z");
        const early = await runIdentitySyncEmploymentStatusJob(
          beforeEffective,
          {
            tx,
            tenantId: org.tenantId,
          },
        );
        expect(early.revoked).toBe(0);
        expect(
          (await tx.user.findUniqueOrThrow({ where: { id: terminatedUserId } }))
            .status,
        ).toBe("ACTIVE");
        // Pending employee statusEffectiveAt is PAST so early run activates it.
        expect(early.activated).toBe(1);
        expect(
          (await tx.user.findUniqueOrThrow({ where: { id: pendingUserId } }))
            .status,
        ).toBe("ACTIVE");

        const afterEffective = new Date("2026-03-11T00:00:00.000Z");
        const due = await runIdentitySyncEmploymentStatusJob(afterEffective, {
          tx,
          tenantId: org.tenantId,
        });
        expect(due.revoked).toBe(1);
        const revokedUser = await tx.user.findUniqueOrThrow({
          where: { id: terminatedUserId },
          include: { sessions: true, userRoles: true, accessScopes: true },
        });
        expect(revokedUser.status).toBe("REVOKED");
        expect(revokedUser.sessions).toHaveLength(0);
        expect(revokedUser.userRoles[0]?.effectiveTo?.getTime()).toBe(
          afterEffective.getTime(),
        );
        expect(revokedUser.accessScopes[0]?.effectiveTo?.getTime()).toBe(
          afterEffective.getTime(),
        );
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_ACCESS_REVOKED",
              entityId: terminatedUserId,
            },
          }),
        ).toBe(1);

        const repeat = await runIdentitySyncEmploymentStatusJob(
          new Date("2026-03-12T00:00:00.000Z"),
          { tx, tenantId: org.tenantId },
        );
        expect(repeat.revoked).toBe(0);
        expect(repeat.activated).toBe(0);
        expect(
          await tx.auditEvent.count({
            where: {
              tenantId: org.tenantId,
              action: "IDENTITY_ACCESS_REVOKED",
              entityId: terminatedUserId,
            },
          }),
        ).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
