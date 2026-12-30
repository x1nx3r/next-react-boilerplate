import { logUnexpectedError } from "@/lib/platform/logging";
import type {
  Company,
  MasterValue,
  OrganizationUnit,
  Person,
  Position,
  Prisma,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { maskPersonFields } from "@/lib/identity/mask";
import { resolveActorEmployeeId, type ScopeDb } from "@/lib/identity/scope";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { toJsonValue } from "@/lib/platform/json";
import { dispatchEvents, enqueueEvent } from "@/lib/platform/outbox";
import { employeeModuleError } from "@/lib/people/employee-errors";
import {
  createEmployeeSchema,
  EMPLOYMENT_CONTROLLED_FIELDS,
  employeeProfilePatchSchema,
  findRestrictedSelfFields,
  rehireEmployeeSchema,
  resolveSelfServiceFields,
  type CreateEmployeeInput,
  type CreateEmployeeParsed,
  type EmployeeProfilePatch,
  type EmployeeProfilePatchParsed,
  type RehireEmployeeInput,
  type RehireEmployeeParsed,
} from "@/lib/people/employee-schemas";
import { nextEmployeeCode } from "@/lib/people/numbering";
import { generateOnboardingTasksForEmployee } from "@/lib/onboarding/tasks";

const TERMINAL_EMPLOYMENT_STATUSES = new Set(["TERMINATED", "ARCHIVED"]);
const SENSITIVE_WRITE_FIELDS = new Set([
  "religion",
  "nik",
  "npwp",
  "bpjsKesehatanNo",
  "bpjsTkNo",
  "bankName",
  "bankAccountNumber",
  "bankAccountHolder",
]);
const PERSON_FIELDS = [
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

export type CreateEmployeeOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
};

export type EmployeeMutationResult = {
  employeeId: string;
  personId: string;
  employmentId: string;
  employeeCode: string;
  status: "PREBOARDING";
};

type ParsedAssignmentInput = {
  employmentTypeId: string;
  startDate: Date;
  orgUnitId: string;
  positionId: string;
  probationEndDate?: Date | null;
};

function splitOptions(
  input?: Prisma.TransactionClient | CreateEmployeeOptions,
): CreateEmployeeOptions {
  if (!input) return {};
  const candidate = input as CreateEmployeeOptions & {
    $queryRaw?: unknown;
    $executeRaw?: unknown;
  };
  if (
    typeof candidate.$queryRaw === "function" ||
    typeof candidate.$executeRaw === "function"
  ) {
    return { tx: input as Prisma.TransactionClient };
  }
  return input as CreateEmployeeOptions;
}

function assertWritable(actor: ActorContext): void {
  if (actor?.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify employee records.",
    );
  }
}

function zodFields(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
  fallbackKey: string,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((part) => String(part)).join(".")
        : fallbackKey;
    if (fields[key]) continue;
    fields[key] = issue.message.startsWith("validation.")
      ? issue.message
      : "validation.invalid";
  }
  return fields;
}

function parseCreateInput(input: CreateEmployeeInput): CreateEmployeeParsed {
  const parsed = createEmployeeSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodFields(parsed.error.issues, "body"),
    );
  }
  return parsed.data;
}

function parseRehireInput(input: RehireEmployeeInput): RehireEmployeeParsed {
  const parsed = rehireEmployeeSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodFields(parsed.error.issues, "body"),
    );
  }
  return parsed.data;
}

function parsePatchInput(
  input: EmployeeProfilePatch,
): EmployeeProfilePatchParsed {
  const parsed = employeeProfilePatchSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodFields(parsed.error.issues, "patch"),
    );
  }
  return parsed.data;
}

async function dispatchEventsBestEffort(): Promise<void> {
  try {
    await dispatchEvents();
  } catch (error) {
    logUnexpectedError("people.outbox", error);
  }
}

