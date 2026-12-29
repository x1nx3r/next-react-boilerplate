import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import { PageHeader } from "@/components/common/page-header";
import { CorrectionForm } from "@/components/attendance/correction-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  isCorrectionStatus,
  isCorrectionType,
} from "@/components/attendance/helpers";
import {
  getOwnAttendanceContext,
  listAttendanceEmployees,
  mapEmployeeLabels,
} from "@/components/attendance/queries";
import { resolveCorrectionPhotoMaxMb } from "@/lib/attendance/correction-attachments";
import { listAttendanceCorrections } from "@/lib/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
type SearchParams = Record<string, string | string[] | undefined>;
function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}
export default async function AttendanceCorrectionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.attendance.read")) {
    redirect("/403");
  }
  const [t, tApprovals] = await Promise.all([
    getTranslations("attendance.correctionsPage"),
    getTranslations("approvals"),
  ]);
  let errorCode = param(params, "error") || null;
  const submitted = param(params, "submitted") === "1";
  const status = param(params, "status") || undefined;
  let rows: Awaited<ReturnType<typeof listAttendanceCorrections>> = {
    data: [],
    nextCursor: null,
  };
  if (status && !isCorrectionStatus(status)) {
    errorCode = errorCode ?? "VALIDATION_FAILED";
  } else {
    try {
      rows = await listAttendanceCorrections(actor, {
        status: status && isCorrectionStatus(status) ? status : undefined,
      });
    } catch (error) {
      if (error instanceof DomainError) {
        redirect(
          `/attendance/corrections?error=${encodeURIComponent(error.code)}`,
        );
      }
      throw error;
    }
  }
  const [employees, context] = await Promise.all([
    listAttendanceEmployees(actor),
    getOwnAttendanceContext(actor),
  ]);
  const employeeLabels = mapEmployeeLabels(employees);
  const photoMaxMb = context
    ? await resolveCorrectionPhotoMaxMb(actor, context.companyId)
    : 10;
  const canAdmin = can(actor, "hris.attendance.correction.admin");
  const canDecide = can(actor, "hris.attendance.correction.approve");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canAdmin ? (
            <Button asChild variant="outline">
              <Link href={"/corrections/bulk" as Route}>{t("bulkLink")}</Link>
            </Button>
          ) : null
        }
      />
      {submitted ? (
        <FormAlert message={t("submitted")} variant="default" />
      ) : null}
      {errorCode ? (
        <FormAlert message={t("errorCode", { code: errorCode })} />
      ) : null}
      {context ? (
        <CorrectionForm
          employeeId={context.employeeId}
          timezone={context.timezone}
          today={context.today}
          photoMaxMb={photoMaxMb}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t("requestTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{t("noEmployee")}</p>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t("listTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("columns.employee")}</TableHead>
                    <TableHead>{t("columns.workDate")}</TableHead>
                    <TableHead>{t("columns.type")}</TableHead>
                    <TableHead>{t("columns.status")}</TableHead>
                    <TableHead>{t("columns.reason")}</TableHead>
                    {canDecide ? (
                      <TableHead>{t("columns.actions")}</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.data.map((correction) => (
                    <TableRow key={correction.id}>
                      <TableCell>
                        {employeeLabels.get(correction.employeeId) ?? "—"}
                      </TableCell>
                      <TableCell>{correction.workDate}</TableCell>
                      <TableCell>
                        {isCorrectionType(correction.correctionType)
                          ? tApprovals(
                              `correctionTypes.${correction.correctionType}` as never,
                            )
                          : correction.correctionType}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {isCorrectionStatus(correction.status)
                            ? tApprovals(
                                `correctionStatuses.${correction.status}` as never,
                              )
                            : correction.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <span>{correction.reason}</span>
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
                      </TableCell>
                      {canDecide ? (
                        <TableCell>
                          {correction.status === "PENDING" ? (
                            <Link
                              href={
                                `/corrections/${correction.id}/decision` as Route
                              }
                              className="text-sm underline-offset-4 hover:underline"
                            >
                              {t("decide")}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      ) : null}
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
