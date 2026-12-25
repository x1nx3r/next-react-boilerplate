import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  services: {
    createVacancy: vi.fn(),
    updateVacancy: vi.fn(),
    publishVacancy: vi.fn(),
    holdVacancy: vi.fn(),
    closeVacancy: vi.fn(),
    archiveVacancy: vi.fn(),
    moveApplicationStage: vi.fn(),
    scheduleInterview: vi.fn(),
    updateInterview: vi.fn(),
    cancelInterview: vi.fn(),
    submitScorecard: vi.fn(),
    createOfferTemplate: vi.fn(),
    updateOfferTemplate: vi.fn(),
    createOffer: vi.fn(),
    sendOffer: vi.fn(),
    convertApplication: vi.fn(),
  },
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("@/lib/safe-action", () => {
  class ActionError extends Error {
    constructor(public code: string) {
      super(code);
      this.name = "ActionError";
    }
  }
  const makeClient = (permission: string | null) => ({
    inputSchema: (schema: { parse: (value: unknown) => unknown }) => ({
      action: (
        handler: (args: {
          parsedInput: unknown;
          ctx: { actor: unknown };
        }) => Promise<unknown>,
      ) => ({ permission, schema, handler }),
    }),
  });
  return {
    ActionError,
    permissionActionClient: (permission: string) => makeClient(permission),
    authActionClient: makeClient(null),
  };
});
vi.mock("@/lib/hiring/vacancies", () => ({
  createVacancy: mocks.services.createVacancy,
  updateVacancy: mocks.services.updateVacancy,
  publishVacancy: mocks.services.publishVacancy,
  holdVacancy: mocks.services.holdVacancy,
  closeVacancy: mocks.services.closeVacancy,
  archiveVacancy: mocks.services.archiveVacancy,
}));
vi.mock("@/lib/hiring/applications", () => ({
  moveApplicationStage: mocks.services.moveApplicationStage,
}));
vi.mock("@/lib/hiring/interviews", () => ({
  scheduleInterview: mocks.services.scheduleInterview,
  updateInterview: mocks.services.updateInterview,
  cancelInterview: mocks.services.cancelInterview,
  submitScorecard: mocks.services.submitScorecard,
}));
vi.mock("@/lib/hiring/offer-templates", () => ({
  createOfferTemplate: mocks.services.createOfferTemplate,
  updateOfferTemplate: mocks.services.updateOfferTemplate,
}));
vi.mock("@/lib/hiring/offers", () => ({
  createOffer: mocks.services.createOffer,
  sendOffer: mocks.services.sendOffer,
}));
vi.mock("@/lib/hiring/convert", () => ({
  convertApplication: mocks.services.convertApplication,
}));

import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import {
  archiveVacancyAction,
  cancelInterviewAction,
  closeVacancyAction,
  convertApplicationAction,
  createOfferAction,
  createOfferTemplateAction,
  createVacancyAction,
  holdVacancyAction,
  moveApplicationStageAction,
  publishVacancyAction,
  scheduleInterviewAction,
  sendOfferAction,
  submitScorecardAction,
  updateInterviewAction,
  updateOfferTemplateAction,
  updateVacancyAction,
} from "@/lib/hiring/ui-actions";

type CapturedAction = {
  permission: string | null;
  schema: { parse: (value: unknown) => unknown };
  handler: (args: {
    parsedInput: unknown;
    ctx: { actor: unknown };
  }) => Promise<unknown>;
};

const actor = { userId: "recruiter-1", tenantId: "tenant-1" };

async function runAction(action: unknown, input: unknown) {
  const captured = action as CapturedAction;
  const parsedInput = captured.schema.parse(input);
  return captured.handler({ parsedInput, ctx: { actor } });
}

