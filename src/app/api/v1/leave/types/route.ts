import { getActor } from "@/lib/identity/actor";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { createLeaveType, listLeaveTypes } from "@/lib/attendance/leave-types";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  readLeaveJsonBody,
  requireLeaveIdempotencyKey,
  requireLeaveRouteActor,
  stripLeaveClientRequestId,
} from "@/lib/attendance/leave-http";
import type { CreateLeaveTypeInput } from "@/lib/attendance/leave-schemas";
export const dynamic = "force-dynamic";
function parseLimit(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
function parseActive(value: string | null): boolean | undefined {
  if (value === null || value.trim().length === 0 || value === "all") {
    return undefined;
  }
  if (value === "true") return true;
  if (value === "false") return false;
  throw domainError("VALIDATION_FAILED", { active: "must_be_boolean" });
}
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listLeaveTypes(actor, {
      active: parseActive(url.searchParams.get("active")),
      q: url.searchParams.get("q") ?? undefined,
      limit: parseLimit(url.searchParams.get("limit")),
      cursor: url.searchParams.get("cursor") ?? undefined,
    });
    return leaveJsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const body = await readLeaveJsonBody(request);
    const idempotencyKey = requireLeaveIdempotencyKey(request, body);
    const input = stripLeaveClientRequestId(body);
    const created = await createLeaveType(
      actor,
      input as CreateLeaveTypeInput,
      { idempotencyKey, scopeKey: "POST /api/v1/leave/types" },
    );
    return leaveJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
