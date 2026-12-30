import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { CandidateProfileForm } from "@/components/hiring/candidate-profile-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { listMyApplications } from "@/lib/hiring/application-queries";
import { getCandidateProfile } from "@/lib/hiring/candidates";
import { resolvePublicTenant } from "@/lib/hiring/vacancy-queries";
import { DomainError } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("careers.profile");
  return { title: t("title") };
}
export default async function CareerProfilePage({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const t = await getTranslations("careers.profile");
  const profilePath = `/careers/${tenant}/me/profile`;
  const session = await getSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(profilePath)}` as Route);
  }
  let tenantInfo: Awaited<ReturnType<typeof resolvePublicTenant>>;
  try {
    tenantInfo = await resolvePublicTenant(tenant);
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND") {
      notFound();
    }
    throw error;
  }
  if (session.user.accountType !== "CANDIDATE") {
    return (
      <>
        <PageHeader title={t("title")} description={t("description")} />
        <Card>
          <CardHeader>
            <CardTitle>{t("candidateOnlyTitle")}</CardTitle>
            <CardDescription>{t("candidateOnlyDescription")}</CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }
  if (session.user.tenantId !== tenantInfo.id) {
    return (
      <>
        <PageHeader title={t("title")} description={t("description")} />
        <Card>
          <CardHeader>
            <CardTitle>{t("tenantMismatchTitle")}</CardTitle>
            <CardDescription>{t("tenantMismatchDescription")}</CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }
  const portalSession = {
    userId: session.user.id,
    tenantId: tenantInfo.id,
    email: session.user.email,
    name: session.user.name,
  };
  let profile: Awaited<ReturnType<typeof getCandidateProfile>> | null = null;
  try {
    profile = await getCandidateProfile(portalSession, tenant);
  } catch (error) {
    if (!(error instanceof DomainError && error.code === "NOT_FOUND")) {
      throw error;
    }
  }
  let applications: Awaited<ReturnType<typeof listMyApplications>>["data"] = [];
  try {
    const result = await listMyApplications(portalSession, tenant, {
      limit: 50,
    });
    applications = result.data;
  } catch (error) {
    if (!(error instanceof DomainError && error.code === "NOT_FOUND")) {
      throw error;
    }
  }
  const locale = await getLocale();
  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: "Asia/Jakarta",
    }).format(new Date(value));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild variant="outline">
            <Link href={`/careers/${tenant}` as Route}>{t("openJobs")}</Link>
          </Button>
        }
      />
      {profile ? (
        <Card>
          <CardHeader>
            <CardTitle>{profile.fullName}</CardTitle>
            <CardDescription>{profile.email}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <p className="text-muted-foreground">{t("fullName")}</p>
              <p className="font-medium">{profile.fullName}</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-muted-foreground">{t("email")}</p>
              <p className="font-medium">{profile.email}</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-muted-foreground">{t("phone")}</p>
              <p className="font-medium">{profile.phone ?? t("phoneEmpty")}</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t("notFoundTitle")}</CardTitle>
            <CardDescription>{t("notFoundDescription")}</CardDescription>
          </CardHeader>
        </Card>
      )}
      {profile ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("editTitle")}</CardTitle>
            <CardDescription>{t("editDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <CandidateProfileForm
              tenant={tenant}
              fullName={profile.fullName}
              phone={profile.phone}
            />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("applicationsTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {applications.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("applicationsEmpty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {applications.map((application) => (
                <li
                  key={application.applicationId}
                  className="flex flex-col gap-1 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-col gap-0.5">
                    <p className="font-medium">{application.vacancyTitle}</p>
                    <p className="text-xs text-muted-foreground">
                      {t("appliedAt", {
                        date: formatDate(application.appliedAt),
                      })}
                    </p>
                  </div>
                  <span className="text-sm">{application.stageLabel}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
