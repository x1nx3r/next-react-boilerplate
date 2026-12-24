import { DomainError } from "@/lib/platform/errors";
const HIRING_ERROR_HTTP: Record<string, number> = {
  PIPELINE_CONFIG_INVALID: 422,
  VACANCY_CLOSED: 409,
  DUPLICATE_APPLICATION: 409,
  STAGE_TRANSITION_INVALID: 409,
  SCORECARD_INCOMPLETE: 422,
  TEMPLATE_NOT_FOUND: 404,
  CHANNEL_DISABLED: 422,
  IDENTITY_AMBIGUOUS: 409,
};
const HIRING_ERROR_MESSAGES: Record<string, string> = {
  PIPELINE_CONFIG_INVALID:
    "Vacancy pipeline or scorecard configuration is invalid.",
  VACANCY_CLOSED: "Vacancy is not open for applications.",
  DUPLICATE_APPLICATION:
    "An active application already exists for this vacancy.",
  STAGE_TRANSITION_INVALID: "Application stage transition is not allowed.",
  SCORECARD_INCOMPLETE: "All scorecard criteria must be scored.",
  TEMPLATE_NOT_FOUND: "Offer template was not found.",
  CHANNEL_DISABLED: "Delivery channel is not enabled.",
  IDENTITY_AMBIGUOUS:
    "The candidate matches multiple or conflicting existing identities.",
};
/**
 * Builds a hiring DomainError with its module HTTP status. The platform error
 * table only covers global codes, so module codes carry their own status here.
 */
export function hiringError(
  code: string,
  fields?: Record<string, string>,
  message?: string,
): DomainError {
  const error = new DomainError(
    code,
    fields,
    message ?? HIRING_ERROR_MESSAGES[code],
  );
  const status = HIRING_ERROR_HTTP[code];
  if (status !== undefined) {
    (error as { httpStatus: number }).httpStatus = status;
  }
  return error;
}
