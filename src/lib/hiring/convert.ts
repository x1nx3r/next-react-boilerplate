import type {
  Application,
  Candidate,
  Person,
  Prisma,
  Vacancy,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { reuseDocumentForEntity } from "@/lib/documents/documents";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import {
  createEmployee,
  createEmployeeForExistingPerson,
} from "@/lib/people/employees";
import { domainError, DomainError } from "@/lib/platform/errors";
import {
  assertActorWritable,
  loadApplicationForActor,
  requireActorIdentity,
} from "@/lib/hiring/access";
import { getReusableDocumentTypes } from "@/lib/hiring/config";
import { hiringError } from "@/lib/hiring/errors";
import {
  runHiringMutation,
  type HiringMutationOptions,
} from "@/lib/hiring/http";
import { notifyApplicationConverted } from "@/lib/hiring/notify";
import {
  assertNoPrototypeKeys,
  convertApplicationSchema,
  parseWithSchema,
} from "@/lib/hiring/schemas";

const PROFILE_KEYS = [
  "legalName",
  "preferredName",
  "dateOfBirth",
  "gender",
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

export type ConversionView = {
  applicationId: string;
  tenantId: string;
  candidateId: string;
  employeeId: string;
  personId: string;
  employmentId: string;
  employeeCode: string;
  linkedExistingPerson: boolean;
  reusedDocumentIds: string[];
  alreadyConverted: boolean;
};

function safeRecord(value: Prisma.JsonValue | null): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function stringValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function todayDateOnlyInTimezone(now: Date, timeZone: string | null): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(now);
      const year = parts.find((part) => part.type === "year")?.value;
      const month = parts.find((part) => part.type === "month")?.value;
      const day = parts.find((part) => part.type === "day")?.value;
      if (year && month && day) return `${year}-${month}-${day}`;
    } catch {
      // fall back to UTC
    }
  }
  return now.toISOString().slice(0, 10);
}

function buildEmployeeInput(
  input: Record<string, unknown>,
  candidate: Candidate,
  vacancy: Vacancy,
  acceptedOfferStartDate: Date | null,
  fallbackStartDate: string,
): Record<string, unknown> {
  const profile = safeRecord(candidate.profile);
  const payload: Record<string, unknown> = {};
  for (const key of PROFILE_KEYS) {
    if (input[key] !== undefined) {
      payload[key] = input[key];
    } else if (profile[key] !== undefined) {
      payload[key] = profile[key];
    }
  }
  payload.legalName =
    input.legalName ?? stringValue(payload.legalName) ?? candidate.fullName;
  payload.personalEmail =
    input.personalEmail ??
    stringValue(payload.personalEmail) ??
    candidate.email;
  if (input.phone !== undefined) {
    payload.phone = input.phone;
  } else if (payload.phone === undefined) {
    payload.phone = candidate.phone;
  }
  const employmentTypeId =
    input.employmentTypeId ?? vacancy.employmentTypeId ?? undefined;
  const orgUnitId = input.orgUnitId ?? vacancy.orgUnitId ?? undefined;
  const positionId = input.positionId ?? vacancy.positionId ?? undefined;
  const fields: Record<string, string> = {};
  if (typeof employmentTypeId !== "string" || employmentTypeId.trim() === "") {
    fields.employmentTypeId = "required";
  }
  if (typeof orgUnitId !== "string" || orgUnitId.trim() === "") {
    fields.orgUnitId = "required";
  }
  if (typeof positionId !== "string" || positionId.trim() === "") {
    fields.positionId = "required";
  }
  if (Object.keys(fields).length > 0) {
    throw domainError("VALIDATION_FAILED", fields);
  }
  payload.employmentTypeId = employmentTypeId;
  payload.orgUnitId = orgUnitId;
  payload.positionId = positionId;
  payload.startDate =
    input.startDate ??
    (acceptedOfferStartDate
      ? acceptedOfferStartDate.toISOString().slice(0, 10)
      : fallbackStartDate);
  if (input.probationEndDate !== undefined) {
    payload.probationEndDate = input.probationEndDate;
  }
  return payload;
}

