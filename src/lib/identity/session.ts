import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import {
  canHoldSession,
  isEffective,
  isLiveSessionRecord,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/platform/errors";
import { isTrustedRequestOrigin } from "@/lib/platform/request-origin";

export type CurrentRole = {
  id: string;
  code: string;
  name: string;
  kind: "SYSTEM" | "TENANT";
  isSystem: boolean;
};

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  status: string;
  accountType: string;
  tenantId: string | null;
  phoneNumber: string | null;
  jobTitle: string | null;
  twoFactorEnabled: boolean;
  roles: CurrentRole[];
  role: { id: string; name: string; label: string } | null;
  permissions: string[];
};

export type CurrentSession = {
  session: {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    expiresAt: Date;
    ipAddress: string | null;
    userAgent: string | null;
  };
  user: CurrentUser;
};

export const getSession = cache(async (): Promise<CurrentSession | null> => {
  const requestHeaders = await headers();
  if (!isTrustedRequestOrigin(requestHeaders)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Cross-origin request is not allowed.",
    );
  }
  const authSession = await auth.api.getSession({
    headers: requestHeaders,
  });
  if (!authSession) return null;
  const now = new Date();
  const [user, sessionRow] = await Promise.all([
    prisma.user.findUnique({
      where: { id: authSession.user.id },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    }),
    prisma.session.findUnique({
      where: { id: authSession.session.id },
      select: { userId: true, expiresAt: true },
    }),
  ]);
  if (!user) return null;
  if (!canHoldSession(user.status)) return null;
  if (!isLiveSessionRecord(sessionRow, user.id, now)) return null;

  const activeRoles = user.userRoles
    .filter((assignment) => isEffective(assignment, now))
    .filter(
      ({ role }) =>
        role.tenantId === null || role.tenantId === (user.tenantId ?? null),
    );
  const roles: CurrentRole[] = activeRoles.map(({ role }) => ({
    id: role.id,
    code: role.code,
    name: role.name,
    kind: role.kind,
    isSystem: role.isSystem,
  }));
  const permissionSet = new Set<string>();
  for (const { role } of activeRoles) {
    for (const { permission } of role.permissions) {
      permissionSet.add(permission.key);
    }
  }
  const primary = roles[0] ?? null;

  return {
    session: {
      id: authSession.session.id,
      createdAt: authSession.session.createdAt,
      updatedAt: authSession.session.updatedAt,
      expiresAt: authSession.session.expiresAt,
      ipAddress: authSession.session.ipAddress ?? null,
      userAgent: authSession.session.userAgent ?? null,
    },
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      status: user.status,
      accountType: user.accountType,
      tenantId: user.tenantId,
      phoneNumber: user.phoneNumber,
      jobTitle: user.jobTitle,
      twoFactorEnabled: user.twoFactorEnabled,
      roles,
      role: primary
        ? { id: primary.id, name: primary.code, label: primary.name }
        : null,
      permissions: [...permissionSet],
    },
  };
});

export async function requireSession(): Promise<CurrentSession> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}
