import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { ProfileDocumentsTab } from "@/components/people/profile-documents-tab";
import { ProfileField } from "@/components/people/profile-field";
import { ProfilePhotoCard } from "@/components/people/profile-photo-card";
import { SelfProfileForm } from "@/components/people/self-profile-form";
import { ProfileForm } from "@/components/settings/profile-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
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
import { requireSession } from "@/lib/identity/session";
import { getConfig } from "@/lib/platform/config";
import {
  EMPLOYMENT_STATUS_VALUES,
  resolveSelfServiceFields,
} from "@/lib/people/employee-schemas";
import { getSelfProfileSummary } from "@/lib/people/ui-queries";
import {
  listOwnDocumentTypeOptions,
  listOwnEmployeeDocuments,
} from "@/lib/people/ui-record-queries";
import {
  employeeProfileFormDefaults,
  formatDetailValue,
  GENDER_VALUES,
  maskedFieldLabelKey,
} from "@/lib/people/ui-helpers";
import { profilePhotoUrl } from "@/lib/people/profile-photo-url";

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

export default async function SelfProfilePage() {
  const [actor, session] = await Promise.all([
    requireActor(),
    requireSession(),
  ]);
  const canSelfRead = can(actor, "hris.self.read");
  const summary = canSelfRead ? await getSelfProfileSummary(actor) : null;
  const [t, tFields, tStatuses, tGenders, locale] = await Promise.all([
    getTranslations("me.profile"),
    getTranslations("people.fields"),
    getTranslations("people.statuses"),
    getTranslations("people.genders"),
    getLocale(),
  ]);
  const accountForm = (
    <ProfileForm
      user={{
        name: session.user.name,
        email: session.user.email,
        phoneNumber: session.user.phoneNumber,
        jobTitle: session.user.jobTitle,
      }}
    />
  );

  if (!canSelfRead) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("title")} description={t("description")} />
        {accountForm}
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("title")} description={t("description")} />
        {accountForm}
        <Card>
          <CardContent className="p-6">
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("noEmployeeTitle")}</EmptyTitle>
                <EmptyDescription>{t("noEmployeeHelper")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      </div>
    );
  }

  const canEdit = can(actor, "hris.self.update");
  const configured = canEdit
    ? await getConfig<unknown>(
        actor.tenantId,
        summary.companyId,
        "EMPLOYMENT",
        "self_service_fields",
      )
    : null;
  const allowedFields = canEdit ? resolveSelfServiceFields(configured) : [];
  const maskedFields = summary.maskedFields;
  const fieldsText = tFields as unknown as (key: string) => string;
  const maskedFieldLabels = maskedFields
    .map((field) => {
      const key = maskedFieldLabelKey(field);
      return key ? fieldsText(key) : field;
    })
    .join(", ");
  const statusText = tStatuses as unknown as (key: string) => string;
  const genderText = tGenders as unknown as (key: string) => string;
  const rawStatus = summary.status ?? "";
  const statusLabel =
    rawStatus &&
    (EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(rawStatus)
      ? statusText(rawStatus)
      : formatDetailValue(rawStatus);
  const rawGender =
    typeof summary.person.gender === "string" ? summary.person.gender : "";
  const genderLabel =
    rawGender && (GENDER_VALUES as readonly string[]).includes(rawGender)
      ? genderText(rawGender)
      : rawGender;
  const photoUrl = profilePhotoUrl(
    summary.employeeId,
    typeof summary.person.photoDocumentId === "string"
      ? summary.person.photoDocumentId
      : null,
  );
  const photoAllowed = canEdit && allowedFields.includes("photoDocumentId");
  const [ownDocuments, ownDocumentTypes] = await Promise.all([
    listOwnEmployeeDocuments(actor),
    listOwnDocumentTypeOptions(actor),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <ProfilePhotoCard
        key={`${summary.employeeId}:${photoUrl ?? "none"}`}
        employeeId={summary.employeeId}
        name={
          typeof summary.person.legalName === "string"
            ? summary.person.legalName
            : "Employee"
        }
        photoUrl={photoUrl}
        canEdit={photoAllowed}
      />
      {accountForm}
      {maskedFields.length > 0 ? (
        <Alert>
          <AlertDescription>
            {t("maskedHint", { fields: maskedFieldLabels })}
          </AlertDescription>
        </Alert>
      ) : null}
      <Card size="sm">
        <CardHeader>
          <CardTitle>{t("summaryTitle")}</CardTitle>
          <CardDescription>{t("summaryDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            <ProfileField
              label={tFields("legalName")}
              field="legalName"
              value={summary.person.legalName}
              maskedFields={maskedFields}
            />
            <ProfileField
              label={tFields("employeeCode")}
              field="employeeCode"
              value={summary.employeeCode}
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
              value={summary.orgUnitName}
              maskedFields={maskedFields}
            />
            <ProfileField
              label={tFields("position")}
              field="positionId"
              value={summary.positionTitle}
              maskedFields={maskedFields}
            />
            <ProfileField
              label={tFields("employmentType")}
              field="employmentTypeId"
              value={summary.employmentTypeName}
              maskedFields={maskedFields}
            />
            <ProfileField
              label={tFields("gender")}
              field="gender"
              value={genderLabel}
              maskedFields={maskedFields}
            />
            <ProfileField
              label={tFields("startDate")}
              field="startDate"
              value={formatDateLabel(summary.startDate, locale)}
              maskedFields={maskedFields}
            />
            <ProfileField
              label={tFields("endDate")}
              field="endDate"
              value={formatDateLabel(summary.endDate, locale)}
              maskedFields={maskedFields}
            />
          </dl>
        </CardContent>
      </Card>
      <ProfileDocumentsTab
        key={`${summary.employeeId}:documents`}
        employeeId={summary.employeeId}
        documents={ownDocuments}
        documentTypes={ownDocumentTypes}
        locale={locale}
        canUpload={canEdit}
        selfService
      />
      {canEdit ? (
        <SelfProfileForm
          initialValues={employeeProfileFormDefaults(summary.person)}
          allowedFields={allowedFields}
        />
      ) : (
        <Alert>
          <AlertDescription>{t("readOnlyNotice")}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
