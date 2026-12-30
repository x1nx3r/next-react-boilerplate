import { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, requirePermission } from "@/lib/identity/authorize";
import {
  getAllowedTenantIds,
  assertEmployeeInScope,
  type ScopeDb,
} from "@/lib/identity/scope";
import {
  purgeEmployeeSchema,
  type PurgeEmployeeInput,
} from "@/lib/identity/schemas";
import { writeAudit } from "@/lib/audit/write";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

/**
 * Person fields cleared by the controlled purge/anonymization path
 * (FR-143/AC-158/AC-910/BR-005). IDs, employee code, employment and payroll
 * history remain intact.
 */
export const PURGE_ANONYMIZED_FIELDS = [
  "legalName",
  "preferredName",
  "dateOfBirth",
  "gender",
  "religion",
  "personalEmail",
  "phone",
  "address",
  "maritalStatus",
  "dependents",
  "emergencyContact",
  "education",
  "photoDocumentId",
  "nik",
  "npwp",
  "bpjsKesehatanNo",
  "bpjsTkNo",
  "bankName",
  "bankAccountNumber",
  "bankAccountHolder",
] as const;

const TERMINAL_EMPLOYMENT_STATUSES = new Set(["TERMINATED", "ARCHIVED"]);

/**
 * Workflow instances in these states are terminal (or historical) and do not
 * block a purge. Every other status is treated as an open dependency.
 */
const OPEN_WORKFLOW_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "IN_REVIEW",
  "RETURNED",
] as const;

const LINKED_ENTITY_TYPES = ["EMPLOYEE", "Employee", "PERSON", "Person"];

function zodFields(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((part) => String(part)).join(".")
        : "body";
    if (!fields[key]) fields[key] = issue.message || "validation.invalid";
  }
  return fields;
}

function parseInput(input: PurgeEmployeeInput) {
  if (input?.confirm !== true) {
    throw domainError("VALIDATION_FAILED", {
      confirm: "validation.confirmRequired",
    });
  }
  const parsed = purgeEmployeeSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError("VALIDATION_FAILED", zodFields(parsed.error.issues));
  }
  return parsed.data;
}

function assertWritable(actor: ActorContext): void {
  if (actor?.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot purge employees.",
    );
  }
}

export type PurgeEmployeeResult = {
  ok: true;
  employeeId: string;
  employeeCode: string;
  personId: string;
  anonymizedAt: string;
  alreadyAnonymized: boolean;
  changedFields: readonly string[];
  linkedUserIds: string[];
  sessionsDeleted: number;
  twoFactorsDeleted: number;
  rolesEnded: number;
  scopesEnded: number;
  identityLinksUpdated: number;
};

/**
 * Controlled purge/anonymization for an employee's Person and linked login
 * accounts. Blocking rules (PURGE_BLOCKED, 409):
 * 1. Person.legalHold is true.
 * 2. Employee.status is not TERMINATED or ARCHIVED.
 * 3. A Document linked to the Employee/Person still has legalHold = true.
 * 4. A WorkflowInstance for the Employee/Person is still open
 *    (DRAFT, SUBMITTED, IN_REVIEW or RETURNED).
 *
 * Replaying against an already anonymized Person returns the same result
 * without writing another audit event or mutating rows again.
 */
