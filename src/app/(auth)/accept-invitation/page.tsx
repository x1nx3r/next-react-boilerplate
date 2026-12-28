import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AcceptInvitationForm } from "@/components/auth/accept-invitation-form";
import { AuthCard } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { getInvitationPreview } from "@/lib/identity/invitations";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.invitation");
  return { title: t("title") };
}

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [params, t] = await Promise.all([
    searchParams,
    getTranslations("auth.invitation"),
  ]);
  const token = params.token?.trim() ?? "";
  const preview = await getInvitationPreview(token || undefined);

  return (
    <AuthCard
      title={t("title")}
      description={
        preview.valid
          ? t("description", {
              name: preview.userName,
              email: preview.userEmail,
            })
          : t("invalidDescription")
      }
      footer={
        <Link
          href="/login"
          className="text-center font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("back")}
        </Link>
      }
    >
      {preview.valid ? (
        <AcceptInvitationForm
          token={token}
          pendingActivation={preview.pendingActivation}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <FormAlert message={t("invalid")} />
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">{t("back")}</Link>
          </Button>
        </div>
      )}
    </AuthCard>
  );
}
