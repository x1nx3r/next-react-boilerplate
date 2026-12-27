import type { Prisma } from "../../src/generated/prisma/client";
import { seedId, type SeedContext } from "./context";
import {
  addDays,
  addMonths,
  APP_TIMEZONE,
  dateAtUtc,
  dayOnly,
  digitsFor,
  insertBatches,
  pickEmploymentStatus,
  seedChance,
  seedInt,
  seedPick,
  sid,
  syntheticEmail,
  syntheticName,
  type TenantCode,
  type TenantInfo,
} from "./helpers";

export type EmployeeSeed = {
  id: string;
  personId: string;
  employmentId: string;
  tenantCode: TenantCode;
  tenantId: string;
  companyId: string;
  employeeCode: string;
  name: string;
  email: string;
  phone: string;
  gender: string;
  status: string;
  startDate: Date;
  statusEffectiveAt: Date;
  orgUnitId: string | null;
  positionId: string | null;
  positionTitle: string | null;
  employmentTypeId: string | null;
  employmentTypeCode: string | null;
  userId: string | null;
  isDemo: boolean;
  legalHold: boolean;
};

export type OrgUnitSeed = {
  id: string;
  code: string;
  name: string;
  type: "DIVISION" | "DEPARTMENT" | "TEAM";
  parentId: string | null;
  companyId: string;
  tenantId: string;
};

export type PositionSeed = {
  id: string;
  title: string;
  orgUnitId: string | null;
  jobFamilyId: string | null;
  levelId: string | null;
  gradeId: string | null;
};

export type TenantOrgData = {
  tenant: TenantInfo;
  masters: Map<string, string>;
  units: OrgUnitSeed[];
  positions: PositionSeed[];
  employees: EmployeeSeed[];
  hrdUserId: string | null;
  adminUserId: string | null;
};

const MASTER_VALUES: Array<{
  type: Prisma.MasterValueCreateManyInput["type"];
  code: string;
  name: string;
  rank?: number;
}> = [
  { type: "JOB_FAMILY", code: "ENGINEERING", name: "Engineering" },
  { type: "JOB_FAMILY", code: "PEOPLE", name: "People" },
  { type: "JOB_FAMILY", code: "PRODUCT", name: "Product" },
  { type: "JOB_FAMILY", code: "FINANCE", name: "Finance" },
  { type: "JOB_FAMILY", code: "OPERATIONS", name: "Operations" },
  { type: "JOB_FAMILY", code: "COMMERCIAL", name: "Commercial" },
  { type: "JOB_FAMILY", code: "LEGAL", name: "Legal" },
  { type: "JOB_FAMILY", code: "SUPPORT", name: "Support" },
  { type: "ROLE_CATEGORY", code: "PROFESSIONAL", name: "Professional" },
  { type: "ROLE_CATEGORY", code: "MANAGER", name: "Manager" },
  { type: "ROLE_CATEGORY", code: "EXECUTIVE", name: "Executive" },
  { type: "ROLE_CATEGORY", code: "SUPPORT", name: "Support" },
  { type: "ROLE_CATEGORY", code: "INTERN", name: "Intern" },
  { type: "LEVEL", code: "L1", name: "L1", rank: 1 },
  { type: "LEVEL", code: "L2", name: "L2", rank: 2 },
  { type: "LEVEL", code: "L3", name: "L3", rank: 3 },
  { type: "LEVEL", code: "L4", name: "L4", rank: 4 },
  { type: "LEVEL", code: "L5", name: "L5", rank: 5 },
  { type: "LEVEL", code: "L6", name: "L6", rank: 6 },
  { type: "GRADE", code: "G1", name: "G1", rank: 1 },
  { type: "GRADE", code: "G2", name: "G2", rank: 2 },
  { type: "GRADE", code: "G3", name: "G3", rank: 3 },
  { type: "GRADE", code: "G4", name: "G4", rank: 4 },
  { type: "GRADE", code: "G5", name: "G5", rank: 5 },
  { type: "GRADE", code: "G6", name: "G6", rank: 6 },
  { type: "EMPLOYMENT_TYPE", code: "FULL_TIME", name: "Full Time", rank: 1 },
  { type: "EMPLOYMENT_TYPE", code: "CONTRACT", name: "Contract", rank: 2 },
  { type: "EMPLOYMENT_TYPE", code: "INTERN", name: "Intern", rank: 3 },
  { type: "EMPLOYMENT_TYPE", code: "PART_TIME", name: "Part Time", rank: 4 },
  {
    type: "EMPLOYMENT_STATUS",
    code: "PREBOARDING",
    name: "Preboarding",
    rank: 1,
  },
  { type: "EMPLOYMENT_STATUS", code: "PROBATION", name: "Probation", rank: 2 },
  { type: "EMPLOYMENT_STATUS", code: "ACTIVE", name: "Active", rank: 3 },
  {
    type: "EMPLOYMENT_STATUS",
    code: "NOTICE_PERIOD",
    name: "Notice Period",
    rank: 4,
  },
  {
    type: "EMPLOYMENT_STATUS",
    code: "TERMINATED",
    name: "Terminated",
    rank: 5,
  },
  { type: "EMPLOYMENT_STATUS", code: "ARCHIVED", name: "Archived", rank: 6 },
];

const ORG_UNIT_TEMPLATES: Record<
  TenantCode,
  Array<{
    code: string;
    name: string;
    type: "DIVISION" | "DEPARTMENT" | "TEAM";
    parent: string | null;
  }>
