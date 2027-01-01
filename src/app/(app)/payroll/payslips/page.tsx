import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import {
  PayslipsTable,
  type PayslipTableRow,
} from "@/components/payroll/payslips-table";
import {
  getPayrollCompanyMap,
  getPayrollEmployeeLabels,
} from "@/components/payroll/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listPayslips } from "@/lib/payroll/payslips";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PayrollPayslipsPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, tableParams] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  if (!can(actor, "hris.payroll.payslip.read")) {
    redirect("/403");
  }
  const t = await getTranslations("payroll");
  let rows: PayslipTableRow[] = [];
  try {
    const result = await listPayslips(actor, { limit: 100 });
    const [employeeLabels, companyMap] = await Promise.all([
      getPayrollEmployeeLabels(
        actor,
        result.data.map((payslip) => payslip.employeeId),
      ),
      getPayrollCompanyMap(actor),
    ]);
    rows = result.data.map((payslip) => {
      const employee = employeeLabels.get(payslip.employeeId);
      const company = companyMap.get(payslip.run.companyId);
      const maskedFields = (payslip as unknown as { maskedFields?: string[] })
        .maskedFields;
      return {
        id: payslip.id,
        payslipNumber: payslip.payslipNumber,
        employeeLabel: employee
          ? `${employee.employeeCode} — ${employee.name}`
          : "—",
        periodMonth: payslip.run.period.periodMonth,
        companyName: company?.name ?? "—",
        status: payslip.status,
        gross: payslip.gross === null ? null : payslip.gross.toFixed(2),
        net: payslip.net === null ? null : payslip.net.toFixed(2),
        currency: company?.currency ?? "IDR",
        maskedFields,
      };
    });
  } catch (error) {
    handlePayrollPageError(error);
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("payslips.title")}
        description={t("payslips.description")}
      />
      <PayslipsTable rows={rows} tableParams={tableParams} />
    </div>
  );
}
