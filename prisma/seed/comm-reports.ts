import type { Prisma } from "../../src/generated/prisma/client";
import { createXlsxWorkbook } from "../../src/lib/export/xlsx";
import type { SeedContext } from "./context";
import type { TenantOrgData } from "./org-people";
import {
  addDays,
  dateAtUtc,
  dayOnly,
  insertBatches,
  plainHtml,
  seedInt,
  seedPick,
  sid,
  writeSeedFile,
} from "./helpers";

const REPORT_KEYS = [
  "employee.directory",
  "employee.headcount",
  "attendance.recap",
  "leave.balances",
  "leave.recap",
  "payroll.summary",
  "payroll.variance",
  "hiring.pipeline",
  "hiring.candidates",
  "performance.rating_distribution",
  "performance.competency_gap",
  "identity.access_review",
  "audit.events",
] as const;

const AUDIT_ACTIONS = [
  "EMPLOYEE_CREATED",
  "EMPLOYEE_UPDATED",
  "EMPLOYMENT_EVENT_CREATED",
  "EMPLOYMENT_EVENT_APPLIED",
  "LEAVE_REQUEST_SUBMITTED",
  "LEAVE_REQUEST_APPROVED",
  "ATTENDANCE_CORRECTION_APPROVED",
  "PAYSLIP_ACCESSED",
  "PAYROLL_RUN_CALCULATED",
  "PAYROLL_RUN_VERIFIED",
  "PAYROLL_RUN_APPROVED",
  "PAYROLL_RUN_FINALIZED",
  "PAYROLL_RUN_PAID",
  "WORKFLOW_TASK_COMPLETED",
  "ROLE_ASSIGNED",
  "CONFIG_UPDATED",
  "DOCUMENT_UPLOADED",
  "EXPORT_DOWNLOADED",
  "IDENTITY_LINK_RELINKED",
] as const;

const JOB_NAMES = [
  "outbox.dispatch",
  "idempotency.cleanup",
  "notification.retry",
  "people.import",
  "export.process",
  "export.expire",
  "workflow.sla",
  "leave.accrual",
  "workflow.retryCompletions",
  "employment.applyScheduledEvents",
  "attendance.missingPunch",
  "hiring.expireOffers",
  "hiring.interviewReminders",
  "identity.syncEmploymentStatus",
] as const;

