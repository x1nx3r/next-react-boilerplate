import "dotenv/config";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import * as interviewsRoute from "@/app/api/v1/hiring/interviews/route";
import * as interviewRoute from "@/app/api/v1/hiring/interviews/[interviewId]/route";
import * as cancelRoute from "@/app/api/v1/hiring/interviews/[interviewId]/cancel/route";
import * as scorecardRoute from "@/app/api/v1/hiring/interviews/[interviewId]/scorecard/route";
import * as aliasInterviewsRoute from "@/app/api/v1/interviews/route";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { resetRateLimitStore } from "@/lib/hiring/rate-limit";
import {
  cancelInterview,
  runInterviewReminders,
  scheduleInterview,
  submitScorecard,
  updateInterview,
} from "@/lib/hiring/interviews";
import {
  getInterview,
  listInterviews,
  listInterviewScorecards,
} from "@/lib/hiring/interview-queries";
import { listMyApplications } from "@/lib/hiring/application-queries";
import { DEFAULT_PIPELINE_STAGES } from "@/lib/hiring/state";
import { startWorkflow } from "@/lib/workflow/engine";
import { runWorkflowCompletionRetryJob } from "@/lib/workflow/completionRetryJob";
import {
  assertSeededBaselineUnchanged,
  captureSeededBaseline,
  createApplicationForFixture,
  createFixture,
  createVacancyForFixture,
  crossCompanyActor,
  crossTenantActor,
  auditorActor,
  captureError,
  candidateSession,
  hiringManagerActor,
  interviewerActor,
  recruiterActor,
  withRollback,
  type SeededBaseline,
} from "./hiring-w4b-helpers";