> = {
  STC: [
    { code: "ENG", name: "Engineering", type: "DIVISION", parent: null },
    { code: "PLATFORM", name: "Platform", type: "DEPARTMENT", parent: "ENG" },
    { code: "PRODUCT", name: "Product", type: "DEPARTMENT", parent: "ENG" },
    {
      code: "PLATFORM_TEAM",
      name: "Platform Team",
      type: "TEAM",
      parent: "PLATFORM",
    },
    {
      code: "PRODUCT_TEAM",
      name: "Product Team",
      type: "TEAM",
      parent: "PRODUCT",
    },
    { code: "OPS", name: "Operations", type: "DIVISION", parent: null },
    {
      code: "PLANT_OPS",
      name: "Plant Operations",
      type: "DEPARTMENT",
      parent: "OPS",
    },
    { code: "LOGISTICS", name: "Logistics", type: "DEPARTMENT", parent: "OPS" },
    {
      code: "PLANT_OPS_TEAM_A",
      name: "Plant Operations Team A",
      type: "TEAM",
      parent: "PLANT_OPS",
    },
    {
      code: "PLANT_OPS_TEAM_B",
      name: "Plant Operations Team B",
      type: "TEAM",
      parent: "PLANT_OPS",
    },
    {
      code: "LOGISTICS_TEAM_A",
      name: "Logistics Team A",
      type: "TEAM",
      parent: "LOGISTICS",
    },
    {
      code: "LOGISTICS_TEAM_B",
      name: "Logistics Team B",
      type: "TEAM",
      parent: "LOGISTICS",
    },
    { code: "FIN", name: "Finance", type: "DIVISION", parent: null },
    {
      code: "ACCOUNTING",
      name: "Accounting",
      type: "DEPARTMENT",
      parent: "FIN",
    },
    { code: "PAYROLL", name: "Payroll", type: "DEPARTMENT", parent: "FIN" },
    {
      code: "ACCOUNTING_TEAM",
      name: "Accounting Team",
      type: "TEAM",
      parent: "ACCOUNTING",
    },
    {
      code: "PAYROLL_TEAM",
      name: "Payroll Team",
      type: "TEAM",
      parent: "PAYROLL",
    },
    { code: "COM", name: "Commercial", type: "DIVISION", parent: null },
    { code: "SALES", name: "Sales", type: "DEPARTMENT", parent: "COM" },
    {
      code: "PARTNERSHIPS",
      name: "Partnerships",
      type: "DEPARTMENT",
      parent: "COM",
    },
    {
      code: "SALES_TEAM_A",
      name: "Sales Team A",
      type: "TEAM",
      parent: "SALES",
    },
    {
      code: "SALES_TEAM_B",
      name: "Sales Team B",
      type: "TEAM",
      parent: "SALES",
    },
    {
      code: "PARTNERSHIPS_TEAM",
      name: "Partnerships Team",
      type: "TEAM",
      parent: "PARTNERSHIPS",
    },
    { code: "HCM", name: "People & Culture", type: "DIVISION", parent: null },
    { code: "TALENT", name: "Talent", type: "DEPARTMENT", parent: "HCM" },
    {
      code: "PEOPLE_OPS",
      name: "People Operations",
      type: "DEPARTMENT",
      parent: "HCM",
    },
    {
      code: "TALENT_TEAM",
      name: "Talent Team",
      type: "TEAM",
      parent: "TALENT",
    },
    {
      code: "PEOPLE_OPS_TEAM",
      name: "People Operations Team",
      type: "TEAM",
      parent: "PEOPLE_OPS",
    },
  ],
  TCN: [
    { code: "ENG", name: "Engineering", type: "DIVISION", parent: null },
    { code: "PLATFORM", name: "Platform", type: "DEPARTMENT", parent: "ENG" },
    { code: "PRODUCT", name: "Product", type: "DEPARTMENT", parent: "ENG" },
    {
      code: "PLATFORM_TEAM",
      name: "Platform Team",
      type: "TEAM",
      parent: "PLATFORM",
    },
    {
      code: "PRODUCT_TEAM",
      name: "Product Team",
      type: "TEAM",
      parent: "PRODUCT",
    },
    { code: "OPS", name: "Operations", type: "DIVISION", parent: null },
    {
      code: "PLANT_OPS",
      name: "Plant Operations",
      type: "DEPARTMENT",
      parent: "OPS",
    },
    { code: "LOGISTICS", name: "Logistics", type: "DEPARTMENT", parent: "OPS" },
    {
      code: "PLANT_OPS_TEAM",
      name: "Plant Operations Team",
      type: "TEAM",
      parent: "PLANT_OPS",
    },
    {
      code: "LOGISTICS_TEAM",
      name: "Logistics Team",
      type: "TEAM",
      parent: "LOGISTICS",
    },
    { code: "FIN", name: "Finance", type: "DIVISION", parent: null },
    {
      code: "ACCOUNTING",
      name: "Accounting",
      type: "DEPARTMENT",
      parent: "FIN",
    },
    {
      code: "ACCOUNTING_TEAM",
      name: "Accounting Team",
      type: "TEAM",
      parent: "ACCOUNTING",
    },
    {
      code: "PAYROLL_TEAM",
      name: "Payroll Team",
      type: "TEAM",
      parent: "ACCOUNTING",
    },
  ],
  TCL: [
    { code: "ENG", name: "Engineering", type: "DIVISION", parent: null },
    { code: "PLATFORM", name: "Platform", type: "DEPARTMENT", parent: "ENG" },
    {
      code: "PLATFORM_TEAM",
      name: "Platform Team",
      type: "TEAM",
      parent: "PLATFORM",
    },
    {
      code: "PRODUCT_TEAM",
      name: "Product Team",
      type: "TEAM",
      parent: "PLATFORM",
    },
    { code: "OPS", name: "Operations", type: "DIVISION", parent: null },
    {
      code: "PLANT_OPS",
      name: "Plant Operations",
      type: "DEPARTMENT",
      parent: "OPS",
    },
    {
      code: "PLANT_OPS_TEAM",
      name: "Plant Operations Team",
      type: "TEAM",
      parent: "PLANT_OPS",
    },
    {
      code: "LOGISTICS_TEAM",
      name: "Logistics Team",
      type: "TEAM",
      parent: "PLANT_OPS",
    },
    { code: "FIN", name: "Finance", type: "DIVISION", parent: null },
    {
      code: "ACCOUNTING",
      name: "Accounting",
      type: "DEPARTMENT",
      parent: "FIN",
    },
    {
      code: "ACCOUNTING_TEAM",
      name: "Accounting Team",
      type: "TEAM",
      parent: "ACCOUNTING",
    },
    {
      code: "PEOPLE_OPS_TEAM",
      name: "People Operations Team",
      type: "TEAM",
      parent: "ACCOUNTING",
    },
  ],
};

type PositionTemplate = {
  title: string;
  orgUnit: string;
  jobFamily: string;
  level: string;
  grade: string;
};

const POSITION_TEMPLATES: PositionTemplate[] = [
  {
    title: "Software Engineer",
    orgUnit: "PLATFORM_TEAM",
    jobFamily: "ENGINEERING",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Senior Software Engineer",
    orgUnit: "PLATFORM_TEAM",
    jobFamily: "ENGINEERING",
    level: "L3",
    grade: "G3",
  },
  {
    title: "Engineering Manager",
    orgUnit: "PLATFORM",
    jobFamily: "ENGINEERING",
    level: "L4",
    grade: "G4",
  },
  {
    title: "HR Generalist",
    orgUnit: "ENG",
    jobFamily: "PEOPLE",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Payroll Specialist",
    orgUnit: "ENG",
    jobFamily: "PEOPLE",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Product Manager",
    orgUnit: "PRODUCT",
    jobFamily: "PRODUCT",
    level: "L3",
    grade: "G3",
  },
  {
    title: "Product Designer",
    orgUnit: "PRODUCT_TEAM",
    jobFamily: "PRODUCT",
    level: "L2",
    grade: "G2",
  },
  {
    title: "QA Engineer",
    orgUnit: "PLATFORM_TEAM",
    jobFamily: "ENGINEERING",
    level: "L2",
    grade: "G2",
  },
  {
    title: "DevOps Engineer",
    orgUnit: "PLATFORM_TEAM",
    jobFamily: "ENGINEERING",
    level: "L3",
    grade: "G3",
  },
  {
    title: "Engineering Director",
    orgUnit: "ENG",
    jobFamily: "ENGINEERING",
    level: "L5",
    grade: "G5",
  },
  {
    title: "Head of People",
    orgUnit: "HCM",
    jobFamily: "PEOPLE",
    level: "L5",
    grade: "G5",
  },
  {
    title: "Recruiter",
    orgUnit: "TALENT_TEAM",
    jobFamily: "PEOPLE",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Talent Specialist",
    orgUnit: "TALENT_TEAM",
    jobFamily: "PEOPLE",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Finance Analyst",
    orgUnit: "ACCOUNTING_TEAM",
    jobFamily: "FINANCE",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Accountant",
    orgUnit: "ACCOUNTING_TEAM",
    jobFamily: "FINANCE",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Payroll Officer",
    orgUnit: "PAYROLL_TEAM",
    jobFamily: "FINANCE",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Finance Manager",
    orgUnit: "FIN",
    jobFamily: "FINANCE",
    level: "L4",
    grade: "G4",
  },
  {
    title: "Operations Manager",
    orgUnit: "OPS",
    jobFamily: "OPERATIONS",
    level: "L4",
    grade: "G4",
  },
  {
    title: "Plant Supervisor",
    orgUnit: "PLANT_OPS_TEAM_A",
    jobFamily: "OPERATIONS",
    level: "L3",
    grade: "G3",
  },
  {
    title: "Logistics Coordinator",
    orgUnit: "LOGISTICS_TEAM_A",
    jobFamily: "OPERATIONS",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Sales Executive",
    orgUnit: "SALES_TEAM_A",
    jobFamily: "COMMERCIAL",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Account Manager",
    orgUnit: "SALES_TEAM_B",
    jobFamily: "COMMERCIAL",
    level: "L3",
    grade: "G3",
  },
  {
    title: "Partnership Manager",
    orgUnit: "PARTNERSHIPS_TEAM",
    jobFamily: "COMMERCIAL",
    level: "L3",
    grade: "G3",
  },
  {
    title: "HR Business Partner",
    orgUnit: "PEOPLE_OPS_TEAM",
    jobFamily: "PEOPLE",
    level: "L3",
    grade: "G3",
  },
  {
    title: "Compensation Analyst",
    orgUnit: "PEOPLE_OPS_TEAM",
    jobFamily: "PEOPLE",
    level: "L2",
    grade: "G2",
  },
  {
    title: "Legal Counsel",
    orgUnit: "FIN",
    jobFamily: "LEGAL",
    level: "L3",
    grade: "G3",
  },
];

