import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { parse as parseIcu } from "@formatjs/icu-messageformat-parser";
import { describe, expect, it } from "vitest";
import {
  formatAdjustableRunOptionLabel,
  formatPayrollPeriodOptionLabel,
} from "@/components/payroll/helpers";
import {
  canSeeNavItem,
  filterNavItems,
  meNavItems,
  navGroups,
  peopleNavItems,
  performanceNavItems,
  reportsNavItems,
  type NavUser,
} from "@/config/navigation";

const root = process.cwd();
const fileCache = new Map<string, string>();
function read(relative: string): string {
  const cached = fileCache.get(relative);
  if (cached !== undefined) return cached;
  const content = readFileSync(path.join(root, relative), "utf8");
  fileCache.set(relative, content);
  return content;
}
function exists(relative: string): boolean {
  return existsSync(path.join(root, relative));
}
function walk(relative: string): string[] {
  const full = path.join(root, relative);
  if (!existsSync(full)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const child = path.join(relative, entry.name);
    if (entry.isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}
function flattenKeys(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(
    ([key, child]) => flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}
function getValue(messages: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[segment];
  }, messages);
}
function icuPlaceholders(value: string): string[] {
  return [...value.matchAll(/\{([A-Za-z0-9_]+)(?:,|\})/g)]
    .map((match) => match[1])
    .sort();
}
const messageCache = new Map<string, unknown>();
function readMessages(locale: "en" | "id"): unknown {
  const cached = messageCache.get(locale);
  if (cached !== undefined) return cached;
  const parsed = JSON.parse(read(`src/messages/${locale}.json`)) as unknown;
  messageCache.set(locale, parsed);
  return parsed;
}
function skipWhitespace(state: { text: string; i: number }): void {
  while (state.i < state.text.length && /\s/.test(state.text[state.i])) {
    state.i += 1;
  }
}
function parseJsonString(state: { text: string; i: number }): string {
  state.i += 1;
  let value = "";
  while (state.i < state.text.length) {
    const char = state.text[state.i++];
    if (char === '"') return value;
    if (char === "\\") {
      const escape = state.text[state.i++];
      value +=
        escape === "n"
          ? "\n"
          : escape === "t"
            ? "\t"
            : escape === "r"
              ? "\r"
              : escape === "b"
                ? "\b"
                : escape === "f"
                  ? "\f"
                  : escape;
    } else {
      value += char;
    }
  }
  return value;
}
function skipJsonValue(state: { text: string; i: number }): void {
  skipWhitespace(state);
  const char = state.text[state.i];
  if (char === "{") {
    state.i += 1;
    skipWhitespace(state);
    if (state.text[state.i] === "}") {
      state.i += 1;
      return;
    }
    while (state.i < state.text.length) {
      skipWhitespace(state);
      parseJsonString(state);
      skipWhitespace(state);
      state.i += 1;
      skipJsonValue(state);
      skipWhitespace(state);
      if (state.text[state.i] === ",") {
        state.i += 1;
        continue;
      }
      if (state.text[state.i] === "}") state.i += 1;
      return;
    }
    return;
  }
  if (char === "[") {
    state.i += 1;
    skipWhitespace(state);
    if (state.text[state.i] === "]") {
      state.i += 1;
      return;
    }
    while (state.i < state.text.length) {
      skipJsonValue(state);
      skipWhitespace(state);
      if (state.text[state.i] === ",") {
        state.i += 1;
        continue;
      }
      if (state.text[state.i] === "]") state.i += 1;
      return;
    }
    return;
  }
  if (char === '"') {
    parseJsonString(state);
    return;
  }
  while (state.i < state.text.length && !/[\s,\]}]/.test(state.text[state.i])) {
    state.i += 1;
  }
}
function findDuplicateKeys(raw: string): string[] {
  const state = { text: raw, i: 0 };
  const duplicates: string[] = [];
  function parseObject(path: string): void {
    state.i += 1;
    const seen = new Set<string>();
    skipWhitespace(state);
    if (state.text[state.i] === "}") {
      state.i += 1;
      return;
    }
    while (state.i < state.text.length) {
      skipWhitespace(state);
      if (state.text[state.i] !== '"') return;
      const key = parseJsonString(state);
      const keyPath = path ? `${path}.${key}` : key;
      if (seen.has(key)) duplicates.push(keyPath);
      seen.add(key);
      skipWhitespace(state);
      state.i += 1;
      skipWhitespace(state);
      if (state.text[state.i] === "{") {
        parseObject(keyPath);
      } else if (state.text[state.i] === "[") {
        skipJsonValue(state);
      } else {
        skipJsonValue(state);
      }
      skipWhitespace(state);
      if (state.text[state.i] === ",") {
        state.i += 1;
        continue;
      }
      if (state.text[state.i] === "}") state.i += 1;
      return;
    }
  }
  skipWhitespace(state);
  if (state.text[state.i] === "{") parseObject("");
  return duplicates;
}
const appRoot = "src/app/(app)";
const appFiles = walk(appRoot).filter((file) => file.endsWith(".tsx"));
const componentFiles = walk("src/components").filter((file) =>
  file.endsWith(".tsx"),
);
const productFiles = [...appFiles, ...componentFiles].filter(
  (file) => !file.includes("/components/ui/"),
);

