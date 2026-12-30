import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import {
  AccessScopeFormDialog,
  type EditableAccessScope,
} from "@/components/identity/access-scope-form-dialog";
import type {
  AccessScopeView,
  AccessUserView,
  CompanyOption,
  OrgUnitOption,
} from "@/components/identity/types";
import { Badge } from "@/components/ui/badge";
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
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listIdentityAccessScopes } from "@/lib/identity/queries";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";

function scopeStatus(
  effectiveFrom: string,
  effectiveTo: string | null,
  now: Date,
): "active" | "upcoming" | "expired" {
  const from = new Date(effectiveFrom);
  const to = effectiveTo ? new Date(effectiveTo) : null;
  if (from.getTime() > now.getTime()) return "upcoming";
  if (to && to.getTime() <= now.getTime()) return "expired";
  return "active";
}

export default async function AccessPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.identity.access.manage")) {
    redirect("/403");
  }
  const [{ users, companies, orgUnits }, t, tScopeTypes, tStatus, locale] =
    await Promise.all([
      listIdentityAccessScopes(actor),
      getTranslations("access"),
      getTranslations("enums.scopeTypes"),
      getTranslations("access.status"),
      getLocale(),
    ]);
  const userViews: AccessUserView[] = users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    accountType: user.accountType,
    status: user.status,
    tenantId: user.tenantId ?? "",
    scopes: user.accessScopes.map((scope) => ({
      id: scope.id,
      scopeType: scope.scopeType,
      companyId: scope.companyId,
      orgUnitId: scope.orgUnitId,
      companyLabel: scope.company
        ? `${scope.company.code} · ${scope.company.name}`
        : null,
      orgUnitLabel: scope.orgUnit
        ? `${scope.orgUnit.code} · ${scope.orgUnit.name}`
        : null,
      effectiveFrom: scope.effectiveFrom.toISOString(),
      effectiveTo: scope.effectiveTo?.toISOString() ?? null,
    })),
  }));
  const companyOptions: CompanyOption[] = companies.map((company) => ({
    id: company.id,
    code: company.code,
    name: company.name,
    tenantId: company.tenantId,
  }));
  const orgUnitOptions: OrgUnitOption[] = orgUnits.map((unit) => ({
    id: unit.id,
    code: unit.code,
    name: unit.name,
    companyId: unit.companyId,
    tenantId: unit.tenantId,
  }));
  const rows: { user: AccessUserView; scope: EditableAccessScope }[] =
    userViews.flatMap((user) =>
      user.scopes.map((scope) => ({
        user,
        scope: { ...scope, userId: user.id, userName: user.name },
      })),
    );
  const now = new Date();
  const dateFormatter = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { dateStyle: "medium", timeZone: APP_TIME_ZONE },
  );
  function targetLabel(scope: AccessScopeView) {
    const parts = [scope.orgUnitLabel, scope.companyLabel].filter(Boolean);
    return parts.length > 0 ? parts.join(" / ") : t("targetNone");
  }
  function statusBadge(status: "active" | "upcoming" | "expired") {
    if (status === "active") return "default" as const;
    if (status === "expired") return "secondary" as const;
    return "outline" as const;
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <AccessScopeFormDialog
            mode="create"
            users={userViews}
            companies={companyOptions}
            orgUnits={orgUnitOptions}
          />
        }
      />
      {rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.user")}</TableHead>
                <TableHead>{t("columns.scopeType")}</TableHead>
                <TableHead>{t("columns.target")}</TableHead>
                <TableHead>{t("columns.effectiveFrom")}</TableHead>
                <TableHead>{t("columns.effectiveTo")}</TableHead>
                <TableHead>{t("columns.status")}</TableHead>
                <TableHead className="text-right">
                  {t("columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ user, scope }) => {
                const status = scopeStatus(
                  scope.effectiveFrom,
                  scope.effectiveTo,
                  now,
                );
                return (
                  <TableRow key={scope.id}>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">{user.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {user.email}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {tScopeTypes(
                          scope.scopeType as Parameters<typeof tScopeTypes>[0],
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {targetLabel(scope)}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {dateFormatter.format(new Date(scope.effectiveFrom))}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {scope.effectiveTo
                        ? dateFormatter.format(new Date(scope.effectiveTo))
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusBadge(status)}>
                        {tStatus(status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <AccessScopeFormDialog
                        mode="edit"
                        scope={scope}
                        users={userViews}
                        companies={companyOptions}
                        orgUnits={orgUnitOptions}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
