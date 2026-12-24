import { beforeEach, describe, expect, it, vi } from "vitest";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";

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
  resolveActorEmployeeId: vi.fn(),
  getEmployee: vi.fn(),
  getEmployeeTimeline: vi.fn(),
  listOnboardingTasks: vi.fn(),
  listMasterValues: vi.fn(),
  listEmployeeDocuments: vi.fn(),
  listDocumentTypeOptions: vi.fn(),
  listEmploymentEventOptions: vi.fn(),
  getOnboardingActivationGateInfo: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => mocks.redirect(url),
  notFound: () => mocks.notFound(),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  getLocale: async () => "en",
}));
vi.mock("@/lib/identity/actor", () => ({
  requireActor: () => mocks.requireActor(),
}));
vi.mock("@/lib/identity/scope", () => ({
  resolveActorEmployeeId: (...args: unknown[]) =>
    mocks.resolveActorEmployeeId(...args),
}));
vi.mock("@/lib/people/employee-queries", () => ({
  getEmployee: (...args: unknown[]) => mocks.getEmployee(...args),
}));
vi.mock("@/lib/people/employment-event-queries", () => ({
  getEmployeeTimeline: (...args: unknown[]) =>
    mocks.getEmployeeTimeline(...args),
}));
vi.mock("@/lib/onboarding/tasks", () => ({
  listOnboardingTasks: (...args: unknown[]) =>
    mocks.listOnboardingTasks(...args),
}));
vi.mock("@/lib/people/org-queries", () => ({
  listMasterValues: (...args: unknown[]) => mocks.listMasterValues(...args),
}));
vi.mock("@/lib/people/ui-record-queries", () => ({
  listEmployeeDocuments: (...args: unknown[]) =>
    mocks.listEmployeeDocuments(...args),
  listDocumentTypeOptions: (...args: unknown[]) =>
    mocks.listDocumentTypeOptions(...args),
  listEmploymentEventOptions: (...args: unknown[]) =>
    mocks.listEmploymentEventOptions(...args),
  getOnboardingActivationGateInfo: (...args: unknown[]) =>
    mocks.getOnboardingActivationGateInfo(...args),
}));
vi.mock("@/components/common/page-header", () => ({
  PageHeader: function PageHeaderMock() {
    return null;
  },
}));
vi.mock("@/components/people/edit-employee-dialog", () => ({
  EditEmployeeDialog: function EditEmployeeDialogMock() {
    return null;
  },
}));
vi.mock("@/components/people/profile-field", () => ({
  ProfileField: function ProfileFieldMock() {
    return null;
  },
}));
vi.mock("@/components/people/profile-timeline-tab", () => ({
  ProfileTimelineTab: function ProfileTimelineTabMock() {
    return null;
  },
}));
vi.mock("@/components/people/profile-documents-tab", () => ({
  ProfileDocumentsTab: function ProfileDocumentsTabMock() {
    return null;
  },
}));
vi.mock("@/components/people/profile-onboarding-tab", () => ({
  ProfileOnboardingTab: function ProfileOnboardingTabMock() {
    return null;
  },
}));

import EmployeeDetailPage from "@/app/(app)/people/[id]/page";
import { PageHeader } from "@/components/common/page-header";
import { ProfileDocumentsTab } from "@/components/people/profile-documents-tab";
import { ProfileOnboardingTab } from "@/components/people/profile-onboarding-tab";
import { ProfileTimelineTab } from "@/components/people/profile-timeline-tab";

const EMPLOYEE_ID = "emp-1";

