import { prisma } from "@/lib/db/prisma";
import { getRequestId } from "@/lib/platform/errors";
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
    return Response.json(
      { status: "error" },
      { status: 503, headers: { "X-Request-Id": requestId } },
    );
  }
}
