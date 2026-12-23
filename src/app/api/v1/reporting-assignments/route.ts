import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { dispatchEvents } from "@/lib/platform/outbox";
import { createReportingAssignment } from "@/lib/people/assignments";
import { listReportingAssignments } from "@/lib/people/org-queries";
import {
  createReportingAssignmentSchema,
  parseWithSchema,
  requireIdempotencyKey,
} from "@/lib/people/org-schemas";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.employee.read", {
      tenantId: actor.tenantId,
    });
    const url = new URL(request.url);
    const employeeId = (url.searchParams.get("employeeId") ?? "").trim();
    const assignments = await listReportingAssignments(actor, employeeId);
    return jsonResponse({ data: assignments, nextCursor: null }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.assignment.manage", {
      tenantId: actor.tenantId,
    });
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(createReportingAssignmentSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/reporting-assignments",
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const assignment = await createReportingAssignment(actor, input, tx);
        return { status: 201, body: { data: assignment } };
      },
    );
    if (!result.replayed) {
      void dispatchEvents().catch(() => undefined);
    }
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
