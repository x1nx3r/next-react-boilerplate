import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { RoleForm } from "@/components/identity/role-form";
import type { PermissionOption } from "@/components/identity/types";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listPermissionCatalog } from "@/lib/identity/queries";

export default async function NewRolePage() {
  const actor = await requireActor();
  if (
    !can(actor, "hris.identity.role.read") ||
    !can(actor, "hris.identity.role.manage") ||
    !can(actor, "hris.identity.permission.read")
  ) {
    redirect("/403");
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
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("formDialog.createTitle")}
        description={t("formDialog.createDescription")}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={"/admin/roles" as Route}>
              <ArrowLeftIcon />
              {tAll("back")}
            </Link>
          </Button>
        }
      />
      <RoleForm mode="create" permissions={permissions} />
    </div>
  );
}
