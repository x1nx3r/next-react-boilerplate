import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export type SeedProfile = "minimal" | "standard" | "extensive";
export type TenantCode = "STC" | "TCN" | "TCL";

export const TENANT_CODES: TenantCode[] = ["STC", "TCN", "TCL"];
export const APP_TIMEZONE = "Asia/Jakarta";

export type TenantInfo = {
  code: TenantCode;
  tenantId: string;
  companyId: string;
  groupId: string;
  prefix: string;
};

export type ProfileConfig = {
  profile: SeedProfile;
  extra: Record<TenantCode, number>;
  attendanceDays: number;
  attendanceEmployeeShare: number;
  activeUsersShare: number;
  payrollPaidRuns: number;
  workSiteCount: Record<TenantCode, number>;
  vacancyCount: Record<TenantCode, number>;
  candidateCount: Record<TenantCode, number>;
  cycles: Record<TenantCode, number>;
  auditEvents: Record<TenantCode, number>;
  notifications: Record<TenantCode, number>;
  documents: Record<TenantCode, number>;
};

export function resolveProfile(raw: string | undefined): ProfileConfig {
  const profile: SeedProfile =
    raw === "minimal" || raw === "standard" || raw === "extensive"
      ? raw
      : "extensive";
  if (profile === "minimal") {
    return {
      profile,
      extra: { STC: 0, TCN: 0, TCL: 0 },
      attendanceDays: 0,
      attendanceEmployeeShare: 0,
      activeUsersShare: 0,
      payrollPaidRuns: 0,
      workSiteCount: { STC: 1, TCN: 1, TCL: 1 },
      vacancyCount: { STC: 0, TCN: 0, TCL: 0 },
      candidateCount: { STC: 0, TCN: 0, TCL: 0 },
      cycles: { STC: 0, TCN: 0, TCL: 0 },
      auditEvents: { STC: 0, TCN: 0, TCL: 0 },
      notifications: { STC: 25, TCN: 10, TCL: 5 },
      documents: { STC: 15, TCN: 5, TCL: 3 },
    };
  }
  if (profile === "standard") {
    return {
      profile,
      extra: { STC: 88, TCN: 30, TCL: 19 },
      attendanceDays: 30,
      attendanceEmployeeShare: 0.45,
      activeUsersShare: 0.7,
      payrollPaidRuns: 2,
      workSiteCount: { STC: 2, TCN: 1, TCL: 1 },
      vacancyCount: { STC: 6, TCN: 2, TCL: 1 },
      candidateCount: { STC: 30, TCN: 10, TCL: 5 },
      cycles: { STC: 2, TCN: 1, TCL: 1 },
      auditEvents: { STC: 250, TCN: 60, TCL: 30 },
      notifications: { STC: 120, TCN: 40, TCL: 20 },
      documents: { STC: 60, TCN: 20, TCL: 10 },
    };
  }
  return {
    profile,
    extra: { STC: 288, TCN: 100, TCL: 60 },
    attendanceDays: 60,
    attendanceEmployeeShare: 0.55,
    activeUsersShare: 0.8,
    payrollPaidRuns: 4,
    workSiteCount: { STC: 4, TCN: 2, TCL: 1 },
    vacancyCount: { STC: 22, TCN: 6, TCL: 4 },
    candidateCount: { STC: 120, TCN: 30, TCL: 15 },
    cycles: { STC: 4, TCN: 2, TCL: 2 },
    auditEvents: { STC: 800, TCN: 150, TCL: 80 },
    notifications: { STC: 300, TCN: 80, TCL: 40 },
    documents: { STC: 220, TCN: 50, TCL: 25 },
  };
}

