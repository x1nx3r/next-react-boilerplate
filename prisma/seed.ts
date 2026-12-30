import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { ulid } from "ulid";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedExtensive } from "./seed/index";
import {
  ALL_PERMISSION_KEYS,
  LEAVE_HR_HEAD_ROLE,
  PERMISSION_REGISTRY,
  SYSTEM_ROLE_SEEDS,
  permissionKeysForRole,
  validateRolePresets,
} from "../src/lib/identity/permission-registry";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to seed the database.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

const YEAR = new Date().getUTCFullYear();
const CURRENT_YEAR = YEAR;
const EPOCH = new Date("2024-01-01T00:00:00.000Z");
const APP_TIMEZONE = "Asia/Jakarta";

type DemoUserSeed = {
  email: string;
  name: string;
  accountType:
    | "PLATFORM_ADMIN"
    | "TENANT_ADMIN"
    | "HRD"
    | "PAYROLL"
    | "RECRUITER"
    | "HIRING_MANAGER"
    | "MANAGER"
    | "EMPLOYEE"
    | "FINANCE"
    | "ATTENDANCE_ADMIN"
    | "AUDITOR";
  roleCodes: string[];
  scopeType:
    "OWN" | "DIRECT_REPORTS" | "DEPARTMENT" | "COMPANY" | "TENANT" | "GROUP";
  jobTitle: string;
  positionTitle?: string;
};

const demoUsers: DemoUserSeed[] = [
  {
    email: "platform@example.com",
    name: "Platform Admin",
    accountType: "PLATFORM_ADMIN",
    roleCodes: ["HRIS-ROLE-001"],
    scopeType: "GROUP",
    jobTitle: "Platform Administrator",
  },
  {
    email: "tenant.admin@example.com",
    name: "Tenant Admin",
    accountType: "TENANT_ADMIN",
    roleCodes: ["HRIS-ROLE-002"],
    scopeType: "TENANT",
    jobTitle: "Tenant Administrator",
  },
  {
    email: "hrd@example.com",
    name: "HR Admin",
    accountType: "HRD",
    roleCodes: ["HRIS-ROLE-003"],
    scopeType: "COMPANY",
    jobTitle: "HR Generalist",
    positionTitle: "HR Generalist",
  },
  {
    email: "payroll@example.com",
    name: "Payroll Officer",
    accountType: "PAYROLL",
    roleCodes: ["HRIS-ROLE-004"],
    scopeType: "COMPANY",
    jobTitle: "Payroll Specialist",
    positionTitle: "Payroll Specialist",
  },
  {
    email: "recruiter@example.com",
    name: "Recruiter",
    accountType: "RECRUITER",
    roleCodes: ["HRIS-ROLE-005"],
    scopeType: "COMPANY",
    jobTitle: "Recruiter",
  },
  {
    email: "hiring.manager@example.com",
    name: "Hiring Manager",
    accountType: "HIRING_MANAGER",
    roleCodes: ["HRIS-ROLE-006"],
    scopeType: "COMPANY",
    jobTitle: "Hiring Manager",
    positionTitle: "Engineering Manager",
  },
  {
    email: "manager@example.com",
    name: "Engineering Manager",
    accountType: "MANAGER",
    roleCodes: ["HRIS-ROLE-007"],
    scopeType: "DIRECT_REPORTS",
    jobTitle: "Engineering Manager",
    positionTitle: "Engineering Manager",
  },
  {
    email: "employee@example.com",
    name: "Software Engineer",
    accountType: "EMPLOYEE",
    roleCodes: ["HRIS-ROLE-008"],
    scopeType: "OWN",
    jobTitle: "Software Engineer",
    positionTitle: "Software Engineer",
  },
  {
    email: "finance@example.com",
    name: "Finance Analyst",
    accountType: "FINANCE",
    roleCodes: ["HRIS-ROLE-009"],
    scopeType: "COMPANY",
    jobTitle: "Finance Analyst",
  },
  {
    email: "attendance@example.com",
    name: "Attendance Admin",
    accountType: "ATTENDANCE_ADMIN",
    roleCodes: ["HRIS-ROLE-010"],
    scopeType: "COMPANY",
    jobTitle: "Attendance Administrator",
  },
  {
    email: "auditor@example.com",
    name: "Auditor",
    accountType: "AUDITOR",
    roleCodes: ["HRIS-ROLE-011"],
    scopeType: "TENANT",
    jobTitle: "Internal Auditor",
  },
  {
    email: "hr.head@example.com",
    name: "HR Head",
    accountType: "HRD",
    roleCodes: ["HRIS-ROLE-003", LEAVE_HR_HEAD_ROLE.code],
    scopeType: "COMPANY",
    jobTitle: "HR Head",
    positionTitle: "HR Generalist",
  },
];

async function seedPlatform() {
  const group = await prisma.group.upsert({
    where: { code: "STC-GROUP" },
    update: { name: "STC Group" },
    create: { code: "STC-GROUP", name: "STC Group" },
  });

  const tenants = new Map<string, string>();
  const companies = new Map<string, string>();
  for (const code of ["STC", "TCN", "TCL"] as const) {
    const tenant = await prisma.tenant.upsert({
      where: { code },
      update: {
        groupId: group.id,
        name: code === "STC" ? "STC" : code,
        defaultTimezone: APP_TIMEZONE,
      },
      create: {
        groupId: group.id,
        code,
        name: code === "STC" ? "STC" : code,
        defaultTimezone: APP_TIMEZONE,
      },
    });
    tenants.set(code, tenant.id);
    const company = await prisma.company.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code } },
      update: {
        groupId: group.id,
        name: `${code}`,
        timezone: APP_TIMEZONE,
        currency: "IDR",
      },
      create: {
        tenantId: tenant.id,
        groupId: group.id,
        code,
        name: `${code}`,
        timezone: APP_TIMEZONE,
        currency: "IDR",
      },
    });
    companies.set(code, company.id);
  }
  return { group, tenants, companies };
}

async function seedPermissions() {
  const permissionIds = new Map<string, string>();
  for (const permission of PERMISSION_REGISTRY) {
    const record = await prisma.permission.upsert({
      where: { key: permission.key },
      update: {
        module: permission.module,
        action: permission.action,
        label: permission.label,
      },
      create: {
        key: permission.key,
        module: permission.module,
        action: permission.action,
        label: permission.label,
      },
    });
    permissionIds.set(permission.key, record.id);
  }
  return permissionIds;
}

