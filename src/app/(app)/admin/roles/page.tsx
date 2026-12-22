import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { prisma } from "@/lib/db/prisma";
import { requireActor } from "@/lib/identity/actor";
import { hasPermission } from "@/lib/identity/actor-core";

export default async function RolesPage() {
  const actor = await requireActor();
  if (!hasPermission(actor, "hris.identity.role.read")) {
    redirect("/403");
  }
  const t = await getTranslations("roles");
  const roles = await prisma.role.findMany({
    where: {
      OR: [{ tenantId: null }, { tenantId: actor.tenantId || undefined }],
    },
    include: {
      permissions: { include: { permission: true } },
      _count: { select: { userRoles: true } },
    },
    orderBy: { code: "asc" },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("columns.name")}</TableHead>
              <TableHead>{t("columns.description")}</TableHead>
              <TableHead>{t("columns.permissions")}</TableHead>
              <TableHead>{t("columns.users")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((role) => (
              <TableRow key={role.id}>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium">{role.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {role.code} · {role.kind}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="max-w-xs text-sm text-muted-foreground">
                  {role.description ?? "—"}
                </TableCell>
                <TableCell>
                  <span className="text-sm tabular-nums">
                    {role.permissions.length}
                  </span>
                </TableCell>
                <TableCell className="tabular-nums">
                  {role._count.userRoles}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
