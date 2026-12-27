import type { PrismaClient } from "@/generated/prisma/client";

type IdentityDb = Pick<PrismaClient, "employee" | "identityLink">;

/**
 * Test fixture helper: persist the PASSWORD IdentityLink for a test user so
 * actor -> employee resolution uses the same stable link as production.
 */
export async function linkUserToEmployeeByEmail(
  db: IdentityDb,
  input: {
    userId: string;
    tenantId: string;
    email: string;
    employeeId?: string;
  },
): Promise<string | null> {
  const employee = input.employeeId
    ? await db.employee.findUnique({
        where: { id: input.employeeId },
        select: { id: true, personId: true, tenantId: true },
      })
    : await db.employee.findFirst({
        where: {
          tenantId: input.tenantId,
          person: {
            tenantId: input.tenantId,
            personalEmail: { equals: input.email, mode: "insensitive" },
          },
        },
        select: { id: true, personId: true, tenantId: true },
        orderBy: { createdAt: "asc" },
      });
  if (!employee || employee.tenantId !== input.tenantId) return null;
  await db.identityLink.upsert({
    where: {
      tenantId_provider_externalSubject: {
        tenantId: input.tenantId,
        provider: "PASSWORD",
        externalSubject: input.userId,
      },
    },
    create: {
      userId: input.userId,
      tenantId: input.tenantId,
      provider: "PASSWORD",
      externalSubject: input.userId,
      emailSnapshot: input.email,
      personId: employee.personId,
      employeeId: employee.id,
    },
    update: {
      emailSnapshot: input.email,
      personId: employee.personId,
      employeeId: employee.id,
      revokedAt: null,
    },
  });
  return employee.id;
}
