import "dotenv/config";
import { execFileSync } from "node:child_process";
import { Client } from "pg";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate_test?schema=public";

export default async function globalSetup() {
  const env = {
    ...process.env,
    DATABASE_URL: testDatabaseUrl,
    SEED_PROFILE: process.env.SEED_PROFILE ?? "minimal",
  };
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env,
  });
  const client = new Client({ connectionString: testDatabaseUrl });
  await client.connect();
  try {
    await client.query(
      "UPDATE users SET name = 'Platform Admin' WHERE email = 'platform@example.com'",
    );
  } finally {
    await client.end();
  }
  execFileSync("npx", ["prisma", "db", "seed"], {
    stdio: "inherit",
    env,
  });
}
