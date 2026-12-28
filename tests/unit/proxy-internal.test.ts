import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
describe("proxy internal job runner exemption", () => {
  it("lets only the exact /api/internal/jobs/run path skip the login redirect", () => {
    const response = proxy(
      new NextRequest("http://localhost/api/internal/jobs/run", {
        method: "POST",
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
  it("still redirects other internal paths and app routes to login", () => {
    const otherInternal = proxy(
      new NextRequest("http://localhost/api/internal/jobs/other", {
        method: "POST",
      }),
    );
    expect(otherInternal.status).toBe(307);
    expect(otherInternal.headers.get("location")).toContain("/login");
    const nested = proxy(
      new NextRequest("http://localhost/api/internal/jobs/run/extra", {
        method: "POST",
      }),
    );
    expect(nested.status).toBe(307);
    expect(nested.headers.get("location")).toContain("/login");
    const dashboard = proxy(new NextRequest("http://localhost/dashboard"));
    expect(dashboard.status).toBe(307);
    expect(dashboard.headers.get("location")).toContain("/login");
  });
});

describe("proxy PWA manifest exemption", () => {
  it("lets the web app manifest load without a session", () => {
    const response = proxy(
      new NextRequest("http://localhost/manifest.webmanifest"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("proxy public career portal exemption", () => {
  it("lets only the documented career portal pages and public portal API routes through", () => {
    const paths = [
      "http://localhost/careers/STC",
      "http://localhost/careers/STC/",
      "http://localhost/careers/STC/jobs/vac-1",
      "http://localhost/careers/STC/me/profile",
      "http://localhost/api/v1/public/STC/vacancies",
      "http://localhost/api/v1/public/STC/vacancies/vac-1",
      "http://localhost/api/v1/public/STC/vacancies/vac-1/apply",
      "http://localhost/api/v1/public/STC/candidate/register",
      "http://localhost/api/v1/public/STC/me/profile",
      "http://localhost/api/v1/public/STC/me/applications",
      "http://localhost/api/v1/public/STC/offers/offer-1/respond",
    ];
    for (const url of paths) {
      const response = proxy(new NextRequest(url));
      expect(response.status, url).toBe(200);
      expect(response.headers.get("x-middleware-next"), url).toBe("1");
    }
  });
  it("still redirects internal hiring API and undocumented portal subpaths", () => {
    const paths = [
      "http://localhost/api/v1/hiring/vacancies",
      "http://localhost/api/v1/hiring/applications/app-1/stage",
      "http://localhost/careers",
      "http://localhost/careers/",
      "http://localhost/careers/RVREV/not-documented",
      "http://localhost/careers/RVREV/me",
      "http://localhost/careers/RVREV/me/profile/extra",
      "http://localhost/careers/RVREV/jobs/vac-1/extra",
      "http://localhost/api/v1/public/STC",
      "http://localhost/api/v1/public/STC/",
      "http://localhost/api/v1/public/RVREV/not-documented/secret",
      "http://localhost/api/v1/public/STC/vacancies/vac-1/extra",
      "http://localhost/api/v1/public/STC/vacancies/vac-1/apply/extra",
      "http://localhost/api/v1/public/STC/me/other",
      "http://localhost/api/v1/public/STC/offers/offer-1/respond/extra",
      "http://localhost/api/v1/public/STC/offers/offer-1/other",
    ];
    for (const url of paths) {
      const response = proxy(new NextRequest(url, { method: "POST" }));
      expect(response.status, url).toBe(307);
      expect(response.headers.get("location"), url).toContain("/login");
      expect(response.headers.get("location"), url).toContain("next=");
    }
  });
});

describe("proxy signed file token exemption", () => {
  it("lets cookie-less signed file token requests reach the file route", () => {
    const response = proxy(
      new NextRequest(
        "http://localhost/api/v1/files/eyJwYXlsb2FkIjoiMSJ9.signature",
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    const nested = proxy(
      new NextRequest("http://localhost/api/v1/files/token/extra"),
    );
    expect(nested.status).toBe(307);
    expect(nested.headers.get("location")).toContain("/login");
  });
});
