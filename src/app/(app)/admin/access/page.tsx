import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import {
  AccessScopeDialogProvider,
  AccessScopeEditButton,
} from "@/components/identity/access-scope-dialog-provider";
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
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listIdentityAccessScopes } from "@/lib/identity/queries";
import { SCOPE_TYPES, type ScopeTypeValue } from "@/lib/identity/schemas";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;
type AccessRow = { user: AccessUserView; scope: EditableAccessScope };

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

export default async function AccessPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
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
  const rows: AccessRow[] = userViews.flatMap((user) =>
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
  const columns: DataTableColumn<AccessRow>[] = [
    {
      key: "user",
      header: t("columns.user"),
      type: "reference",
      sortKey: "userName",
      filter: {
        kind: "reference",
        options: userViews.map((user) => ({
          value: user.id,
          label: `${user.name} · ${user.email}`,
        })),
      },
      render: ({ user }) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">{user.name}</span>
          <span className="text-xs text-muted-foreground">{user.email}</span>
        </div>
      ),
    },
    {
      key: "scopeType",
      header: t("columns.scopeType"),
      type: "enum",
      sortKey: "scopeType",
      filter: {
        kind: "enum",
        options: SCOPE_TYPES.map((value: ScopeTypeValue) => ({
          value,
          label: tScopeTypes(value),
        })),
      },
      render: ({ scope }) => (
        <Badge variant="outline">
          {tScopeTypes(scope.scopeType as Parameters<typeof tScopeTypes>[0])}
        </Badge>
      ),
    },
    {
      key: "target",
      header: t("columns.target"),
      type: "text",
      sortKey: "target",
      render: ({ scope }) => (
        <span className="text-sm">{targetLabel(scope)}</span>
      ),
    },
    {
      key: "effectiveFrom",
      header: t("columns.effectiveFrom"),
      type: "date",
      sortKey: "effectiveFrom",
      render: ({ scope }) => (
        <span className="text-sm whitespace-nowrap">
          {dateFormatter.format(new Date(scope.effectiveFrom))}
        </span>
      ),
    },
    {
      key: "effectiveTo",
      header: t("columns.effectiveTo"),
      type: "date",
      sortKey: "effectiveTo",
      render: ({ scope }) => (
        <span className="text-sm whitespace-nowrap">
          {scope.effectiveTo
            ? dateFormatter.format(new Date(scope.effectiveTo))
            : "—"}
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
        options: (["active", "upcoming", "expired"] as const).map((value) => ({
          value,
          label: tStatus(value),
        })),
      },
      render: ({ scope }) => {
        const status = scopeStatus(scope.effectiveFrom, scope.effectiveTo, now);
        return <Badge variant={statusBadge(status)}>{tStatus(status)}</Badge>;
      },
    },
    {
      key: "actions",
      header: t("columns.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: ({ scope }) => <AccessScopeEditButton scope={scope} />,
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const visibleRows = filterAndSortTableRows(rows, {
    query: tableQuery,
    columns,
    getValue: (row, key) => {
      switch (key) {
        case "user":
          return row.user.id;
        case "userName":
          return row.user.name;
        case "scopeType":
          return row.scope.scopeType;
        case "target":
          return targetLabel(row.scope);
        case "effectiveFrom":
          return row.scope.effectiveFrom;
        case "effectiveTo":
          return row.scope.effectiveTo;
        case "status":
          return scopeStatus(
            row.scope.effectiveFrom,
            row.scope.effectiveTo,
            now,
          );
        default:
          return null;
      }
    },
  });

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
      <AccessScopeDialogProvider
        users={userViews}
        companies={companyOptions}
        orgUnits={orgUnitOptions}
      >
        <DataTable
          columns={columns}
          rows={visibleRows}
          rowKey={({ scope }) => scope.id}
          query={tableQuery}
          label={t("title")}
          resultCount={visibleRows.length}
          emptyState={t("empty")}
        />
      </AccessScopeDialogProvider>
    </div>
  );
}