async function findConfidentPersonMatch(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    candidate: Candidate;
    email: string;
    externalSubject: string | null;
    nik: string | null;
  },
): Promise<Person | null> {
  const personIds = new Set<string>();
  const addPerson = async (personId: string | null | undefined) => {
    if (!personId) return;
    const person = await tx.person.findFirst({
      where: { id: personId, tenantId: input.tenantId, status: "ACTIVE" },
      select: { id: true },
    });
    if (person) personIds.add(person.id);
  };
  const orPerson: Prisma.PersonWhereInput[] = [
    { personalEmail: { equals: input.email, mode: "insensitive" } },
  ];
  if (input.nik) orPerson.push({ nik: input.nik });
  const persons = await tx.person.findMany({
    where: {
      tenantId: input.tenantId,
      status: "ACTIVE",
      OR: orPerson,
    },
    select: { id: true },
  });
  for (const person of persons) personIds.add(person.id);
  const orCandidate: Prisma.CandidateWhereInput[] = [
    { email: { equals: input.email, mode: "insensitive" } },
  ];
  if (input.externalSubject) {
    orCandidate.push({ externalSubject: input.externalSubject });
  }
  const linkedCandidates = await tx.candidate.findMany({
    where: {
      tenantId: input.tenantId,
      linkedPersonId: { not: null },
      OR: orCandidate,
    },
    select: { linkedPersonId: true },
  });
  for (const linked of linkedCandidates) {
    await addPerson(linked.linkedPersonId);
  }
  if (input.candidate.linkedPersonId) {
    await addPerson(input.candidate.linkedPersonId);
  }
  if (personIds.size > 1) {
    throw hiringError("IDENTITY_AMBIGUOUS", {
      identity: "multiple_matches",
    });
  }
  if (personIds.size === 0) return null;
  const person = await tx.person.findFirst({
    where: {
      id: [...personIds][0],
      tenantId: input.tenantId,
      status: "ACTIVE",
    },
  });
  if (!person) return null;
  const activeEmployee = await tx.employee.findFirst({
    where: {
      tenantId: input.tenantId,
      personId: person.id,
      status: { notIn: ["TERMINATED", "ARCHIVED"] },
    },
    select: { id: true },
  });
  if (activeEmployee) {
    throw hiringError("IDENTITY_AMBIGUOUS", {
      personId: "active_employment_exists",
    });
  }
  return person;
}

function translateIdentityError(error: unknown): unknown {
  if (
    error instanceof DomainError &&
    (error.code === "IDENTITY_ALREADY_REGISTERED" ||
      error.code === "EMPLOYEE_DUPLICATE")
  ) {
    return hiringError(
      "IDENTITY_AMBIGUOUS",
      error.fields ?? {
        identity: "duplicate_identity",
      },
    );
  }
  return error;
}

