import { describe, expect, it } from "vitest";
import { WorkflowType } from "@/generated/prisma/client";
import {
  getCompletionHandler,
  registerCompletionHandler,
} from "@/lib/workflow/completion";
describe("completion handler registry", () => {
  it("registers a default runtime handler for every workflow type", () => {
    for (const type of Object.values(WorkflowType)) {
      expect(typeof getCompletionHandler(type)).toBe("function");
    }
  });
  it("lets a registered handler replace the default for its type", () => {
    const original = getCompletionHandler(WorkflowType.ONBOARDING_WAIVER);
    const custom = () => undefined;
    try {
      registerCompletionHandler(WorkflowType.ONBOARDING_WAIVER, custom);
      expect(getCompletionHandler(WorkflowType.ONBOARDING_WAIVER)).toBe(custom);
    } finally {
      if (original) {
        registerCompletionHandler(WorkflowType.ONBOARDING_WAIVER, original);
      }
    }
  });
});
