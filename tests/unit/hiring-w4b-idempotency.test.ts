import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { toJsonValue } from "@/lib/platform/json";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId = "";
let tenantId = "";

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `W4BID-${runMarker}`, name: "W4.B idempotency test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `W4BID${runMarker.slice(-8).toUpperCase()}`,
      name: "W4.B idempotency tenant",
    },
  });
  tenantId = tenant.id;
});

afterAll(async () => {
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.group.deleteMany({ where: { id: groupId } });
  await prisma.$disconnect();
});

describe("W4.B idempotency replay, conflict and concurrent same-key storage", () => {
  it("replays identical payloads, conflicts on changed payloads and serializes concurrent keys", async () => {
    const scopeKey = "POST /api/v1/hiring/offers";
    const key = `idem-${runMarker}`;
    const payload = { applicationId: "app-1", offeredSalary: "5000000" };
    const requestHash = hashRequest(payload);
    let calls = 0;
    const handler = async (
      tx: Parameters<Parameters<typeof withIdempotency>[2]>[0],
    ) => {
      calls += 1;
      await tx.configEntry.create({
        data: {
          tenantId,
          area: "HIRING",
          key: `side-effect-${key}-${calls}`,
          value: toJsonValue({ calls }),
          effectiveFrom: new Date(),
          createdBy: "test",
        },
      });
      return { status: 201, body: { ok: true, calls } };
    };
    const first = await withIdempotency(
      prisma,
      { tenantId, scopeKey, key, requestHash },
      handler,
    );
    expect(first.replayed).toBe(false);
    expect(first.body).toEqual({ ok: true, calls: 1 });
    const replay = await withIdempotency(
      prisma,
      { tenantId, scopeKey, key, requestHash },
      handler,
    );
    expect(replay.replayed).toBe(true);
    expect(replay.body).toEqual({ ok: true, calls: 1 });
    expect(
      await prisma.configEntry.count({
        where: { tenantId, key: { startsWith: `side-effect-${key}` } },
      }),
    ).toBe(1);
    await expect(
      withIdempotency(
        prisma,
        {
          tenantId,
          scopeKey,
          key,
          requestHash: hashRequest({ ...payload, offeredSalary: "1" }),
        },
        handler,
      ),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });

    // Concurrent same-key requests: the unique key constraint lets only one
    // transaction persist the side effect; the loser resolves the replay.
    const concurrentKey = `concurrent-${runMarker}`;
    const concurrentHash = hashRequest({ ...payload, concurrent: true });
    const results = await Promise.all([
      withIdempotency(
        prisma,
        { tenantId, scopeKey, key: concurrentKey, requestHash: concurrentHash },
        async (tx) => {
          await new Promise((resolve) => setTimeout(resolve, 25));
          await tx.configEntry.create({
            data: {
              tenantId,
              area: "HIRING",
              key: `concurrent-effect-${concurrentKey}`,
              value: toJsonValue({ ok: true }),
              effectiveFrom: new Date(),
              createdBy: "test",
            },
          });
          return { status: 201, body: { ok: true } };
        },
      ),
      withIdempotency(
        prisma,
        { tenantId, scopeKey, key: concurrentKey, requestHash: concurrentHash },
        async (tx) => {
          await tx.configEntry.create({
            data: {
              tenantId,
              area: "HIRING",
              key: `concurrent-effect-${concurrentKey}`,
              value: toJsonValue({ ok: true }),
              effectiveFrom: new Date(),
              createdBy: "test",
            },
          });
          return { status: 201, body: { ok: true } };
        },
      ),
    ]);
    expect(results.every((result) => result.body.ok)).toBe(true);
    expect(
      await prisma.configEntry.count({
        where: {
          tenantId,
          key: `concurrent-effect-${concurrentKey}`,
        },
      }),
    ).toBe(1);
    expect(
      await prisma.idempotencyKey.count({
        where: { tenantId, scopeKey, key: concurrentKey },
      }),
    ).toBe(1);
    expect(domainError("IDEMPOTENCY_CONFLICT").httpStatus).toBe(409);
  });
});
