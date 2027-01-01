import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import { CreateUserDialog } from "@/components/identity/create-user-dialog";
import { StopImpersonationButton } from "@/components/identity/stop-impersonation-button";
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
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  listActiveImpersonations,
  listIdentityCompanies,
  listIdentityRoles,
  listIdentityUsers,
  listProvisionableEmployees,
  listRelinkableEmployees,
} from "@/lib/identity/queries";
import {
  encodeCursorHistory,
  parseCursorHistory,
  popCursorHistory,
  pushCursorHistory,
  ACCOUNT_TYPES,
  USER_STATUSES,
  normalizeUserListFilters,
} from "@/lib/identity/schemas";
import { requireSession } from "@/lib/identity/session";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import { DomainError } from "@/lib/platform/errors";
import type { DataTableColumn } from "@/lib/table/columns";
import { parseTablePageSize } from "@/lib/table/pagination";
import {
  getTableListFilter,
  getTableTextFilter,
  parseTableQuery,
  tableQueryParams,
  toSearchParams,
} from "@/lib/table/query";
import { RefreshUsersButton } from "./refresh-button";

type SearchParams = Record<string, string | string[] | undefined>;
const DEFAULT_PAGE_SIZE = 20;

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

function legacyUsersRedirect(params: SearchParams): string | null {
  const status = firstParam(params.status);
  const accountType = firstParam(params.accountType);
  if (!status && !accountType) return null;
  const search = toSearchParams(params);
  search.delete("status");
  search.delete("accountType");
  if (status && !search.has("f.status")) search.set("f.status", status);
  if (accountType && !search.has("f.accountType")) {
    search.set("f.accountType", accountType);
  }
  const query = search.toString();
  return query ? `/admin/users?${query}` : "/admin/users";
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
  const legacyRedirect = legacyUsersRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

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
    roles,
    t,
    tStatuses,
    tAccountTypes,
    tImpersonation,
    tModes,
    tRoles,
    tFilters,
    tCommon,
    locale,
  ] = await Promise.all([
    canReadRoles ? listIdentityRoles(actor) : Promise.resolve([]),
    getTranslations("users"),
    getTranslations("enums.userStatuses"),
    getTranslations("enums.accountTypes"),
    getTranslations("users.impersonation"),
    getTranslations("enums.impersonationModes"),
    getTranslations("users.roles"),
    getTranslations("users.filters"),
    getTranslations("common"),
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
  const now = new Date();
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
  const statusVariant = (status: string) => {
    if (status === "ACTIVE") return "default" as const;
    if (status === "SUSPENDED" || status === "REVOKED") {
      return "destructive" as const;
    }
    return "secondary" as const;
  };
  let companyOptions: CompanyOption[] = [];
  let employeeOptions: EmployeeOption[] = [];
  const columns: DataTableColumn<UserRowView>[] = [
    {
      key: "email",
      header: t("columns.email"),
      type: "text",
      sortKey: "email",
      render: (user) => <span className="font-medium">{user.email}</span>,
    },
    {
      key: "name",
      header: t("columns.name"),
      type: "text",
      sortKey: "name",
      render: (user) => (
        <div className="flex flex-col gap-0.5">
          <span>{user.name}</span>
          {user.jobTitle ? (
            <span className="text-xs text-muted-foreground">
              {user.jobTitle}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "accountType",
      header: t("columns.accountType"),
      type: "enum",
      sortKey: "accountType",
      filter: {
        kind: "enum",
        options: ACCOUNT_TYPES.map((value) => ({
          value,
          label: tAccountTypes(value),
        })),
      },
      render: (user) => (
        <Badge variant="outline">
          {tAccountTypes(
            user.accountType as Parameters<typeof tAccountTypes>[0],
          )}
        </Badge>
      ),
    },
    {
      key: "status",
      header: t("columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: USER_STATUSES.map((value) => ({
          value,
          label: tStatuses(value),
        })),
      },
      render: (user) => (
        <Badge variant={statusVariant(user.status)}>
          {tStatuses(user.status as Parameters<typeof tStatuses>[0])}
        </Badge>
      ),
    },
    {
      key: "roles",
      header: t("columns.roles"),
      type: "reference",
      sortKey: null,
      filter:
        canReadRoles && roleOptions.length > 0
          ? {
              kind: "reference",
              options: roleOptions.map((role) => ({
                value: role.id,
                label: `${role.code} · ${role.name}`,
              })),
            }
          : false,
      render: (user) => {
        const userRoles = activeRoles(user);
        return (
          <div className="flex flex-wrap gap-1">
            {userRoles.length === 0 ? (
              <span className="text-sm text-muted-foreground">—</span>
            ) : (
              userRoles.map((role) => {
                const startsOn = tRoles("startsOn", {
                  date: dateFormatter.format(new Date(role.effectiveFrom)),
                });
                const endsOn = role.effectiveTo
                  ? tRoles("endsOn", {
                      date: dateFormatter.format(new Date(role.effectiveTo)),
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
        );
      },
    },
    {
      key: "employeeCode",
      header: t("columns.employeeCode"),
      type: "code",
      sortKey: "employeeCode",
      masked: true,
      render: (user) =>
        user.employeeMasked ? (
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
        ),
    },
    {
      key: "actions",
      header: t("columns.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: (user) => (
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
      ),
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const search = firstParam(params.search);
  const pageSize = parseTablePageSize(params.pageSize, DEFAULT_PAGE_SIZE);
  const rawCursor = firstParam(params.cursor).slice(0, 64) || null;
  const history = parseCursorHistory(firstParam(params.history));
  const filters = normalizeUserListFilters({
    search,
    email: getTableTextFilter(tableQuery, "email"),
    name: getTableTextFilter(tableQuery, "name"),
    statuses: getTableListFilter(tableQuery, "status"),
    accountTypes: getTableListFilter(tableQuery, "accountType"),
    roleIds: getTableListFilter(tableQuery, "roles"),
    sort: tableQuery.sort
      ? `${tableQuery.sort.key}:${tableQuery.sort.direction}`
      : undefined,
    cursor: rawCursor ?? undefined,
    limit: pageSize,
  });
  const fetchUsers = (cursor?: string) =>
    listIdentityUsers(actor, {
      ...filters,
      ...(cursor ? { cursor } : { cursor: undefined }),
    });

  const [usersOutcome, companies, employees, activeImpersonations] =
    await Promise.all([
      fetchUsers(rawCursor ?? undefined)
        .then((value) => ({ ok: true as const, value }))
        .catch((error: unknown) => ({ ok: false as const, error })),
      canManageUser || canManageRole
        ? listIdentityCompanies(actor)
        : Promise.resolve([]),
      canManageLink
        ? listRelinkableEmployees(actor)
        : canManageUser
          ? listProvisionableEmployees(actor)
          : Promise.resolve([]),
      canImpersonate ? listActiveImpersonations(actor) : Promise.resolve([]),
    ]);
  let users: Awaited<ReturnType<typeof listIdentityUsers>>;
  let invalidCursor = false;
  if (usersOutcome.ok) {
    users = usersOutcome.value;
  } else if (
    rawCursor &&
    usersOutcome.error instanceof DomainError &&
    usersOutcome.error.code === "VALIDATION_FAILED" &&
    usersOutcome.error.fields?.cursor === "invalid_cursor"
  ) {
    invalidCursor = true;
    users = await fetchUsers();
  } else {
    throw usersOutcome.error;
  }
  const effectiveHistory = invalidCursor ? [] : history;
  const effectiveCursor = invalidCursor ? null : rawCursor;
  const searchBase = tableQueryParams(tableQuery);
  if (filters.search) searchBase.set("search", filters.search);
  if (pageSize !== DEFAULT_PAGE_SIZE) {
    searchBase.set("pageSize", String(pageSize));
  }
  function hrefFor(cursor: string | null, cursorHistory: string[]) {
    const searchParams = new URLSearchParams(searchBase);
    if (cursor) searchParams.set("cursor", cursor);
    const encoded = encodeCursorHistory(cursorHistory);
    if (encoded) searchParams.set("history", encoded);
    const query = searchParams.toString();
    return query ? `/admin/users?${query}` : "/admin/users";
  }
  const nextHref = users.nextCursor
    ? hrefFor(
        users.nextCursor,
        pushCursorHistory(effectiveHistory, effectiveCursor),
      )
    : null;
  const previous = popCursorHistory(effectiveHistory);
  const previousHref =
    effectiveHistory.length > 0
      ? hrefFor(previous.cursor, previous.history)
      : null;
  const currentPage = effectiveHistory.length + 1;
  const currentHref = hrefFor(effectiveCursor, effectiveHistory);

  companyOptions = companies.map((company) => ({
    id: company.id,
    code: company.code,
    name: company.name,
    tenantId: company.tenantId,
  }));
  employeeOptions = employees.map((employee) => ({
    id: employee.id,
    name: employee.name,
    employeeCode: employee.employeeCode,
    email: employee.email,
    companyId: employee.companyId,
    tenantId: employee.tenantId,
  }));
  const userRows: UserRowView[] = users.data.map((user) => ({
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
      {invalidCursor ? (
        <p className="text-sm text-muted-foreground">{t("invalidCursor")}</p>
      ) : null}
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
      <DataTable
        columns={columns}
        rows={userRows}
        rowKey={(user) => user.id}
        query={tableQuery}
        label={t("title")}
        resultCount={userRows.length}
        emptyState={t("empty")}
        quickSearch={{
          param: "search",
          value: filters.search,
          label: tFilters("searchLabel"),
          placeholder: tFilters("search"),
        }}
      />
      {userRows.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageSizeSelector
            pageSize={pageSize}
            defaultPageSize={DEFAULT_PAGE_SIZE}
            basePath="/admin/users"
            baseSearch={searchBase.toString()}
          />
          {nextHref || previousHref ? (
            <Pagination className="mx-0 w-auto justify-start sm:justify-end">
              <PaginationContent>
                <PaginationItem>
                  {previousHref ? (
                    <PaginationPrevious
                      href={previousHref}
                      text={tCommon("previous")}
                      variant="ghost"
                      size="sm"
                    />
                  ) : null}
                </PaginationItem>
                <PaginationItem>
                  <PaginationLink
                    href={currentHref}
                    isActive
                    aria-label={tCommon("pageNumber", { page: currentPage })}
                  >
                    {currentPage}
                  </PaginationLink>
                </PaginationItem>
                <PaginationItem>
                  {nextHref ? (
                    <PaginationNext
                      href={nextHref}
                      text={tCommon("next")}
                      variant="ghost"
                      size="sm"
                    />
                  ) : null}
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
