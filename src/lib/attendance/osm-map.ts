export type MapPoint = { lat: number; lon: number };
export type MapView = MapPoint & { zoom: number };

/** Fixed iframe aspect (16:10) used for click-to-coordinate projection. */
export const OSM_MAP_HEIGHT_RATIO = 10 / 16;
export const MIN_MAP_ZOOM = 3;
export const MAX_MAP_ZOOM = 19;
export const DEFAULT_SITE_MAP_VIEW: MapView = {
  lat: -6.2088,
  lon: 106.8456,
  zoom: 15,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function mercatorY(lat: number): number {
  const clamped = clamp(lat, -85.05112878, 85.05112878);
  return Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360));
}

function inverseMercatorY(y: number): number {
  return (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;
}

export function toValidMapPoint(
  lat: number | null | undefined,
  lon: number | null | undefined,
): MapPoint | null {
  if (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  ) {
    return { lat, lon };
  }
  return null;
}

export function isValidCoordinatePair(
  lat: number | null | undefined,
  lon: number | null | undefined,
): boolean {
  return toValidMapPoint(lat, lon) !== null;
}

export type MapBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

export function osmMapBounds(view: MapView): MapBounds {
  const zoom = clamp(Math.round(view.zoom), MIN_MAP_ZOOM, MAX_MAP_ZOOM);
  const lat = clamp(view.lat, -85, 85);
  const lon = clamp(view.lon, -180, 180);
  // Two mapnik tiles across the embed width keeps context usable at each zoom.
  const lonSpan = (360 / 2 ** zoom) * 2;
  const halfLon = lonSpan / 2;
  const centerMerc = mercatorY(lat);
  const halfMerc = ((halfLon * Math.PI) / 180) * OSM_MAP_HEIGHT_RATIO;
  const north = clamp(inverseMercatorY(centerMerc + halfMerc), -85, 85);
  const south = clamp(inverseMercatorY(centerMerc - halfMerc), -85, 85);
  const rawWest = lon - halfLon;
  const rawEast = lon + halfLon;
  return {
    west: rawWest < -180 ? -180 : rawWest > 180 ? 180 : rawWest,
    east: rawEast < -180 ? -180 : rawEast > 180 ? 180 : rawEast,
    south,
    north,
  };
}

export function osmEmbedUrl(view: MapView, marker: MapPoint | null): string {
  const bounds = osmMapBounds(view);
  const params = new URLSearchParams({
    bbox: [
      bounds.west.toFixed(6),
      bounds.south.toFixed(6),
      bounds.east.toFixed(6),
      bounds.north.toFixed(6),
    ].join(","),
    layer: "mapnik",
  });
  if (marker && isValidCoordinatePair(marker.lat, marker.lon)) {
    params.set("marker", `${marker.lat.toFixed(6)},${marker.lon.toFixed(6)}`);
  }
  return `https://www.openstreetmap.org/export/embed.html?${params.toString()}`;
}

export function osmMapLink(view: MapView, marker: MapPoint | null): string {
  if (marker && isValidCoordinatePair(marker.lat, marker.lon)) {
    const zoom = clamp(Math.round(view.zoom), MIN_MAP_ZOOM, MAX_MAP_ZOOM);
    return `https://www.openstreetmap.org/?mlat=${marker.lat.toFixed(6)}&mlon=${marker.lon.toFixed(6)}#map=${zoom}/${marker.lat.toFixed(6)}/${marker.lon.toFixed(6)}`;
  }
  return "https://www.openstreetmap.org/";
}

/**
 * Converts a normalized click (0..1 from top-left) inside the fixed-aspect
 * OSM embed into a latitude/longitude using Web Mercator interpolation.
 */
export function pickLatLngFromMapClick(
  view: MapView,
  xFraction: number,
  yFraction: number,
): MapPoint {
  const x = clamp(xFraction, 0, 1);
  const y = clamp(yFraction, 0, 1);
  const bounds = osmMapBounds(view);
  const northY = mercatorY(bounds.north);
  const southY = mercatorY(bounds.south);
  const mercY = northY + (southY - northY) * y;
  return {
    lat: inverseMercatorY(mercY),
    lon: bounds.west + (bounds.east - bounds.west) * x,
  };
}