async function ensureRole(params: {
  tenantId: string | null;
  code: string;
  name: string;
  description: string;
  kind: "SYSTEM" | "TENANT";
  isSystem: boolean;
  permissionKeys: readonly string[];
  permissionIds: Map<string, string>;
}) {
  const existing = await prisma.role.findFirst({
    where: { tenantId: params.tenantId, code: params.code },
  });
  const role = existing
    ? await prisma.role.update({
        where: { id: existing.id },
        data: existing.isSystem
          ? { kind: params.kind, isSystem: params.isSystem }
          : {
              name: params.name,
              description: params.description,
              kind: params.kind,
              isSystem: params.isSystem,
            },
      })
    : await prisma.role.create({
        data: {
          tenantId: params.tenantId,
          code: params.code,
          name: params.name,
          description: params.description,
          kind: params.kind,
          isSystem: params.isSystem,
        },
      });
  // Preserve platform-admin edits to existing seeded system roles.
  if (existing?.isSystem) return role;

  const desiredIds = params.permissionKeys
    .map((key) => params.permissionIds.get(key))
    .filter((id): id is string => Boolean(id));
  const existingPermissions = await prisma.rolePermission.findMany({
    where: { roleId: role.id },
    select: { permissionId: true },
  });
  const existingSet = new Set(
    existingPermissions.map((row) => row.permissionId),
  );
  const desiredSet = new Set(desiredIds);
  const toAdd = desiredIds.filter((id) => !existingSet.has(id));
  const toRemove = existingPermissions
    .map((row) => row.permissionId)
    .filter((id) => !desiredSet.has(id));
  if (toRemove.length > 0) {
    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id, permissionId: { in: toRemove } },
    });
  }
  if (toAdd.length > 0) {
    await prisma.rolePermission.createMany({
      data: toAdd.map((permissionId) => ({
        roleId: role.id,
        permissionId,
      })),
    });
  }
  return role;
}

async function seedRoles(stcTenantId: string) {
  const presetProblems = validateRolePresets();
  if (presetProblems.length > 0) {
    throw new Error(
      `Invalid role permission presets: ${presetProblems.join(", ")}`,
    );
  }
  const permissionIds = await seedPermissions();
  const roleIds = new Map<string, string>();
  for (const definition of SYSTEM_ROLE_SEEDS) {
    const role = await ensureRole({
      tenantId: null,
      code: definition.code,
      name: definition.name,
      description: definition.description,
      kind: "SYSTEM",
      isSystem: true,
      permissionKeys: permissionKeysForRole(definition.code),
      permissionIds,
    });
    roleIds.set(role.code, role.id);
  }
  const customRole = await ensureRole({
    tenantId: stcTenantId,
    code: LEAVE_HR_HEAD_ROLE.code,
    name: LEAVE_HR_HEAD_ROLE.name,
    description: LEAVE_HR_HEAD_ROLE.description,
    kind: "TENANT",
    isSystem: false,
    permissionKeys: LEAVE_HR_HEAD_ROLE.permissions,
    permissionIds,
  });
  roleIds.set(`${stcTenantId}:${customRole.code}`, customRole.id);
  return roleIds;
}

async function ensureCredentialAccount(userId: string, passwordHash: string) {
  const existing = await prisma.account.findFirst({
    where: { userId, providerId: "credential" },
    select: { id: true },
  });
  if (existing) {
    await prisma.account.update({
      where: { id: existing.id },
      data: { password: passwordHash },
    });
    return;
  }
  await prisma.account.create({
    data: {
      id: ulid(),
      userId,
      accountId: userId,
      providerId: "credential",
      password: passwordHash,
    },
  });
}

async function ensureIdentityLink(params: {
  userId: string;
  tenantId: string;
  email: string;
  personId: string | null;
  employeeId: string | null;
}) {
  const key = {
    tenantId: params.tenantId,
    provider: "PASSWORD" as const,
    externalSubject: params.userId,
  };
  const data = {
    userId: params.userId,
    tenantId: params.tenantId,
    provider: "PASSWORD" as const,
    externalSubject: params.userId,
    emailSnapshot: params.email,
    personId: params.personId,
    employeeId: params.employeeId,
    revokedAt: null,
  };
  await prisma.identityLink.upsert({
    where: { tenantId_provider_externalSubject: key },
    create: data,
    update: {
      userId: data.userId,
      emailSnapshot: data.emailSnapshot,
      personId: data.personId,
      employeeId: data.employeeId,
      revokedAt: null,
    },
  });
}

async function ensureUserRole(params: {
  userId: string;
  roleId: string;
  companyId: string | null;
  effectiveFrom: Date;
  assignedBy: string | null;
}) {
  const existing = await prisma.userRole.findFirst({
    where: {
      userId: params.userId,
      roleId: params.roleId,
      companyId: params.companyId,
      effectiveTo: null,
    },
  });
  if (existing) {
    await prisma.userRole.update({
      where: { id: existing.id },
      data: { effectiveFrom: params.effectiveFrom },
    });
    return existing;
  }
  return prisma.userRole.create({
    data: {
      userId: params.userId,
      roleId: params.roleId,
      companyId: params.companyId,
      effectiveFrom: params.effectiveFrom,
      assignedBy: params.assignedBy,
    },
  });
}

async function ensureAccessScope(params: {
  userId: string;
  scopeType:
    "OWN" | "DIRECT_REPORTS" | "DEPARTMENT" | "COMPANY" | "TENANT" | "GROUP";
  companyId: string | null;
  effectiveFrom: Date;
}) {
  const existing = await prisma.accessScope.findFirst({
    where: {
      userId: params.userId,
      scopeType: params.scopeType,
      companyId: params.companyId,
      orgUnitId: null,
      effectiveTo: null,
    },
  });
  if (existing) {
    await prisma.accessScope.update({
      where: { id: existing.id },
      data: { effectiveFrom: params.effectiveFrom },
    });
    return existing;
  }
  return prisma.accessScope.create({
    data: {
      userId: params.userId,
      scopeType: params.scopeType,
      companyId: params.companyId,
      effectiveFrom: params.effectiveFrom,
    },
  });
}

