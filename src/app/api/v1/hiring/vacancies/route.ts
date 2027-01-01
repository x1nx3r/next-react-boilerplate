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
import { parseLimitParam } from "@/lib/hiring/schemas";
import { listVacancies } from "@/lib/hiring/vacancy-queries";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";
import { createVacancy } from "@/lib/hiring/vacancies";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listVacancies(actor, {
      companyId: url.searchParams.get("companyId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      hiringManagerEmployeeId:
        url.searchParams.get("hiringManagerEmployeeId") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: parseLimitParam(
        url.searchParams.get("limit"),
        20,
        TABLE_PAGE_SIZE_MAX,
      ),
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
    const created = await createVacancy(actor, input, {
      idempotencyKey: key,
      scopeKey: "POST /api/v1/hiring/vacancies",
      requestId,
    });
    return hiringJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
