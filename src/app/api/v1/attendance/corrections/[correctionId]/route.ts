import { getActor } from "@/lib/identity/actor";
import { getAttendanceCorrection } from "@/lib/attendance/queries";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ correctionId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const { correctionId } = await context.params;
    const correction = await getAttendanceCorrection(actor, correctionId);
    return jsonResponse({ data: correction }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
