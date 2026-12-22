import "dotenv/config";
import "@testing-library/jest-dom/vitest";

// Unit tests run against the local seeded Postgres. Provide the same
// connection defaults as .env.example when .env is absent so `make test`
// remains repeatable after `make db-start && make db-migrate && make db-seed`.
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
process.env.BETTER_AUTH_SECRET ??= "unit-test-secret-unit-test-secret-0000";
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";
process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3000";
