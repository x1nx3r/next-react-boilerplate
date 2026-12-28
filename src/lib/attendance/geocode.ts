import { APP_NAME } from "@/config/app";
import { domainError, moduleError } from "@/lib/platform/errors";

const NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org";
const CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_ENTRIES = 200;
const REQUEST_TIMEOUT_MS = 6_000;

export type GeocodeViewbox = {
  west: number;
  north: number;
  east: number;
  south: number;
};

export type PlaceSearchResult = {
  id: string;
  label: string;
  address: string;
  latitude: number;
  longitude: number;
};

type CacheEntry = { expiresAt: number; value: unknown };
const geocodeCache = new Map<string, CacheEntry>();

function cacheGet<T>(key: string): T | undefined {
  const entry = geocodeCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    geocodeCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function cacheSet(key: string, value: unknown): void {
  if (geocodeCache.size >= MAX_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [entryKey, entry] of geocodeCache) {
      if (entry.expiresAt <= now || geocodeCache.size >= MAX_CACHE_ENTRIES) {
        geocodeCache.delete(entryKey);
      }
    }
  }
  geocodeCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

export function clearGeocodeCache(): void {
  geocodeCache.clear();
}

function normalizeLocale(locale: string | undefined): string {
  return locale?.trim().toLowerCase().startsWith("id") ? "id" : "en";
}

function nominatimHeaders(locale: string): Record<string, string> {
  return {
    Accept: "application/json",
    "Accept-Language": locale,
    "User-Agent": `${APP_NAME} attendance site picker`,
  };
}

function geocodeUnavailable() {
  return moduleError(
    "GEOCODING_UNAVAILABLE",
    503,
    undefined,
    "Place search is temporarily unavailable.",
  );
}

type NominatimSearchRow = {
  place_id?: number | string;
  osm_id?: number | string;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
};

export type SearchPlacesInput = {
  query: string;
  locale?: string;
  limit?: number;
  viewbox?: GeocodeViewbox;
};

export async function searchPlaces(
  input: SearchPlacesInput,
): Promise<PlaceSearchResult[]> {
  const query = input.query.trim();
  if (query.length < 2 || query.length > 200) {
    throw domainError("VALIDATION_FAILED", { q: "invalid_query_length" });
  }
  const locale = normalizeLocale(input.locale);
  const limit = Math.min(Math.max(Math.trunc(input.limit ?? 5), 1), 10);
  const viewbox = input.viewbox;
  const viewboxKey = viewbox
    ? `${viewbox.west.toFixed(3)},${viewbox.south.toFixed(3)},${viewbox.east.toFixed(3)},${viewbox.north.toFixed(3)}`
    : "global";
  const cacheKey = `search:${locale}:${limit}:${viewboxKey}:${query.toLowerCase()}`;
  const cached = cacheGet<PlaceSearchResult[]>(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: String(limit),
    addressdetails: "1",
    "accept-language": locale,
  });
  if (viewbox) {
    params.set(
      "viewbox",
      `${viewbox.west},${viewbox.north},${viewbox.east},${viewbox.south}`,
    );
  }
  let response: Response;
  try {
    response = await fetch(
      `${NOMINATIM_BASE_URL}/search?${params.toString()}`,
      {
        headers: nominatimHeaders(locale),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      },
    );
  } catch {
    throw geocodeUnavailable();
  }
  if (!response.ok) throw geocodeUnavailable();
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw geocodeUnavailable();
  }
  if (!Array.isArray(payload)) throw geocodeUnavailable();
  const results: PlaceSearchResult[] = [];
  for (const raw of payload as NominatimSearchRow[]) {
    if (!raw || typeof raw !== "object") continue;
    const displayName =
      typeof raw.display_name === "string" ? raw.display_name.trim() : "";
    const latitude = typeof raw.lat === "string" ? Number(raw.lat) : NaN;
    const longitude = typeof raw.lon === "string" ? Number(raw.lon) : NaN;
    if (
      !displayName ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      continue;
    }
    const label =
      typeof raw.name === "string" && raw.name.trim().length > 0
        ? raw.name.trim()
        : displayName;
    results.push({
      id: String(raw.place_id ?? raw.osm_id ?? `${latitude},${longitude}`),
      label: label.slice(0, 200),
      address: displayName.slice(0, 500),
      latitude,
      longitude,
    });
  }
  cacheSet(cacheKey, results);
  return results;
}

export type ReverseGeocodeInput = {
  latitude: number;
  longitude: number;
  locale?: string;
};

export type ReverseGeocodeResult = {
  label: string;
  address: string;
  latitude: number;
  longitude: number;
};

export async function reverseGeocode(
  input: ReverseGeocodeInput,
): Promise<ReverseGeocodeResult | null> {
  const { latitude, longitude } = input;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw domainError("VALIDATION_FAILED", { coordinates: "invalid_value" });
  }
  const locale = normalizeLocale(input.locale);
  const cacheKey = `reverse:${locale}:${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const cached = cacheGet<ReverseGeocodeResult | null>(cacheKey);
  if (cached !== undefined) return cached;

  const params = new URLSearchParams({
    format: "jsonv2",
    lat: latitude.toFixed(7),
    lon: longitude.toFixed(7),
    zoom: "18",
    addressdetails: "1",
    "accept-language": locale,
  });
  let response: Response;
  try {
    response = await fetch(
      `${NOMINATIM_BASE_URL}/reverse?${params.toString()}`,
      {
        headers: nominatimHeaders(locale),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      },
    );
  } catch {
    throw geocodeUnavailable();
  }
  if (response.status === 404) {
    cacheSet(cacheKey, null);
    return null;
  }
  if (!response.ok) throw geocodeUnavailable();
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw geocodeUnavailable();
  }
  const record =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as { name?: unknown; display_name?: unknown; error?: unknown })
      : null;
  if (!record || typeof record.display_name !== "string") {
    cacheSet(cacheKey, null);
    return null;
  }
  const displayName = record.display_name.trim();
  if (!displayName) {
    cacheSet(cacheKey, null);
    return null;
  }
  const result = {
    label:
      typeof record.name === "string" && record.name.trim().length > 0
        ? record.name.trim().slice(0, 200)
        : displayName.slice(0, 200),
    address: displayName.slice(0, 500),
    latitude,
    longitude,
  };
  cacheSet(cacheKey, result);
  return result;
}
