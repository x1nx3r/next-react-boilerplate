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
  requireEmployeeRouteActor,
  stripClientRequestId,
} from "@/lib/people/employee-http";
import { getEmployee } from "@/lib/people/employee-queries";
import type { EmployeeProfilePatch } from "@/lib/people/employee-schemas";
import { getRequestId } from "@/lib/platform/errors";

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
    const body = await readEmployeeJsonBody(request);
    const patch = stripClientRequestId(body);
    let updated: unknown;
    if (can(actor, "hris.employee.update", { tenantId: actor.tenantId })) {
      updated = await updateEmployeeProfile(
        actor,
        employeeId,
        patch as EmployeeProfilePatch,
      );
    } else {
      requirePermission(actor, "hris.self.update", {
        tenantId: actor.tenantId,
      });
      const actorEmployeeId = await resolveActorEmployeeId(actor);
      if (!actorEmployeeId || actorEmployeeId !== employeeId) {
        throw new PermissionError(
          "FORBIDDEN_SCOPE",
          "Employee is outside the caller's self-service scope.",
        );
      }
      updated = await updateSelfProfile(actor, patch as EmployeeProfilePatch);
    }
    return employeeJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
