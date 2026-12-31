import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { PageHeader } from "@/components/common/page-header";
import { RoleDeleteButton } from "@/components/identity/role-delete-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { getActorAccountType, listIdentityRoles } from "@/lib/identity/queries";
import { canEditSystemRolePermissions } from "@/lib/identity/system-roles";

export default async function RolesPage() {
  const actor = await requireActor();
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
      {roles.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("description")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.name")}</TableHead>
                <TableHead>{t("columns.code")}</TableHead>
                <TableHead>{t("columns.kind")}</TableHead>
                <TableHead>{t("columns.description")}</TableHead>
                <TableHead>{t("columns.permissions")}</TableHead>
                <TableHead>{t("columns.users")}</TableHead>
                <TableHead className="text-right">
                  {t("columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((role) => {
                const tenantEditable =
                  role.kind === "TENANT" &&
                  !role.isSystem &&
                  role.tenantId !== null;
                const systemEditable =
                  canWriteRoles &&
                  canEditSystemRolePermissions(role, actorAccountType);
                const roleEditable = tenantEditable || systemEditable;
                return (
                  <ClickableTableRow
                    key={role.id}
                    href={`/admin/roles/${role.id}`}
                  >
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <Link
                          href={`/admin/roles/${role.id}` as Route}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {role.name}
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {role.code}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {tKind(role.kind === "SYSTEM" ? "SYSTEM" : "TENANT")}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-xs text-sm text-muted-foreground">
                      {role.description ?? "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {role.permissions.length}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {role._count.userRoles}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/admin/roles/${role.id}` as Route}>
                            {t("detail.view")}
                          </Link>
                        </Button>
                        {canWriteRoles && roleEditable ? (
                          <Button asChild variant="outline" size="sm">
                            <Link
                              href={`/admin/roles/${role.id}/edit` as Route}
                            >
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
                    </TableCell>
                  </ClickableTableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
