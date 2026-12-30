import { describe, expect, it } from "vitest";
import { filterPositionsByOrgUnit } from "@/lib/people/position-filter";

describe("filterPositionsByOrgUnit", () => {
  const positions = [
    { id: "p1", title: "Engineer", orgUnitId: "unit-1" },
    { id: "p2", title: "Analyst", orgUnitId: "unit-2" },
    { id: "p3", title: "Company-wide", orgUnitId: null },
    { id: "p4", title: "Unassigned" },
  ];

  it("returns an empty list before an org unit is selected", () => {
    expect(filterPositionsByOrgUnit(positions, "")).toEqual([]);
    expect(filterPositionsByOrgUnit(positions, null)).toEqual([]);
  });

  it("keeps positions of the selected unit and company-wide positions", () => {
    expect(
      filterPositionsByOrgUnit(positions, "unit-1").map((p) => p.id),
    ).toEqual(["p1", "p3", "p4"]);
    expect(
      filterPositionsByOrgUnit(positions, "unit-2").map((p) => p.id),
    ).toEqual(["p2", "p3", "p4"]);
  });
});
