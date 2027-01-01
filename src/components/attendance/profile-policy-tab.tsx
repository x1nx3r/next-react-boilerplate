import { getTranslations } from "next-intl/server";

type PolicyTranslate = (
  key: string,
  values?: Record<string, string | number>,
) => string;
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  EmployeeLeaveQuotaOverrideView,
  EmployeeWfhPolicySnapshot,
} from "@/lib/attendance/employee-policies";
import type { TableRawSearchParams } from "@/lib/table/query";
import { EmployeeLeaveQuotaPanel } from "./employee-leave-quota-panel";
import { EmployeeWfhPolicyDialog } from "./employee-wfh-policy-dialog";

export type ProfilePolicyLeaveType = {
  id: string;
  code: string;
  name: string;
  annualQuota: number | null;
};

function optionLabel(value: boolean | null, t: PolicyTranslate): string {
  if (value === null) return t("options.inherit");
  return value ? t("options.allowed") : t("options.notAllowed");
}

function periodLabel(
  value: "MONTHLY" | "WEEKLY" | null,
  t: PolicyTranslate,
): string {
  if (value === null) return t("options.inherit");
  return t(`periods.${value}`);
}

function quotaSummary(
  enabled: boolean,
  period: "MONTHLY" | "WEEKLY",
  days: number,
  t: PolicyTranslate,
): string {
  return t("wfh.effectiveSummary", {
    access: optionLabel(enabled, t),
    period: periodLabel(period, t),
    days: days > 0 ? days : t("wfh.unlimited"),
  });
}

export async function ProfilePolicyTab({
  employeeId,
  canManageWfh,
  wfhSnapshot,
  canManageLeave,
  leaveTypes,
  overrides,
  currentYear,
  tableParams = {},
}: {
  employeeId: string;
  canManageWfh: boolean;
  wfhSnapshot: EmployeeWfhPolicySnapshot | null;
  canManageLeave: boolean;
  leaveTypes: readonly ProfilePolicyLeaveType[];
  overrides: readonly EmployeeLeaveQuotaOverrideView[];
  currentYear: number;
  tableParams?: TableRawSearchParams;
}) {
  const t = (await getTranslations(
    "attendance.employeePolicy",
  )) as unknown as PolicyTranslate;
  return (
    <div className="flex flex-col gap-4">
      {canManageWfh && wfhSnapshot ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle>{t("wfh.cardTitle")}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {t("wfh.cardDescription")}
              </p>
            </div>
            <EmployeeWfhPolicyDialog
              employeeId={employeeId}
              today={wfhSnapshot.today}
            />
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/20 p-3 text-sm">
              <span className="font-medium">{t("wfh.effectiveLabel")}</span>
              <span>
                {quotaSummary(
                  wfhSnapshot.effective.enabled,
                  wfhSnapshot.effective.quotaPeriod,
                  wfhSnapshot.effective.quotaDays,
                  t,
                )}
              </span>
              <Badge
                variant={
                  wfhSnapshot.effective.source === "EMPLOYEE"
                    ? "default"
                    : "secondary"
                }
              >
                {wfhSnapshot.effective.source === "EMPLOYEE"
                  ? t("wfh.sourceEmployee")
                  : t("wfh.sourcePolicy")}
              </Badge>
            </div>
            {wfhSnapshot.history.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {t("wfh.historyTitle")}
                </p>
                <ul className="flex flex-col divide-y divide-border rounded-lg border border-border text-sm">
                  {wfhSnapshot.history.slice(0, 10).map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="flex flex-col gap-1">
                        <span className="font-medium tabular-nums">
                          {t("wfh.historyEffective", {
                            date: row.effectiveFrom,
                          })}
                        </span>
                        <span className="text-muted-foreground">
                          {t("wfh.historyValues", {
                            access: optionLabel(row.wfhEnabled, t),
                            period: periodLabel(row.quotaPeriod, t),
                            days:
                              row.quotaDays === null
                                ? t("options.inherit")
                                : row.quotaDays > 0
                                  ? row.quotaDays
                                  : t("wfh.unlimited"),
                          })}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {row.reason}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("wfh.empty")}</p>
            )}
          </CardContent>
        </Card>
      ) : null}
      {canManageLeave ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("leave.cardTitle")}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {t("leave.cardDescription")}
            </p>
          </CardHeader>
          <CardContent>
            <EmployeeLeaveQuotaPanel
              employeeId={employeeId}
              leaveTypes={leaveTypes}
              overrides={overrides}
              currentYear={currentYear}
              tableParams={tableParams}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