const vacancyPayload = {
  companyId: "c1",
  title: "Engineer",
  positionId: null,
  orgUnitId: null,
  employmentTypeId: null,
  headcount: 1,
  description: "Build things",
  requirements: null,
  hiringManagerEmployeeId: null,
  pipelineConfig: [
    { key: "APPLIED", label: "Applied", allowSkip: false, terminal: false },
    { key: "HIRED", label: "Hired", allowSkip: false, terminal: true },
  ],
  scorecardConfig: [{ key: "tech", label: "Tech", weight: 100, maxScore: 5 }],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("hiring UI actions reuse API commands with matching gates and scope keys", () => {
  it("declares the documented permission tokens", () => {
    expect((createVacancyAction as unknown as CapturedAction).permission).toBe(
      "hris.hiring.vacancy.edit",
    );
    expect((updateVacancyAction as unknown as CapturedAction).permission).toBe(
      "hris.hiring.vacancy.edit",
    );
    expect((publishVacancyAction as unknown as CapturedAction).permission).toBe(
      "hris.hiring.vacancy.edit",
    );
    expect((holdVacancyAction as unknown as CapturedAction).permission).toBe(
      "hris.hiring.vacancy.edit",
    );
    expect((closeVacancyAction as unknown as CapturedAction).permission).toBe(
      "hris.hiring.vacancy.edit",
    );
    expect((archiveVacancyAction as unknown as CapturedAction).permission).toBe(
      "hris.hiring.vacancy.edit",
    );
    expect(
      (moveApplicationStageAction as unknown as CapturedAction).permission,
    ).toBeNull();
    expect(
      (scheduleInterviewAction as unknown as CapturedAction).permission,
    ).toBe("hris.hiring.application.manage");
    expect(
      (updateInterviewAction as unknown as CapturedAction).permission,
    ).toBe("hris.hiring.application.manage");
    expect(
      (cancelInterviewAction as unknown as CapturedAction).permission,
    ).toBe("hris.hiring.application.manage");
    expect(
      (submitScorecardAction as unknown as CapturedAction).permission,
    ).toBe("hris.hiring.scorecard.submit");
    expect(
      (createOfferTemplateAction as unknown as CapturedAction).permission,
    ).toBe("hris.hiring.offer.manage");
    expect(
      (updateOfferTemplateAction as unknown as CapturedAction).permission,
    ).toBe("hris.hiring.offer.manage");
    expect((createOfferAction as unknown as CapturedAction).permission).toBe(
      "hris.hiring.offer.manage",
    );
    expect((sendOfferAction as unknown as CapturedAction).permission).toBe(
      "hris.hiring.offer.manage",
    );
    expect(
      (convertApplicationAction as unknown as CapturedAction).permission,
    ).toBe("hris.hiring.convert");
  });

  it("creates and updates vacancies with API scope keys and idempotency", async () => {
    mocks.services.createVacancy.mockResolvedValue({ vacancyId: "v1" });
    const created = await runAction(createVacancyAction, {
      ...vacancyPayload,
      client_request_id: "req-vac",
    });
    expect(created).toEqual({ ok: true, vacancyId: "v1" });
    expect(mocks.services.createVacancy).toHaveBeenCalledWith(
      actor,
      vacancyPayload,
      {
        idempotencyKey: "req-vac",
        scopeKey: "POST /api/v1/hiring/vacancies",
      },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/hiring/vacancies");
    mocks.services.updateVacancy.mockResolvedValue({ vacancyId: "v1" });
    const updatePayload = { ...vacancyPayload };
    delete (updatePayload as { companyId?: string }).companyId;
    await runAction(updateVacancyAction, {
      vacancyId: "v1",
      ...updatePayload,
      client_request_id: "req-vac-update",
    });
    expect(mocks.services.updateVacancy).toHaveBeenCalledWith(
      actor,
      "v1",
      updatePayload,
      {
        idempotencyKey: "req-vac-update",
        scopeKey: "PATCH /api/v1/hiring/vacancies/v1",
      },
    );
  });

  it("forwards vacancy lifecycle transitions with their route scope keys", async () => {
    await runAction(publishVacancyAction, {
      vacancyId: "v1",
      client_request_id: "k1",
    });
    expect(mocks.services.publishVacancy).toHaveBeenCalledWith(
      actor,
      "v1",
      {},
      {
        idempotencyKey: "k1",
        scopeKey: "POST /api/v1/hiring/vacancies/v1/publish",
      },
    );
    await runAction(holdVacancyAction, {
      vacancyId: "v1",
      client_request_id: "k2",
    });
    expect(mocks.services.holdVacancy).toHaveBeenCalledWith(
      actor,
      "v1",
      {},
      {
        idempotencyKey: "k2",
        scopeKey: "POST /api/v1/hiring/vacancies/v1/hold",
      },
    );
    await runAction(archiveVacancyAction, {
      vacancyId: "v1",
      client_request_id: "k3",
    });
    expect(mocks.services.archiveVacancy).toHaveBeenCalledWith(
      actor,
      "v1",
      {},
      {
        idempotencyKey: "k3",
        scopeKey: "POST /api/v1/hiring/vacancies/v1/archive",
      },
    );
    await runAction(closeVacancyAction, {
      vacancyId: "v1",
      reason: "Filled",
      activeApplications: "REJECT",
      client_request_id: "k4",
    });
    expect(mocks.services.closeVacancy).toHaveBeenCalledWith(
      actor,
      "v1",
      { reason: "Filled", activeApplications: "REJECT" },
      {
        idempotencyKey: "k4",
        scopeKey: "POST /api/v1/hiring/vacancies/v1/close",
      },
    );
  });

  it("maps stage moves to the domain payload and relies on command authorization", async () => {
    mocks.services.moveApplicationStage.mockResolvedValue({
      candidateId: "cand-1",
      vacancyId: "v1",
    });
    await runAction(moveApplicationStageAction, {
      applicationId: "app-1",
      targetStage: "REJECTED",
      reason: "Not a fit",
      client_request_id: "k-move",
    });
    expect(mocks.services.moveApplicationStage).toHaveBeenCalledWith(
      actor,
      "app-1",
      { status: "REJECTED", reason: "Not a fit" },
      {
        idempotencyKey: "k-move",
        scopeKey: "POST /api/v1/hiring/applications/app-1/stage",
      },
    );
    await runAction(moveApplicationStageAction, {
      applicationId: "app-1",
      targetStage: "SCREENING",
      reason: "",
      client_request_id: "k-move-2",
    });
    expect(mocks.services.moveApplicationStage).toHaveBeenLastCalledWith(
      actor,
      "app-1",
      { stage: "SCREENING" },
      {
        idempotencyKey: "k-move-2",
        scopeKey: "POST /api/v1/hiring/applications/app-1/stage",
      },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/hiring/candidates/cand-1",
    );
  });

  it("forwards interview and scorecard mutations with idempotency", async () => {
    mocks.services.scheduleInterview.mockResolvedValue({
      candidateId: "cand-1",
      warnings: [{ code: "INTERVIEWER_CONFLICT" }],
    });
    const scheduled = await runAction(scheduleInterviewAction, {
      applicationId: "app-1",
      scheduledAt: "2026-06-01T03:00:00.000Z",
      durationMinutes: 60,
      mode: "ONLINE",
      interviewerEmployeeIds: ["e1"],
      client_request_id: "k-int",
    });
    expect(scheduled).toEqual({ ok: true, warnings: 1 });
    expect(mocks.services.scheduleInterview).toHaveBeenCalledWith(
      actor,
      {
        applicationId: "app-1",
        scheduledAt: "2026-06-01T03:00:00.000Z",
        durationMinutes: 60,
        mode: "ONLINE",
        interviewerEmployeeIds: ["e1"],
      },
      {
        idempotencyKey: "k-int",
        scopeKey: "POST /api/v1/hiring/interviews",
      },
    );
    mocks.services.updateInterview.mockResolvedValue({ candidateId: "cand-1" });
    await runAction(updateInterviewAction, {
      interviewId: "i1",
      scheduledAt: "2026-06-02T03:00:00.000Z",
      durationMinutes: 45,
      mode: "OFFLINE",
      locationOrUrl: null,
      interviewerEmployeeIds: ["e1"],
      client_request_id: "k-int-u",
    });
    expect(mocks.services.updateInterview).toHaveBeenCalledWith(
      actor,
      "i1",
      {
        scheduledAt: "2026-06-02T03:00:00.000Z",
        durationMinutes: 45,
        mode: "OFFLINE",
        locationOrUrl: null,
        interviewerEmployeeIds: ["e1"],
      },
      {
        idempotencyKey: "k-int-u",
        scopeKey: "PATCH /api/v1/hiring/interviews/i1",
      },
    );
    mocks.services.cancelInterview.mockResolvedValue({ candidateId: "cand-1" });
    await runAction(cancelInterviewAction, {
      interviewId: "i1",
      reason: "Reschedule",
      client_request_id: "k-int-c",
    });
    expect(mocks.services.cancelInterview).toHaveBeenCalledWith(
      actor,
      "i1",
      { reason: "Reschedule" },
      {
        idempotencyKey: "k-int-c",
        scopeKey: "POST /api/v1/hiring/interviews/i1/cancel",
      },
    );
    mocks.services.submitScorecard.mockResolvedValue({ scorecardId: "s1" });
    await runAction(submitScorecardAction, {
      interviewId: "i1",
      scores: [{ key: "tech", score: 4, comment: "Strong" }],
      recommendation: "HIRE",
      notes: "Good",
      client_request_id: "k-score",
    });
    expect(mocks.services.submitScorecard).toHaveBeenCalledWith(
      actor,
      "i1",
      {
        scores: [{ key: "tech", score: 4, comment: "Strong" }],
        recommendation: "HIRE",
        notes: "Good",
      },
      {
        idempotencyKey: "k-score",
        scopeKey: "POST /api/v1/hiring/interviews/i1/scorecard",
      },
    );
  });

  it("forwards offer, template and conversion actions with idempotency", async () => {
    mocks.services.createOfferTemplate.mockResolvedValue({ templateId: "t1" });
    await runAction(createOfferTemplateAction, {
      name: "Default",
      bodyTemplate: "Hello",
      active: true,
      client_request_id: "k-tpl",
    });
    expect(mocks.services.createOfferTemplate).toHaveBeenCalledWith(
      actor,
      { name: "Default", bodyTemplate: "Hello", active: true },
      {
        idempotencyKey: "k-tpl",
        scopeKey: "POST /api/v1/hiring/offer-templates",
      },
    );
    mocks.services.updateOfferTemplate.mockResolvedValue({ templateId: "t1" });
    await runAction(updateOfferTemplateAction, {
      templateId: "t1",
      name: "Default 2",
      client_request_id: "k-tpl-u",
    });
    expect(mocks.services.updateOfferTemplate).toHaveBeenCalledWith(
      actor,
      "t1",
      { name: "Default 2" },
      {
        idempotencyKey: "k-tpl-u",
        scopeKey: "PATCH /api/v1/hiring/offer-templates/t1",
      },
    );
    mocks.services.createOffer.mockResolvedValue({
      offerId: "o1",
      candidateId: "cand-1",
    });
    const offerPayload = {
      applicationId: "app-1",
      proposedStartDate: "2026-07-01",
      status: "DRAFT" as const,
    };
    await runAction(createOfferAction, {
      ...offerPayload,
      client_request_id: "k-offer",
    });
    expect(mocks.services.createOffer).toHaveBeenCalledWith(
      actor,
      offerPayload,
      {
        idempotencyKey: "k-offer",
        scopeKey: "POST /api/v1/hiring/offers",
      },
    );
    mocks.services.sendOffer.mockResolvedValue({ candidateId: "cand-1" });
    await runAction(sendOfferAction, {
      offerId: "o1",
      deliveryChannel: "PORTAL",
      client_request_id: "k-send",
    });
    expect(mocks.services.sendOffer).toHaveBeenCalledWith(
      actor,
      "o1",
      { deliveryChannel: "PORTAL" },
      {
        idempotencyKey: "k-send",
        scopeKey: "POST /api/v1/hiring/offers/o1/send",
      },
    );
    mocks.services.convertApplication.mockResolvedValue({
      candidateId: "cand-1",
      alreadyConverted: false,
      employeeCode: "E0001",
    });
    const converted = await runAction(convertApplicationAction, {
      applicationId: "app-1",
      startDate: "2026-07-01",
      client_request_id: "k-conv",
    });
    expect(converted).toEqual({
      ok: true,
      alreadyConverted: false,
      employeeCode: "E0001",
    });
    expect(mocks.services.convertApplication).toHaveBeenCalledWith(
      actor,
      "app-1",
      { startDate: "2026-07-01" },
      {
        idempotencyKey: "k-conv",
        scopeKey: "POST /api/v1/hiring/applications/app-1/convert",
      },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/people");
  });

  it("maps permission, scope and domain failures to translated action errors", async () => {
    mocks.services.createVacancy.mockRejectedValueOnce(
      new PermissionError("FORBIDDEN_SCOPE"),
    );
    await expect(
      runAction(createVacancyAction, {
        ...vacancyPayload,
        client_request_id: "k-e1",
      }),
    ).rejects.toMatchObject({ code: "errors.forbidden" });
    mocks.services.createVacancy.mockRejectedValueOnce(
      new DomainError("TENANT_SCOPE_VIOLATION"),
    );
    await expect(
      runAction(createVacancyAction, {
        ...vacancyPayload,
        client_request_id: "k-e2",
      }),
    ).rejects.toMatchObject({ code: "errors.forbidden" });
    mocks.services.createVacancy.mockRejectedValueOnce(
      new DomainError("PIPELINE_CONFIG_INVALID"),
    );
    await expect(
      runAction(createVacancyAction, {
        ...vacancyPayload,
        client_request_id: "k-e3",
      }),
    ).rejects.toMatchObject({ code: "errors.PIPELINE_CONFIG_INVALID" });
    mocks.services.createVacancy.mockRejectedValueOnce(
      new DomainError("MYSTERY"),
    );
    await expect(
      runAction(createVacancyAction, {
        ...vacancyPayload,
        client_request_id: "k-e4",
      }),
    ).rejects.toMatchObject({ code: "errors.unexpected" });
    mocks.services.createVacancy.mockRejectedValueOnce(new Error("boom"));
    await expect(
      runAction(createVacancyAction, {
        ...vacancyPayload,
        client_request_id: "k-e5",
      }),
    ).rejects.toMatchObject({ code: "errors.unexpected" });
  });
});
