import { domainError } from "@/lib/platform/errors";
import {
  TABLE_PAGE_SIZE_DEFAULT_WIDE,
  TABLE_PAGE_SIZE_MAX,
} from "@/lib/table/pagination";

export const REPORT_DEFAULT_PAGE_SIZE = TABLE_PAGE_SIZE_DEFAULT_WIDE;
export const REPORT_MAX_PAGE_SIZE = TABLE_PAGE_SIZE_MAX;

export type ReportPageRequest = {
  limit: number;
  offset: number;
};

function parseInteger(
  value: unknown,
  field: string,
  minimum: number,
  maximum?: number,
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_integer" });
  }
  if (value < minimum || (maximum !== undefined && value > maximum)) {
    throw domainError("VALIDATION_FAILED", { [field]: "out_of_range" });
  }
  return value;
}

export function resolveReportPage(
  page: Partial<ReportPageRequest> | undefined,
): ReportPageRequest {
  return {
    limit: parseInteger(
      page?.limit ?? REPORT_DEFAULT_PAGE_SIZE,
      "limit",
      1,
      REPORT_MAX_PAGE_SIZE,
    ),
    offset: parseInteger(page?.offset ?? 0, "offset", 0),
  };
}

export function sliceReportPage<T>(
  rows: readonly T[],
  page: ReportPageRequest,
): { rows: T[]; total: number } {
  return {
    rows: rows.slice(page.offset, page.offset + page.limit),
    total: rows.length,
  };
}