const detail = {
  employeeId: EMPLOYEE_ID,
  personId: "person-1",
  employeeCode: "EMP-001",
  status: "ACTIVE",
  person: {
    id: "person-1",
    status: "ACTIVE",
    legalName: "Ayu Lestari",
    preferredName: null,
    dateOfBirth: null,
    gender: null,
    personalEmail: null,
    phone: null,
    address: null,
    maritalStatus: null,
    dependents: null,
    emergencyContact: null,
    education: null,
    photoDocumentId: null,
    nik: null,
    npwp: null,
    bpjsKesehatanNo: null,
    bpjsTkNo: null,
    bankName: null,
    bankAccountNumber: null,
    bankAccountHolder: null,
  },
  employment: {
    id: "employment-1",
    companyId: "company-1",
    orgUnitId: null,
    positionId: null,
    employmentTypeId: null,
    startDate: new Date("2026-01-15T00:00:00.000Z"),
    endDate: null,
    contractEndDate: null,
    probationEndDate: null,
    status: "ACTIVE",
    statusEffectiveAt: new Date("2026-01-15T00:00:00.000Z"),
    version: 0,
  },
  orgUnit: null,
  position: null,
  reportingLines: [],
  maskedFields: [],
};

const timelineEvents = [
  {
    eventId: "event-1",
    employeeId: EMPLOYEE_ID,
    eventType: "JOIN",
    effectiveDate: "2026-01-15",
    reason: "Joined",
    status: "APPLIED",
    beforeSnapshot: null,
    afterSnapshot: null,
    documentId: null,
    workflowInstanceId: null,
    createdBy: "user-hrd",
    appliedAt: null,
    createdAt: "2026-01-15T00:00:00.000Z",
  },
];

const documents = [
  {
    id: "doc-1",
    title: "Contract",
    documentTypeCode: "CONTRACT",
    documentTypeName: "Contract",
    sensitive: true,
    versionNumber: 1,
    fileName: "contract.pdf",
    mimeType: "application/pdf",
    sizeBytes: 1024,
    uploadedAt: "2026-01-15T00:00:00.000Z",
    createdAt: "2026-01-15T00:00:00.000Z",
    hasCurrentVersion: true,
  },
];

const tasks = [
  {
    id: "task-1",
    taskCode: "CONTRACT",
    title: "Sign contract",
    ownerUserId: "user-hrd",
    ownerRole: "HRD",
    dueDate: null,
    status: "ASSIGNED",
    evidenceDocumentId: null,
    waiverReason: null,
    required: true,
    requiresEvidence: true,
  },
];

const eventOptions = {
  positions: [{ id: "pos-1", label: "Engineer" }],
  orgUnits: [
    { id: "unit-1", label: "Engineering (ENG)", companyId: "company-1" },
  ],
  managers: [{ id: "emp-2", label: "Budi (EMP-002)" }],
  companies: [{ id: "company-1", label: "STC · STC" }],
  employmentTypes: [{ id: "type-1", label: "Full time (FT)" }],
};

