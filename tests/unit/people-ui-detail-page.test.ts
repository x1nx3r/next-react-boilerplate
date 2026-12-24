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
  getEmployee: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => mocks.redirect(url),
  notFound: () => mocks.notFound(),
}));
vi.mock("@/lib/identity/actor", () => ({
  requireActor: () => mocks.requireActor(),
}));
vi.mock("@/lib/people/employee-queries", () => ({
  getEmployee: (...args: unknown[]) => mocks.getEmployee(...args),
}));
vi.mock("@/components/people/edit-employee-dialog", () => ({
  EditEmployeeDialog: () => null,
}));

import EmployeeDetailPage from "@/app/(app)/people/[id]/page";

function managerActor() {
  return {
    userId: "manager-user",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(["hris.employee.read"]),
    scopes: [],
    impersonation: null,
    requestId: "req-detail-test",
  };
}

async function renderDetail(id = "employee-out-of-scope") {
  return EmployeeDetailPage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve({}),
  }).catch((error: unknown) => error);
}

describe("/people/[id] access errors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireActor.mockResolvedValue(managerActor());
    mocks.redirect.mockImplementation((url: string) => {
      throw new RedirectSignal(url);
    });
    mocks.notFound.mockImplementation(() => {
      throw new NotFoundSignal();
    });
  });

  it("redirects to /403 when getEmployee throws FORBIDDEN_SCOPE for a non-report", async () => {
    mocks.getEmployee.mockRejectedValue(
      new PermissionError("FORBIDDEN_SCOPE", "outside data scope"),
    );
    const error = await renderDetail();
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
    expect(mocks.redirect).toHaveBeenCalledWith("/403");
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it("redirects to /403 for tenant scope violations", async () => {
    mocks.getEmployee.mockRejectedValue(
      new DomainError("TENANT_SCOPE_VIOLATION"),
    );
    const error = await renderDetail();
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/403");
  });

  it("keeps NOT_FOUND mapped to the not-found page", async () => {
    mocks.getEmployee.mockRejectedValue(new DomainError("NOT_FOUND"));
    const error = await renderDetail("missing-id");
    expect(error).toBeInstanceOf(NotFoundSignal);
    expect(mocks.notFound).toHaveBeenCalledTimes(1);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