async function runMutation<T>(
  actor: ActorContext,
  defaultScopeKey: string,
  payload: unknown,
  rawOptions: Prisma.TransactionClient | CreateEmployeeOptions | undefined,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const options = splitOptions(rawOptions);
  if (options.tx) return run(options.tx);
  const prisma = getPlatformPrisma();
  if (options.idempotencyKey !== undefined) {
    const key = options.idempotencyKey.trim();
    if (!key) {
      throw domainError("VALIDATION_FAILED", {
        idempotencyKey: "must_not_be_empty",
      });
    }
    const result = await withIdempotency(
      prisma,
      {
        tenantId: actor.tenantId,
        scopeKey: options.scopeKey ?? defaultScopeKey,
        key,
        requestHash: hashRequest(payload),
      },
      async (tx) => {
        const body = await run(tx);
        return { status: 201, body };
      },
    );
    await dispatchEventsBestEffort();
    return result.body;
  }
  const body = await prisma.$transaction(run);
  await dispatchEventsBestEffort();
  return body;
}

type ResolvedAssignment = {
  orgUnit: OrganizationUnit;
  company: Company;
  position: Position;
  employmentType: MasterValue;
};

async function resolveAssignment(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  token: string,
  input: ParsedAssignmentInput,
): Promise<ResolvedAssignment> {
  const orgUnit = await tx.organizationUnit.findFirst({
    where: { id: input.orgUnitId, tenantId: actor.tenantId },
  });
  if (!orgUnit || orgUnit.status !== "ACTIVE") {
    throw domainError("VALIDATION_FAILED", {
      orgUnitId: "invalid_or_inactive",
    });
  }
  const company = await tx.company.findFirst({
    where: { id: orgUnit.companyId, tenantId: actor.tenantId },
  });
  if (!company || company.status !== "ACTIVE") {
    throw domainError("VALIDATION_FAILED", {
      companyId: "invalid_or_inactive",
    });
  }
  requirePermission(actor, token, {
    tenantId: actor.tenantId,
    companyId: orgUnit.companyId,
  });
  const position = await tx.position.findFirst({
    where: { id: input.positionId, tenantId: actor.tenantId },
  });
  if (
    !position ||
    position.status !== "ACTIVE" ||
    (position.companyId !== null && position.companyId !== orgUnit.companyId) ||
    (position.orgUnitId !== null && position.orgUnitId !== orgUnit.id)
  ) {
    throw domainError("VALIDATION_FAILED", {
      positionId: "invalid_or_inactive",
    });
  }
  const employmentType = await tx.masterValue.findFirst({
    where: {
      id: input.employmentTypeId,
      tenantId: actor.tenantId,
      type: "EMPLOYMENT_TYPE",
    },
  });
  if (!employmentType || !employmentType.active) {
    throw domainError("VALIDATION_FAILED", {
      employmentTypeId: "invalid_or_inactive",
    });
  }
  return { orgUnit, company, position, employmentType };
}

async function assertNoDuplicatePerson(
  tx: Prisma.TransactionClient,
  tenantId: string,
  input: {
    nik?: string | null;
    npwp?: string | null;
    personalEmail?: string | null;
  },
): Promise<void> {
  const or: Prisma.PersonWhereInput[] = [];
  if (input.nik) or.push({ nik: input.nik });
  if (input.npwp) or.push({ npwp: input.npwp });
  if (input.personalEmail) {
    or.push({
      personalEmail: { equals: input.personalEmail, mode: "insensitive" },
    });
  }
  if (or.length === 0) return;
  const matches = await tx.person.findMany({
    where: { tenantId, status: "ACTIVE", OR: or },
    select: { nik: true, npwp: true, personalEmail: true },
  });
  if (matches.length === 0) return;
  const fields: Record<string, string> = {};
  let identityDuplicate = false;
  for (const match of matches) {
    if (input.nik && match.nik === input.nik) {
      fields.nik = "identity_already_registered";
      identityDuplicate = true;
    }
    if (input.npwp && match.npwp === input.npwp) {
      fields.npwp = "identity_already_registered";
      identityDuplicate = true;
    }
    if (
      input.personalEmail &&
      match.personalEmail &&
      match.personalEmail.toLowerCase() === input.personalEmail.toLowerCase()
    ) {
      fields.personalEmail = "employee_duplicate";
    }
  }
  if (identityDuplicate) {
    throw employeeModuleError(
      "IDENTITY_ALREADY_REGISTERED",
      409,
      fields,
      "This identity is already registered.",
    );
  }
  throw employeeModuleError(
    "EMPLOYEE_DUPLICATE",
    409,
    fields,
    "An employee with this contact already exists.",
  );
}

