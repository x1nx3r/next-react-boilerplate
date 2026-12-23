import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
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
import { listIdentityUsers } from "@/lib/identity/queries";
import { RefreshUsersButton } from "./refresh-button";

export default async function UsersPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.identity.user.read")) {
    redirect("/403");
  }
  const [t, tCommon] = await Promise.all([
    getTranslations("users"),
    getTranslations("common"),
  ]);
  const users = await listIdentityUsers(actor);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<RefreshUsersButton />}
      />
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("columns.name")}</TableHead>
              <TableHead>{t("columns.email")}</TableHead>
              <TableHead>{t("columns.role")}</TableHead>
              <TableHead>{tCommon("status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="font-medium">
                  <div className="flex flex-col gap-0.5">
                    <span>{user.name}</span>
                    {user.employee?.employeeCode ? (
                      <span className="text-xs font-normal text-muted-foreground">
                        {user.employee.employeeCode}
                      </span>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell>{user.email}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {user.userRoles.length === 0 ? (
                      <span className="text-sm text-muted-foreground">—</span>
                    ) : (
                      user.userRoles.map(({ role }) => (
                        <Badge key={role.id} variant="outline">
                          {role.code}
                        </Badge>
                      ))
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">{user.status}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
