import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

describe("employee attendance calendar", () => {
  it("reuses the same month calendar for self-service and HR profile views", () => {
    const historyPage = read("src/app/(app)/me/attendance/history/page.tsx");
    const employeeTab = read(
      "src/components/attendance/employee-attendance-tab.tsx",
    );
    const calendar = read(
      "src/components/attendance/attendance-month-calendar.tsx",
    );
    expect(historyPage).toContain("AttendanceMonthCalendar");
    expect(employeeTab).toContain("AttendanceMonthCalendar");
    expect(employeeTab).toContain("listAttendanceDays(actor");
    expect(employeeTab).toContain("getOwnAttendanceDayPhotoLinks(actor");
    expect(employeeTab).toContain('tab: "attendance"');
    expect(employeeTab).not.toContain("getOwnAttendanceContext");
    expect(calendar).toContain("buildAttendanceCalendar");
    expect(calendar).toContain("AttendancePunchPhoto");
    expect(calendar).toContain("calendar.summaryTitle");
  });

  it("wires the HR attendance tab into employee profiles", () => {
    const profilePage = read("src/app/(app)/people/[id]/page.tsx");
    expect(profilePage).toContain("EmployeeAttendanceTab");
    expect(profilePage).toContain('"attendance"');
    expect(profilePage).toContain("canViewAttendance");
    expect(profilePage).toContain("rawMonth={rawMonth}");
    expect(profilePage).toContain("rawDate={rawDate}");
  });

  it("links the HR attendance table to the profile calendar and keeps the employee reference filter", () => {
    const daysPage = read("src/app/(app)/attendance/days/page.tsx");
    expect(daysPage).toContain("?tab=attendance");
    expect(daysPage).toContain("DataTable");
    expect(daysPage).toContain("listAttendanceEmployees(actor)");
    expect(daysPage).toContain('getTableListFilter(tableQuery, "employee")');
  });
});
