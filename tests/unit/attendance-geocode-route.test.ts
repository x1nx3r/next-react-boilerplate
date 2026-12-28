import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActorContext } from "@/lib/identity/actor-core";
import { clearGeocodeCache } from "@/lib/attendance/geocode";
import { resetRateLimitStore } from "@/lib/platform/rate-limit";

const state = vi.hoisted(() => ({
  actor: null as ActorContext | null,
}));

vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => state.actor,
}));

import * as geocodeRoute from "@/app/api/v1/attendance/geocode/route";

function makeActor(
  permissions = ["hris.attendance.site.manage"],
): ActorContext {
  return {
    userId: "user-geocode",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_geocode_test",
  };
}

function request(query: string) {
  return new Request(`http://localhost/api/v1/attendance/geocode?${query}`);
}

const fetchMock = vi.fn();

beforeEach(() => {
  state.actor = null;
  clearGeocodeCache();
  resetRateLimitStore();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /api/v1/attendance/geocode", () => {
  it("requires an authenticated actor with site manage permission", async () => {
    const unauthenticated = await geocodeRoute.GET(request("q=Monas"));
    expect(unauthenticated.status).toBe(401);

    state.actor = makeActor([]);
    const forbidden = await geocodeRoute.GET(request("q=Monas"));
    expect(forbidden.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("searches places through Nominatim and caches repeated queries", async () => {
    state.actor = makeActor();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            place_id: 123,
            name: "Monas",
            display_name:
              "Monumen Nasional, Gambir, Jakarta Pusat, DKI Jakarta, Indonesia",
            lat: "-6.1753924",
            lon: "106.8271528",
          },
        ]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const response = await geocodeRoute.GET(
      request("q=Monas&locale=id&viewbox=106.7%2C-6.1%2C106.9%2C-6.3"),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: Array<{
        id: string;
        label: string;
        address: string;
        latitude: number;
        longitude: number;
      }>;
    };
    expect(body.data).toEqual([
      {
        id: "123",
        label: "Monas",
        address:
          "Monumen Nasional, Gambir, Jakarta Pusat, DKI Jakarta, Indonesia",
        latitude: -6.1753924,
        longitude: 106.8271528,
      },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    const url = new URL(calledUrl);
    expect(url.origin).toBe("https://nominatim.openstreetmap.org");
    expect(url.pathname).toBe("/search");
    expect(url.searchParams.get("q")).toBe("Monas");
    expect(url.searchParams.get("format")).toBe("jsonv2");
    expect(url.searchParams.get("limit")).toBe("5");
    expect(url.searchParams.get("accept-language")).toBe("id");
    expect(url.searchParams.get("viewbox")).toBe("106.7,-6.1,106.9,-6.3");
    const headers = calledInit.headers as Record<string, string>;
    expect(headers["User-Agent"]).toContain("attendance site picker");
    expect(headers["Accept-Language"]).toBe("id");

    const cachedAgain = await geocodeRoute.GET(
      request("q=Monas&locale=id&viewbox=106.7%2C-6.1%2C106.9%2C-6.3"),
    );
    expect(cachedAgain.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reverse geocodes picked coordinates", async () => {
    state.actor = makeActor();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          name: "Monas",
          display_name:
            "Monumen Nasional, Gambir, Jakarta Pusat, DKI Jakarta, Indonesia",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const response = await geocodeRoute.GET(
      request("lat=-6.175392&lon=106.827153&locale=en"),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: {
        label: string;
        address: string;
        latitude: number;
        longitude: number;
      };
    };
    expect(body.data).toEqual({
      label: "Monas",
      address:
        "Monumen Nasional, Gambir, Jakarta Pusat, DKI Jakarta, Indonesia",
      latitude: -6.175392,
      longitude: 106.827153,
    });
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    const url = new URL(calledUrl);
    expect(url.pathname).toBe("/reverse");
    expect(url.searchParams.get("lat")).toBe("-6.1753920");
    expect(url.searchParams.get("lon")).toBe("106.8271530");
    expect(
      (calledInit.headers as Record<string, string>)["Accept-Language"],
    ).toBe("en");
  });

  it("validates inputs and maps upstream failures to GEOCODING_UNAVAILABLE", async () => {
    state.actor = makeActor();
    expect((await geocodeRoute.GET(request(""))).status).toBe(422);
    expect((await geocodeRoute.GET(request("q=a"))).status).toBe(422);
    expect((await geocodeRoute.GET(request("lat=abc&lon=106"))).status).toBe(
      422,
    );

    fetchMock.mockRejectedValue(new Error("timeout"));
    const failed = await geocodeRoute.GET(request("q=Surabaya+unknown+place"));
    expect(failed.status).toBe(503);
    const payload = (await failed.json()) as {
      error: { code: string };
    };
    expect(payload.error.code).toBe("GEOCODING_UNAVAILABLE");
  });
});
