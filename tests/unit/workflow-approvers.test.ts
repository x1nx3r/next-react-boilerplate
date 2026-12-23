import { describe, expect, it } from "vitest";
import {
  normalizeApproverIds,
  pickEscalationAssignee,
} from "@/lib/workflow/approvers";
describe("normalizeApproverIds", () => {
  it("dedupes and sorts deterministically", () => {
    expect(
      normalizeApproverIds(["u-b", "u-a", "u-b", "u-c"], {
        requesterUserId: "u-requester",
        allowSelfApproval: false,
      }),
    ).toEqual(["u-a", "u-b", "u-c"]);
  });
  it("excludes the requester unless self approval is allowed", () => {
    expect(
      normalizeApproverIds(["u-b", "u-requester", "u-a"], {
        requesterUserId: "u-requester",
        allowSelfApproval: false,
      }),
    ).toEqual(["u-a", "u-b"]);
    expect(
      normalizeApproverIds(["u-b", "u-requester", "u-a"], {
        requesterUserId: "u-requester",
        allowSelfApproval: true,
      }),
    ).toEqual(["u-a", "u-b", "u-requester"]);
  });
  it("ignores blank ids", () => {
    expect(
      normalizeApproverIds(["", "  ", "u-1"], {
        requesterUserId: null,
        allowSelfApproval: false,
      }),
    ).toEqual(["u-1"]);
  });
});
describe("pickEscalationAssignee", () => {
  it("picks the first sorted candidate not excluded", () => {
    expect(
      pickEscalationAssignee(["u-c", "u-a", "u-b"], ["u-a", "u-requester"]),
    ).toBe("u-b");
  });
  it("returns null when every candidate is excluded", () => {
    expect(pickEscalationAssignee(["u-a"], ["u-a"])).toBeNull();
    expect(pickEscalationAssignee([], [])).toBeNull();
  });
});
