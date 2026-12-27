import { describe, expect, it } from "vitest";
import {
  buildSocialProviders,
  isGoogleOidcConfigured,
  validateExternalProvisioning,
} from "@/lib/auth/google-oidc";

describe("Google OIDC configuration helper", () => {
  it("enables Google only when both credentials are non-empty", () => {
    expect(
      isGoogleOidcConfigured({
        GOOGLE_CLIENT_ID: "client-id",
        GOOGLE_CLIENT_SECRET: "client-secret",
      }),
    ).toBe(true);
    expect(
      isGoogleOidcConfigured({
        GOOGLE_CLIENT_ID: "  client-id  ",
        GOOGLE_CLIENT_SECRET: "client-secret",
      }),
    ).toBe(true);

    expect(isGoogleOidcConfigured({})).toBe(false);
    expect(
      isGoogleOidcConfigured({
        GOOGLE_CLIENT_ID: "client-id",
        GOOGLE_CLIENT_SECRET: "",
      }),
    ).toBe(false);
    expect(
      isGoogleOidcConfigured({
        GOOGLE_CLIENT_ID: undefined,
        GOOGLE_CLIENT_SECRET: "client-secret",
      }),
    ).toBe(false);
    expect(
      isGoogleOidcConfigured({
        GOOGLE_CLIENT_ID: "   ",
        GOOGLE_CLIENT_SECRET: "client-secret",
      }),
    ).toBe(false);
  });

  it("builds the Better Auth social provider object conditionally", () => {
    expect(
      buildSocialProviders({
        GOOGLE_CLIENT_ID: " client-id ",
        GOOGLE_CLIENT_SECRET: " client-secret ",
      }),
    ).toEqual({
      google: {
        clientId: "client-id",
        clientSecret: "client-secret",
      },
    });
    expect(buildSocialProviders({ GOOGLE_CLIENT_ID: "client-id" })).toBe(
      undefined,
    );
    expect(
      buildSocialProviders({
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: "",
      }),
    ).toBe(undefined);
  });
});

describe("FR-127 external provisioning guard", () => {
  it("rejects external provider create-user with ACCOUNT_NOT_PROVISIONED", () => {
    for (const method of ["oauth", "sso-oidc", "sso-saml"]) {
      expect(
        validateExternalProvisioning({ action: "create-user", method }),
      ).toEqual({ error: "ACCOUNT_NOT_PROVISIONED" });
    }
  });

  it("allows existing provisioned users to sign in or link", () => {
    for (const action of ["sign-in", "link-account"]) {
      expect(
        validateExternalProvisioning({ action, method: "oauth" }),
      ).toBeUndefined();
    }
  });

  it("does not block non-external creation paths", () => {
    for (const method of ["email-password", "admin", "magic-link"]) {
      expect(
        validateExternalProvisioning({ action: "create-user", method }),
      ).toBeUndefined();
    }
  });
});