function positionOrgUnit(
  title: string,
  unitCodes: Set<string>,
  tenantCode: TenantCode,
) {
  const template = POSITION_TEMPLATES.find((p) => p.title === title);
  if (!template) return null;
  if (unitCodes.has(template.orgUnit)) return template.orgUnit;
  if (tenantCode !== "STC") {
    if (title.includes("Payroll")) return "PAYROLL_TEAM";
    if (
      title.includes("Software") ||
      title.includes("QA") ||
      title.includes("DevOps")
    )
      return "PLATFORM_TEAM";
    if (title.includes("Product")) return "PRODUCT_TEAM";
    if (
      title.includes("Finance") ||
      title.includes("Accountant") ||
      title.includes("Legal")
    )
      return "ACCOUNTING_TEAM";
    if (
      title.includes("Operations") ||
      title.includes("Plant") ||
      title.includes("Logistics")
    )
      return "PLANT_OPS_TEAM";
    if (
      title.includes("Recruit") ||
      title.includes("Talent") ||
      title.includes("HR") ||
      title.includes("People")
    )
      return "PEOPLE_OPS_TEAM";
  }
  return "ENG";
}

async function ensureMasters(ctx: SeedContext, tenant: TenantInfo) {
  const map = new Map<string, string>();
  const values =
    ctx.profile === "extensive" ? MASTER_VALUES : MASTER_VALUES.slice(0, 28);
  for (const value of values) {
    const record = await ctx.prisma.masterValue.upsert({
      where: {
        tenantId_type_code: {
          tenantId: tenant.tenantId,
          type: value.type,
          code: value.code,
        },
      },
      update: { name: value.name, rank: value.rank ?? null, active: true },
      create: {
        tenantId: tenant.tenantId,
        type: value.type,
        code: value.code,
        name: value.name,
        rank: value.rank ?? null,
        active: true,
      },
    });
    map.set(`${value.type}:${value.code}`, record.id);
  }
  return map;
}

async function ensureOrgUnits(
  ctx: SeedContext,
  tenant: TenantInfo,
): Promise<OrgUnitSeed[]> {
  const existing = await ctx.prisma.organizationUnit.findMany({
    where: { tenantId: tenant.tenantId, companyId: tenant.companyId },
  });
  const existingByCode = new Map(existing.map((row) => [row.code, row]));
  const templates = ORG_UNIT_TEMPLATES[tenant.code];
  const byCode = new Map<string, OrgUnitSeed>();

  // Insert divisions before departments/teams so parent ids exist.
  for (const level of ["DIVISION", "DEPARTMENT", "TEAM"] as const) {
    for (const template of templates) {
      if (template.type !== level) continue;
      const parent = template.parent ? byCode.get(template.parent) : null;
      const existingRow = existingByCode.get(template.code);
      if (existingRow) {
        const row: OrgUnitSeed = {
          id: existingRow.id,
          code: existingRow.code,
          name: existingRow.name,
          type: existingRow.type as OrgUnitSeed["type"],
          parentId: existingRow.parentId,
          companyId: existingRow.companyId,
          tenantId: existingRow.tenantId,
        };
        byCode.set(template.code, row);
        continue;
      }
      const record = await ctx.prisma.organizationUnit.upsert({
        where: {
          tenantId_companyId_code: {
            tenantId: tenant.tenantId,
            companyId: tenant.companyId,
            code: template.code,
          },
        },
        update: {
          name: template.name,
          type: template.type,
          parentId: parent?.id ?? null,
          status: "ACTIVE",
        },
        create: {
          id: seedId(tenant, `org:${template.code}`),
          tenantId: tenant.tenantId,
          companyId: tenant.companyId,
          parentId: parent?.id ?? null,
          type: template.type,
          name: template.name,
          code: template.code,
          status: "ACTIVE",
        },
      });
      byCode.set(template.code, {
        id: record.id,
        code: record.code,
        name: record.name,
        type: record.type as OrgUnitSeed["type"],
        parentId: record.parentId,
        companyId: record.companyId,
        tenantId: record.tenantId,
      });
    }
  }
  return [...byCode.values()];
}

async function ensurePositions(
  ctx: SeedContext,
  tenant: TenantInfo,
  units: OrgUnitSeed[],
  masters: Map<string, string>,
): Promise<PositionSeed[]> {
  const unitByCode = new Map(units.map((unit) => [unit.code, unit]));
  const existing = await ctx.prisma.position.findMany({
    where: { tenantId: tenant.tenantId, companyId: tenant.companyId },
  });
  const result: PositionSeed[] = [];
  const positions =
    tenant.code === "STC"
      ? POSITION_TEMPLATES
      : POSITION_TEMPLATES.filter((_p, index) => index < 12 || index % 2 === 0);

  for (const template of positions) {
    const unitCode = positionOrgUnit(
      template.title,
      new Set(unitByCode.keys()),
      tenant.code,
    );
    const orgUnitId = unitCode ? (unitByCode.get(unitCode)?.id ?? null) : null;
    const data = {
      tenantId: tenant.tenantId,
      companyId: tenant.companyId,
      title: template.title,
      orgUnitId,
      jobFamilyId: masters.get(`JOB_FAMILY:${template.jobFamily}`) ?? null,
      levelId: masters.get(`LEVEL:${template.level}`) ?? null,
      gradeId: masters.get(`GRADE:${template.grade}`) ?? null,
      status: "ACTIVE",
    };
    const existingRow = existing.find((row) => row.title === template.title);
    const record = existingRow
      ? await ctx.prisma.position.update({
          where: { id: existingRow.id },
          data,
        })
      : await ctx.prisma.position.create({
          data: { id: seedId(tenant, `position:${template.title}`), ...data },
        });
    result.push({
      id: record.id,
      title: record.title,
      orgUnitId: record.orgUnitId,
      jobFamilyId: record.jobFamilyId,
      levelId: record.levelId,
      gradeId: record.gradeId,
    });
  }
  return result;
}

