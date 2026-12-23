import { describe, expect, it } from "vitest";
import {
  annotateOrgTree,
  buildMasterParentOptions,
  buildOrgParentOptions,
  buildOrganizationHref,
  flattenOrgTreeForSelect,
  parseMasterTypeParam,
  parseOrganizationTab,
  translateOrganizationFieldError,
} from "@/components/organization/helpers";
import {
  masterValueFormSchema,
  orgUnitFormSchema,
  positionFormSchema,
  resolveOrganizationActionError,
} from "@/components/organization/schemas";
import type {
  MasterValueOption,
  OrgUnitRef,
} from "@/components/organization/types";

const units: OrgUnitRef[] = [
  {
    id: "unit-b",
    companyId: "company-a",
    parentId: "unit-a",
    type: "DEPARTMENT",
    name: "Finance",
    code: "FIN",
    status: "ACTIVE",
  },
  {
    id: "unit-a",
    companyId: "company-a",
    parentId: null,
    type: "DIVISION",
    name: "Operations",
    code: "OPS",
    status: "ACTIVE",
  },
  {
    id: "unit-c",
    companyId: "company-a",
    parentId: "unit-b",
    type: "TEAM",
    name: "Payroll",
    code: "PAY",
    status: "ACTIVE",
  },
  {
    id: "unit-d",
    companyId: "company-a",
    parentId: null,
    type: "DEPARTMENT",
    name: "People",
    code: "HR",
    status: "ACTIVE",
  },
  {
    id: "unit-x",
    companyId: "company-b",
    parentId: null,
    type: "DIVISION",
    name: "Other Company",
    code: "OTH",
    status: "ACTIVE",
  },
];

const masterValues: MasterValueOption[] = [
  {
    id: "level-2",
    type: "LEVEL",
    code: "L2",
    name: "Senior",
    rank: 2,
    description: null,
    parentId: "level-1",
    active: true,
  },
  {
    id: "level-1",
    type: "LEVEL",
    code: "L1",
    name: "Junior",
    rank: 1,
    description: null,
    parentId: null,
    active: true,
  },
  {
    id: "level-3",
    type: "LEVEL",
    code: "L3",
    name: "Lead",
    rank: 3,
    description: null,
    parentId: null,
    active: true,
  },
];

describe("organization tab parsing", () => {
  it("defaults to the tree tab and accepts only the three known tabs", () => {
    expect(parseOrganizationTab(undefined)).toBe("tree");
    expect(parseOrganizationTab("")).toBe("tree");
    expect(parseOrganizationTab("tree")).toBe("tree");
    expect(parseOrganizationTab("positions")).toBe("positions");
    expect(parseOrganizationTab("masters")).toBe("masters");
    expect(parseOrganizationTab(" MASTERS ")).toBe("masters");
    expect(parseOrganizationTab("payroll")).toBe("tree");
    expect(parseOrganizationTab(["positions", "masters"])).toBe("positions");
    expect(parseOrganizationTab([])).toBe("tree");
  });
});

describe("master type parameter parsing", () => {
  it("defaults to JOB_FAMILY and accepts the canonical master types", () => {
    expect(parseMasterTypeParam(undefined)).toBe("JOB_FAMILY");
    expect(parseMasterTypeParam("LEVEL")).toBe("LEVEL");
    expect(parseMasterTypeParam(" grade ")).toBe("GRADE");
    expect(parseMasterTypeParam("EMPLOYMENT_STATUS")).toBe("EMPLOYMENT_STATUS");
    expect(parseMasterTypeParam("UNKNOWN")).toBe("JOB_FAMILY");
    expect(parseMasterTypeParam(["ROLE_CATEGORY"])).toBe("ROLE_CATEGORY");
  });
});

describe("organization href builder", () => {
  it("builds tab links and keeps the master type filter", () => {
    expect(buildOrganizationHref("tree")).toBe("/organization");
    expect(buildOrganizationHref("positions")).toBe(
      "/organization?tab=positions",
    );
    expect(buildOrganizationHref("masters")).toBe("/organization?tab=masters");
    expect(buildOrganizationHref("masters", "LEVEL")).toBe(
      "/organization?tab=masters&type=LEVEL",
    );
  });
});

describe("org tree flattening for selects", () => {
  it("flattens nested nodes depth-first with codes in the label", () => {
    expect(
      flattenOrgTreeForSelect([
        {
          orgUnitId: "unit-a",
          name: "Operations",
          code: "OPS",
          children: [
            {
              orgUnitId: "unit-b",
              name: "Finance",
              code: "FIN",
              children: [
                {
                  orgUnitId: "unit-c",
                  name: "Payroll",
                  code: "PAY",
                  children: [],
                },
              ],
            },
          ],
        },
        {
          orgUnitId: "unit-d",
          name: "People",
          code: "HR",
          children: [],
        },
      ]),
    ).toEqual([
      { id: "unit-a", label: "Operations (OPS)", depth: 0 },
      { id: "unit-b", label: "Finance (FIN)", depth: 1 },
      { id: "unit-c", label: "Payroll (PAY)", depth: 2 },
      { id: "unit-d", label: "People (HR)", depth: 0 },
    ]);
  });
});

describe("org parent options", () => {
  it("filters by company and omits other companies", () => {
    const options = buildOrgParentOptions(units, "company-b");
    expect(options.map((option) => option.id)).toEqual(["unit-x"]);
  });
  it("excludes the edited unit and all of its descendants", () => {
    const options = buildOrgParentOptions(units, "company-a", "unit-b");
    expect(options.map((option) => option.id)).toEqual(["unit-d", "unit-a"]);
    expect(options.every((option) => option.depth === 0)).toBe(true);
  });
  it("keeps nested depth for non-excluded units", () => {
    const options = buildOrgParentOptions(units, "company-a", "unit-d");
    expect(options).toEqual([
      { id: "unit-a", label: "Operations (OPS)", depth: 0 },
      { id: "unit-b", label: "Finance (FIN)", depth: 1 },
      { id: "unit-c", label: "Payroll (PAY)", depth: 2 },
    ]);
  });
});

