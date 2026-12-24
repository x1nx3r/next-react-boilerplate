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
import { getVacancy } from "@/lib/hiring/vacancy-queries";
import { updateVacancy } from "@/lib/hiring/vacancies";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ vacancyId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { vacancyId } = await context.params;
    const vacancy = await getVacancy(actor, vacancyId);
    return hiringJsonResponse({ data: vacancy }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ vacancyId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { vacancyId } = await context.params;
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const updated = await updateVacancy(actor, vacancyId, input, {
      idempotencyKey: key,
      scopeKey: `PATCH /api/v1/hiring/vacancies/${vacancyId}`,
      requestId,
    });
    return hiringJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
