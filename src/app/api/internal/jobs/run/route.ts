import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  domainError,
  getRequestId,
  toErrorResponse,
} from "@/lib/platform/errors";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  hashRequest,
  requireMutationIdempotencyKey,
  withIdempotency,
} from "@/lib/platform/idempotency";
import { runDueJobs } from "@/lib/platform/jobs";
import { enforceClientRateLimit } from "@/lib/platform/rate-limit";
import { readOptionalJsonObject } from "@/lib/platform/request-body";

export const dynamic = "force-dynamic";

function tokensMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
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
    // Only authenticated runner calls consume the shared rate-limit bucket;
    // wrong-token probes cannot exhaust a legitimate runner's budget.
    enforceClientRateLimit(request, "internal:jobs:run");
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
  try {
    const body = await readOptionalJsonObject(request);
    const idempotencyKey = requireMutationIdempotencyKey(request, body);
    const payload = { ...body };
    delete payload.client_request_id;
    const prisma = getPlatformPrisma();
    const tenant = await prisma.tenant.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (!tenant) {
      throw domainError(
        "INTERNAL_ERROR",
        undefined,
        "No tenant is available for internal job idempotency.",
      );
    }
    const result = await withIdempotency(
      prisma,
      {
        tenantId: tenant.id,
        scopeKey: "POST /api/internal/jobs/run",
        key: idempotencyKey,
        requestHash: hashRequest({ payload }),
      },
      async () => ({
        status: 200,
        body: await runDueJobs(),
      }),
    );
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { "X-Request-Id": requestId },
    });
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}