export async function convertApplication(
  actor: ActorContext,
  applicationId: string,
  rawInput: unknown = {},
  options?: HiringMutationOptions,
): Promise<ConversionView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(
    convertApplicationSchema,
    rawInput ?? {},
  ) as Record<string, unknown>;
  return runHiringMutation<ConversionView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `POST /api/v1/hiring/applications/${applicationId}/convert`,
    rawInput ?? {},
    options,
    async (tx) => {
      const application = await loadApplicationForActor<Application>(
        tx,
        actor,
        applicationId,
      );
      await tx.$queryRaw`SELECT id FROM applications WHERE id = ${application.id} AND tenant_id = ${actor.tenantId} FOR UPDATE`;
      const freshApplication = await tx.application.findUniqueOrThrow({
        where: { id: application.id },
      });
      const vacancy = await tx.vacancy.findUnique({
        where: { id: freshApplication.vacancyId },
        include: { company: { select: { timezone: true } } },
      });
      if (!vacancy || vacancy.tenantId !== actor.tenantId) {
        throw domainError("NOT_FOUND");
      }
      requirePermission(actor, "hris.hiring.convert", {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      });
      if (freshApplication.convertedEmployeeId) {
        const employee = await tx.employee.findUnique({
          where: { id: freshApplication.convertedEmployeeId },
          select: { id: true, personId: true, employeeCode: true },
        });
        if (!employee) throw domainError("NOT_FOUND");
        const employment = await tx.employment.findUnique({
          where: { employeeId: employee.id },
          select: { id: true },
        });
        return {
          applicationId: freshApplication.id,
          tenantId: actor.tenantId,
          candidateId: freshApplication.candidateId,
          employeeId: employee.id,
          personId: employee.personId,
          employmentId: employment?.id ?? "",
          employeeCode: employee.employeeCode,
          linkedExistingPerson: true,
          reusedDocumentIds: [],
          alreadyConverted: true,
        };
      }
      if (freshApplication.status !== "HIRED") {
        throw domainError("CONFLICT_STATE", {
          status: "application_not_hired",
        });
      }
      // Serialize conversions for the same candidate across different
      // applications so identity matching/linking cannot create two
      // Person+Employee pairs from a concurrent race.
      await tx.$queryRaw`SELECT id FROM candidates WHERE id = ${freshApplication.candidateId} AND tenant_id = ${actor.tenantId} FOR UPDATE`;
      const candidate = await tx.candidate.findFirst({
        where: {
          id: freshApplication.candidateId,
          tenantId: actor.tenantId,
        },
      });
      if (!candidate) throw domainError("NOT_FOUND");
      const acceptedOffer = await tx.offer.findFirst({
        where: {
          tenantId: actor.tenantId,
          applicationId: freshApplication.id,
          status: "ACCEPTED",
        },
        orderBy: [{ respondedAt: "desc" }, { id: "desc" }],
        select: { proposedStartDate: true },
      });
      const startDate = todayDateOnlyInTimezone(
        new Date(),
        vacancy.company.timezone,
      );
      const employeeInput = buildEmployeeInput(
        input,
        candidate,
        vacancy,
        acceptedOffer?.proposedStartDate ?? null,
        startDate,
      );
      const email = candidate.email.trim().toLowerCase();
      const nikValue =
        stringValue(input.nik) ??
        stringValue(safeRecord(candidate.profile).nik);
      const existingPerson = await findConfidentPersonMatch(tx, {
        tenantId: actor.tenantId,
        candidate,
        email,
        externalSubject: candidate.externalSubject,
        nik: nikValue,
      });
      let result;
      try {
        result = existingPerson
          ? await createEmployeeForExistingPerson(
              actor,
              existingPerson.id,
              employeeInput as Parameters<
                typeof createEmployeeForExistingPerson
              >[2],
              tx,
            )
          : await createEmployee(
              actor,
              employeeInput as Parameters<typeof createEmployee>[1],
              tx,
            );
      } catch (error) {
        throw translateIdentityError(error);
      }
      const updatedApplication = await tx.application.update({
        where: { id: freshApplication.id },
        data: { convertedEmployeeId: result.employeeId },
      });
      await tx.candidate.update({
        where: { id: candidate.id },
        data: { linkedPersonId: result.personId },
      });
      const reusableTypes = await getReusableDocumentTypes(
        actor.tenantId,
        vacancy.companyId,
        tx,
      );
      const reusedDocumentIds: string[] = [];
      if (reusableTypes.length > 0) {
        const sourceDocuments = await tx.document.findMany({
          where: {
            tenantId: actor.tenantId,
            archivedAt: null,
            documentType: { code: { in: reusableTypes } },
            OR: [
              { entityType: "Candidate", entityId: candidate.id },
              ...(candidate.cvDocumentId
                ? [{ id: candidate.cvDocumentId }]
                : []),
            ],
          },
          select: { id: true },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });
        for (const document of sourceDocuments) {
          const reused = await reuseDocumentForEntity(
            {
              tenantId: actor.tenantId,
              companyId: vacancy.companyId,
              sourceDocumentId: document.id,
              entityType: "Employee",
              entityId: result.employeeId,
              uploadedBy: actor.userId,
            },
            tx,
          );
          if (reused && !reusedDocumentIds.includes(reused.documentId)) {
            reusedDocumentIds.push(reused.documentId);
          }
        }
      }
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: vacancy.companyId,
        action: "CANDIDATE_CONVERTED",
        entityType: "Application",
        entityId: updatedApplication.id,
        after: {
          applicationId: updatedApplication.id,
          candidateId: candidate.id,
          employeeId: result.employeeId,
          personId: result.personId,
          employmentId: result.employmentId,
          employeeCode: result.employeeCode,
          linkedExistingPerson: Boolean(existingPerson),
          reusedDocumentIds,
        },
      });
      await notifyApplicationConverted(tx, {
        tenantId: actor.tenantId,
        companyId: vacancy.companyId,
        applicationId: updatedApplication.id,
        employeeId: result.employeeId,
        employeeCode: result.employeeCode,
        vacancyTitle: vacancy.title,
      });
      return {
        applicationId: updatedApplication.id,
        tenantId: actor.tenantId,
        candidateId: candidate.id,
        employeeId: result.employeeId,
        personId: result.personId,
        employmentId: result.employmentId,
        employeeCode: result.employeeCode,
        linkedExistingPerson: Boolean(existingPerson),
        reusedDocumentIds,
        alreadyConverted: false,
      };
    },
  );
}