export function resolveAnchor(raw: string | undefined): Date {
  if (!raw) return new Date();
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid SEED_ANCHOR: ${raw}`);
  }
  return parsed;
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Deterministic 26-char ULID-compatible id derived from a stable natural key. */
export function sid(key: string): string {
  const digest = createHash("sha256").update(`hris-seed:${key}`).digest();
  let out = "";
  for (let i = 0; i < 26; i += 1) {
    out += CROCKFORD[digest[i % digest.length]! % 32];
  }
  return out;
}

export function hashInt(key: string): number {
  const digest = createHash("sha256").update(`hris-seed:${key}`).digest();
  return digest.readUInt32BE(0);
}

export function seededFloat(key: string): number {
  return hashInt(key) / 0xffffffff;
}

export function seedPick<T>(key: string, values: readonly T[]): T {
  if (values.length === 0) throw new Error("seedPick called with empty array");
  return values[hashInt(key) % values.length]!;
}

export function seedChance(key: string, probability: number): boolean {
  return seededFloat(key) < probability;
}

export function seedInt(key: string, min: number, max: number): number {
  if (max < min) return min;
  return min + (hashInt(key) % (max - min + 1));
}

export function dayOnly(value: Date): Date {
  const copy = new Date(value);
  return new Date(
    Date.UTC(copy.getUTCFullYear(), copy.getUTCMonth(), copy.getUTCDate()),
  );
}

export function addDays(value: Date, days: number): Date {
  return new Date(value.getTime() + days * 24 * 60 * 60 * 1000);
}

export function addMonths(value: Date, months: number): Date {
  const copy = new Date(value);
  return new Date(
    Date.UTC(
      copy.getUTCFullYear(),
      copy.getUTCMonth() + months,
      copy.getUTCDate(),
    ),
  );
}

export function monthKey(value: Date): string {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function dateAtUtc(
  year: number,
  month: number,
  day: number,
  hour = 0,
): Date {
  return new Date(Date.UTC(year, month - 1, day, hour));
}

export function isWeekdayUtc(value: Date): boolean {
  const day = value.getUTCDay();
  return day >= 1 && day <= 5;
}

const FIRST_NAMES = [
  "Adi",
  "Agus",
  "Aisyah",
  "Andi",
  "Anggi",
  "Anisa",
  "Arif",
  "Ayu",
  "Bagus",
  "Bima",
  "Budi",
  "Citra",
  "Dedi",
  "Dewi",
  "Dian",
  "Dimas",
  "Dwi",
  "Eko",
  "Eka",
  "Fajar",
  "Farah",
  "Fikri",
  "Gita",
  "Hana",
  "Hendra",
  "Indah",
  "Intan",
  "Irfan",
  "Joko",
  "Kartika",
  "Lestari",
  "Lina",
  "Made",
  "Maya",
  "Mega",
  "Nadia",
  "Nanda",
  "Nisa",
  "Nur",
  "Putra",
  "Putri",
  "Rahmat",
  "Raka",
  "Rani",
  "Ratna",
  "Reza",
  "Rina",
  "Rizal",
  "Sari",
  "Satria",
  "Sinta",
  "Sri",
  "Taufik",
  "Tika",
  "Tri",
  "Utami",
  "Wahyu",
  "Wulan",
  "Yoga",
  "Yuni",
  "Zahra",
  "Kevin",
  "Michael",
  "Sarah",
  "Daniel",
  "Grace",
] as const;

const LAST_NAMES = [
  "Pratama",
  "Wijaya",
  "Santoso",
  "Hidayat",
  "Nugroho",
  "Setiawan",
  "Saputra",
  "Putra",
  "Putri",
  "Siregar",
  "Simatupang",
  "Situmorang",
  "Gultom",
  "Purnama",
  "Kusuma",
  "Lestari",
  "Wibowo",
  "Handoko",
  "Suryanto",
  "Susanto",
  "Hartono",
  "Gunawan",
  "Firmansyah",
  "Rahman",
  "Hakim",
  "Maulana",
  "Ramadhan",
  "Kurnia",
  "Permata",
  "Puspita",
  "Anggraini",
  "Oktaviani",
  "Fauziah",
  "Hasanah",
  "Wulandari",
  "Rahmawati",
  "Safitri",
  "Maharani",
  "Pangestu",
  "Utomo",
] as const;

export function syntheticName(key: string): {
  fullName: string;
  preferredName: string;
} {
  const first = seedPick(`${key}:first`, FIRST_NAMES);
  const last = seedPick(`${key}:last`, LAST_NAMES);
  return { fullName: `${first} ${last}`, preferredName: first };
}

export function syntheticEmail(
  tenant: TenantCode,
  index: number,
  fullName: string,
): string {
  const slug = fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
  return `${slug}.${tenant.toLowerCase()}.${index}@example.com`;
}

export function digitsFor(key: string, length: number, prefix = ""): string {
  let out = prefix;
  let cursor = 0;
  while (out.replace(/\D/g, "").length < length) {
    out += String(hashInt(`${key}:${cursor}`) % 10);
    cursor += 1;
  }
  return out.slice(0, Math.max(length, prefix.length));
}

export function chunk<T>(values: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += size) {
    out.push(values.slice(i, i + size));
  }
  return out;
}

export async function insertBatches<T>(
  rows: T[],
  insert: (batch: T[]) => Promise<unknown>,
  size = 500,
): Promise<void> {
  for (const batch of chunk(rows, size)) {
    await insert(batch);
  }
}

export function storageRoot(): string {
  return path.resolve(process.env.UPLOAD_DIR ?? "./var/uploads");
}

export async function writeSeedFile(
  key: string,
  content: string,
): Promise<{
  key: string;
  size: number;
  checksum: string;
}> {
  const root = storageRoot();
  const target = path.resolve(root, ...key.split("/"));
  if (!target.startsWith(`${root}${path.sep}`) && target !== root) {
    throw new Error(`Unsafe storage key: ${key}`);
  }
  await mkdir(path.dirname(target), { recursive: true });
  const bytes = Buffer.from(content, "utf8");
  await writeFile(target, bytes);
  return {
    key,
    size: bytes.byteLength,
    checksum: createHash("sha256").update(bytes).digest("hex"),
  };
}

export function plainHtml(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:Arial,sans-serif;margin:2rem;line-height:1.5}table{border-collapse:collapse}td,th{border:1px solid #999;padding:.35rem .5rem}</style>
</head><body>${body}</body></html>`;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const STATUS_DISTRIBUTION = [
  ["ACTIVE", 0.7],
  ["PROBATION", 0.08],
  ["PREBOARDING", 0.04],
  ["NOTICE_PERIOD", 0.04],
  ["TERMINATED", 0.1],
  ["ARCHIVED", 0.04],
] as const;

export function pickEmploymentStatus(key: string): string {
  const roll = seededFloat(key);
  let total = 0;
  for (const [status, weight] of STATUS_DISTRIBUTION) {
    total += weight;
    if (roll < total) return status;
  }
  return "ACTIVE";
}