async function seedUsers(params: {
  stcTenantId: string;
  stcCompanyId: string;
  roleIds: Map<string, string>;
}) {
  const passwordHash = await hashPassword("password");
  const users = new Map<string, { id: string; employeeId: string }>();

  for (const [index, demo] of demoUsers.entries()) {
    const user = await prisma.user.upsert({
      where: { email: demo.email },
      update: {
        name: demo.name,
        tenantId: params.stcTenantId,
        accountType: demo.accountType,
        status: "ACTIVE",
        emailVerified: true,
        jobTitle: demo.jobTitle,
      },
      create: {
        name: demo.name,
        email: demo.email,
        tenantId: params.stcTenantId,
        accountType: demo.accountType,
        status: "ACTIVE",
        emailVerified: true,
        jobTitle: demo.jobTitle,
      },
    });
    await ensureCredentialAccount(user.id, passwordHash);

    for (const roleCode of demo.roleCodes) {
      const roleId =
        roleCode === LEAVE_HR_HEAD_ROLE.code
          ? params.roleIds.get(`${params.stcTenantId}:${roleCode}`)
          : params.roleIds.get(roleCode);
      if (!roleId) {
        throw new Error(`Role ${roleCode} is missing during seed.`);
      }
      await ensureUserRole({
        userId: user.id,
        roleId,
        companyId:
          demo.scopeType === "GROUP" || demo.scopeType === "TENANT"
            ? null
            : params.stcCompanyId,
        effectiveFrom: EPOCH,
        assignedBy: null,
      });
    }

    await ensureAccessScope({
      userId: user.id,
      scopeType: demo.scopeType,
      companyId:
        demo.scopeType === "GROUP" || demo.scopeType === "TENANT"
          ? null
          : params.stcCompanyId,
      effectiveFrom: EPOCH,
    });

    const personEmail = demo.email;
    let person = await prisma.person.findFirst({
      where: { tenantId: params.stcTenantId, personalEmail: personEmail },
    });
    if (person) {
      person = await prisma.person.update({
        where: { id: person.id },
        data: { legalName: demo.name, status: "ACTIVE" },
      });
    } else {
      person = await prisma.person.create({
        data: {
          tenantId: params.stcTenantId,
          legalName: demo.name,
          personalEmail: personEmail,
          status: "ACTIVE",
        },
      });
    }

    const employeeCode = `STC-${String(index + 1).padStart(5, "0")}`;
    const employee = await prisma.employee.upsert({
      where: {
        tenantId_employeeCode: {
          tenantId: params.stcTenantId,
          employeeCode,
        },
      },
      update: {
        personId: person.id,
        companyId: params.stcCompanyId,
        status: "ACTIVE",
        statusEffectiveAt: EPOCH,
      },
      create: {
        tenantId: params.stcTenantId,
        personId: person.id,
        employeeCode,
        companyId: params.stcCompanyId,
        status: "ACTIVE",
        statusEffectiveAt: EPOCH,
      },
    });
    await ensureIdentityLink({
      userId: user.id,
      tenantId: params.stcTenantId,
      email: demo.email,
      personId: person.id,
      employeeId: employee.id,
    });
    users.set(demo.email, { id: user.id, employeeId: employee.id });
  }
  return users;
}

