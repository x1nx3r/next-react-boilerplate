import { Prisma } from "@/generated/prisma/client";
import type { PayrollRun } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { notify } from "@/lib/notifications/notify";
import { domainError } from "@/lib/platform/errors";
import { enqueueEvent } from "@/lib/platform/outbox";
import { assertPayrollWritable } from "@/lib/payroll/access";
import { payrollModuleError } from "@/lib/payroll/errors";
import {
  evaluateRunSeparationOfDuties,
  isRunTransitionAllowed,
  type PayrollRunStatusValue,
  type RunSeparationAction,
} from "@/lib/payroll/lifecycle-policy";
import { runPayrollMutation } from "@/lib/payroll/mutation";
import { generatePayslipsForRun } from "@/lib/payroll/payslips";
import { loadRunForActor } from "@/lib/payroll/runs";
import {
  approveRunSchema,
  finalizeRunSchema,
  financeSignOffSchema,
  parsePayrollInput,
  recordPayoutSchema,
  verifyRunSchema,
  type ApproveRunInput,
  type FinalizeRunInput,
  type FinanceSignOffInput,
  type RecordPayoutInput,
  type VerifyRunInput,
} from "@/lib/payroll/schemas";
import type { Prisma as PrismaTypes } from "@/generated/prisma/client";
function assertTransition(
  from: PayrollRunStatusValue,
  to: PayrollRunStatusValue,
) {
  if (!isRunTransitionAllowed(from, to)) {
    throw domainError(
      "CONFLICT_STATE",
      { runId: "invalid_transition" },
      `Cannot transition payroll run from ${from} to ${to}.`,
    );
  }
}
function assertExpectedRunVersion(
  run: PayrollRun,
  expectedVersion: number | undefined,
) {
  if (expectedVersion !== undefined && run.version !== expectedVersion) {
    throw domainError(
      "CONFLICT_STATE",
      { expectedVersion: "stale_version" },
      "Payroll run was modified by another request.",
    );
  }
}
function assertSeparationOfDuties(
  run: PayrollRun,
  action: RunSeparationAction,
  actor: ActorContext,
) {
  const violation = evaluateRunSeparationOfDuties({
    action,
    actorUserId: actor.userId,
    actors: run,
  });
  if (violation === "SELF_APPROVAL_FORBIDDEN") {
    throw payrollModuleError(
      "SELF_APPROVAL_FORBIDDEN",
      403,
      undefined,
      "The run requester cannot approve or finalize their own payroll run.",
    );
  }
  if (violation === "SEPARATION_OF_DUTIES_VIOLATION") {
    throw payrollModuleError(
      "SEPARATION_OF_DUTIES_VIOLATION",
      422,
      undefined,
      "The same actor cannot perform conflicting payroll run steps.",
    );
  }
}
export async function verifyRun(
  actor: ActorContext,
  runId: string,
  input: VerifyRunInput = {},
  options?:
    | PrismaTypes.TransactionClient
    | {
        tx?: PrismaTypes.TransactionClient;
        idempotencyKey?: string;
        scopeKey?: string;
      },
) {
  requirePermission(actor, "hris.payroll.run.verify", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(verifyRunSchema, input ?? {});
  const notes = parsed.notes?.trim() || null;
  const execute = async (
    db: PrismaTypes.TransactionClient,
  ): Promise<{ status: number; body: { run: PayrollRun } }> => {
    const run = await loadRunForActor(db, actor, runId);
    assertTransition(run.status, "VERIFIED");
    assertSeparationOfDuties(run, "VERIFY", actor);
    assertExpectedRunVersion(run, parsed.expectedVersion);
    const now = new Date();
    const updated = await db.payrollRun.updateMany({
      where: {
        id: run.id,
        tenantId: actor.tenantId,
        status: "REVIEW",
        ...(parsed.expectedVersion !== undefined
          ? { version: parsed.expectedVersion }
          : {}),
      },
      data: {
        status: "VERIFIED",
        verifiedAt: now,
        verifiedBy: actor.userId,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      if (parsed.expectedVersion !== undefined) {
        throw domainError("CONFLICT_STATE", {
          expectedVersion: "stale_version",
        });
      }
      throw domainError("CONFLICT_STATE", { runId: "run_not_review" });
    }
    const current = await db.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: run.companyId,
      action: "PAYROLL_RUN_VERIFIED",
      entityType: "PayrollRun",
      entityId: run.id,
      before: { status: "REVIEW" },
      after: {
        status: current.status,
        verifiedBy: actor.userId,
        notes,
        totalGross: current.totalGross,
        totalNet: current.totalNet,
      },
      reason: notes,
      sensitive: true,
    });
    return { status: 200, body: { run: current } };
  };
  return runPayrollMutation(
    actor,
    `POST /api/v1/payroll/runs/${runId}/verify`,
    { runId, notes, expectedVersion: parsed.expectedVersion ?? null },
    options,
    execute,
  );
}
export async function approveRun(
  actor: ActorContext,
  runId: string,
  input: ApproveRunInput = {},
  options?:
    | PrismaTypes.TransactionClient
    | {
        tx?: PrismaTypes.TransactionClient;
        idempotencyKey?: string;
        scopeKey?: string;
      },
) {
  requirePermission(actor, "hris.payroll.run.approve", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(approveRunSchema, input ?? {});
  const execute = async (
    db: PrismaTypes.TransactionClient,
  ): Promise<{ status: number; body: { run: PayrollRun } }> => {
    const run = await loadRunForActor(db, actor, runId);
    assertTransition(run.status, "APPROVED");
    assertSeparationOfDuties(run, "APPROVE", actor);
    assertExpectedRunVersion(run, parsed.expectedVersion);
    const now = new Date();
    const updated = await db.payrollRun.updateMany({
      where: {
        id: run.id,
        tenantId: actor.tenantId,
        status: "VERIFIED",
        ...(parsed.expectedVersion !== undefined
          ? { version: parsed.expectedVersion }
          : {}),
      },
      data: {
        status: "APPROVED",
        approvedAt: now,
        approvedBy: actor.userId,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      if (parsed.expectedVersion !== undefined) {
        throw domainError("CONFLICT_STATE", {
          expectedVersion: "stale_version",
        });
      }
      throw domainError("CONFLICT_STATE", { runId: "run_not_verified" });
    }
    const current = await db.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: run.companyId,
      action: "PAYROLL_RUN_APPROVED",
      entityType: "PayrollRun",
      entityId: run.id,
      before: { status: "VERIFIED" },
      after: {
        status: current.status,
        approvedBy: actor.userId,
        totalGross: current.totalGross,
        totalNet: current.totalNet,
      },
      sensitive: true,
    });
    return { status: 200, body: { run: current } };
  };
  return runPayrollMutation(
    actor,
    `POST /api/v1/payroll/runs/${runId}/approve`,
    { runId, expectedVersion: parsed.expectedVersion ?? null },
    options,
    execute,
  );
}
export async function financeSignOff(
  actor: ActorContext,
  runId: string,
  input: FinanceSignOffInput = {},
  options?:
    | PrismaTypes.TransactionClient
    | {
        tx?: PrismaTypes.TransactionClient;
        idempotencyKey?: string;
        scopeKey?: string;
      },
) {
  requirePermission(actor, "hris.payroll.finance.signoff", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(financeSignOffSchema, input ?? {});
  const execute = async (
    db: PrismaTypes.TransactionClient,
  ): Promise<{ status: number; body: { run: PayrollRun } }> => {
    const run = await loadRunForActor(db, actor, runId);
    if (run.status !== "APPROVED") {
      throw domainError("CONFLICT_STATE", { runId: "run_not_approved" });
    }
    if (run.financeSignOffAt) {
      throw domainError("CONFLICT_STATE", {
        financeSignOffAt: "already_signed_off",
      });
    }
    assertSeparationOfDuties(run, "FINANCE_SIGN_OFF", actor);
    assertExpectedRunVersion(run, parsed.expectedVersion);
    const now = new Date();
    const updated = await db.payrollRun.updateMany({
      where: {
        id: run.id,
        tenantId: actor.tenantId,
        status: "APPROVED",
        financeSignOffAt: null,
        ...(parsed.expectedVersion !== undefined
          ? { version: parsed.expectedVersion }
          : {}),
      },
      data: {
        financeSignOffAt: now,
        financeSignOffBy: actor.userId,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      if (parsed.expectedVersion !== undefined) {
        throw domainError("CONFLICT_STATE", {
          expectedVersion: "stale_version",
        });
      }
      throw domainError("CONFLICT_STATE", {
        financeSignOffAt: "already_signed_off",
      });
    }
    const current = await db.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: run.companyId,
      action: "FINANCE_SIGN_OFF",
      entityType: "PayrollRun",
      entityId: run.id,
      before: { status: "APPROVED", financeSignOffAt: null },
      after: {
        status: current.status,
        financeSignOffBy: actor.userId,
        financeSignOffAt: now.toISOString(),
        totalNet: current.totalNet,
      },
      sensitive: true,
    });
    return { status: 200, body: { run: current } };
  };
  return runPayrollMutation(
    actor,
    `POST /api/v1/payroll/runs/${runId}/finance-sign-off`,
    { runId, expectedVersion: parsed.expectedVersion ?? null },
    options,
    execute,
  );
}
export async function finalizeRun(
  actor: ActorContext,
  runId: string,
  input: FinalizeRunInput,
  options?:
    | PrismaTypes.TransactionClient
    | {
        tx?: PrismaTypes.TransactionClient;
        idempotencyKey?: string;
        scopeKey?: string;
      },
) {
  requirePermission(actor, "hris.payroll.finalize", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(finalizeRunSchema, input ?? {});
  const execute = async (
    db: PrismaTypes.TransactionClient,
  ): Promise<{
    status: number;
    body: { run: PayrollRun; payslips: unknown[]; payslipCount: number };
  }> => {
    const run = await loadRunForActor(db, actor, runId);
    assertTransition(run.status, "FINALIZED");
    if (!run.financeSignOffAt) {
      throw payrollModuleError(
        "FINANCE_APPROVAL_REQUIRED",
        422,
        { financeSignOffAt: "required" },
        "Finance sign-off is required before finalizing a payroll run.",
      );
    }
    assertSeparationOfDuties(run, "FINALIZE", actor);
    if (run.version !== parsed.expectedVersion) {
      throw domainError(
        "CONFLICT_STATE",
        { expectedVersion: "stale_version" },
        "Payroll run was modified by another request.",
      );
    }
    const now = new Date();
    const updated = await db.payrollRun.updateMany({
      where: {
        id: run.id,
        tenantId: actor.tenantId,
        status: "APPROVED",
        version: parsed.expectedVersion,
      },
      data: {
        status: "FINALIZED",
        finalizedAt: now,
        finalizedBy: actor.userId,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      throw domainError("CONFLICT_STATE", {
        expectedVersion: "stale_version",
      });
    }
    await db.payrollItem.updateMany({
      where: { tenantId: actor.tenantId, runId: run.id },
      data: { status: "FROZEN" },
    });
    const current = await db.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    const payslips = await generatePayslipsForRun(
      db,
      actor,
      { ...current, period: run.period },
      now,
    );
    const snapshots = await db.populationSnapshot.findMany({
      where: { tenantId: actor.tenantId, runId: run.id },
      select: {
        employee: {
          select: {
            person: { select: { personalEmail: true } },
          },
        },
      },
    });
    const emails = snapshots
      .map((snapshot) => snapshot.employee.person.personalEmail?.trim())
      .filter((email): email is string => Boolean(email));
    if (emails.length > 0) {
      const users = await db.user.findMany({
        where: {
          tenantId: actor.tenantId,
          status: "ACTIVE",
          email: { in: emails, mode: "insensitive" },
        },
        select: { id: true },
      });
      const userIds = users.map((user) => user.id);
      if (userIds.length > 0) {
        await notify(
          {
            tenantId: actor.tenantId,
            userIds,
            templateCode: "payroll.payslip_available",
            variables: { period: run.period.periodMonth },
            channels: ["IN_APP"],
          },
          db,
        );
      }
    }
    await enqueueEvent(db, {
      tenantId: actor.tenantId,
      eventType: "payroll.finalized",
      aggregateType: "PayrollRun",
      aggregateId: run.id,
      payload: {
        runId: run.id,
        periodId: run.periodId,
        periodMonth: run.period.periodMonth,
        companyId: run.companyId,
        employeeCount: run.employeeCount,
        payslipCount: payslips.length,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: run.companyId,
      action: "PAYROLL_RUN_FINALIZED",
      entityType: "PayrollRun",
      entityId: run.id,
      before: { status: "APPROVED" },
      after: {
        status: "FINALIZED",
        finalizedBy: actor.userId,
        payslipCount: payslips.length,
        totalGross: current.totalGross,
        totalNet: current.totalNet,
      },
      sensitive: true,
    });
    return {
      status: 200,
      body: { run: current, payslips, payslipCount: payslips.length },
    };
  };
  return runPayrollMutation(
    actor,
    `POST /api/v1/payroll/runs/${runId}/finalize`,
    { runId, expectedVersion: parsed.expectedVersion },
    options,
    execute,
  );
}
export async function recordPayout(
  actor: ActorContext,
  runId: string,
  input: RecordPayoutInput,
  options?:
    | PrismaTypes.TransactionClient
    | {
        tx?: PrismaTypes.TransactionClient;
        idempotencyKey?: string;
        scopeKey?: string;
      },
) {
  requirePermission(actor, "hris.payroll.paid", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(recordPayoutSchema, input ?? {});
  const paidAmount = new Prisma.Decimal(parsed.paidAmount).toDecimalPlaces(
    2,
    Prisma.Decimal.ROUND_HALF_UP,
  );
  const attemptStatus = parsed.attemptStatus ?? "SUCCEEDED";
  const reason = parsed.reason?.trim() || null;
  const execute = async (
    db: PrismaTypes.TransactionClient,
  ): Promise<{
    status: number;
    body: {
      run: PayrollRun;
      paymentAttempt: unknown;
      payslipsUpdated: number;
    };
  }> => {
    const run = await loadRunForActor(db, actor, runId);
    if (run.status !== "FINALIZED") {
      throw domainError("CONFLICT_STATE", { runId: "run_not_finalized" });
    }
    if (
      parsed.expectedVersion !== undefined &&
      run.version !== parsed.expectedVersion
    ) {
      throw domainError("CONFLICT_STATE", {
        expectedVersion: "stale_version",
      });
    }
    if (!run.totalNet || !paidAmount.equals(run.totalNet)) {
      throw payrollModuleError(
        "AMOUNT_MISMATCH",
        422,
        { paidAmount: "must_equal_total_net" },
        "Paid amount must equal the run total net.",
      );
    }
    const now = new Date();
    if (attemptStatus === "SUCCEEDED") {
      const updated = await db.payrollRun.updateMany({
        where: {
          id: run.id,
          tenantId: actor.tenantId,
          status: "FINALIZED",
          version: run.version,
        },
        data: {
          status: "PAID",
          paidAt: now,
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) {
        throw domainError("CONFLICT_STATE", {
          expectedVersion: "stale_version",
        });
      }
      const payslipsUpdated = await db.payslip.updateMany({
        where: { tenantId: actor.tenantId, runId: run.id },
        data: { status: "PAID", paidAt: now },
      });
      const paymentAttempt = await db.paymentAttempt.create({
        data: {
          tenantId: actor.tenantId,
          runId: run.id,
          amount: paidAmount,
          reference: parsed.paymentRef,
          status: "SUCCEEDED",
          createdBy: actor.userId,
        },
      });
      const current = await db.payrollRun.findUniqueOrThrow({
        where: { id: run.id },
      });
      await enqueueEvent(db, {
        tenantId: actor.tenantId,
        eventType: "payroll.payment.recorded",
        aggregateType: "PayrollRun",
        aggregateId: run.id,
        payload: {
          runId: run.id,
          companyId: run.companyId,
          paymentAttemptId: paymentAttempt.id,
          amount: paidAmount.toFixed(2),
          paidAt: now.toISOString(),
        },
      });
      await writeAudit(db, {
        ctx: actor,
        companyId: run.companyId,
        action: "PAYROLL_RUN_PAID",
        entityType: "PayrollRun",
        entityId: run.id,
        before: { status: "FINALIZED" },
        after: {
          status: "PAID",
          paymentAttemptId: paymentAttempt.id,
          paymentReference: parsed.paymentRef,
          amount: paidAmount.toFixed(2),
          totalNet: current.totalNet,
          payslipsUpdated: payslipsUpdated.count,
        },
        sensitive: true,
      });
      return {
        status: 200,
        body: {
          run: current,
          paymentAttempt,
          payslipsUpdated: payslipsUpdated.count,
        },
      };
    }
    const touched = await db.payrollRun.updateMany({
      where: {
        id: run.id,
        tenantId: actor.tenantId,
        status: "FINALIZED",
        version: run.version,
      },
      data: { updatedAt: now },
    });
    if (touched.count !== 1) {
      throw domainError("CONFLICT_STATE", {
        expectedVersion: "stale_version",
      });
    }
    const paymentAttempt = await db.paymentAttempt.create({
      data: {
        tenantId: actor.tenantId,
        runId: run.id,
        amount: paidAmount,
        reference: parsed.paymentRef,
        status: attemptStatus,
        createdBy: actor.userId,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: run.companyId,
      action: "PAYROLL_PAYMENT_FAILED",
      entityType: "PayrollRun",
      entityId: run.id,
      before: { status: "FINALIZED" },
      after: {
        status: "FINALIZED",
        paymentAttemptStatus: attemptStatus,
        paymentAttemptId: paymentAttempt.id,
        paymentReference: parsed.paymentRef,
        amount: paidAmount.toFixed(2),
      },
      reason,
      sensitive: true,
    });
    return {
      status: 200,
      body: { run, paymentAttempt, payslipsUpdated: 0 },
    };
  };
  return runPayrollMutation(
    actor,
    `POST /api/v1/payroll/runs/${runId}/paid`,
    {
      runId,
      paidAmount: parsed.paidAmount,
      paymentRef: parsed.paymentRef,
      attemptStatus,
      expectedVersion: parsed.expectedVersion ?? null,
    },
    options,
    execute,
  );
}