function personCreateData(
  tenantId: string,
  input: CreateEmployeeParsed,
): Prisma.PersonUncheckedCreateInput {
  return {
    tenantId,
    legalName: input.legalName,
    preferredName: input.preferredName ?? null,
    dateOfBirth: input.dateOfBirth ?? null,
    gender: input.gender ?? null,
    religion: input.religion ?? null,
    personalEmail: input.personalEmail ?? null,
    phone: input.phone ?? null,
    address:
      input.address === undefined ? undefined : toJsonValue(input.address),
    maritalStatus: input.maritalStatus ?? null,
    dependents:
      input.dependents === undefined
        ? undefined
        : toJsonValue(input.dependents),
    emergencyContact:
      input.emergencyContact === undefined
        ? undefined
        : toJsonValue(input.emergencyContact),
    education:
      input.education === undefined ? undefined : toJsonValue(input.education),
    photoDocumentId: input.photoDocumentId ?? null,
    nik: input.nik ?? null,
    npwp: input.npwp ?? null,
    bpjsKesehatanNo: input.bpjsKesehatanNo ?? null,
    bpjsTkNo: input.bpjsTkNo ?? null,
    bankName: input.bankName ?? null,
    bankAccountNumber: input.bankAccountNumber ?? null,
    bankAccountHolder: input.bankAccountHolder ?? null,
    status: "ACTIVE",
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ((error as { code?: unknown }).code !== "P2002") return false;
  return true;
}

async function createEmployeeInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  input: CreateEmployeeParsed,
  existingPersonId?: string,
): Promise<EmployeeMutationResult> {
  const assignment = await resolveAssignment(
    tx,
    actor,
    "hris.employee.create",
    input,
  );
  let person: Person;
  if (existingPersonId) {
    const existing = await tx.person.findFirst({
      where: {
        id: existingPersonId,
        tenantId: actor.tenantId,
        status: "ACTIVE",
      },
    });
    if (!existing) throw domainError("NOT_FOUND");
    const activeEmployees = await tx.employee.findMany({
      where: {
        tenantId: actor.tenantId,
        personId: existing.id,
        status: { notIn: ["TERMINATED", "ARCHIVED"] },
      },
      select: { id: true },
    });
    if (activeEmployees.length > 0) {
      throw employeeModuleError(
        "IDENTITY_ALREADY_REGISTERED",
        409,
        { personId: "active_employment_exists" },
        "This person already has an active employment.",
      );
    }
    person = existing;
  } else {
    await assertNoDuplicatePerson(tx, actor.tenantId, input);
    person = await tx.person.create({
      data: personCreateData(actor.tenantId, input),
    });
  }
  const employeeCode = await nextEmployeeCode(tx, actor.tenantId);
  let employee;
  try {
    employee = await tx.employee.create({
      data: {
        tenantId: actor.tenantId,
        personId: person.id,
        employeeCode,
        companyId: assignment.orgUnit.companyId,
        status: "PREBOARDING",
        statusEffectiveAt: input.startDate,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw employeeModuleError(
        "EMPLOYEE_CODE_CONFLICT",
        409,
        { employeeCode: "conflict" },
        "Could not allocate a unique employee code.",
      );
    }
    throw error;
  }
  const employment = await tx.employment.create({
    data: {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      companyId: assignment.orgUnit.companyId,
      orgUnitId: assignment.orgUnit.id,
      positionId: assignment.position.id,
      employmentTypeId: assignment.employmentType.id,
      startDate: input.startDate,
      probationEndDate: input.probationEndDate ?? null,
      status: "PREBOARDING",
      statusEffectiveAt: input.startDate,
    },
  });
  await generateOnboardingTasksForEmployee(tx, {
    tenantId: actor.tenantId,
    employeeId: employee.id,
    companyId: assignment.orgUnit.companyId,
    employmentTypeId: assignment.employmentType.id,
    startDate: input.startDate,
    actorUserId: actor.userId,
    requestId: actor.requestId,
  });
  await tx.employmentEvent.create({
    data: {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      eventType: "JOIN",
      effectiveDate: input.startDate,
      reason: "JOIN",
      afterSnapshot: toJsonValue({
        employeeId: employee.id,
        personId: person.id,
        employmentId: employment.id,
        employeeCode,
        companyId: assignment.orgUnit.companyId,
        orgUnitId: assignment.orgUnit.id,
        positionId: assignment.position.id,
        startDate: input.startDate.toISOString(),
      }),
      status: "APPLIED",
      createdBy: actor.userId,
      appliedAt: new Date(),
    },
  });
  await writeAudit(tx, {
    ctx: actor,
    companyId: assignment.orgUnit.companyId,
    action: "EMPLOYEE_CREATED",
    entityType: "Employee",
    entityId: employee.id,
    after: {
      employeeId: employee.id,
      personId: person.id,
      employmentId: employment.id,
      employeeCode,
      companyId: assignment.orgUnit.companyId,
      orgUnitId: assignment.orgUnit.id,
      positionId: assignment.position.id,
      employmentTypeId: assignment.employmentType.id,
      startDate: input.startDate.toISOString(),
      status: "PREBOARDING",
    },
  });
  await enqueueEvent(tx, {
    tenantId: actor.tenantId,
    eventType: "employee.created",
    aggregateType: "Employee",
    aggregateId: employee.id,
    payload: {
      employeeId: employee.id,
      personId: person.id,
      employmentId: employment.id,
      employeeCode,
      companyId: assignment.orgUnit.companyId,
      startDate: input.startDate.toISOString(),
      rehire: false,
    },
    correlationId: actor.requestId,
  });
  return {
    employeeId: employee.id,
    personId: person.id,
    employmentId: employment.id,
    employeeCode,
    status: "PREBOARDING",
  };
}

/**
 * Creates a Person + Employee(PREBOARDING) + Employment(PREBOARDING) in one
 * transaction, assigns an employee code, audits EMPLOYEE_CREATED and enqueues
 * employee.created. Supports an external transaction (tests/route wrappers)
 * or an idempotency key handled through withIdempotency.
 */
export async function createEmployee(
  actor: ActorContext,
  input: CreateEmployeeInput,
  txOrOptions?: Prisma.TransactionClient | CreateEmployeeOptions,
): Promise<EmployeeMutationResult> {
  requirePermission(actor, "hris.employee.create", {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertWritable(actor);
  const parsed = parseCreateInput(input);
  return runMutation(
    actor,
    "POST /api/v1/employees",
    input,
    txOrOptions,
    (tx) => createEmployeeInTx(tx, actor, parsed),
  );
}

/**
 * Creates a new Employee + Employment(PREBOARDING) under an existing active
 * Person in the actor's tenant, reusing the same creation path, code
 * allocation, audit and outbox event as createEmployee. Fails closed when the
 * Person is missing, outside the tenant or already has an active employment.
 */
export async function createEmployeeForExistingPerson(
  actor: ActorContext,
  personId: string,
  input: CreateEmployeeInput,
  txOrOptions?: Prisma.TransactionClient | CreateEmployeeOptions,
): Promise<EmployeeMutationResult> {
  requirePermission(actor, "hris.employee.create", {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertWritable(actor);
  if (typeof personId !== "string" || personId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      personId: "must_not_be_empty",
    });
  }
  const parsed = parseCreateInput(input);
  return runMutation(
    actor,
    "POST /api/v1/employees/reuse-person",
    input,
    txOrOptions,
    (tx) => createEmployeeInTx(tx, actor, parsed, personId.trim()),
  );
}

async function rehireEmployeeInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  employeeId: string,
  input: RehireEmployeeParsed,
): Promise<EmployeeMutationResult> {
  const sourceEmployee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: { personId: true },
  });
  if (!sourceEmployee) throw domainError("NOT_FOUND");
  const personId = sourceEmployee.personId;
  const person = await tx.person.findFirst({
    where: { id: personId, tenantId: actor.tenantId },
    select: { id: true },
  });
  if (!person) throw domainError("NOT_FOUND");
  const existingEmployees = await tx.employee.findMany({
    where: { tenantId: actor.tenantId, personId: person.id },
    select: { status: true, employment: { select: { status: true } } },
  });
  const hasActiveEmployment = existingEmployees.some(
    (employee) =>
      !TERMINAL_EMPLOYMENT_STATUSES.has(employee.status) ||
      (employee.employment !== null &&
        !TERMINAL_EMPLOYMENT_STATUSES.has(employee.employment.status)),
  );
  if (hasActiveEmployment) {
    throw employeeModuleError(
      "ACTIVE_EMPLOYMENT_EXISTS",
      409,
      { personId: "active_employment_exists" },
      "This person already has an active employment.",
    );
  }
  const assignment = await resolveAssignment(
    tx,
    actor,
    "hris.employee.create",
    input,
  );
  const employeeCode = await nextEmployeeCode(tx, actor.tenantId);
  let employee;
  try {
    employee = await tx.employee.create({
      data: {
        tenantId: actor.tenantId,
        personId: person.id,
        employeeCode,
        companyId: assignment.orgUnit.companyId,
        status: "PREBOARDING",
        statusEffectiveAt: input.startDate,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw employeeModuleError(
        "EMPLOYEE_CODE_CONFLICT",
        409,
        { employeeCode: "conflict" },
        "Could not allocate a unique employee code.",
      );
    }
    throw error;
  }
  const employment = await tx.employment.create({
    data: {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      companyId: assignment.orgUnit.companyId,
      orgUnitId: assignment.orgUnit.id,
      positionId: assignment.position.id,
      employmentTypeId: assignment.employmentType.id,
      startDate: input.startDate,
      probationEndDate: input.probationEndDate ?? null,
      status: "PREBOARDING",
      statusEffectiveAt: input.startDate,
    },
  });
  await generateOnboardingTasksForEmployee(tx, {
    tenantId: actor.tenantId,
    employeeId: employee.id,
    companyId: assignment.orgUnit.companyId,
    employmentTypeId: assignment.employmentType.id,
    startDate: input.startDate,
    actorUserId: actor.userId,
    requestId: actor.requestId,
  });
  await tx.employmentEvent.create({
    data: {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      eventType: "REHIRE",
      effectiveDate: input.startDate,
      reason: "REHIRE",
      afterSnapshot: toJsonValue({
        employeeId: employee.id,
        personId: person.id,
        employmentId: employment.id,
        employeeCode,
        companyId: assignment.orgUnit.companyId,
        orgUnitId: assignment.orgUnit.id,
        positionId: assignment.position.id,
        startDate: input.startDate.toISOString(),
        rehire: true,
      }),
      status: "APPLIED",
      createdBy: actor.userId,
      appliedAt: new Date(),
    },
  });
  await writeAudit(tx, {
    ctx: actor,
    companyId: assignment.orgUnit.companyId,
    action: "EMPLOYEE_REHIRED",
    entityType: "Employee",
    entityId: employee.id,
    after: {
      employeeId: employee.id,
      personId: person.id,
      employmentId: employment.id,
      employeeCode,
      companyId: assignment.orgUnit.companyId,
      orgUnitId: assignment.orgUnit.id,
      positionId: assignment.position.id,
      employmentTypeId: assignment.employmentType.id,
      startDate: input.startDate.toISOString(),
      rehire: true,
    },
  });
  await enqueueEvent(tx, {
    tenantId: actor.tenantId,
    eventType: "employee.created",
    aggregateType: "Employee",
    aggregateId: employee.id,
    payload: {
      employeeId: employee.id,
      personId: person.id,
      employmentId: employment.id,
      employeeCode,
      companyId: assignment.orgUnit.companyId,
      startDate: input.startDate.toISOString(),
      rehire: true,
    },
    correlationId: actor.requestId,
  });
  return {
    employeeId: employee.id,
    personId: person.id,
    employmentId: employment.id,
    employeeCode,
    status: "PREBOARDING",
  };
}

/**
 * Rehires a former employee under the same Person. Accepts the terminating
 * employee's id, resolves it to the Person in the actor's tenant, requires
 * every existing employment for that person to be TERMINATED/ARCHIVED,
 * creates a new Employee with a new immutable code and a new PREBOARDING
 * Employment, leaves prior rows untouched, audits EMPLOYEE_REHIRED and
 * enqueues employee.created with rehire: true.
 */
export async function rehireEmployee(
  actor: ActorContext,
  employeeId: string,
  input: RehireEmployeeInput,
  txOrOptions?: Prisma.TransactionClient | CreateEmployeeOptions,
): Promise<EmployeeMutationResult> {
  requirePermission(actor, "hris.employee.create", {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertWritable(actor);
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { employeeId: "must_not_be_empty" });
  }
  const parsed = parseRehireInput(input);
  return runMutation(
    actor,
    "POST /api/v1/employees/rehire",
    input,
    txOrOptions,
    (tx) => rehireEmployeeInTx(tx, actor, employeeId, parsed),
  );
}

function buildMaskSource(
  person: Person,
  employee: { employeeCode: string; companyId: string; status: string },
  employment: { orgUnitId: string | null; positionId: string | null } | null,
) {
  const source: Record<string, unknown> = {};
  for (const field of PERSON_FIELDS) {
    source[field] = (person as Record<string, unknown>)[field] ?? null;
  }
  source.employeeCode = employee.employeeCode;
  source.companyId = employee.companyId;
  source.orgUnitId = employment?.orgUnitId ?? null;
  source.positionId = employment?.positionId ?? null;
  source.status = employee.status;
  return source;
}

function valuesEqual(left: unknown, right: unknown): boolean {
  if (left instanceof Date && right instanceof Date) {
    return left.getTime() === right.getTime();
  }
  if (left === right) return true;
  if (
    left === null ||
    left === undefined ||
    right === null ||
    right === undefined
  ) {
    return (left ?? null) === (right ?? null);
  }
  if (typeof left === "object" || typeof right === "object") {
    return JSON.stringify(left) === JSON.stringify(right);
  }
  return false;
}

async function updateEmployeeProfileInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  employeeId: string,
  rawPatch: EmployeeProfilePatch | Record<string, unknown>,
  selfMode: boolean,
): Promise<
  { employeeId: string; personId: string; maskedFields: string[] } & Record<
    string,
    unknown
  >
> {
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    include: { person: true, employment: true },
  });
  if (!employee) throw domainError("NOT_FOUND");
  if (!selfMode) {
    requirePermission(actor, "hris.employee.update", {
      tenantId: employee.tenantId,
      companyId: employee.companyId,
    });
  }
  if (!rawPatch || typeof rawPatch !== "object" || Array.isArray(rawPatch)) {
    throw domainError("VALIDATION_FAILED", { patch: "must_be_an_object" });
  }
  const patch: Record<string, unknown> = {
    ...(rawPatch as Record<string, unknown>),
  };
  if (Object.prototype.hasOwnProperty.call(patch, "photo")) {
    if (!Object.prototype.hasOwnProperty.call(patch, "photoDocumentId")) {
      patch.photoDocumentId = patch.photo;
    }
    delete patch.photo;
  }
  if (selfMode) {
    const configured = await getConfig<unknown>(
      actor.tenantId,
      employee.companyId,
      "EMPLOYMENT",
      "self_service_fields",
      tx,
    );
    const allowedFields = resolveSelfServiceFields(configured);
    const restricted = findRestrictedSelfFields(patch, allowedFields);
    if (restricted.length > 0) {
      const fields: Record<string, string> = {};
      for (const field of restricted) fields[field] = "field_restricted";
      throw domainError(
        "FIELD_RESTRICTED",
        fields,
        "One or more fields are outside the caller's field scope.",
      );
    }
  } else {
    const controlled = Object.keys(patch).filter((key) =>
      (EMPLOYMENT_CONTROLLED_FIELDS as readonly string[]).includes(key),
    );
    if (controlled.length > 0) {
      const fields: Record<string, string> = {};
      for (const field of controlled) fields[field] = "employment_controlled";
      throw employeeModuleError(
        "CONFLICT_STATE",
        409,
        fields,
        "Employment-controlled fields cannot be changed through profile update.",
      );
    }
  }
  const parsed = parsePatchInput(patch as EmployeeProfilePatch);
  const updateData: Record<string, unknown> = {};
  const beforeDiff: Record<string, unknown> = {};
  const afterDiff: Record<string, unknown> = {};
  let changedCount = 0;
  const personRecord = employee.person as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(parsed)) {
    if (value === undefined) continue;
    const current = personRecord[key] ?? null;
    if (valuesEqual(current, value)) continue;
    const storedValue =
      key === "address" ||
      key === "dependents" ||
      key === "emergencyContact" ||
      key === "education"
        ? toJsonValue(value)
        : value;
    updateData[key] = storedValue;
    beforeDiff[key] = current;
    afterDiff[key] = value;
    changedCount += 1;
  }
  let person = employee.person;
  if (changedCount > 0) {
    person = await tx.person.update({
      where: { id: employee.personId },
      data: updateData as Prisma.PersonUpdateInput,
    });
    const sensitive = Object.keys(afterDiff).some((key) =>
      SENSITIVE_WRITE_FIELDS.has(key),
    );
    await writeAudit(tx, {
      ctx: actor,
      companyId: employee.companyId,
      action: "EMPLOYEE_UPDATED",
      entityType: "Employee",
      entityId: employee.id,
      before: beforeDiff,
      after: afterDiff,
      sensitive,
    });
  }
  const isHr = can(actor, "hris.employee.update");
  const source = buildMaskSource(person, employee, employee.employment);
  const masked = maskPersonFields(source, actor, {
    subjectEmployeeId: employee.id,
    isSelf: selfMode,
    isHr,
  });
  return {
    employeeId: employee.id,
    personId: person.id,
    ...masked.data,
    maskedFields: masked.maskedFields,
  };
}