async function seedMasters(tenantId: string) {
  const masters = new Map<string, string>();
  const values: Array<{
    type:
      | "JOB_FAMILY"
      | "ROLE_CATEGORY"
      | "LEVEL"
      | "GRADE"
      | "EMPLOYMENT_TYPE"
      | "EMPLOYMENT_STATUS";
    code: string;
    name: string;
    rank?: number;
  }> = [
    { type: "JOB_FAMILY", code: "ENGINEERING", name: "Engineering" },
    { type: "JOB_FAMILY", code: "PEOPLE", name: "People" },
    { type: "LEVEL", code: "L1", name: "L1", rank: 1 },
    { type: "LEVEL", code: "L2", name: "L2", rank: 2 },
    { type: "LEVEL", code: "L3", name: "L3", rank: 3 },
    { type: "LEVEL", code: "L4", name: "L4", rank: 4 },
    { type: "GRADE", code: "G1", name: "G1", rank: 1 },
    { type: "GRADE", code: "G2", name: "G2", rank: 2 },
    { type: "GRADE", code: "G3", name: "G3", rank: 3 },
    { type: "GRADE", code: "G4", name: "G4", rank: 4 },
    { type: "EMPLOYMENT_TYPE", code: "FULL_TIME", name: "Full Time", rank: 1 },
    { type: "EMPLOYMENT_TYPE", code: "CONTRACT", name: "Contract", rank: 2 },
    {
      type: "EMPLOYMENT_STATUS",
      code: "PREBOARDING",
      name: "Preboarding",
      rank: 1,
    },
    {
      type: "EMPLOYMENT_STATUS",
      code: "PROBATION",
      name: "Probation",
      rank: 2,
    },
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
  for (const value of values) {
    const record = await prisma.masterValue.upsert({
      where: {
        tenantId_type_code: {
          tenantId,
          type: value.type,
          code: value.code,
        },
      },
      update: { name: value.name, rank: value.rank ?? null, active: true },
      create: {
        tenantId,
        type: value.type,
        code: value.code,
        name: value.name,
        rank: value.rank ?? null,
        active: true,
      },
    });
    masters.set(`${value.type}:${value.code}`, record.id);
  }
  return masters;
}

async function seedOrganization(params: {
  tenantId: string;
  companyId: string;
  masters: Map<string, string>;
}) {
  const units = new Map<string, string>();
  const engineering = await prisma.organizationUnit.upsert({
    where: {
      tenantId_companyId_code: {
        tenantId: params.tenantId,
        companyId: params.companyId,
        code: "ENG",
      },
    },
    update: { name: "Engineering", type: "DIVISION", status: "ACTIVE" },
    create: {
      tenantId: params.tenantId,
      companyId: params.companyId,
      type: "DIVISION",
      name: "Engineering",
      code: "ENG",
      status: "ACTIVE",
    },
  });
  units.set("ENG", engineering.id);
  for (const [code, name] of [
    ["PLATFORM", "Platform"],
    ["PRODUCT", "Product"],
  ] as const) {
    const dept = await prisma.organizationUnit.upsert({
      where: {
        tenantId_companyId_code: {
          tenantId: params.tenantId,
          companyId: params.companyId,
          code,
        },
      },
      update: {
        name,
        type: "DEPARTMENT",
        parentId: engineering.id,
        status: "ACTIVE",
      },
      create: {
        tenantId: params.tenantId,
        companyId: params.companyId,
        parentId: engineering.id,
        type: "DEPARTMENT",
        name,
        code,
        status: "ACTIVE",
      },
    });
    units.set(code, dept.id);
    const teamCode = code === "PLATFORM" ? "PLATFORM_TEAM" : "PRODUCT_TEAM";
    const teamName = code === "PLATFORM" ? "Platform Team" : "Product Team";
    const team = await prisma.organizationUnit.upsert({
      where: {
        tenantId_companyId_code: {
          tenantId: params.tenantId,
          companyId: params.companyId,
          code: teamCode,
        },
      },
      update: {
        name: teamName,
        type: "TEAM",
        parentId: dept.id,
        status: "ACTIVE",
      },
      create: {
        tenantId: params.tenantId,
        companyId: params.companyId,
        parentId: dept.id,
        type: "TEAM",
        name: teamName,
        code: teamCode,
        status: "ACTIVE",
      },
    });
    units.set(teamCode, team.id);
  }

  const positionSeeds: Array<{
    title: string;
    orgUnit: string;
    jobFamily: string;
    level: string;
    grade: string;
  }> = [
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
  ];
  const positions = new Map<string, string>();
  for (const position of positionSeeds) {
    const existing = await prisma.position.findFirst({
      where: {
        tenantId: params.tenantId,
        companyId: params.companyId,
        title: position.title,
      },
    });
    const data = {
      tenantId: params.tenantId,
      companyId: params.companyId,
      title: position.title,
      orgUnitId: units.get(position.orgUnit) ?? null,
      jobFamilyId:
        params.masters.get(`JOB_FAMILY:${position.jobFamily}`) ?? null,
      levelId: params.masters.get(`LEVEL:${position.level}`) ?? null,
      gradeId: params.masters.get(`GRADE:${position.grade}`) ?? null,
      status: "ACTIVE",
    };
    const record = existing
      ? await prisma.position.update({ where: { id: existing.id }, data })
      : await prisma.position.create({ data });
    positions.set(position.title, record.id);
  }
  return { units, positions };
}

async function seedEmploymentRecords(params: {
  tenantId: string;
  companyId: string;
  users: Map<string, { id: string; employeeId: string }>;
  masters: Map<string, string>;
  units: Map<string, string>;
  positions: Map<string, string>;
}) {
  for (const demo of demoUsers) {
    const ref = params.users.get(demo.email);
    if (!ref) continue;
    const positionId = demo.positionTitle
      ? (params.positions.get(demo.positionTitle) ?? null)
      : null;
    const orgUnitId = params.units.get("ENG") ?? null;
    await prisma.employment.upsert({
      where: { employeeId: ref.employeeId },
      update: {
        companyId: params.companyId,
        orgUnitId,
        positionId,
        employmentTypeId:
          params.masters.get("EMPLOYMENT_TYPE:FULL_TIME") ?? null,
        startDate: EPOCH,
        status: "ACTIVE",
        statusEffectiveAt: EPOCH,
      },
      create: {
        tenantId: params.tenantId,
        employeeId: ref.employeeId,
        companyId: params.companyId,
        orgUnitId,
        positionId,
        employmentTypeId:
          params.masters.get("EMPLOYMENT_TYPE:FULL_TIME") ?? null,
        startDate: EPOCH,
        status: "ACTIVE",
        statusEffectiveAt: EPOCH,
      },
    });
  }

  const manager = params.users.get("manager@example.com");
  const employee = params.users.get("employee@example.com");
  if (manager && employee) {
    const existing = await prisma.reportingAssignment.findFirst({
      where: {
        employeeId: employee.employeeId,
        managerEmployeeId: manager.employeeId,
        type: "PRIMARY",
        effectiveTo: null,
      },
    });
    if (!existing) {
      await prisma.reportingAssignment.create({
        data: {
          tenantId: params.tenantId,
          employeeId: employee.employeeId,
          managerEmployeeId: manager.employeeId,
          type: "PRIMARY",
          effectiveFrom: EPOCH,
        },
      });
    }
  }
}

async function seedNumbering(tenantId: string) {
  const existing = await prisma.employeeCodeTemplate.findFirst({
    where: { tenantId, active: true },
  });
  const nextSequence = demoUsers.length + 1;
  if (existing) {
    await prisma.employeeCodeTemplate.update({
      where: { id: existing.id },
      data: {
        prefix: "STC-",
        sequenceLength: 5,
        yearFlag: false,
        resetPolicy: "NEVER",
        nextSequence: Math.max(existing.nextSequence, nextSequence),
        active: true,
      },
    });
    return existing;
  }
  return prisma.employeeCodeTemplate.create({
    data: {
      tenantId,
      prefix: "STC-",
      sequenceLength: 5,
      yearFlag: false,
      resetPolicy: "NEVER",
      nextSequence,
      active: true,
    },
  });
}

async function seedAttendance(params: {
  tenantId: string;
  companyId: string;
  users: Map<string, { id: string; employeeId: string }>;
}) {
  const existingSite = await prisma.workSite.findFirst({
    where: {
      tenantId: params.tenantId,
      companyId: params.companyId,
      name: "STC HQ",
    },
  });
  const siteData = {
    tenantId: params.tenantId,
    companyId: params.companyId,
    name: "STC HQ",
    address: "Karawang",
    timezone: APP_TIMEZONE,
    latitude: -6.3047,
    longitude: 107.3,
    radiusM: 150,
    active: true,
  };
  if (!existingSite) {
    await prisma.workSite.create({ data: siteData });
  } else {
    await prisma.workSite.update({
      where: { id: existingSite.id },
      data: siteData,
    });
  }

  const dayShift = await prisma.shift.upsert({
    where: { tenantId_code: { tenantId: params.tenantId, code: "DAY" } },
    update: {
      companyId: params.companyId,
      name: "Day Shift",
      startMinute: 8 * 60,
      endMinute: 17 * 60,
      crossesMidnight: false,
      breakMinutes: 60,
      lateToleranceMinutes: 0,
      active: true,
    },
    create: {
      tenantId: params.tenantId,
      companyId: params.companyId,
      code: "DAY",
      name: "Day Shift",
      startMinute: 8 * 60,
      endMinute: 17 * 60,
      crossesMidnight: false,
      breakMinutes: 60,
      lateToleranceMinutes: 0,
      active: true,
    },
  });
  await prisma.shift.upsert({
    where: { tenantId_code: { tenantId: params.tenantId, code: "NIGHT" } },
    update: {
      companyId: params.companyId,
      name: "Night Shift",
      startMinute: 20 * 60,
      endMinute: 5 * 60,
      crossesMidnight: true,
      breakMinutes: 60,
      lateToleranceMinutes: 0,
      active: true,
    },
    create: {
      tenantId: params.tenantId,
      companyId: params.companyId,
      code: "NIGHT",
      name: "Night Shift",
      startMinute: 20 * 60,
      endMinute: 5 * 60,
      crossesMidnight: true,
      breakMinutes: 60,
      lateToleranceMinutes: 0,
      active: true,
    },
  });

  const employee = params.users.get("employee@example.com");
  if (employee) {
    const effectiveFrom = new Date(Date.UTC(CURRENT_YEAR, 0, 1));
    const existingSchedule = await prisma.workSchedule.findFirst({
      where: {
        companyId: params.companyId,
        scopeType: "COMPANY",
        employeeId: null,
        shiftId: dayShift.id,
        effectiveTo: null,
      },
    });
    const scheduleData = {
      tenantId: params.tenantId,
      companyId: params.companyId,
      scopeType: "COMPANY" as const,
      employeeId: null,
      shiftId: dayShift.id,
      effectiveFrom,
      workDays: [1, 2, 3, 4, 5],
      active: true,
    };
    if (existingSchedule) {
      await prisma.workSchedule.update({
        where: { id: existingSchedule.id },
        data: scheduleData,
      });
    } else {
      await prisma.workSchedule.create({ data: scheduleData });
    }
  }
  return { siteId: existingSite?.id ?? siteData.name };
}

async function seedLeave(params: {
  tenantId: string;
  companyId: string;
  users: Map<string, { id: string; employeeId: string }>;
}) {
  const leaveTypeSeeds = [
    {
      code: "ANNUAL",
      name: "Annual Leave",
      unit: "DAY" as const,
      paid: true,
      accrualMethod: "MONTHLY" as const,
      annualQuota: "12",
      carryForwardCap: "6",
      expiryPolicy: { carryForwardPct: 50, expiry: "03-31" },
      requiresAttachment: false,
      payrollImpact: false,
    },
    {
      code: "SICK",
      name: "Sick Leave",
      unit: "DAY" as const,
      paid: true,
      accrualMethod: "NONE" as const,
      annualQuota: null,
      carryForwardCap: null,
      expiryPolicy: { attachmentRequiredOverDays: 2 },
      requiresAttachment: true,
      payrollImpact: false,
    },
    {
      code: "UNPAID",
      name: "Unpaid Leave",
      unit: "DAY" as const,
      paid: false,
      accrualMethod: "NONE" as const,
      annualQuota: null,
      carryForwardCap: null,
      expiryPolicy: null,
      requiresAttachment: false,
      payrollImpact: true,
    },
  ];
  const leaveTypes = new Map<
    string,
    { id: string; annualQuota: string | null }
  >();
  for (const leave of leaveTypeSeeds) {
    const record = await prisma.leaveType.upsert({
      where: { tenantId_code: { tenantId: params.tenantId, code: leave.code } },
      update: {
        name: leave.name,
        unit: leave.unit,
        paid: leave.paid,
        accrualMethod: leave.accrualMethod,
        annualQuota: leave.annualQuota,
        carryForwardCap: leave.carryForwardCap,
        expiryPolicy: leave.expiryPolicy ?? undefined,
        requiresAttachment: leave.requiresAttachment,
        payrollImpact: leave.payrollImpact,
        eligibleEmploymentTypes: ["FULL_TIME", "CONTRACT"],
        active: true,
      },
      create: {
        tenantId: params.tenantId,
        code: leave.code,
        name: leave.name,
        unit: leave.unit,
        paid: leave.paid,
        accrualMethod: leave.accrualMethod,
        annualQuota: leave.annualQuota,
        carryForwardCap: leave.carryForwardCap,
        expiryPolicy: leave.expiryPolicy ?? undefined,
        requiresAttachment: leave.requiresAttachment,
        payrollImpact: leave.payrollImpact,
        eligibleEmploymentTypes: ["FULL_TIME", "CONTRACT"],
        active: true,
      },
    });
    leaveTypes.set(leave.code, {
      id: record.id,
      annualQuota: leave.annualQuota,
    });
  }

  for (const ref of params.users.values()) {
    for (const leave of leaveTypes.values()) {
      await prisma.leaveBalance.upsert({
        where: {
          employeeId_leaveTypeId_periodYear: {
            employeeId: ref.employeeId,
            leaveTypeId: leave.id,
            periodYear: CURRENT_YEAR,
          },
        },
        update: {},
        create: {
          tenantId: params.tenantId,
          employeeId: ref.employeeId,
          leaveTypeId: leave.id,
          periodYear: CURRENT_YEAR,
          granted: leave.annualQuota ?? "0",
        },
      });
    }
  }
}

async function seedPayroll(params: {
  tenantId: string;
  users: Map<string, { id: string; employeeId: string }>;
  platformUserId: string;
}) {
  const components = [
    {
      code: "BASIC",
      name: "Basic Salary",
      type: "EARNING" as const,
      taxable: true,
      defaultAmount: null,
      bpjsCategory: null,
      pph21Flag: false,
    },
    {
      code: "ALLOWANCE_TRANSPORT",
      name: "Transport Allowance",
      type: "EARNING" as const,
      taxable: true,
      defaultAmount: "500000",
      bpjsCategory: null,
      pph21Flag: false,
    },
    {
      code: "DEDUCTION_PPH21",
      name: "PPh 21",
      type: "DEDUCTION" as const,
      taxable: false,
      defaultAmount: null,
      bpjsCategory: null,
      pph21Flag: true,
    },
    {
      code: "DEDUCTION_BPJS_KES",
      name: "BPJS Kesehatan (Employee)",
      type: "DEDUCTION" as const,
      taxable: false,
      defaultAmount: null,
      bpjsCategory: "KESEHATAN",
      pph21Flag: false,
    },
    {
      code: "DEDUCTION_BPJS_JHT",
      name: "BPJS JHT (Employee)",
      type: "DEDUCTION" as const,
      taxable: false,
      defaultAmount: null,
      bpjsCategory: "JHT",
      pph21Flag: false,
    },
    {
      code: "DEDUCTION_BPJS_JP",
      name: "BPJS JP (Employee)",
      type: "DEDUCTION" as const,
      taxable: false,
      defaultAmount: null,
      bpjsCategory: "JP",
      pph21Flag: false,
    },
    {
      code: "EMPLOYER_BPJS_KES",
      name: "BPJS Kesehatan (Employer)",
      type: "EMPLOYER_COST" as const,
      taxable: false,
      defaultAmount: null,
      bpjsCategory: "KESEHATAN",
      pph21Flag: false,
    },
    {
      code: "EMPLOYER_BPJS_JHT",
      name: "BPJS JHT (Employer)",
      type: "EMPLOYER_COST" as const,
      taxable: false,
      defaultAmount: null,
      bpjsCategory: "JHT",
      pph21Flag: false,
    },
    {
      code: "EMPLOYER_BPJS_JP",
      name: "BPJS JP (Employer)",
      type: "EMPLOYER_COST" as const,
      taxable: false,
      defaultAmount: null,
      bpjsCategory: "JP",
      pph21Flag: false,
    },
  ];
  for (const component of components) {
    await prisma.salaryComponent.upsert({
      where: {
        tenantId_code: { tenantId: params.tenantId, code: component.code },
      },
      update: {
        name: component.name,
        type: component.type,
        taxable: component.taxable,
        defaultAmount: component.defaultAmount,
        bpjsCategory: component.bpjsCategory,
        pph21Flag: component.pph21Flag,
        status: "ACTIVE",
      },
      create: {
        tenantId: params.tenantId,
        ...component,
        status: "ACTIVE",
      },
    });
  }

  let index = 0;
  for (const ref of params.users.values()) {
    const baseSalary = 6000000 + index * 500000;
    index += 1;
    await prisma.compensation.upsert({
      where: {
        employeeId_effectiveDate: {
          employeeId: ref.employeeId,
          effectiveDate: EPOCH,
        },
      },
      update: { baseSalary: String(baseSalary) },
      create: {
        tenantId: params.tenantId,
        employeeId: ref.employeeId,
        effectiveDate: EPOCH,
        baseSalary: String(baseSalary),
        allowances: { transport: 500000 },
        createdBy: params.platformUserId,
      },
    });
  }
}

async function seedConfig(params: {
  tenantIds: string[];
  platformUserId: string;
}) {
  const entries: Array<{
    area:
      | "ORGANIZATION"
      | "EMPLOYMENT"
      | "ATTENDANCE"
      | "LEAVE"
      | "PAYROLL"
      | "HIRING"
      | "PERFORMANCE"
      | "COMPETENCY"
      | "WORKFLOW"
      | "NOTIFICATION"
      | "DOCUMENTS";
    key: string;
    value: unknown;
  }> = [
    { area: "ORGANIZATION", key: "max_org_depth", value: 5 },
    { area: "EMPLOYMENT", key: "probation_default_days", value: 90 },
    {
      area: "EMPLOYMENT",
      key: "contract_alert_window",
      value: { amount: 30, unit: "DAYS" },
    },
    { area: "EMPLOYMENT", key: "working_week", value: [1, 2, 3, 4, 5] },
    {
      area: "EMPLOYMENT",
      key: "self_service_fields",
      value: ["phone", "address", "emergencyContact", "education", "photo"],
    },
    { area: "EMPLOYMENT", key: "onboarding_gate_activation", value: false },
    { area: "ATTENDANCE", key: "late_tolerance_minutes", value: 0 },
    { area: "ATTENDANCE", key: "photo_required", value: true },
    { area: "ATTENDANCE", key: "geofence_radius_m", value: 150 },
    { area: "ATTENDANCE", key: "correction_window_days", value: 7 },
    { area: "ATTENDANCE", key: "wfh_enabled", value: true },
    { area: "ATTENDANCE", key: "wfh_quota_period", value: "MONTHLY" },
    { area: "ATTENDANCE", key: "wfh_monthly_quota_days", value: 4 },
    { area: "ATTENDANCE", key: "wfh_weekly_quota_days", value: 1 },
    { area: "ATTENDANCE", key: "holidays", value: [] },
    { area: "ATTENDANCE", key: "offline_enabled", value: false },
    { area: "ATTENDANCE", key: "device_registry", value: [] },
    { area: "LEAVE", key: "approval_tiers", value: ["MANAGER", "HRD"] },
    { area: "LEAVE", key: "carry_forward_default_pct", value: 50 },
    { area: "LEAVE", key: "carry_forward_expiry", value: "03-31" },
    { area: "LEAVE", key: "allow_backdated", value: true },
    { area: "PAYROLL", key: "proration_method", value: "WORKING_DAYS" },
    { area: "PAYROLL", key: "tax_method", value: "TER_MONTHLY" },
    {
      area: "PAYROLL",
      key: "ptkp_table",
      value: {
        "TK/0": 54000000,
        "TK/1": 58500000,
        "TK/2": 63000000,
        "TK/3": 67500000,
        "K/0": 58500000,
        "K/1": 63000000,
        "K/2": 67500000,
        "K/3": 72000000,
      },
    },
    {
      area: "PAYROLL",
      key: "ter_table",
      value: [
        { min: 0, max: 5400000, rate: 0 },
        { min: 5400001, max: 5650000, rate: 0.0025 },
        { min: 5650001, max: 15000000, rate: 0.02 },
        { min: 15000001, max: 50000000, rate: 0.05 },
        { min: 50000001, max: null, rate: 0.07 },
      ],
    },
    {
      area: "PAYROLL",
      key: "bpjs_rates",
      value: {
        kesehatan: { employee: 0.01, employer: 0.04, cap: 12000000 },
        jht: { employee: 0.02, employer: 0.037 },
        jp: { employee: 0.01, employer: 0.02, cap: 10000000 },
      },
    },
    { area: "PAYROLL", key: "payslip_password_policy", value: "LAST4_NIK" },
    { area: "PAYROLL", key: "payment_enabled", value: false },
    { area: "PAYROLL", key: "monthlyization_method", value: "MONTHLY" },
    { area: "PAYROLL", key: "variance_threshold", value: 0.1 },
    {
      area: "HIRING",
      key: "sources",
      value: ["CAREER_PORTAL", "REFERRAL", "JOB_BOARD", "SOCIAL", "OTHER"],
    },
    {
      area: "HIRING",
      key: "default_pipeline",
      value: [
        "APPLIED",
        "SCREENING",
        "INTERVIEW",
        "ASSESSMENT",
        "USER_REVIEW",
        "OFFER",
        "HIRED",
      ],
    },
    { area: "HIRING", key: "offer_expiry_days", value: 7 },
    { area: "PERFORMANCE", key: "rating_scale", value: 5 },
    {
      area: "PERFORMANCE",
      key: "default_weights",
      value: { kpi: 70, competency: 30 },
    },
    { area: "PERFORMANCE", key: "calibration_enabled", value: false },
    { area: "PERFORMANCE", key: "enable_360", value: false },
    { area: "NOTIFICATION", key: "email_enabled", value: false },
    { area: "DOCUMENTS", key: "max_upload_mb", value: 10 },
    { area: "DOCUMENTS", key: "export_retention_hours", value: 24 },
  ];

  for (const tenantId of params.tenantIds) {
    for (const entry of entries) {
      const existing = await prisma.configEntry.findFirst({
        where: {
          tenantId,
          companyId: null,
          area: entry.area,
          key: entry.key,
          effectiveFrom: EPOCH,
        },
      });
      if (existing) {
        await prisma.configEntry.update({
          where: { id: existing.id },
          data: { value: entry.value as object },
        });
      } else {
        await prisma.configEntry.create({
          data: {
            tenantId,
            area: entry.area,
            key: entry.key,
            value: entry.value as object,
            effectiveFrom: EPOCH,
            createdBy: params.platformUserId,
          },
        });
      }
    }
  }
}

async function seedWorkflows(tenantIds: string[]) {
  const definitions: Array<{
    type:
      | "LEAVE_REQUEST"
      | "ATTENDANCE_CORRECTION"
      | "EMPLOYMENT_EVENT"
      | "PAYROLL_ADJUSTMENT"
      | "DEVELOPMENT_PLAN"
      | "VACANCY_PUBLISH"
      | "ONBOARDING_WAIVER";
    config: unknown;
  }> = [
    {
      type: "LEAVE_REQUEST",
      config: {
        steps: [
          {
            key: "manager",
            mode: "SEQUENTIAL",
            approverSource: "MANAGER",
            slaHours: 48,
          },
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: "HRIS-ROLE-003",
            slaHours: 72,
            escalateAfterHours: 96,
          },
        ],
        allowSelfApproval: false,
      },
    },
    {
      type: "ATTENDANCE_CORRECTION",
      config: {
        steps: [
          {
            key: "manager",
            mode: "SEQUENTIAL",
            approverSource: "MANAGER",
            slaHours: 48,
          },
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
    {
      type: "EMPLOYMENT_EVENT",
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
    {
      type: "PAYROLL_ADJUSTMENT",
      config: {
        steps: [
          {
            key: "payroll_owner",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: "HRIS-ROLE-004",
            slaHours: 48,
          },
          {
            key: "finance",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: "HRIS-ROLE-009",
            slaHours: 48,
          },
        ],
        allowSelfApproval: false,
      },
    },
    {
      type: "DEVELOPMENT_PLAN",
      config: {
        steps: [
          {
            key: "manager",
            mode: "SEQUENTIAL",
            approverSource: "MANAGER",
            slaHours: 48,
          },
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
  ];
  for (const tenantId of tenantIds) {
    for (const definition of definitions) {
      await prisma.workflowDefinition.upsert({
        where: {
          tenantId_type_version: {
            tenantId,
            type: definition.type,
            version: 1,
          },
        },
        update: { config: definition.config as object, active: true },
        create: {
          tenantId,
          type: definition.type,
          version: 1,
          config: definition.config as object,
          active: true,
        },
      });
    }
  }
}

async function seedDocuments(tenantIds: string[]) {
  const documentTypes = [
    ["CONTRACT", "Contract", true],
    ["SK", "Decree (SK)", true],
    ["ID_CARD", "ID Card", true],
    ["NPWP", "NPWP", true],
    ["BPJS", "BPJS", true],
    ["CV", "CV", false],
    ["CERTIFICATE", "Certificate", false],
    ["ATTENDANCE_PHOTO", "Attendance Photo", false],
    ["PROFILE_PHOTO", "Profile photo", false],
    ["PAYSLIP", "Payslip", true],
    ["OFFER_LETTER", "Offer Letter", false],
    ["OTHER", "Other", false],
  ] as const;
  for (const tenantId of tenantIds) {
    for (const [code, name, sensitive] of documentTypes) {
      await prisma.documentType.upsert({
        where: { tenantId_code: { tenantId, code } },
        update: { name, sensitive, active: true },
        create: { tenantId, code, name, sensitive, active: true },
      });
    }
  }
}

async function seedNotifications(tenantIds: string[]) {
  const templates: Array<{
    code: string;
    en: { subject: string; body: string };
    id: { subject: string; body: string };
    mandatory?: boolean;
  }> = [
    {
      code: "leave.submitted",
      en: {
        subject: "Leave request submitted",
        body: "Leave request {{leave_request_id}} has been submitted.",
      },
      id: {
        subject: "Permintaan cuti dikirim",
        body: "Permintaan cuti {{leave_request_id}} telah dikirim.",
      },
    },
    {
      code: "leave.approved",
      en: {
        subject: "Leave request approved",
        body: "Leave request {{leave_request_id}} has been approved.",
      },
      id: {
        subject: "Permintaan cuti disetujui",
        body: "Permintaan cuti {{leave_request_id}} telah disetujui.",
      },
    },
    {
      code: "leave.rejected",
      en: {
        subject: "Leave request rejected",
        body: "Leave request {{leave_request_id}} has been rejected.",
      },
      id: {
        subject: "Permintaan cuti ditolak",
        body: "Permintaan cuti {{leave_request_id}} telah ditolak.",
      },
    },
    {
      code: "attendance.correction_required",
      en: {
        subject: "Attendance correction required",
        body: "Please correct attendance for {{work_date}}.",
      },
      id: {
        subject: "Koreksi absensi diperlukan",
        body: "Harap koreksi absensi untuk {{work_date}}.",
      },
    },
    {
      code: "contract.expiry.upcoming",
      en: {
        subject: "Contract expiring soon",
        body: "The contract for {{employee_name}} expires on {{end_date}}.",
      },
      id: {
        subject: "Kontrak segera berakhir",
        body: "Kontrak untuk {{employee_name}} berakhir pada {{end_date}}.",
      },
    },
    {
      code: "payroll.payslip_available",
      en: {
        subject: "Payslip available",
        body: "Your payslip for {{period}} is available.",
      },
      id: {
        subject: "Slip gaji tersedia",
        body: "Slip gaji Anda untuk {{period}} sudah tersedia.",
      },
    },
    {
      code: "workflow.sla_breach",
      en: {
        subject: "Workflow approval overdue",
        body: "Approval for {{workflow_type}} is overdue.",
      },
      id: {
        subject: "Persetujuan terlambat",
        body: "Persetujuan untuk {{workflow_type}} telah melewati batas waktu.",
      },
    },
    {
      code: "interview.scheduled",
      en: {
        subject: "Interview scheduled",
        body: "Your interview is scheduled for {{scheduled_at}}.",
      },
      id: {
        subject: "Wawancara dijadwalkan",
        body: "Wawancara Anda dijadwalkan pada {{scheduled_at}}.",
      },
    },
    {
      code: "application.stage_changed",
      en: {
        subject: "Application status updated",
        body: "Your application for {{vacancy_title}} is now: {{stage_label}}.",
      },
      id: {
        subject: "Status lamaran diperbarui",
        body: "Lamaran Anda untuk {{vacancy_title}} sekarang: {{stage_label}}.",
      },
    },
    {
      code: "offer.sent",
      en: {
        subject: "Offer letter sent",
        body: "Your offer letter has been sent.",
      },
      id: {
        subject: "Surat penawaran dikirim",
        body: "Surat penawaran Anda telah dikirim.",
      },
    },
    {
      code: "onboarding.task_assigned",
      en: {
        subject: "Onboarding task assigned",
        body: "Onboarding task {{task_title}} has been assigned to you.",
      },
      id: {
        subject: "Tugas onboarding ditugaskan",
        body: "Tugas onboarding {{task_title}} telah ditugaskan kepada Anda.",
      },
    },
    {
      code: "performance.cycle.published",
      en: {
        subject: "Performance cycle published",
        body: "Performance cycle {{cycle_name}} is open for {{period_start}} to {{period_end}}.",
      },
      id: {
        subject: "Siklus kinerja diterbitkan",
        body: "Siklus kinerja {{cycle_name}} dibuka untuk {{period_start}} hingga {{period_end}}.",
      },
    },
    {
      code: "onboarding.task_completed",
      en: {
        subject: "Onboarding task completed",
        body: "Onboarding task {{task_title}} has been completed.",
      },
      id: {
        subject: "Tugas onboarding selesai",
        body: "Tugas onboarding {{task_title}} telah selesai.",
      },
    },
    {
      code: "competency.gap.generated",
      en: {
        subject: "Competency gaps updated",
        body: "Your competency gaps were updated: {{gap_count}} gap(s), {{incomplete_count}} incomplete.",
      },
      id: {
        subject: "Kesenjangan kompetensi diperbarui",
        body: "Kesenjangan kompetensi Anda diperbarui: {{gap_count}} kesenjangan, {{incomplete_count}} belum lengkap.",
      },
    },
    {
      code: "development.plan.submitted",
      en: {
        subject: "Development plan submitted",
        body: "Development plan {{plan_id}} for employee {{employee_id}} was submitted for approval.",
      },
      id: {
        subject: "Rencana pengembangan diajukan",
        body: "Rencana pengembangan {{plan_id}} untuk karyawan {{employee_id}} diajukan untuk persetujuan.",
      },
    },
    {
      code: "development.plan.approved",
      en: {
        subject: "Development plan approved",
        body: "Your development plan {{plan_id}} is now active.",
      },
      id: {
        subject: "Rencana pengembangan disetujui",
        body: "Rencana pengembangan Anda {{plan_id}} kini aktif.",
      },
    },
    {
      code: "development.plan.closed",
      en: {
        subject: "Development plan closed",
        body: "Development plan {{plan_id}} has been closed.",
      },
      id: {
        subject: "Rencana pengembangan ditutup",
        body: "Rencana pengembangan {{plan_id}} telah ditutup.",
      },
    },
    {
      code: "interview.rescheduled",
      en: {
        subject: "Interview rescheduled",
        body: "Your interview has been rescheduled to {{scheduled_at}}.",
      },
      id: {
        subject: "Wawancara dijadwalkan ulang",
        body: "Wawancara Anda dijadwalkan ulang pada {{scheduled_at}}.",
      },
    },
    {
      code: "interview.cancelled",
      en: {
        subject: "Interview cancelled",
        body: "Your interview for {{vacancy_title}} was cancelled.",
      },
      id: {
        subject: "Wawancara dibatalkan",
        body: "Wawancara Anda untuk {{vacancy_title}} dibatalkan.",
      },
    },
    {
      code: "interview.reminder",
      en: {
        subject: "Interview reminder",
        body: "Reminder: your interview for {{vacancy_title}} is scheduled for {{scheduled_at}}.",
      },
      id: {
        subject: "Pengingat wawancara",
        body: "Pengingat: wawancara Anda untuk {{vacancy_title}} dijadwalkan pada {{scheduled_at}}.",
      },
    },
    {
      code: "offer.expired",
      en: {
        subject: "Offer expired",
        body: "Offer {{offer_id}} for {{vacancy_title}} has expired.",
      },
      id: {
        subject: "Penawaran kedaluwarsa",
        body: "Penawaran {{offer_id}} untuk {{vacancy_title}} telah kedaluwarsa.",
      },
    },
    {
      code: "application.converted",
      en: {
        subject: "Candidate converted",
        body: "Application {{application_id}} was converted to employee {{employee_code}}.",
      },
      id: {
        subject: "Kandidat dikonversi",
        body: "Lamaran {{application_id}} telah dikonversi menjadi karyawan {{employee_code}}.",
      },
    },
  ];
  const locales = ["en", "id"] as const;
  for (const tenantId of tenantIds) {
    for (const template of templates) {
      for (const locale of locales) {
        const content = locale === "en" ? template.en : template.id;
        for (const channel of ["IN_APP", "EMAIL"] as const) {
          await prisma.notificationTemplate.upsert({
            where: {
              tenantId_code_channel_locale: {
                tenantId,
                code: template.code,
                channel,
                locale,
              },
            },
            update: {
              subject: content.subject,
              body: content.body,
              mandatory: template.mandatory ?? false,
              active: true,
            },
            create: {
              tenantId,
              code: template.code,
              channel,
              locale,
              subject: content.subject,
              body: content.body,
              mandatory: template.mandatory ?? false,
              active: true,
            },
          });
        }
      }
    }
  }
}

async function main() {
  const { tenants, companies } = await seedPlatform();
  const stcTenantId = tenants.get("STC");
  const stcCompanyId = companies.get("STC");
  if (!stcTenantId || !stcCompanyId) {
    throw new Error("STC tenant/company missing after platform seed.");
  }
  const tenantIds = [...tenants.values()];

  const roleIds = await seedRoles(stcTenantId);
  const users = await seedUsers({
    stcTenantId,
    stcCompanyId,
    roleIds,
  });
  const masters = await seedMasters(stcTenantId);
  const { units, positions } = await seedOrganization({
    tenantId: stcTenantId,
    companyId: stcCompanyId,
    masters,
  });
  await seedEmploymentRecords({
    tenantId: stcTenantId,
    companyId: stcCompanyId,
    users,
    masters,
    units,
    positions,
  });
  await seedNumbering(stcTenantId);
  await seedAttendance({
    tenantId: stcTenantId,
    companyId: stcCompanyId,
    users,
  });
  await seedLeave({ tenantId: stcTenantId, companyId: stcCompanyId, users });
  const platformUser = users.get("platform@example.com");
  if (!platformUser) throw new Error("Platform admin user missing.");
  await seedPayroll({
    tenantId: stcTenantId,
    users,
    platformUserId: platformUser.id,
  });
  await seedConfig({ tenantIds, platformUserId: platformUser.id });
  await seedWorkflows(tenantIds);
  await seedDocuments(tenantIds);
  await seedNotifications(tenantIds);

  await seedExtensive(prisma, {
    passwordHash: await hashPassword("password"),
    profile: process.env.SEED_PROFILE,
    anchor: process.env.SEED_ANCHOR,
  });

  console.log(
    `Seed complete: ${PERMISSION_REGISTRY.length} permissions, ${SYSTEM_ROLE_SEEDS.length + 1} roles, ${demoUsers.length} demo users.`,
  );
  if (ALL_PERMISSION_KEYS.length === 0) {
    throw new Error("Permission registry is empty.");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