export async function seedDocumentsExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  if (ctx.profile === "minimal") return;
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const target = ctx.config.documents[tenant.code];
    if (target <= 0 || tenantOrg.employees.length === 0) continue;
    const docTypes = await ctx.prisma.documentType.findMany({
      where: { tenantId: tenant.tenantId },
    });
    const typeByCode = new Map(docTypes.map((d) => [d.code, d]));
    const codes = [
      "CONTRACT",
      "ID_CARD",
      "NPWP",
      "BPJS",
      "CV",
      "CERTIFICATE",
      "SK",
      "OTHER",
    ];
    const createdBy =
      tenantOrg.hrdUserId ?? tenantOrg.adminUserId ?? "seed-system";
    const docs: Prisma.DocumentCreateManyInput[] = [];
    const versions: Prisma.DocumentVersionCreateManyInput[] = [];
    const currentVersionByDoc: Array<{ docId: string; versionId: string }> = [];
    const files: Array<{ key: string; content: string }> = [];
    for (let i = 0; i < target; i += 1) {
      const employee =
        tenantOrg.employees[(i * 7 + 3) % tenantOrg.employees.length]!;
      const code = codes[i % codes.length]!;
      const documentType = typeByCode.get(code) ?? docTypes[0];
      if (!documentType) continue;
      const docId = sid(`seed:document:${tenant.code}:${i}`);
      const versionCount = i % 9 === 0 ? 3 : i % 4 === 0 ? 2 : 1;
      const baseDate = addDays(
        dayOnly(employee.startDate),
        seedInt(`doc:${tenant.code}:${i}:age`, 0, 400),
      );
      const title = `${code.replace(/_/g, " ")} — ${employee.name}`;
      docs.push({
        id: docId,
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        documentTypeId: documentType.id,
        entityType: "EMPLOYEE",
        entityId: employee.id,
        title,
        currentVersionId: null,
        retentionDays: ["CONTRACT", "SK", "ID_CARD", "NPWP", "BPJS"].includes(
          code,
        )
          ? 3650
          : 1825,
        legalHold: i % 67 === 0 || (employee.legalHold && i % 5 === 0),
        archivedAt:
          code === "OTHER" && i % 11 === 0 ? addDays(baseDate, 30) : null,
        createdBy,
        createdAt: baseDate,
        updatedAt: baseDate,
      });
      for (let v = 1; v <= versionCount; v += 1) {
        const versionId = sid(`seed:document-version:${tenant.code}:${i}:${v}`);
        const storageKey = `seed/documents/${tenant.tenantId}/${docId}/v${v}.html`;
        const content = plainHtml(
          `${title} (v${v})`,
          `<h1>${title}</h1><p>Employee: ${employee.name} (${employee.employeeCode})</p><p>Document type: ${code}</p><p>Version: ${v}</p><p>This is a synthetic seeded document.</p>`,
        );
        files.push({ key: storageKey, content });
        const uploadedAt = addDays(baseDate, (v - 1) * 30);
        versions.push({
          id: versionId,
          tenantId: tenant.tenantId,
          documentId: docId,
          versionNumber: v,
          storageKey,
          fileName: `${code.toLowerCase()}-${employee.employeeCode}-v${v}.html`,
          mimeType: "text/html",
          sizeBytes: Buffer.byteLength(content, "utf8"),
          checksumSha256: sid(`checksum:${storageKey}`)
            .repeat(1)
            .padEnd(64, "0")
            .slice(0, 64),
          status: v === versionCount ? "CURRENT" : "SUPERSEDED",
          uploadedBy: createdBy,
          uploadedAt,
          supersededAt: v === versionCount ? null : addDays(uploadedAt, 30),
          disposedAt: null,
          createdAt: uploadedAt,
          updatedAt: uploadedAt,
        });
      }
      currentVersionByDoc.push({
        docId,
        versionId: sid(
          `seed:document-version:${tenant.code}:${i}:${versionCount}`,
        ),
      });
    }
    for (const file of files) {
      const result = await writeSeedFile(file.key, file.content);
      // Keep checksum derived from actual bytes for files that were written.
      const targetVersion = versions.find((v) => v.storageKey === file.key);
      if (targetVersion) {
        targetVersion.sizeBytes = result.size;
        targetVersion.checksumSha256 = result.checksum;
      }
    }
    await insertBatches(docs, (batch) =>
      ctx.prisma.document.createMany({ data: batch, skipDuplicates: true }),
    );
    // If a document already existed (re-run), keep its existing version rows intact.
    await insertBatches(versions, (batch) =>
      ctx.prisma.documentVersion.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
    for (const item of currentVersionByDoc) {
      await ctx.prisma.document.updateMany({
        where: { id: item.docId, currentVersionId: null },
        data: { currentVersionId: item.versionId },
      });
    }
    console.log(
      `[seed] ${tenant.code}: documents seeded (${docs.length} docs, ${versions.length} versions)`,
    );
  }
}

const SEED_NOTIFICATION_TASKS = [
  "Sign contract",
  "Submit ID documents",
  "Complete tax form",
  "Security induction",
] as const;
const SEED_NOTIFICATION_VACANCIES = [
  "Senior Software Engineer",
  "Payroll Specialist",
  "Product Designer",
] as const;
const SEED_NOTIFICATION_STAGES = ["Interview", "Offer", "Screening"] as const;

function renderSeedNotificationTemplate(
  template: string,
  variables: Record<string, string | number>,
): string {
  return template.replace(
    /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g,
    (_match, rawKey: string) => {
      const value = variables[rawKey];
      return value === undefined || value === null ? "—" : String(value);
    },
  );
}

