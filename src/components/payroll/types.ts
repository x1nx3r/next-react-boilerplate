export type PayrollCompanyOption = {
  id: string;
  code: string;
  name: string;
  timezone: string;
  currency: string;
};

export type PayrollPeriodOption = {
  id: string;
  companyId: string;
  companyName: string;
  periodMonth: string;
  status: "OPEN" | "CLOSED";
  cutOffDate: string;
  closedAt: string | null;
};

export type PayrollRunRow = {
  id: string;
  companyId: string;
  companyName: string;
  periodId: string;
  periodMonth: string;
  runType: "REGULAR" | "SPECIAL";
  status: string;
  version: number;
  employeeCount: number | null;
  totalGross: string | null;
  totalNet: string | null;
  createdAt: string;
  paidAt: string | null;
};

export type PayrollEmployeeLabel = {
  id: string;
  employeeCode: string;
  name: string;
};

export type PayrollRunStepState = {
  id: string;
  status:
    | "DRAFT"
    | "CALCULATING"
    | "REVIEW"
    | "VERIFIED"
    | "APPROVED"
    | "FINALIZED"
    | "PAID";
  version: number;
  createdBy: string | null;
  verifiedBy: string | null;
  approvedBy: string | null;
  financeSignOffBy: string | null;
  financeSignOffAt: string | null;
  finalizedBy: string | null;
};

export type AdjustableRunEmployeeOption = {
  id: string;
  label: string;
};

export type AdjustableRunOption = {
  id: string;
  periodMonth: string;
  companyName: string;
  runType: string;
  status: string;
  expectedVersion: number;
  employees: AdjustableRunEmployeeOption[];
};

export type RunReviewItem = {
  id: string;
  employeeId: string;
  componentCode: string;
  type: string;
  amount: string | null;
  prorationFlag: boolean;
  status: string;
};

export type RunSnapshotRow = {
  employeeId: string;
  eligibility: string;
  snapshotAt: string;
};

export type VarianceRowView = {
  employeeId: string;
  componentCode: string;
  current: string | null;
  previous: string | null;
  delta: string | null;
  deltaPct: number | null;
  flagged: boolean | null;
};

export type VarianceView = {
  currentRunId: string;
  previousRunId: string | null;
  threshold: string;
  rows: VarianceRowView[];
  maskedFields?: string[];
};

export type MonthlyValueRowView = {
  companyId: string;
  employeeId: string;
  periodMonth: string;
  effectiveDate: string;
  monthlyizationMethod: string;
  components: Array<{ componentCode: string; amount: string | null }>;
  amount: string | null;
};

export type MonthlyValueView = {
  periodMonth: string;
  monthlyizationMethod: string;
  rows: MonthlyValueRowView[];
  maskedFields?: string[];
};

export type PayrollAdjustmentView = {
  id: string;
  runId: string;
  employeeId: string;
  adjustmentType: string;
  amount: string | null;
  reason: string;
  status: string;
  requestedBy: string;
  createdAt: string;
  appliedAt: string | null;
};

export type SalaryComponentView = {
  id: string;
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION" | "EMPLOYER_COST";
  taxable: boolean;
  defaultAmount: string | null;
  bpjsCategory: string | null;
  pph21Flag: boolean;
  status: "ACTIVE" | "ARCHIVED";
};

export type PayrollCompensationEmployee = {
  id: string;
  label: string;
  companyId: string;
};
