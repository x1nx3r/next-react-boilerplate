export type GoogleOidcEnv = {
  GOOGLE_CLIENT_ID?: string | null;
  GOOGLE_CLIENT_SECRET?: string | null;
};

export type GoogleSocialProvider = {
  google: {
    clientId: string;
    clientSecret: string;
  };
};

function nonEmpty(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function googleCredentials(
  envLike: GoogleOidcEnv,
): { clientId: string; clientSecret: string } | undefined {
  const clientId = nonEmpty(envLike.GOOGLE_CLIENT_ID);
  const clientSecret = nonEmpty(envLike.GOOGLE_CLIENT_SECRET);
  if (!clientId || !clientSecret) return undefined;
  return { clientId, clientSecret };
}

export function isGoogleOidcConfigured(envLike: GoogleOidcEnv): boolean {
  return googleCredentials(envLike) !== undefined;
}

export function buildSocialProviders(
  envLike: GoogleOidcEnv,
): GoogleSocialProvider | undefined {
  const credentials = googleCredentials(envLike);
  if (!credentials) return undefined;
  return { google: credentials };
}

export type ExternalProvisioningSource = {
  action: string;
  method: string;
};

export type ExternalProvisioningValidation = {
  error: string;
  errorDescription?: string;
};

/**
 * FR-127: external identity providers may sign in existing provisioned
 * accounts, but must never create a new user on first login. Better Auth runs
 * `user.validateUserInfo` before create-user, link-account and sign-in; only
 * the create-user path from an external provider is refused.
 */
export function validateExternalProvisioning(
  source: ExternalProvisioningSource,
): ExternalProvisioningValidation | undefined {
  if (source.action !== "create-user") return undefined;
  if (
    source.method === "oauth" ||
    source.method === "sso-oidc" ||
    source.method === "sso-saml"
  ) {
    return { error: "ACCOUNT_NOT_PROVISIONED" };
  }
  return undefined;
}
