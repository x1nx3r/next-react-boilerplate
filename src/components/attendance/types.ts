export type AttendanceTab = "sites" | "shifts" | "schedules";

export type CompanyOption = {
  id: string;
  code: string;
  name: string;
  timezone?: string;
};

export type EmployeeOption = {
  id: string;
  label: string;
  companyId?: string;
};

export type EmployeeOrgUnitOption = {
  id: string;
  companyId: string;
  code: string;
  name: string;
  type: "DIVISION" | "DEPARTMENT" | "TEAM";
  label: string;
};

export type {
  NonWorkingDayKind,
  WorkDayStatus,
} from "@/lib/attendance/day-computation";

export type {
  AttendanceCorrectionView,
  AttendanceDayView,
  AttendanceEventView,
  AttendanceExceptionView,
  ScheduleView,
  ShiftView,
  SiteView,
} from "@/lib/attendance/serialize";

export type OwnAttendanceContext = {
  employeeId: string;
  companyId: string;
  timezone: string;
  today: string;
  employeeName: string;
};

export type OwnLeaveBalanceView = {
  id: string;
  leaveTypeId: string;
  periodYear: number;
  leaveType: {
    id: string;
    code: string;
    name: string;
    unit: "DAY" | "HOUR";
    annualQuota: number | null;
    requiresAttachment: boolean;
    active: boolean;
  };
  entitlement: number;
  accrued: number;
  used: number;
  pending: number;
  carriedForward: number;
  expired: number;
  expiring: number;
  available: number;
  asOf: string;
};

export type OwnLeaveRequestView = {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  leaveType: {
    id: string;
    code: string;
    name: string;
    unit: "DAY" | "HOUR";
    paid: boolean;
    payrollImpact: boolean;
    requiresAttachment: boolean;
  };
  startDate: string;
  endDate: string;
  daysRequested: number;
  reason: string;
  attachmentDocumentId: string | null;
  status: string;
  workflowInstanceId: string | null;
  requestedBy: string;
  decidedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  workflow?: {
    status: string;
    currentStep: string | null;
    actions: LeaveWorkflowActionView[];
  } | null;
};

export type LeaveWorkflowActionView = {
  action: string;
  actorUserId: string;
  comment: string | null;
  delegatedFromUserId: string | null;
  createdAt: string;
};

export type LeaveApprovalDetailView = OwnLeaveRequestView & {
  workflow: {
    id: string;
    status: string;
    currentStep: string | null;
    requestedBy: string;
    startedAt: string;
    completedAt: string | null;
    cancelledAt: string | null;
    actions: LeaveWorkflowActionView[];
  } | null;
};

export type LeaveTypeOption = {
  id: string;
  code: string;
  name: string;
  unit: "DAY" | "HOUR";
  accrualMethod?: "ANNUAL_GRANT" | "MONTHLY" | "NONE";
  annualQuota: number | null;
  requiresAttachment: boolean;
  attachmentRequiredOverDays: number | null;
};

export type EmploymentEventApprovalView = {
  eventId: string;
  employeeId: string;
  employeeCode: string | null;
  employeeName: string;
  eventType: string;
  effectiveDate: string;
  reason: string;
  status: string;
  targetStatus: string | null;
  documentId: string | null;
  workflowInstanceId: string | null;
  createdBy: string;
  appliedAt: string | null;
  createdAt: string;
};

export type PayrollAdjustmentApprovalView = {
  adjustmentId: string;
  employeeId: string;
  employeeCode: string | null;
  employeeName: string;
  adjustmentType: string;
  amount: string;
  reason: string;
  status: string;
  requestedBy: string;
  appliedAt: string | null;
  createdAt: string;
};

export type DevelopmentPlanApprovalView = {
  planId: string;
  employeeId: string;
  employeeCode: string | null;
  employeeName: string;
  status: string;
  cycleName: string | null;
  items: Array<{
    action: string;
    type: string;
    targetDate: string | null;
    successMeasure: string;
  }>;
  approvedAt: string | null;
  createdAt: string;
};

export type ApprovalTaskView = {
  taskId: string;
  instanceId: string;
  timezone: string;
  workflowType: string;
  workflowStatus: string;
  currentStep: string | null;
  dueAt: string | null;
  createdAt: string;
  entityId: string;
  stepKey: string;
  employeeLabel?: string | null;
  requesterLabel?: string | null;
  leave: LeaveApprovalDetailView | null;
  correction:
    import("@/lib/attendance/serialize").AttendanceCorrectionView | null;
  employmentEvent: EmploymentEventApprovalView | null;
  payrollAdjustment: PayrollAdjustmentApprovalView | null;
  developmentPlan: DevelopmentPlanApprovalView | null;
};

export type ApprovalTaskEntityView = {
  instanceId: string;
  workflowType: string;
  workflowStatus: string;
  currentStep: string | null;
  entityId: string;
  leave: LeaveApprovalDetailView | null;
  correction:
    import("@/lib/attendance/serialize").AttendanceCorrectionView | null;
  employmentEvent: EmploymentEventApprovalView | null;
  payrollAdjustment: PayrollAdjustmentApprovalView | null;
  developmentPlan: DevelopmentPlanApprovalView | null;
};

export type LeaveTypeView = {
  id: string;
  code: string;
  name: string;
  unit: "DAY" | "HOUR";
  paid: boolean;
  accrualMethod: "ANNUAL_GRANT" | "MONTHLY" | "NONE";
  annualQuota: string | null;
  carryForwardCap: string | null;
  expiryCarryForwardPct: string | null;
  expiryMonthDay: string | null;
  attachmentOverDays: string | null;
  requiresAttachment: boolean;
  payrollImpact: boolean;
  eligibleEmploymentTypes: string[];
  active: boolean;
};