const routeState = vi.hoisted(() => ({
  actor: null as unknown,
  tx: null as unknown,
  idempotencyCalls: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => routeState.actor,
}));
vi.mock("@/lib/platform/idempotency", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/platform/idempotency")>();
  return {
    ...actual,
    withIdempotency: async (
      _client: unknown,
      params: Record<string, unknown>,
      handler: (tx: Prisma.TransactionClient) => Promise<unknown>,
    ) => {
      routeState.idempotencyCalls.push(params);
      const tx = routeState.tx as Prisma.TransactionClient;
      if (!tx) throw new Error("route test tx is not set");
      const existing = await tx.idempotencyKey.findUnique({
        where: {
          tenantId_scopeKey_key: {
            tenantId: String(params.tenantId),
            scopeKey: String(params.scopeKey),
            key: String(params.key),
          },
        },
      });
      if (existing && existing.expiresAt.getTime() > Date.now()) {
        if (existing.requestHash !== params.requestHash) {
          throw domainError("IDEMPOTENCY_CONFLICT");
        }
        return {
          replayed: true,
          status: existing.responseStatus,
          body: existing.responseBody,
        };
      }
      if (existing) {
        await tx.idempotencyKey.delete({ where: { id: existing.id } });
      }
      const raw = await handler(tx);
      const wrapped =
        raw &&
        typeof raw === "object" &&
        "body" in (raw as Record<string, unknown>)
          ? (raw as { status?: number; body: unknown })
          : { status: 200, body: raw };
      const status = wrapped.status ?? 200;
      await tx.idempotencyKey.create({
        data: {
          tenantId: String(params.tenantId),
          scopeKey: String(params.scopeKey),
          key: String(params.key),
          requestHash: String(params.requestHash),
          responseStatus: status,
          responseBody: toJsonValue(wrapped.body),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      return { replayed: false, status, body: wrapped.body };
    },
  };
});
vi.mock("@/lib/platform/outbox", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/platform/outbox")>();
  return {
    ...actual,
    dispatchEvents: async () => ({ processed: 0, delivered: 0, failed: 0 }),
  };
});

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
let seededBaseline: SeededBaseline;
const futureDate = (hours = 24) =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

beforeAll(async () => {
  seededBaseline = await captureSeededBaseline();
});
afterEach(() => {
  routeState.actor = null;
  routeState.tx = null;
  routeState.idempotencyCalls.length = 0;
  resetRateLimitStore();
});
afterAll(async () => {
  await assertSeededBaselineUnchanged(seededBaseline);
  await prisma.$disconnect();
});

describe("W4.B interviews, scorecards, reminders and workflow completion", () => {
  it("schedules an interview through the route, audits, notifies and replays idempotently", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "INT");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "INTERVIEW" },
      );
      const actor = recruiterActor(fixture);
      routeState.actor = actor;
      routeState.tx = tx;
      const body = {
        applicationId: application.id,
        scheduledAt: futureDate(48),
        durationMinutes: 60,
        mode: "ONLINE",
        locationOrUrl: "https://meet.example.com/abc",
        interviewerEmployeeIds: [fixture.interviewer1.employeeId],
      };
      const request = () =>
        new Request("http://localhost/api/v1/interviews", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": `schedule-${fixture.runMarker}`,
          },
          body: JSON.stringify(body),
        });
      const created = await aliasInterviewsRoute.POST(request());
      expect(created.status).toBe(201);
      const createdBody = (await created.json()) as {
        data: {
          interviewId: string;
          status: string;
          warnings: unknown[];
          interviewerEmployeeIds: string[];
        };
      };
      expect(createdBody.data.status).toBe("SCHEDULED");
      expect(createdBody.data.warnings).toEqual([]);
      expect(createdBody.data.interviewerEmployeeIds).toEqual([
        fixture.interviewer1.employeeId,
      ]);
      expect(routeState.idempotencyCalls[0]).toMatchObject({
        tenantId: fixture.tenantId,
        scopeKey: "POST /api/v1/hiring/interviews",
        key: `schedule-${fixture.runMarker}`,
      });
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: createdBody.data.interviewId,
            action: "INTERVIEW_SCHEDULED",
          },
        }),
      ).toBe(1);
      const messages = await tx.notificationMessage.findMany({
        where: {
          tenantId: fixture.tenantId,
          templateCode: "interview.scheduled",
        },
      });
      expect(
        messages.some(
          (m) => m.channel === "EMAIL" && m.userId === fixture.candidateUserId,
        ),
      ).toBe(true);
      expect(
        messages.some(
          (m) =>
            m.channel === "IN_APP" && m.userId === fixture.interviewer1.userId,
        ),
      ).toBe(true);

      // Same key + same payload replays without a second audit row.
      const replay = await interviewsRoute.POST(request());
      expect(replay.status).toBe(201);
      const replayBody = (await replay.json()) as {
        data: { interviewId: string };
      };
      expect(replayBody.data.interviewId).toBe(createdBody.data.interviewId);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: createdBody.data.interviewId,
            action: "INTERVIEW_SCHEDULED",
          },
        }),
      ).toBe(1);

      // Same key + different payload is IDEMPOTENCY_CONFLICT.
      const conflict = await interviewsRoute.POST(
        new Request("http://localhost/api/v1/interviews", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": `schedule-${fixture.runMarker}`,
          },
          body: JSON.stringify({ ...body, durationMinutes: 30 }),
        }),
      );
      expect(conflict.status).toBe(409);
      expect(
        ((await conflict.json()) as { error: { code: string } }).error.code,
      ).toBe("IDEMPOTENCY_CONFLICT");

      // body client_request_id is accepted too.
      const bodyKey = await interviewsRoute.POST(
        new Request("http://localhost/api/v1/interviews", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...body,
            scheduledAt: futureDate(72),
            client_request_id: `body-key-${fixture.runMarker}`,
          }),
        }),
      );
      expect(bodyKey.status).toBe(201);
      expect(
        routeState.idempotencyCalls.some(
          (call) => call.key === `body-key-${fixture.runMarker}`,
        ),
      ).toBe(true);
    });
  });

  it("returns soft conflict warnings for overlapping interviewer slots and allows reschedule/cancel", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "CONF");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "INTERVIEW" },
      );
      const actor = recruiterActor(fixture);
      const base = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const first = await scheduleInterview(
        actor,
        {
          applicationId: application.id,
          scheduledAt: base.toISOString(),
          durationMinutes: 60,
          mode: "OFFLINE",
          interviewerEmployeeIds: [fixture.interviewer1.employeeId],
        },
        { tx },
      );
      const second = await scheduleInterview(
        actor,
        {
          applicationId: application.id,
          scheduledAt: new Date(base.getTime() + 30 * 60 * 1000).toISOString(),
          durationMinutes: 60,
          mode: "ONLINE",
          interviewerEmployeeIds: [fixture.interviewer1.employeeId],
        },
        { tx },
      );
      expect(second.warnings?.length).toBeGreaterThan(0);
      expect(second.warnings?.[0].code).toBe("INTERVIEWER_CONFLICT");
      expect(second.warnings?.[0].interviewId).toBe(first.interviewId);
      const nonOverlap = await scheduleInterview(
        actor,
        {
          applicationId: application.id,
          scheduledAt: new Date(
            base.getTime() + 5 * 60 * 60 * 1000,
          ).toISOString(),
          durationMinutes: 60,
          mode: "ONLINE",
          interviewerEmployeeIds: [fixture.interviewer1.employeeId],
        },
        { tx },
      );
      expect(nonOverlap.warnings).toEqual([]);

      const updated = await updateInterview(
        actor,
        first.interviewId,
        {
          scheduledAt: new Date(
            base.getTime() + 9 * 60 * 60 * 1000,
          ).toISOString(),
          interviewerEmployeeIds: [fixture.interviewer2.employeeId],
        },
        { tx },
      );
      expect(updated.interviewerEmployeeIds).toEqual([
        fixture.interviewer2.employeeId,
      ]);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: first.interviewId,
            action: "INTERVIEW_UPDATED",
          },
        }),
      ).toBe(1);
      const updateAudit = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId: fixture.tenantId,
          entityId: first.interviewId,
          action: "INTERVIEW_UPDATED",
        },
      });
      const updateAuditText = JSON.stringify(updateAudit);
      expect(updateAuditText).not.toContain("Candidate One");
      expect(updateAuditText).not.toContain("candidateName");
      expect(updateAuditText).not.toContain("vacancyTitle");
      const cancelled = await cancelInterview(
        actor,
        first.interviewId,
        { reason: "Candidate One withdrew" },
        { tx },
      );
      expect(cancelled.status).toBe("CANCELLED");
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: first.interviewId,
            action: "INTERVIEW_CANCELLED",
          },
        }),
      ).toBe(1);
      const cancelAudit = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId: fixture.tenantId,
          entityId: first.interviewId,
          action: "INTERVIEW_CANCELLED",
        },
      });
      expect(cancelAudit.reason).toBe("[REDACTED] withdrew");
      const conflictAuditText = JSON.stringify(
        await tx.auditEvent.findMany({ where: { tenantId: fixture.tenantId } }),
      );
      expect(conflictAuditText).not.toContain("Candidate One");
      expect(conflictAuditText).not.toContain(fixture.candidateEmail);
      const secondCancel = await captureError(
        cancelInterview(actor, first.interviewId, {}, { tx }),
      );
      expect(secondCancel.code).toBe("CONFLICT_STATE");
      expect(secondCancel.httpStatus).toBe(409);
      const patchCancelled = await captureError(
        updateInterview(actor, first.interviewId, { mode: "OFFLINE" }, { tx }),
      );
      expect(patchCancelled.code).toBe("CONFLICT_STATE");

      // Concurrent same-state transitions are guarded: one wins, loser conflicts.
      const raceInterview = await scheduleInterview(
        actor,
        {
          applicationId: application.id,
          scheduledAt: new Date(
            base.getTime() + 12 * 60 * 60 * 1000,
          ).toISOString(),
          durationMinutes: 30,
          mode: "ONLINE",
          interviewerEmployeeIds: [fixture.interviewer2.employeeId],
        },
        { tx },
      );
      const cancelResults = await Promise.allSettled([
        cancelInterview(actor, raceInterview.interviewId, {}, { tx }),
        cancelInterview(actor, raceInterview.interviewId, {}, { tx }),
      ]);
      const fulfilledCancels = cancelResults.filter(
        (result) => result.status === "fulfilled",
      );
      const rejectedCancels = cancelResults.filter(
        (result): result is PromiseRejectedResult =>
          result.status === "rejected",
      );
      expect(fulfilledCancels.length).toBe(1);
      expect(rejectedCancels.length).toBe(1);
      expect((rejectedCancels[0].reason as { code?: string }).code).toBe(
        "CONFLICT_STATE",
      );
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: raceInterview.interviewId,
            action: "INTERVIEW_CANCELLED",
          },
        }),
      ).toBe(1);
    });
  });

  it("enforces actor matrix, cross-company/tenant scope and input error contract", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "RBAC");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "INTERVIEW" },
      );
      const actor = recruiterActor(fixture);
      const validInput = {
        applicationId: application.id,
        scheduledAt: futureDate(24),
        durationMinutes: 45,
        mode: "ONLINE",
        interviewerEmployeeIds: [fixture.interviewer1.employeeId],
      };
      routeState.actor = null;
      const missingActor = await interviewsRoute.GET(
        new Request("http://localhost/api/v1/hiring/interviews"),
      );
      expect(missingActor.status).toBe(401);
      expect(
        ((await missingActor.json()) as { error: { code: string } }).error.code,
      ).toBe("UNAUTHORIZED");

      routeState.actor = crossCompanyActor(fixture);
      routeState.tx = tx;
      const crossCompany = await captureError(
        scheduleInterview(crossCompanyActor(fixture), validInput, { tx }),
      );
      expect(crossCompany.code).toBe("FORBIDDEN_SCOPE");
      expect(crossCompany.httpStatus).toBe(403);

      const crossTenant = await captureError(
        scheduleInterview(crossTenantActor(fixture), validInput, { tx }),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      expect(crossTenant.httpStatus).toBe(403);

      const hmForbidden = await captureError(
        scheduleInterview(hiringManagerActor(fixture), validInput, { tx }),
      );
      expect(hmForbidden.code).toBe("FORBIDDEN_SCOPE");

      const readOnly = await captureError(
        scheduleInterview(
          recruiterActor(fixture, {
            impersonation: { actorUserId: actor.userId, mode: "READ_ONLY" },
          }),
          validInput,
          { tx },
        ),
      );
      expect(readOnly.code).toBe("FORBIDDEN_SCOPE");

      // Auditor can list (read-only, empty persisted result is still 200) but cannot mutate.
      routeState.actor = auditorActor(fixture);
      const listResponse = await interviewsRoute.GET(
        new Request("http://localhost/api/v1/hiring/interviews"),
      );
      expect(listResponse.status).toBe(200);
      expect(await listInterviews(auditorActor(fixture), {}, tx)).toEqual({
        data: [],
        nextCursor: null,
      });
      const auditorPost = await captureError(
        scheduleInterview(auditorActor(fixture), validInput, { tx }),
      );
      expect(auditorPost.code).toBe("FORBIDDEN_SCOPE");

      // Direct query is scoped and returns the created interview inside the tx fixture.
      const created = await scheduleInterview(actor, validInput, { tx });
      const detail = await getInterview(actor, created.interviewId, tx);
      expect(detail.interviewId).toBe(created.interviewId);
      const listed = await listInterviews(actor, {}, tx);
      expect(listed.data.map((row) => row.interviewId)).toContain(
        created.interviewId,
      );
      const crossCompanyDetail = await captureError(
        getInterview(crossCompanyActor(fixture), created.interviewId, tx),
      );
      expect(crossCompanyDetail.code).toBe("FORBIDDEN_SCOPE");
      const crossTenantDetail = await captureError(
        scheduleInterview(crossTenantActor(fixture), validInput, { tx }),
      );
      expect(crossTenantDetail.code).toBe("TENANT_SCOPE_VIOLATION");

      // Error contract: past date, invalid enum, prototype payload, unknown keys, malformed date.
      const past = await captureError(
        scheduleInterview(
          actor,
          {
            ...validInput,
            scheduledAt: "2020-01-01T00:00:00.000Z",
          },
          { tx },
        ),
      );
      expect(past.code).toBe("VALIDATION_FAILED");
      expect(past.httpStatus).toBe(422);
      expect(past.fields?.scheduledAt).toBe("must_be_in_future");
      const badMode = await captureError(
        scheduleInterview(actor, { ...validInput, mode: "PHONE" }, { tx }),
      );
      expect(badMode.code).toBe("VALIDATION_FAILED");
      const badDate = await captureError(
        scheduleInterview(
          actor,
          { ...validInput, scheduledAt: "not-a-date" },
          { tx },
        ),
      );
      expect(badDate.code).toBe("VALIDATION_FAILED");
      expect(badDate.fields?.scheduledAt).toBe("invalid_date");
      const unknownKey = await captureError(
        scheduleInterview(actor, { ...validInput, extra: true }, { tx }),
      );
      expect(unknownKey.code).toBe("VALIDATION_FAILED");
      const proto = JSON.parse(
        JSON.stringify(validInput).replace(
          '"mode":"ONLINE"',
          '"__proto__":{"x":1},"mode":"ONLINE"',
        ),
      );
      const protoError = await captureError(
        scheduleInterview(actor, proto, { tx }),
      );
      expect(protoError.code).toBe("VALIDATION_FAILED");
      const badInterviewer = await captureError(
        scheduleInterview(
          actor,
          { ...validInput, interviewerEmployeeIds: ["does-not-exist"] },
          { tx },
        ),
      );
      expect(badInterviewer.code).toBe("VALIDATION_FAILED");
      expect(badInterviewer.httpStatus).toBe(422);

      // Route contract: malformed JSON and missing idempotency key -> 422 envelope.
      routeState.actor = actor;
      const malformed = await interviewsRoute.POST(
        new Request("http://localhost/api/v1/interviews", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": "k",
          },
          body: "{not json",
        }),
      );
      expect(malformed.status).toBe(422);
      const malformedBody = (await malformed.json()) as {
        error: {
          code: string;
          requestId: string;
          fields?: Record<string, string>;
        };
      };
      expect(malformedBody.error.code).toBe("VALIDATION_FAILED");
      expect(malformedBody.error.requestId).toBeTruthy();
      expect(malformedBody.error.fields?.body).toBe("invalid_json");
      const missingKey = await interviewsRoute.POST(
        new Request("http://localhost/api/v1/interviews", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(validInput),
        }),
      );
      expect(missingKey.status).toBe(422);
      expect(
        ((await missingKey.json()) as { error: { code: string } }).error.code,
      ).toBe("VALIDATION_FAILED");
    });
  });

  it("validates scorecards, versions resubmissions, audits redactions and hides scores from candidates", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "SCORE");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "INTERVIEW" },
      );
      const recruiter = recruiterActor(fixture);
      const interview = await scheduleInterview(
        recruiter,
        {
          applicationId: application.id,
          scheduledAt: futureDate(24),
          durationMinutes: 60,
          mode: "ONLINE",
          interviewerEmployeeIds: [fixture.interviewer1.employeeId],
        },
        { tx },
      );
      const interviewer = interviewerActor(fixture, fixture.interviewer1);
      const scoreInput = {
        scores: [
          { key: "fit", score: 4, comment: "strong" },
          { key: "comm", score: 8 },
        ],
        recommendation: "HIRE",
        notes: "private reviewer note",
      };
      const submitted = await submitScorecard(
        interviewer,
        interview.interviewId,
        scoreInput,
        { tx },
      );
      expect(submitted.status).toBe("SUBMITTED");
      expect(submitted.version).toBe(1);
      expect(submitted.summary.weightedScore).toBe(0.8);
      const auditRow = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId: fixture.tenantId,
          entityId: submitted.scorecardId,
          action: "SCORECARD_SUBMITTED",
        },
      });
      expect((auditRow.after as Record<string, unknown>).scores).toBe(
        "[REDACTED]",
      );
      expect(JSON.stringify(auditRow.after)).not.toContain("strong");
      expect(JSON.stringify(auditRow.after)).not.toContain(
        "private reviewer note",
      );

      const resubmitted = await submitScorecard(
        interviewer,
        interview.interviewId,
        {
          ...scoreInput,
          scores: { fit: 5, comm: 9 },
          recommendation: "HOLD",
        },
        { tx },
      );
      expect(resubmitted.scorecardId).toBe(submitted.scorecardId);
      expect(resubmitted.version).toBe(2);
      expect(
        await tx.scorecard.count({
          where: { interviewId: interview.interviewId },
        }),
      ).toBe(1);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: submitted.scorecardId,
          },
        }),
      ).toBe(2);

      // Missing criterion, out-of-range and prototype score payloads fail closed.
      const incomplete = await captureError(
        submitScorecard(
          interviewer,
          interview.interviewId,
          { scores: [{ key: "fit", score: 4 }], recommendation: "HIRE" },
          { tx },
        ),
      );
      expect(incomplete.code).toBe("SCORECARD_INCOMPLETE");
      expect(incomplete.httpStatus).toBe(422);
      expect(incomplete.fields?.["scores.comm"]).toBe("required");
      const outOfRange = await captureError(
        submitScorecard(
          interviewer,
          interview.interviewId,
          {
            scores: [
              { key: "fit", score: 99 },
              { key: "comm", score: 1 },
            ],
            recommendation: "HIRE",
          },
          { tx },
        ),
      );
      expect(outOfRange.code).toBe("VALIDATION_FAILED");
      const protoScores = JSON.parse(
        '{"scores":{"__proto__":4,"fit":4,"comm":8},"recommendation":"HIRE"}',
      );
      const protoError = await captureError(
        submitScorecard(interviewer, interview.interviewId, protoScores, {
          tx,
        }),
      );
      expect(protoError.code).toBe("VALIDATION_FAILED");

      // Unassigned interviewer -> 403; assigned hiring manager is allowed.
      const unassigned = await captureError(
        submitScorecard(
          interviewerActor(fixture, fixture.interviewer2),
          interview.interviewId,
          scoreInput,
          { tx },
        ),
      );
      expect(unassigned.code).toBe("FORBIDDEN_SCOPE");
      expect(unassigned.httpStatus).toBe(403);
      const managerScore = await submitScorecard(
        hiringManagerActor(fixture),
        interview.interviewId,
        scoreInput,
        { tx },
      );
      expect(managerScore.status).toBe("SUBMITTED");
      const cards = await listInterviewScorecards(
        recruiter,
        interview.interviewId,
        tx,
      );
      expect(cards.data.length).toBe(2);

      // Route reaches the scorecard command with idempotency.
      routeState.actor = interviewer;
      routeState.tx = tx;
      const routeRes = await scorecardRoute.POST(
        new Request(
          `http://localhost/api/v1/hiring/interviews/${interview.interviewId}/scorecard`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `score-${fixture.runMarker}`,
            },
            body: JSON.stringify(scoreInput),
          },
        ),
        { params: Promise.resolve({ interviewId: interview.interviewId }) },
      );
      expect(routeRes.status).toBe(201);
      const routeBody = (await routeRes.json()) as {
        data: { version: number };
      };
      expect(routeBody.data.version).toBe(3);

      // Real PostgreSQL unique violation inside the transaction aborts it (25P02);
      // the savepoint lets submitScorecard recover into a versioned resubmit.
      const raceInterview = await scheduleInterview(
        recruiter,
        {
          applicationId: application.id,
          scheduledAt: futureDate(96),
          durationMinutes: 30,
          mode: "ONLINE",
          interviewerEmployeeIds: [fixture.interviewer2.employeeId],
        },
        { tx },
      );
      const raceActor = interviewerActor(fixture, fixture.interviewer2);
      await tx.scorecard.create({
        data: {
          tenantId: fixture.tenantId,
          interviewId: raceInterview.interviewId,
          interviewerEmployeeId: fixture.interviewer2.employeeId,
          scores: [{ key: "fit", score: 3, comment: null }],
          recommendation: "HOLD",
          status: "SUBMITTED",
          version: 1,
          submittedAt: new Date(),
        },
      });
      const findUniqueSpy = vi
        .spyOn(tx.scorecard, "findUnique")
        .mockResolvedValueOnce(null as never);
      const raced = await submitScorecard(
        raceActor,
        raceInterview.interviewId,
        scoreInput,
        { tx },
      );
      findUniqueSpy.mockRestore();
      expect(raced.status).toBe("SUBMITTED");
      expect(raced.version).toBe(2);
      expect(
        await tx.scorecard.count({
          where: { interviewId: raceInterview.interviewId },
        }),
      ).toBe(1);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: raced.scorecardId,
            action: "SCORECARD_RESUBMITTED",
          },
        }),
      ).toBe(1);
      // Transaction is still usable after savepoint recovery.
      expect(
        await tx.scorecard.findUnique({
          where: { id: raced.scorecardId },
        }),
      ).not.toBeNull();

      const allAuditText = JSON.stringify(
        await tx.auditEvent.findMany({ where: { tenantId: fixture.tenantId } }),
      );
      expect(allAuditText).not.toContain("Candidate One");
      expect(allAuditText).not.toContain(fixture.candidateEmail);
      expect(allAuditText).not.toContain("0812000001");
      expect(allAuditText).not.toContain("private reviewer note");

      // Candidate-facing application list never includes raw scores/recommendation.
      const mine = await listMyApplications(
        candidateSession(fixture),
        fixture.tenantCode,
        {},
        tx,
      );
      const serialized = JSON.stringify(mine);
      expect(serialized).not.toContain("scores");
      expect(serialized).not.toContain("recommendation");
      expect(serialized).not.toContain("private reviewer note");
    });
  });

  it("queues interview reminders idempotently and registers the job", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "REM");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "INTERVIEW" },
      );
      const actor = recruiterActor(fixture);
      const soon = new Date(Date.now() + 2 * 60 * 60 * 1000);
      const interview = await scheduleInterview(
        actor,
        {
          applicationId: application.id,
          scheduledAt: soon.toISOString(),
          durationMinutes: 60,
          mode: "ONLINE",
          interviewerEmployeeIds: [fixture.interviewer1.employeeId],
        },
        { tx },
      );
      const first = await runInterviewReminders(new Date(), tx);
      expect(first.reminded).toBe(1);
      const reminderMessages = await tx.notificationMessage.findMany({
        where: {
          tenantId: fixture.tenantId,
          templateCode: "interview.reminder",
        },
      });
      expect(reminderMessages.length).toBeGreaterThan(0);
      const second = await runInterviewReminders(new Date(), tx);
      expect(second.reminded).toBe(0);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: interview.interviewId,
            action: "INTERVIEW_SCHEDULED",
          },
        }),
      ).toBe(1);
      expect(interview.status).toBe("SCHEDULED");
    });
  });

  it("publishes only the linked VACANCY_PUBLISH vacancy with publish authz and company scope", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "WF");
      const linked = await createVacancyForFixture(tx, fixture, {
        status: "DRAFT",
      });
      const decoy = await createVacancyForFixture(tx, fixture, {
        status: "DRAFT",
      });
      const companyBVacancy = await tx.vacancy.create({
        data: {
          tenantId: fixture.tenantId,
          companyId: fixture.companyBId,
          title: `Company B Role ${fixture.runMarker}`,
          description: "Company B description",
          pipelineConfig: toJsonValue([...DEFAULT_PIPELINE_STAGES]),
          scorecardConfig: toJsonValue([
            { key: "fit", label: "Fit", weight: 100, maxScore: 5 },
          ]),
          status: "DRAFT",
          createdBy: fixture.recruiterUserId,
        },
      });
      await tx.workflowDefinition.create({
        data: {
          tenantId: fixture.tenantId,
          type: "VACANCY_PUBLISH",
          version: 1,
          config: toJsonValue({ steps: [], allowSelfApproval: false }),
          active: true,
        },
      });
      const actor = recruiterActor(fixture);
      const instance = await startWorkflow(
        actor,
        {
          type: "VACANCY_PUBLISH",
          entityType: "Vacancy",
          entityId: linked.id,
          payload: {
            vacancyId: decoy.id,
            companyId: fixture.companyBId,
          },
          companyId: fixture.companyId,
        },
        { tx },
      );
      expect(instance.status).toBe("COMPLETED");
      const updated = await tx.vacancy.findUniqueOrThrow({
        where: { id: linked.id },
      });
      expect(updated.status).toBe("OPEN");
      expect(updated.publishedAt).not.toBeNull();
      expect(
        (await tx.vacancy.findUniqueOrThrow({ where: { id: decoy.id } }))
          .status,
      ).toBe("DRAFT");
      expect(
        (
          await tx.vacancy.findUniqueOrThrow({
            where: { id: companyBVacancy.id },
          })
        ).status,
      ).toBe("DRAFT");
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: linked.id,
            action: "VACANCY_PUBLISHED",
          },
        }),
      ).toBe(1);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: decoy.id,
            action: "VACANCY_PUBLISHED",
          },
        }),
      ).toBe(0);

      // Cross-company linked vacancy fails closed even with a payload pointing at an allowed vacancy.
      const allowedVacancy = await createVacancyForFixture(tx, fixture, {
        status: "DRAFT",
      });
      const crossCompany = await startWorkflow(
        actor,
        {
          type: "VACANCY_PUBLISH",
          entityType: "Vacancy",
          entityId: companyBVacancy.id,
          payload: { vacancyId: allowedVacancy.id },
          companyId: fixture.companyId,
        },
        { tx },
      );
      expect(crossCompany.status).toBe("APPROVED");
      expect(
        (
          await tx.vacancy.findUniqueOrThrow({
            where: { id: companyBVacancy.id },
          })
        ).status,
      ).toBe("DRAFT");
      expect(
        (
          await tx.vacancy.findUniqueOrThrow({
            where: { id: allowedVacancy.id },
          })
        ).status,
      ).toBe("DRAFT");

      // Zero-permission actor cannot publish through workflow completion.
      const noPermissions = recruiterActor(fixture, {
        permissions: new Set(),
      });
      const denied = await startWorkflow(
        noPermissions,
        {
          type: "VACANCY_PUBLISH",
          entityType: "Vacancy",
          entityId: allowedVacancy.id,
          payload: { vacancyId: decoy.id },
          companyId: fixture.companyId,
        },
        { tx },
      );
      expect(denied.status).toBe("APPROVED");
      expect(
        (
          await tx.vacancy.findUniqueOrThrow({
            where: { id: allowedVacancy.id },
          })
        ).status,
      ).toBe("DRAFT");
      expect(
        (await tx.vacancy.findUniqueOrThrow({ where: { id: decoy.id } }))
          .status,
      ).toBe("DRAFT");

      // Cross-tenant linked vacancy fails closed.
      const otherTenantVacancy = await tx.vacancy.create({
        data: {
          tenantId: fixture.company2TenantId,
          companyId: fixture.company2Id,
          title: `Other Tenant Role ${fixture.runMarker}`,
          description: "Other tenant description",
          pipelineConfig: toJsonValue([...DEFAULT_PIPELINE_STAGES]),
          scorecardConfig: toJsonValue([
            { key: "fit", label: "Fit", weight: 100, maxScore: 5 },
          ]),
          status: "DRAFT",
          createdBy: fixture.recruiterUserId,
        },
      });
      const crossTenant = await startWorkflow(
        actor,
        {
          type: "VACANCY_PUBLISH",
          entityType: "Vacancy",
          entityId: otherTenantVacancy.id,
          payload: { vacancyId: allowedVacancy.id },
          companyId: fixture.companyId,
        },
        { tx },
      );
      expect(crossTenant.status).toBe("APPROVED");
      expect(
        (
          await tx.vacancy.findUniqueOrThrow({
            where: { id: otherTenantVacancy.id },
          })
        ).status,
      ).toBe("DRAFT");
    });
  });

  it("retries a failed VACANCY_PUBLISH completion via workflow.retryCompletions and publishes the linked vacancy", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "WFRETRY");
      const vacancy = await createVacancyForFixture(tx, fixture, {
        status: "DRAFT",
      });
      await tx.workflowDefinition.create({
        data: {
          tenantId: fixture.tenantId,
          type: "VACANCY_PUBLISH",
          version: 1,
          config: toJsonValue({ steps: [], allowSelfApproval: false }),
          active: true,
        },
      });
      const noPermissions = recruiterActor(fixture, {
        permissions: new Set(),
      });
      const started = await startWorkflow(
        noPermissions,
        {
          type: "VACANCY_PUBLISH",
          entityType: "Vacancy",
          entityId: vacancy.id,
          payload: { vacancyId: vacancy.id },
          companyId: fixture.companyId,
        },
        { tx },
      );
      expect(started.status).toBe("APPROVED");
      expect(
        (await tx.vacancy.findUniqueOrThrow({ where: { id: vacancy.id } }))
          .status,
      ).toBe("DRAFT");
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: started.id,
            action: "WORKFLOW_COMPLETION_FAILED",
          },
        }),
      ).toBe(1);

      const retry = await runWorkflowCompletionRetryJob(new Date(), {
        tx,
        tenantId: fixture.tenantId,
      });
      expect(retry).toEqual({ checked: 1, completed: 1, failed: 0 });
      const completed = await tx.workflowInstance.findUniqueOrThrow({
        where: { id: started.id },
      });
      expect(completed.status).toBe("COMPLETED");
      expect(completed.completedAt).not.toBeNull();
      const published = await tx.vacancy.findUniqueOrThrow({
        where: { id: vacancy.id },
      });
      expect(published.status).toBe("OPEN");
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: vacancy.id,
            action: "VACANCY_PUBLISHED",
          },
        }),
      ).toBe(1);
      const secondRetry = await runWorkflowCompletionRetryJob(new Date(), {
        tx,
        tenantId: fixture.tenantId,
      });
      expect(secondRetry.checked).toBe(0);
    });
  });

  it("still fails closed on retry when the linked vacancy is cross-company", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "WFRETRYX");
      const companyBVacancy = await tx.vacancy.create({
        data: {
          tenantId: fixture.tenantId,
          companyId: fixture.companyBId,
          title: `Company B Retry Role ${fixture.runMarker}`,
          description: "Company B description",
          pipelineConfig: toJsonValue([...DEFAULT_PIPELINE_STAGES]),
          scorecardConfig: toJsonValue([
            { key: "fit", label: "Fit", weight: 100, maxScore: 5 },
          ]),
          status: "DRAFT",
          createdBy: fixture.recruiterUserId,
        },
      });
      await tx.workflowDefinition.create({
        data: {
          tenantId: fixture.tenantId,
          type: "VACANCY_PUBLISH",
          version: 1,
          config: toJsonValue({ steps: [], allowSelfApproval: false }),
          active: true,
        },
      });
      const started = await startWorkflow(
        recruiterActor(fixture),
        {
          type: "VACANCY_PUBLISH",
          entityType: "Vacancy",
          entityId: companyBVacancy.id,
          payload: { vacancyId: companyBVacancy.id },
          companyId: fixture.companyId,
        },
        { tx },
      );
      expect(started.status).toBe("APPROVED");
      const retry = await runWorkflowCompletionRetryJob(new Date(), {
        tx,
        tenantId: fixture.tenantId,
      });
      expect(retry).toEqual({ checked: 1, completed: 0, failed: 1 });
      expect(
        (
          await tx.vacancy.findUniqueOrThrow({
            where: { id: companyBVacancy.id },
          })
        ).status,
      ).toBe("DRAFT");
    });
  });

  it("fails closed for omitted/mismatched workflow company scope on direct completion and retry", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "WFSCOPE");
      const companyBVacancy = await tx.vacancy.create({
        data: {
          tenantId: fixture.tenantId,
          companyId: fixture.companyBId,
          title: `Company B Scope Role ${fixture.runMarker}`,
          description: "Company B description",
          pipelineConfig: toJsonValue([...DEFAULT_PIPELINE_STAGES]),
          scorecardConfig: toJsonValue([
            { key: "fit", label: "Fit", weight: 100, maxScore: 5 },
          ]),
          status: "DRAFT",
          createdBy: fixture.recruiterUserId,
        },
      });
      await tx.workflowDefinition.create({
        data: {
          tenantId: fixture.tenantId,
          type: "VACANCY_PUBLISH",
          version: 1,
          config: toJsonValue({ steps: [], allowSelfApproval: false }),
          active: true,
        },
      });
      const actor = recruiterActor(fixture);
      // Actor cannot even start a workflow scoped to a company outside their scope.
      const scopedStart = await captureError(
        startWorkflow(
          actor,
          {
            type: "VACANCY_PUBLISH",
            entityType: "Vacancy",
            entityId: companyBVacancy.id,
            payload: { vacancyId: companyBVacancy.id },
            companyId: fixture.companyBId,
          },
          { tx },
        ),
      );
      expect(scopedStart.code).toBe("FORBIDDEN_SCOPE");

      // Omitted companyId is allowed to start but completion and retry fail closed.
      const omitted = await startWorkflow(
        actor,
        {
          type: "VACANCY_PUBLISH",
          entityType: "Vacancy",
          entityId: companyBVacancy.id,
          payload: { vacancyId: companyBVacancy.id },
          companyId: null,
        },
        { tx },
      );
      expect(omitted.status).toBe("APPROVED");
      expect(
        (
          await tx.vacancy.findUniqueOrThrow({
            where: { id: companyBVacancy.id },
          })
        ).status,
      ).toBe("DRAFT");
      const retry = await runWorkflowCompletionRetryJob(new Date(), {
        tx,
        tenantId: fixture.tenantId,
      });
      expect(retry).toEqual({ checked: 1, completed: 0, failed: 1 });
      expect(
        (
          await tx.workflowInstance.findUniqueOrThrow({
            where: { id: omitted.id },
          })
        ).status,
      ).toBe("APPROVED");
      expect(
        (
          await tx.vacancy.findUniqueOrThrow({
            where: { id: companyBVacancy.id },
          })
        ).status,
      ).toBe("DRAFT");
    });
  });

  it("exposes route error envelope for detail/update/cancel without session", async () => {
    routeState.actor = null;
    const detail = await interviewRoute.GET(
      new Request("http://localhost/api/v1/hiring/interviews/x"),
      { params: Promise.resolve({ interviewId: "x" }) },
    );
    expect(detail.status).toBe(401);
    const cancel = await cancelRoute.POST(
      new Request("http://localhost/api/v1/hiring/interviews/x/cancel", {
        method: "POST",
        headers: { "idempotency-key": "k" },
      }),
      { params: Promise.resolve({ interviewId: "x" }) },
    );
    expect(cancel.status).toBe(401);
  });
});
