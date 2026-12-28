import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import {
  AttendancePolicyForm,
  LeavePolicyForm,
} from "@/components/attendance/policy-forms";
import {
  ATTENDANCE_POLICY_KEYS,
  LEAVE_POLICY_KEYS,
  attendancePolicyFieldsFromConfig,
  leavePolicyFieldsFromConfig,
  type AttendancePolicyFormValues,
  type AttendancePolicyKey,
  type LeavePolicyFormValues,
  type LeavePolicyKey,
} from "@/components/attendance/policy-settings";
import { listPolicyScopeCompanies } from "@/components/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";

type SearchParams = Record<string, string | string[] | undefined>;
type PolicyTab = "attendance" | "leave";

function firstParam(value: string | string[] | undefined): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  const trimmed = candidate?.trim();
  return trimmed ? trimmed : null;
}

export default async function AttendanceSettingsPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, query] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  const canAttendance =
    can(actor, "hris.config.manage") ||
    can(actor, "hris.attendance.policy.manage");
  const canLeave =
    can(actor, "hris.config.manage") || can(actor, "hris.leave.policy.manage");
  if (!canAttendance && !canLeave) {
    redirect("/403");
  }
  const requestedTab = firstParam(query.tab);
  const tab: PolicyTab =
    requestedTab === "leave"
      ? "leave"
      : requestedTab === "attendance"
        ? "attendance"
        : canAttendance
          ? "attendance"
          : "leave";
  if (
    (tab === "attendance" && !canAttendance) ||
    (tab === "leave" && !canLeave)
  ) {
    redirect("/403");
  }
  const [t, companies] = await Promise.all([
    getTranslations("attendance.policy"),
    listPolicyScopeCompanies(actor),
  ]);
  const requestedCompanyId = firstParam(query.companyId);
  if (
    requestedCompanyId &&
    !companies.some((company) => company.id === requestedCompanyId)
  ) {
    redirect("/403");
  }
  const selectedCompanyId = requestedCompanyId;
  const effectiveFrom = new Date().toISOString().slice(0, 10);

  const tabHref = (value: PolicyTab, companyId: string | null): Route => {
    const search = new URLSearchParams();
    search.set("tab", value);
    if (companyId) search.set("companyId", companyId);
    return `/attendance/settings?${search.toString()}` as Route;
  };

  let content: React.ReactNode;
  if (tab === "attendance") {
    const entries = await Promise.all(
      ATTENDANCE_POLICY_KEYS.map(
        async (key) =>
          [
            key,
            await getConfig<unknown>(
              actor.tenantId,
              selectedCompanyId,
              "ATTENDANCE",
              key,
            ),
          ] as const,
      ),
    );
    const raw = Object.fromEntries(entries) as Partial<
      Record<AttendancePolicyKey, unknown>
    >;
    const defaultValues: AttendancePolicyFormValues = {
      ...attendancePolicyFieldsFromConfig(raw),
      companyId: selectedCompanyId,
      effectiveFrom,
      reason: "",
    };
    content = (
      <AttendancePolicyForm
        key={selectedCompanyId ?? "tenant"}
        defaultValues={defaultValues}
      />
    );
  } else {
    const entries = await Promise.all(
      LEAVE_POLICY_KEYS.map(
        async (key) =>
          [
            key,
            await getConfig<unknown>(
              actor.tenantId,
              selectedCompanyId,
              "LEAVE",
              key,
            ),
          ] as const,
      ),
    );
    const raw = Object.fromEntries(entries) as Partial<
      Record<LeavePolicyKey, unknown>
    >;
    const defaultValues: LeavePolicyFormValues = {
      ...leavePolicyFieldsFromConfig(raw),
      companyId: selectedCompanyId,
      effectiveFrom,
      reason: "",
    };
    content = (
      <LeavePolicyForm
        key={selectedCompanyId ?? "tenant"}
        defaultValues={defaultValues}
      />
    );
  }

  const policyTabs: Array<{ value: PolicyTab; label: string; href: string }> = [
    ...(canAttendance
      ? [
          {
            value: "attendance" as const,
            label: t("tabs.attendance"),
            href: tabHref("attendance", selectedCompanyId),
          },
        ]
      : []),
    ...(canLeave
      ? [
          {
            value: "leave" as const,
            label: t("tabs.leave"),
            href: tabHref("leave", selectedCompanyId),
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <RouteTabs tab={tab} tabs={policyTabs} />
      {companies.length > 0 ? (
        <div className="flex flex-col gap-2">
          <RouteTabs
            tab={selectedCompanyId ?? "tenant"}
            ariaLabel={t("scope.label")}
            tabs={[
              {
                value: "tenant",
                label: t("scope.tenant"),
                href: tabHref(tab, null),
              },
              ...companies.map((company) => ({
                value: company.id,
                label: `${company.code} — ${company.name}`,
                href: tabHref(tab, company.id),
              })),
            ]}
          />
          <p className="text-sm text-muted-foreground">{t("scope.hint")}</p>
        </div>
      ) : null}
      {content}
    </div>
  );
}
