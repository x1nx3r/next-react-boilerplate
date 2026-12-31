import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { RoleForm } from "@/components/identity/role-form";
import type { PermissionOption } from "@/components/identity/types";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  getActorAccountType,
  getIdentityRole,
  listPermissionCatalog,
} from "@/lib/identity/queries";
import { canEditSystemRolePermissions } from "@/lib/identity/system-roles";

export default async function EditRolePage({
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
  if (!canManage || !canReadPermissions) {
    redirect(`/admin/roles/${role.id}` as Route);
  }
  const actorAccountType = await getActorAccountType(actor);
  const tenantEditable =
    role.kind === "TENANT" && !role.isSystem && role.tenantId !== null;
  const systemEditable = canEditSystemRolePermissions(role, actorAccountType);
  if (!tenantEditable && !systemEditable) {
    redirect(`/admin/roles/${role.id}` as Route);
  }
  const [catalog, t, tAll] = await Promise.all([
    listPermissionCatalog(actor),
    getTranslations("roles"),
    getTranslations("common"),
  ]);
  const permissions: PermissionOption[] = catalog.map((permission) => ({
    key: permission.key,
    module: permission.module,
    label: permission.label,
  }));
  const editingSystemRole = role.isSystem || role.kind === "SYSTEM";
  const permissionKeys = role.permissions.map((entry) => entry.permission.key);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={
          editingSystemRole
            ? t("formDialog.editSystemTitle")
            : t("formDialog.editTitle")
        }
        description={
          editingSystemRole
            ? t("formDialog.editSystemDescription")
            : t("formDialog.editDescription")
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/roles/${role.id}` as Route}>
              <ArrowLeftIcon />
              {tAll("back")}
            </Link>
          </Button>
        }
      />
      <RoleForm
        mode="edit"
        permissions={permissions}
        role={{
          id: role.id,
          code: role.code,
          name: role.name,
          description: role.description,
          permissionKeys,
          system: role.isSystem,
        }}
      />
    </div>
  );
}
