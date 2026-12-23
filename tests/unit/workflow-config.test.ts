import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/platform/errors";
import { parseWorkflowDefinitionConfig } from "@/lib/workflow/definitions";
function captureError(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError to be thrown.");
}
describe("parseWorkflowDefinitionConfig", () => {
  it("parses the documented config shape and applies defaults", () => {
    const config = parseWorkflowDefinitionConfig({
      steps: [
        {
          key: "manager",
          mode: "SEQUENTIAL",
          approverSource: "MANAGER",
          slaHours: 48,
        },
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          slaHours: 72,
          escalateAfterHours: 96,
          escalationRoleCode: "HRIS-ROLE-002",
        },
        {
          key: "named",
          mode: "PARALLEL",
          approverSource: "USER",
          userId: "user-1",
        },
      ],
    });
    expect(config.allowSelfApproval).toBe(false);
    expect(config.steps).toHaveLength(3);
    expect(config.steps[0].assigneeStrategy).toBe("ANY");
    expect(config.steps[0].slaHours).toBe(48);
    expect(config.steps[1].roleCode).toBe("HRIS-ROLE-003");
    expect(config.steps[1].escalateAfterHours).toBe(96);
    expect(config.steps[1].escalationRoleCode).toBe("HRIS-ROLE-002");
    expect(config.steps[2].userId).toBe("user-1");
  });
  it("accepts a zero-step definition and explicit allowSelfApproval", () => {
    const config = parseWorkflowDefinitionConfig({
      steps: [],
      allowSelfApproval: true,
    });
    expect(config.steps).toEqual([]);
    expect(config.allowSelfApproval).toBe(true);
  });
  it("requires steps to be an array", () => {
    const error = captureError(() =>
      parseWorkflowDefinitionConfig({ allowSelfApproval: false }),
    );
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.fields?.steps).toBeTruthy();
  });
  it("requires roleCode for ROLE and userId for USER sources", () => {
    const roleError = captureError(() =>
      parseWorkflowDefinitionConfig({
        steps: [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
          },
        ],
      }),
    );
    expect(roleError.code).toBe("VALIDATION_FAILED");
    expect(roleError.fields?.["steps.0.roleCode"]).toBe(
      "required_for_role_source",
    );
    const userError = captureError(() =>
      parseWorkflowDefinitionConfig({
        steps: [
          {
            key: "named",
            mode: "SEQUENTIAL",
            approverSource: "USER",
          },
        ],
      }),
    );
    expect(userError.fields?.["steps.0.userId"]).toBe(
      "required_for_user_source",
    );
  });
  it("rejects duplicate step keys", () => {
    const error = captureError(() =>
      parseWorkflowDefinitionConfig({
        steps: [
          {
            key: "manager",
            mode: "SEQUENTIAL",
            approverSource: "MANAGER",
          },
          {
            key: "manager",
            mode: "PARALLEL",
            approverSource: "MANAGER",
          },
        ],
      }),
    );
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.fields?.["steps.1.key"]).toBe("duplicate_step_key");
  });
  it("rejects invalid modes, sources, strategies and timing values", () => {
    const badMode = captureError(() =>
      parseWorkflowDefinitionConfig({
        steps: [
          {
            key: "a",
            mode: "SERIAL",
            approverSource: "MANAGER",
          },
        ],
      }),
    );
    expect(badMode.fields?.["steps.0.mode"]).toBe("invalid_step_mode");
    const badSource = captureError(() =>
      parseWorkflowDefinitionConfig({
        steps: [
          {
            key: "a",
            mode: "SEQUENTIAL",
            approverSource: "CHIEF",
          },
        ],
      }),
    );
    expect(badSource.fields?.["steps.0.approverSource"]).toBe(
      "invalid_approver_source",
    );
    const badTiming = captureError(() =>
      parseWorkflowDefinitionConfig({
        steps: [
          {
            key: "a",
            mode: "SEQUENTIAL",
            approverSource: "MANAGER",
            slaHours: 0,
            escalateAfterHours: -1,
          },
        ],
      }),
    );
    expect(badTiming.fields?.["steps.0.slaHours"]).toBe("must_be_positive");
    expect(badTiming.fields?.["steps.0.escalateAfterHours"]).toBe(
      "must_be_positive",
    );
    const badStrategy = captureError(() =>
      parseWorkflowDefinitionConfig({
        steps: [
          {
            key: "a",
            mode: "SEQUENTIAL",
            approverSource: "MANAGER",
            assigneeStrategy: "ALL",
          },
        ],
      }),
    );
    expect(badStrategy.fields?.["steps.0.assigneeStrategy"]).toBe(
      "invalid_assignee_strategy",
    );
  });
  it("rejects malformed config roots", () => {
    for (const input of [null, undefined, "steps", [], { steps: "x" }]) {
      const error = captureError(() => parseWorkflowDefinitionConfig(input));
      expect(error.code).toBe("VALIDATION_FAILED");
    }
  });
});
