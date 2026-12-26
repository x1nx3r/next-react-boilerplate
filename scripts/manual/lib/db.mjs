/**
 * Database helpers for the screenshot harness: full-table baseline snapshots
 * and access to the Prisma client so capture-created auth session rows can be
 * removed in a finally block.
 */
import "dotenv/config";
import crypto from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { tsImport } from "tsx/esm/api";

export async function openManualDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  const clientModule = await tsImport(
    new URL("../../../src/generated/prisma/client.ts", import.meta.url).href,
    import.meta.url,
  );
  return new clientModule.PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}

function quoteIdentifier(name) {
  return `"${String(name).replaceAll('"', '""')}"`;
}

/**
 * Snapshot every public table: row count plus an md5 of its rows rendered as
 * text in deterministic order. The digest covers table names, counts and row
 * contents so both inserts/deletes and in-place updates are detected.
 */
export async function snapshotDatabase(prisma) {
  const tables = await prisma.$queryRawUnsafe(
    "select table_name from information_schema.tables where table_schema='public' order by table_name",
  );
  const entries = [];
  for (const { table_name: table } of tables) {
    const [row] = await prisma.$queryRawUnsafe(
      `select count(*)::bigint as c, md5(coalesce(string_agg(t::text, E'\\n' order by t::text), '')) as h from ${quoteIdentifier(table)} t`,
    );
    entries.push({ table, count: Number(row.c), hash: String(row.h) });
  }
  const digest = crypto
    .createHash("sha256")
    .update(entries.map((e) => `${e.table}=${e.count}:${e.hash}`).join("\n"))
    .digest("hex")
    .slice(0, 16);
  const rowsum = entries.reduce((sum, entry) => sum + entry.count, 0);
  return { entries, tableCount: entries.length, rowsum, digest };
}

export function diffSnapshots(before, after) {
  const beforeMap = new Map(
    before.entries.map((entry) => [entry.table, entry]),
  );
  const afterMap = new Map(after.entries.map((entry) => [entry.table, entry]));
  const changes = [];
  const tables = new Set([...beforeMap.keys(), ...afterMap.keys()]);
  for (const table of [...tables].sort()) {
    const b = beforeMap.get(table);
    const a = afterMap.get(table);
    if (!b) {
      changes.push({ table, change: "added", after: a });
    } else if (!a) {
      changes.push({ table, change: "removed", before: b });
    } else if (b.count !== a.count || b.hash !== a.hash) {
      changes.push({ table, change: "modified", before: b, after: a });
    }
  }
  return changes;
}
