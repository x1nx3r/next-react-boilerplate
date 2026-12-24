import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ApplyForm } from "@/components/hiring/apply-form";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import {
  getPublicVacancy,
  resolvePublicTenant,
} from "@/lib/hiring/vacancy-queries";
import { DomainError } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("careers");
  return { title: t("metaTitle") };
}
export default async function CareerJobPage({
  params,
}: {
  params: Promise<{ tenant: string; id: string }>;
}) {
  const { tenant, id } = await params;
  const t = await getTranslations("careers");
  let vacancy: Awaited<ReturnType<typeof getPublicVacancy>>;
  let tenantInfo: Awaited<ReturnType<typeof resolvePublicTenant>>;
  try {
    vacancy = await getPublicVacancy(tenant, id);
    tenantInfo = await resolvePublicTenant(tenant);
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND") {
      notFound();
    }
    throw error;
  }
  const session = await getSession();
  const isCandidate =
    session?.user.accountType === "CANDIDATE" &&
    session.user.tenantId === tenantInfo.id;
  const jobPath = `/careers/${tenant}/jobs/${vacancy.vacancyId}`;
  return (
    <>
      <PageHeader
        title={vacancy.title}
        description={vacancy.companyName}
        actions={
          <Button asChild variant="ghost">
            <Link href={`/careers/${tenant}` as Route}>{t("backToList")}</Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("jobDescription")}</CardTitle>
          <CardDescription>{vacancy.companyName}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 text-sm leading-relaxed">
          <p className="whitespace-pre-line">{vacancy.description}</p>
          {vacancy.requirements ? (
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-medium">{t("requirements")}</h2>
              <p className="whitespace-pre-line text-muted-foreground">
                {vacancy.requirements}
              </p>
            </div>
          ) : null}
        </CardContent>
        <CardFooter className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border/60 text-sm text-muted-foreground">
          <span>
            {t("company")}:{" "}
            <span className="font-medium text-foreground">
              {vacancy.companyName}
            </span>
          </span>
          <span>
            {t("headcount")}:{" "}
            <span className="font-medium text-foreground">
              {vacancy.headcount}
            </span>
          </span>
          {vacancy.employmentTypeName ? (
            <span>
              {t("employmentType")}:{" "}
              <span className="font-medium text-foreground">
                {vacancy.employmentTypeName}
              </span>
            </span>
          ) : null}
        </CardFooter>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("applyTitle")}</CardTitle>
          <CardDescription>
            {isCandidate ? t("applyDescription") : t("applySignInDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isCandidate ? (
            <ApplyForm tenant={tenant} vacancyId={vacancy.vacancyId} />
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link
                  href={`/login?next=${encodeURIComponent(jobPath)}` as Route}
                >
                  {t("signInToApply")}
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`/careers/${tenant}/me/profile` as Route}>
                  {t("candidateArea")}
                </Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
