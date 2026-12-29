import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { CompanyFormDialog } from "@/components/admin/company-form-dialog";
import { CompanyStatusButton } from "@/components/admin/company-status-button";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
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
import { listAdminCompanies } from "@/lib/platform/companies";

export default async function AdminCompaniesPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.config.manage")) {
    redirect("/403");
  }
  const [companies, t] = await Promise.all([
    listAdminCompanies(actor),
    getTranslations("admin.companies"),
  ]);
  const rows = companies.map((company) => ({
    id: company.id,
    code: company.code,
    name: company.name,
    timezone: company.timezone,
    currency: company.currency,
    status: company.status,
    employeeCount: company._count.employees,
    orgUnitCount: company._count.organizationUnits,
  }));
  const activeCount = rows.filter((row) => row.status === "ACTIVE").length;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<CompanyFormDialog mode="create" />}
      />
      {rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.code")}</TableHead>
                <TableHead>{t("columns.name")}</TableHead>
                <TableHead>{t("columns.timezone")}</TableHead>
                <TableHead>{t("columns.currency")}</TableHead>
                <TableHead>{t("columns.status")}</TableHead>
                <TableHead className="text-right">
                  {t("columns.employees")}
                </TableHead>
                <TableHead className="text-right">
                  {t("columns.orgUnits")}
                </TableHead>
                <TableHead className="text-right">
                  {t("columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const isLastActive =
                  row.status === "ACTIVE" && activeCount <= 1;
                return (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs font-medium">
                      {row.code}
                    </TableCell>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {row.timezone}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {row.currency}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.status === "ACTIVE" ? "default" : "outline"
                        }
                      >
                        {t(
                          `statuses.${row.status === "ACTIVE" ? "ACTIVE" : "INACTIVE"}`,
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.employeeCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.orgUnitCount}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <CompanyFormDialog mode="edit" company={row} />
                        <CompanyStatusButton
                          company={row}
                          disabled={isLastActive}
                        />
                      </div>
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
