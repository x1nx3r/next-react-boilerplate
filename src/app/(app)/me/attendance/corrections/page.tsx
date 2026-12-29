import Link from "next/link";
import type { Route } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { CorrectionForm } from "@/components/attendance/correction-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  getOwnAttendanceContext,
  listOwnCorrections,
} from "@/components/attendance/queries";
import {
  isCorrectionStatus,
  isCorrectionType,
} from "@/components/attendance/helpers";
import { requireActor } from "@/lib/identity/actor";
import { resolveCorrectionPhotoMaxMb } from "@/lib/attendance/correction-attachments";

export default async function MyAttendanceCorrectionsPage() {
  const actor = await requireActor();
  const [t, context] = await Promise.all([
    getTranslations("me.attendance.corrections"),
    getOwnAttendanceContext(actor),
  ]);
  const [corrections, photoMaxMb] = await Promise.all([
    listOwnCorrections(actor, 50),
    context
      ? resolveCorrectionPhotoMaxMb(actor, context.companyId)
      : Promise.resolve(10),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild variant="outline">
            <Link href={"/me/attendance" as Route}>
              {t("backToAttendance")}
            </Link>
          </Button>
        }
      />
      {!context ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noEmployeeTitle")}</EmptyTitle>
            <EmptyDescription>{t("noEmployeeHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <CorrectionForm
          employeeId={context.employeeId}
          timezone={context.timezone}
          today={context.today}
          photoMaxMb={photoMaxMb}
        />
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t("listTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {corrections.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("empty")}</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border">
              {corrections.map((correction) => (
                <li
                  key={correction.id}
                  className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{correction.workDate}</span>
                      <Badge variant="secondary">
                        {isCorrectionStatus(correction.status)
                          ? t(`statuses.${correction.status}`)
                          : correction.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {isCorrectionType(correction.correctionType)
                        ? t(`types.${correction.correctionType}`)
                        : correction.correctionType}
                    </p>
                    {correction.attachmentDocumentId ? (
                      <a
                        href={`/api/v1/attendance/corrections/${encodeURIComponent(correction.id)}/attachment`}
                        target="_blank"
                        rel="noreferrer"
                        className="w-fit text-xs font-medium underline-offset-4 hover:underline"
                      >
                        {t("viewPhoto")}
                      </a>
                    ) : null}
                  </div>
                  <p className="max-w-xl break-words text-muted-foreground sm:text-right">
                    {correction.reason}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
