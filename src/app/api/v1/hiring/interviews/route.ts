import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  hiringErrorResponse,
  hiringJsonResponse,
  readHiringJsonBody,
  requireHiringActor,
  requireHiringIdempotencyKey,
  stripClientRequestId,
} from "@/lib/hiring/http";
import { scheduleInterview } from "@/lib/hiring/interviews";
import { listInterviews } from "@/lib/hiring/interview-queries";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listInterviews(actor, {
      applicationId: url.searchParams.get("applicationId") ?? undefined,
      vacancyId: url.searchParams.get("vacancyId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      upcoming: url.searchParams.get("upcoming") ?? undefined,
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    return hiringJsonResponse(result, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const created = await scheduleInterview(actor, input, {
      idempotencyKey: key,
      scopeKey: "POST /api/v1/hiring/interviews",
      requestId,
    });
    return hiringJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
