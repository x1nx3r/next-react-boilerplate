import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/platform/errors";
import {
  assertPublishableVacancyConfig,
  DEFAULT_HIRING_SOURCES,
  DEFAULT_PIPELINE_STAGES,
  evaluateStageMove,
  firstStageKey,
  isTerminalApplicationStatus,
  normalizeHiringSources,
  normalizePipelineConfig,
  normalizePublicStageLabels,
  normalizeScorecardConfig,
  resolveDefaultPipeline,
  resolvePublicStageLabel,
  stageLabelFor,
  vacancyTransitionTarget,
} from "@/lib/hiring/state";
function captureError(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError");
}
describe("vacancy state machine", () => {
  it("allows only documented transitions", () => {
    expect(vacancyTransitionTarget("DRAFT", "PUBLISH")).toBe("OPEN");
    expect(vacancyTransitionTarget("DRAFT", "ARCHIVE")).toBe("ARCHIVED");
    expect(vacancyTransitionTarget("OPEN", "HOLD")).toBe("ON_HOLD");
    expect(vacancyTransitionTarget("OPEN", "CLOSE")).toBe("CLOSED");
    expect(vacancyTransitionTarget("ON_HOLD", "PUBLISH")).toBe("OPEN");
    expect(vacancyTransitionTarget("ON_HOLD", "CLOSE")).toBe("CLOSED");
    expect(vacancyTransitionTarget("CLOSED", "ARCHIVE")).toBe("ARCHIVED");
    expect(vacancyTransitionTarget("ARCHIVED", "PUBLISH")).toBeNull();
    expect(vacancyTransitionTarget("OPEN", "PUBLISH")).toBeNull();
    expect(vacancyTransitionTarget("DRAFT", "CLOSE")).toBeNull();
    expect(vacancyTransitionTarget("ON_HOLD", "HOLD")).toBeNull();
    expect(vacancyTransitionTarget("OPEN", "ARCHIVE")).toBeNull();
  });
});
describe("pipeline config", () => {
  it("normalizes string stages with humanized labels", () => {
    const stages = normalizePipelineConfig(["applied", "user_review", "hired"]);
    expect(stages.map((stage) => stage.key)).toEqual([
      "APPLIED",
      "USER_REVIEW",
      "HIRED",
    ]);
    expect(stages[1].label).toBe("User Review");
    expect(stages[2].terminal).toBe(true);
    expect(stages[0].allowSkip).toBe(false);
  });
  it("normalizes object stages including allowSkip", () => {
    const stages = normalizePipelineConfig([
      { key: "APPLIED", label: "Applied" },
      { key: "INTERVIEW", allowSkip: true },
      "HIRED",
    ]);
    expect(stages[1].allowSkip).toBe(true);
    expect(stages[1].label).toBe("Interview");
  });
  it("rejects malformed pipeline config with PIPELINE_CONFIG_INVALID", () => {
    expect(captureError(() => normalizePipelineConfig("nope")).code).toBe(
      "PIPELINE_CONFIG_INVALID",
    );
    expect(captureError(() => normalizePipelineConfig([])).code).toBe(
      "PIPELINE_CONFIG_INVALID",
    );
    expect(
      captureError(() => normalizePipelineConfig(["APPLIED", "APPLIED"]))
        .fields,
    ).toEqual({ pipelineConfig: "duplicate_stage_APPLIED" });
    const badKey = captureError(() => normalizePipelineConfig(["1BAD"]));
    expect(badKey.code).toBe("PIPELINE_CONFIG_INVALID");
    expect(badKey.fields).toEqual({ pipelineConfig: "stage_0_invalid_key" });
  });
  it("falls back to the documented default pipeline", () => {
    expect(resolveDefaultPipeline(undefined).map((s) => s.key)).toEqual([
      ...DEFAULT_PIPELINE_STAGES,
    ]);
    expect(resolveDefaultPipeline("broken").map((s) => s.key)).toEqual([
      ...DEFAULT_PIPELINE_STAGES,
    ]);
    expect(resolveDefaultPipeline(["APPLIED", "HIRED"]).length).toBe(2);
  });
  it("firstStageKey returns the first configured stage", () => {
    expect(firstStageKey(["APPLIED", "HIRED"])).toBe("APPLIED");
    expect(firstStageKey([{ key: "SCREENING" }, "HIRED"])).toBe("SCREENING");
  });
});
describe("scorecard config", () => {
  it("normalizes valid criteria and accepts an empty list", () => {
    expect(normalizeScorecardConfig(undefined)).toEqual([]);
    expect(
      normalizeScorecardConfig([
        { key: "comm", label: "Communication", weight: 40, maxScore: 5 },
      ]),
    ).toEqual([
      { key: "comm", label: "Communication", weight: 40, maxScore: 5 },
    ]);
  });
  it("rejects invalid criteria", () => {
    expect(
      captureError(() =>
        normalizeScorecardConfig([
          { key: "a", label: "A", weight: 0, maxScore: 5 },
        ]),
      ).fields,
    ).toEqual({ scorecardConfig: "criterion_0_invalid_weight" });
    expect(
      captureError(() =>
        normalizeScorecardConfig([
          { key: "a", label: "A", weight: 1, maxScore: 5 },
          { key: "A", label: "B", weight: 1, maxScore: 5 },
        ]),
      ).fields,
    ).toEqual({ scorecardConfig: "duplicate_criterion_A" });
    expect(captureError(() => normalizeScorecardConfig({})).code).toBe(
      "PIPELINE_CONFIG_INVALID",
    );
  });
});
describe("publishable vacancy config", () => {
  it("accepts APPLIED+HIRED pipeline and non-empty scorecard", () => {
    const result = assertPublishableVacancyConfig(
      ["APPLIED", "SCREENING", "HIRED"],
      [{ key: "fit", label: "Fit", weight: 100, maxScore: 5 }],
    );
    expect(result.pipeline.length).toBe(3);
    expect(result.scorecard.length).toBe(1);
  });
  it("requires APPLIED and HIRED in order and a scorecard config", () => {
    const missingHired = captureError(() =>
      assertPublishableVacancyConfig(
        ["APPLIED", "SCREENING"],
        [{ key: "fit", label: "Fit", weight: 100, maxScore: 5 }],
      ),
    );
    expect(missingHired.code).toBe("PIPELINE_CONFIG_INVALID");
    expect(missingHired.fields).toEqual({
      pipelineConfig: "requires_applied_and_hired",
    });
    const ordered = captureError(() =>
      assertPublishableVacancyConfig(
        ["HIRED", "APPLIED"],
        [{ key: "fit", label: "Fit", weight: 100, maxScore: 5 }],
      ),
    );
    expect(ordered.fields).toEqual({ pipelineConfig: "hired_after_applied" });
    const noScorecard = captureError(() =>
      assertPublishableVacancyConfig(["APPLIED", "HIRED"], []),
    );
    expect(noScorecard.fields).toEqual({
      scorecardConfig: "must_not_be_empty",
    });
  });
});
describe("application stage machine", () => {
  const pipeline = [
    "APPLIED",
    "SCREENING",
    "INTERVIEW",
    "ASSESSMENT",
    "USER_REVIEW",
    "OFFER",
    "HIRED",
  ];
  it("detects terminal statuses", () => {
    expect(isTerminalApplicationStatus("IN_PROGRESS")).toBe(false);
    expect(isTerminalApplicationStatus("HIRED")).toBe(true);
    expect(isTerminalApplicationStatus("REJECTED")).toBe(true);
    expect(isTerminalApplicationStatus("WITHDRAWN")).toBe(true);
  });
  it("allows adjacent forward moves", () => {
    const decision = evaluateStageMove({
      pipeline,
      currentStage: "APPLIED",
      currentStatus: "IN_PROGRESS",
      target: "screening",
    });
    expect(decision).toEqual({
      nextStage: "SCREENING",
      nextStatus: "IN_PROGRESS",
      requiresAcceptedOffer: false,
      enqueueHired: false,
    });
  });
  it("rejects skipping unless the target stage permits skip", () => {
    const denied = captureError(() =>
      evaluateStageMove({
        pipeline,
        currentStage: "APPLIED",
        currentStatus: "IN_PROGRESS",
        target: "INTERVIEW",
      }),
    );
    expect(denied.code).toBe("STAGE_TRANSITION_INVALID");
    expect(denied.fields).toEqual({ stage: "skip_not_allowed" });
    const allowed = evaluateStageMove({
      pipeline: ["APPLIED", { key: "INTERVIEW", allowSkip: true }, "HIRED"],
      currentStage: "APPLIED",
      currentStatus: "IN_PROGRESS",
      target: "INTERVIEW",
    });
    expect(allowed.nextStage).toBe("INTERVIEW");
    expect(allowed.nextStatus).toBe("IN_PROGRESS");
  });
  it("rejects backward, unknown and terminal-application moves", () => {
    expect(
      captureError(() =>
        evaluateStageMove({
          pipeline,
          currentStage: "SCREENING",
          currentStatus: "IN_PROGRESS",
          target: "APPLIED",
        }),
      ).fields,
    ).toEqual({ stage: "backward_transition" });
    expect(
      captureError(() =>
        evaluateStageMove({
          pipeline,
          currentStage: "APPLIED",
          currentStatus: "IN_PROGRESS",
          target: "GHOST",
        }),
      ).fields,
    ).toEqual({ stage: "unknown_stage" });
    expect(
      captureError(() =>
        evaluateStageMove({
          pipeline,
          currentStage: "APPLIED",
          currentStatus: "REJECTED",
          target: "SCREENING",
        }),
      ).fields,
    ).toEqual({ status: "application_terminal" });
  });
  it("requires a reason for rejection and withdrawal", () => {
    expect(
      captureError(() =>
        evaluateStageMove({
          pipeline,
          currentStage: "SCREENING",
          currentStatus: "IN_PROGRESS",
          target: "REJECTED",
        }),
      ).fields,
    ).toEqual({ reason: "required" });
    const decision = evaluateStageMove({
      pipeline,
      currentStage: "SCREENING",
      currentStatus: "IN_PROGRESS",
      target: "REJECTED",
      reason: "Not a fit",
    });
    expect(decision).toEqual({
      nextStage: "SCREENING",
      nextStatus: "REJECTED",
      requiresAcceptedOffer: false,
      enqueueHired: false,
    });
    const withdrawn = evaluateStageMove({
      pipeline,
      currentStage: "APPLIED",
      currentStatus: "IN_PROGRESS",
      target: "WITHDRAWN",
      reason: "Candidate withdrew",
    });
    expect(withdrawn.nextStatus).toBe("WITHDRAWN");
  });
  it("requires a reason for HIRED moves and flags the offer guard and candidate.hired", () => {
    expect(
      captureError(() =>
        evaluateStageMove({
          pipeline,
          currentStage: "OFFER",
          currentStatus: "IN_PROGRESS",
          target: "HIRED",
        }),
      ).fields,
    ).toEqual({ reason: "required" });
    const decision = evaluateStageMove({
      pipeline,
      currentStage: "OFFER",
      currentStatus: "IN_PROGRESS",
      target: "HIRED",
      reason: "Offer accepted",
    });
    expect(decision).toEqual({
      nextStage: "HIRED",
      nextStatus: "HIRED",
      requiresAcceptedOffer: true,
      enqueueHired: true,
    });
  });
});
describe("sources and public stage labels", () => {
  it("normalizes sources and falls back to defaults", () => {
    expect(
      normalizeHiringSources(["referral", "REFERRAL", " social "]),
    ).toEqual(["REFERRAL", "SOCIAL"]);
    expect(normalizeHiringSources(undefined)).toEqual([
      ...DEFAULT_HIRING_SOURCES,
    ]);
    expect(normalizeHiringSources([])).toEqual([...DEFAULT_HIRING_SOURCES]);
  });
  it("merges custom labels over the documented defaults", () => {
    const labels = normalizePublicStageLabels({ applied: "Applied" });
    expect(labels.applied).toBe("Applied");
    expect(labels.rejected).toBe("Belum sesuai");
  });
  it("maps stage/status to public labels without exposing internal notes", () => {
    expect(
      resolvePublicStageLabel({
        stage: "APPLIED",
        status: "IN_PROGRESS",
      }),
    ).toBe("Diterima");
    expect(
      resolvePublicStageLabel({
        stage: "SCREENING",
        status: "IN_PROGRESS",
      }),
    ).toBe("Sedang ditinjau");
    expect(
      resolvePublicStageLabel({
        stage: "APPLIED",
        status: "REJECTED",
      }),
    ).toBe("Belum sesuai");
    expect(
      resolvePublicStageLabel({
        stage: "HIRED",
        status: "HIRED",
      }),
    ).toBe("Diterima kerja");
    expect(
      resolvePublicStageLabel({
        stage: "USER_REVIEW",
        status: "IN_PROGRESS",
        fallbackLabel: "User Review",
      }),
    ).toBe("User Review");
    expect(
      resolvePublicStageLabel({
        stage: "ASSESSMENT",
        status: "IN_PROGRESS",
        labels: { assessment: "Tahap penilaian" },
      }),
    ).toBe("Tahap penilaian");
    expect(stageLabelFor(["APPLIED", "SCREENING"], "screening")).toBe(
      "Screening",
    );
    expect(stageLabelFor("broken", "SCREENING")).toBeNull();
  });
});