describe("W8.D i18n parity and ICU placeholders", () => {
  const en = readMessages("en");
  const id = readMessages("id");
  const enKeys = flattenKeys(en);
  const idKeys = flattenKeys(id);

  it("keeps all legacy keys (with CSV label replaced by XLSX) plus additions with parity", () => {
    const added = [
      "common.breadcrumb",
      "common.pageNumber",
      "common.pagination",
      "auth.login.google",
      "auth.login.or",
      "auth.messages.notProvisioned",
      "errors.PURGE_BLOCKED",
      "errors.STEP_UP_REQUIRED",
      "reports.export.formatXlsx",
      "users.messages.mfaReset",
      "users.messages.relinked",
      "users.mfaReset.action",
      "users.mfaReset.confirm",
      "users.mfaReset.description",
      "users.mfaReset.title",
      "users.relink.action",
      "users.relink.description",
      "users.relink.employee",
      "users.relink.noEmployees",
      "users.relink.reason",
      "users.relink.reasonHint",
      "users.relink.reasonPlaceholder",
      "users.relink.submit",
      "users.relink.title",
      "validation.confirmRequired",
      "performance.career.tabReadiness",
      "performance.career.tabPaths",
      "performance.cycleDetail.tabs.reviews",
      "performance.cycleDetail.tabs.participants",
      "performance.cycleDetail.tabs.goals",
      "payroll.tabs.runs",
      "payroll.tabs.periods",
      "hiring.vacancyDetail.tabs.overview",
      "hiring.vacancyDetail.tabs.pipeline",
      "hiring.vacancyDetail.tabs.scorecard",
      "nav.salaryComponents",
      "payroll.field.invalidCode",
      "payroll.components.title",
      "payroll.components.description",
      "payroll.components.new",
      "payroll.components.createTitle",
      "payroll.components.createDescription",
      "payroll.components.editTitle",
      "payroll.components.editDescription",
      "payroll.components.filterStatus",
      "payroll.components.table.code",
      "payroll.components.table.name",
      "payroll.components.table.type",
      "payroll.components.table.taxable",
      "payroll.components.table.defaultAmount",
      "payroll.components.table.mapping",
      "payroll.components.table.status",
      "payroll.components.types.EARNING",
      "payroll.components.types.DEDUCTION",
      "payroll.components.types.EMPLOYER_COST",
      "payroll.components.statuses.ACTIVE",
      "payroll.components.statuses.ARCHIVED",
      "payroll.components.yes",
      "payroll.components.no",
      "payroll.components.bpjsCategories.KESEHATAN",
      "payroll.components.bpjsCategories.JHT",
      "payroll.components.bpjsCategories.JP",
      "payroll.components.actions.archive",
      "payroll.components.actions.restore",
      "payroll.components.actions.submitCreate",
      "payroll.components.actions.submitSave",
      "payroll.components.archiveConfirm.title",
      "payroll.components.archiveConfirm.description",
      "payroll.components.messages.created",
      "payroll.components.messages.updated",
      "payroll.components.messages.archived",
      "payroll.components.messages.restored",
      "payroll.components.emptyTitle",
      "payroll.components.emptyHelper",
      "payroll.components.fields.code",
      "payroll.components.fields.codeHint",
      "payroll.components.fields.name",
      "payroll.components.fields.type",
      "payroll.components.fields.taxable",
      "payroll.components.fields.taxableHint",
      "payroll.components.fields.defaultAmount",
      "payroll.components.fields.defaultAmountHint",
      "payroll.components.fields.bpjsCategory",
      "payroll.components.fields.bpjsCategoryNone",
      "payroll.components.fields.bpjsCategoryHint",
      "payroll.components.fields.pph21Flag",
      "payroll.components.fields.pph21FlagHint",
      "nav.payrollSettings",
      "nav.payrollCompensations",
      "payroll.field.duplicateAllowance",
      "payroll.settings.title",
      "payroll.settings.description",
      "payroll.settings.scope.tenant",
      "payroll.settings.scope.label",
      "payroll.settings.scope.hint",
      "payroll.settings.sections.calculation",
      "payroll.settings.sections.bpjs",
      "payroll.settings.sections.ptkp",
      "payroll.settings.sections.ter",
      "payroll.settings.sections.apply",
      "payroll.settings.descriptions.calculation",
      "payroll.settings.descriptions.bpjs",
      "payroll.settings.descriptions.ptkp",
      "payroll.settings.descriptions.ter",
      "payroll.settings.descriptions.apply",
      "payroll.settings.fields.proration_method",
      "payroll.settings.fields.tax_method",
      "payroll.settings.fields.monthlyization_method",
      "payroll.settings.fields.variance_threshold",
      "payroll.settings.fields.payslip_password_policy",
      "payroll.settings.fields.payment_enabled",
      "payroll.settings.fields.employeeRate",
      "payroll.settings.fields.employerRate",
      "payroll.settings.fields.cap",
      "payroll.settings.fields.noCapPlaceholder",
      "payroll.settings.fields.terMin",
      "payroll.settings.fields.terMax",
      "payroll.settings.fields.terRate",
      "payroll.settings.fields.effectiveFrom",
      "payroll.settings.fields.reason",
      "payroll.settings.fields.reasonPlaceholder",
      "payroll.settings.hints.variance_threshold",
      "payroll.settings.hints.payslip_password_policy",
      "payroll.settings.hints.payment_enabled",
      "payroll.settings.options.proration.WORKING_DAYS",
      "payroll.settings.options.proration.CALENDAR_DAYS",
      "payroll.settings.options.tax.TER_MONTHLY",
      "payroll.settings.options.tax.ANNUALIZED",
      "payroll.settings.options.monthlyization.MONTHLY",
      "payroll.settings.options.monthlyization.ANNUAL_DIV_12",
      "payroll.settings.options.monthlyization.ANNUAL",
      "payroll.settings.bpjsCategories.kesehatan",
      "payroll.settings.bpjsCategories.jht",
      "payroll.settings.bpjsCategories.jp",
      "payroll.settings.actions.addBracket",
      "payroll.settings.actions.removeBracket",
      "payroll.settings.actions.save",
      "payroll.settings.messages.saved",
      "payroll.settings.messages.noChanges",
      "payroll.settings.notes.tenantDefault",
      "payroll.settings.notes.companyOverride",
      "payroll.settings.validation.required",
      "payroll.settings.validation.invalidAmount",
      "payroll.settings.validation.invalidPercent",
      "payroll.settings.validation.invalidDate",
      "payroll.settings.validation.reasonRequired",
      "payroll.settings.validation.terRequired",
      "payroll.settings.validation.maxBelowMin",
      "payroll.settings.validation.terOverlap",
      "payroll.compensations.title",
      "payroll.compensations.description",
      "payroll.compensations.new",
      "payroll.compensations.createTitle",
      "payroll.compensations.createDescription",
      "payroll.compensations.maskedHint",
      "payroll.compensations.filterEmployee",
      "payroll.compensations.filterCompany",
      "payroll.compensations.allEmployees",
      "payroll.compensations.allCompanies",
      "payroll.compensations.table.employee",
      "payroll.compensations.table.company",
      "payroll.compensations.table.effectiveDate",
      "payroll.compensations.table.baseSalary",
      "payroll.compensations.table.allowances",
      "payroll.compensations.table.createdAt",
      "payroll.compensations.emptyTitle",
      "payroll.compensations.emptyHelper",
      "payroll.compensations.fields.employee",
      "payroll.compensations.fields.employeePlaceholder",
      "payroll.compensations.fields.effectiveDate",
      "payroll.compensations.fields.baseSalary",
      "payroll.compensations.fields.allowances",
      "payroll.compensations.fields.allowancesHint",
      "payroll.compensations.fields.allowanceCode",
      "payroll.compensations.fields.allowanceAmount",
      "payroll.compensations.fields.noAllowances",
      "payroll.compensations.actions.addAllowance",
      "payroll.compensations.actions.removeAllowance",
      "payroll.compensations.actions.submitCreate",
      "payroll.compensations.pagination.next",
      "payroll.compensations.pagination.first",
      "payroll.compensations.messages.created",
      "nav.leaveTypes",
      "nav.attendanceSettings",
      "attendance.policy.title",
      "attendance.policy.description",
      "attendance.policy.tabs.attendance",
      "attendance.policy.tabs.leave",
      "attendance.policy.scope.label",
      "attendance.policy.scope.tenant",
      "attendance.policy.scope.hint",
      "attendance.policy.sections.attendance",
      "attendance.policy.sections.leave",
      "attendance.policy.sections.apply",
      "attendance.policy.descriptions.attendance",
      "attendance.policy.descriptions.leave",
      "attendance.policy.descriptions.apply",
      "attendance.policy.fields.lateToleranceMinutes",
      "attendance.policy.fields.photoRequired",
      "attendance.policy.fields.photoRequiredHint",
      "attendance.policy.fields.geofenceRadiusM",
      "attendance.policy.fields.correctionWindowDays",
      "attendance.policy.fields.wfhEnabled",
      "attendance.policy.fields.wfhEnabledHint",
      "attendance.policy.fields.wfhMonthlyQuotaDays",
      "attendance.policy.fields.wfhMonthlyQuotaHint",
      "attendance.policy.fields.holidays",
      "attendance.policy.fields.holidaysHint",
      "attendance.policy.fields.holidayDate",
      "attendance.policy.fields.noHolidays",
      "attendance.policy.fields.offlineEnabled",
      "attendance.policy.fields.offlineEnabledHint",
      "attendance.policy.fields.deviceRegistry",
      "attendance.policy.fields.deviceRegistryHint",
      "attendance.policy.fields.deviceId",
      "attendance.policy.fields.deviceIdPlaceholder",
      "attendance.policy.fields.noDevices",
      "attendance.policy.fields.approvalTiers",
      "attendance.policy.fields.approvalTiersHint",
      "attendance.policy.fields.noTiers",
      "attendance.policy.fields.carryForwardDefaultPct",
      "attendance.policy.fields.carryForwardDefaultPctHint",
      "attendance.policy.fields.carryForwardExpiry",
      "attendance.policy.fields.carryForwardExpiryHint",
      "attendance.policy.fields.allowBackdated",
      "attendance.policy.fields.allowBackdatedHint",
      "attendance.policy.fields.effectiveFrom",
      "attendance.policy.fields.reason",
      "attendance.policy.fields.reasonPlaceholder",
      "attendance.policy.options.tiers.MANAGER",
      "attendance.policy.options.tiers.HRD",
      "attendance.policy.options.tiers.HR_HEAD",
      "attendance.policy.actions.addHoliday",
      "attendance.policy.actions.removeHoliday",
      "attendance.policy.actions.addDevice",
      "attendance.policy.actions.removeDevice",
      "attendance.policy.actions.addTier",
      "attendance.policy.actions.removeTier",
      "attendance.policy.actions.save",
      "attendance.policy.messages.saved",
      "attendance.policy.messages.noChanges",
      "attendance.policy.notes.tenantDefault",
      "attendance.policy.notes.companyOverride",
      "attendance.policy.validation.required",
      "attendance.policy.validation.integer",
      "attendance.policy.validation.positiveInteger",
      "attendance.policy.validation.invalidDate",
      "attendance.policy.validation.invalidMonthDay",
      "attendance.policy.validation.invalidPercent",
      "attendance.policy.validation.reasonRequired",
      "attendance.policy.validation.duplicateHoliday",
      "attendance.policy.validation.duplicateDevice",
      "attendance.policy.validation.invalidTier",
      "attendance.policy.validation.duplicateTier",
      "attendance.leaveTypes.title",
      "attendance.leaveTypes.description",
      "attendance.leaveTypes.new",
      "attendance.leaveTypes.createTitle",
      "attendance.leaveTypes.createDescription",
      "attendance.leaveTypes.editTitle",
      "attendance.leaveTypes.editDescription",
      "attendance.leaveTypes.filterStatus",
      "attendance.leaveTypes.statuses.ACTIVE",
      "attendance.leaveTypes.statuses.ARCHIVED",
      "attendance.leaveTypes.table.code",
      "attendance.leaveTypes.table.name",
      "attendance.leaveTypes.table.unit",
      "attendance.leaveTypes.table.accrualMethod",
      "attendance.leaveTypes.table.annualQuota",
      "attendance.leaveTypes.table.carryForwardCap",
      "attendance.leaveTypes.table.attachment",
      "attendance.leaveTypes.table.status",
      "attendance.leaveTypes.units.DAY",
      "attendance.leaveTypes.units.HOUR",
      "attendance.leaveTypes.accrualMethods.ANNUAL_GRANT",
      "attendance.leaveTypes.accrualMethods.MONTHLY",
      "attendance.leaveTypes.accrualMethods.NONE",
      "attendance.leaveTypes.yes",
      "attendance.leaveTypes.no",
      "attendance.leaveTypes.fields.code",
      "attendance.leaveTypes.fields.codeHint",
      "attendance.leaveTypes.fields.name",
      "attendance.leaveTypes.fields.unit",
      "attendance.leaveTypes.fields.paid",
      "attendance.leaveTypes.fields.paidHint",
      "attendance.leaveTypes.fields.accrualMethod",
      "attendance.leaveTypes.fields.annualQuota",
      "attendance.leaveTypes.fields.annualQuotaHint",
      "attendance.leaveTypes.fields.carryForwardCap",
      "attendance.leaveTypes.fields.carryForwardCapHint",
      "attendance.leaveTypes.fields.expiryPolicy",
      "attendance.leaveTypes.fields.expiryCarryForwardPct",
      "attendance.leaveTypes.fields.expiryMonthDay",
      "attendance.leaveTypes.fields.attachmentOverDays",
      "attendance.leaveTypes.fields.requiresAttachment",
      "attendance.leaveTypes.fields.requiresAttachmentHint",
      "attendance.leaveTypes.fields.payrollImpact",
      "attendance.leaveTypes.fields.payrollImpactHint",
      "attendance.leaveTypes.fields.eligibleEmploymentTypes",
      "attendance.leaveTypes.fields.eligibleEmploymentTypesHint",
      "attendance.leaveTypes.actions.archive",
      "attendance.leaveTypes.actions.restore",
      "attendance.leaveTypes.actions.submitCreate",
      "attendance.leaveTypes.actions.submitSave",
      "attendance.leaveTypes.archiveConfirm.title",
      "attendance.leaveTypes.archiveConfirm.description",
      "attendance.leaveTypes.messages.created",
      "attendance.leaveTypes.messages.updated",
      "attendance.leaveTypes.messages.archived",
      "attendance.leaveTypes.messages.restored",
      "attendance.leaveTypes.emptyTitle",
      "attendance.leaveTypes.emptyHelper",
      "attendance.leaveTypes.validation.quotaRequired",
      "attendance.leaveTypes.validation.invalidNumber",
      "attendance.leaveTypes.validation.invalidPercent",
      "attendance.leaveTypes.validation.invalidMonthDay",
      "attendance.leaveTypes.validation.invalidDays",
      "attendance.leaveBalance.trigger",
      "attendance.leaveBalance.title",
      "attendance.leaveBalance.description",
      "attendance.leaveBalance.fields.leaveType",
      "attendance.leaveBalance.fields.leaveTypePlaceholder",
      "attendance.leaveBalance.fields.periodYear",
      "attendance.leaveBalance.fields.delta",
      "attendance.leaveBalance.fields.deltaHint",
      "attendance.leaveBalance.fields.reason",
      "attendance.leaveBalance.fields.reasonPlaceholder",
      "attendance.leaveBalance.actions.submit",
      "attendance.leaveBalance.messages.adjusted",
      "attendance.leaveBalance.noLeaveTypes",
      "attendance.leaveBalance.validation.invalidYear",
      "attendance.leaveBalance.validation.invalidDelta",
      "nav.configuration",
      "admin.configuration.title",
      "admin.configuration.description",
      "admin.configuration.tabs.organization",
      "admin.configuration.tabs.employment",
      "admin.configuration.tabs.performance",
      "admin.configuration.tabs.documents",
      "admin.configuration.tabs.notification",
      "admin.configuration.scope.label",
      "admin.configuration.scope.tenant",
      "admin.configuration.scope.hint",
      "admin.configuration.descriptions.organization",
      "admin.configuration.descriptions.employment",
      "admin.configuration.descriptions.performance",
      "admin.configuration.descriptions.documents",
      "admin.configuration.descriptions.notification",
      "admin.configuration.descriptions.apply",
      "admin.configuration.sections.apply",
      "admin.configuration.fields.max_org_depth",
      "admin.configuration.fields.probation_default_days",
      "admin.configuration.fields.contract_alert_amount",
      "admin.configuration.fields.contract_alert_unit",
      "admin.configuration.fields.working_week",
      "admin.configuration.fields.self_service_fields",
      "admin.configuration.fields.onboarding_gate_activation",
      "admin.configuration.fields.allowed_email_domains",
      "admin.configuration.fields.domain",
      "admin.configuration.fields.domainPlaceholder",
      "admin.configuration.fields.rating_scale",
      "admin.configuration.fields.default_kpi_weight",
      "admin.configuration.fields.default_competency_weight",
      "admin.configuration.fields.calibration_enabled",
      "admin.configuration.fields.enable_360",
      "admin.configuration.fields.allow_ten_point_scale",
      "admin.configuration.fields.peer_anonymous",
      "admin.configuration.fields.max_upload_mb",
      "admin.configuration.fields.export_retention_hours",
      "admin.configuration.fields.reusable_document_types",
      "admin.configuration.fields.documentCode",
      "admin.configuration.fields.documentCodePlaceholder",
      "admin.configuration.fields.email_enabled",
      "admin.configuration.fields.effectiveFrom",
      "admin.configuration.fields.reason",
      "admin.configuration.fields.reasonPlaceholder",
      "admin.configuration.hints.max_org_depth",
      "admin.configuration.hints.self_service_fields",
      "admin.configuration.hints.onboarding_gate_activation",
      "admin.configuration.hints.allowed_email_domains",
      "admin.configuration.hints.rating_scale",
      "admin.configuration.hints.default_weights",
      "admin.configuration.hints.allow_ten_point_scale",
      "admin.configuration.hints.peer_anonymous",
      "admin.configuration.hints.max_upload_mb",
      "admin.configuration.hints.export_retention_hours",
      "admin.configuration.hints.reusable_document_types",
      "admin.configuration.hints.email_enabled",
      "admin.configuration.weekdays.1",
      "admin.configuration.weekdays.2",
      "admin.configuration.weekdays.3",
      "admin.configuration.weekdays.4",
      "admin.configuration.weekdays.5",
      "admin.configuration.weekdays.6",
      "admin.configuration.weekdays.7",
      "admin.configuration.options.contractUnits.DAYS",
      "admin.configuration.options.contractUnits.WEEKS",
      "admin.configuration.options.contractUnits.MONTHS",
      "admin.configuration.options.selfService.phone",
      "admin.configuration.options.selfService.address",
      "admin.configuration.options.selfService.emergencyContact",
      "admin.configuration.options.selfService.education",
      "admin.configuration.options.selfService.photo",
      "admin.configuration.actions.addDomain",
      "admin.configuration.actions.removeDomain",
      "admin.configuration.actions.addDocumentType",
      "admin.configuration.actions.removeDocumentType",
      "admin.configuration.actions.save",
      "admin.configuration.messages.saved",
      "admin.configuration.messages.noChanges",
      "admin.configuration.notes.tenantDefault",
      "admin.configuration.notes.companyOverride",
      "admin.configuration.empty.noDomains",
      "admin.configuration.empty.noDocumentTypes",
      "admin.configuration.validation.required",
      "admin.configuration.validation.integer",
      "admin.configuration.validation.positiveInteger",
      "admin.configuration.validation.invalidPercent",
      "admin.configuration.validation.invalidDate",
      "admin.configuration.validation.invalidDomain",
      "admin.configuration.validation.duplicateDomain",
      "admin.configuration.validation.weekRequired",
      "admin.configuration.validation.weightsSum",
      "admin.configuration.validation.ratingScale",
      "admin.configuration.validation.ratingScaleFlag",
      "admin.configuration.validation.invalidDocumentCode",
      "admin.configuration.validation.duplicateDocumentType",
      "people.photo.title",
      "people.photo.hint",
      "people.photo.upload",
      "people.photo.change",
      "people.photo.uploading",
      "people.photo.managed",
      "people.photo.empty",
      "people.photo.updated",
      "people.photo.alt",
      "people.photo.errors.fileRequired",
      "people.photo.errors.invalidImage",
      "people.photo.errors.tooLarge",
      "nav.mobile.label",
      "nav.mobile.attendance",
      "nav.mobile.leave",
      "nav.mobile.work",
      "nav.mobile.me",
      "me.hub.title",
      "me.hub.description",
      "me.hub.profileTitle",
      "me.hub.profileDescription",
      "me.hub.attendanceTitle",
      "me.hub.attendanceDescription",
      "me.hub.leaveTitle",
      "me.hub.leaveDescription",
      "me.hub.payslipsTitle",
      "me.hub.payslipsDescription",
      "me.hub.quickTitle",
      "me.hub.quickDescription",
      "me.hub.noQuickTitle",
      "me.hub.noQuickDescription",
      "me.hub.settingsTitle",
      "me.hub.settingsDescription",
      "me.hub.passwordTitle",
      "me.hub.passwordDescription",
      "me.hub.appearanceTitle",
      "me.hub.appearanceDescription",
      "me.hub.securityTitle",
      "me.hub.securityDescription",
      "me.hub.avatarAlt",
      "me.hub.signOutError",
      "me.hub.signingOut",
      "me.hub.signOutHint",
      "me.attendance.quickActionsTitle",
      "me.attendance.requestCorrection",
      "me.attendance.requestLeave",
      "me.attendance.punchSheetDescription",
      "me.attendance.locationAutoHint",
      "nav.attendanceHistory",
      "me.attendance.calendar.previousMonth",
      "me.attendance.calendar.nextMonth",
      "me.attendance.calendar.today",
      "me.attendance.calendar.legend",
      "me.attendance.calendar.summaryTitle",
      "me.attendance.calendar.workedDays",
      "me.attendance.calendar.recordedDays",
      "me.attendance.calendar.totalWorked",
      "me.attendance.calendar.totalLate",
      "me.attendance.calendar.noRecord",
      "me.attendance.calendar.noRecordHint",
      "me.attendance.calendar.future",
      "me.attendance.calendar.futureHint",
      "me.attendance.calendar.selectedDate",
      "me.attendance.calendar.hoursMinutes",
      "me.attendance.calendar.backToAttendance",
      "me.attendance.calendar.noPhoto",
      "me.attendance.calendar.viewPhoto",
      "me.attendance.camera.starting",
      "me.attendance.camera.live",
      "me.attendance.camera.denied",
      "me.attendance.camera.unavailable",
      "me.attendance.camera.hint",
      "me.attendance.camera.takePhoto",
      "me.attendance.camera.retake",
      "me.attendance.camera.uploadPhoto",
      "me.attendance.camera.photoReady",
      "me.attendance.camera.previewAlt",
      "me.attendance.camera.captureError",
      "me.attendance.camera.startCamera",
      "me.attendance.camera.cameraOff",
      "me.attendance.camera.cameraOffHint",
      "me.attendance.camera.tryAgain",
      "me.attendance.takePhotoAndCheckIn",
      "me.attendance.takePhotoAndCheckOut",
      "me.attendance.nonWorking.publicHoliday",
      "me.attendance.nonWorking.publicHolidayDetail",
      "me.attendance.nonWorking.weeklyOff",
      "me.attendance.nonWorking.weeklyOffDetail",
      "me.attendance.nonWorking.leave",
      "me.attendance.nonWorking.leaveDetail",
      "me.attendance.nonWorking.leaveDetailWithType",
      "me.attendance.fortuneLabel",
      "me.attendance.historyAction",
      "me.attendance.correctionsAction",
      "attendance.errors.NON_WORKING_DAY",
      "attendance.siteDialog.mapLabel",
      "attendance.siteMap.hint",
      "attendance.siteMap.noSelection",
      "attendance.siteMap.pickHint",
      "attendance.siteMap.pickLabel",
      "attendance.siteMap.searchPlaceholder",
      "attendance.siteMap.searchLabel",
      "attendance.siteMap.search",
      "attendance.siteMap.useMyLocation",
      "attendance.siteMap.searchEmpty",
      "attendance.siteMap.searchError",
      "attendance.siteMap.searchRateLimited",
      "attendance.siteMap.locationUnavailable",
      "attendance.siteMap.locationError",
      "attendance.siteMap.radius",
      "attendance.siteMap.recenter",
      "attendance.siteMap.selected",
      "attendance.siteMap.zoomIn",
      "attendance.siteMap.zoomOut",
      "attendance.field.invalidScope",
      "attendance.field.orgUnitsRequired",
      "attendance.field.scopeTargetRequired",
      "attendance.messages.scheduleChanged",
      "attendance.scheduleDialog.change",
      "attendance.scheduleDialog.changeDescription",
      "attendance.scheduleDialog.changeEffectiveHint",
      "attendance.scheduleDialog.changeTitle",
      "attendance.scheduleDialog.company",
      "attendance.scheduleDialog.companyPlaceholder",
      "attendance.scheduleDialog.noOrgUnits",
      "attendance.scheduleDialog.orgUnits",
      "attendance.scheduleDialog.scope",
      "attendance.scheduleDialog.scopeHint",
      "attendance.scheduleDialog.scopes.COMPANY",
      "attendance.scheduleDialog.scopes.EMPLOYEE",
      "attendance.scheduleDialog.scopes.ORG_UNIT",
      "attendance.scheduleDialog.submitChange",
      "attendance.schedules.columns.appliesTo",
      "attendance.schedules.columns.company",
      "attendance.schedules.columns.scope",
      "attendance.schedules.companyWide",
      "attendance.schedules.scopes.COMPANY",
      "attendance.schedules.scopes.EMPLOYEE",
      "attendance.schedules.scopes.ORG_UNIT",
      "attendance.employeePolicy.fields.effectiveFrom",
      "attendance.employeePolicy.fields.reason",
      "attendance.employeePolicy.leave.cardDescription",
      "attendance.employeePolicy.leave.cardTitle",
      "attendance.employeePolicy.leave.description",
      "attendance.employeePolicy.leave.descriptionDialog",
      "attendance.employeePolicy.leave.fields.annualQuota",
      "attendance.employeePolicy.leave.fields.annualQuotaHint",
      "attendance.employeePolicy.leave.fields.periodYear",
      "attendance.employeePolicy.leave.messages.saved",
      "attendance.employeePolicy.leave.sourceDefault",
      "attendance.employeePolicy.leave.sourceOverride",
      "attendance.employeePolicy.leave.table.action",
      "attendance.employeePolicy.leave.table.defaultQuota",
      "attendance.employeePolicy.leave.table.effectiveQuota",
      "attendance.employeePolicy.leave.table.leaveType",
      "attendance.employeePolicy.leave.table.source",
      "attendance.employeePolicy.leave.title",
      "attendance.employeePolicy.leave.trigger",
      "attendance.employeePolicy.leave.year",
      "attendance.employeePolicy.options.allowed",
      "attendance.employeePolicy.options.inherit",
      "attendance.employeePolicy.options.inheritPlaceholder",
      "attendance.employeePolicy.options.notAllowed",
      "attendance.employeePolicy.periods.MONTHLY",
      "attendance.employeePolicy.periods.WEEKLY",
      "attendance.employeePolicy.validation.invalidQuota",
      "attendance.employeePolicy.validation.invalidQuotaDays",
      "attendance.employeePolicy.validation.overrideRequired",
      "attendance.employeePolicy.wfh.cardDescription",
      "attendance.employeePolicy.wfh.cardTitle",
      "attendance.employeePolicy.wfh.description",
      "attendance.employeePolicy.wfh.effectiveLabel",
      "attendance.employeePolicy.wfh.effectiveSummary",
      "attendance.employeePolicy.wfh.empty",
      "attendance.employeePolicy.wfh.fields.access",
      "attendance.employeePolicy.wfh.fields.quotaDays",
      "attendance.employeePolicy.wfh.fields.quotaDaysHint",
      "attendance.employeePolicy.wfh.fields.quotaPeriod",
      "attendance.employeePolicy.wfh.historyEffective",
      "attendance.employeePolicy.wfh.historyTitle",
      "attendance.employeePolicy.wfh.historyValues",
      "attendance.employeePolicy.wfh.messages.saved",
      "attendance.employeePolicy.wfh.sourceEmployee",
      "attendance.employeePolicy.wfh.sourcePolicy",
      "attendance.employeePolicy.wfh.title",
      "attendance.employeePolicy.wfh.trigger",
      "attendance.employeePolicy.wfh.unlimited",
      "attendance.policy.fields.wfhQuotaPeriod",
      "attendance.policy.fields.wfhQuotaPeriodHint",
      "attendance.policy.fields.wfhWeeklyQuotaDays",
      "attendance.policy.fields.wfhWeeklyQuotaHint",
      "attendance.policy.validation.invalidQuotaPeriod",
      "attendance.policy.wfhQuotaPeriods.MONTHLY",
      "attendance.policy.wfhQuotaPeriods.WEEKLY",
      "people.detail.tabs.attendanceLeave",
      "errors.INVITATION_INVALID",
      "errors.USER_NOT_INVITABLE",
      "auth.invitation.title",
      "auth.invitation.description",
      "auth.invitation.invalidDescription",
      "auth.invitation.invalid",
      "auth.invitation.submit",
      "auth.invitation.success",
      "auth.invitation.successPending",
      "auth.invitation.back",
      "users.invitation.action",
      "users.invitation.title",
      "users.invitation.description",
      "users.invitation.noPassword",
      "users.invitation.hasPassword",
      "users.invitation.generateHint",
      "users.invitation.linkLabel",
      "users.invitation.expiresAt",
      "users.invitation.copyOnce",
      "users.invitation.generate",
      "users.invitation.regenerate",
      "users.invitation.done",
      "users.invitation.toastGenerated",
      "users.invitation.toastRegenerated",
      "users.invitation.copyFailed",
      "users.invitation.createdTitle",
      "users.invitation.createdDescription",
      "people.detail.accountPending",
      "approvals.types.EMPLOYMENT_EVENT",
      "approvals.fields.employee",
      "approvals.fields.eventType",
      "approvals.fields.effectiveDate",
      "approvals.fields.targetStatus",
      "approvals.detail.labels.eventType",
      "approvals.detail.labels.effectiveDate",
      "approvals.detail.labels.targetStatus",
      "approvals.types.PAYROLL_ADJUSTMENT",
      "approvals.types.DEVELOPMENT_PLAN",
      "approvals.types.VACANCY_PUBLISH",
      "approvals.types.ONBOARDING_WAIVER",
      "approvals.fields.adjustmentType",
      "approvals.fields.amount",
      "approvals.fields.cycle",
      "approvals.fields.planItems",
      "approvals.detail.labels.adjustmentType",
      "approvals.detail.labels.amount",
      "approvals.detail.labels.cycle",
      "approvals.detail.labels.planItems",
      "nav.workflows",
      "admin.workflows.title",
      "admin.workflows.description",
      "admin.workflows.descriptions.LEAVE_REQUEST",
      "admin.workflows.descriptions.ATTENDANCE_CORRECTION",
      "admin.workflows.descriptions.EMPLOYMENT_EVENT",
      "admin.workflows.descriptions.PAYROLL_ADJUSTMENT",
      "admin.workflows.descriptions.DEVELOPMENT_PLAN",
      "admin.workflows.descriptions.VACANCY_PUBLISH",
      "admin.workflows.descriptions.ONBOARDING_WAIVER",
      "admin.workflows.notConfigured",
      "admin.workflows.notConfiguredHint",
      "admin.workflows.autoApprove",
      "admin.workflows.autoApproveHint",
      "admin.workflows.approvalRequired",
      "admin.workflows.versionInfo",
      "admin.workflows.stepsDetail",
      "admin.workflows.selfApprovalAllowed",
      "admin.workflows.selfApprovalBlocked",
      "admin.workflows.configure",
      "admin.workflows.dialogTitle",
      "admin.workflows.dialogDescription",
      "admin.workflows.requireApproval",
      "admin.workflows.requireApprovalHint",
      "admin.workflows.stepsTitle",
      "admin.workflows.stepsHint",
      "admin.workflows.addStep",
      "admin.workflows.removeStep",
      "admin.workflows.noSteps",
      "admin.workflows.stepNumber",
      "admin.workflows.scopeCompany",
      "admin.workflows.allCompanies",
      "admin.workflows.scopeCompanyHint",
      "admin.workflows.allowSelfApproval",
      "admin.workflows.allowSelfApprovalHint",
      "admin.workflows.dialogScopeNote",
      "admin.workflows.save",
      "admin.workflows.saving",
      "admin.workflows.messages.saved",
      "admin.workflows.fields.key",
      "admin.workflows.fields.keyPlaceholder",
      "admin.workflows.fields.keyHint",
      "admin.workflows.fields.mode",
      "admin.workflows.fields.approverSource",
      "admin.workflows.fields.role",
      "admin.workflows.fields.rolePlaceholder",
      "admin.workflows.fields.user",
      "admin.workflows.fields.userPlaceholder",
      "admin.workflows.fields.slaHours",
      "admin.workflows.fields.escalateAfterHours",
      "admin.workflows.fields.escalationRole",
      "admin.workflows.fields.escalationRoleNone",
      "admin.workflows.modes.SEQUENTIAL",
      "admin.workflows.modes.PARALLEL",
      "admin.workflows.sources.MANAGER",
      "admin.workflows.sources.ROLE",
      "admin.workflows.sources.USER",
      "admin.workflows.validation.stepsRequired",
      "admin.workflows.validation.duplicateKey",
      "nav.companies",
      "validation.invalidCompanyCode",
      "validation.invalidCurrency",
      "validation.invalidTimeZone",
      "errors.COMPANY_CODE_CONFLICT",
      "errors.COMPANY_LAST_ACTIVE",
      "admin.companies.title",
      "admin.companies.description",
      "admin.companies.create",
      "admin.companies.columns.code",
      "admin.companies.columns.name",
      "admin.companies.columns.timezone",
      "admin.companies.columns.currency",
      "admin.companies.columns.status",
      "admin.companies.columns.employees",
      "admin.companies.columns.orgUnits",
      "admin.companies.columns.actions",
      "admin.companies.statuses.ACTIVE",
      "admin.companies.statuses.INACTIVE",
      "admin.companies.empty",
      "admin.companies.emptyHelper",
      "admin.companies.dialog.createTitle",
      "admin.companies.dialog.createDescription",
      "admin.companies.dialog.editTitle",
      "admin.companies.dialog.editDescription",
      "admin.companies.dialog.code",
      "admin.companies.dialog.codePlaceholder",
      "admin.companies.dialog.codeHint",
      "admin.companies.dialog.codeLockedHint",
      "admin.companies.dialog.name",
      "admin.companies.dialog.namePlaceholder",
      "admin.companies.dialog.timezone",
      "admin.companies.dialog.timezonePlaceholder",
      "admin.companies.dialog.timezoneHint",
      "admin.companies.dialog.currency",
      "admin.companies.dialog.currencyPlaceholder",
      "admin.companies.dialog.currencyHint",
      "admin.companies.dialog.create",
      "admin.companies.dialog.save",
      "admin.companies.dialog.saving",
      "admin.companies.actions.edit",
      "admin.companies.actions.archive",
      "admin.companies.actions.activate",
      "admin.companies.confirm.archiveTitle",
      "admin.companies.confirm.archiveDescription",
      "admin.companies.confirm.activateTitle",
      "admin.companies.confirm.activateDescription",
      "admin.companies.lastActiveHint",
      "admin.companies.messages.created",
      "admin.companies.messages.updated",
      "admin.companies.messages.archived",
      "admin.companies.messages.activated",
      "people.detail.tabs.attendance",
      "attendance.daysPage.filters.allEmployees",
      "attendance.errors.NO_APPROVER",
      "me.attendance.corrections.selectDateFirst",
      "me.attendance.corrections.typeOptions.MISSING",
      "me.attendance.corrections.typeOptions.WRONG_TIME",
      "me.attendance.corrections.daySummary.title",
      "me.attendance.corrections.daySummary.prompt",
      "me.attendance.corrections.daySummary.loading",
      "me.attendance.corrections.daySummary.loadError",
      "me.attendance.corrections.daySummary.noRecord",
      "me.attendance.corrections.daySummary.checkIn",
      "me.attendance.corrections.daySummary.checkOut",
      "me.attendance.corrections.daySummary.missing",
      "me.attendance.corrections.missingTypeLabel",
      "me.attendance.corrections.targetPunchLabel",
      "me.attendance.corrections.punchCheckIn",
      "me.attendance.corrections.punchCheckOut",
      "me.attendance.corrections.missingTimeLabel",
      "me.attendance.corrections.correctedTimeLabel",
      "me.attendance.corrections.timeUsesWorkDate",
      "me.attendance.corrections.wrongNeedsPunch",
      "attendance.errors.CORRECTION_PHOTO_REQUIRED",
      "attendance.errors.CORRECTION_PHOTO_INVALID",
      "attendance.errors.CORRECTION_PHOTO_TOO_LARGE",
      "me.attendance.corrections.photo",
      "me.attendance.corrections.photoHint",
      "me.attendance.corrections.photoRequired",
      "me.attendance.corrections.photoInvalid",
      "me.attendance.corrections.photoTooLarge",
      "me.attendance.corrections.photoPreviewAlt",
      "me.attendance.corrections.removePhoto",
      "me.attendance.corrections.uploadingPhoto",
      "me.attendance.corrections.viewPhoto",
      "attendance.correctionsPage.viewPhoto",
      "attendance.correctionsPage.noEmployee",
      "attendance.correctionDecision.labels.photo",
      "attendance.correctionDecision.labels.viewPhoto",
      "approvals.detail.labels.photo",
      "approvals.detail.labels.viewPhoto",
      "approvals.fields.requester",
      "me.leave.approvalSectionTitle",
      "me.leave.approvalSectionDescription",
      "me.leave.approvalEmpty",
      "me.leave.approvalReview",
      "me.leave.approvalProgress",
      "me.leave.approvalProgressPending",
      "me.leave.form.manageTypes",
      "common.chooseFile",
      "common.changeFile",
      "common.removeFile",
      "people.fields.religion",
      "dashboard.contracts.title",
      "dashboard.contracts.description",
      "dashboard.contracts.expiring",
      "dashboard.contracts.expired",
      "dashboard.contracts.empty",
      "dashboard.contracts.daysLeft",
      "dashboard.contracts.overdueDays",
      "dashboard.contracts.viewEmployees",
      "roles.form.systemNameReadOnly",
      "roles.detail.systemEditable",
      "roles.detail.systemProtected",
      "roles.formDialog.editSystemTitle",
      "roles.formDialog.editSystemDescription",
      "common.formSteps",
      "common.stepProgress",
      "common.formErrors",
      "common.review",
      "attendance.leaveTypes.tabs.general",
      "attendance.leaveTypes.tabs.accrual",
      "attendance.leaveTypes.tabs.eligibility",
      "hiring.vacancies.sections.basics",
      "hiring.vacancies.sections.assignment",
      "hiring.vacancies.sections.pipeline",
      "hiring.vacancies.sections.scorecard",
      "performance.development.steps.setup",
      "performance.development.steps.items",
      "performance.development.steps.review",
      "attendance.shiftDialog.sections.identity",
      "attendance.shiftDialog.sections.schedule",
      "attendance.shiftDialog.crossesMidnightHint",
      "attendance.siteDialog.sections.site",
      "attendance.siteDialog.sections.geofence",
      "attendance.scheduleDialog.sections.scope",
      "attendance.scheduleDialog.sections.timing",
      "attendance.scheduleDialog.sections.workingDays",
      "attendance.employeePolicy.wfh.sections.policy",
      "attendance.employeePolicy.wfh.sections.reason",
      "attendance.employeePolicy.wfh.fields.quotaPeriodHint",
      "attendance.employeePolicy.wfh.quotaDisabledHint",
      "performance.cycles.sections.schedule",
      "performance.cycles.sections.scoring",
      "performance.career.sections.path",
      "performance.career.sections.nextRoles",
      "performance.career.sections.criteria",
      "performance.assessment.sections.scores",
      "performance.assessment.ratingHint",
      "hiring.interviews.sections.criteria",
      "hiring.interviews.sections.recommendation",
      "hiring.interviews.sections.interview",
      "hiring.interviews.sections.logistics",
      "hiring.interviews.fields.location",
      "hiring.interviews.fields.url",
      "hiring.interviews.interviewerSearch",
      "hiring.interviews.interviewerSelected",
      "payroll.compensations.sections.employeeSalary",
      "payroll.compensations.sections.allowances",
      "people.detail.events.sections.event",
      "people.detail.events.sections.details",
      "people.detail.events.effectiveDateHint",
      "users.createDialog.sections.account",
      "users.createDialog.sections.access",
      "users.createDialog.selectedCount",
      "payroll.components.sections.component",
      "payroll.components.sections.tax",
      "hiring.offers.sections.candidate",
      "hiring.offers.sections.package",
      "hiring.offers.fields.expiryDate",
      "hiring.offers.expiryHint",
      "access.form.sections.target",
      "access.form.sections.effective",
      "access.form.scopeHint",
      "organization.masters.sections.value",
      "organization.masters.sections.details",
      "performance.competencies.sections.identity",
      "performance.competencies.sections.definition",
      "performance.competencies.levelsHint",
      "roles.form.sections.details",
      "roles.form.sections.permissions",
      "roles.form.selectModule",
      "organization.unitDialog.sections.placement",
      "organization.unitDialog.sections.identity",
      "organization.unitDialog.parentHint",
      "payroll.adjustments.dialog.sections.target",
      "payroll.adjustments.dialog.sections.adjustment",
      "payroll.adjustments.dialog.amountHint",
      "payroll.adjustments.dialog.selectedRunValue",
      "performance.mappings.sections.mapping",
      "performance.mappings.sections.requirement",
      "performance.mappings.frameworkContext",
      "me.attendance.confirmClockInTitle",
      "me.attendance.confirmClockOutTitle",
      "me.attendance.confirmClockInDescription",
      "me.attendance.confirmClockOutDescription",
      "me.attendance.confirmClockInAction",
      "me.attendance.confirmClockOutAction",
      "performance.peers.selectedReviewers",
      "performance.peers.selectedCount",
      "performance.peers.clearSelection",
      "performance.peers.selectedEmpty",
      "performance.peers.searchPlaceholder",
      "performance.peers.noCandidates",
      "organization.positions.sections.details",
      "organization.positions.sections.classification",
      "nav.modules",
      "modules.title",
      "modules.description",
      "modules.empty",
      "modules.sections.myWorkspace",
      "modules.sections.people",
      "modules.sections.attendanceLeave",
      "modules.sections.payroll",
      "modules.sections.hiring",
      "modules.sections.performance",
      "modules.sections.reports",
      "modules.sections.administration",
      "modules.sectionDescriptions.myWorkspace",
      "modules.sectionDescriptions.people",
      "modules.sectionDescriptions.attendanceLeave",
      "modules.sectionDescriptions.payroll",
      "modules.sectionDescriptions.hiring",
      "modules.sectionDescriptions.performance",
      "modules.sectionDescriptions.reports",
      "modules.sectionDescriptions.administration",
      "modules.cards.myProfile",
      "modules.cards.myAttendance",
      "modules.cards.myLeave",
      "modules.cards.myPayslips",
      "modules.cards.directory",
      "modules.cards.organization",
      "modules.cards.attendance",
      "modules.cards.leaveTypes",
      "modules.cards.attendanceSettings",
      "modules.cards.periodsRuns",
      "modules.cards.salaryComponents",
      "modules.cards.payrollSettings",
      "modules.cards.payrollCompensations",
      "modules.cards.payrollAdjustments",
      "modules.cards.payslips",
      "modules.cards.vacancies",
      "modules.cards.pipeline",
      "modules.cards.candidates",
      "modules.cards.interviews",
      "modules.cards.offers",
      "modules.cards.cycles",
      "modules.cards.myPerformance",
      "modules.cards.teamReviews",
      "modules.cards.competency",
      "modules.cards.development",
      "modules.cards.career",
      "modules.cards.reports",
      "modules.cards.exports",
      "modules.cards.users",
      "modules.cards.roles",
      "modules.cards.access",
      "modules.cards.companies",
      "modules.cards.audit",
      "modules.cards.workflows",
      "modules.cards.configuration",
      "nav.myWorkspace",
      "nav.attendanceLeave",
      "table.filters",
      "table.filtersDescription",
      "table.filterColumn",
      "table.searchPlaceholder",
      "table.searchOptions",
      "table.noOptions",
      "table.any",
      "table.yes",
      "table.no",
      "table.apply",
      "table.clear",
      "table.clearColumnFilter",
      "table.clearFilters",
      "table.done",
      "table.activeFilters",
      "table.removeFilter",
      "table.resultCount",
      "table.empty",
      "table.from",
      "table.to",
      "table.min",
      "table.max",
      "table.presetToday",
      "table.presetLast7Days",
      "table.presetLast30Days",
      "table.presetThisMonth",
      "table.datePresets",
      "table.invalidRange",
      "table.invalidNumber",
      "table.sortBy",
      "table.selectedCount",
      "users.invalidCursor",
      "hiring.candidates.columns.stage",
      "table.pageSize.label",
      "table.pageSize.presets",
      "table.pageSize.custom",
      "table.pageSize.decrease",
      "table.pageSize.increase",
    ];
    for (const key of added) {
      expect(enKeys, key).toContain(key);
      expect(idKeys, key).toContain(key);
    }
    // The CSV export label was intentionally replaced by the XLSX label.
    expect(enKeys).not.toContain("reports.export.formatCsv");
    expect(idKeys).not.toContain("reports.export.formatCsv");
    const baseline = enKeys.filter((key) => !added.includes(key)).sort();
    expect(baseline).toHaveLength(3000);
    expect(createHash("sha256").update(baseline.join("\n")).digest("hex")).toBe(
      "491a1c5cc94b5210b26aa7cd5270827a336ac83e309033db5290aeb5d7afc1e7",
    );
    expect(enKeys).toHaveLength(4031);
    expect(idKeys).toHaveLength(4031);
    expect(idKeys.sort()).toEqual(enKeys.sort());
  });

  it("has no duplicate keys in raw en/id JSON", () => {
    for (const locale of ["en", "id"] as const) {
      const raw = read(`src/messages/${locale}.json`);
      const duplicates = findDuplicateKeys(raw);
      expect(duplicates, locale).toEqual([]);
    }
  });

  it("has no empty messages and matching ICU placeholders", () => {
    for (const key of enKeys) {
      const enValue = getValue(en, key);
      const idValue = getValue(id, key);
      expect(typeof enValue, key).toBe("string");
      expect(typeof idValue, key).toBe("string");
      expect((enValue as string).trim().length, key).toBeGreaterThan(0);
      expect((idValue as string).trim().length, key).toBeGreaterThan(0);
      expect(icuPlaceholders(idValue as string), key).toEqual(
        icuPlaceholders(enValue as string),
      );
    }
  });

  it("parses every en and id message with the ICU parser", () => {
    for (const locale of ["en", "id"] as const) {
      const messages = readMessages(locale);
      for (const key of flattenKeys(messages)) {
        const value = getValue(messages, key);
        expect(typeof value, `${locale}:${key}`).toBe("string");
        expect(
          () => parseIcu(value as string),
          `${locale}:${key} is invalid ICU`,
        ).not.toThrow();
      }
    }
  });

  it("formats payroll option labels through i18n keys, never raw enums", () => {
    const en = readMessages("en") as {
      payroll: Record<string, Record<string, string>>;
    };
    const translatePayroll = (key: string): string => {
      const [group, code] = key.split(".");
      return en.payroll[group]?.[code] ?? key;
    };
    expect(
      formatPayrollPeriodOptionLabel(
        { periodMonth: "2026-12", companyName: "STC", status: "CLOSED" },
        "en",
        translatePayroll,
      ),
    ).toBe("December 2026 · STC · Closed");
    expect(
      formatPayrollPeriodOptionLabel(
        { periodMonth: "2026-12", companyName: "STC", status: "OPEN" },
        "en",
        translatePayroll,
      ),
    ).not.toContain("OPEN");
    const runLabel = formatAdjustableRunOptionLabel(
      {
        periodMonth: "2026-12",
        companyName: "STC",
        runType: "SPECIAL",
        status: "PAID",
      },
      "en",
      translatePayroll,
    );
    expect(runLabel).toBe("December 2026 · STC · Special · Paid");
    expect(runLabel).not.toContain("SPECIAL");
    expect(runLabel).not.toContain("PAID");
    expect(runLabel).not.toContain("2026-12");
    expect(
      formatAdjustableRunOptionLabel(
        {
          periodMonth: "2026-12",
          companyName: "STC",
          runType: "REGULAR",
          status: "FINALIZED",
        },
        "id",
        translatePayroll,
      ),
    ).toBe("Desember 2026 · STC · Regular · Finalized");
    const createRun = read("src/components/payroll/create-run-dialog.tsx");
    expect(createRun).toContain("formatPayrollPeriodOptionLabel");
    expect(createRun).not.toMatch(/·\s*\{period\.status\}/);
    const adjustmentDialog = read(
      "src/components/payroll/adjustment-dialog.tsx",
    );
    expect(adjustmentDialog).toContain("formatAdjustableRunOptionLabel");
    expect(adjustmentDialog).not.toContain("{run.label}");
    const queries = read("src/components/payroll/queries.ts");
    expect(queries).not.toContain("${run.runType}");
    expect(queries).not.toContain("${run.status}");
  });

  it("exposes the shared labels reused by hardened chrome", () => {
    for (const key of [
      "common.close",
      "common.toggleSidebar",
      "common.openMenu",
      "common.loading",
      "common.pagination",
      "common.breadcrumb",
      "common.pageNumber",
      "approvals.correctionTypes.MISSING_IN",
      "approvals.correctionStatuses.PENDING",
    ]) {
      expect(typeof getValue(en, key), key).toBe("string");
      expect(typeof getValue(id, key), key).toBe("string");
    }
  });
});

