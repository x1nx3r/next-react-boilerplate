import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

class RedirectSignal extends Error {
  constructor(public readonly url: string) {
    super(`REDIRECT:${url}`);
    this.name = "RedirectSignal";
  }
}
class NotFoundSignal extends Error {
  constructor() {
    super("NOT_FOUND");
    this.name = "NotFoundSignal";
  }
}

const mocks = vi.hoisted(() => ({
  requireActor: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
  listPeriods: vi.fn(),
  listRuns: vi.fn(),
  getRun: vi.fn(),
  getRunVariance: vi.fn(),
  getMonthlyValue: vi.fn(),
  getPayslip: vi.fn(),
  listPayslips: vi.fn(),
  listAdjustments: vi.fn(),
  listSalaryComponents: vi.fn(),
  listPayrollCompensationEmployees: vi.fn(),
  listCompensations: vi.fn(),
  getConfig: vi.fn(),
  getPayrollCompanyMap: vi.fn(),
  listPayrollCompanies: vi.fn(),
  listPayrollPeriodOptions: vi.fn(),
  getPayrollEmployeeLabels: vi.fn(),
  getPayrollRunLabelMap: vi.fn(),
  listAdjustableRunOptions: vi.fn(),
  resolveOwnEmployeeId: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => mocks.redirect(url),
  notFound: () => mocks.notFound(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/payroll/compensations",
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  getLocale: async () => "en",
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/lib/identity/actor", () => ({
  requireActor: () => mocks.requireActor(),
}));
vi.mock("@/lib/payroll/periods", () => ({
  listPeriods: (...args: unknown[]) => mocks.listPeriods(...args),
}));
vi.mock("@/lib/payroll/runs", () => ({
  listRuns: (...args: unknown[]) => mocks.listRuns(...args),
  getRun: (...args: unknown[]) => mocks.getRun(...args),
}));
vi.mock("@/lib/payroll/variance", () => ({
  getRunVariance: (...args: unknown[]) => mocks.getRunVariance(...args),
}));
vi.mock("@/lib/payroll/monthly-values", () => ({
  getMonthlyValue: (...args: unknown[]) => mocks.getMonthlyValue(...args),
}));
vi.mock("@/lib/payroll/payslips", () => ({
  getPayslip: (...args: unknown[]) => mocks.getPayslip(...args),
  listPayslips: (...args: unknown[]) => mocks.listPayslips(...args),
}));
vi.mock("@/lib/payroll/adjustments", () => ({
  listAdjustments: (...args: unknown[]) => mocks.listAdjustments(...args),
}));
vi.mock("@/lib/payroll/salary-components", () => ({
  listSalaryComponents: (...args: unknown[]) =>
    mocks.listSalaryComponents(...args),
}));
vi.mock("@/components/payroll/queries", () => ({
  getPayrollCompanyMap: (...args: unknown[]) =>
    mocks.getPayrollCompanyMap(...args),
  listPayrollCompanies: (...args: unknown[]) =>
    mocks.listPayrollCompanies(...args),
  listPayrollPeriodOptions: (...args: unknown[]) =>
    mocks.listPayrollPeriodOptions(...args),
  getPayrollEmployeeLabels: (...args: unknown[]) =>
    mocks.getPayrollEmployeeLabels(...args),
  getPayrollRunLabelMap: (...args: unknown[]) =>
    mocks.getPayrollRunLabelMap(...args),
  listAdjustableRunOptions: (...args: unknown[]) =>
    mocks.listAdjustableRunOptions(...args),
  listPayrollCompensationEmployees: (...args: unknown[]) =>
    mocks.listPayrollCompensationEmployees(...args),
  resolveOwnEmployeeId: (...args: unknown[]) =>
    mocks.resolveOwnEmployeeId(...args),
}));
vi.mock("@/components/payroll/run-step-controls", () => ({
  RunStepControls: () => null,
}));
vi.mock("@/components/payroll/variance-block", () => ({
  VarianceBlock: async () => null,
}));
vi.mock("@/components/payroll/monthly-value-block", () => ({
  MonthlyValueBlock: async () => null,
}));
vi.mock("@/components/payroll/adjustment-dialog", () => ({
  AdjustmentDialog: () => null,
}));
vi.mock("@/components/payroll/open-period-dialog", () => ({
  OpenPeriodDialog: () => null,
}));
vi.mock("@/components/payroll/close-period-dialog", () => ({
  ClosePeriodDialog: () => null,
}));
vi.mock("@/components/payroll/create-run-dialog", () => ({
  CreateRunDialog: () => null,
}));
vi.mock("@/components/payroll/payslips-table", () => ({
  PayslipsTable: () => null,
}));
vi.mock("@/components/payroll/download-payslip-document-button", () => ({
  DownloadPayslipDocumentButton: () => null,
}));
vi.mock("@/components/payroll/salary-component-dialog", () => ({
  SalaryComponentDialog: () => null,
}));
vi.mock("@/components/payroll/salary-component-status-button", () => ({
  SalaryComponentStatusButton: () => null,
}));
vi.mock("@/components/payroll/settings-form", () => ({
  PayrollSettingsForm: () => null,
}));
vi.mock("@/components/payroll/compensation-dialog", () => ({
  CompensationDialog: () => null,
}));
vi.mock("@/components/payroll/compensation-filters", () => ({
  CompensationFilters: () => null,
}));
vi.mock("@/lib/platform/config", () => ({
  getConfig: (...args: unknown[]) => mocks.getConfig(...args),
}));
vi.mock("@/lib/payroll/compensations", () => ({
  listCompensations: (...args: unknown[]) => mocks.listCompensations(...args),
  createCompensation: vi.fn(),
}));

import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import PayrollAdjustmentsPage from "@/app/(app)/payroll/adjustments/page";
import MyPayslipsPage from "@/app/(app)/me/payslips/page";
import PayrollCompensationsPage from "@/app/(app)/payroll/compensations/page";
import PayrollComponentsPage from "@/app/(app)/payroll/components/page";
import PayrollPage from "@/app/(app)/payroll/page";
import PayrollSettingsPage from "@/app/(app)/payroll/settings/page";
import PayrollPayslipDetailPage from "@/app/(app)/payroll/payslips/[id]/page";
import PayrollPayslipsPage from "@/app/(app)/payroll/payslips/page";
import PayrollRunPage from "@/app/(app)/payroll/runs/[id]/page";

function actor(permissions: string[]) {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
    scopes: [],
    impersonation: null,
    requestId: "req-page-test",
  };
}

