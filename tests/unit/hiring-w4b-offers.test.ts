import "dotenv/config";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ulid } from "ulid";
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
import * as offersRoute from "@/app/api/v1/hiring/offers/route";
import * as offerRoute from "@/app/api/v1/hiring/offers/[offerId]/route";
import * as sendOfferRoute from "@/app/api/v1/hiring/offers/[offerId]/send/route";
import * as templatesRoute from "@/app/api/v1/hiring/offer-templates/route";
import * as templateRoute from "@/app/api/v1/hiring/offer-templates/[templateId]/route";
import * as convertRoute from "@/app/api/v1/hiring/applications/[applicationId]/convert/route";
import * as respondRoute from "@/app/api/v1/public/[tenantCode]/offers/[offerId]/respond/route";
import * as aliasConvertRoute from "@/app/api/v1/applications/[applicationId]/convert/route";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { resetRateLimitStore } from "@/lib/hiring/rate-limit";
import {
  createOffer,
  expireOffers,
  respondOffer,
  sendOffer,
} from "@/lib/hiring/offers";
import { getOffer, listOffers } from "@/lib/hiring/offer-queries";
import {
  getOfferTemplate,
  listOfferTemplates,
  updateOfferTemplate,
} from "@/lib/hiring/offer-templates";
import { convertApplication } from "@/lib/hiring/convert";
import { closeVacancy } from "@/lib/hiring/vacancies";
import { getStorage } from "@/lib/documents/storage";
import {
  assertSeededBaselineUnchanged,
  captureError,
  captureSeededBaseline,
  candidateSession,
  createApplicationForFixture,
  createFixture,
  createOfferTemplateForFixture,
  createVacancyForFixture,
  crossCompanyActor,
  crossTenantActor,
  auditorActor,
  recruiterActor,
  withRollback,
  type SeededBaseline,
  type W4BFixture,
} from "./hiring-w4b-helpers";

const routeState = vi.hoisted(() => ({
  actor: null as unknown,
  session: null as unknown,
  tx: null as unknown,
  idempotencyCalls: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => routeState.actor,
}));
vi.mock("@/lib/hiring/portal-session", () => ({
  requirePortalCandidateSession: async () => routeState.session,
}));
vi.mock("@/lib/hiring/vacancy-queries", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/hiring/vacancy-queries")>();
  const { getPlatformPrisma: getDb } = await import("@/lib/platform/db");
  const { domainError: domainErr } = await import("@/lib/platform/errors");
  return {
    ...actual,
    resolvePublicTenant: async (
      tenantCode: string,
      tx?: Prisma.TransactionClient,
    ) => {
      const db =
        tx ?? (routeState.tx as Prisma.TransactionClient | null) ?? getDb();
      const code = typeof tenantCode === "string" ? tenantCode.trim() : "";
      const tenant = await db.tenant.findUnique({
        where: { code },
        select: {
          id: true,
          code: true,
          name: true,
          defaultTimezone: true,
          status: true,
        },
      });
      if (!tenant || tenant.status !== "ACTIVE") {
        throw domainErr("NOT_FOUND");
      }
      return {
        id: tenant.id,
        code: tenant.code,
        name: tenant.name,
        defaultTimezone: tenant.defaultTimezone,
      };
    },
  };
});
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
const uploadDir = mkdtempSync(path.join(tmpdir(), "hiring-w4b-"));
process.env.UPLOAD_DIR = uploadDir;
const prisma = getPlatformPrisma();
let seededBaseline: SeededBaseline;

beforeAll(async () => {
  seededBaseline = await captureSeededBaseline();
});
afterEach(() => {
  routeState.actor = null;
  routeState.session = null;
  routeState.tx = null;
  routeState.idempotencyCalls.length = 0;
  resetRateLimitStore();
});
afterAll(async () => {
  await assertSeededBaselineUnchanged(seededBaseline);
  rmSync(uploadDir, { recursive: true, force: true });
  await prisma.$disconnect();
});

async function seedCandidateDocument(
  tx: Prisma.TransactionClient,
  fixture: W4BFixture,
  typeCode: string,
  title: string,
  fileName = `${typeCode}.pdf`,
) {
  const docType = await tx.documentType.upsert({
    where: { tenantId_code: { tenantId: fixture.tenantId, code: typeCode } },
    update: { active: true },
    create: {
      tenantId: fixture.tenantId,
      code: typeCode,
      name: typeCode,
      sensitive: false,
      active: true,
    },
  });
  const document = await tx.document.create({
    data: {
      tenantId: fixture.tenantId,
      companyId: fixture.companyId,
      documentTypeId: docType.id,
      entityType: "Candidate",
      entityId: fixture.candidateId,
      title,
      createdBy: fixture.candidateUserId,
    },
  });
  const version = await tx.documentVersion.create({
    data: {
      tenantId: fixture.tenantId,
      documentId: document.id,
      versionNumber: 1,
      storageKey: `tenants/${fixture.tenantId}/documents/${document.id}/v1-${fileName}`,
      fileName,
      mimeType: "application/pdf",
      sizeBytes: 12,
      checksumSha256: "checksum",
      status: "CURRENT",
      uploadedBy: fixture.candidateUserId,
    },
  });
  await tx.document.update({
    where: { id: document.id },
    data: { currentVersionId: version.id },
  });
  return document;
}

