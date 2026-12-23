import { describe, expect, it } from "vitest";
import { getRegisteredJobNames, resetJobs } from "@/lib/platform/jobs";
import { renderTemplate } from "@/lib/notifications/templates";

describe("renderTemplate", () => {
  it("replaces known placeholders", () => {
    expect(
      renderTemplate("Leave {{leave_request_id}} for {{name}} approved.", {
        leave_request_id: "LV-1",
        name: "Budi",
      }),
    ).toBe("Leave LV-1 for Budi approved.");
  });

  it("leaves unknown placeholders literal and renders null as empty", () => {
    expect(
      renderTemplate("Hello {{unknown}} and {{known}}", { known: "world" }),
    ).toBe("Hello {{unknown}} and world");
    expect(renderTemplate("Value: {{maybe}}", { maybe: null })).toBe("Value: ");
    expect(renderTemplate("No variables {{x}}", undefined)).toBe(
      "No variables {{x}}",
    );
  });

  it("supports dotted paths for nested variables", () => {
    expect(
      renderTemplate("Employee {{employee.name}}", {
        employee: { name: "Sari" },
      }),
    ).toBe("Employee Sari");
    expect(
      renderTemplate("Missing {{employee.email}}", {
        employee: { name: "Sari" },
      }),
    ).toBe("Missing {{employee.email}}");
  });
});

describe("notification.retry job registration", () => {
  it("is registered as a built-in job", () => {
    resetJobs();
    expect(getRegisteredJobNames()).toContain("notification.retry");
  });
});
