import { getActor } from "@/lib/identity/actor";
import type { Prisma } from "@/generated/prisma/client";
import { getRequestId } from "@/lib/platform/errors";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";
import {
  readReportingJsonBody,
  reportingErrorResponse,
  reportingJsonResponse,
  requireReportingIdempotencyKey,
  requireReportingRouteActor,
  stripReportingClientRequestId,
} from "@/lib/reporting/http";
import { runReportingMutation } from "@/lib/reporting/mutation";
import { createExportDownloadToken } from "@/lib/reporting/export";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    enforceActorRateLimit(actor, "exports:download-token");
    const { id } = await context.params;
    const body = await readReportingJsonBody(request, { allowEmpty: true });
    const idempotencyKey = requireReportingIdempotencyKey(request, body);
    const input = stripReportingClientRequestId(body);
    const result = await runReportingMutation(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        requestId: actor.requestId,
      },
      `POST /api/v1/exports/${id}/download-token`,
      { id },
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/exports/${id}/download-token`,
        requestBody: input,
      },
      (tx: Prisma.TransactionClient) =>
        createExportDownloadToken(actor, id, { tx }),
    );
    return reportingJsonResponse({ data: result }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