function seedNotificationVariables(input: {
  code: string | null | undefined;
  locale: string;
  index: number;
  anchor: Date;
  employeeName: string;
  employeeCode: string;
}): Record<string, string | number> {
  const { locale, index, anchor, employeeCode } = input;
  const year = anchor.getUTCFullYear();
  const dateLocale = locale === "id" ? "id-ID" : "en-US";
  const anchorDate = anchor.toISOString().slice(0, 10);
  const interviewDate = new Date(
    anchor.getTime() +
      (3 + (index % 12)) * 24 * 60 * 60 * 1000 +
      ((8 + (index % 8)) * 60 + ((index * 7) % 60)) * 60 * 1000,
  );
  const endDate = new Date(
    anchor.getTime() + (30 + (index % 30)) * 24 * 60 * 60 * 1000,
  )
    .toISOString()
    .slice(0, 10);
  const scheduledAt = new Intl.DateTimeFormat(dateLocale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(interviewDate);
  return {
    leave_request_id: `LR-${year}-${String(1000 + index).padStart(4, "0")}`,
    work_date: anchorDate,
    employee_name: input.employeeName,
    end_date: endDate,
    period: `${year}-${String(anchor.getUTCMonth() + 1).padStart(2, "0")}`,
    workflow_type: "Leave request",
    scheduled_at: scheduledAt,
    vacancy_title:
      SEED_NOTIFICATION_VACANCIES[index % SEED_NOTIFICATION_VACANCIES.length]!,
    stage_label:
      SEED_NOTIFICATION_STAGES[index % SEED_NOTIFICATION_STAGES.length]!,
    task_title:
      SEED_NOTIFICATION_TASKS[index % SEED_NOTIFICATION_TASKS.length]!,
    cycle_name: `${year} Annual Performance Cycle`,
    period_start: `${year}-01-01`,
    period_end: `${year}-12-31`,
    gap_count: 1 + (index % 4),
    incomplete_count: index % 2,
    plan_id: `DP-${year}-${String(100 + index).padStart(4, "0")}`,
    employee_id: employeeCode,
    offer_id: `OFF-${year}-${String(100 + index).padStart(4, "0")}`,
    application_id: `APP-${year}-${String(1000 + index).padStart(4, "0")}`,
    employee_code: employeeCode,
  };
}

export async function seedNotificationsExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  const anchor = dayOnly(ctx.anchor);
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const target = ctx.config.notifications[tenant.code];
    if (target <= 0) continue;
    const templates = await ctx.prisma.notificationTemplate.findMany({
      where: {
        tenantId: tenant.tenantId,
        locale: { in: ["en", "id"] },
        channel: "IN_APP",
      },
      select: { code: true, subject: true, body: true, locale: true },
      orderBy: [{ code: "asc" }, { locale: "asc" }],
    });
    const templatesByLocale = {
      en: templates.filter((template) => template.locale === "en"),
      id: templates.filter((template) => template.locale === "id"),
    };
    const users = tenantOrg.employees
      .filter((employee) => employee.userId && employee.status !== "ARCHIVED")
      .slice(
        0,
        Math.max(
          1,
          Math.min(tenantOrg.employees.length, Math.ceil(target / 3)),
        ),
      );
    const rows: Array<
      Prisma.NotificationMessageUncheckedCreateInput & { id: string }
    > = [];
    for (let i = 0; i < target && users.length > 0; i += 1) {
      const employee = users[i % users.length]!;
      if (!employee.userId) continue;
      const locale = i % 3 === 0 ? "id" : "en";
      const localeTemplates =
        templatesByLocale[locale].length > 0
          ? templatesByLocale[locale]
          : templatesByLocale.en;
      const template =
        localeTemplates.length > 0
          ? localeTemplates[i % localeTemplates.length]!
          : null;
      const variables = seedNotificationVariables({
        code: template?.code,
        locale,
        index: i,
        anchor,
        employeeName: employee.name,
        employeeCode: employee.employeeCode,
      });
      const status = i % 3 === 0 ? "READ" : "SENT";
      const baseDay = addDays(
        anchor,
        -seedInt(`notif:${tenant.code}:${i}:age`, 0, 45),
      );
      const createdAt = new Date(
        baseDay.getTime() +
          seedInt(`notif:${tenant.code}:${i}:minute`, 0, 23 * 60 + 59) *
            60 *
            1000,
      );
      const readAt =
        status === "READ"
          ? new Date(createdAt.getTime() + 45 * 60 * 1000)
          : null;
      const subjectTemplate = template?.subject ?? `Notification ${i + 1}`;
      const bodyTemplate =
        template?.body ??
        seedPick(`notif:${tenant.code}:${i}:body`, [
          "You have a pending approval task.",
          "Your leave request status has been updated.",
          "Your payslip is now available.",
          "An onboarding task needs your attention.",
        ]);
      rows.push({
        id: sid(`seed:notification:${tenant.code}:${i}`),
        tenantId: tenant.tenantId,
        userId: employee.userId,
        templateCode: template?.code ?? null,
        channel: "IN_APP",
        status,
        locale,
        subject: renderSeedNotificationTemplate(subjectTemplate, variables),
        body: renderSeedNotificationTemplate(bodyTemplate, variables),
        payload: { seeded: true, index: i, variables },
        attempts: 0,
        sentAt: createdAt,
        readAt,
        error: null,
        createdAt,
        updatedAt: readAt ?? createdAt,
      });
    }
    for (const row of rows) {
      const { id, ...data } = row;
      await ctx.prisma.notificationMessage.upsert({
        where: { id },
        update: data,
        create: row,
      });
    }
    console.log(`[seed] ${tenant.code}: ${rows.length} notifications seeded`);
  }
}

