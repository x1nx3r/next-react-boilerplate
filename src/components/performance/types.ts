export type CompanyOption = {
  id: string;
  code: string;
  name: string;
};

export type EmployeeOption = {
  id: string;
  label: string;
};

export type PositionOption = {
  id: string;
  title: string;
  companyId: string | null;
};

export type JobFamilyLabel = {
  id: string;
  code: string;
  name: string;
};

export type PerformanceCycleView = {
  id: string;
  companyId: string;
  name: string;
  periodStart: string | null;
  periodEnd: string | null;
  frequency: string;
  weights: unknown;
  ratingScale: number;
  enable360: boolean;
  enableCalibration: boolean;
  population: unknown;
  status: string;
  publishedAt: string | null;
  closedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type GoalVersionView = {
  id: string;
  goalId: string;
  effectiveFrom: string | null;
  targetValue: number | null;
  weight: number | null;
  reason: string;
  createdBy: string;
  createdAt: string | null;
};

export type GoalView = {
  id: string;
  cycleId: string;
  employeeId: string;
  title: string;
  description: string | null;
  unit: string | null;
  weight: number | null;
  measurementMethod: string | null;
  behavioralRef: unknown;
  status: string;
  versions: GoalVersionView[];
};

export type ScoreRecord = {
  criterionId: string;
  score: number;
  weight?: number;
  category?: "KPI" | "COMPETENCY";
};

export type ReviewView = {
  id: string;
  cycleId: string;
  employeeId: string;
  reviewType: string;
  reviewerEmployeeId: string | null;
  status: string;
  scores: unknown;
  comments: string | null;
  overallRating: number | null;
  weightedScore: number | null;
  calibratedRating: number | null;
  calibrationNotes: string | null;
  submittedAt: string | null;
  maskedFields: string[];
};

export type CompetencyView = {
  id: string;
  frameworkId: string;
  code: string;
  name: string;
  category: string | null;
  description: string | null;
  levels: unknown;
};

export type FrameworkView = {
  id: string;
  name: string;
  status: string;
  competencies: CompetencyView[];
};

export type MappingView = {
  id: string;
  positionId: string;
  frameworkId: string;
  competencyId: string;
  expectedLevel: number | null;
  required: boolean;
};

export type GapView = {
  id: string;
  employeeId: string;
  cycleId: string | null;
  competencyId: string;
  expectedLevel: number | null;
  currentLevel: number | null;
  gap: number | null;
  incomplete: boolean;
  status: string;
  computedAt: string | null;
};

export type DevelopmentPlanItemView = {
  action: string;
  type: string;
  targetDate?: string | null;
  successMeasure: string;
  competencyId?: string | null;
};

export type DevelopmentPlanView = {
  id: string;
  employeeId: string;
  cycleId: string | null;
  items: unknown;
  status: string;
  workflowInstanceId: string | null;
  approvedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type CareerPathView = {
  id: string;
  fromPositionId: string | null;
  jobFamilyId: string | null;
  nextRoles: unknown;
  readinessCriteria: unknown;
  active: boolean;
};

export type PeerAssignmentView = {
  reviewId: string;
  cycleId: string;
  cycleName: string;
  cycleStatus: string;
  ratingScale: number;
  status: string;
  subjectId: string;
  subjectLabel: string;
  goals: Array<{
    id: string;
    title: string;
    unit: string | null;
    weight: number;
    targetValue: number | null;
  }>;
  scores: ScoreRecord[];
  comments: string | null;
};

export type CycleParticipant = {
  id: string;
  label: string;
  status: string;
  positionTitle: string | null;
};

export type OutstandingReview = {
  id: string;
  employeeId: string;
  employeeLabel: string;
  reviewType: string;
  status: string;
};
