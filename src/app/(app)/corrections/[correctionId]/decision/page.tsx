import Link from "next/link";
import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  isCorrectionStatus,
  isCorrectionType,
} from "@/components/attendance/helpers";
import {
  getApprovalDisplayDirectory,
  getEmployeeTimezones,
} from "@/components/attendance/queries";
import { decideCorrection } from "@/lib/attendance/corrections";
import { getAttendanceCorrection } from "@/lib/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can, PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
type SearchParams = Record<string, string | string[] | undefined>;
function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}
async function decide(formData: FormData) {
  "use server";
  const actor = await requireActor();
  const correctionId = String(formData.get("correctionId") ?? "").trim();
  const action = String(formData.get("action") ?? "").trim() as
    "APPROVE" | "REJECT" | "RETURN";
  const rawComment = String(formData.get("comment") ?? "").trim();
  try {
    await decideCorrection(actor, correctionId, {
      action,
      comment: rawComment.length > 0 ? rawComment : undefined,
    });
  } catch (error) {
    if (error instanceof PermissionError) {
      redirect("/403");
    }
    const code = error instanceof DomainError ? error.code : "INTERNAL_ERROR";
    redirect(
      `/corrections/${correctionId}/decision?error=${encodeURIComponent(code)}`,
    );
  }
  revalidatePath(`/corrections/${correctionId}/decision`);
  redirect(`/corrections/${correctionId}/decision?decided=1`);
}
export default async function CorrectionDecisionPage({
  params,
  searchParams,
}: {
  params: Promise<{ correctionId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [actor, routeParams, query] = await Promise.all([
    requireActor(),
    params,
    searchParams,
  ]);
  if (!can(actor, "hris.attendance.correction.approve")) {
    redirect("/403");
  }
  const [t, tApprovals, locale] = await Promise.all([
    getTranslations("attendance.correctionDecision"),
    getTranslations("approvals"),
    getLocale(),
  ]);
  let correction;
  try {
    correction = await getAttendanceCorrection(actor, routeParams.correctionId);
  } catch (error) {
    if (
      error instanceof PermissionError ||
      (error instanceof DomainError &&
        (error.code === "FORBIDDEN_SCOPE" ||
          error.code === "TENANT_SCOPE_VIOLATION"))
    ) {
      redirect("/403");
    }
    if (error instanceof DomainError && error.code === "NOT_FOUND") {
      notFound();
    }
    throw error;
  }
  const [directory, timezones] = await Promise.all([
    getApprovalDisplayDirectory(actor, {
      userIds: [correction.requestedBy],
      employeeIds: [correction.employeeId],
    }),
    getEmployeeTimezones(actor, [correction.employeeId]),
  ]);
  const localeId = locale === "id" ? "id-ID" : "en-US";
  const timezone = timezones.get(correction.employeeId) ?? "Asia/Jakarta";
  const employeeLabel = directory.employees.get(correction.employeeId) ?? "—";
  const requesterLabel = directory.users.get(correction.requestedBy) ?? "—";
  const formatDateOnly = (value: string | null): string => {
    if (!value) return "—";
    const parsed = new Date(
      /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value,
    );
    if (Number.isNaN(parsed.getTime())) return value;
    return new Intl.DateTimeFormat(localeId, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(parsed);
  };
  const formatInstant = (value: string | null): string => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return new Intl.DateTimeFormat(localeId, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone,
    }).format(parsed);
  };
  const errorCode = param(query, "error") || null;
  const decided = param(query, "decided") === "1";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description", {
          employee: employeeLabel,
          workDate: formatDateOnly(correction.workDate),
        })}
        actions={
          <Button asChild variant="outline">
            <Link href={"/attendance/corrections" as Route}>{t("back")}</Link>
          </Button>
        }
      />
      {decided ? <FormAlert message={t("decided")} variant="default" /> : null}
      {errorCode ? (
        <FormAlert message={t("errorCode", { code: errorCode })} />
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("summaryTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t("labels.employee")}</dt>
              <dd>{employeeLabel}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("labels.workDate")}</dt>
              <dd>{formatDateOnly(correction.workDate)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("labels.type")}</dt>
              <dd>
                {isCorrectionType(correction.correctionType)
                  ? tApprovals(
                      `correctionTypes.${correction.correctionType}` as never,
                    )
                  : correction.correctionType}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("labels.status")}</dt>
              <dd>
                {isCorrectionStatus(correction.status)
                  ? tApprovals(
                      `correctionStatuses.${correction.status}` as never,
                    )
                  : correction.status}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {t("labels.proposedTime")}
              </dt>
              <dd>{formatInstant(correction.proposedTime)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {t("labels.requestedBy")}
              </dt>
              <dd>{requesterLabel}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">{t("labels.reason")}</dt>
              <dd>{correction.reason}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">{t("labels.photo")}</dt>
              <dd>
                {correction.attachmentDocumentId ? (
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={`/api/v1/attendance/corrections/${encodeURIComponent(correction.id)}/attachment`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("labels.viewPhoto")}
                    </a>
                  </Button>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("action")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={decide} className="flex flex-col gap-4">
            <input type="hidden" name="correctionId" value={correction.id} />
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="comment">{t("comment")}</FieldLabel>
                <Textarea
                  id="comment"
                  name="comment"
                  placeholder={t("commentHint")}
                />
              </Field>
            </FieldGroup>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" name="action" value="APPROVE">
                {t("approve")}
              </Button>
              <Button
                type="submit"
                name="action"
                value="REJECT"
                variant="destructive"
              >
                {t("reject")}
              </Button>
              <Button
                type="submit"
                name="action"
                value="RETURN"
                variant="outline"
              >
                {t("return")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
