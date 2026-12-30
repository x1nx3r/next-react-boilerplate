import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { CreateUserDialog } from "@/components/identity/create-user-dialog";
import { StopImpersonationButton } from "@/components/identity/stop-impersonation-button";
import { UserFilters } from "@/components/identity/user-filters";
import { UserRowActions } from "@/components/identity/user-row-actions";
import type {
  ActiveImpersonationView,
  CompanyOption,
  EmployeeOption,
  RoleOption,
  UserRowView,
} from "@/components/identity/types";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import {
  listActiveImpersonations,
  listIdentityCompanies,
  listIdentityRoles,
  listIdentityUsers,
  listProvisionableEmployees,
  listRelinkableEmployees,
} from "@/lib/identity/queries";
import { normalizeUserListFilters } from "@/lib/identity/schemas";
import { requireSession } from "@/lib/identity/session";
import { RefreshUsersButton } from "./refresh-button";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, session, params] = await Promise.all([
    requireActor(),
    requireSession(),
    searchParams,
  ]);
  if (!can(actor, "hris.identity.user.read")) {
    redirect("/403");
  }
  const filters = normalizeUserListFilters({
    search: firstParam(params.search),
    status: firstParam(params.status),
    accountType: firstParam(params.accountType),
  });
  const canManageUser = can(actor, "hris.identity.user.manage");
  const canManageRole = can(actor, "hris.identity.role.manage");
  const actorIsAdminAccount =
    session.user.accountType === "PLATFORM_ADMIN" ||
    session.user.accountType === "TENANT_ADMIN";
  const canImpersonate =
    actorIsAdminAccount && can(actor, "hris.identity.impersonate");
  const canReadRoles = can(actor, "hris.identity.role.read");
  const canManageMfa = can(actor, "hris.identity.mfa.admin");
  const canManageLink = can(actor, "hris.identity.link.manage");

  const [
    users,
    roles,
    companies,
    employees,
    activeImpersonations,
    t,
    tCommon,
    tStatuses,
    tAccountTypes,
    tImpersonation,
    tModes,
    tRoles,
    locale,
  ] = await Promise.all([
    listIdentityUsers(actor, filters),
    canReadRoles ? listIdentityRoles(actor) : Promise.resolve([]),
    canManageUser || canManageRole
      ? listIdentityCompanies(actor)
      : Promise.resolve([]),
    canManageLink
      ? listRelinkableEmployees(actor)
      : canManageUser
        ? listProvisionableEmployees(actor)
        : Promise.resolve([]),
    canImpersonate ? listActiveImpersonations(actor) : Promise.resolve([]),
    getTranslations("users"),
    getTranslations("common"),
    getTranslations("enums.userStatuses"),
    getTranslations("enums.accountTypes"),
    getTranslations("users.impersonation"),
    getTranslations("enums.impersonationModes"),
    getTranslations("users.roles"),
    getLocale(),
  ]);

  const homeTenantId = actor.tenantId;
  const roleOptions: RoleOption[] = roles.map((role) => ({
    id: role.id,
    code: role.code,
    name: role.name,
    kind: role.kind,
    isSystem: role.isSystem,
    tenantId: role.tenantId,
  }));
  const companyOptions: CompanyOption[] = companies.map((company) => ({
    id: company.id,
    code: company.code,
    name: company.name,
    tenantId: company.tenantId,
  }));
  const employeeOptions: EmployeeOption[] = employees.map((employee) => ({
    id: employee.id,
    name: employee.name,
    employeeCode: employee.employeeCode,
    email: employee.email,
    companyId: employee.companyId,
    tenantId: employee.tenantId,
  }));
  const now = new Date();
  const userRows: UserRowView[] = users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    accountType: user.accountType,
    status: user.status,
    jobTitle: user.jobTitle,
    tenantId: user.tenantId ?? "",
    roles: user.userRoles.map((assignment) => ({
      id: assignment.id,
      roleId: assignment.roleId,
      roleCode: assignment.role.code,
      roleName: assignment.role.name,
      companyId: assignment.companyId,
      effectiveFrom: assignment.effectiveFrom.toISOString(),
      effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
    })),
    employeeCode: user.employee?.employeeCode ?? null,
    employeeMasked:
      !!user.employee && user.employee.maskedFields.includes("employeeCode"),
    hasPassword: user.accounts.length > 0,
    hasActiveInvitation: user.userInvitations.length > 0,
  }));
  const impersonationRows: ActiveImpersonationView[] = activeImpersonations.map(
    (row) => ({
      id: row.id,
      actorName: row.actor.name,
      actorEmail: row.actor.email,
      targetName: row.target.name,
      targetEmail: row.target.email,
      mode: row.mode,
      startedAt: row.startedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    }),
  );
  const statusVariant = (status: string) => {
    if (status === "ACTIVE") return "default" as const;
    if (status === "SUSPENDED" || status === "REVOKED") {
      return "destructive" as const;
    }
    return "secondary" as const;
  };
  const dateFormatter = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { dateStyle: "medium", timeStyle: "short", timeZone: APP_TIME_ZONE },
  );
  function activeRoles(user: UserRowView) {
    return user.roles.filter((role) => {
      const from = new Date(role.effectiveFrom);
      const to = role.effectiveTo ? new Date(role.effectiveTo) : null;
      return (
        from.getTime() <= now.getTime() && (!to || to.getTime() > now.getTime())
      );
    });
  }
  const createDialog = canManageUser ? (
    <CreateUserDialog
      employees={employeeOptions}
      companies={companyOptions.filter(
        (company) => company.tenantId === homeTenantId,
      )}
      roles={roleOptions.filter(
        (role) => role.tenantId === null || role.tenantId === homeTenantId,
      )}
    />
  ) : null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <>
            {createDialog}
            <RefreshUsersButton />
          </>
        }
      />
      <UserFilters
        initial={{
          search: filters.search,
          status: filters.status ?? "",
          accountType: filters.accountType ?? "",
        }}
      />
      {impersonationRows.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{tImpersonation("activeTitle")}</CardTitle>
            <CardDescription>
              {tImpersonation("activeDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {impersonationRows.map((row) => (
              <div
                key={row.id}
                className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                  <span className="font-medium">
                    {row.actorName} → {row.targetName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {row.actorEmail} · {row.targetEmail}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {tImpersonation("modeLabel")}:{" "}
                    {tModes(
                      row.mode === "READ_WRITE" ? "READ_WRITE" : "READ_ONLY",
                    )}{" "}
                    · {tImpersonation("expiresAt")}:{" "}
                    {dateFormatter.format(new Date(row.expiresAt))}
                  </span>
                </div>
                <StopImpersonationButton sessionId={row.id} />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
      {userRows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>
              {canManageUser ? t("emptyHelper") : tCommon("noResults")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.email")}</TableHead>
                <TableHead>{t("columns.name")}</TableHead>
                <TableHead>{t("columns.accountType")}</TableHead>
                <TableHead>{t("columns.status")}</TableHead>
                <TableHead>{t("columns.roles")}</TableHead>
                <TableHead>{t("columns.employeeCode")}</TableHead>
                <TableHead className="text-right">
                  {t("columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {userRows.map((user) => {
                const roles = activeRoles(user);
                return (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.email}</TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span>{user.name}</span>
                        {user.jobTitle ? (
                          <span className="text-xs text-muted-foreground">
                            {user.jobTitle}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {tAccountTypes(
                          user.accountType as Parameters<
                            typeof tAccountTypes
                          >[0],
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(user.status)}>
                        {tStatuses(
                          user.status as Parameters<typeof tStatuses>[0],
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {roles.length === 0 ? (
                          <span className="text-sm text-muted-foreground">
                            —
                          </span>
                        ) : (
                          roles.map((role) => {
                            const startsOn = tRoles("startsOn", {
                              date: dateFormatter.format(
                                new Date(role.effectiveFrom),
                              ),
                            });
                            const endsOn = role.effectiveTo
                              ? tRoles("endsOn", {
                                  date: dateFormatter.format(
                                    new Date(role.effectiveTo),
                                  ),
                                })
                              : null;
                            return (
                              <Badge
                                key={role.id}
                                variant="secondary"
                                title={[role.roleName, startsOn, endsOn]
                                  .filter(Boolean)
                                  .join(" · ")}
                              >
                                {role.roleCode}
                              </Badge>
                            );
                          })
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {user.employeeMasked ? (
                        <span
                          className="cursor-help text-sm text-muted-foreground"
                          title={t("masked")}
                        >
                          ••••
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          {user.employeeCode ?? "—"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <UserRowActions
                        user={user}
                        roles={roleOptions}
                        companies={companyOptions}
                        employees={employeeOptions}
                        canManageUser={canManageUser}
                        canManageRole={canManageRole}
                        canImpersonate={canImpersonate}
                        canManageMfa={canManageMfa}
                        canManageLink={canManageLink}
                        isSelf={user.id === actor.userId}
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