function actor(permissions: string[]) {
  return {
    userId: "user-hrd",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
    scopes: [
      {
        scopeType: "COMPANY",
        companyId: "company-1",
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req-profile-test",
  };
}

const HRD_PERMISSIONS = [
  "hris.employee.read",
  "hris.employee.update",
  "hris.timeline.read",
  "hris.event.create",
  "hris.document.read",
  "hris.document.upload",
  "hris.onboarding.read",
  "hris.onboarding.manage",
  "hris.onboarding.waive",
  "hris.self.update",
  "hris.master.read",
];

async function renderPage(search: Record<string, string> = {}) {
  return EmployeeDetailPage({
    params: Promise.resolve({ id: EMPLOYEE_ID }),
    searchParams: Promise.resolve(search),
  }).catch((error: unknown) => error);
}

function collect(
  node: unknown,
  type: unknown,
  found: unknown[] = [],
): unknown[] {
  if (Array.isArray(node)) {
    for (const child of node) collect(child, type, found);
    return found;
  }
  if (!node || typeof node !== "object") return found;
  const element = node as { type?: unknown; props?: { children?: unknown } };
  if (element.type === type) found.push(node);
  if (element.props && "children" in element.props) {
    collect(element.props.children, type, found);
  }
  return found;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireActor.mockResolvedValue(actor(HRD_PERMISSIONS));
  mocks.resolveActorEmployeeId.mockResolvedValue("emp-other");
  mocks.getEmployee.mockResolvedValue(detail);
  mocks.getEmployeeTimeline.mockResolvedValue(timelineEvents);
  mocks.listOnboardingTasks.mockResolvedValue(tasks);
  mocks.listMasterValues.mockResolvedValue([]);
  mocks.listEmployeeDocuments.mockResolvedValue(documents);
  mocks.listDocumentTypeOptions.mockResolvedValue([
    { id: "dt-1", code: "CONTRACT", name: "Contract", sensitive: true },
  ]);
  mocks.listEmploymentEventOptions.mockResolvedValue(eventOptions);
  mocks.getOnboardingActivationGateInfo.mockResolvedValue({
    enabled: true,
    employmentStatus: "ACTIVE",
  });
  mocks.redirect.mockImplementation((url: string) => {
    throw new RedirectSignal(url);
  });
  mocks.notFound.mockImplementation(() => {
    throw new NotFoundSignal();
  });
});

describe("/people/[id] profile tabs", () => {
  it("renders HRD tabs with timeline, documents and onboarding data", async () => {
    const result = await renderPage();
    expect(result).not.toBeInstanceOf(Error);
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.getEmployeeTimeline).toHaveBeenCalledWith(
      expect.anything(),
      EMPLOYEE_ID,
    );
    expect(mocks.listEmployeeDocuments).toHaveBeenCalledWith(
      expect.anything(),
      EMPLOYEE_ID,
    );
    expect(mocks.listOnboardingTasks).toHaveBeenCalledWith(
      expect.anything(),
      EMPLOYEE_ID,
    );
    expect(mocks.listEmploymentEventOptions).toHaveBeenCalledWith(
      expect.anything(),
      EMPLOYEE_ID,
    );
    expect(mocks.getOnboardingActivationGateInfo).toHaveBeenCalledWith(
      expect.anything(),
      EMPLOYEE_ID,
    );
    expect(collect(result, PageHeader)).toHaveLength(1);
    const timeline = collect(result, ProfileTimelineTab)[0] as {
      props: Record<string, unknown>;
    };
    expect(timeline.props.events).toEqual(timelineEvents);
    expect(timeline.props.canCreate).toBe(true);
    expect(timeline.props.options).toMatchObject({
      positions: eventOptions.positions,
      documents: [{ id: "doc-1", label: "Contract (contract.pdf)" }],
    });
    const docs = collect(result, ProfileDocumentsTab)[0] as {
      props: Record<string, unknown>;
    };
    expect(docs.props.documents).toEqual(documents);
    expect(docs.props.documentTypes).toEqual([
      { id: "dt-1", code: "CONTRACT", name: "Contract", sensitive: true },
    ]);
    expect(docs.props.canUpload).toBe(true);
    const onboarding = collect(result, ProfileOnboardingTab)[0] as {
      props: Record<string, unknown>;
    };
    expect(onboarding.props.tasks).toEqual(tasks);
    expect(onboarding.props.gateEnabled).toBe(true);
    expect(onboarding.props.employmentStatus).toBe("ACTIVE");
    expect(onboarding.props.isSelf).toBe(false);
    expect(onboarding.props.canManage).toBe(true);
    expect(onboarding.props.canWaive).toBe(true);
    expect(onboarding.props.canSelfUpdate).toBe(true);
  });

  it("resolves gate status from the database when detail status is masked", async () => {
    mocks.getEmployee.mockResolvedValue({
      ...detail,
      status: null,
      maskedFields: ["status", "companyId", "orgUnitId", "positionId"],
      employment: {
        ...detail.employment,
        status: null,
        companyId: null,
        orgUnitId: null,
        positionId: null,
      },
    });
    mocks.getOnboardingActivationGateInfo.mockResolvedValue({
      enabled: true,
      employmentStatus: "ACTIVE",
    });
    const result = await renderPage();
    expect(result).not.toBeInstanceOf(Error);
    const onboarding = collect(result, ProfileOnboardingTab)[0] as {
      props: Record<string, unknown>;
    };
    expect(onboarding.props.employmentStatus).toBe("ACTIVE");
    expect(onboarding.props.gateEnabled).toBe(true);
  });

  it("does not fetch tab data when the actor only has employee read", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.employee.read"]));
    const result = await renderPage();
    expect(result).not.toBeInstanceOf(Error);
    expect(mocks.getEmployeeTimeline).not.toHaveBeenCalled();
    expect(mocks.listEmployeeDocuments).not.toHaveBeenCalled();
    expect(mocks.listOnboardingTasks).not.toHaveBeenCalled();
    expect(mocks.listEmploymentEventOptions).not.toHaveBeenCalled();
    expect(collect(result, ProfileTimelineTab)).toHaveLength(0);
    expect(collect(result, ProfileDocumentsTab)).toHaveLength(0);
    expect(collect(result, ProfileOnboardingTab)).toHaveLength(0);
  });

  it("redirects explicit tabs without permission instead of throwing", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.employee.read"]));
    let error = await renderPage({ tab: "timeline" });
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
    expect(mocks.getEmployeeTimeline).not.toHaveBeenCalled();

    vi.clearAllMocks();
    mocks.requireActor.mockResolvedValue(actor(["hris.employee.read"]));
    mocks.getEmployee.mockResolvedValue(detail);
    mocks.resolveActorEmployeeId.mockResolvedValue("emp-other");
    mocks.listMasterValues.mockResolvedValue([]);
    mocks.redirect.mockImplementation((url: string) => {
      throw new RedirectSignal(url);
    });
    error = await renderPage({ tab: "documents" });
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
    expect(mocks.listEmployeeDocuments).not.toHaveBeenCalled();

    vi.clearAllMocks();
    mocks.requireActor.mockResolvedValue(actor(["hris.employee.read"]));
    mocks.getEmployee.mockResolvedValue(detail);
    mocks.resolveActorEmployeeId.mockResolvedValue("emp-other");
    mocks.listMasterValues.mockResolvedValue([]);
    mocks.redirect.mockImplementation((url: string) => {
      throw new RedirectSignal(url);
    });
    error = await renderPage({ tab: "onboarding" });
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
    expect(mocks.listOnboardingTasks).not.toHaveBeenCalled();
  });

  it("allows self-service onboarding without hris.onboarding.read", async () => {
    mocks.requireActor.mockResolvedValue(
      actor(["hris.employee.read", "hris.self.update"]),
    );
    mocks.resolveActorEmployeeId.mockResolvedValue(EMPLOYEE_ID);
    mocks.listOnboardingTasks.mockResolvedValue(tasks);
    const result = await renderPage({ tab: "onboarding" });
    expect(result).not.toBeInstanceOf(Error);
    expect(mocks.listOnboardingTasks).toHaveBeenCalledWith(
      expect.anything(),
      EMPLOYEE_ID,
    );
    const onboarding = collect(result, ProfileOnboardingTab)[0] as {
      props: Record<string, unknown>;
    };
    expect(onboarding.props.isSelf).toBe(true);
    expect(onboarding.props.canManage).toBe(false);
    expect(onboarding.props.canSelfUpdate).toBe(true);
    expect(onboarding.props.canWaive).toBe(false);
  });

  it("redirects to /403 when tab queries fail scope checks", async () => {
    mocks.getEmployeeTimeline.mockRejectedValue(
      new PermissionError("FORBIDDEN_SCOPE", "outside data scope"),
    );
    const error = await renderPage();
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("keeps NOT_FOUND from tab queries on the not-found page", async () => {
    mocks.getEmployeeTimeline.mockRejectedValue(new DomainError("NOT_FOUND"));
    const error = await renderPage();
    expect(error).toBeInstanceOf(NotFoundSignal);
    expect(mocks.notFound).toHaveBeenCalledTimes(1);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