export async function seedAuditExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  const anchor = dayOnly(ctx.anchor);
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const target = ctx.config.auditEvents[tenant.code];
    if (target <= 0) continue;
    const actors = [
      tenantOrg.hrdUserId,
      tenantOrg.adminUserId,
      ...tenantOrg.employees.slice(0, 20).map((e) => e.userId),
    ].filter((v): v is string => Boolean(v));
    if (actors.length === 0) continue;
    const rows: Prisma.AuditEventCreateManyInput[] = [];
    for (let i = 0; i < target; i += 1) {
      const key = `audit:${tenant.code}:${i}`;
      const action = seedPick(`${key}:action`, AUDIT_ACTIONS);
      const employee =
        tenantOrg.employees[(i * 11 + 5) % tenantOrg.employees.length]!;
      const occurredAt = addDays(anchor, -seedInt(`${key}:age`, 0, 180));
      const sensitive =
        /PAYSLIP|PAYROLL_RUN_PAID|CONFIG_UPDATED|IDENTITY_LINK|PURGE|EXPORT/.test(
          action,
        );
      rows.push({
        id: sid(`seed:${key}`),
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        actorUserId: actors[i % actors.length]!,
        actorScope: [{ scopeType: "COMPANY", companyId: tenant.companyId }],
        action,
        entityType:
          action.startsWith("PAYROLL") || action === "PAYSLIP_ACCESSED"
            ? "PayrollRun"
            : action.startsWith("LEAVE")
              ? "LeaveRequest"
              : action.startsWith("ROLE") || action.startsWith("IDENTITY")
                ? "User"
                : "Employee",
        entityId: employee.id,
        before: sensitive
          ? { status: "DRAFT", amount: "[REDACTED]" }
          : { status: "ACTIVE", note: "before snapshot" },
        after: sensitive
          ? {
              status: "FINALIZED",
              amount: "[REDACTED]",
              paymentReference: "[REDACTED]",
            }
          : { status: "UPDATED", note: "after snapshot" },
        reason: action.includes("CONFIG")
          ? "Seeded configuration change"
          : null,
        requestId: `req_seed_${tenant.code.toLowerCase()}_${i}`,
        ip: `10.0.${(i % 200) + 1}.${(i * 7) % 250}`,
        userAgent: "Seed/1.0 (synthetic)",
        sensitive,
        occurredAt,
        createdAt: occurredAt,
      });
    }
    await insertBatches(rows, (batch) =>
      ctx.prisma.auditEvent.createMany({ data: batch, skipDuplicates: true }),
    );
    console.log(`[seed] ${tenant.code}: ${rows.length} audit events seeded`);
  }
}

