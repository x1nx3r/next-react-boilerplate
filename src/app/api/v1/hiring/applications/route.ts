import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  hiringErrorResponse,
  hiringJsonResponse,
  requireHiringActor,
} from "@/lib/hiring/http";
import { parseLimitParam } from "@/lib/hiring/schemas";
import { listApplications } from "@/lib/hiring/application-queries";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listApplications(actor, {
      vacancyId: url.searchParams.get("vacancyId") ?? undefined,
      candidateId: url.searchParams.get("candidateId") ?? undefined,
      stage: url.searchParams.get("stage") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      source: url.searchParams.get("source") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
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