async function capture(promise: Promise<unknown>) {
  return promise.catch((error: unknown) => error);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.redirect.mockImplementation((url: string) => {
    throw new RedirectSignal(url);
  });
  mocks.notFound.mockImplementation(() => {
    throw new NotFoundSignal();
  });
});

describe("payroll page guards", () => {
  it("redirects /payroll to /403 without payroll read tokens", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.self.read"]));
    const error = await capture(PayrollPage());
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("redirects /payroll/components to /403 without component.read", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.run.read"]));
    const error = await capture(
      PayrollComponentsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("renders /payroll/components for a component reader", async () => {
    mocks.requireActor.mockResolvedValue(
      actor(["hris.payroll.component.read"]),
    );
    mocks.listSalaryComponents.mockResolvedValue({
      data: [],
      nextCursor: null,
    });
    const page = await capture(
      PayrollComponentsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(page).not.toBeInstanceOf(RedirectSignal);
  });

  it("redirects /payroll/settings to /403 without config.manage", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.run.read"]));
    const error = await capture(
      PayrollSettingsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("renders /payroll/settings for config managers", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.config.manage"]));
    mocks.getPayrollCompanyMap.mockResolvedValue(new Map());
    mocks.getConfig.mockResolvedValue(null);
    const page = await capture(
      PayrollSettingsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(page).not.toBeInstanceOf(RedirectSignal);
  });

  it("redirects /payroll/compensations to /403 without compensation.read", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.run.read"]));
    const error = await capture(
      PayrollCompensationsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("renders /payroll/compensations for compensation readers", async () => {
    mocks.requireActor.mockResolvedValue(
      actor(["hris.payroll.compensation.read"]),
    );
    mocks.getPayrollCompanyMap.mockResolvedValue(new Map());
    mocks.listPayrollCompensationEmployees.mockResolvedValue([]);
    mocks.listCompensations.mockResolvedValue({
      data: [],
      nextCursor: null,
    });
    const page = await capture(
      PayrollCompensationsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(page).not.toBeInstanceOf(RedirectSignal);
  });

  it("forwards custom page sizes to listCompensations", async () => {
    mocks.requireActor.mockResolvedValue(
      actor(["hris.payroll.compensation.read"]),
    );
    mocks.getPayrollCompanyMap.mockResolvedValue(new Map());
    mocks.listPayrollCompensationEmployees.mockResolvedValue([
      { id: "emp-1", label: "Alice", companyId: "company-1" },
    ]);
    mocks.listCompensations.mockResolvedValue({
      data: [
        {
          id: "comp-1",
          employeeId: "emp-1",
          effectiveDate: new Date("2026-01-01T00:00:00.000Z"),
          baseSalary: { toFixed: () => "1000000.00" },
          allowances: null,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          maskedFields: [],
        },
      ],
      nextCursor: null,
    });
    const page = await capture(
      PayrollCompensationsPage({
        searchParams: Promise.resolve({ pageSize: "10" }),
      }),
    );
    expect(page).not.toBeInstanceOf(RedirectSignal);
    expect(mocks.listCompensations).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ limit: 10 }),
    );
    expect(renderToStaticMarkup(page as never)).toContain(
      'data-testid="table-pagination"',
    );
  });

  it("redirects /payroll/adjustments to /403 without read or adjust tokens", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.run.read"]));
    const error = await capture(PayrollAdjustmentsPage());
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("redirects /payroll/payslips to /403 without payslip.read", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.run.read"]));
    const error = await capture(PayrollPayslipsPage());
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("redirects /me/payslips to /403 without self.read", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.payslip.read"]));
    const error = await capture(MyPayslipsPage());
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("redirects run detail to /403 without run.read", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.payslip.read"]));
    const error = await capture(
      PayrollRunPage({ params: Promise.resolve({ id: "run-1" }) }),
    );
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("redirects payslip detail to /403 without payslip.read", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.run.read"]));
    const error = await capture(
      PayrollPayslipDetailPage({
        params: Promise.resolve({ id: "payslip-1" }),
      }),
    );
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });
});

describe("payroll detail error mapping", () => {
  it("maps cross-company and forbidden run scope errors to /403", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.run.read"]));
    for (const error of [
      new DomainError("TENANT_SCOPE_VIOLATION"),
      new DomainError("FORBIDDEN_SCOPE"),
      new PermissionError("FORBIDDEN_SCOPE"),
    ]) {
      mocks.getRun.mockRejectedValueOnce(error);
      const caught = await capture(
        PayrollRunPage({ params: Promise.resolve({ id: "run-1" }) }),
      );
      expect(caught).toBeInstanceOf(RedirectSignal);
      expect((caught as RedirectSignal).url).toBe("/403");
    }
  });

  it("maps missing run to notFound instead of an error boundary", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.run.read"]));
    mocks.getRun.mockRejectedValueOnce(new DomainError("NOT_FOUND"));
    const caught = await capture(
      PayrollRunPage({ params: Promise.resolve({ id: "missing" }) }),
    );
    expect(caught).toBeInstanceOf(NotFoundSignal);
  });

  it("maps payslip scope errors to /403 and missing payslips to notFound", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.payroll.payslip.read"]));
    mocks.getPayslip.mockRejectedValueOnce(
      new PermissionError("FORBIDDEN_SCOPE"),
    );
    const forbidden = await capture(
      PayrollPayslipDetailPage({
        params: Promise.resolve({ id: "payslip-1" }),
      }),
    );
    expect(forbidden).toBeInstanceOf(RedirectSignal);
    expect((forbidden as RedirectSignal).url).toBe("/403");
    mocks.getPayslip.mockRejectedValueOnce(new DomainError("NOT_FOUND"));
    const missing = await capture(
      PayrollPayslipDetailPage({
        params: Promise.resolve({ id: "missing" }),
      }),
    );
    expect(missing).toBeInstanceOf(NotFoundSignal);
  });
});
