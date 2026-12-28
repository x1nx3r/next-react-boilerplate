import { describe, expect, it } from "vitest";
import {
  DEFAULT_SITE_MAP_VIEW,
  isValidCoordinatePair,
  osmEmbedUrl,
  osmMapBounds,
  osmMapLink,
  pickLatLngFromMapClick,
} from "@/lib/attendance/osm-map";

describe("OSM site map helpers", () => {
  it("validates coordinate pairs and builds a bounded embed URL", () => {
    expect(isValidCoordinatePair(-6.3047, 107.3)).toBe(true);
    expect(isValidCoordinatePair(-90, 180)).toBe(true);
    expect(isValidCoordinatePair(null, 107.3)).toBe(false);
    expect(isValidCoordinatePair(-91, 107.3)).toBe(false);

    const bounds = osmMapBounds(DEFAULT_SITE_MAP_VIEW);
    expect(bounds.north).toBeGreaterThan(DEFAULT_SITE_MAP_VIEW.lat);
    expect(bounds.south).toBeLessThan(DEFAULT_SITE_MAP_VIEW.lat);
    expect(bounds.east).toBeGreaterThan(DEFAULT_SITE_MAP_VIEW.lon);
    expect(bounds.west).toBeLessThan(DEFAULT_SITE_MAP_VIEW.lon);

    const url = new URL(
      osmEmbedUrl(DEFAULT_SITE_MAP_VIEW, { lat: -6.3047, lon: 107.3 }),
    );
    expect(url.origin).toBe("https://www.openstreetmap.org");
    expect(url.pathname).toBe("/export/embed.html");
    expect(url.searchParams.get("layer")).toBe("mapnik");
    expect(url.searchParams.get("marker")).toBe("-6.304700,107.300000");
    expect(url.searchParams.get("bbox")?.split(",")).toHaveLength(4);
  });

  it("maps map clicks back to coordinates and narrows bounds on zoom in", () => {
    const center = pickLatLngFromMapClick(DEFAULT_SITE_MAP_VIEW, 0.5, 0.5);
    expect(center.lat).toBeCloseTo(DEFAULT_SITE_MAP_VIEW.lat, 4);
    expect(center.lon).toBeCloseTo(DEFAULT_SITE_MAP_VIEW.lon, 4);

    const topLeft = pickLatLngFromMapClick(DEFAULT_SITE_MAP_VIEW, 0, 0);
    const bottomRight = pickLatLngFromMapClick(DEFAULT_SITE_MAP_VIEW, 1, 1);
    expect(topLeft.lat).toBeGreaterThan(bottomRight.lat);
    expect(topLeft.lon).toBeLessThan(bottomRight.lon);

    const zoomed = osmMapBounds({
      ...DEFAULT_SITE_MAP_VIEW,
      zoom: DEFAULT_SITE_MAP_VIEW.zoom + 1,
    });
    const original = osmMapBounds(DEFAULT_SITE_MAP_VIEW);
    expect(zoomed.east - zoomed.west).toBeLessThan(
      original.east - original.west,
    );
  });

  it("links to the selected coordinates in OpenStreetMap", () => {
    expect(osmMapLink(DEFAULT_SITE_MAP_VIEW, null)).toBe(
      "https://www.openstreetmap.org/",
    );
    const link = osmMapLink(DEFAULT_SITE_MAP_VIEW, {
      lat: -6.3047,
      lon: 107.3,
    });
    expect(link).toContain("mlat=-6.304700");
    expect(link).toContain("mlon=107.300000");
  });
});
