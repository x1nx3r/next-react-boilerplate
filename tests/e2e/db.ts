import "dotenv/config";
import { Client } from "pg";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate_test?schema=public";

async function withClient(
  callback: (client: Client) => Promise<void>,
): Promise<void> {
  const client = new Client({ connectionString: testDatabaseUrl });
  await client.connect();
  try {
    await callback(client);
  } finally {
    await client.end();
  }
}

export async function resetPlatformAdminName() {
  await withClient(async (client) => {
    await client.query(
      "UPDATE users SET name = 'Platform Admin' WHERE email = 'platform@example.com'",
    );
  });
}
