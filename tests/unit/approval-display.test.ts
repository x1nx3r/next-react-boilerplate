import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildApprovalDisplayDirectory,
  formatApprovalEmployeeLabel,
  formatApprovalUserLabel,
} from "@/components/attendance/approval-display";

describe("approval display labels", () => {
  it("formats user names with email and falls back safely", () => {
    expect(
      formatApprovalUserLabel({
        id: "user-1",
        name: "Platform Admin",
        email: "platform@stc.com",
      }),
    ).toBe("Platform Admin (platform@stc.com)");
    expect(
      formatApprovalUserLabel({
        id: "user-2",
        name: "  ",
        email: "hr@stc.com",
      }),
    ).toBe("hr@stc.com");
    expect(
      formatApprovalUserLabel({ id: "user-3", name: "HR Admin", email: " " }),
    ).toBe("HR Admin");
    expect(formatApprovalUserLabel({ id: "user-4", name: "", email: "" })).toBe(
      "—",
    );
  });

  it("formats employees with preferred or legal name and code", () => {
    expect(
      formatApprovalEmployeeLabel({
        id: "emp-1",
        employeeCode: "STC-00013",
        person: {
          legalName: "Muhammad Mega Nugraha",
          preferredName: "Mega",
        },
      }),
    ).toBe("Mega (STC-00013)");
    expect(
      formatApprovalEmployeeLabel({
        id: "emp-2",
        employeeCode: "STC-00014",
        person: { legalName: "Kresna", preferredName: null },
      }),
    ).toBe("Kresna (STC-00014)");
    expect(
      formatApprovalEmployeeLabel({
        id: "emp-3",
        employeeCode: "STC-00015",
        person: { legalName: "" },
      }),
    ).toBe("STC-00015");
  });

  it("builds lookup maps from user and employee identities", () => {
    const directory = buildApprovalDisplayDirectory(
      [{ id: "user-1", name: "Platform Admin", email: "platform@stc.com" }],
      [
        {
          id: "emp-1",
          employeeCode: "STC-00013",
          person: { legalName: "Muhammad Mega Nugraha", preferredName: null },
        },
      ],
    );
    expect(directory.users.get("user-1")).toBe(
      "Platform Admin (platform@stc.com)",
    );
    expect(directory.employees.get("emp-1")).toBe(
      "Muhammad Mega Nugraha (STC-00013)",
    );
    expect(directory.users.get("missing")).toBeUndefined();
  });

  it("keeps raw workflow, user and employee ids out of the approval detail view", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/(app)/approvals/[id]/page.tsx"),
      "utf8",
    );
    expect(source).toContain("getApprovalDisplayDirectory(actor");
    for (const raw of [
      "{instance.requestedBy}",
      "{leave.employeeId}",
      "{leave.requestedBy}",
      "{correction.employeeId}",
      "{correction.requestedBy}",
      "{employmentEvent.createdBy}",
      "{task.assigneeUserId ??",
      "{action.actorUserId}",
      't("description", { id: instance.id })',
    ]) {
      expect(source, raw).not.toContain(raw);
    }
  });
});
