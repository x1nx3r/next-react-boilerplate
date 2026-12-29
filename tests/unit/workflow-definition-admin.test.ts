import { describe, expect, it } from "vitest";
import {
  buildWorkflowConfigPayload,
  formValuesFromDefinition,
  workflowFormSchema,
  type WorkflowDefinitionAdminRow,
  type WorkflowFormValues,
} from "@/components/admin/workflow-definition-helpers";

const activeApproval: WorkflowDefinitionAdminRow = {
  type: "EMPLOYMENT_EVENT",
  active: {
    id: "wf-2",
    version: 2,
    updatedAt: "2026-12-29T00:00:00.000Z",
    config: {
      steps: [
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          slaHours: 72,
        },
      ],
      allowSelfApproval: false,
    },
  },
  fallbackConfig: null,
  versionCount: 2,
};

describe("workflow definition admin helpers", () => {
  it("loads an active approval definition into form values", () => {
    const values = formValuesFromDefinition(activeApproval);
    expect(values.requireApproval).toBe(true);
    expect(values.allowSelfApproval).toBe(false);
    expect(values.steps).toEqual([
      {
        key: "hrd",
        mode: "SEQUENTIAL",
        approverSource: "ROLE",
        roleCode: "HRIS-ROLE-003",
        userId: "",
        slaHours: "72",
        escalateAfterHours: "",
        escalationRoleCode: "",
      },
    ]);
  });

  it("restores prior steps when approval is disabled", () => {
    const values = formValuesFromDefinition({
      type: "EMPLOYMENT_EVENT",
      active: {
        id: "wf-3",
        version: 3,
        updatedAt: "2026-12-30T00:00:00.000Z",
        config: { steps: [], allowSelfApproval: false },
      },
      fallbackConfig: activeApproval.active!.config,
      versionCount: 3,
    });
    expect(values.requireApproval).toBe(false);
    expect(values.steps).toHaveLength(1);
    expect(values.steps[0].roleCode).toBe("HRIS-ROLE-003");
  });

  it("builds a zero-step payload when approval is disabled", () => {
    const values: WorkflowFormValues = {
      requireApproval: false,
      allowSelfApproval: false,
      scopeCompanyId: "",
      steps: [
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          userId: "",
          slaHours: "72",
          escalateAfterHours: "",
          escalationRoleCode: "",
        },
      ],
    };
    expect(workflowFormSchema.safeParse(values).success).toBe(true);
    expect(buildWorkflowConfigPayload(values)).toEqual({
      steps: [],
      allowSelfApproval: false,
    });
  });

  it("trims and validates an approval step", () => {
    const payload = buildWorkflowConfigPayload({
      requireApproval: true,
      allowSelfApproval: true,
      scopeCompanyId: " company-1 ",
      steps: [
        {
          key: " manager ",
          mode: "PARALLEL",
          approverSource: "MANAGER",
          roleCode: "ignored",
          userId: "",
          slaHours: "48",
          escalateAfterHours: "",
          escalationRoleCode: "",
        },
      ],
    });
    expect(payload).toEqual({
      steps: [
        {
          key: "manager",
          mode: "PARALLEL",
          approverSource: "MANAGER",
          assigneeStrategy: "ANY",
          slaHours: 48,
        },
      ],
      allowSelfApproval: true,
      scopeCompanyId: "company-1",
    });
  });

  it("ignores invalid step fields while approval is disabled", () => {
    const parsed = workflowFormSchema.safeParse({
      requireApproval: false,
      allowSelfApproval: false,
      scopeCompanyId: "",
      steps: [
        {
          key: "",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "",
          userId: "",
          slaHours: "-3",
          escalateAfterHours: "nope",
          escalationRoleCode: "",
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects missing roles, duplicate keys and invalid hours when approval is enabled", () => {
    const parsed = workflowFormSchema.safeParse({
      requireApproval: true,
      allowSelfApproval: false,
      scopeCompanyId: "",
      steps: [
        {
          key: "HRD",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "",
          userId: "",
          slaHours: "-3",
          escalateAfterHours: "nope",
          escalationRoleCode: "",
        },
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "USER",
          roleCode: "",
          userId: "",
          slaHours: "24",
          escalateAfterHours: "",
          escalationRoleCode: "",
        },
      ],
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const paths = parsed.error.issues.map((issue) => issue.path.join("."));
    expect(paths).toContain("steps.0.roleCode");
    expect(paths).toContain("steps.0.slaHours");
    expect(paths).toContain("steps.0.escalateAfterHours");
    expect(paths).toContain("steps.1.key");
    expect(paths).toContain("steps.1.userId");
  });
});
