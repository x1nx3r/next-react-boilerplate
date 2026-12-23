export type OrganizationTab = "tree" | "positions" | "masters";

export type OrgUnitTypeValue = "DIVISION" | "DEPARTMENT" | "TEAM";
export type OrgUnitStatusValue = "ACTIVE" | "ARCHIVED";
export type PositionStatusValue = "ACTIVE" | "INACTIVE" | "ARCHIVED";
export type MasterTypeValue =
  | "JOB_FAMILY"
  | "ROLE_CATEGORY"
  | "LEVEL"
  | "GRADE"
  | "EMPLOYMENT_TYPE"
  | "EMPLOYMENT_STATUS";

export type CompanyOption = {
  id: string;
  code: string;
  name: string;
};

export type OrgUnitRef = {
  id: string;
  companyId: string;
  parentId: string | null;
  type: OrgUnitTypeValue;
  name: string;
  code: string;
  status: OrgUnitStatusValue;
};

export type OrgTreeSourceNode = {
  orgUnitId: string;
  type: string;
  name: string;
  code: string;
  status: string;
  occupancyCount: number;
  children: OrgTreeSourceNode[];
};

export type OrgUnitView = {
  orgUnitId: string;
  companyId: string;
  parentId: string | null;
  type: OrgUnitTypeValue;
  name: string;
  code: string;
  status: OrgUnitStatusValue;
  occupancyCount: number;
  children: OrgUnitView[];
};

export type OrgTreeSelectNode = {
  orgUnitId: string;
  name: string;
  code: string;
  children: OrgTreeSelectNode[];
};

export type FlatOption = {
  id: string;
  label: string;
  depth: number;
};

export type PositionRowView = {
  positionId: string;
  title: string;
  orgUnitId: string | null;
  jobFamilyId: string | null;
  levelId: string | null;
  gradeId: string | null;
  status: PositionStatusValue;
  occupancyCount: number;
};

export type MasterValueOption = {
  id: string;
  type: MasterTypeValue;
  code: string;
  name: string;
  rank: number | null;
  description: string | null;
  parentId: string | null;
  active: boolean;
};