async function loadDemoEmployees(
  ctx: SeedContext,
  tenant: TenantInfo,
): Promise<EmployeeSeed[]> {
  if (tenant.code !== "STC") return [];
  const employees = await ctx.prisma.employee.findMany({
    where: { tenantId: tenant.tenantId, employeeCode: { startsWith: "STC-" } },
    include: {
      person: true,
      employment: true,
      identityLinks: true,
    },
    orderBy: { employeeCode: "asc" },
  });
  const demoCodes = new Set(
    Array.from(
      { length: 12 },
      (_, i) => `STC-${String(i + 1).padStart(5, "0")}`,
    ),
  );
  const users = await ctx.prisma.user.findMany({
    where: { tenantId: tenant.tenantId },
    select: { id: true, email: true },
  });
  const userByEmail = new Map(
    users.map((user) => [user.email.toLowerCase(), user.id]),
  );
  return employees
    .filter((employee) => demoCodes.has(employee.employeeCode))
    .map((employee) => {
      const email = employee.person.personalEmail ?? "";
      const linkUser =
        employee.identityLinks.find((link) => link.employeeId === employee.id)
          ?.userId ??
        userByEmail.get(email.toLowerCase()) ??
        null;
      return {
        id: employee.id,
        personId: employee.personId,
        employmentId: employee.employment?.id ?? "",
        tenantCode: tenant.code,
        tenantId: tenant.tenantId,
        companyId: employee.companyId,
        employeeCode: employee.employeeCode,
        name: employee.person.legalName,
        email,
        phone: employee.person.phone ?? "",
        gender: employee.person.gender ?? "UNSPECIFIED",
        status: employee.status,
        startDate: employee.employment?.startDate ?? dateAtUtc(2024, 1, 1),
        statusEffectiveAt: employee.statusEffectiveAt,
        orgUnitId: employee.employment?.orgUnitId ?? null,
        positionId: employee.employment?.positionId ?? null,
        positionTitle: null,
        employmentTypeId: employee.employment?.employmentTypeId ?? null,
        employmentTypeCode: "FULL_TIME",
        userId: linkUser,
        isDemo: true,
        legalHold: employee.person.legalHold,
      };
    });
}

