import {
  calculatePayrollRun,
  type PayrollRunCalcInput,
  type PayrollRunCalcResult,
} from "@/lib/payroll/calc/engine";

/**
 * Payroll calculator seam (docs/hris/90-pack-deviations.md D-03). The local
 * provider runs the pure in-process engine; an external payroll service can
 * implement the same interface later without touching run commands.
 */
export interface PayrollProvider {
  calculateRun(input: PayrollRunCalcInput): PayrollRunCalcResult;
}

const localPayrollProvider: PayrollProvider = {
  calculateRun: calculatePayrollRun,
};

export function getPayrollProvider(
  provider: PayrollProvider = localPayrollProvider,
): PayrollProvider {
  return provider;
}

/** Name reported by the payroll integration status endpoint. */
export function getPayrollProviderName(): "LOCAL" {
  return "LOCAL";
}
