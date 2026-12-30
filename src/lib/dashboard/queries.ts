import "server-only";
import { TZDate } from "@date-fns/tz";
import { format, startOfDay, subDays } from "date-fns";
import { enUS, id as idLocale } from "date-fns/locale";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import { employeeScopeWhere } from "@/lib/identity/scope";
import { getConfig } from "@/lib/platform/config";

const APP_TIME_ZONE = "Asia/Jakarta";

function dateKeyInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function utcDayNumber(value: string): number {
  const [year, month, day] = value.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function alertWindowDays(value: unknown): number {
  if (!value || typeof value !== "object" || Array.isArray(value)) return 30;
  const record = value as Record<string, unknown>;
  const amount =
    typeof record.amount === "number" && Number.isFinite(record.amount)
      ? Math.trunc(record.amount)
      : 30;
  const unit = record.unit === "WEEKS" ? 7 : record.unit === "MONTHS" ? 30 : 1;
  return Math.max(1, amount) * unit;
}

export type ContractExpiryItem = {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  companyName: string;
  contractEndDate: string;
  daysRemaining: number;
  state: "EXPIRING" | "EXPIRED";
};

export type ContractExpirySummary = {
  windowDays: number;
  expiringCount: number;
  expiredCount: number;
  items: ContractExpiryItem[];
};

export async function getContractExpirySummary(
  actor: ActorContext,
  now: Date = new Date(),
): Promise<ContractExpirySummary | null> {
  if (
    !can(actor, "hris.employee.read", { tenantId: actor.tenantId }) &&
    !can(actor, "hris.report.view", { tenantId: actor.tenantId })
  ) {
    return null;
  }
  const scopeWhere = await employeeScopeWhere(actor);
  const employees = await prisma.employee.findMany({
    where: {
      AND: [
        scopeWhere,
        { status: { notIn: ["TERMINATED", "ARCHIVED"] } },
        { employment: { is: { contractEndDate: { not: null } } } },
      ],
    },
    select: {
      id: true,
      employeeCode: true,
      companyId: true,
      person: { select: { legalName: true } },
      company: { select: { name: true, timezone: true } },
      employment: { select: { contractEndDate: true } },
    },
  });
  if (employees.length === 0) {
    const configured = await getConfig<unknown>(
      actor.tenantId,
      null,
      "EMPLOYMENT",
      "contract_alert_window",
    );
    return {
      windowDays: alertWindowDays(configured),
      expiringCount: 0,
      expiredCount: 0,
      items: [],
    };
  }
  const windowByCompany = new Map<string, number>();
  const companyIds = [...new Set(employees.map((row) => row.companyId))];
  await Promise.all(
    companyIds.map(async (companyId) => {
      const configured = await getConfig<unknown>(
        actor.tenantId,
        companyId,
        "EMPLOYMENT",
        "contract_alert_window",
      );
      windowByCompany.set(companyId, alertWindowDays(configured));
    }),
  );
  const defaultWindow = await getConfig<unknown>(
    actor.tenantId,
    null,
    "EMPLOYMENT",
    "contract_alert_window",
  );
  const items: ContractExpiryItem[] = [];
  for (const employee of employees) {
    const contractEndDate = employee.employment?.contractEndDate;
    if (!contractEndDate) continue;
    const timezone = employee.company?.timezone?.trim() || APP_TIME_ZONE;
    const endKey = dateKeyInTimeZone(contractEndDate, "UTC");
    const todayKey = dateKeyInTimeZone(now, timezone);
    const daysRemaining = utcDayNumber(endKey) - utcDayNumber(todayKey);
    const windowDays =
      windowByCompany.get(employee.companyId) ?? alertWindowDays(defaultWindow);
    if (daysRemaining < 0) {
      items.push({
        employeeId: employee.id,
        employeeName: employee.person.legalName,
        employeeCode: employee.employeeCode,
        companyName: employee.company?.name ?? "",
        contractEndDate: endKey,
        daysRemaining,
        state: "EXPIRED",
      });
    } else if (daysRemaining <= windowDays) {
      items.push({
        employeeId: employee.id,
        employeeName: employee.person.legalName,
        employeeCode: employee.employeeCode,
        companyName: employee.company?.name ?? "",
        contractEndDate: endKey,
        daysRemaining,
        state: "EXPIRING",
      });
    }
  }
  items.sort(
    (left, right) =>
      left.daysRemaining - right.daysRemaining ||
      left.employeeName.localeCompare(right.employeeName),
  );
  return {
    windowDays: alertWindowDays(defaultWindow),
    expiringCount: items.filter((item) => item.state === "EXPIRING").length,
    expiredCount: items.filter((item) => item.state === "EXPIRED").length,
    items: items.slice(0, 5),
  };
}

export async function getDashboardData(locale: "en" | "id" = "id") {
  const now = new TZDate(new Date(), APP_TIME_ZONE);
  const since = startOfDay(subDays(now, 29));
  const dateLocale = locale === "id" ? idLocale : enUS;
  const dayLabelFormat = locale === "id" ? "d MMM" : "MMM d";

  const [
    totalUsers,
    activeUsers,
    pendingUsers,
    roles,
    recentUsers,
    recentSignups,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: "ACTIVE" } }),
    prisma.user.count({ where: { status: "PENDING_ACTIVATION" } }),
    prisma.role.findMany({
      orderBy: { code: "asc" },
      select: {
        code: true,
        name: true,
        _count: { select: { userRoles: true } },
      },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { userRoles: { include: { role: true } } },
    }),
    prisma.user.findMany({
      where: { createdAt: { gte: since } },
      select: { createdAt: true },
    }),
  ]);

  const buckets = new Map<string, { label: string; users: number }>();
  for (let index = 0; index < 30; index += 1) {
    const day = subDays(now, 29 - index);
    buckets.set(format(day, "yyyy-MM-dd"), {
      label: format(day, dayLabelFormat, { locale: dateLocale }),
      users: 0,
    });
  }
  for (const signup of recentSignups) {
    const key = format(
      new TZDate(signup.createdAt, APP_TIME_ZONE),
      "yyyy-MM-dd",
    );
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.users += 1;
    }
  }

  return {
    totalUsers,
    activeUsers,
    pendingUsers,
    rolesCount: roles.length,
    roleData: roles.map((role) => ({
      name: role.code,
      label: role.name,
      users: role._count.userRoles,
    })),
    signupData: [...buckets.values()].reduce<
      Array<{ date: string; users: number }>
    >((series, bucket) => {
      const previous = series.at(-1)?.users ?? 0;
      series.push({
        date: bucket.label,
        users: previous + bucket.users,
      });
      return series;
    }, []),
    recentUsers,
  };
}
