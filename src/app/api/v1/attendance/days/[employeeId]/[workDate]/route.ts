import { getActor } from "@/lib/identity/actor";
import { getAttendanceDay } from "@/lib/attendance/queries";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ employeeId: string; workDate: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const { employeeId, workDate } = await context.params;
    const day = await getAttendanceDay(actor, employeeId, workDate);
    return jsonResponse({ data: day }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
