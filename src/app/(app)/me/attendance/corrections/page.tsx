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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getOwnAttendanceContext,
  listOwnCorrections,
} from "@/components/attendance/queries";
import {
  isCorrectionStatus,
  isCorrectionType,
} from "@/components/attendance/helpers";
import { requireActor } from "@/lib/identity/actor";

export default async function MyAttendanceCorrectionsPage() {
  const actor = await requireActor();
  const [t, context] = await Promise.all([
    getTranslations("me.attendance.corrections"),
    getOwnAttendanceContext(actor),
  ]);
  const corrections = await listOwnCorrections(actor, 50);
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
        <CorrectionForm />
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
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("columns.workDate")}</TableHead>
                    <TableHead>{t("columns.type")}</TableHead>
                    <TableHead>{t("columns.status")}</TableHead>
                    <TableHead>{t("columns.reason")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {corrections.map((correction) => (
                    <TableRow key={correction.id}>
                      <TableCell>{correction.workDate}</TableCell>
                      <TableCell>
                        {isCorrectionType(correction.correctionType)
                          ? t(`types.${correction.correctionType}`)
                          : correction.correctionType}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {isCorrectionStatus(correction.status)
                            ? t(`statuses.${correction.status}`)
                            : correction.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        {correction.reason}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