describe("W8.D heading, dialog, boundary and token hygiene", () => {
  it("renders one h1 per app page via PageHeader and never a raw h1", () => {
    const pages = appFiles.filter((file) => file.endsWith("/page.tsx"));
    expect(pages.length).toBeGreaterThan(40);
    for (const page of pages) {
      const source = read(page);
      let hasHeader = source.includes("PageHeader");
      let dir = path.dirname(page);
      const boundary = path.resolve(root, appRoot);
      while (!hasHeader && path.resolve(root, dir) !== boundary) {
        const layout = path.join(dir, "layout.tsx");
        if (exists(layout) && read(layout).includes("PageHeader")) {
          hasHeader = true;
          break;
        }
        dir = path.dirname(dir);
      }
      expect(hasHeader, page).toBe(true);
      expect(source, page).not.toMatch(/<h1[\s>]/);
    }
    for (const file of appFiles) {
      expect(read(file), file).not.toMatch(/<h1[\s>]/);
    }
    expect(read("src/app/(app)/settings/layout.tsx")).toContain("PageHeader");
    const outsideH1 = productFiles.filter(
      (file) =>
        !file.endsWith("src/components/common/page-header.tsx") &&
        !file.endsWith("src/components/auth/auth-card.tsx") &&
        !file.endsWith("src/components/marketing/product-preview.tsx") &&
        /<h1[\s>]/.test(read(file)),
    );
    expect(outsideH1).toEqual([]);
  });

  it("keeps heading levels sequential with no skips across app pages and components", () => {
    for (const file of [...appFiles, ...componentFiles]) {
      const source = read(file);
      expect(source, `${file} heading depth`).not.toMatch(/<h[3-6][\s>]/);
      const events: Array<{ pos: number; level: number }> = [];
      for (const match of source.matchAll(/<PageHeader\b/g)) {
        events.push({ pos: match.index ?? 0, level: 1 });
      }
      for (const match of source.matchAll(/<h([1-6])\b/g)) {
        events.push({ pos: match.index ?? 0, level: Number(match[1]) });
      }
      events.sort((left, right) => left.pos - right.pos);
      if (file.startsWith("src/app/(app)/") && events.length > 0) {
        expect(events[0].level, `${file} first heading`).toBe(1);
      }
      let previous = 1;
      for (const event of events) {
        expect(event.level, `${file} heading skip`).toBeLessThanOrEqual(
          previous + 1,
        );
        previous = event.level;
      }
    }
    const candidate = read("src/app/(app)/hiring/candidates/[id]/page.tsx");
    expect(candidate).toContain('{t("candidateDetail.timelineTitle")}');
    expect(candidate).not.toMatch(/<h3[\s>]/);
  });

  it("keeps Radix dialog primitives with titles, descriptions and focus traps", () => {
    const dialogPrimitive = read("src/components/ui/dialog.tsx");
    const alertPrimitive = read("src/components/ui/alert-dialog.tsx");
    expect(dialogPrimitive).toContain("DialogPrimitive.Content");
    expect(dialogPrimitive).toContain('useTranslations("common")');
    expect(dialogPrimitive).toContain('t("close")');
    expect(alertPrimitive).toContain("AlertDialogPrimitive.Content");
    for (const file of productFiles) {
      const source = read(file);
      expect(
        (source.match(/<DialogTitle/g) ?? []).length,
        `${file} DialogTitle`,
      ).toBeGreaterThanOrEqual((source.match(/<DialogContent/g) ?? []).length);
      expect(
        (source.match(/<DialogDescription/g) ?? []).length,
        `${file} DialogDescription`,
      ).toBeGreaterThanOrEqual((source.match(/<DialogContent/g) ?? []).length);
      expect(
        (source.match(/<AlertDialogTitle/g) ?? []).length,
        `${file} AlertDialogTitle`,
      ).toBeGreaterThanOrEqual(
        (source.match(/<AlertDialogContent/g) ?? []).length,
      );
      expect(
        (source.match(/<AlertDialogDescription/g) ?? []).length,
        `${file} AlertDialogDescription`,
      ).toBeGreaterThanOrEqual(
        (source.match(/<AlertDialogContent/g) ?? []).length,
      );
    }
  });

  it("localizes shared chrome labels instead of hardcoding English", () => {
    const sidebar = read("src/components/ui/sidebar.tsx");
    expect(sidebar).toContain('tCommon("toggleSidebar")');
    expect(sidebar).toContain('tCommon("openMenu")');
    expect(sidebar).not.toContain("Toggle Sidebar");
    expect(sidebar).not.toContain("Displays the mobile sidebar.");
    const sheet = read("src/components/ui/sheet.tsx");
    expect(sheet).toContain('useTranslations("common")');
    expect(sheet).toContain('t("close")');
    const dialog = read("src/components/ui/dialog.tsx");
    expect(dialog).not.toContain(">Close<");
    expect(dialog).not.toMatch(/DialogFooter[\s\S]{0,400}showCloseButton/);
    const pagination = read("src/components/ui/pagination.tsx");
    expect(pagination).toContain('useTranslations("common")');
    expect(pagination).toContain('t("previous")');
    expect(pagination).toContain('t("next")');
    expect(pagination).not.toContain("Go to previous page");
    expect(pagination).not.toContain("More pages");
    const spinner = read("src/components/ui/spinner.tsx");
    expect(spinner).toContain('useTranslations("common")');
    expect(spinner).toContain('t("loading")');
    expect(spinner).not.toContain('aria-label="Loading"');
  });

  it("marks active navigation and filters without relying on color", () => {
    expect(read("src/components/app-shell/nav-main.tsx")).toContain(
      'aria-current={active ? "page" : undefined}',
    );
    expect(read("src/components/settings/settings-nav.tsx")).toContain(
      'aria-current={active ? "page" : undefined}',
    );
    for (const file of [
      "src/app/(app)/approvals/page.tsx",
      "src/app/(app)/hiring/interviews/page.tsx",
      "src/app/(app)/performance/page.tsx",
    ]) {
      expect(read(file), file).toContain('role="group"');
      expect(read(file), file).toContain("aria-current=");
    }
    for (const file of [
      "src/app/(app)/attendance/page.tsx",
      "src/app/(app)/attendance/days/page.tsx",
      "src/app/(app)/attendance/corrections/page.tsx",
      "src/app/(app)/attendance/exceptions/page.tsx",
      "src/app/(app)/hiring/offers/page.tsx",
      "src/app/(app)/hiring/vacancies/page.tsx",
      "src/app/(app)/hiring/candidates/page.tsx",
    ]) {
      expect(read(file), `${file} DataTable`).toContain("DataTable");
    }
    for (const file of [
      "src/app/(app)/hiring/pipeline/page.tsx",
      "src/app/(app)/performance/career/page.tsx",
      "src/app/(app)/performance/my/page.tsx",
      "src/app/(app)/performance/team/page.tsx",
    ]) {
      expect(read(file), file).toContain('role="group"');
    }
    expect(existsSync("src/components/common/data-pagination.tsx")).toBe(false);
    const paginationSource = read("src/components/ui/pagination.tsx");
    expect(paginationSource).toContain(
      'aria-current={isActive ? "page" : undefined}',
    );
    expect(paginationSource).toContain('t("pagination")');
    expect(read("src/components/ui/breadcrumb.tsx")).toContain(
      't("breadcrumb")',
    );
    for (const file of [
      "src/app/(app)/exports/page.tsx",
      "src/app/(app)/admin/audit/page.tsx",
      "src/app/(app)/notifications/page.tsx",
      "src/app/(app)/people/page.tsx",
      "src/app/(app)/hiring/candidates/page.tsx",
      "src/app/(app)/hiring/vacancies/page.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("PaginationPrevious");
      expect(source, file).toContain("PaginationNext");
      expect(source, file).toContain("PaginationLink");
      expect(source, file).toContain("isActive");
      expect(source, file).toContain("pageNumber");
    }
    for (const file of [
      "src/app/(app)/hiring/candidates/page.tsx",
      "src/app/(app)/hiring/vacancies/page.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("<Pagination ");
      expect(source, file).toContain("PaginationContent");
      expect(source, file).toContain("PaginationItem");
    }
    for (const file of [
      "src/components/app-shell/theme-toggle.tsx",
      "src/components/app-shell/locale-switcher.tsx",
    ]) {
      expect(read(file), file).toContain("DropdownMenuRadioGroup");
      expect(read(file), file).toContain("DropdownMenuRadioItem");
    }
  });

  it("wraps app tables for mobile overflow and uses semantic tokens and Altics icons only", () => {
    expect(read("src/components/ui/table.tsx")).toContain("overflow-x-auto");
    for (const file of appFiles) {
      const source = read(file);
      if (!source.includes("<Table")) continue;
      expect(source, file).toContain("overflow-x-auto rounded-lg border");
    }
    for (const file of productFiles) {
      const source = read(file);
      expect(source, `${file} raw palette`).not.toMatch(
        /(?:bg|text|border|ring|from|to|via)-(?:white|black)\b/,
      );
      expect(source, `${file} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
      expect(source, `${file} lucide`).not.toContain("lucide-react");
    }
    for (const file of walk("src")) {
      if (!/\.(tsx?|jsx?)$/.test(file)) continue;
      expect(read(file), `${file} lucide`).not.toContain("lucide-react");
    }
  });

  it("ships loading and error boundaries for every app route segment", () => {
    expect(exists("src/app/(app)/loading.tsx")).toBe(true);
    expect(read("src/app/(app)/loading.tsx")).toContain('aria-busy="true"');
    expect(exists("src/app/(app)/error.tsx")).toBe(true);
    expect(read("src/app/(app)/error.tsx")).toContain("errorPages.server");
    for (const page of appFiles.filter((file) => file.endsWith("/page.tsx"))) {
      let loading = false;
      let error = false;
      let dir = path.dirname(page);
      const boundary = path.resolve(root, appRoot);
      while (true) {
        if (exists(path.join(dir, "loading.tsx"))) loading = true;
        if (exists(path.join(dir, "error.tsx"))) error = true;
        if (path.resolve(root, dir) === boundary) break;
        dir = path.dirname(dir);
      }
      expect(loading, `${page} loading`).toBe(true);
      expect(error, `${page} error`).toBe(true);
    }
  });
});

describe("W8.D permission-aligned navigation and page guards", () => {
  const itemByHref = (items: typeof meNavItems, href: string) => {
    const item = items.find((entry) => entry.href === href);
    expect(item, href).toBeDefined();
    return item!;
  };
  const can = (permissions: string[]): NavUser => ({ permissions });

  it("aligns My payslips with its self + payslip read page guard", () => {
    const item = itemByHref(meNavItems, "/me/payslips");
    expect(canSeeNavItem(item, can(["hris.self.read"]))).toBe(false);
    expect(canSeeNavItem(item, can(["hris.payroll.payslip.read"]))).toBe(false);
    expect(
      canSeeNavItem(item, can(["hris.self.read", "hris.payroll.payslip.read"])),
    ).toBe(true);
    const page = read("src/app/(app)/me/payslips/page.tsx");
    expect(page).toContain("hris.payroll.payslip.read");
    expect(page).toContain("hris.self.read");
  });

  it("aligns Attendance, Exports and Performance nav items with page guards", () => {
    const attendance = itemByHref(peopleNavItems, "/attendance");
    expect(
      canSeeNavItem(attendance, can(["hris.attendance.schedule.manage"])),
    ).toBe(false);
    expect(
      canSeeNavItem(attendance, can(["hris.attendance.site.manage"])),
    ).toBe(false);
    expect(canSeeNavItem(attendance, can(["hris.attendance.read"]))).toBe(true);
    expect(read("src/app/(app)/attendance/page.tsx")).toContain(
      'if (!can(actor, "hris.attendance.read"))',
    );

    const exportsItem = itemByHref(reportsNavItems, "/exports");
    expect(canSeeNavItem(exportsItem, can(["hris.audit.read"]))).toBe(false);
    expect(canSeeNavItem(exportsItem, can(["hris.report.export"]))).toBe(false);
    expect(
      canSeeNavItem(exportsItem, can(["hris.report.view", "hris.audit.read"])),
    ).toBe(true);
    expect(
      canSeeNavItem(
        exportsItem,
        can(["hris.report.view", "hris.report.export"]),
      ),
    ).toBe(true);
    expect(read("src/app/(app)/exports/page.tsx")).toContain(
      "if (!canView || (!canExport && !canAudit))",
    );

    const performance = navGroups.find(
      (group) => group.key === "performance",
    )!.items;
    const cycles = itemByHref(performance, "/performance");
    expect(
      canSeeNavItem(
        cycles,
        can(["hris.performance.cycle.manage", "hris.performance.calibrate"]),
      ),
    ).toBe(false);
    expect(
      canSeeNavItem(
        cycles,
        can(["hris.performance.cycle.manage", "hris.performance.cycle.read"]),
      ),
    ).toBe(true);
    expect(
      canSeeNavItem(
        cycles,
        can(["hris.performance.calibrate", "hris.performance.cycle.read"]),
      ),
    ).toBe(true);
    expect(read("src/app/(app)/performance/page.tsx")).toContain(
      "!canRead || (!canManage && !canCalibrate)",
    );
    expect(read("src/app/(app)/performance/cycles/[id]/page.tsx")).toContain(
      "!canRead || (!canManage && !canCalibrate)",
    );

    const team = itemByHref(performance, "/performance/team");
    expect(canSeeNavItem(team, can(["hris.performance.goal.manage"]))).toBe(
      false,
    );
    expect(
      canSeeNavItem(team, can(["hris.performance.assessment.manager"])),
    ).toBe(false);
    expect(
      canSeeNavItem(
        team,
        can(["hris.performance.goal.manage", "hris.performance.cycle.read"]),
      ),
    ).toBe(true);
    const teamPage = read("src/app/(app)/performance/team/page.tsx");
    expect(teamPage).toContain("hris.performance.cycle.read");
    expect(teamPage).toContain("hris.performance.assessment.manager");
    expect(teamPage).toContain("hris.performance.goal.manage");
    expect(
      filterNavItems(
        performanceNavItems,
        can(["hris.performance.goal.manage"]),
      ),
    ).toEqual([]);
  });

  it("gates correction review links and translates correction enums", () => {
    const corrections = read("src/app/(app)/attendance/corrections/page.tsx");
    expect(corrections).toContain("hris.attendance.correction.approve");
    expect(corrections).toContain("canDecide");
    expect(corrections).toContain("correctionTypes.");
    expect(corrections).toContain("correctionStatuses.");
    expect(corrections).not.toContain(">{correction.status}<");
    expect(corrections).not.toContain(">{correction.correctionType}<");
    expect(corrections).toMatch(/canDecide\s*\?[\s\S]*columns\.actions/);
    expect(corrections).toMatch(/canDecide\s*\?[\s\S]*corrections\//);

    const decision = read(
      "src/app/(app)/corrections/[correctionId]/decision/page.tsx",
    );
    expect(decision).toContain("correctionTypes.");
    expect(decision).toContain("correctionStatuses.");
    expect(decision).not.toContain(">{correction.status}<");
    expect(decision).not.toContain(">{correction.correctionType}<");
  });

  it("does not render cross-module links the actor cannot open", () => {
    for (const [file, target] of [
      ["src/app/(app)/hiring/pipeline/page.tsx", "/hiring/candidates/"],
      ["src/app/(app)/hiring/interviews/page.tsx", "/hiring/candidates/"],
      ["src/app/(app)/hiring/offers/page.tsx", "/hiring/candidates/"],
    ] as const) {
      const source = read(file);
      expect(source, file).toContain("canReadCandidates");
      const linkIndex = source.indexOf(target);
      expect(linkIndex, file).toBeGreaterThan(-1);
      expect(source.slice(linkIndex - 200, linkIndex), file).toContain(
        "canReadCandidates",
      );
    }
    const candidate = read("src/app/(app)/hiring/candidates/[id]/page.tsx");
    const vacancyLinkIndex = candidate.indexOf("/hiring/vacancies/");
    expect(vacancyLinkIndex).toBeGreaterThan(-1);
    expect(candidate.slice(vacancyLinkIndex - 200, vacancyLinkIndex)).toContain(
      "canReadVacancies ?",
    );
  });

  it("omits the adjustments list card instead of showing a misleading empty state", () => {
    const adjustments = read("src/app/(app)/payroll/adjustments/page.tsx");
    expect(adjustments).toContain("if (!canRead && !canAdjust)");
    expect(adjustments).toContain("{canRead ? (");
    expect(adjustments).not.toContain("{!canRead ? (");
    expect(adjustments).not.toContain("{!canRead ? null :");
  });
});