/**
 * HR profile update path. Requires hris.employee.update; statutory and bank
 * fields are writable here. Employment-controlled fields are rejected with
 * CONFLICT_STATE; each update writes an EMPLOYEE_UPDATED audit diff on the
 * same transaction and never mutates employment or event history.
 */
export async function updateEmployeeProfile(
  actor: ActorContext,
  employeeId: string,
  patch: EmployeeProfilePatch | Record<string, unknown>,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.employee.update", {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertWritable(actor);
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { employeeId: "must_not_be_empty" });
  }
  const run = (db: Prisma.TransactionClient) =>
    updateEmployeeProfileInTx(db, actor, employeeId, patch, false);
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

/**
 * Self-service profile update path. Requires hris.self.update, resolves the
 * actor's own employee record, and allows only fields present in the
 * EMPLOYMENT.self_service_fields config (default phone/address/emergency
 * contact/education/photo). Anything else returns FIELD_RESTRICTED.
 */
export async function updateSelfProfile(
  actor: ActorContext,
  patch: EmployeeProfilePatch | Record<string, unknown>,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.self.update", {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertWritable(actor);
  const run = async (db: Prisma.TransactionClient) => {
    const employeeId = await resolveActorEmployeeId(
      actor,
      db as unknown as ScopeDb,
    );
    if (!employeeId) throw domainError("NOT_FOUND");
    return updateEmployeeProfileInTx(db, actor, employeeId, patch, true);
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}
