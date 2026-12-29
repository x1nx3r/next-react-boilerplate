import { getAttendanceCorrectionAttachment } from "@/lib/attendance/correction-attachments";
import { sanitizeFileName } from "@/lib/documents/documents";
import { errorResponse, requireRouteActor } from "@/lib/documents/http";
import { getActor } from "@/lib/identity/actor";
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
    const photo = await getAttendanceCorrectionAttachment(actor, correctionId);
    const safeName = sanitizeFileName(photo.fileName);
    return new Response(new Uint8Array(photo.bytes), {
      status: 200,
      headers: {
        "Content-Type": photo.mimeType,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Content-Length": String(photo.bytes.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Request-Id": requestId,
      },
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