async function generateEmployees(
  ctx: SeedContext,
  tenant: TenantInfo,
  units: OrgUnitSeed[],
  positions: PositionSeed[],
  masters: Map<string, string>,
): Promise<EmployeeSeed[]> {
  const count = ctx.config.extra[tenant.code];
  if (count <= 0) return [];
  const anchor = dayOnly(ctx.anchor);
  const startIndex = tenant.code === "STC" ? 13 : 1;
  const companyId = tenant.companyId;
  const sections = {
    persons: [] as Prisma.PersonCreateManyInput[],
    users: [] as Prisma.UserCreateManyInput[],
    accounts: [] as Prisma.AccountCreateManyInput[],
    links: [] as Prisma.IdentityLinkCreateManyInput[],
    employees: [] as Prisma.EmployeeCreateManyInput[],
    employments: [] as Prisma.EmploymentCreateManyInput[],
    roles: [] as Prisma.UserRoleCreateManyInput[],
    scopes: [] as Prisma.AccessScopeCreateManyInput[],
  };
  const refs: EmployeeSeed[] = [];
  const employeeRoleId = ctx.systemRoles["HRIS-ROLE-008"];
  const teamUnits = units.filter((u) => u.type === "TEAM");
  const deptUnits = units.filter((u) => u.type === "DEPARTMENT");
  const positionPool: PositionSeed[] = positions;

  for (let offset = 0; offset < count; offset += 1) {
    const codeNumber = startIndex + offset;
    const key = `emp:${tenant.code}:${codeNumber}`;
    const employeeCode = `${tenant.prefix}${String(codeNumber).padStart(5, "0")}`;
    const nameInfo = syntheticName(key);
    const email = syntheticEmail(tenant.code, codeNumber, nameInfo.fullName);
    const gender = seedPick(`${key}:gender`, [
      "MALE",
      "FEMALE",
      "FEMALE",
      "MALE",
      "OTHER",
    ]);
    const status = pickEmploymentStatus(`${key}:status`);
    const employmentTypeKey = seedPick(`${key}:type`, [
      "FULL_TIME",
      "FULL_TIME",
      "FULL_TIME",
      "FULL_TIME",
      "CONTRACT",
      "CONTRACT",
      "INTERN",
      "PART_TIME",
    ]);
    const orgUnit =
      seedChance(`${key}:team`, 0.55) && teamUnits.length > 0
        ? seedPick(`${key}:unit`, teamUnits)
        : seedChance(`${key}:dept`, 0.7) && deptUnits.length > 0
          ? seedPick(`${key}:unit`, deptUnits)
          : seedPick(`${key}:unit`, units.length > 0 ? units : []);
    const orgUnitId = orgUnit?.id ?? null;
    const matchingPositions = positions.filter(
      (p) => p.orgUnitId === orgUnitId,
    );
    const position = seedPick(
      `${key}:position`,
      matchingPositions.length > 0
        ? matchingPositions
        : positionPool.length > 0
          ? positionPool
          : [],
    );
    const positionId = position?.id ?? null;

    let startDate: Date;
    let statusEffectiveAt: Date;
    if (status === "PREBOARDING") {
      startDate = addDays(anchor, seedInt(`${key}:start`, 5, 35));
      statusEffectiveAt = startDate;
    } else if (status === "PROBATION") {
      startDate = addDays(anchor, -seedInt(`${key}:start`, 20, 150));
      statusEffectiveAt = startDate;
    } else if (status === "TERMINATED" || status === "ARCHIVED") {
      startDate = addDays(anchor, -seedInt(`${key}:start`, 420, 2100));
      statusEffectiveAt = addDays(
        startDate,
        seedInt(
          `${key}:end`,
          180,
          Math.min(
            900,
            Math.max(
              180,
              Math.round((anchor.getTime() - startDate.getTime()) / 86400000) -
                5,
            ),
          ),
        ),
      );
      if (statusEffectiveAt.getTime() > anchor.getTime() - 5 * 86400000) {
        statusEffectiveAt = addDays(anchor, -seedInt(`${key}:end`, 5, 90));
      }
    } else {
      startDate = addDays(anchor, -seedInt(`${key}:start`, 380, 2400));
      statusEffectiveAt = startDate;
    }
    const endDate =
      status === "TERMINATED" || status === "ARCHIVED"
        ? statusEffectiveAt
        : null;
    const contractEndDate =
      employmentTypeKey === "CONTRACT" || employmentTypeKey === "INTERN"
        ? addDays(startDate, seedInt(`${key}:contract`, 180, 540))
        : null;
    const probationEndDate =
      status === "PROBATION" || status === "PREBOARDING"
        ? addDays(startDate, 90)
        : null;
    const dobYear = seedInt(`${key}:dob`, 1984, 2002);
    const dob = dateAtUtc(
      dobYear,
      seedInt(`${key}:dobm`, 1, 12),
      seedInt(`${key}:dobd`, 1, 28),
    );
    const personId = sid(`seed:${key}:person`);
    const userId = sid(`seed:${key}:user`);
    const employeeId = sid(`seed:${key}:employee`);
    const employmentId = sid(`seed:${key}:employment`);
    const legalHold =
      (tenant.code === "STC" && (codeNumber === 61 || codeNumber === 62)) ||
      (tenant.code === "TCN" && codeNumber === 7);
    const userStatus =
      status === "TERMINATED" || status === "ARCHIVED"
        ? "REVOKED"
        : seedChance(`${key}:suspended`, 0.04)
          ? "SUSPENDED"
          : "ACTIVE";
    const revokedAt =
      status === "TERMINATED" || status === "ARCHIVED"
        ? statusEffectiveAt
        : null;
    const phone = `08${digitsFor(`${key}:phone`, 10)}`;
    const address = {
      street: `Jl. ${seedPick(`${key}:street`, ["Sudirman", "Thamrin", "Gatot Subroto", "Ahmad Yani", "Diponegoro"])} No. ${seedInt(`${key}:addr`, 1, 180)}`,
      city: seedPick(`${key}:city`, [
        "Jakarta",
        "Bandung",
        "Surabaya",
        "Karawang",
        "Medan",
      ]),
      province: "Indonesia",
      postalCode: digitsFor(`${key}:postal`, 5),
    };
    const emergencyContact = {
      name: syntheticName(`${key}:ec`).fullName,
      relation: seedPick(`${key}:rel`, ["SPOUSE", "PARENT", "SIBLING"]),
      phone: `08${digitsFor(`${key}:ecphone`, 10)}`,
    };
    const education = [
      {
        level: seedPick(`${key}:edu`, ["S1", "S1", "S2", "D3"]),
        institution: seedPick(`${key}:inst`, [
          "Universitas Indonesia",
          "ITB",
          "UGM",
          "Binus University",
          "Universitas Airlangga",
        ]),
        major: seedPick(`${key}:major`, [
          "Informatics",
          "Accounting",
          "Management",
          "Industrial Engineering",
          "Law",
        ]),
        year: seedInt(`${key}:grad`, 2006, 2022),
      },
    ];
    const nik = digitsFor(`${key}:nik`, 16);
    const npwp = `${digitsFor(`${key}:npwp1`, 2)}.${digitsFor(`${key}:npwp2`, 3)}.${digitsFor(`${key}:npwp3`, 3)}.${digitsFor(`${key}:npwp4`, 1)}-${digitsFor(`${key}:npwp5`, 3)}.${digitsFor(`${key}:npwp6`, 3)}`;
    const bankName = seedPick(`${key}:bank`, [
      "Bank Mandiri",
      "BCA",
      "BNI",
      "BRI",
      "CIMB Niaga",
    ]);
    sections.persons.push({
      id: personId,
      tenantId: tenant.tenantId,
      legalName: nameInfo.fullName,
      preferredName: nameInfo.preferredName,
      dateOfBirth: dob,
      gender: gender as Prisma.PersonCreateManyInput["gender"],
      personalEmail: email,
      phone,
      address,
      maritalStatus: seedPick(`${key}:marital`, [
        "SINGLE",
        "MARRIED",
        "MARRIED",
      ]),
      dependents:
        seedInt(`${key}:dependents`, 0, 3) > 0
          ? [{ name: syntheticName(`${key}:dep`).fullName, relation: "CHILD" }]
          : [],
      emergencyContact,
      education,
      nik,
      npwp: seedChance(`${key}:npwp`, 0.8) ? npwp : null,
      bpjsKesehatanNo: digitsFor(`${key}:bpjsk`, 13),
      bpjsTkNo: digitsFor(`${key}:bpjst`, 11),
      bankName,
      bankAccountNumber: digitsFor(`${key}:bankno`, 10),
      bankAccountHolder: nameInfo.fullName,
      status: status === "ARCHIVED" ? "ARCHIVED" : "ACTIVE",
      legalHold,
    });
    sections.users.push({
      id: userId,
      name: nameInfo.fullName,
      email,
      emailVerified: true,
      tenantId: tenant.tenantId,
      accountType: "EMPLOYEE",
      status: userStatus,
      phoneNumber: phone,
      jobTitle: position?.title ?? null,
      twoFactorEnabled: seedChance(`${key}:2fa`, 0.08),
    });
    sections.accounts.push({
      id: sid(`seed:${key}:account`),
      userId,
      accountId: userId,
      providerId: "credential",
      password: ctx.passwordHash,
    });
    sections.links.push({
      id: sid(`seed:${key}:link`),
      userId,
      tenantId: tenant.tenantId,
      provider: "PASSWORD",
      externalSubject: userId,
      emailSnapshot: email,
      personId,
      employeeId,
      revokedAt,
    });
    sections.employees.push({
      id: employeeId,
      tenantId: tenant.tenantId,
      personId,
      employeeCode,
      companyId,
      status: status as Prisma.EmployeeCreateManyInput["status"],
      statusEffectiveAt,
    });
    sections.employments.push({
      id: employmentId,
      tenantId: tenant.tenantId,
      employeeId,
      companyId,
      orgUnitId,
      positionId,
      employmentTypeId:
        masters.get(`EMPLOYMENT_TYPE:${employmentTypeKey}`) ?? null,
      startDate,
      endDate,
      contractEndDate,
      probationEndDate,
      status: status as Prisma.EmploymentCreateManyInput["status"],
      statusEffectiveAt,
      leaveFlag: false,
      inactiveFlag: status === "TERMINATED" || status === "ARCHIVED",
    });
    if (employeeRoleId) {
      sections.roles.push({
        id: sid(`seed:${key}:role:employee`),
        userId,
        roleId: employeeRoleId,
        companyId,
        effectiveFrom: startDate,
        effectiveTo: revokedAt,
        assignedBy: null,
      });
    }
    sections.scopes.push({
      id: sid(`seed:${key}:scope:own`),
      userId,
      scopeType: "OWN",
      companyId,
      orgUnitId: null,
      effectiveFrom: startDate,
      effectiveTo: revokedAt,
    });
    refs.push({
      id: employeeId,
      personId,
      employmentId,
      tenantCode: tenant.code,
      tenantId: tenant.tenantId,
      companyId,
      employeeCode,
      name: nameInfo.fullName,
      email,
      phone,
      gender,
      status,
      startDate,
      statusEffectiveAt,
      orgUnitId,
      positionId,
      positionTitle: position?.title ?? null,
      employmentTypeId:
        masters.get(`EMPLOYMENT_TYPE:${employmentTypeKey}`) ?? null,
      employmentTypeCode: employmentTypeKey,
      userId,
      isDemo: false,
      legalHold,
    });
  }

  await insertBatches(sections.persons, (batch) =>
    ctx.prisma.person.createMany({ data: batch, skipDuplicates: true }),
  );
  await insertBatches(sections.users, (batch) =>
    ctx.prisma.user.createMany({ data: batch, skipDuplicates: true }),
  );
  await insertBatches(sections.accounts, (batch) =>
    ctx.prisma.account.createMany({ data: batch, skipDuplicates: true }),
  );
  await insertBatches(sections.employees, (batch) =>
    ctx.prisma.employee.createMany({ data: batch, skipDuplicates: true }),
  );
  await insertBatches(sections.employments, (batch) =>
    ctx.prisma.employment.createMany({ data: batch, skipDuplicates: true }),
  );
  await insertBatches(sections.links, (batch) =>
    ctx.prisma.identityLink.createMany({ data: batch, skipDuplicates: true }),
  );
  await insertBatches(sections.roles, (batch) =>
    ctx.prisma.userRole.createMany({ data: batch, skipDuplicates: true }),
  );
  await insertBatches(sections.scopes, (batch) =>
    ctx.prisma.accessScope.createMany({ data: batch, skipDuplicates: true }),
  );
  return refs;
}

