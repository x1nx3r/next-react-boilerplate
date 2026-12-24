import { describe, expect, it } from "vitest";
import { translateApplicationCreateError } from "@/lib/hiring/applications";
import { DomainError } from "@/lib/platform/errors";
describe("application create error translation", () => {
  it("maps Prisma P2002 unique violations to DUPLICATE_APPLICATION", () => {
    const prismaError = {
      code: "P2002",
      name: "PrismaClientKnownRequestError",
      meta: {
        modelName: "Application",
        target: ["candidate_id", "vacancy_id"],
      },
    };
    const translated = translateApplicationCreateError(prismaError);
    expect(translated).toBeInstanceOf(DomainError);
    const error = translated as DomainError;
    expect(error.code).toBe("DUPLICATE_APPLICATION");
    expect(error.httpStatus).toBe(409);
    expect(error.fields).toEqual({ vacancyId: "duplicate_application" });
  });
  it("passes non-unique errors through unchanged", () => {
    const other = new Error("boom");
    expect(translateApplicationCreateError(other)).toBe(other);
  });
});
