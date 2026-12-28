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

export type OsmTilePlacement = {
  key: string;
  z: number;
  x: number;
  y: number;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
};

function lonToTileX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * 2 ** zoom;
}

function latToTileY(lat: number, zoom: number): number {
  const radians = (clamp(lat, -85.05112878, 85.05112878) * Math.PI) / 180;
  return ((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * 2 ** zoom;
}

/**
 * Tile placements for the OSM raster layer covering the current fixed-aspect
 * view, expressed as percentages of the map container.
 */
export function osmTileLayout(view: MapView): OsmTilePlacement[] {
  const zoom = clamp(Math.round(view.zoom), MIN_MAP_ZOOM, MAX_MAP_ZOOM);
  const bounds = osmMapBounds(view);
  const westX = lonToTileX(bounds.west, zoom);
  const eastX = lonToTileX(bounds.east, zoom);
  const northY = latToTileY(bounds.north, zoom);
  const southY = latToTileY(bounds.south, zoom);
  const widthTiles = eastX - westX;
  const heightTiles = southY - northY;
  if (widthTiles <= 0 || heightTiles <= 0) return [];
  const maxTile = 2 ** zoom - 1;
  const xMin = clamp(Math.floor(westX), 0, maxTile);
  const xMax = clamp(Math.ceil(eastX) - 1, 0, maxTile);
  const yMin = clamp(Math.floor(northY), 0, maxTile);
  const yMax = clamp(Math.ceil(southY) - 1, 0, maxTile);
  const tiles: OsmTilePlacement[] = [];
  for (let x = xMin; x <= xMax; x += 1) {
    for (let y = yMin; y <= yMax; y += 1) {
      tiles.push({
        key: `${zoom}/${x}/${y}`,
        z: zoom,
        x,
        y,
        leftPct: ((x - westX) / widthTiles) * 100,
        topPct: ((y - northY) / heightTiles) * 100,
        widthPct: (1 / widthTiles) * 100,
        heightPct: (1 / heightTiles) * 100,
      });
    }
  }
  return tiles;
}

export function osmMapMarkerPercent(
  view: MapView,
  point: MapPoint,
): { leftPct: number; topPct: number } | null {
  if (!isValidCoordinatePair(point.lat, point.lon)) return null;
  const bounds = osmMapBounds(view);
  const leftPct =
    ((point.lon - bounds.west) / (bounds.east - bounds.west)) * 100;
  const northY = mercatorY(bounds.north);
  const southY = mercatorY(bounds.south);
  const topPct = ((northY - mercatorY(point.lat)) / (northY - southY)) * 100;
  if (leftPct < 0 || leftPct > 100 || topPct < 0 || topPct > 100) {
    return null;
  }
  return { leftPct, topPct };
}

/** Geofence radius as a percentage of the map width at the selected point. */
export function osmRadiusWidthPercent(
  view: MapView,
  point: MapPoint,
  radiusMeters: number,
): number | null {
  if (
    !Number.isFinite(radiusMeters) ||
    radiusMeters <= 0 ||
    !isValidCoordinatePair(point.lat, point.lon)
  ) {
    return null;
  }
  const bounds = osmMapBounds(view);
  const lonSpan = bounds.east - bounds.west;
  if (lonSpan <= 0) return null;
  const metersPerDegree =
    111_320 * Math.max(0.01, Math.cos((point.lat * Math.PI) / 180));
  const widthMeters = lonSpan * metersPerDegree;
  if (widthMeters <= 0) return null;
  return (radiusMeters / widthMeters) * 100;
}

/** Pans the view by a fraction of the rendered map width/height. */
export function panOsmMapView(
  view: MapView,
  deltaXFraction: number,
  deltaYFraction: number,
): MapView {
  const bounds = osmMapBounds(view);
  const lonSpan = bounds.east - bounds.west;
  const northY = mercatorY(bounds.north);
  const southY = mercatorY(bounds.south);
  const heightMerc = northY - southY;
  const lon = clamp(view.lon - deltaXFraction * lonSpan, -180, 180);
  const merc = mercatorY(view.lat) + deltaYFraction * heightMerc;
  const lat = clamp(inverseMercatorY(merc), -85, 85);
  return { ...view, lat, lon };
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