export async function purgeEmployee(
  actor: ActorContext,
  employeeId: string,
  input: PurgeEmployeeInput,
  tx?: Prisma.TransactionClient,
): Promise<PurgeEmployeeResult> {
  assertWritable(actor);
  requirePermission(actor, "hris.employee.purge");
  const parsed = parseInput(input);
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "validation.required",
    });
  }
  const reason = parsed.reason?.trim() || null;

  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<PurgeEmployeeResult> => {
    const employee = await db.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        tenantId: true,
        companyId: true,
        employeeCode: true,
        status: true,
        personId: true,
        person: {
          select: {
            id: true,
            tenantId: true,
            legalHold: true,
            anonymizedAt: true,
          },
        },
      },
    });
    if (!employee) throw domainError("NOT_FOUND");

    const allowedTenants = await getAllowedTenantIds(
      actor,
      db as unknown as ScopeDb,
    );
    if (!allowedTenants.includes(employee.tenantId)) {
      throw new PermissionError(
        "TENANT_SCOPE_VIOLATION",
        "Employee belongs to another tenant",
      );
    }
    await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);

    if (employee.person.anonymizedAt) {
      return {
        ok: true,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        personId: employee.personId,
        anonymizedAt: employee.person.anonymizedAt.toISOString(),
        alreadyAnonymized: true,
        changedFields: PURGE_ANONYMIZED_FIELDS,
        linkedUserIds: [],
        sessionsDeleted: 0,
        twoFactorsDeleted: 0,
        rolesEnded: 0,
        scopesEnded: 0,
        identityLinksUpdated: 0,
      };
    }

    if (employee.person.legalHold) {
      throw domainError("PURGE_BLOCKED", { reason: "LEGAL_HOLD" });
    }
    if (!TERMINAL_EMPLOYMENT_STATUSES.has(employee.status)) {
      throw domainError("PURGE_BLOCKED", { reason: "ACTIVE_EMPLOYMENT" });
    }

    const [heldDocument, openWorkflow] = await Promise.all([
      db.document.findFirst({
        where: {
          tenantId: employee.tenantId,
          legalHold: true,
          entityType: { in: LINKED_ENTITY_TYPES },
          entityId: { in: [employee.id, employee.personId] },
        },
        select: { id: true },
      }),
      db.workflowInstance.findFirst({
        where: {
          tenantId: employee.tenantId,
          status: { in: [...OPEN_WORKFLOW_STATUSES] },
          entityType: { in: LINKED_ENTITY_TYPES },
          entityId: { in: [employee.id, employee.personId] },
        },
        select: { id: true },
      }),
    ]);
    if (heldDocument) {
      throw domainError("PURGE_BLOCKED", {
        reason: "DOCUMENT_LEGAL_HOLD",
      });
    }
    if (openWorkflow) {
      throw domainError("PURGE_BLOCKED", { reason: "OPEN_WORKFLOW" });
    }

    const now = new Date();
    const links = await db.identityLink.findMany({
      where: {
        tenantId: employee.tenantId,
        OR: [{ personId: employee.personId }, { employeeId: employee.id }],
      },
      select: { id: true, userId: true, revokedAt: true },
    });
    const linkedUserIds = [...new Set(links.map((link) => link.userId))];

    await db.person.update({
      where: { id: employee.personId },
      data: {
        legalName: "Anonymized Person",
        preferredName: null,
        dateOfBirth: null,
        gender: null,
        religion: null,
        personalEmail: null,
        phone: null,
        address: Prisma.DbNull,
        maritalStatus: null,
        dependents: Prisma.DbNull,
        emergencyContact: Prisma.DbNull,
        education: Prisma.DbNull,
        photoDocumentId: null,
        nik: null,
        npwp: null,
        bpjsKesehatanNo: null,
        bpjsTkNo: null,
        bankName: null,
        bankAccountNumber: null,
        bankAccountHolder: null,
        anonymizedAt: now,
      },
    });

    let sessionsDeleted = 0;
    let twoFactorsDeleted = 0;
    let rolesEnded = 0;
    let scopesEnded = 0;
    let invitationsRevoked = 0;

    if (linkedUserIds.length > 0) {
      const users = await db.user.findMany({
        where: { id: { in: linkedUserIds } },
        select: { id: true },
      });
      for (const user of users) {
        await db.user.update({
          where: { id: user.id },
          data: {
            name: "Anonymized User",
            email: `anonymized-${user.id}@anonymized.invalid`,
            emailVerified: false,
            status: "REVOKED",
            jobTitle: null,
            phoneNumber: null,
            image: null,
            twoFactorEnabled: false,
          },
        });
      }
      const sessionDeletion = await db.session.deleteMany({
        where: { userId: { in: linkedUserIds } },
      });
      const factorDeletion = await db.twoFactor.deleteMany({
        where: { userId: { in: linkedUserIds } },
      });
      const roleUpdate = await db.userRole.updateMany({
        where: {
          userId: { in: linkedUserIds },
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        data: { effectiveTo: now },
      });
      const scopeUpdate = await db.accessScope.updateMany({
        where: {
          userId: { in: linkedUserIds },
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        data: { effectiveTo: now },
      });
      const invitationUpdate = await db.userInvitation.updateMany({
        where: {
          userId: { in: linkedUserIds },
          usedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
      sessionsDeleted = sessionDeletion.count;
      twoFactorsDeleted = factorDeletion.count;
      rolesEnded = roleUpdate.count;
      scopesEnded = scopeUpdate.count;
      invitationsRevoked = invitationUpdate.count;
    }

    let identityLinksUpdated = 0;
    if (links.length > 0) {
      const linkUpdate = await db.identityLink.updateMany({
        where: { id: { in: links.map((link) => link.id) } },
        data: { emailSnapshot: null },
      });
      identityLinksUpdated = linkUpdate.count;
    }

    await writeAudit(db, {
      tenantId: employee.tenantId,
      companyId: employee.companyId,
      actorUserId: actor.userId,
      action: "PURGE_EXECUTED",
      entityType: "Person",
      entityId: employee.personId,
      before: {
        legalName: true,
        personalEmail: true,
        linkedUserIds,
        anonymizedAt: null,
      },
      after: {
        result: "ANONYMIZED",
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        personId: employee.personId,
        anonymizedAt: now.toISOString(),
        changedFields: [...PURGE_ANONYMIZED_FIELDS],
        linkedUserIds,
        sessionsDeleted,
        twoFactorsDeleted,
        rolesEnded,
        scopesEnded,
        invitationsRevoked,
        identityLinksUpdated,
        preserved: {
          employee: true,
          payroll: true,
          audit: true,
        },
      },
      reason,
      requestId: actor.requestId,
      sensitive: true,
    });

    return {
      ok: true,
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      personId: employee.personId,
      anonymizedAt: now.toISOString(),
      alreadyAnonymized: false,
      changedFields: PURGE_ANONYMIZED_FIELDS,
      linkedUserIds,
      sessionsDeleted,
      twoFactorsDeleted,
      rolesEnded,
      scopesEnded,
      identityLinksUpdated,
    };
  };

  return tx
    ? run(tx)
    : getPlatformPrisma().$transaction(run, { timeout: 20_000 });
}
