import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = path.resolve(
  fileURLToPath(new URL("../../..", import.meta.url)),
);
export const MANUAL_ROOT = path.join(REPO_ROOT, "docs", "manual");
export const SRC_ROOT = path.join(MANUAL_ROOT, "src");
export const SHARED_ROOT = path.join(SRC_ROOT, "shared");
export const ROLES_ROOT = path.join(SRC_ROOT, "roles");
export const DIST_ROOT = path.join(MANUAL_ROOT, "dist");
export const EVIDENCE_ROOT = path.join(MANUAL_ROOT, "evidence");
export const CACHE_ROOT = path.join(REPO_ROOT, ".manus", "manual");
export const BUILD_CACHE_ROOT = path.join(CACHE_ROOT, "build");
export const SCREENSHOT_ROOT = path.join(CACHE_ROOT, "screenshots");

export const BASE_VERSION = "W9.0";
export const DEMO_PASSWORD = "password";
export const LOCALES = ["en", "id"];
export const LOCALE_LABEL = { en: "EN", id: "ID" };
export const LOCALE_NAME = { en: "English", id: "Bahasa Indonesia" };

/**
 * Canonical role catalogue for the 12 role-manual slices plus the foundation
 * sample role. Demo accounts and role codes mirror prisma/seed.ts; keep them in
 * sync with SYSTEM_ROLE_SEEDS / LEAVE_HR_HEAD_ROLE in
 * src/lib/identity/permission-registry.ts.
 */
export const ROLE_CATALOG = [
  {
    id: "platform-admin",
    title: { en: "Platform Admin", id: "Admin Platform" },
    roleCodes: ["HRIS-ROLE-001"],
    demoAccount: "platform@example.com",
    slice: "W9.1",
  },
  {
    id: "tenant-admin",
    title: { en: "Tenant Admin", id: "Admin Tenant" },
    roleCodes: ["HRIS-ROLE-002"],
    demoAccount: "tenant.admin@example.com",
    slice: "W9.2",
  },
  {
    id: "hr-admin",
    title: { en: "HR Admin", id: "Admin HR" },
    roleCodes: ["HRIS-ROLE-003"],
    demoAccount: "hrd@example.com",
    slice: "W9.3",
  },
  {
    id: "payroll-officer",
    title: { en: "Payroll Officer", id: "Petugas Payroll" },
    roleCodes: ["HRIS-ROLE-004"],
    demoAccount: "payroll@example.com",
    slice: "W9.4",
  },
  {
    id: "recruiter",
    title: { en: "Recruiter", id: "Recruiter" },
    roleCodes: ["HRIS-ROLE-005"],
    demoAccount: "recruiter@example.com",
    slice: "W9.5",
  },
  {
    id: "hiring-manager",
    title: { en: "Hiring Manager", id: "Manajer Perekrutan" },
    roleCodes: ["HRIS-ROLE-006"],
    demoAccount: "hiring.manager@example.com",
    slice: "W9.6",
  },
  {
    id: "manager",
    title: { en: "Manager", id: "Manajer" },
    roleCodes: ["HRIS-ROLE-007"],
    demoAccount: "manager@example.com",
    slice: "W9.7",
  },
  {
    id: "employee",
    title: { en: "Employee", id: "Karyawan" },
    roleCodes: ["HRIS-ROLE-008"],
    demoAccount: "employee@example.com",
    slice: "W9.8",
  },
  {
    id: "finance-analyst",
    title: { en: "Finance Analyst", id: "Analis Keuangan" },
    roleCodes: ["HRIS-ROLE-009"],
    demoAccount: "finance@example.com",
    slice: "W9.9",
  },
  {
    id: "attendance-admin",
    title: { en: "Attendance Admin", id: "Admin Kehadiran" },
    roleCodes: ["HRIS-ROLE-010"],
    demoAccount: "attendance@example.com",
    slice: "W9.10",
  },
  {
    id: "auditor",
    title: { en: "Auditor", id: "Auditor" },
    roleCodes: ["HRIS-ROLE-011"],
    demoAccount: "auditor@example.com",
    slice: "W9.11",
  },
  {
    id: "hr-head",
    title: { en: "HR Head", id: "Kepala HR" },
    roleCodes: ["LEAVE_HR_HEAD", "HRIS-ROLE-003"],
    demoAccount: "hr.head@example.com",
    slice: "W9.12",
  },
  {
    id: "sample-role",
    title: { en: "Sample Role", id: "Peran Contoh" },
    roleCodes: ["HRIS-ROLE-008"],
    demoAccount: "employee@example.com",
    slice: "W9.0",
  },
];

export const SLICE_ROLE_IDS = ROLE_CATALOG.filter(
  (role) => role.id !== "sample-role",
).map((role) => role.id);

export function roleById(id) {
  const role = ROLE_CATALOG.find((entry) => entry.id === id);
  if (!role) {
    const known = ROLE_CATALOG.map((entry) => entry.id).join(", ");
    throw new Error(`Unknown role "${id}". Known roles: ${known}`);
  }
  return role;
}

export function distPathFor(roleId, locale) {
  return path.join(DIST_ROOT, roleId, `manual-${roleId}-${locale}.pdf`);
}
