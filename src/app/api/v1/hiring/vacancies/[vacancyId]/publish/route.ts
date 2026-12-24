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
import { publishVacancy } from "@/lib/hiring/vacancies";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ vacancyId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { vacancyId } = await context.params;
    const body = await readHiringJsonBody(request, { allowEmpty: true });
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const updated = await publishVacancy(actor, vacancyId, input, {
      idempotencyKey: key,
      scopeKey: `POST /api/v1/hiring/vacancies/${vacancyId}/publish`,
      requestId,
    });
    return hiringJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