export async function seedReportingExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  if (ctx.profile === "minimal") return;
  const anchor = dayOnly(ctx.anchor);
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const hrd = tenantOrg.hrdUserId ?? tenantOrg.adminUserId;
    const demoUsers = await ctx.prisma.user.findMany({
      where: {
        tenantId: tenant.tenantId,
        email: {
          in:
            tenant.code === "STC"
              ? [
                  "hrd@example.com",
                  "manager@example.com",
                  "payroll@example.com",
                  "auditor@example.com",
                  "employee@example.com",
                ]
              : [
                  `${tenant.code.toLowerCase()}.hrd@example.com`,
                  `${tenant.code.toLowerCase()}.admin@example.com`,
                ],
        },
      },
      select: { id: true, email: true },
    });
    const viewOwners =
      demoUsers.length > 0
        ? demoUsers
        : [{ id: hrd ?? "seed-system", email: "seed" }];
    const viewCount = tenant.code === "STC" ? 20 : 5;
    const viewRows: Prisma.SavedReportViewCreateManyInput[] = [];
    for (let i = 0; i < viewCount; i += 1) {
      const owner = viewOwners[i % viewOwners.length]!;
      const reportKey = REPORT_KEYS[(i * 5 + 2) % REPORT_KEYS.length]!;
      const name = `${reportKey.replace(/\./g, " ")} — ${i % 2 === 0 ? "Default" : `View ${i + 1}`}`;
      const filters =
        reportKey === "employee.headcount"
          ? { year: anchor.getUTCFullYear() }
          : reportKey === "attendance.recap"
            ? {
                from: addDays(anchor, -30).toISOString().slice(0, 10),
                to: anchor.toISOString().slice(0, 10),
              }
            : reportKey === "leave.balances"
              ? { year: anchor.getUTCFullYear() }
              : reportKey === "leave.recap"
                ? {
                    from: `${anchor.getUTCFullYear()}-01-01`,
                    to: `${anchor.getUTCFullYear()}-12-31`,
                  }
                : { seeded: true };
      viewRows.push({
        id: sid(`seed:saved-view:${tenant.code}:${i}`),
        tenantId: tenant.tenantId,
        userId: owner.id,
        reportKey,
        name,
        filters,
        sort: { column: "employeeCode", direction: "asc" },
        visibility: i % 3 === 0 ? "SHARED" : "PRIVATE",
        createdAt: addDays(
          anchor,
          -seedInt(`view:${tenant.code}:${i}:age`, 5, 120),
        ),
        updatedAt: addDays(
          anchor,
          -seedInt(`view:${tenant.code}:${i}:age`, 0, 4),
        ),
      });
    }
    await insertBatches(viewRows, (batch) =>
      ctx.prisma.savedReportView.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );

    const exportCount = tenant.code === "STC" ? 18 : 5;
    const exportRows: Prisma.ReportExportJobCreateManyInput[] = [];
    for (let i = 0; i < exportCount; i += 1) {
      const key = `export:${tenant.code}:${i}`;
      const id = sid(`seed:${key}`);
      const reportKey = REPORT_KEYS[(i * 3 + 1) % REPORT_KEYS.length]!;
      const format = i % 5 === 0 ? "HTML" : "XLSX";
      const status = i % 7 === 6 ? "FAILED" : "DONE";
      const createdAt = addDays(anchor, -seedInt(`${key}:age`, 1, 30));
      let artifactStorageKey: string | null = null;
      let rowCount: number | null = 0;
      let error: string | null = null;
      if (status === "DONE") {
        const filename = `${reportKey.replace(/\./g, "-")}-${i + 1}.${format === "HTML" ? "html" : "xlsx"}`;
        const storageKey = `tenants/${tenant.tenantId}/exports/seed/${filename}`;
        const content =
          format === "HTML"
            ? plainHtml(
                `${reportKey} export`,
                `<h1>${reportKey}</h1><p>Seeded report export for ${tenant.code}</p>`,
              )
            : null;
        if (content !== null) {
          await writeSeedFile(storageKey, content);
        } else {
          const bytes = createXlsxWorkbook([
            {
              name: "Seed Export",
              rows: [
                ["Report", reportKey],
                ["Tenant", tenant.code],
                ["Generated At", createdAt.toISOString()],
                ["Employee Code", "Employee Name", "Amount"],
                ["EMP-001", "Sample Employee", 1000000],
                ["EMP-002", "Sample Employee 2", 1250000],
              ],
            },
          ]);
          const fs = await import("node:fs/promises");
          const path = await import("node:path");
          const root = path.resolve(process.env.UPLOAD_DIR ?? "./var/uploads");
          const target = path.resolve(root, ...storageKey.split("/"));
          await fs.mkdir(path.dirname(target), { recursive: true });
          await fs.writeFile(target, bytes);
        }
        artifactStorageKey = storageKey;
        rowCount = seedInt(`${key}:rows`, 25, 300);
      } else {
        error = "Seeded export failure: source query timed out";
      }
      exportRows.push({
        id,
        tenantId: tenant.tenantId,
        requestedBy: hrd ?? viewOwners[0]!.id,
        reportKey,
        format,
        filters:
          reportKey === "employee.headcount"
            ? { year: anchor.getUTCFullYear() }
            : {},
        origin: i % 4 === 0 ? "PEOPLE" : "REPORTING",
        status,
        rowCount,
        artifactStorageKey,
        artifactExpiresAt: status === "DONE" ? addDays(anchor, 7) : null,
        error,
        startedAt: addDays(createdAt, 0),
        finishedAt:
          status === "DONE" ? addDays(createdAt, 0) : addDays(createdAt, 0),
        createdAt,
        updatedAt: addDays(createdAt, 0),
      });
    }
    await insertBatches(exportRows, (batch) =>
      ctx.prisma.reportExportJob.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
    for (const row of exportRows) {
      if (!row.id) continue;
      await ctx.prisma.reportExportJob.updateMany({
        where: { id: row.id },
        data: {
          status: row.status,
          artifactStorageKey: row.artifactStorageKey,
          artifactExpiresAt: row.artifactExpiresAt,
          rowCount: row.rowCount,
          error: row.error,
          finishedAt: row.finishedAt,
          updatedAt: row.updatedAt,
        },
      });
    }
    console.log(
      `[seed] ${tenant.code}: ${viewRows.length} saved views, ${exportRows.length} export jobs`,
    );
  }
}

