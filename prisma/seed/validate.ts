import { access } from "node:fs/promises";
import path from "node:path";
import type { SeedContext } from "./context";

function fail(message: string): never {
  throw new Error(`[seed validate] ${message}`);
}

function expectAtLeast(label: string, actual: number, minimum: number): void {
  if (actual < minimum) {
    fail(`${label}: expected at least ${minimum}, got ${actual}`);
  }
}

export async function validateSeed(ctx: SeedContext): Promise<void> {
  const prisma = ctx.prisma;
  const isExtensive = ctx.profile === "extensive";
  const isStandard = ctx.profile === "standard";
  const isFull = isExtensive || isStandard;

  if (!isFull) {
    const demo = await prisma.user.findUnique({
      where: { email: "employee@example.com" },
      include: { identityLinks: true },
    });
    if (!demo || demo.status !== "ACTIVE")
      fail("STC demo employee account missing/inactive");
    if (!demo.identityLinks.some((l) => l.employeeId))
      fail("STC demo employee missing IdentityLink.employeeId");
    console.log(`[seed validate] ok (${ctx.profile})`);
    return;
  }

  for (const [code, tenant] of Object.entries(ctx.tenants)) {
    const tenantCode = code as keyof typeof ctx.tenants;
    const tenantId = tenant.tenantId;
    const counts = await Promise.all([
      prisma.employee.count({ where: { tenantId } }),
      prisma.organizationUnit.count({ where: { tenantId } }),
      prisma.position.count({ where: { tenantId } }),
      prisma.masterValue.count({ where: { tenantId } }),
      prisma.user.count({ where: { tenantId } }),
      prisma.identityLink.count({ where: { tenantId } }),
      prisma.leaveType.count({ where: { tenantId } }),
      prisma.leaveBalance.count({ where: { tenantId } }),
      prisma.leaveRequest.count({ where: { tenantId } }),
      prisma.workflowDefinition.count({ where: { tenantId } }),
      prisma.workflowInstance.count({ where: { tenantId } }),
      prisma.documentType.count({ where: { tenantId } }),
      prisma.document.count({ where: { tenantId } }),
      prisma.notificationTemplate.count({ where: { tenantId } }),
    ]);
    const [
      employees,
      orgUnits,
      positions,
      masters,
      users,
      links,
      leaveTypes,
      leaveBalances,
      leaveRequests,
      workflowDefs,
      workflowInstances,
      docTypes,
      documents,
      notificationTemplates,
    ] = counts;
    const targetEmployees =
      ctx.config.extra[tenantCode] + (tenantCode === "STC" ? 12 : 0);
    expectAtLeast(`${code} employees`, employees, Math.max(1, targetEmployees));
    expectAtLeast(`${code} org units`, orgUnits, isExtensive ? 12 : 5);
    expectAtLeast(`${code} positions`, positions, 5);
    expectAtLeast(`${code} master values`, masters, 20);
    expectAtLeast(
      `${code} users`,
      users,
      isExtensive ? Math.floor(employees * 0.8) : Math.max(1, employees),
    );
    expectAtLeast(`${code} identity links`, links, employees);
    expectAtLeast(`${code} leave types`, leaveTypes, 3);
    expectAtLeast(`${code} leave balances`, leaveBalances, employees * 3);
    expectAtLeast(`${code} workflow definitions`, workflowDefs, 7);
    expectAtLeast(`${code} documents types`, docTypes, 8);
    expectAtLeast(`${code} notification templates`, notificationTemplates, 20);

    if (isFull) {
      expectAtLeast(
        `${code} leave requests`,
        leaveRequests,
        isExtensive ? (tenantCode === "STC" ? 150 : 20) : 5,
      );
      expectAtLeast(
        `${code} workflow instances`,
        workflowInstances,
        isExtensive ? (tenantCode === "STC" ? 120 : 40) : 10,
      );
      expectAtLeast(
        `${code} documents`,
        documents,
        ctx.config.documents[tenantCode],
      );
      const [
        attendanceDays,
        attendanceEvents,
        attendanceCorrections,
        attendanceExceptions,
        payrollPeriods,
        payrollRuns,
        payslips,
        payrollItems,
        paymentAttempts,
        vacancies,
        candidates,
        applications,
        interviews,
        scorecards,
        offers,
        cycles,
        reviews,
        goals,
        competencies,
        gaps,
        developmentPlans,
        savedViews,
        exportJobs,
        notifications,
        auditEvents,
      ] = await Promise.all([
        prisma.attendanceDay.count({ where: { tenantId } }),
        prisma.attendanceEvent.count({ where: { tenantId } }),
        prisma.attendanceCorrection.count({ where: { tenantId } }),
        prisma.attendanceException.count({ where: { tenantId } }),
        prisma.payrollPeriod.count({ where: { tenantId } }),
        prisma.payrollRun.count({ where: { tenantId } }),
        prisma.payslip.count({ where: { tenantId } }),
        prisma.payrollItem.count({ where: { tenantId } }),
        prisma.paymentAttempt.count({ where: { tenantId } }),
        prisma.vacancy.count({ where: { tenantId } }),
        prisma.candidate.count({ where: { tenantId } }),
        prisma.application.count({ where: { tenantId } }),
        prisma.interview.count({ where: { tenantId } }),
        prisma.scorecard.count({ where: { tenantId } }),
        prisma.offer.count({ where: { tenantId } }),
        prisma.performanceCycle.count({ where: { tenantId } }),
        prisma.performanceReview.count({ where: { tenantId } }),
        prisma.goal.count({ where: { tenantId } }),
        prisma.competency.count({ where: { tenantId } }),
        prisma.competencyGap.count({ where: { tenantId } }),
        prisma.developmentPlan.count({ where: { tenantId } }),
        prisma.savedReportView.count({ where: { tenantId } }),
        prisma.reportExportJob.count({ where: { tenantId } }),
        prisma.notificationMessage.count({ where: { tenantId } }),
        prisma.auditEvent.count({ where: { tenantId } }),
      ]);
      expectAtLeast(
        `${code} attendance days`,
        attendanceDays,
        isExtensive ? (tenantCode === "STC" ? 4000 : 500) : 100,
      );
      expectAtLeast(
        `${code} attendance events`,
        attendanceEvents,
        isExtensive ? (tenantCode === "STC" ? 7000 : 800) : 150,
      );
      expectAtLeast(`${code} attendance corrections`, attendanceCorrections, 5);
      expectAtLeast(`${code} attendance exceptions`, attendanceExceptions, 5);
      expectAtLeast(`${code} payroll periods`, payrollPeriods, 6);
      expectAtLeast(
        `${code} payroll runs`,
        payrollRuns,
        isExtensive ? (tenantCode === "STC" ? 6 : 3) : 2,
      );
      expectAtLeast(
        `${code} payslips`,
        payslips,
        isExtensive ? (tenantCode === "STC" ? 500 : 100) : 20,
      );
      expectAtLeast(`${code} payroll items`, payrollItems, payslips * 3);
      expectAtLeast(`${code} payment attempts`, paymentAttempts, 1);
      expectAtLeast(
        `${code} vacancies`,
        vacancies,
        ctx.config.vacancyCount[tenantCode],
      );
      expectAtLeast(
        `${code} candidates`,
        candidates,
        ctx.config.candidateCount[tenantCode],
      );
      expectAtLeast(
        `${code} applications`,
        applications,
        isExtensive
          ? Math.floor(ctx.config.candidateCount[tenantCode] * 1.2)
          : Math.max(1, Math.ceil(ctx.config.candidateCount[tenantCode] * 0.8)),
      );
      expectAtLeast(
        `${code} interviews`,
        interviews,
        Math.floor(applications * 0.25),
      );
      expectAtLeast(
        `${code} scorecards`,
        scorecards,
        Math.floor(interviews * 0.25),
      );
      expectAtLeast(`${code} offers`, offers, Math.floor(applications * 0.08));
      expectAtLeast(
        `${code} performance cycles`,
        cycles,
        ctx.config.cycles[tenantCode],
      );
      expectAtLeast(
        `${code} performance reviews`,
        reviews,
        isExtensive ? (tenantCode === "STC" ? 200 : 30) : 5,
      );
      expectAtLeast(`${code} goals`, goals, 20);
      expectAtLeast(`${code} competencies`, competencies, 5);
      expectAtLeast(`${code} competency gaps`, gaps, 10);
      expectAtLeast(`${code} development plans`, developmentPlans, 3);
      expectAtLeast(`${code} saved views`, savedViews, isExtensive ? 5 : 2);
      expectAtLeast(`${code} export jobs`, exportJobs, 3);
      expectAtLeast(
        `${code} notifications`,
        notifications,
        ctx.config.notifications[tenantCode],
      );
      const unresolvedNotifications = await prisma.notificationMessage.count({
        where: {
          tenantId,
          OR: [{ subject: { contains: "{{" } }, { body: { contains: "{{" } }],
        },
      });
      if (unresolvedNotifications > 0) {
        fail(
          `${code} notifications: ${unresolvedNotifications} contain unresolved placeholders`,
        );
      }
      expectAtLeast(
        `${code} audit events`,
        auditEvents,
        ctx.config.auditEvents[tenantCode],
      );
    }

    // Demo accounts for STC must retain their identity links and employee records.
    if (tenantCode === "STC") {
      const demo = await prisma.user.findUnique({
        where: { email: "employee@example.com" },
        include: { identityLinks: true, userRoles: true, accessScopes: true },
      });
      if (!demo || demo.status !== "ACTIVE")
        fail("STC demo employee account missing/inactive");
      if (!demo.identityLinks.some((l) => l.employeeId))
        fail("STC demo employee missing IdentityLink.employeeId");
      if (demo.userRoles.length === 0) fail("STC demo employee missing role");
      if (demo.accessScopes.length === 0)
        fail("STC demo employee missing scope");
      const manager = await prisma.user.findUnique({
        where: { email: "manager@example.com" },
      });
      if (!manager) fail("STC demo manager account missing");
    }
  }

  if (isFull) {
    // No live background work should be created by the seed.
    const pendingEvents = await prisma.domainEvent.count({
      where: { status: "PENDING" },
    });
    if (pendingEvents > 0)
      fail(`expected no PENDING domain events, got ${pendingEvents}`);
    const liveExports = await prisma.reportExportJob.count({
      where: { status: { in: ["QUEUED", "RUNNING"] } },
    });
    if (liveExports > 0)
      fail(`expected no QUEUED/RUNNING export jobs, got ${liveExports}`);
    const liveImports = await prisma.importJob.count({
      where: { status: { in: ["QUEUED", "RUNNING"] } },
    });
    if (liveImports > 0)
      fail(`expected no QUEUED/RUNNING import jobs, got ${liveImports}`);

    // Verify paid/finalized runs have matching payslip counts and stored documents exist.
    for (const tenant of Object.values(ctx.tenants)) {
      const runs = await prisma.payrollRun.findMany({
        where: {
          tenantId: tenant.tenantId,
          status: { in: ["FINALIZED", "PAID"] },
        },
        include: { payslips: { select: { id: true } } },
      });
      for (const run of runs) {
        if (
          run.employeeCount !== null &&
          run.payslips.length !== run.employeeCount
        ) {
          fail(
            `run ${run.id} has employeeCount=${run.employeeCount} but ${run.payslips.length} payslips`,
          );
        }
      }
      const firstVersion = await prisma.documentVersion.findFirst({
        where: { tenantId: tenant.tenantId },
        select: { storageKey: true },
      });
      if (firstVersion) {
        const root = path.resolve(process.env.UPLOAD_DIR ?? "./var/uploads");
        const target = path.resolve(
          root,
          ...firstVersion.storageKey.split("/"),
        );
        try {
          await access(target);
        } catch {
          fail(`stored document missing at ${target}`);
        }
      }
      const reportKeys = [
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
      ];
      const sourceCounts: Record<string, number> = {
        "employee.directory": await prisma.employee.count({
          where: { tenantId: tenant.tenantId },
        }),
        "employee.headcount": await prisma.employee.count({
          where: { tenantId: tenant.tenantId },
        }),
        "attendance.recap": await prisma.attendanceDay.count({
          where: { tenantId: tenant.tenantId },
        }),
        "leave.balances": await prisma.leaveBalance.count({
          where: { tenantId: tenant.tenantId },
        }),
        "leave.recap": await prisma.leaveRequest.count({
          where: { tenantId: tenant.tenantId },
        }),
        "payroll.summary": await prisma.payrollRun.count({
          where: { tenantId: tenant.tenantId },
        }),
        "payroll.variance": await prisma.payrollRun.count({
          where: {
            tenantId: tenant.tenantId,
            status: { in: ["FINALIZED", "PAID"] },
          },
        }),
        "hiring.pipeline": await prisma.application.count({
          where: { tenantId: tenant.tenantId },
        }),
        "hiring.candidates": await prisma.candidate.count({
          where: { tenantId: tenant.tenantId },
        }),
        "performance.rating_distribution": await prisma.performanceReview.count(
          {
            where: { tenantId: tenant.tenantId, overallRating: { not: null } },
          },
        ),
        "performance.competency_gap": await prisma.competencyGap.count({
          where: { tenantId: tenant.tenantId },
        }),
        "identity.access_review": await prisma.user.count({
          where: { tenantId: tenant.tenantId },
        }),
        "audit.events": await prisma.auditEvent.count({
          where: { tenantId: tenant.tenantId },
        }),
      };
      for (const key of reportKeys) {
        if ((sourceCounts[key] ?? 0) === 0) {
          fail(`${tenant.code} report source for ${key} is empty`);
        }
      }
    }
  }

  console.log(`[seed validate] ok (${ctx.profile})`);
}
