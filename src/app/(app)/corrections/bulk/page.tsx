import Link from "next/link";
import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { bulkAdminCorrection } from "@/lib/attendance/corrections";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
type SearchParams = Record<string, string | string[] | undefined>;
function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}
async function submitBulk(formData: FormData) {
  "use server";
  const actor = await requireActor();
  const reason = String(formData.get("reason") ?? "").trim();
  const rowsRaw = String(formData.get("rows") ?? "").trim();
  const dryRun = formData.get("dryRun") === "on";
  let rows: unknown;
  try {
    rows = JSON.parse(rowsRaw);
  } catch {
    redirect("/corrections/bulk?error=VALIDATION_FAILED");
  }
  let result;
  try {
    result = await bulkAdminCorrection(actor, { reason, rows, dryRun });
  } catch (error) {
    const code = error instanceof DomainError ? error.code : "INTERNAL_ERROR";
    redirect(`/corrections/bulk?error=${encodeURIComponent(code)}`);
  }
  revalidatePath("/corrections/bulk");
  const query = new URLSearchParams({
    applied: String(result.applied),
    failed: String(result.failed),
    dryRun: String(result.dryRun),
  });
  if (result.batchId) query.set("batchId", result.batchId);
  redirect(`/corrections/bulk?${query.toString()}`);
}
export default async function BulkCorrectionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.attendance.correction.admin")) {
    redirect("/403");
  }
  const t = await getTranslations("attendance.bulkCorrections");
  const errorCode = param(params, "error") || null;
  const applied = param(params, "applied");
  const failed = param(params, "failed");
  const batchId = param(params, "batchId");
  const dryRun = param(params, "dryRun") === "true";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild variant="outline">
            <Link href={"/attendance/corrections" as Route}>{t("back")}</Link>
          </Button>
        }
      />
      {errorCode ? (
        <FormAlert message={t("errorCode", { code: errorCode })} />
      ) : null}
      {applied && failed ? (
        <FormAlert
          variant="default"
          message={
            dryRun
              ? t("dryRunSummary", { applied, failed })
              : t("result", {
                  batchId: batchId || "—",
                  applied,
                  failed,
                })
          }
        />
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={submitBulk} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="reason">{t("reason")}</FieldLabel>
                <Input id="reason" name="reason" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="rows">{t("rows")}</FieldLabel>
                <Textarea
                  id="rows"
                  name="rows"
                  rows={10}
                  placeholder={t("rowsHint")}
                  required
                />
              </Field>
              <Field>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="dryRun" />
                  {t("dryRun")}
                </label>
              </Field>
            </FieldGroup>
            <div>
              <Button type="submit">{t("submit")}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