export async function seedPlatformHistoryExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  if (ctx.profile === "minimal") return;
  const anchor = dayOnly(ctx.anchor);
  // Job runs
  const jobRows: Prisma.JobRunCreateManyInput[] = [];
  for (let i = 0; i < 45; i += 1) {
    const jobType = JOB_NAMES[i % JOB_NAMES.length]!;
    const startedAt = addDays(anchor, -i * 0.25 - 0.05);
    const failed = i % 17 === 16;
    jobRows.push({
      id: sid(`seed:job-run:${i}`),
      jobType,
      status: failed ? "FAILED" : "SUCCEEDED",
      startedAt,
      finishedAt: new Date(startedAt.getTime() + (20 + (i % 60)) * 1000),
      stats: {
        processed: seedInt(`job:${i}:processed`, 1, 120),
        durationMs: 250 + i * 10,
      },
      error: failed ? "Seeded transient job failure; retry succeeded" : null,
      createdAt: startedAt,
      updatedAt: startedAt,
    });
  }
  await insertBatches(jobRows, (batch) =>
    ctx.prisma.jobRun.createMany({ data: batch, skipDuplicates: true }),
  );

  // Historical outbox events and deliveries (no PENDING rows).
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const events: Prisma.DomainEventCreateManyInput[] = [];
    const deliveries: Prisma.EventDeliveryCreateManyInput[] = [];
    const eventTypes = [
      "employee.created",
      "employment.started",
      "employment.status.changed",
      "leave.approved",
      "payroll.finalized",
      "payroll.payment.recorded",
      "performance.cycle.published",
    ] as const;
    const count = tenant.code === "STC" ? 40 : 12;
    for (let i = 0; i < count; i += 1) {
      const key = `domain-event:${tenant.code}:${i}`;
      const id = sid(`seed:${key}`);
      const eventType = eventTypes[i % eventTypes.length]!;
      const employee =
        tenantOrg.employees[
          (i * 9 + 3) % Math.max(1, tenantOrg.employees.length)
        ];
      const occurredAt = addDays(anchor, -seedInt(`${key}:age`, 1, 90));
      const failed = i % 19 === 18;
      events.push({
        id,
        tenantId: tenant.tenantId,
        eventType,
        aggregateType:
          eventType.startsWith("employee") || eventType.startsWith("employment")
            ? "Employee"
            : "Aggregate",
        aggregateId: employee?.id ?? sid(`seed:aggregate:${tenant.code}:${i}`),
        payload: {
          eventId: id,
          occurredAt: occurredAt.toISOString(),
          producer: "seed",
          tenantId: tenant.tenantId,
          entityId: employee?.id ?? "seed",
          schemaVersion: 1,
          correlationId: null,
          seeded: true,
        },
        schemaVersion: 1,
        correlationId: null,
        occurredAt,
        status: failed ? "FAILED" : "DONE",
        attempts: failed ? 3 : 1,
        availableAt: occurredAt,
        processedAt: failed ? null : addDays(occurredAt, 0),
        lastError: failed ? "Seeded consumer failure" : null,
        createdAt: occurredAt,
      });
      for (const consumer of eventType === "employee.created"
        ? ["onboarding", "identity"]
        : ["audit"]) {
        deliveries.push({
          id: sid(`seed:event-delivery:${id}:${consumer}`),
          eventId: id,
          consumer,
          status: failed ? "FAILED" : "DONE",
          processedAt: failed ? null : addDays(occurredAt, 0),
          lastError: failed ? "Seeded delivery failure" : null,
          createdAt: occurredAt,
        });
      }
    }
    await insertBatches(events, (batch) =>
      ctx.prisma.domainEvent.createMany({ data: batch, skipDuplicates: true }),
    );
    await insertBatches(deliveries, (batch) =>
      ctx.prisma.eventDelivery.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
  }

  // Ended impersonation sessions for STC audit/UI.
  if (org.STC.employees.length > 0) {
    const admin = await ctx.prisma.user.findUnique({
      where: { email: "platform@example.com" },
    });
    const target =
      org.STC.employees.find((e) => e.email === "employee@example.com")
        ?.userId ?? org.STC.employees.find((e) => e.userId)?.userId;
    if (admin && target) {
      await ctx.prisma.impersonationSession.createMany({
        data: [
          {
            id: sid("seed:impersonation:stc:ended-1"),
            actorUserId: admin.id,
            targetUserId: target,
            reason: "Investigate attendance correction complaint",
            mode: "READ_ONLY",
            expiresAt: addDays(anchor, -20),
            startedAt: addDays(anchor, -21),
            endedAt: addDays(anchor, -21),
            allowedActions: {},
            createdAt: addDays(anchor, -21),
            updatedAt: addDays(anchor, -21),
          },
          {
            id: sid("seed:impersonation:stc:ended-2"),
            actorUserId: admin.id,
            targetUserId: target,
            reason: "Verify payslip visibility for support ticket",
            mode: "READ_ONLY",
            expiresAt: addDays(anchor, -5),
            startedAt: addDays(anchor, -6),
            endedAt: addDays(anchor, -6),
            allowedActions: {},
            createdAt: addDays(anchor, -6),
            updatedAt: addDays(anchor, -6),
          },
        ],
        skipDuplicates: true,
      });
    }
  }

  // Company-specific configuration overrides.
  const overrides: Array<{
    tenantCode: "STC" | "TCN" | "TCL";
    area: Prisma.ConfigEntryCreateManyInput["area"];
    key: string;
    value: Prisma.InputJsonValue;
    reason: string;
  }> = [
    {
      tenantCode: "STC",
      area: "ATTENDANCE",
      key: "late_tolerance_minutes",
      value: 10,
      reason: "STC company policy",
    },
    {
      tenantCode: "TCN",
      area: "ATTENDANCE",
      key: "wfh_monthly_quota_days",
      value: 2,
      reason: "TCN hybrid policy",
    },
    {
      tenantCode: "TCN",
      area: "PAYROLL",
      key: "payment_enabled",
      value: true,
      reason: "TCN pilot bank integration",
    },
    {
      tenantCode: "TCL",
      area: "LEAVE",
      key: "approval_tiers",
      value: ["MANAGER", "HRD"],
      reason: "TCL leave approval policy",
    },
  ];
  for (const override of overrides) {
    const tenant = ctx.tenants[override.tenantCode];
    const creator =
      org[override.tenantCode].adminUserId ??
      org[override.tenantCode].hrdUserId ??
      "seed-system";
    const existing = await ctx.prisma.configEntry.findFirst({
      where: {
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        area: override.area,
        key: override.key,
        effectiveFrom: dateAtUtc(2024, 1, 1),
      },
    });
    if (existing) {
      await ctx.prisma.configEntry.update({
        where: { id: existing.id },
        data: { value: override.value },
      });
    } else {
      await ctx.prisma.configEntry.create({
        data: {
          id: sid(
            `seed:config:${tenant.code}:${override.area}:${override.key}`,
          ),
          tenantId: tenant.tenantId,
          companyId: tenant.companyId,
          area: override.area,
          key: override.key,
          value: override.value,
          effectiveFrom: dateAtUtc(2024, 1, 1),
          createdBy: creator,
          reason: override.reason,
        },
      });
    }
  }
}

export { REPORT_KEYS };
