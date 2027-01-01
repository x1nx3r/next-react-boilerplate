import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowLeftIcon as ArrowLeft,
  Coins01Icon as CompensationIcon,
  Edit02Icon as Edit,
} from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { EmployeeAttendanceTab } from "@/components/attendance/employee-attendance-tab";
import { LeaveBalanceDialog } from "@/components/attendance/leave-balance-dialog";
import { ProfilePolicyTab } from "@/components/attendance/profile-policy-tab";
import { EmployeeInvitationButton } from "@/components/identity/employee-invitation-button";
import { ProfileDocumentsTab } from "@/components/people/profile-documents-tab";
import { ProfileField } from "@/components/people/profile-field";
import { ProfilePhotoCard } from "@/components/people/profile-photo-card";
import { ProfileOnboardingTab } from "@/components/people/profile-onboarding-tab";
import { ProfileTimelineTab } from "@/components/people/profile-timeline-tab";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireActor } from "@/lib/identity/actor";
import { can, PermissionError } from "@/lib/identity/authorize";
import { getEmployeeInvitationTarget } from "@/lib/identity/queries";
import { resolveActorEmployeeId } from "@/lib/identity/scope";
import {
  getEmployeeWfhPolicySnapshot,
  listEmployeeLeaveQuotaOverrides,
} from "@/lib/attendance/employee-policies";
import { toLeaveNumber } from "@/lib/attendance/leave-calc";
import { listLeaveTypes } from "@/lib/attendance/leave-types";
import { listOnboardingTasks } from "@/lib/onboarding/tasks";
import { EMPLOYMENT_STATUS_VALUES } from "@/lib/people/employee-schemas";
import {
  getEmployee,
  type EmployeeDetail,
} from "@/lib/people/employee-queries";
import { getEmployeeTimeline } from "@/lib/people/employment-event-queries";
import { listMasterValues } from "@/lib/people/org-queries";
import {
  getOnboardingActivationGateInfo,
  listDocumentTypeOptions,
  listEmployeeDocuments,
  listEmploymentEventOptions,
} from "@/lib/people/ui-record-queries";
import { DomainError } from "@/lib/platform/errors";
import {
  displayFieldValue,
  formatDetailValue,
  GENDER_VALUES,
  isMaskedField,
  MASKED_PLACEHOLDER,
  maskedFieldLabelKey,
} from "@/lib/people/ui-helpers";
import { profilePhotoUrl } from "@/lib/people/profile-photo-url";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;
const TAB_VALUES = new Set([
  "profile",
  "timeline",
  "documents",
  "onboarding",
  "attendance",
  "attendance-leave",
]);

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

