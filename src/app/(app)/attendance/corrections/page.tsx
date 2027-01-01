import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import {
  CORRECTION_STATUS_VALUES,
  CORRECTION_TYPE_VALUES,
  isCorrectionStatus,
  isCorrectionType,
} from "@/components/attendance/helpers";
import {
  getOwnAttendanceContext,
  listAttendanceEmployees,
  mapEmployeeLabels,
} from "@/components/attendance/queries";
import { CorrectionForm } from "@/components/attendance/correction-form";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { resolveCorrectionPhotoMaxMb } from "@/lib/attendance/correction-attachments";
import {
  listAttendanceCorrections,
  type AttendanceCorrectionFilter,
} from "@/lib/attendance/queries";
import type { AttendanceCorrectionView } from "@/lib/attendance/serialize";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import type { DataTableColumn } from "@/lib/table/columns";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableTextFilter,
  parseTableQuery,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function rawList(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(values.map((item) => item.trim()).filter(Boolean))].slice(
    0,
    50,
  );
}

function legacyCorrectionsRedirect(params: SearchParams): string | null {
  const status = param(params, "status");
  if (!status) return null;
  const search = toSearchParams(params);
  search.delete("status");
  if (!search.has("f.status")) search.set("f.status", status);
  const query = search.toString();
  return query ? `/attendance/corrections?${query}` : "/attendance/corrections";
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
  const legacyRedirect = legacyCorrectionsRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const [t, tApprovals] = await Promise.all([
    getTranslations("attendance.correctionsPage"),
    getTranslations("approvals"),
  ]);
  const errorCode = param(params, "error") || null;
  const submitted = param(params, "submitted") === "1";
  const [employees, context] = await Promise.all([
    listAttendanceEmployees(actor),
    getOwnAttendanceContext(actor),
  ]);
  const employeeLabels = mapEmployeeLabels(employees);
  const employeeOptions = employees.map((employee) => ({
    value: employee.id,
    label: employee.label,
  }));
  const knownEmployeeIds = new Set(
    employeeOptions.map((option) => option.value),
  );
  for (const value of rawList(params["f.employee"])) {
    if (!knownEmployeeIds.has(value)) {
      knownEmployeeIds.add(value);
      employeeOptions.push({ value, label: value });
    }
  }
  const canAdmin = can(actor, "hris.attendance.correction.admin");
  const canDecide = can(actor, "hris.attendance.correction.approve");
  const columns: DataTableColumn<AttendanceCorrectionView>[] = [
    {
      key: "employee",
      header: t("columns.employee"),
      type: "reference",
      sortKey: "employee",
      filter:
        employeeOptions.length > 0
          ? { kind: "reference", options: employeeOptions }
          : false,
      render: (correction) => employeeLabels.get(correction.employeeId) ?? "—",
    },
    {
      key: "workDate",
      header: t("columns.workDate"),
      type: "date",
      sortKey: "workDate",
      render: (correction) => correction.workDate,
    },
    {
      key: "type",
      header: t("columns.type"),
      type: "enum",
      sortKey: "type",
      filter: {
        kind: "enum",
        options: CORRECTION_TYPE_VALUES.map((value) => ({
          value,
          label: tApprovals(`correctionTypes.${value}` as never),
        })),
      },
      render: (correction) => (
        <span className="text-sm">
          {isCorrectionType(correction.correctionType)
            ? tApprovals(
                `correctionTypes.${correction.correctionType}` as never,
              )
            : correction.correctionType}
        </span>
      ),
    },
    {
      key: "status",
      header: t("columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: CORRECTION_STATUS_VALUES.map((value) => ({
          value,
          label: tApprovals(`correctionStatuses.${value}` as never),
        })),
      },
      render: (correction) => (
        <Badge variant="secondary">
          {isCorrectionStatus(correction.status)
            ? tApprovals(`correctionStatuses.${correction.status}` as never)
            : correction.status}
        </Badge>
      ),
    },
    {
      key: "reason",
      header: t("columns.reason"),
      type: "longText",
      sortKey: null,
      render: (correction) => (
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
      ),
    },
    ...(canDecide
      ? [
          {
            key: "actions",
            header: t("columns.actions"),
            type: "actions" as const,
            sortKey: null,
            filter: false as const,
            render: (correction: AttendanceCorrectionView) =>
              correction.status === "PENDING" ? (
                <Link
                  href={`/corrections/${correction.id}/decision` as Route}
                  className="text-sm underline-offset-4 hover:underline"
                >
                  {t("decide")}
                </Link>
              ) : (
                "—"
              ),
          },
        ]
      : []),
  ];
  const tableQuery = parseTableQuery(params, columns);
  const employeeIds = getTableListFilter(tableQuery, "employee");
  const workDate = getTableDateRangeFilter(tableQuery, "workDate");
  const correctionTypes = getTableListFilter(tableQuery, "type");
  const statuses = getTableListFilter(tableQuery, "status");
  const reason = getTableTextFilter(tableQuery, "reason");
  const filters: AttendanceCorrectionFilter = {
    ...(employeeIds.length > 0 ? { employeeIds } : {}),
    ...(workDate?.from ? { from: workDate.from } : {}),
    ...(workDate?.to ? { to: workDate.to } : {}),
    ...(correctionTypes.length > 0
      ? {
          correctionTypes:
            correctionTypes as AttendanceCorrectionFilter["correctionTypes"],
        }
      : {}),
    ...(statuses.length > 0
      ? { statuses: statuses as AttendanceCorrectionFilter["statuses"] }
      : {}),
    ...(reason ? { reason } : {}),
    ...(tableQuery.sort
      ? { sort: `${tableQuery.sort.key}:${tableQuery.sort.direction}` }
      : {}),
  };
  let rows: Awaited<ReturnType<typeof listAttendanceCorrections>> = {
    data: [],
    nextCursor: null,
  };
  try {
    rows = await listAttendanceCorrections(actor, filters);
  } catch (error) {
    if (error instanceof DomainError) {
      redirect(
        `/attendance/corrections?error=${encodeURIComponent(error.code)}`,
      );
    }
    throw error;
  }
  const photoMaxMb = context
    ? await resolveCorrectionPhotoMaxMb(actor, context.companyId)
    : 10;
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
          <DataTable
            columns={columns}
            rows={rows.data}
            rowKey={(correction) => correction.id}
            query={tableQuery}
            label={t("listTitle")}
            resultCount={rows.data.length}
            emptyState={t("empty")}
          />
        </CardContent>
      </Card>
    </div>
  );
}
