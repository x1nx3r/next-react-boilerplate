import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { RoleDeleteButton } from "@/components/identity/role-delete-button";
import { RoleFormDialog } from "@/components/identity/role-form-dialog";
import type { PermissionOption } from "@/components/identity/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  getActorAccountType,
  getIdentityRole,
  listPermissionCatalog,
} from "@/lib/identity/queries";
import { groupPermissionsByModule } from "@/lib/identity/schemas";
import {
  canEditSystemRolePermissions,
  isProtectedSystemRole,
} from "@/lib/identity/system-roles";

export default async function RoleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [actor, routeParams] = await Promise.all([requireActor(), params]);
  if (!can(actor, "hris.identity.role.read")) {
    redirect("/403");
  }
  const role = await getIdentityRole(actor, routeParams.id);
  if (!role) {
    notFound();
  }
  const canManage = can(actor, "hris.identity.role.manage");
  const canReadPermissions = can(actor, "hris.identity.permission.read");
  const actorAccountType = canManage ? await getActorAccountType(actor) : null;
  const tenantEditable =
    canManage &&
    canReadPermissions &&
    role.kind === "TENANT" &&
    !role.isSystem &&
    role.tenantId !== null;
  const systemEditable =
    canManage &&
    canReadPermissions &&
    canEditSystemRolePermissions(role, actorAccountType);
  const roleEditable = tenantEditable || systemEditable;
  const [catalog, tDetail, tKind] = await Promise.all([
    roleEditable ? listPermissionCatalog(actor) : Promise.resolve([]),
    getTranslations("roles.detail"),
    getTranslations("roles.kind"),
  ]);
  const permissionOptions: PermissionOption[] = catalog.map((permission) => ({
    key: permission.key,
    module: permission.module,
    label: permission.label,
  }));
  const permissionKeys = role.permissions.map((entry) => entry.permission.key);
  const grouped = groupPermissionsByModule(
    role.permissions.map((entry) => ({
      key: entry.permission.key,
      module: entry.permission.module,
      label: entry.permission.label,
    })),
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={role.name}
        description={role.description ?? role.code}
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href={"/admin/roles" as Route}>
                <ArrowLeftIcon />
                {tDetail("back")}
              </Link>
            </Button>
            {roleEditable ? (
              <RoleFormDialog
                mode="edit"
                permissions={permissionOptions}
                role={{
                  id: role.id,
                  code: role.code,
                  name: role.name,
                  description: role.description,
                  permissionKeys,
                  system: role.isSystem,
                }}
              />
            ) : null}
            {canManage && role.kind === "TENANT" && !role.isSystem ? (
              <RoleDeleteButton
                role={{ id: role.id, name: role.name }}
                inUse={role._count.userRoles > 0}
                redirectTo="/admin/roles"
              />
            ) : null}
          </>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>{role.name}</CardTitle>
          <CardDescription>{role.description ?? "—"}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {tDetail("code")}
            </span>
            <span className="font-mono text-sm">{role.code}</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {tDetail("kind")}
            </span>
            <div>
              <Badge variant="outline">
                {tKind(role.kind === "SYSTEM" ? "SYSTEM" : "TENANT")}
              </Badge>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {tDetail("permissions")}
            </span>
            <span className="text-sm tabular-nums">
              {tDetail("permissionsCount", {
                count: role.permissions.length,
              })}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {tDetail("assignments")}
            </span>
            <span className="text-sm tabular-nums">
              {tDetail("usersAssigned", { count: role._count.userRoles })}
            </span>
          </div>
        </CardContent>
        {role.isSystem ? (
          <CardFooter>
            <p className="text-sm text-muted-foreground">
              {isProtectedSystemRole(role)
                ? tDetail("systemProtected")
                : systemEditable
                  ? tDetail("systemEditable")
                  : tDetail("systemReadOnly")}
            </p>
          </CardFooter>
        ) : null}
      </Card>
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{tDetail("groupedByModule")}</h2>
        {grouped.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {tDetail("emptyPermissions")}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {grouped.map((group) => (
              <Card key={group.module}>
                <CardHeader>
                  <CardTitle className="font-mono text-xs font-medium tracking-wide uppercase">
                    {group.module}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {group.permissions.map((permission) => (
                    <div key={permission.key} className="flex flex-col gap-0.5">
                      <span className="font-mono text-xs">
                        {permission.key}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {permission.label}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
