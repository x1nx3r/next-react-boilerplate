export type TranslateFn = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export type CompanyOption = {
  id: string;
  code: string;
  name: string;
  timezone: string;
};

export type PositionOption = {
  id: string;
  title: string;
  companyId: string | null;
  orgUnitId: string | null;
};

export type OrgUnitOption = {
  id: string;
  name: string;
  companyId: string;
};

export type EmploymentTypeOption = {
  id: string;
  code: string;
  name: string;
};

export type HiringEmployeeOption = {
  id: string;
  label: string;
};

export type HiringFormOptions = {
  companies: CompanyOption[];
  positions: PositionOption[];
  orgUnits: OrgUnitOption[];
  employmentTypes: EmploymentTypeOption[];
  employees: HiringEmployeeOption[];
};

export type PipelineStageFormRow = {
  key: string;
  label: string;
  allowSkip: boolean;
  terminal: boolean;
};

export type ScorecardCriterionFormRow = {
  key: string;
  label: string;
  weight: number;
  maxScore: number;
};

export type StageOption = {
  key: string;
  label: string;
  terminal: boolean;
};
