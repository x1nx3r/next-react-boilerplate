import { prisma } from "@/lib/db/prisma";
import { logUnexpectedError } from "@/lib/platform/logging";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" });
  } catch (error) {
    logUnexpectedError("health", error);
    return Response.json({ status: "error" }, { status: 503 });
  }
}
