import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  domainError,
  getRequestId,
  toErrorResponse,
} from "@/lib/platform/errors";
import { runDueJobs } from "@/lib/platform/jobs";
import { enforceClientRateLimit } from "@/lib/platform/rate-limit";

export const dynamic = "force-dynamic";

function tokensMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    enforceClientRateLimit(request, "internal:jobs:run");
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
  const expected = process.env.INTERNAL_JOB_TOKEN;

  if (!expected) {
    return toErrorResponse(
      domainError(
        "FORBIDDEN_SCOPE",
        undefined,
        "Internal job runner is disabled.",
      ),
      requestId,
    );
  }

  const provided = request.headers.get("x-internal-job-token");
  if (!provided || !tokensMatch(provided, expected)) {
    return toErrorResponse(
      domainError("UNAUTHORIZED", undefined, "Invalid internal job token."),
      requestId,
    );
  }

  try {
    const summary = await runDueJobs();
    return NextResponse.json(summary, {
      status: 200,
      headers: { "X-Request-Id": requestId },
    });
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}