function formatDateLabel(value: unknown, locale: string): string {
  if (value === null || value === undefined || value === "") return "—";
  const date =
    value instanceof Date
      ? value
      : typeof value === "string"
        ? new Date(value)
        : null;
  if (!date || Number.isNaN(date.getTime())) {
    return formatDetailValue(value);
  }
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

async function withAccess<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof PermissionError) {
      redirect("/403");
    }
    if (error instanceof DomainError) {
      if (error.code === "NOT_FOUND") notFound();
      if (
        error.code === "FORBIDDEN_SCOPE" ||
        error.code === "TENANT_SCOPE_VIOLATION"
      ) {
        redirect("/403");
      }
    }
    throw error;
  }
}

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [actor, routeParams, search] = await Promise.all([
    requireActor(),
    params,
    searchParams,
  ]);
  if (!can(actor, "hris.employee.read")) {
    redirect("/403");
  }
  const rawTab = firstParam(search.tab);
  const rawMonth = firstParam(search.month);
  const rawDate = firstParam(search.date);
  const initialTab = TAB_VALUES.has(rawTab) ? rawTab : "profile";
  let detail: EmployeeDetail;
  try {
    detail = await getEmployee(actor, routeParams.id);
  } catch (error) {
    if (error instanceof PermissionError) {
      redirect("/403");
    }
    if (error instanceof DomainError) {
      if (error.code === "NOT_FOUND") notFound();
      if (
        error.code === "FORBIDDEN_SCOPE" ||
        error.code === "TENANT_SCOPE_VIOLATION"
      ) {
        redirect("/403");
      }
    }
    throw error;
  }
  const [canTimeline, canReadDocuments, canReadOnboarding, actorEmployeeId] =
    await Promise.all([
      Promise.resolve(can(actor, "hris.timeline.read")),
      Promise.resolve(can(actor, "hris.document.read")),
      Promise.resolve(can(actor, "hris.onboarding.read")),
      resolveActorEmployeeId(actor),
    ]);
  const isSelf = actorEmployeeId === detail.employeeId;
  const canOnboarding = canReadOnboarding || isSelf;
  const canViewAttendance = can(actor, "hris.attendance.read");
  const canManageWfhPolicy =
    can(actor, "hris.config.manage") ||
    can(actor, "hris.attendance.policy.manage");
  const canManageLeavePolicy =
    can(actor, "hris.leave.policy.manage") ||
    can(actor, "hris.leave.balance.adjust");
  const canViewPolicyTab = canManageWfhPolicy || canManageLeavePolicy;
  if (
    (initialTab === "timeline" && !canTimeline) ||
    (initialTab === "documents" && !canReadDocuments) ||
    (initialTab === "onboarding" && !canOnboarding) ||
    (initialTab === "attendance" && !canViewAttendance) ||
    (initialTab === "attendance-leave" && !canViewPolicyTab)
  ) {
    redirect("/403");
  }
  const canUpdate = can(actor, "hris.employee.update");
  const canCreateEvent = can(actor, "hris.event.create");
  const canUploadDocuments = can(actor, "hris.document.upload");
  const canReadCompensation = can(actor, "hris.payroll.compensation.read");
  const canAdjustLeaveBalance = can(actor, "hris.leave.balance.adjust");
  const canManageOnboarding = can(actor, "hris.onboarding.manage");
  const canWaiveOnboarding = can(actor, "hris.onboarding.waive");
  const canSelfUpdate = can(actor, "hris.self.update");
  const canInviteAccount = can(actor, "hris.identity.user.manage");
  const linkedAccount = canInviteAccount
    ? await withAccess(getEmployeeInvitationTarget(actor, detail.employeeId))
    : null;
  const invitableAccount =
    linkedAccount &&
    (linkedAccount.status === "ACTIVE" ||
      linkedAccount.status === "PENDING_ACTIVATION")
      ? linkedAccount
      : null;
  const [
    timelineEvents,
    documents,
    documentTypes,
    onboardingTasks,
    gateInfo,
    eventOptions,
    leaveTypes,
    wfhSnapshot,
    leaveQuotaOverrides,
  ] = await Promise.all([
    canTimeline
      ? withAccess(getEmployeeTimeline(actor, detail.employeeId))
      : Promise.resolve([]),
    canReadDocuments
      ? withAccess(listEmployeeDocuments(actor, detail.employeeId))
      : Promise.resolve([]),
    canUploadDocuments && canReadDocuments
      ? withAccess(listDocumentTypeOptions(actor))
      : Promise.resolve([]),
    canOnboarding
      ? withAccess(listOnboardingTasks(actor, detail.employeeId))
      : Promise.resolve([]),
    canOnboarding
      ? withAccess(getOnboardingActivationGateInfo(actor, detail.employeeId))
      : Promise.resolve({ enabled: false, employmentStatus: null }),
    canCreateEvent
      ? withAccess(listEmploymentEventOptions(actor, detail.employeeId))
      : Promise.resolve({
          positions: [],
          orgUnits: [],
          managers: [],
          companies: [],
          employmentTypes: [],
        }),
    canManageLeavePolicy
      ? listLeaveTypes(actor, { active: true, limit: 200 })
          .then((result) => result.data)
          .catch(() => [])
      : Promise.resolve([]),
    canManageWfhPolicy
      ? withAccess(getEmployeeWfhPolicySnapshot(actor, detail.employeeId))
      : Promise.resolve(null),
    canManageLeavePolicy
      ? withAccess(listEmployeeLeaveQuotaOverrides(actor, detail.employeeId))
      : Promise.resolve([]),
  ]);
  const leaveTypeOptions = leaveTypes.map((leaveType) => ({
    id: leaveType.id,
    label: `${leaveType.code} — ${leaveType.name}`,
  }));
  const policyLeaveTypes = leaveTypes
    .filter((leaveType) => leaveType.active)
    .map((leaveType) => ({
      id: leaveType.id,
      code: leaveType.code,
      name: leaveType.name,
      annualQuota:
        leaveType.annualQuota === null || leaveType.annualQuota === undefined
          ? null
          : toLeaveNumber(leaveType.annualQuota),
    }));
  const currentPolicyYear = new Date().getUTCFullYear();
  const documentOptions = documents.map((document) => ({
    id: document.id,
    label: `${document.title || document.documentTypeName} (${document.fileName ?? document.documentTypeCode})`,
  }));
  const eventOptionsWithDocuments = {
    ...eventOptions,
    documents: documentOptions,
    employeeOrgUnitId:
      typeof detail.employment?.orgUnitId === "string"
        ? detail.employment.orgUnitId
        : null,
  };
  const [tAll, tDetail, tFields, tStatuses, tGenders, locale, masters] =
    await Promise.all([
      getTranslations(),
      getTranslations("people.detail"),
      getTranslations("people.fields"),
      getTranslations("people.statuses"),
      getTranslations("people.genders"),
      getLocale(),
      can(actor, "hris.master.read")
        ? listMasterValues(actor, { type: "EMPLOYMENT_TYPE" })
        : Promise.resolve([]),
    ]);
  const statusText = tStatuses as unknown as (key: string) => string;
  const genderText = tGenders as unknown as (key: string) => string;
  const fieldsText = tFields as unknown as (key: string) => string;
  const detailText = tDetail as unknown as (key: string) => string;
  const allText = tAll as unknown as (key: string) => string;
  const reportingTypeLabel = (value: unknown) =>
    value === "PRIMARY" || value === "SECONDARY"
      ? detailText(`reporting.types.${value}`)
      : formatDetailValue(value);
  const person = detail.person;
  const employment = detail.employment ?? {};
  const orgUnit = detail.orgUnit ?? {};
  const position = detail.position ?? {};
  const maskedFields = detail.maskedFields;
  const maskedFieldLabels = maskedFields
    .map((field) => {
      const key = maskedFieldLabelKey(field);
      return key ? fieldsText(key) : field;
    })
    .join(", ");
  const legalName = displayFieldValue(
    person.legalName,
    maskedFields,
    "legalName",
  );
  const codeLabel = displayFieldValue(
    detail.employeeCode ?? null,
    maskedFields,
    "employeeCode",
  );
  const rawStatus =
    typeof detail.status === "string"
      ? detail.status
      : typeof employment.status === "string"
        ? employment.status
        : "";
  const statusLabel = isMaskedField(maskedFields, "status")
    ? MASKED_PLACEHOLDER
    : rawStatus &&
        (EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(rawStatus)
      ? statusText(rawStatus)
      : formatDetailValue(rawStatus);
  const rawGender = typeof person.gender === "string" ? person.gender : "";
  const genderLabel =
    rawGender && (GENDER_VALUES as readonly string[]).includes(rawGender)
      ? genderText(rawGender)
      : rawGender;
  const employmentTypeId =
    typeof employment.employmentTypeId === "string"
      ? employment.employmentTypeId
      : "";
  const employmentTypeLabel = employmentTypeId
    ? (masters.find((master) => master.id === employmentTypeId)?.name ?? null)
    : null;
  const orgUnitLabel = orgUnit.name
    ? `${String(orgUnit.code ?? "")} · ${String(orgUnit.name)}`.trim()
    : null;
  const positionLabel =
    typeof position.title === "string" ? position.title : null;
  const reportingLines = detail.reportingLines;
  const photoMasked = isMaskedField(maskedFields, "photoDocumentId");
  const photoUrl = photoMasked
    ? null
    : profilePhotoUrl(
        detail.employeeId,
        typeof person.photoDocumentId === "string"
          ? person.photoDocumentId
          : null,
      );
  type ReportingLineRow = {
    id: string;
    managerName: unknown;
    type: string;
    effectiveFrom: unknown;
    effectiveTo: unknown;
    note: unknown;
  };
  const reportingRows: ReportingLineRow[] = reportingLines.map(
    (line, index) => ({
      id: String(line.id ?? index),
      managerName: line.managerName,
      type: typeof line.type === "string" ? line.type : "",
      effectiveFrom: line.effectiveFrom ?? null,
      effectiveTo: line.effectiveTo ?? null,
      note: line.note ?? null,
    }),
  );
  const reportingColumns: DataTableColumn<ReportingLineRow>[] = [
    {
      key: "manager",
      header: tDetail("reporting.manager"),
      type: "text",
      sortKey: "manager",
      render: (row) => formatDetailValue(row.managerName),
    },
    {
      key: "type",
      header: tDetail("reporting.type"),
      type: "enum",
      sortKey: "type",
      filter: {
        kind: "enum",
        options: (["PRIMARY", "SECONDARY"] as const).map((value) => ({
          value,
          label: detailText(`reporting.types.${value}`),
        })),
      },
      render: (row) => reportingTypeLabel(row.type),
    },
    {
      key: "from",
      header: tDetail("reporting.from"),
      type: "date",
      sortKey: "effectiveFrom",
      render: (row) => formatDateLabel(row.effectiveFrom, locale),
    },
    {
      key: "to",
      header: tDetail("reporting.to"),
      type: "date",
      sortKey: "effectiveTo",
      render: (row) => formatDateLabel(row.effectiveTo, locale),
    },
    {
      key: "note",
      header: tDetail("reporting.note"),
      type: "longText",
      sortKey: null,
      render: (row) => formatDetailValue(row.note),
    },
  ];
  const reportingQuery = parseTableQuery(search, reportingColumns);
  const filteredReportingRows = filterAndSortTableRows(reportingRows, {
    query: reportingQuery,
    columns: reportingColumns,
    getValue: (row, key) => {
      switch (key) {
        case "manager":
          return row.managerName == null ? "" : String(row.managerName);
        case "type":
          return row.type;
        case "from":
        case "effectiveFrom":
          return row.effectiveFrom as string | Date | null;
        case "to":
        case "effectiveTo":
          return row.effectiveTo as string | Date | null;
        case "note":
          return row.note == null ? "" : String(row.note);
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={legalName}
        description={tDetail("headerMeta", {
          code: codeLabel,
          status: statusLabel,
        })}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={"/people" as Route}>
                <ArrowLeft />
                {tDetail("back")}
              </Link>
            </Button>
            {canAdjustLeaveBalance ? (
              <LeaveBalanceDialog
                employee={{
                  id: detail.employeeId,
                  label: legalName,
                }}
                leaveTypes={leaveTypeOptions}
              />
            ) : null}
            {canReadCompensation ? (
              <Button asChild variant="outline" size="sm">
                <Link
                  href={
                    `/payroll/compensations?employeeId=${encodeURIComponent(detail.employeeId)}` as Route
                  }
                >
                  <CompensationIcon />
                  {allText("nav.payrollCompensations")}
                </Link>
              </Button>
            ) : null}
            {invitableAccount && !isSelf ? (
              <EmployeeInvitationButton user={invitableAccount} />
            ) : null}
            {canUpdate ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/people/${detail.employeeId}/edit` as Route}>
                  <Edit />
                  {allText("common.edit")}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      {canInviteAccount && !isSelf && !linkedAccount ? (
        <Alert>
          <AlertDescription>{tDetail("accountPending")}</AlertDescription>
        </Alert>
      ) : null}
      {maskedFields.length > 0 ? (
        <Alert>
          <AlertDescription>
            {tDetail("maskedHint", { fields: maskedFieldLabels })}
          </AlertDescription>
        </Alert>
      ) : null}
      {!photoMasked ? (
        <ProfilePhotoCard
          key={`${detail.employeeId}:${photoUrl ?? "none"}`}
          employeeId={detail.employeeId}
          name={legalName}
          photoUrl={photoUrl}
          canEdit={canUpdate}
        />
      ) : null}
      <Tabs defaultValue={initialTab} className="gap-4">
        <TabsList>
          <TabsTrigger value="profile">{tDetail("tabs.profile")}</TabsTrigger>
          <TabsTrigger value="timeline">{tDetail("tabs.timeline")}</TabsTrigger>
          <TabsTrigger value="documents">
            {tDetail("tabs.documents")}
          </TabsTrigger>
          <TabsTrigger value="onboarding">
            {tDetail("tabs.onboarding")}
          </TabsTrigger>
          {canViewAttendance ? (
            <TabsTrigger value="attendance">
              {tDetail("tabs.attendance")}
            </TabsTrigger>
          ) : null}
          {canViewPolicyTab ? (
            <TabsTrigger value="attendance-leave">
              {tDetail("tabs.attendanceLeave")}
            </TabsTrigger>
          ) : null}
        </TabsList>
        <TabsContent value="profile" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{tDetail("sections.identity")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ProfileField
                  label={tFields("legalName")}
                  field="legalName"
                  value={person.legalName}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("preferredName")}
                  field="preferredName"
                  value={person.preferredName}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("dateOfBirth")}
                  field="dateOfBirth"
                  value={formatDateLabel(person.dateOfBirth, locale)}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("gender")}
                  field="gender"
                  value={genderLabel}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("religion")}
                  field="religion"
                  value={person.religion}
                  maskedFields={maskedFields}
                />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{tDetail("sections.contact")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ProfileField
                  label={tFields("personalEmail")}
                  field="personalEmail"
                  value={person.personalEmail}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("phone")}
                  field="phone"
                  value={person.phone}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("address")}
                  field="address"
                  value={person.address}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("maritalStatus")}
                  field="maritalStatus"
                  value={person.maritalStatus}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("dependents")}
                  field="dependents"
                  value={person.dependents}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("emergencyContact")}
                  field="emergencyContact"
                  value={person.emergencyContact}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("education")}
                  field="education"
                  value={person.education}
                  maskedFields={maskedFields}
                />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{tDetail("sections.statutory")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ProfileField
                  label={tFields("nik")}
                  field="nik"
                  value={person.nik}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("npwp")}
                  field="npwp"
                  value={person.npwp}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("bpjsKesehatanNo")}
                  field="bpjsKesehatanNo"
                  value={person.bpjsKesehatanNo}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("bpjsTkNo")}
                  field="bpjsTkNo"
                  value={person.bpjsTkNo}
                  maskedFields={maskedFields}
                />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{tDetail("sections.bank")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ProfileField
                  label={tFields("bankName")}
                  field="bankName"
                  value={person.bankName}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("bankAccountNumber")}
                  field="bankAccountNumber"
                  value={person.bankAccountNumber}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("bankAccountHolder")}
                  field="bankAccountHolder"
                  value={person.bankAccountHolder}
                  maskedFields={maskedFields}
                />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{tDetail("sections.employment")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ProfileField
                  label={tFields("employeeCode")}
                  field="employeeCode"
                  value={detail.employeeCode ?? null}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("status")}
                  field="status"
                  value={statusLabel}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("orgUnit")}
                  field="orgUnitId"
                  value={orgUnitLabel}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("position")}
                  field="positionId"
                  value={positionLabel}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("employmentType")}
                  field="employmentTypeId"
                  value={employmentTypeLabel}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("startDate")}
                  field="startDate"
                  value={formatDateLabel(employment.startDate, locale)}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("endDate")}
                  field="endDate"
                  value={formatDateLabel(employment.endDate, locale)}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("contractEndDate")}
                  field="contractEndDate"
                  value={formatDateLabel(employment.contractEndDate, locale)}
                  maskedFields={maskedFields}
                />
                <ProfileField
                  label={tFields("probationEndDate")}
                  field="probationEndDate"
                  value={formatDateLabel(employment.probationEndDate, locale)}
                  maskedFields={maskedFields}
                />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{tDetail("sections.reporting")}</CardTitle>
            </CardHeader>
            <CardContent>
              {reportingLines.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {tDetail("noReportingLines")}
                </p>
              ) : (
                <DataTable
                  columns={reportingColumns}
                  rows={filteredReportingRows}
                  rowKey={(row) => row.id}
                  query={reportingQuery}
                  label={tDetail("sections.reporting")}
                  resultCount={filteredReportingRows.length}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="timeline">
          {canTimeline ? (
            <ProfileTimelineTab
              employeeId={detail.employeeId}
              events={timelineEvents}
              locale={locale}
              canCreate={canCreateEvent}
              options={eventOptionsWithDocuments}
              tableParams={search}
            />
          ) : (
            <Card>
              <CardContent className="p-6">
                <Empty className="border border-dashed">
                  <EmptyHeader>
                    <EmptyTitle>{tDetail("noAccessTitle")}</EmptyTitle>
                    <EmptyDescription>
                      {tDetail("noAccessDescription")}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </CardContent>
            </Card>
          )}
        </TabsContent>
        <TabsContent value="documents">
          {canReadDocuments ? (
            <ProfileDocumentsTab
              employeeId={detail.employeeId}
              documents={documents}
              documentTypes={documentTypes}
              locale={locale}
              canUpload={canUploadDocuments}
              tableParams={search}
            />
          ) : (
            <Card>
              <CardContent className="p-6">
                <Empty className="border border-dashed">
                  <EmptyHeader>
                    <EmptyTitle>{tDetail("noAccessTitle")}</EmptyTitle>
                    <EmptyDescription>
                      {tDetail("noAccessDescription")}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </CardContent>
            </Card>
          )}
        </TabsContent>
        <TabsContent value="attendance">
          {canViewAttendance ? (
            <EmployeeAttendanceTab
              actor={actor}
              employeeId={detail.employeeId}
              rawMonth={rawMonth}
              rawDate={rawDate}
            />
          ) : null}
        </TabsContent>
        <TabsContent value="attendance-leave">
          {canViewPolicyTab ? (
            <ProfilePolicyTab
              employeeId={detail.employeeId}
              canManageWfh={canManageWfhPolicy}
              wfhSnapshot={wfhSnapshot}
              canManageLeave={canManageLeavePolicy}
              leaveTypes={policyLeaveTypes}
              overrides={leaveQuotaOverrides}
              currentYear={currentPolicyYear}
              tableParams={search}
            />
          ) : null}
        </TabsContent>
        <TabsContent value="onboarding">
          {canOnboarding ? (
            <ProfileOnboardingTab
              employeeId={detail.employeeId}
              tasks={onboardingTasks}
              documents={documentOptions}
              locale={locale}
              gateEnabled={gateInfo.enabled}
              employmentStatus={gateInfo.employmentStatus ?? ""}
              actorUserId={actor.userId}
              isSelf={isSelf}
              canManage={canManageOnboarding}
              canSelfUpdate={canSelfUpdate}
              canWaive={canWaiveOnboarding}
              tableParams={search}
            />
          ) : (
            <Card>
              <CardContent className="p-6">
                <Empty className="border border-dashed">
                  <EmptyHeader>
                    <EmptyTitle>{tDetail("noAccessTitle")}</EmptyTitle>
                    <EmptyDescription>
                      {tDetail("noAccessDescription")}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
