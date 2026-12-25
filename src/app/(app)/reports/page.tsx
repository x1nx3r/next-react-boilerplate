import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import {
  groupCatalogByModule,
  reportHref,
  stripReportsPrefix,
  type TranslateFn,
} from "@/components/reporting/helpers";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listReportCatalog } from "@/lib/reporting/queries";
export default async function ReportsCatalogPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.report.view")) {
    redirect("/403");
  }
  const catalog = listReportCatalog(actor);
  const tRaw = await getTranslations("reports");
  const t = tRaw as unknown as TranslateFn;
  const groups = groupCatalogByModule(catalog);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("index.title")}
        description={t("index.description")}
      />
      {groups.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("index.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("index.emptyDescription")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        groups.map((group) => (
          <section key={group.module} className="flex flex-col gap-3">
            <h2 className="text-lg font-medium tracking-tight">
              {t(`index.modules.${group.module}`)}
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {group.entries.map((entry) => (
                <Card key={entry.key} className="flex flex-col">
                  <CardHeader>
                    <CardTitle>{t(stripReportsPrefix(entry.title))}</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {entry.key}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <p className="text-sm text-muted-foreground">
                      {t("index.filtersCount", {
                        count: entry.filters.length,
                      })}
                    </p>
                  </CardContent>
                  <CardFooter>
                    <Button size="sm" asChild>
                      <Link href={reportHref(entry.key) as Route}>
                        {t("index.openReport")}
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
