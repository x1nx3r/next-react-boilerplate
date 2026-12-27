import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { isGoogleOidcConfigured } from "@/lib/auth/google-oidc";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("title") };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    error?: string;
    reset?: string;
    deleted?: string;
  }>;
}) {
  const session = await getSession();

  if (session) {
    redirect("/dashboard");
  }

  const [params, t, tAll] = await Promise.all([
    searchParams,
    getTranslations("auth.login"),
    getTranslations("auth.messages"),
  ]);
  const googleEnabled = isGoogleOidcConfigured(env);

  return (
    <AuthCard
      title={t("title")}
      description={t("description")}
      footer={undefined}
    >
      <LoginForm
        next={params.next}
        initialError={params.error}
        googleEnabled={googleEnabled}
        notice={
          params.deleted
            ? tAll("accountDeleted")
            : params.reset
              ? tAll("passwordReset")
              : undefined
        }
      />
    </AuthCard>
  );
}
