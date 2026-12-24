import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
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
import { listPublicVacancies } from "@/lib/hiring/vacancy-queries";
import { DomainError } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("careers");
  return { title: t("metaTitle") };
}
export default async function CareersPage({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const t = await getTranslations("careers");
  let result: Awaited<ReturnType<typeof listPublicVacancies>>;
  try {
    result = await listPublicVacancies(tenant, { limit: 50 });
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND") {
      notFound();
    }
    throw error;
  }
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild variant="outline">
            <Link href={`/careers/${tenant}/me/profile` as Route}>
              {t("candidateArea")}
            </Link>
          </Button>
        }
      />
      {result.data.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("emptyTitle")}</CardTitle>
            <CardDescription>{t("emptyDescription")}</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {result.data.map((vacancy) => (
            <Card key={vacancy.vacancyId}>
              <CardHeader>
                <CardTitle>{vacancy.title}</CardTitle>
                <CardDescription>
                  {vacancy.companyName}
                  {vacancy.employmentTypeName
                    ? ` · ${vacancy.employmentTypeName}`
                    : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {vacancy.description}
                </p>
              </CardContent>
              <CardFooter>
                <Button asChild>
                  <Link
                    href={
                      `/careers/${tenant}/jobs/${vacancy.vacancyId}` as Route
                    }
                  >
                    {t("viewJob")}
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
