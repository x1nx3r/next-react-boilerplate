import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  approvalActionTranslationKey,
  approvalTaskStatusTranslationKey,
  correctionStatusTranslationKey,
  isWorkflowActionType,
  workflowStepTranslationKey,
  WORKFLOW_ACTION_TYPE_VALUES,
  WORKFLOW_STEP_KEYS,
  WORKFLOW_TASK_STATUS_VALUES,
} from "@/components/attendance/helpers";

type Messages = Record<string, unknown>;

function readMessages(locale: "en" | "id"): Messages {
  return JSON.parse(
    readFileSync(
      path.join(process.cwd(), "src/messages", `${locale}.json`),
      "utf8",
    ),
  ) as Messages;
}

function getMessage(messages: Messages, key: string): unknown {
  return key.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[segment];
  }, messages);
}

describe("approval center enum translations", () => {
  it("maps task statuses, correction statuses and workflow actions to message keys", () => {
    for (const value of WORKFLOW_TASK_STATUS_VALUES) {
      expect(approvalTaskStatusTranslationKey(value)).toBe(
        `taskStatuses.${value}`,
      );
    }
    for (const value of WORKFLOW_ACTION_TYPE_VALUES) {
      expect(isWorkflowActionType(value)).toBe(true);
      expect(approvalActionTranslationKey(value)).toBe(
        `workflowActions.${value}`,
      );
    }
    for (const value of [
      "PENDING",
      "APPROVED",
      "REJECTED",
      "RETURNED",
      "CANCELLED",
    ]) {
      expect(correctionStatusTranslationKey(value)).toBe(
        `correctionStatuses.${value}`,
      );
    }
    for (const value of WORKFLOW_STEP_KEYS) {
      expect(workflowStepTranslationKey(value)).toBe(`stepKeys.${value}`);
    }
    expect(approvalTaskStatusTranslationKey("BOGUS")).toBeNull();
    expect(approvalActionTranslationKey("BOGUS")).toBeNull();
    expect(correctionStatusTranslationKey("BOGUS")).toBeNull();
    expect(workflowStepTranslationKey("BOGUS")).toBeNull();
    expect(workflowStepTranslationKey(null)).toBeNull();
    expect(isWorkflowActionType("BOGUS")).toBe(false);
  });

  it("ships non-empty en/id message keys for every approval enum value", () => {
    const en = readMessages("en");
    const id = readMessages("id");
    const keys = [
      ...WORKFLOW_TASK_STATUS_VALUES.map(
        (value) => `approvals.taskStatuses.${value}`,
      ),
      ...WORKFLOW_ACTION_TYPE_VALUES.map(
        (value) => `approvals.workflowActions.${value}`,
      ),
      ...["PENDING", "APPROVED", "REJECTED", "RETURNED", "CANCELLED"].map(
        (value) => `approvals.correctionStatuses.${value}`,
      ),
      ...WORKFLOW_STEP_KEYS.map((value) => `approvals.stepKeys.${value}`),
    ];
    for (const key of keys) {
      const enValue = getMessage(en, key);
      const idValue = getMessage(id, key);
      expect(typeof enValue).toBe("string");
      expect(typeof idValue).toBe("string");
      expect((enValue as string).trim().length).toBeGreaterThan(0);
      expect((idValue as string).trim().length).toBeGreaterThan(0);
    }
  });

  it("wires the approval pages to the translation key helpers", () => {
    const listSource = readFileSync(
      path.join(process.cwd(), "src/app/(app)/approvals/page.tsx"),
      "utf8",
    );
    const detailSource = readFileSync(
      path.join(process.cwd(), "src/app/(app)/approvals/[id]/page.tsx"),
      "utf8",
    );
    expect(listSource).toContain("correctionStatusTranslationKey(");
    expect(listSource).not.toContain("<dd>{item.correction.status}</dd>");
    expect(detailSource).toContain("approvalTaskStatusTranslationKey(");
    expect(detailSource).toContain("approvalActionTranslationKey(");
    expect(detailSource).toContain("workflowStepTranslationKey(");
    expect(detailSource).not.toContain("{task.status}</Badge>");
    expect(detailSource).not.toContain("{action.action}</span>");
  });
});
