import { prisma } from "@/lib/db/prisma";
import {
  domainError,
  getRequestId,
  toErrorResponse,
} from "@/lib/platform/errors";
import { logUnexpectedError } from "@/lib/platform/logging";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json(
      { status: "ok" },
      { headers: { "X-Request-Id": requestId } },
    );
  } catch (error) {
    logUnexpectedError("health", error, { requestId });
    return toErrorResponse(
      domainError("INTERNAL_ERROR", undefined, undefined, 503),
      requestId,
    );
  }
}
