import type { PrismaClient } from "../../src/generated/prisma/client";
import {
  resolveAnchor,
  resolveProfile,
  sid,
  TENANT_CODES,
  type ProfileConfig,
  type SeedProfile,
  type TenantCode,
  type TenantInfo,
} from "./helpers";

export type SeedContext = {
  prisma: PrismaClient;
  profile: SeedProfile;
  config: ProfileConfig;
  anchor: Date;
  passwordHash: string;
  tenants: Record<TenantCode, TenantInfo>;
  systemRoles: Record<string, string>;
};

export async function loadTenants(
  prisma: PrismaClient,
): Promise<Record<TenantCode, TenantInfo>> {
  const tenants = await prisma.tenant.findMany({
    where: { code: { in: TENANT_CODES } },
    include: { companies: { orderBy: { createdAt: "asc" } } },
  });
  const byCode = new Map(tenants.map((tenant) => [tenant.code, tenant]));
  const result = {} as Record<TenantCode, TenantInfo>;
  for (const code of TENANT_CODES) {
    const tenant = byCode.get(code);
    if (!tenant)
      throw new Error(`Tenant ${code} missing; run base seed first.`);
    const company = tenant.companies[0];
    if (!company)
      throw new Error(`Company for ${code} missing; run base seed first.`);
    result[code] = {
      code,
      tenantId: tenant.id,
      companyId: company.id,
      groupId: tenant.groupId,
      prefix: `${code}-`,
    };
  }
  return result;
}

export async function createSeedContext(
  prisma: PrismaClient,
  passwordHash: string,
  options?: { profile?: string; anchor?: string },
): Promise<SeedContext> {
  const config = resolveProfile(options?.profile ?? process.env.SEED_PROFILE);
  const anchor = resolveAnchor(options?.anchor ?? process.env.SEED_ANCHOR);
  const tenants = await loadTenants(prisma);
  const systemRows = await prisma.role.findMany({
    where: { tenantId: null, code: { startsWith: "HRIS-ROLE-" } },
    select: { id: true, code: true },
  });
  const systemRoles: Record<string, string> = {};
  for (const role of systemRows) systemRoles[role.code] = role.id;
  return {
    prisma,
    profile: config.profile,
    config,
    anchor,
    passwordHash,
    tenants,
    systemRoles,
  };
}

export function tenantKey(tenant: TenantInfo, key: string): string {
  return `${tenant.code}:${key}`;
}

export function seedId(tenant: TenantInfo, key: string): string {
  return sid(tenantKey(tenant, key));
}
