import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { RoleDeleteButton } from "@/components/identity/role-delete-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getActorAccountType, listIdentityRoles } from "@/lib/identity/queries";
import { canEditSystemRolePermissions } from "@/lib/identity/system-roles";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;
type RoleRow = Awaited<ReturnType<typeof listIdentityRoles>>[number];

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.identity.role.read")) {
    redirect("/403");
  }
  const canManage = can(actor, "hris.identity.role.manage");
  const canReadPermissions = can(actor, "hris.identity.permission.read");
  const canWriteRoles = canManage && canReadPermissions;
  const [roles, actorAccountType, t, tKind] = await Promise.all([
    listIdentityRoles(actor),
    canWriteRoles ? getActorAccountType(actor) : Promise.resolve(null),
    getTranslations("roles"),
    getTranslations("roles.kind"),
  ]);
  const columns: DataTableColumn<RoleRow>[] = [
    {
      key: "name",
      header: t("columns.name"),
      type: "text",
      sortKey: "name",
      render: (role) => (
        <Link
          href={`/admin/roles/${role.id}` as Route}
          className="font-medium underline-offset-4 hover:underline"
        >
          {role.name}
        </Link>
      ),
    },
    {
      key: "code",
      header: t("columns.code"),
      type: "code",
      sortKey: "code",
      render: (role) => <span className="font-mono text-xs">{role.code}</span>,
    },
    {
      key: "kind",
      header: t("columns.kind"),
      type: "enum",
      sortKey: "kind",
      filter: {
        kind: "enum",
        options: [
          { value: "SYSTEM", label: tKind("SYSTEM") },
          { value: "TENANT", label: tKind("TENANT") },
        ],
      },
      render: (role) => (
        <Badge variant="outline">
          {tKind(role.kind === "SYSTEM" ? "SYSTEM" : "TENANT")}
        </Badge>
      ),
    },
    {
      key: "description",
      header: t("columns.description"),
      type: "longText",
      sortKey: null,
      className: "max-w-xs",
      render: (role) => (
        <span className="text-sm text-muted-foreground">
          {role.description ?? "—"}
        </span>
      ),
    },
    {
      key: "permissions",
      header: t("columns.permissions"),
      type: "number",
      sortKey: "permissions",
      align: "right",
      render: (role) => role.permissions.length,
    },
    {
      key: "users",
      header: t("columns.users"),
      type: "number",
      sortKey: "users",
      align: "right",
      render: (role) => role._count.userRoles,
    },
    {
      key: "actions",
      header: t("columns.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: (role) => {
        const tenantEditable =
          role.kind === "TENANT" && !role.isSystem && role.tenantId !== null;
        const systemEditable =
          canWriteRoles && canEditSystemRolePermissions(role, actorAccountType);
        const roleEditable = tenantEditable || systemEditable;
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href={`/admin/roles/${role.id}` as Route}>
                {t("detail.view")}
              </Link>
            </Button>
            {canWriteRoles && roleEditable ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/roles/${role.id}/edit` as Route}>
                  <Edit01Icon />
                  {t("detail.edit")}
                </Link>
              </Button>
            ) : null}
            {canManage && tenantEditable ? (
              <RoleDeleteButton
                role={{ id: role.id, name: role.name }}
                inUse={role._count.userRoles > 0}
              />
            ) : null}
          </div>
        );
      },
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const rows = filterAndSortTableRows(roles, {
    query: tableQuery,
    columns,
    getValue: (role, key) => {
      switch (key) {
        case "name":
          return role.name;
        case "code":
          return role.code;
        case "kind":
          return role.kind;
        case "description":
          return role.description ?? "";
        case "permissions":
          return role.permissions.length;
        case "users":
          return role._count.userRoles;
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
          canWriteRoles ? (
            <Button asChild size="sm">
              <Link href={"/admin/roles/new" as Route}>
                <PlusIcon />
                {t("formDialog.create")}
              </Link>
            </Button>
          ) : null
        }
      />
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(role) => role.id}
        rowHref={(role) => `/admin/roles/${role.id}`}
        query={tableQuery}
        label={t("title")}
        resultCount={rows.length}
        emptyState={t("empty")}
      />
    </div>
  );
}