async function ensureTenantAdmins(
  ctx: SeedContext,
  tenant: TenantInfo,
): Promise<{ adminUserId: string | null; hrdUserId: string | null }> {
  if (tenant.code === "STC") {
    const users = await ctx.prisma.user.findMany({
      where: { email: { in: ["hrd@example.com", "tenant.admin@example.com"] } },
      select: { id: true, email: true },
    });
    return {
      adminUserId:
        users.find((u) => u.email === "tenant.admin@example.com")?.id ?? null,
      hrdUserId: users.find((u) => u.email === "hrd@example.com")?.id ?? null,
    };
  }
  const prefix = tenant.code.toLowerCase();
  const result: { adminUserId: string | null; hrdUserId: string | null } = {
    adminUserId: null,
    hrdUserId: null,
  };
  for (const [suffix, roleCode, scopeType] of [
    ["admin", "HRIS-ROLE-002", "TENANT"],
    ["hrd", "HRIS-ROLE-003", "COMPANY"],
  ] as const) {
    const email = `${prefix}.${suffix}@example.com`;
    const userId = sid(`seed:tenant-admin:${tenant.code}:${suffix}`);
    const name =
      suffix === "admin"
        ? `${tenant.code} Tenant Admin`
        : `${tenant.code} HR Admin`;
    await ctx.prisma.user.upsert({
      where: { email },
      update: {
        name,
        tenantId: tenant.tenantId,
        accountType: suffix === "admin" ? "TENANT_ADMIN" : "HRD",
        status: "ACTIVE",
        emailVerified: true,
      },
      create: {
        id: userId,
        name,
        email,
        tenantId: tenant.tenantId,
        accountType: suffix === "admin" ? "TENANT_ADMIN" : "HRD",
        status: "ACTIVE",
        emailVerified: true,
        jobTitle: suffix === "admin" ? "Tenant Administrator" : "HR Generalist",
      },
    });
    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email } });
    await ctx.prisma.account.upsert({
      where: { id: sid(`seed:tenant-admin:${tenant.code}:${suffix}:account`) },
      update: { password: ctx.passwordHash },
      create: {
        id: sid(`seed:tenant-admin:${tenant.code}:${suffix}:account`),
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: ctx.passwordHash,
      },
    });
    const roleId = ctx.systemRoles[roleCode];
    if (roleId) {
      await ctx.prisma.userRole.upsert({
        where: { id: sid(`seed:tenant-admin:${tenant.code}:${suffix}:role`) },
        update: {},
        create: {
          id: sid(`seed:tenant-admin:${tenant.code}:${suffix}:role`),
          userId: user.id,
          roleId,
          companyId: scopeType === "COMPANY" ? tenant.companyId : null,
          effectiveFrom: dateAtUtc(2024, 1, 1),
          assignedBy: null,
        },
      });
    }
    await ctx.prisma.accessScope.upsert({
      where: { id: sid(`seed:tenant-admin:${tenant.code}:${suffix}:scope`) },
      update: {},
      create: {
        id: sid(`seed:tenant-admin:${tenant.code}:${suffix}:scope`),
        userId: user.id,
        scopeType,
        companyId: scopeType === "COMPANY" ? tenant.companyId : null,
        effectiveFrom: dateAtUtc(2024, 1, 1),
      },
    });
    if (suffix === "admin") result.adminUserId = user.id;
    else result.hrdUserId = user.id;
  }
  return result;
}

