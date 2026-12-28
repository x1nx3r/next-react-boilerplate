import {
  searchPlaces,
  reverseGeocode,
  type GeocodeViewbox,
} from "@/lib/attendance/geocode";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

export const dynamic = "force-dynamic";

function parseViewbox(value: string | null): GeocodeViewbox | undefined {
  if (!value) return undefined;
  const parts = value.split(",").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    return undefined;
  }
  const [west, north, east, south] = parts as [number, number, number, number];
  if (
    west < -180 ||
    east > 180 ||
    south < -85 ||
    north > 85 ||
    west >= east ||
    south >= north
  ) {
    return undefined;
  }
  return { west, north, east, south };
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.site.manage", {
      tenantId: actor.tenantId,
    });
    enforceActorRateLimit(actor, "attendance:geocode", {
      limit: 30,
      windowMs: 60_000,
    });
    const url = new URL(request.url);
    const locale = url.searchParams.get("locale") ?? undefined;
    const query = url.searchParams.get("q")?.trim() ?? "";
    if (query.length > 0) {
      const results = await searchPlaces({
        query,
        locale,
        limit: 5,
        viewbox: parseViewbox(url.searchParams.get("viewbox")),
      });
      return jsonResponse({ data: results }, requestId);
    }
    const rawLat = url.searchParams.get("lat");
    const rawLon = url.searchParams.get("lon");
    if (rawLat !== null && rawLon !== null) {
      const latitude = Number(rawLat);
      const longitude = Number(rawLon);
      const result = await reverseGeocode({ latitude, longitude, locale });
      return jsonResponse({ data: result }, requestId);
    }
    throw domainError("VALIDATION_FAILED", { q: "required" });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
