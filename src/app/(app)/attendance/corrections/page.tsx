import Link from "next/link";
import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  listAttendanceEmployees,
  mapEmployeeLabels,
} from "@/components/attendance/queries";
import { createCorrection } from "@/lib/attendance/corrections";
import { listAttendanceCorrections } from "@/lib/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
type SearchParams = Record<string, string | string[] | undefined>;
function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}
async function submitCorrection(formData: FormData) {
  "use server";
  const actor = await requireActor();
  const workDate = String(formData.get("workDate") ?? "").trim();
  const correctionType = String(formData.get("correctionType") ?? "").trim() as
    "MISSING_IN" | "MISSING_OUT" | "WRONG_TIME";
  const proposedRaw = String(formData.get("proposedTime") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const proposed = new Date(proposedRaw);
  if (!proposedRaw || Number.isNaN(proposed.getTime())) {
    redirect("/attendance/corrections?error=VALIDATION_FAILED");
  }
  try {
    await createCorrection(actor, {
      workDate,
      correctionType,
      proposedTime: proposed.toISOString(),
      reason,
    });
  } catch (error) {
    const code = error instanceof DomainError ? error.code : "INTERNAL_ERROR";
    redirect(`/attendance/corrections?error=${encodeURIComponent(code)}`);
  }
  revalidatePath("/attendance/corrections");
  redirect("/attendance/corrections?submitted=1");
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
  const employees = await listAttendanceEmployees(actor);
  const employeeLabels = mapEmployeeLabels(employees);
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
      <Card>
        <CardHeader>
          <CardTitle>{t("requestTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={submitCorrection} className="flex flex-col gap-4">
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="workDate">{t("workDate")}</FieldLabel>
                <Input id="workDate" name="workDate" type="date" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="correctionType">
                  {t("correctionType")}
                </FieldLabel>
                <select
                  id="correctionType"
                  name="correctionType"
                  defaultValue="MISSING_IN"
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="MISSING_IN">
                    {tApprovals("correctionTypes.MISSING_IN")}
                  </option>
                  <option value="MISSING_OUT">
                    {tApprovals("correctionTypes.MISSING_OUT")}
                  </option>
                  <option value="WRONG_TIME">
                    {tApprovals("correctionTypes.WRONG_TIME")}
                  </option>
                </select>
              </Field>
              <Field>
                <FieldLabel htmlFor="proposedTime">
                  {t("proposedTime")}
                </FieldLabel>
                <Input
                  id="proposedTime"
                  name="proposedTime"
                  type="datetime-local"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="reason">{t("reason")}</FieldLabel>
                <Textarea id="reason" name="reason" required />
              </Field>
            </FieldGroup>
            <div>
              <Button type="submit">{t("submit")}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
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
                      <TableCell>{correction.reason}</TableCell>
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