async function ensureReportingAndManagers(
  ctx: SeedContext,
  tenant: TenantInfo,
  org: TenantOrgData,
): Promise<void> {
  const employees = org.employees;
  const byUnit = new Map<string, EmployeeSeed[]>();
  for (const employee of employees) {
    if (!employee.orgUnitId) continue;
    const list = byUnit.get(employee.orgUnitId) ?? [];
    list.push(employee);
    byUnit.set(employee.orgUnitId, list);
  }
  const managerPool: EmployeeSeed[] = [];
  for (const list of byUnit.values()) {
    const sorted = [...list].sort((a, b) =>
      a.employeeCode.localeCompare(b.employeeCode),
    );
    const preferred =
      sorted.find((employee) =>
        /Manager|Head|Director|Supervisor/.test(employee.positionTitle ?? ""),
      ) ?? sorted[0];
    if (preferred) managerPool.push(preferred);
  }
  const demoManager = employees.find((e) => e.email === "manager@example.com");
  if (demoManager) managerPool.unshift(demoManager);
  const uniqueManagers = [
    ...new Map(managerPool.map((e) => [e.id, e])).values(),
  ];
  if (uniqueManagers.length === 0) return;

  const existingAssignments = await ctx.prisma.reportingAssignment.findMany({
    where: { tenantId: tenant.tenantId },
    select: { employeeId: true, type: true, effectiveTo: true },
  });
  const activePrimary = new Set(
    existingAssignments
      .filter((row) => row.type === "PRIMARY" && row.effectiveTo === null)
      .map((row) => row.employeeId),
  );
  const assignments: Prisma.ReportingAssignmentCreateManyInput[] = [];
  const managedIds = new Set<string>();

  for (const employee of employees) {
    if (activePrimary.has(employee.id)) continue;
    const unitPeers =
      (employee.orgUnitId ? byUnit.get(employee.orgUnitId) : undefined) ?? [];
    const candidates = unitPeers.filter((peer) => peer.id !== employee.id);
    const manager =
      (employee.email !== "employee@example.com" &&
      demoManager &&
      candidates.length === 0
        ? demoManager
        : undefined) ??
      seedPick(
        `reporting:${tenant.code}:${employee.id}`,
        candidates.length > 0
          ? candidates
          : uniqueManagers.filter((m) => m.id !== employee.id),
      );
    if (!manager || manager.id === employee.id) continue;
    managedIds.add(manager.id);
    assignments.push({
      id: sid(`seed:reporting:${tenant.code}:${employee.id}:primary`),
      tenantId: tenant.tenantId,
      employeeId: employee.id,
      managerEmployeeId: manager.id,
      type: "PRIMARY",
      effectiveFrom: dayOnly(employee.startDate),
      effectiveTo: null,
      note: "Seeded primary reporting line",
    });
    if (seedChance(`reporting:${tenant.code}:${employee.id}:history`, 0.12)) {
      const oldManager = seedPick(
        `reporting-old:${tenant.code}:${employee.id}`,
        uniqueManagers.filter(
          (m) => m.id !== employee.id && m.id !== manager.id,
        ),
      );
      if (oldManager) {
        const closedEnd = addDays(dayOnly(employee.startDate), -1);
        const closedStart = addDays(closedEnd, -365);
        if (closedStart.getTime() < closedEnd.getTime()) {
          assignments.push({
            id: sid(`seed:reporting:${tenant.code}:${employee.id}:history`),
            tenantId: tenant.tenantId,
            employeeId: employee.id,
            managerEmployeeId: oldManager.id,
            type: "PRIMARY",
            effectiveFrom: closedStart,
            effectiveTo: closedEnd,
            note: "Historical reporting line",
          });
        }
      }
    }
    if (seedChance(`reporting:${tenant.code}:${employee.id}:secondary`, 0.05)) {
      const secondary = seedPick(
        `reporting-secondary:${tenant.code}:${employee.id}`,
        uniqueManagers.filter(
          (m) => m.id !== employee.id && m.id !== manager.id,
        ),
      );
      if (secondary) {
        assignments.push({
          id: sid(`seed:reporting:${tenant.code}:${employee.id}:secondary`),
          tenantId: tenant.tenantId,
          employeeId: employee.id,
          managerEmployeeId: secondary.id,
          type: "SECONDARY",
          effectiveFrom: dayOnly(employee.startDate),
          effectiveTo: null,
          note: "Seeded secondary reporting line",
        });
      }
    }
  }
  if (assignments.length > 0) {
    await insertBatches(assignments, (batch) =>
      ctx.prisma.reportingAssignment.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
  }

  const managerRoleId = ctx.systemRoles["HRIS-ROLE-007"];
  if (managerRoleId) {
    const managerEmployees = employees.filter(
      (e) => managedIds.has(e.id) && e.userId,
    );
    const roleRows: Prisma.UserRoleCreateManyInput[] = [];
    const scopeRows: Prisma.AccessScopeCreateManyInput[] = [];
    const existingRoles = await ctx.prisma.userRole.findMany({
      where: {
        userId: { in: managerEmployees.map((e) => e.userId!) },
        roleId: managerRoleId,
        effectiveTo: null,
      },
      select: { userId: true },
    });
    const hasManagerRole = new Set(existingRoles.map((row) => row.userId));
    for (const employee of managerEmployees) {
      if (hasManagerRole.has(employee.userId!)) continue;
      roleRows.push({
        id: sid(`seed:manager-role:${tenant.code}:${employee.id}`),
        userId: employee.userId!,
        roleId: managerRoleId,
        companyId: tenant.companyId,
        effectiveFrom: dayOnly(employee.startDate),
        assignedBy: null,
      });
      scopeRows.push({
        id: sid(`seed:manager-scope:${tenant.code}:${employee.id}`),
        userId: employee.userId!,
        scopeType: "DIRECT_REPORTS",
        companyId: tenant.companyId,
        effectiveFrom: dayOnly(employee.startDate),
        effectiveTo: null,
      });
    }
    if (roleRows.length > 0) {
      await insertBatches(roleRows, (batch) =>
        ctx.prisma.userRole.createMany({ data: batch, skipDuplicates: true }),
      );
    }
    if (scopeRows.length > 0) {
      await insertBatches(scopeRows, (batch) =>
        ctx.prisma.accessScope.createMany({
          data: batch,
          skipDuplicates: true,
        }),
      );
    }
  }
}

async function ensureEmploymentEvents(
  ctx: SeedContext,
  tenant: TenantInfo,
  org: TenantOrgData,
): Promise<void> {
  const anchor = dayOnly(ctx.anchor);
  const creatorId =
    org.hrdUserId ??
    org.adminUserId ??
    org.employees[0]?.userId ??
    "seed-system";
  const events: Prisma.EmploymentEventCreateManyInput[] = [];
  const generated = org.employees.filter((e) => !e.isDemo);
  const stride = tenant.code === "STC" ? 7 : 6;
  const eventTypes = [
    "PROMOTION",
    "TRANSFER",
    "MANAGER_CHANGE",
    "STATUS_CHANGE",
    "CONTRACT_CHANGE",
  ] as const;
  const statuses = [
    "APPLIED",
    "APPLIED",
    "SCHEDULED",
    "PENDING_APPROVAL",
    "REJECTED",
    "CANCELLED",
  ] as const;
  for (let index = 0; index < generated.length; index += stride) {
    const employee = generated[index]!;
    for (let variant = 0; variant < 3; variant += 1) {
      const key = `event:${tenant.code}:${employee.id}:${variant}`;
      const eventType = seedPick(`${key}:type`, eventTypes);
      const status = seedPick(`${key}:status`, statuses);
      const effectiveDate =
        status === "SCHEDULED" || status === "PENDING_APPROVAL"
          ? addDays(anchor, seedInt(`${key}:days`, 5, 120))
          : addDays(anchor, -seedInt(`${key}:days`, 10, 420));
      const appliedAt = status === "APPLIED" ? effectiveDate : null;
      events.push({
        id: sid(`seed:${key}`),
        tenantId: tenant.tenantId,
        employeeId: employee.id,
        eventType,
        effectiveDate,
        reason: `Seeded ${eventType.toLowerCase().replace(/_/g, " ")} for planning cycle`,
        beforeSnapshot: {
          positionId: employee.positionId,
          orgUnitId: employee.orgUnitId,
          status: employee.status,
        },
        afterSnapshot: {
          positionId: employee.positionId,
          orgUnitId: employee.orgUnitId,
          status: "ACTIVE",
          note: "seed snapshot",
        },
        documentId: null,
        status,
        workflowInstanceId: null,
        createdBy: creatorId,
        appliedAt,
        createdAt: addDays(effectiveDate, -14),
        updatedAt: status === "APPLIED" ? effectiveDate : addDays(anchor, -2),
      });
    }
  }
  if (events.length > 0) {
    await insertBatches(events, (batch) =>
      ctx.prisma.employmentEvent.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
  }
}

async function ensureOnboarding(
  ctx: SeedContext,
  tenant: TenantInfo,
  org: TenantOrgData,
): Promise<void> {
  const templateCount = tenant.code === "STC" ? 4 : 2;
  const employmentTypeCodes = ["FULL_TIME", "CONTRACT", "INTERN", "PART_TIME"];
  const templateTasks = [
    {
      code: "SIGN_CONTRACT",
      title: "Sign employment contract",
      ownerRole: "HRD",
      dueOffsetDays: 2,
      required: true,
      requiresEvidence: true,
    },
    {
      code: "SUBMIT_IDENTITY",
      title: "Submit identity documents",
      ownerRole: "HRD",
      dueOffsetDays: 3,
      required: true,
      requiresEvidence: true,
    },
    {
      code: "SETUP_IT",
      title: "IT account and equipment setup",
      ownerRole: "IT",
      dueOffsetDays: 2,
      required: true,
      requiresEvidence: false,
    },
    {
      code: "BANK_PAYROLL",
      title: "Register payroll bank account",
      ownerRole: "FINANCE",
      dueOffsetDays: 4,
      required: true,
      requiresEvidence: false,
    },
    {
      code: "SECURITY_BRIEF",
      title: "Security and compliance briefing",
      ownerRole: "HRD",
      dueOffsetDays: 5,
      required: true,
      requiresEvidence: false,
    },
    {
      code: "MEET_BUDDY",
      title: "Meet onboarding buddy",
      ownerRole: "MANAGER",
      dueOffsetDays: 7,
      required: false,
      requiresEvidence: false,
    },
    {
      code: "PROBATION_PLAN",
      title: "Agree probation plan",
      ownerRole: "MANAGER",
      dueOffsetDays: 10,
      required: true,
      requiresEvidence: false,
    },
  ];
  const templateRecords: Array<{ id: string; tasks: typeof templateTasks }> =
    [];
  for (let i = 0; i < templateCount; i += 1) {
    const id = sid(`seed:onboarding-template:${tenant.code}:${i}`);
    const employmentTypeCode =
      employmentTypeCodes[i % employmentTypeCodes.length]!;
    const record = await ctx.prisma.onboardingTemplate.upsert({
      where: { id },
      update: {
        name: `Onboarding - ${employmentTypeCode}`,
        companyId: tenant.companyId,
        employmentTypeId:
          org.masters.get(`EMPLOYMENT_TYPE:${employmentTypeCode}`) ?? null,
        active: true,
      },
      create: {
        id,
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        employmentTypeId:
          org.masters.get(`EMPLOYMENT_TYPE:${employmentTypeCode}`) ?? null,
        name: `Onboarding - ${employmentTypeCode}`,
        active: true,
      },
    });
    for (const task of templateTasks) {
      await ctx.prisma.onboardingTemplateTask.upsert({
        where: {
          templateId_code: { templateId: id, code: task.code },
        },
        update: { ...task },
        create: {
          id: sid(`seed:onboarding-template-task:${id}:${task.code}`),
          templateId: id,
          ...task,
        },
      });
    }
    templateRecords.push({ id: record.id, tasks: templateTasks });
  }
  const anchor = dayOnly(ctx.anchor);
  const recentEmployees = org.employees
    .filter(
      (employee) =>
        employee.status === "PREBOARDING" ||
        employee.status === "PROBATION" ||
        employee.startDate.getTime() > addDays(anchor, -120).getTime(),
    )
    .slice(0, tenant.code === "STC" ? 45 : tenant.code === "TCN" ? 18 : 10);
  const ownerPool = org.employees
    .filter((e) => e.userId && e.status === "ACTIVE")
    .slice(0, 8);
  const taskRows: Prisma.OnboardingTaskCreateManyInput[] = [];
  for (const employee of recentEmployees) {
    for (let t = 0; t < templateTasks.length; t += 1) {
      const task = templateTasks[t]!;
      const key = `onboarding-task:${tenant.code}:${employee.id}:${task.code}`;
      const status = seedPick(`${key}:status`, [
        "COMPLETED",
        "COMPLETED",
        "COMPLETED",
        "WAIVED",
        "IN_PROGRESS",
        "ASSIGNED",
        "NOT_STARTED",
        "NOT_STARTED",
      ]);
      const completed = status === "COMPLETED" || status === "WAIVED";
      const owner =
        task.ownerRole === "MANAGER"
          ? (ownerPool.find((e) => e.email !== employee.email) ?? ownerPool[0])
          : ownerPool[t % Math.max(1, ownerPool.length)];
      taskRows.push({
        id: sid(`seed:${key}`),
        tenantId: tenant.tenantId,
        employeeId: employee.id,
        taskCode: `${task.code}`,
        title: task.title,
        ownerUserId: owner?.userId ?? null,
        dueDate: addDays(dayOnly(employee.startDate), task.dueOffsetDays),
        status: status as Prisma.OnboardingTaskCreateManyInput["status"],
        evidenceDocumentId: null,
        waiverReason:
          status === "WAIVED" ? "Completed equivalent training earlier" : null,
        completedAt: completed
          ? addDays(dayOnly(employee.startDate), task.dueOffsetDays + 1)
          : null,
        createdAt: addDays(dayOnly(employee.startDate), -2),
        updatedAt: completed
          ? addDays(dayOnly(employee.startDate), task.dueOffsetDays + 1)
          : addDays(dayOnly(employee.startDate), -1),
      });
    }
  }
  if (taskRows.length > 0) {
    await insertBatches(taskRows, (batch) =>
      ctx.prisma.onboardingTask.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
  }
}

async function ensureNumbering(
  ctx: SeedContext,
  tenant: TenantInfo,
  org: TenantOrgData,
): Promise<void> {
  const maxCode = org.employees.reduce((max, employee) => {
    const parsed = Number(employee.employeeCode.split("-").pop());
    return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
  }, 0);
  const nextSequence = Math.max(maxCode + 1, 1);
  const existing = await ctx.prisma.employeeCodeTemplate.findFirst({
    where: { tenantId: tenant.tenantId, active: true },
  });
  if (existing) {
    await ctx.prisma.employeeCodeTemplate.update({
      where: { id: existing.id },
      data: {
        prefix: tenant.prefix,
        sequenceLength: 5,
        yearFlag: false,
        resetPolicy: "NEVER",
        nextSequence,
        active: true,
      },
    });
  } else {
    await ctx.prisma.employeeCodeTemplate.create({
      data: {
        id: seedId(tenant, "employee-code-template"),
        tenantId: tenant.tenantId,
        prefix: tenant.prefix,
        sequenceLength: 5,
        yearFlag: false,
        resetPolicy: "NEVER",
        nextSequence,
        active: true,
      },
    });
  }
  const creator = org.hrdUserId ?? org.adminUserId ?? "seed-system";
  const jobs: Prisma.ImportJobCreateManyInput[] = [
    {
      id: sid(`seed:import-job:${tenant.code}:done`),
      tenantId: tenant.tenantId,
      entityType: "EMPLOYEE",
      status: "DONE",
      totalRows: 25,
      successRows: 25,
      errorRows: 0,
      errors: [],
      createdBy: creator,
      finishedAt: addDays(dayOnly(ctx.anchor), -40),
      createdAt: addDays(dayOnly(ctx.anchor), -40),
    },
    {
      id: sid(`seed:import-job:${tenant.code}:partial`),
      tenantId: tenant.tenantId,
      entityType: "EMPLOYEE",
      status: "PARTIAL",
      totalRows: 12,
      successRows: 9,
      errorRows: 3,
      errors: [
        { row: 3, field: "nik", code: "VALIDATION_FAILED" },
        { row: 7, field: "personalEmail", code: "EMPLOYEE_DUPLICATE" },
        { row: 11, field: "orgUnitId", code: "VALIDATION_FAILED" },
      ],
      createdBy: creator,
      finishedAt: addDays(dayOnly(ctx.anchor), -20),
      createdAt: addDays(dayOnly(ctx.anchor), -20),
    },
    {
      id: sid(`seed:import-job:${tenant.code}:failed`),
      tenantId: tenant.tenantId,
      entityType: "EMPLOYEE",
      status: "FAILED",
      totalRows: 4,
      successRows: 0,
      errorRows: 4,
      errors: [{ row: 1, field: "file", code: "VALIDATION_FAILED" }],
      createdBy: creator,
      finishedAt: addDays(dayOnly(ctx.anchor), -10),
      createdAt: addDays(dayOnly(ctx.anchor), -10),
    },
  ];
  await ctx.prisma.importJob.createMany({ data: jobs, skipDuplicates: true });
}

async function settleSeededIdentityState(
  ctx: SeedContext,
  tenant: TenantInfo,
  employees: EmployeeSeed[],
): Promise<void> {
  for (const employee of employees) {
    if (!employee.userId || employee.isDemo) continue;
    if (employee.status === "TERMINATED" || employee.status === "ARCHIVED") {
      await ctx.prisma.user.updateMany({
        where: { id: employee.userId },
        data: { status: "REVOKED" },
      });
      await ctx.prisma.identityLink.updateMany({
        where: {
          userId: employee.userId,
          tenantId: tenant.tenantId,
          revokedAt: null,
        },
        data: { revokedAt: employee.statusEffectiveAt },
      });
      await ctx.prisma.userRole.updateMany({
        where: { userId: employee.userId, effectiveTo: null },
        data: { effectiveTo: employee.statusEffectiveAt },
      });
      await ctx.prisma.accessScope.updateMany({
        where: { userId: employee.userId, effectiveTo: null },
        data: { effectiveTo: employee.statusEffectiveAt },
      });
    } else if (employee.status === "PREBOARDING") {
      await ctx.prisma.user.updateMany({
        where: { id: employee.userId, status: "PENDING_ACTIVATION" },
        data: { status: "ACTIVE" },
      });
    }
  }
}

export async function seedOrgPeopleExt(
  ctx: SeedContext,
): Promise<Record<TenantCode, TenantOrgData>> {
  const result: Record<TenantCode, TenantOrgData> = {} as Record<
    TenantCode,
    TenantOrgData
  >;
  for (const code of ["STC", "TCN", "TCL"] as const) {
    const tenant = ctx.tenants[code];
    const masters = await ensureMasters(ctx, tenant);
    const units = await ensureOrgUnits(ctx, tenant);
    const positions = await ensurePositions(ctx, tenant, units, masters);
    const demoEmployees = await loadDemoEmployees(ctx, tenant);
    const generated = await generateEmployees(
      ctx,
      tenant,
      units,
      positions,
      masters,
    );
    const admins = await ensureTenantAdmins(ctx, tenant);
    const employees = [...demoEmployees, ...generated];
    const data: TenantOrgData = {
      tenant,
      masters,
      units,
      positions,
      employees,
      hrdUserId: admins.hrdUserId,
      adminUserId: admins.adminUserId,
    };
    await settleSeededIdentityState(ctx, tenant, employees);
    await ensureReportingAndManagers(ctx, tenant, data);
    await ensureEmploymentEvents(ctx, tenant, data);
    await ensureOnboarding(ctx, tenant, data);
    await ensureNumbering(ctx, tenant, data);
    result[code] = data;
    console.log(
      `[seed] ${code}: ${employees.length} employees, ${units.length} org units, ${positions.length} positions`,
    );
  }
  return result;
}

export const SEED_TIMEZONE = APP_TIMEZONE;

// Kept exported for other seed modules that need stable date math.
export const seedDateHelpers = { addDays, addMonths, dateAtUtc, dayOnly };