describe("master parent options", () => {
  it("sorts by rank and excludes the edited value and descendants", () => {
    expect(buildMasterParentOptions(masterValues)).toEqual([
      { id: "level-1", label: "Junior (L1)", depth: 0 },
      { id: "level-2", label: "Senior (L2)", depth: 1 },
      { id: "level-3", label: "Lead (L3)", depth: 0 },
    ]);
    expect(buildMasterParentOptions(masterValues, "level-1")).toEqual([
      { id: "level-3", label: "Lead (L3)", depth: 0 },
    ]);
  });
});

describe("annotateOrgTree", () => {
  it("attaches company and parent references to tree nodes", () => {
    const tree = [
      {
        orgUnitId: "unit-a",
        type: "DIVISION",
        name: "Operations",
        code: "OPS",
        status: "ACTIVE",
        occupancyCount: 2,
        children: [
          {
            orgUnitId: "unit-b",
            type: "DEPARTMENT",
            name: "Finance",
            code: "FIN",
            status: "ACTIVE",
            occupancyCount: 0,
            children: [],
          },
        ],
      },
    ];
    const [root] = annotateOrgTree(tree, units);
    expect(root?.companyId).toBe("company-a");
    expect(root?.parentId).toBeNull();
    expect(root?.occupancyCount).toBe(2);
    expect(root?.children[0]?.companyId).toBe("company-a");
    expect(root?.children[0]?.parentId).toBe("unit-a");
  });
});

describe("organization action error mapping", () => {
  it("maps known domain codes to translated organization errors", () => {
    expect(resolveOrganizationActionError("ORG_CYCLE_DETECTED")).toBe(
      "organization.errors.ORG_CYCLE_DETECTED",
    );
    expect(resolveOrganizationActionError("ORG_DEPTH_EXCEEDED")).toBe(
      "organization.errors.ORG_DEPTH_EXCEEDED",
    );
    expect(resolveOrganizationActionError("ORG_UNIT_CODE_CONFLICT")).toBe(
      "organization.errors.ORG_UNIT_CODE_CONFLICT",
    );
    expect(resolveOrganizationActionError("VALIDATION_FAILED")).toBe(
      "organization.errors.VALIDATION_FAILED",
    );
    expect(resolveOrganizationActionError("MASTER_IN_USE")).toBe(
      "organization.errors.MASTER_IN_USE",
    );
  });
  it("passes through action error keys and hides unknown codes", () => {
    expect(resolveOrganizationActionError("errors.forbidden")).toBe(
      "errors.forbidden",
    );
    expect(
      resolveOrganizationActionError("organization.errors.NOT_FOUND"),
    ).toBe("organization.errors.NOT_FOUND");
    expect(resolveOrganizationActionError(undefined)).toBe("errors.unexpected");
    expect(resolveOrganizationActionError("SOMETHING_ELSE")).toBe(
      "errors.unexpected",
    );
  });
});

describe("organization field error translation", () => {
  const tValidation = (key: string) => `validation:${key}`;
  const tOrganization = (key: string) => `organization:${key}`;
  it("translates validation and organization keys", () => {
    expect(
      translateOrganizationFieldError(
        "validation.required",
        tValidation,
        tOrganization,
      ),
    ).toBe("validation:required");
    expect(
      translateOrganizationFieldError(
        "organization.field.invalidRank",
        tValidation,
        tOrganization,
      ),
    ).toBe("organization:field.invalidRank");
    expect(
      translateOrganizationFieldError(
        "Plain message",
        tValidation,
        tOrganization,
      ),
    ).toBe("Plain message");
    expect(
      translateOrganizationFieldError(undefined, tValidation, tOrganization),
    ).toBeUndefined();
  });
});

describe("organization form schemas", () => {
  it("accepts a valid org unit and rejects blank names", () => {
    expect(
      orgUnitFormSchema.safeParse({
        companyId: "company-a",
        parentId: null,
        type: "TEAM",
        name: "Payroll",
        code: "PAY",
      }).success,
    ).toBe(true);
    expect(
      orgUnitFormSchema.safeParse({
        companyId: "company-a",
        parentId: null,
        type: "TEAM",
        name: " ",
        code: "PAY",
      }).success,
    ).toBe(false);
  });
  it("validates positions and requires a known status", () => {
    expect(
      positionFormSchema.safeParse({
        title: "Engineer",
        orgUnitId: null,
        jobFamilyId: null,
        levelId: null,
        gradeId: null,
        status: "ACTIVE",
      }).success,
    ).toBe(true);
    expect(
      positionFormSchema.safeParse({
        title: "Engineer",
        orgUnitId: null,
        jobFamilyId: null,
        levelId: null,
        gradeId: null,
        status: "UNKNOWN",
      }).success,
    ).toBe(false);
  });
  it("requires master ranks to be whole numbers", () => {
    const base = {
      type: "LEVEL",
      code: "L1",
      name: "Junior",
      description: "",
      parentId: null,
      active: true,
    };
    expect(masterValueFormSchema.safeParse({ ...base, rank: 1 }).success).toBe(
      true,
    );
    expect(
      masterValueFormSchema.safeParse({ ...base, rank: null }).success,
    ).toBe(true);
    expect(
      masterValueFormSchema.safeParse({ ...base, rank: 1.5 }).success,
    ).toBe(false);
  });
});