describe("W4.B offer templates, offers, send/respond, expiry and conversion", () => {
  it("manages offer templates through routes with idempotency and audits", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "TPL");
      const actor = recruiterActor(fixture);
      routeState.actor = actor;
      routeState.tx = tx;
      const created = await templatesRoute.POST(
        new Request("http://localhost/api/v1/hiring/offer-templates", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": `tpl-${fixture.runMarker}`,
          },
          body: JSON.stringify({
            name: "Standard",
            bodyTemplate: "Hello {{candidate_name}} for {{position}}.",
          }),
        }),
      );
      expect(created.status).toBe(201);
      const createdBody = (await created.json()) as {
        data: { templateId: string; active: boolean };
      };
      expect(createdBody.data.active).toBe(true);
      const replay = await templatesRoute.POST(
        new Request("http://localhost/api/v1/hiring/offer-templates", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": `tpl-${fixture.runMarker}`,
          },
          body: JSON.stringify({
            name: "Standard",
            bodyTemplate: "Hello {{candidate_name}} for {{position}}.",
          }),
        }),
      );
      expect(replay.status).toBe(201);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: createdBody.data.templateId,
            action: "OFFER_TEMPLATE_CREATED",
          },
        }),
      ).toBe(1);

      const patched = await templateRoute.PATCH(
        new Request(
          `http://localhost/api/v1/hiring/offer-templates/${createdBody.data.templateId}`,
          {
            method: "PATCH",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `tpl-upd-${fixture.runMarker}`,
            },
            body: JSON.stringify({ name: "Standard v2", active: false }),
          },
        ),
        {
          params: Promise.resolve({ templateId: createdBody.data.templateId }),
        },
      );
      expect(patched.status).toBe(200);
      const detail = await getOfferTemplate(
        actor,
        createdBody.data.templateId,
        tx,
      );
      expect(detail.name).toBe("Standard v2");
      expect(detail.active).toBe(false);
      const listed = await listOfferTemplates(actor, { active: "false" }, tx);
      expect(listed.data.map((row) => row.templateId)).toContain(
        createdBody.data.templateId,
      );
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: createdBody.data.templateId,
            action: "OFFER_TEMPLATE_UPDATED",
          },
        }),
      ).toBe(1);

      const crossTenant = await captureError(
        updateOfferTemplate(
          crossTenantActor(fixture),
          createdBody.data.templateId,
          { name: "Nope" },
          { tx },
        ),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      const missing = await captureError(
        getOfferTemplate(actor, "missing-template", tx),
      );
      expect(missing.code).toBe("NOT_FOUND");
    });
  });

  it("creates offers with masked salary, renders OFFER_LETTER, lists/detail masked and audits redacted", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "OFFER");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "OFFER" },
      );
      const template = await createOfferTemplateForFixture(tx, fixture);
      const actor = recruiterActor(fixture);
      routeState.actor = actor;
      routeState.tx = tx;
      const created = await offersRoute.POST(
        new Request("http://localhost/api/v1/hiring/offers", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": `offer-${fixture.runMarker}`,
          },
          body: JSON.stringify({
            applicationId: application.id,
            templateId: template.id,
            proposedStartDate: "2026-07-01",
            offeredSalary: "5000000.50",
            fields: { salary: 5000000.5, custom_note: "welcome" },
            status: "READY_TO_SEND",
          }),
        }),
      );
      expect(created.status).toBe(201);
      const createdBody = (await created.json()) as {
        data: {
          offerId: string;
          offeredSalary: string | null;
          maskedFields?: string[];
          documentId: string | null;
          fields: Record<string, unknown>;
          proposedStartDate: string;
          expiryDate: string | null;
        };
      };
      expect(createdBody.data.offeredSalary).toBeNull();
      expect(createdBody.data.maskedFields).toContain("offeredSalary");
      expect(createdBody.data.maskedFields).toContain("fields.salary");
      expect(createdBody.data.fields.salary).toBeNull();
      expect(createdBody.data.proposedStartDate).toBe("2026-07-01");
      expect(createdBody.data.expiryDate).not.toBeNull();
      expect(createdBody.data.documentId).toBeTruthy();
      const document = await tx.document.findFirstOrThrow({
        where: { id: createdBody.data.documentId ?? "" },
        include: { documentType: true, currentVersion: true },
      });
      expect(document.documentType.code).toBe("OFFER_LETTER");
      expect(document.entityType).toBe("Offer");
      const bytes = await getStorage().get(
        document.currentVersion?.storageKey ?? "",
      );
      const rendered = bytes.toString("utf8");
      expect(rendered).toContain("Candidate One");
      expect(rendered).toContain("2026-07-01");
      expect(rendered).toContain("5000000.50");

      const auditRow = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId: fixture.tenantId,
          entityId: createdBody.data.offerId,
          action: "OFFER_CREATED",
        },
      });
      expect((auditRow.after as Record<string, unknown>).offeredSalary).toBe(
        "[REDACTED]",
      );
      expect(JSON.stringify(auditRow.after)).not.toContain("5000000");
      const documentAudit = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId: fixture.tenantId,
          entityId: createdBody.data.documentId ?? "",
          action: "DOCUMENT_GENERATED",
        },
      });
      const documentAuditAfter = documentAudit.after as Record<string, unknown>;
      expect(documentAuditAfter.title).toBeUndefined();
      expect(documentAuditAfter.fileName).toBeUndefined();
      expect(documentAuditAfter.storageKey).toBeUndefined();
      const offerAuditText = JSON.stringify(
        await tx.auditEvent.findMany({ where: { tenantId: fixture.tenantId } }),
      );
      expect(offerAuditText).not.toContain("Candidate One");
      expect(offerAuditText).not.toContain(fixture.candidateEmail);
      expect(offerAuditText).not.toContain("0812000001");
      expect(offerAuditText).not.toContain("Offer letter -");

      // Salary-visible actor sees the amount; auditor gets masked values + maskedFields.
      const salaryActor = recruiterActor(fixture, {
        permissions: new Set([
          ...recruiterActor(fixture).permissions,
          "hris.salary.view",
        ]),
      });
      const visible = await getOffer(salaryActor, createdBody.data.offerId, tx);
      expect(visible.offeredSalary).toBe("5000000.50");
      expect(visible.fields?.salary).toBe(5000000.5);
      const auditorView = await getOffer(
        auditorActor(fixture),
        createdBody.data.offerId,
        tx,
      );
      expect(auditorView.offeredSalary).toBeNull();
      expect(auditorView.maskedFields).toContain("offeredSalary");
      const listed = await listOffers(auditorActor(fixture), {}, tx);
      expect(listed.data.map((row) => row.offerId)).toContain(
        createdBody.data.offerId,
      );
      expect(listed.data[0].offeredSalary).toBeNull();
      const crossCompanyDetail = await captureError(
        getOffer(crossCompanyActor(fixture), createdBody.data.offerId, tx),
      );
      expect(crossCompanyDetail.code).toBe("FORBIDDEN_SCOPE");

      // Route detail endpoint reachable and uses error envelope for unknown id.
      routeState.actor = auditorActor(fixture);
      const detailRoute = await offerRoute.GET(
        new Request(
          `http://localhost/api/v1/hiring/offers/${createdBody.data.offerId}`,
        ),
        { params: Promise.resolve({ offerId: createdBody.data.offerId }) },
      );
      expect(detailRoute.status).toBe(404);
    });
  });

  it("validates offer inputs, template lookup, stage state and send channel rules", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "OERR");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "OFFER" },
      );
      const template = await createOfferTemplateForFixture(tx, fixture);
      const actor = recruiterActor(fixture);
      const base = {
        applicationId: application.id,
        templateId: template.id,
        proposedStartDate: "2026-07-01",
        offeredSalary: "5000000",
        status: "READY_TO_SEND",
      };
      for (const badSalary of [
        -1,
        "-5",
        "10.123",
        "99999999999999999",
        "abc",
      ]) {
        const error = await captureError(
          createOffer(actor, { ...base, offeredSalary: badSalary }, { tx }),
        );
        expect(error.code).toBe("VALIDATION_FAILED");
        expect(error.httpStatus).toBe(422);
        expect(error.fields?.offeredSalary).toBeDefined();
      }
      const badStatus = await captureError(
        createOffer(actor, { ...base, status: "SENT" }, { tx }),
      );
      expect(badStatus.code).toBe("VALIDATION_FAILED");
      const proto = JSON.parse(
        JSON.stringify(base).replace(
          '"offeredSalary":"5000000"',
          '"__proto__":{"x":1},"offeredSalary":"5000000"',
        ),
      );
      const protoError = await captureError(createOffer(actor, proto, { tx }));
      expect(protoError.code).toBe("VALIDATION_FAILED");
      const missingTemplate = await captureError(
        createOffer(actor, { ...base, templateId: "missing-template" }, { tx }),
      );
      expect(missingTemplate.code).toBe("TEMPLATE_NOT_FOUND");
      expect(missingTemplate.httpStatus).toBe(404);
      const inactiveTemplate = await createOfferTemplateForFixture(
        tx,
        fixture,
        {
          active: false,
        },
      );
      const inactive = await captureError(
        createOffer(
          actor,
          { ...base, templateId: inactiveTemplate.id },
          { tx },
        ),
      );
      expect(inactive.code).toBe("TEMPLATE_NOT_FOUND");

      const wrongStageApplication = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "SCREENING", candidateId: fixture.candidate2Id },
      );
      const wrongStage = await captureError(
        createOffer(
          actor,
          { ...base, applicationId: wrongStageApplication.id },
          { tx },
        ),
      );
      expect(wrongStage.code).toBe("CONFLICT_STATE");
      expect(wrongStage.httpStatus).toBe(409);

      const crossCompany = await captureError(
        createOffer(crossCompanyActor(fixture), base, { tx }),
      );
      expect(crossCompany.code).toBe("FORBIDDEN_SCOPE");
      const crossTenant = await captureError(
        createOffer(crossTenantActor(fixture), base, { tx }),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");

      const draft = await createOffer(
        actor,
        { ...base, status: "DRAFT" },
        { tx },
      );
      const sendDraft = await captureError(
        sendOffer(actor, draft.offerId, { deliveryChannel: "PORTAL" }, { tx }),
      );
      expect(sendDraft.code).toBe("CONFLICT_STATE");
      const whatsapp = await captureError(
        sendOffer(
          actor,
          draft.offerId,
          { deliveryChannel: "WHATSAPP" },
          { tx },
        ),
      );
      expect(whatsapp.code).toBe("CHANNEL_DISABLED");
      expect(whatsapp.httpStatus).toBe(422);

      routeState.actor = actor;
      routeState.tx = tx;
      const badChannelRoute = await sendOfferRoute.POST(
        new Request(
          `http://localhost/api/v1/hiring/offers/${draft.offerId}/send`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `send-bad-${fixture.runMarker}`,
            },
            body: JSON.stringify({ deliveryChannel: "SMS" }),
          },
        ),
        { params: Promise.resolve({ offerId: draft.offerId }) },
      );
      expect(badChannelRoute.status).toBe(422);
      expect(
        ((await badChannelRoute.json()) as { error: { code: string } }).error
          .code,
      ).toBe("VALIDATION_FAILED");
    });
  });

  it("sends offers, responds once through the public route, audits and enqueues candidate.hired", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "SEND");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "OFFER" },
      );
      const template = await createOfferTemplateForFixture(tx, fixture);
      const actor = recruiterActor(fixture);
      const offer = await createOffer(
        actor,
        {
          applicationId: application.id,
          templateId: template.id,
          proposedStartDate: "2026-07-01",
          offeredSalary: "7000000",
          status: "READY_TO_SEND",
        },
        { tx },
      );
      routeState.actor = actor;
      routeState.tx = tx;
      const sendRes = await offersRoute.POST(
        new Request("http://localhost/api/v1/hiring/offers", {
          method: "POST",
          headers: { "idempotency-key": "unused" },
          body: "{}",
        }),
      );
      expect(sendRes.status).toBe(422);
      const sent = await sendOfferRoute.POST(
        new Request(
          `http://localhost/api/v1/hiring/offers/${offer.offerId}/send`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `send-${fixture.runMarker}`,
            },
            body: JSON.stringify({ deliveryChannel: "EMAIL" }),
          },
        ),
        { params: Promise.resolve({ offerId: offer.offerId }) },
      );
      expect(sent.status).toBe(200);
      const sentBody = (await sent.json()) as {
        data: { status: string; deliveryChannel: string; sentAt: string };
      };
      expect(sentBody.data.status).toBe("SENT");
      expect(sentBody.data.deliveryChannel).toBe("EMAIL");
      expect(sentBody.data.sentAt).toBeTruthy();
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: offer.offerId,
            action: "OFFER_SENT",
          },
        }),
      ).toBe(1);
      const offerMessages = await tx.notificationMessage.findMany({
        where: { tenantId: fixture.tenantId, templateCode: "offer.sent" },
      });
      expect(
        offerMessages.some(
          (m) => m.channel === "IN_APP" && m.userId === fixture.candidateUserId,
        ),
      ).toBe(true);
      expect(
        offerMessages.some(
          (m) => m.channel === "EMAIL" && m.userId === fixture.candidateUserId,
        ),
      ).toBe(true);

      const secondSend = await captureError(
        sendOffer(actor, offer.offerId, { deliveryChannel: "PORTAL" }, { tx }),
      );
      expect(secondSend.code).toBe("CONFLICT_STATE");

      // Concurrent send guard: one wins, the loser gets CONFLICT_STATE, one audit/message set.
      const application2 = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "OFFER", candidateId: fixture.candidate2Id },
      );
      const offer2 = await createOffer(
        actor,
        {
          applicationId: application2.id,
          templateId: template.id,
          proposedStartDate: "2026-07-01",
          offeredSalary: "7000000",
          status: "READY_TO_SEND",
        },
        { tx },
      );
      const sendResults = await Promise.allSettled([
        sendOffer(actor, offer2.offerId, { deliveryChannel: "PORTAL" }, { tx }),
        sendOffer(actor, offer2.offerId, { deliveryChannel: "PORTAL" }, { tx }),
      ]);
      const fulfilledSends = sendResults.filter(
        (result) => result.status === "fulfilled",
      );
      const rejectedSends = sendResults.filter(
        (result): result is PromiseRejectedResult =>
          result.status === "rejected",
      );
      expect(fulfilledSends.length).toBe(1);
      expect(rejectedSends.length).toBe(1);
      expect((rejectedSends[0].reason as { code?: string }).code).toBe(
        "CONFLICT_STATE",
      );
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: offer2.offerId,
            action: "OFFER_SENT",
          },
        }),
      ).toBe(1);
      expect(
        await tx.notificationMessage.count({
          where: {
            tenantId: fixture.tenantId,
            templateCode: "offer.sent",
            payload: { path: ["offer_id"], equals: offer2.offerId },
          },
        }),
      ).toBe(1);

      // Candidate two cannot respond to candidate one's offer.
      routeState.session = candidateSession(fixture, "two");
      const wrongCandidate = await respondRoute.POST(
        new Request(
          `http://localhost/api/v1/public/${fixture.tenantCode}/offers/${offer.offerId}/respond`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `resp2-${fixture.runMarker}`,
            },
            body: JSON.stringify({ response: "ACCEPTED" }),
          },
        ),
        {
          params: Promise.resolve({
            tenantCode: fixture.tenantCode,
            offerId: offer.offerId,
          }),
        },
      );
      expect(wrongCandidate.status).toBe(404);

      routeState.session = candidateSession(fixture, "one");
      const respondRes = await respondRoute.POST(
        new Request(
          `http://localhost/api/v1/public/${fixture.tenantCode}/offers/${offer.offerId}/respond`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `resp-${fixture.runMarker}`,
            },
            body: JSON.stringify({
              response: "ACCEPTED",
              note: "Candidate One accepted the offer",
            }),
          },
        ),
        {
          params: Promise.resolve({
            tenantCode: fixture.tenantCode,
            offerId: offer.offerId,
          }),
        },
      );
      expect(respondRes.status).toBe(200);
      const respondBody = (await respondRes.json()) as {
        data: { status: string; respondedAt: string };
      };
      expect(respondBody.data.status).toBe("ACCEPTED");
      expect(respondBody.data.respondedAt).toBeTruthy();
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: offer.offerId,
            action: "OFFER_RESPONDED",
          },
        }),
      ).toBe(1);
      const respondedAudit = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId: fixture.tenantId,
          entityId: offer.offerId,
          action: "OFFER_RESPONDED",
        },
      });
      expect(respondedAudit.reason).toBe("[REDACTED] accepted the offer");
      const respondAuditText = JSON.stringify(
        await tx.auditEvent.findMany({ where: { tenantId: fixture.tenantId } }),
      );
      expect(respondAuditText).not.toContain("Candidate One");
      expect(respondAuditText).not.toContain(fixture.candidateEmail);
      expect(respondAuditText).not.toContain("0812000001");
      const events = await tx.domainEvent.findMany({
        where: { tenantId: fixture.tenantId, eventType: "candidate.hired" },
      });
      expect(events.length).toBe(1);
      expect((events[0].payload as Record<string, unknown>).offerId).toBe(
        offer.offerId,
      );

      // Same idempotency key + payload replays through the route.
      const replayRes = await respondRoute.POST(
        new Request(
          `http://localhost/api/v1/public/${fixture.tenantCode}/offers/${offer.offerId}/respond`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `resp-${fixture.runMarker}`,
            },
            body: JSON.stringify({
              response: "ACCEPTED",
              note: "Candidate One accepted the offer",
            }),
          },
        ),
        {
          params: Promise.resolve({
            tenantCode: fixture.tenantCode,
            offerId: offer.offerId,
          }),
        },
      );
      expect(replayRes.status).toBe(200);
      expect(
        ((await replayRes.json()) as { data: { status: string } }).data.status,
      ).toBe("ACCEPTED");
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: offer.offerId,
            action: "OFFER_RESPONDED",
          },
        }),
      ).toBe(1);
      const respondedAgain = await captureError(
        respondOffer(
          candidateSession(fixture, "one"),
          fixture.tenantCode,
          offer.offerId,
          { decision: "DECLINED" },
          { tx },
        ),
      );
      expect(respondedAgain.code).toBe("CONFLICT_STATE");
      const badResponse = await captureError(
        respondOffer(
          candidateSession(fixture, "one"),
          fixture.tenantCode,
          offer.offerId,
          { response: "MAYBE" },
          { tx },
        ),
      );
      expect(badResponse.code).toBe("VALIDATION_FAILED");
    });
  });

  it("expires stale SENT offers using company timezone boundaries and notifies once", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "EXP");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "OFFER" },
      );
      const template = await createOfferTemplateForFixture(tx, fixture);
      const actor = recruiterActor(fixture);
      const offer = await createOffer(
        actor,
        {
          applicationId: application.id,
          templateId: template.id,
          proposedStartDate: "2026-07-01",
          offeredSalary: "7000000",
          expiryDate: "2026-06-01",
          status: "READY_TO_SEND",
        },
        { tx },
      );
      await sendOffer(
        actor,
        offer.offerId,
        { deliveryChannel: "PORTAL" },
        { tx },
      );
      // 2026-06-01T10:00Z is 17:00 on 2026-06-01 in Asia/Jakarta: not yet expired.
      const before = await expireOffers(
        new Date("2026-06-01T10:00:00.000Z"),
        tx,
      );
      expect(before.expired).toBe(0);
      expect(
        (await tx.offer.findUniqueOrThrow({ where: { id: offer.offerId } }))
          .status,
      ).toBe("SENT");
      // 2026-06-01T18:00Z is 01:00 on 2026-06-02 in Asia/Jakarta: expired.
      const after = await expireOffers(
        new Date("2026-06-01T18:00:00.000Z"),
        tx,
      );
      expect(after.expired).toBe(1);
      expect(after.offerIds).toEqual([offer.offerId]);
      expect(
        (await tx.offer.findUniqueOrThrow({ where: { id: offer.offerId } }))
          .status,
      ).toBe("EXPIRED");
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: offer.offerId,
            action: "OFFER_EXPIRED",
          },
        }),
      ).toBe(1);
      const expiredMessages = await tx.notificationMessage.findMany({
        where: { tenantId: fixture.tenantId, templateCode: "offer.expired" },
      });
      expect(expiredMessages.length).toBeGreaterThan(0);
      const again = await expireOffers(
        new Date("2026-06-01T18:00:00.000Z"),
        tx,
      );
      expect(again.expired).toBe(0);
    });
  });

  it("converts a hired application through the route, reuses documents, is idempotent and audits without PII", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "CONV");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "HIRED", status: "HIRED" },
      );
      await tx.offer.create({
        data: {
          tenantId: fixture.tenantId,
          applicationId: application.id,
          fields: toJsonValue({}),
          offeredSalary: "8000000",
          proposedStartDate: new Date("2026-08-01T00:00:00.000Z"),
          status: "ACCEPTED",
          respondedAt: new Date(),
        },
      });
      const cvDoc = await seedCandidateDocument(
        tx,
        fixture,
        "CV",
        "Candidate One CV",
        "Candidate One - CV.pdf",
      );
      const contractDoc = await seedCandidateDocument(
        tx,
        fixture,
        "CONTRACT",
        "Old Contract",
      );
      await tx.configEntry.create({
        data: {
          tenantId: fixture.tenantId,
          area: "DOCUMENTS",
          key: "reusable_document_types",
          value: toJsonValue(["CV"]),
          effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
          createdBy: fixture.recruiterUserId,
        },
      });
      const role = await tx.role.create({
        data: {
          tenantId: fixture.tenantId,
          code: "HRIS-ROLE-005",
          name: "Recruiter",
          kind: "TENANT",
          isSystem: false,
        },
      });
      await tx.userRole.create({
        data: {
          userId: fixture.recruiterUserId,
          roleId: role.id,
          companyId: fixture.companyId,
          effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        },
      });
      const actor = recruiterActor(fixture);
      routeState.actor = actor;
      routeState.tx = tx;
      const convertedRes = await aliasConvertRoute.POST(
        new Request(
          `http://localhost/api/v1/applications/${application.id}/convert`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `convert-${fixture.runMarker}`,
            },
            body: JSON.stringify({}),
          },
        ),
        { params: Promise.resolve({ applicationId: application.id }) },
      );
      expect(convertedRes.status).toBe(201);
      const convertedBody = (await convertedRes.json()) as {
        data: {
          employeeId: string;
          personId: string;
          employmentId: string;
          employeeCode: string;
          linkedExistingPerson: boolean;
          reusedDocumentIds: string[];
          alreadyConverted: boolean;
        };
      };
      expect(convertedBody.data.alreadyConverted).toBe(false);
      expect(convertedBody.data.linkedExistingPerson).toBe(false);
      expect(convertedBody.data.employeeCode).toBeTruthy();
      expect(convertedBody.data.reusedDocumentIds.length).toBe(1);
      expect(convertedBody.data.reusedDocumentIds[0]).not.toBe(cvDoc.id);
      expect(convertedBody.data.reusedDocumentIds[0]).not.toBe(contractDoc.id);
      const employee = await tx.employee.findUniqueOrThrow({
        where: { id: convertedBody.data.employeeId },
        include: { employment: true },
      });
      expect(employee.status).toBe("PREBOARDING");
      expect(employee.employment?.status).toBe("PREBOARDING");
      expect(employee.employment?.startDate.toISOString().slice(0, 10)).toBe(
        "2026-08-01",
      );
      const updatedApplication = await tx.application.findUniqueOrThrow({
        where: { id: application.id },
      });
      expect(updatedApplication.convertedEmployeeId).toBe(
        convertedBody.data.employeeId,
      );
      const updatedCandidate = await tx.candidate.findUniqueOrThrow({
        where: { id: fixture.candidateId },
      });
      expect(updatedCandidate.linkedPersonId).toBe(convertedBody.data.personId);
      const reusedDocs = await tx.document.findMany({
        where: {
          tenantId: fixture.tenantId,
          entityType: "Employee",
          entityId: convertedBody.data.employeeId,
        },
        include: { documentType: true },
      });
      expect(reusedDocs.length).toBe(1);
      expect(reusedDocs[0].documentType.code).toBe("CV");
      const auditRows = await tx.auditEvent.findMany({
        where: {
          tenantId: fixture.tenantId,
          entityId: application.id,
          action: "CANDIDATE_CONVERTED",
        },
      });
      expect(auditRows.length).toBe(1);
      const auditText = JSON.stringify(auditRows[0].after);
      expect(auditText).not.toContain(fixture.candidateEmail);
      expect(auditText).not.toContain("Candidate One");
      const reusedAudit = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId: fixture.tenantId,
          entityId: reusedDocs[0].id,
          action: "DOCUMENT_REUSED",
        },
      });
      const reusedAfter = reusedAudit.after as Record<string, unknown>;
      expect(reusedAfter.storageKey).toBeUndefined();
      expect(reusedAfter.fileName).toBeUndefined();
      expect(reusedAfter.title).toBeUndefined();
      const conversionAuditAll = JSON.stringify(
        await tx.auditEvent.findMany({ where: { tenantId: fixture.tenantId } }),
      );
      expect(conversionAuditAll).not.toContain("Candidate One");
      expect(conversionAuditAll).not.toContain("Candidate One - CV.pdf");
      expect(conversionAuditAll).not.toContain(fixture.candidateEmail);
      expect(conversionAuditAll).not.toContain("0812000001");
      const convertedMessages = await tx.notificationMessage.findMany({
        where: {
          tenantId: fixture.tenantId,
          templateCode: "application.converted",
        },
      });
      expect(convertedMessages.length).toBeGreaterThan(0);

      // Second call (new key) is idempotent per application, no duplicate audit or doc.
      const second = await convertApplication(
        actor,
        application.id,
        {},
        { tx },
      );
      expect(second.alreadyConverted).toBe(true);
      expect(second.employeeId).toBe(convertedBody.data.employeeId);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            entityId: application.id,
            action: "CANDIDATE_CONVERTED",
          },
        }),
      ).toBe(1);
      expect(
        await tx.document.count({
          where: {
            tenantId: fixture.tenantId,
            entityType: "Employee",
            entityId: convertedBody.data.employeeId,
          },
        }),
      ).toBe(1);
      expect(
        await tx.employee.count({
          where: {
            tenantId: fixture.tenantId,
            personId: convertedBody.data.personId,
          },
        }),
      ).toBe(1);
    });
  });

  it("handles existing-person conversion, ambiguity and conversion actor/state errors", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "CONV2");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const actor = recruiterActor(fixture);

      // Existing Person matched by email is linked rather than duplicated.
      const existingPerson = await tx.person.create({
        data: {
          tenantId: fixture.tenantId,
          legalName: "Existing Person",
          personalEmail: fixture.candidateEmail,
        },
      });
      const appExisting = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "HIRED", status: "HIRED", candidateId: fixture.candidateId },
      );
      const existingConvert = await convertApplication(
        actor,
        appExisting.id,
        {},
        { tx },
      );
      expect(existingConvert.linkedExistingPerson).toBe(true);
      expect(existingConvert.personId).toBe(existingPerson.id);
      expect(
        await tx.person.count({
          where: {
            tenantId: fixture.tenantId,
            personalEmail: {
              equals: fixture.candidateEmail,
              mode: "insensitive",
            },
          },
        }),
      ).toBe(1);

      // Ambiguous identity: email matches one Person and NIK matches another.
      const fixture2 = await createFixture(tx, "AMB");
      const vacancy2 = await createVacancyForFixture(tx, fixture2);
      await tx.candidate.update({
        where: { id: fixture2.candidateId },
        data: { profile: toJsonValue({ nik: "3171000000000001" }) },
      });
      await tx.person.create({
        data: {
          tenantId: fixture2.tenantId,
          legalName: "Email Match",
          personalEmail: fixture2.candidateEmail,
        },
      });
      await tx.person.create({
        data: {
          tenantId: fixture2.tenantId,
          legalName: "Nik Match",
          nik: "3171000000000001",
        },
      });
      const appAmbiguous = await createApplicationForFixture(
        tx,
        fixture2,
        vacancy2.id,
        { stage: "HIRED", status: "HIRED" },
      );
      const ambiguous = await captureError(
        convertApplication(
          recruiterActor(fixture2),
          appAmbiguous.id,
          {},
          { tx },
        ),
      );
      expect(ambiguous.code).toBe("IDENTITY_AMBIGUOUS");
      expect(ambiguous.httpStatus).toBe(409);

      // Existing Person already holding an active employment conflicts closed.
      const fixture3 = await createFixture(tx, "ACT");
      const vacancy3 = await createVacancyForFixture(tx, fixture3);
      const activePerson = await tx.person.create({
        data: {
          tenantId: fixture3.tenantId,
          legalName: "Active Person",
          personalEmail: fixture3.candidateEmail,
        },
      });
      await tx.employee.create({
        data: {
          tenantId: fixture3.tenantId,
          personId: activePerson.id,
          employeeCode: `ACT-${ulid().slice(-6)}`,
          companyId: fixture3.companyId,
          status: "ACTIVE",
          statusEffectiveAt: new Date("2020-01-01T00:00:00.000Z"),
        },
      });
      const appActive = await createApplicationForFixture(
        tx,
        fixture3,
        vacancy3.id,
        { stage: "HIRED", status: "HIRED" },
      );
      const activeConflict = await captureError(
        convertApplication(recruiterActor(fixture3), appActive.id, {}, { tx }),
      );
      expect(activeConflict.code).toBe("IDENTITY_AMBIGUOUS");
      expect(activeConflict.fields?.personId).toBe("active_employment_exists");

      // State and actor matrix.
      const notHired = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        {
          stage: "OFFER",
          status: "IN_PROGRESS",
          candidateId: fixture.candidate2Id,
        },
      );
      const wrongState = await captureError(
        convertApplication(actor, notHired.id, {}, { tx }),
      );
      expect(wrongState.code).toBe("CONFLICT_STATE");
      const noConvert = await captureError(
        convertApplication(
          recruiterActor(fixture, {
            permissions: new Set(["hris.employee.create"]),
          }),
          appExisting.id,
          {},
          { tx },
        ),
      );
      expect(noConvert.code).toBe("FORBIDDEN_SCOPE");
      const crossCompany = await captureError(
        convertApplication(
          crossCompanyActor(fixture),
          appExisting.id,
          {},
          { tx },
        ),
      );
      expect(crossCompany.code).toBe("FORBIDDEN_SCOPE");
      const crossTenant = await captureError(
        convertApplication(
          crossTenantActor(fixture),
          appExisting.id,
          {},
          { tx },
        ),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      const readOnly = await captureError(
        convertApplication(
          recruiterActor(fixture, {
            impersonation: {
              actorUserId: actor.userId,
              mode: "READ_ONLY",
            },
          }),
          appExisting.id,
          {},
          { tx },
        ),
      );
      expect(readOnly.code).toBe("FORBIDDEN_SCOPE");

      // Convert route requires idempotency key.
      routeState.actor = actor;
      routeState.tx = tx;
      const missingKey = await convertRoute.POST(
        new Request("http://localhost/api/v1/hiring/applications/x/convert", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
        { params: Promise.resolve({ applicationId: "x" }) },
      );
      expect(missingKey.status).toBe(422);
    });
  });

  it("scrubs candidate identity from VACANCY_CLOSED and application rejection audit reasons", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "CLOSE");
      const vacancy = await createVacancyForFixture(tx, fixture, {
        status: "OPEN",
      });
      await createApplicationForFixture(tx, fixture, vacancy.id, {
        stage: "SCREENING",
        status: "IN_PROGRESS",
      });
      const reason = `Rejecting all applicants including Candidate One (${fixture.candidateEmail}, 0812000001)`;
      const closed = await closeVacancy(
        recruiterActor(fixture),
        vacancy.id,
        { reason, activeApplications: "REJECT" },
        { tx },
      );
      expect(closed.rejectedApplications).toBe(1);
      const audits = await tx.auditEvent.findMany({
        where: { tenantId: fixture.tenantId },
      });
      const auditText = JSON.stringify(audits);
      expect(auditText).not.toContain("Candidate One");
      expect(auditText).not.toContain(fixture.candidateEmail);
      expect(auditText).not.toContain("0812000001");
      const vacancyAudit = audits.find(
        (audit) => audit.action === "VACANCY_CLOSED",
      );
      expect(vacancyAudit?.reason).toBe(
        "Rejecting all applicants including [REDACTED] ([REDACTED], [REDACTED])",
      );
      const applicationAudit = audits.find(
        (audit) => audit.action === "APPLICATION_STAGE_CHANGED",
      );
      expect(applicationAudit?.reason).toBe(
        "Rejecting all applicants including [REDACTED] ([REDACTED], [REDACTED])",
      );
    });
  });

  it("routes list/detail error envelope and enforces permission on offer mutations", async () => {
    await withRollback(async (tx) => {
      const fixture = await createFixture(tx, "MUT");
      const vacancy = await createVacancyForFixture(tx, fixture);
      const application = await createApplicationForFixture(
        tx,
        fixture,
        vacancy.id,
        { stage: "OFFER" },
      );
      const template = await createOfferTemplateForFixture(tx, fixture);
      const auditor = auditorActor(fixture);
      routeState.actor = auditor;
      routeState.tx = tx;
      const created = await captureError(
        createOffer(
          auditor,
          {
            applicationId: application.id,
            templateId: template.id,
            proposedStartDate: "2026-07-01",
            offeredSalary: "1000000",
          },
          { tx },
        ),
      );
      expect(created.code).toBe("FORBIDDEN_SCOPE");
      const routeCreate = await offersRoute.POST(
        new Request("http://localhost/api/v1/hiring/offers", {
          method: "POST",
          headers: { "idempotency-key": "auditor-offer" },
          body: JSON.stringify({
            applicationId: application.id,
            templateId: template.id,
            proposedStartDate: "2026-07-01",
          }),
        }),
      );
      expect(routeCreate.status).toBe(403);
      const listRes = await offersRoute.GET(
        new Request("http://localhost/api/v1/hiring/offers"),
      );
      expect(listRes.status).toBe(200);
      const templatesList = await templatesRoute.GET(
        new Request("http://localhost/api/v1/hiring/offer-templates"),
      );
      expect(templatesList.status).toBe(200);
      expect(await listOfferTemplates(auditor, {}, tx)).toBeTruthy();
    });
  });
});
