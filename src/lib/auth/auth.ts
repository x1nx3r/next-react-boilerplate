import "server-only";
import { APIError } from "better-auth/api";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { ulid } from "ulid";
import { prisma } from "@/lib/db/prisma";
import { env } from "@/lib/env";
import { sessionDenialReason } from "@/lib/identity/actor-core";
import { sendAuthEmail } from "@/lib/mail/send-auth-email";

// A session preview is served from p-<session>.<public-base>, not from the
// local dev URL. Better Auth validates the request origin, so use the public
// preview origin when the platform provides one.
const authBaseURL =
  process.env.MANUS_PREVIEW_URL?.trim() || env.BETTER_AUTH_URL;

export const auth = betterAuth({
  appName: env.NEXT_PUBLIC_APP_NAME,
  baseURL: authBaseURL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [...new Set([authBaseURL, env.BETTER_AUTH_URL])],
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  advanced: {
    cookiePrefix: "next-boilerplate",
    useSecureCookies: env.NODE_ENV === "production",
    database: {
      generateId: () => ulid(),
    },
  },
  user: {
    additionalFields: {
      status: {
        type: "string",
        required: false,
        defaultValue: "PENDING_ACTIVATION",
        input: false,
      },
      tenantId: {
        type: "string",
        required: false,
        input: false,
      },
      accountType: {
        type: "string",
        required: false,
        defaultValue: "EMPLOYEE",
        input: false,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: false,
    requireEmailVerification: false,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendAuthEmail({
        to: user.email,
        name: user.name,
        url,
        type: "reset-password",
      });
    },
  },
  emailVerification: {
    sendOnSignUp: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendAuthEmail({
        to: user.email,
        name: user.name,
        url,
        type: "verify-email",
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
      strategy: "compact",
    },
  },
  rateLimit: {
    enabled: env.NODE_ENV !== "test" && process.env.E2E !== "1",
    window: 60,
    max: 20,
    storage: "memory",
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { status: true },
          });
          if (!user) {
            throw new APIError("UNAUTHORIZED", {
              message: "ACCOUNT_NOT_FOUND",
            });
          }
          const denial = sessionDenialReason(user.status);
          if (denial) {
            throw new APIError("FORBIDDEN", { message: denial });
          }
        },
      },
    },
  },
  plugins: [
    twoFactor({
      issuer: env.NEXT_PUBLIC_APP_NAME,
      totpOptions: { digits: 6, period: 30 },
      backupCodeOptions: { amount: 10, length: 10 },
    }),
    nextCookies(),
  ],
});
export type Auth = typeof auth;
export type AuthSession = typeof auth.$Infer.Session;
