import { getActor } from "@/lib/identity/actor";
import {
  PermissionError,
  can,
  requirePermission,
} from "@/lib/identity/authorize";
import { resolveActorEmployeeId } from "@/lib/identity/scope";
import {
  updateEmployeeProfile,
  updateSelfProfile,
} from "@/lib/people/employees";
import {
  employeeErrorResponse,
  employeeJsonResponse,
  readEmployeeJsonBody,
  requireEmployeeIdempotencyKey,
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import { getEmployee } from "@/lib/people/employee-queries";
import type { EmployeeProfilePatch } from "@/lib/people/employee-schemas";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const { employeeId } = await context.params;
    const employee = await getEmployee(actor, employeeId);
    return employeeJsonResponse({ data: employee }, requestId);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    const { employeeId } = await context.params;
    enforceActorRateLimit(actor, "employees:profile-update");
    const body = await readEmployeeJsonBody(request);
    const idempotencyKey = requireEmployeeIdempotencyKey(request, body);
    const patch = stripClientRequestId(body);
    const isHrUpdate = can(actor, "hris.employee.update", {
      tenantId: actor.tenantId,
    });
    if (!isHrUpdate) {
      requirePermission(actor, "hris.self.update", {
        tenantId: actor.tenantId,
      });
    }
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `PATCH /api/v1/employees/${employeeId}`,
        key: idempotencyKey,
        requestHash: hashRequest({
          actorUserId: actor.userId,
          employeeId,
          patch,
        }),
      },
      async (tx) => {
        let updated: unknown;
        if (isHrUpdate) {
          updated = await updateEmployeeProfile(
            actor,
            employeeId,
            patch as EmployeeProfilePatch,
            tx,
          );
        } else {
          const actorEmployeeId = await resolveActorEmployeeId(actor, tx);
          if (!actorEmployeeId || actorEmployeeId !== employeeId) {
            throw new PermissionError(
              "FORBIDDEN_SCOPE",
              "Employee is outside the caller's self-service scope.",
            );
          }
          updated = await updateSelfProfile(
            actor,
            patch as EmployeeProfilePatch,
            tx,
          );
        }
        return { status: 200, body: { data: updated } };
      },
    );
    return employeeJsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
