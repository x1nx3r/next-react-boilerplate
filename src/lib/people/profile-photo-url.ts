export const PROFILE_PHOTO_DOCUMENT_TYPE_CODE = "PROFILE_PHOTO";
export const PROFILE_PHOTO_MAX_UPLOAD_MB = 10;

export function profilePhotoUrl(
  employeeId: string | null | undefined,
  photoDocumentId: string | null | undefined,
): string | null {
  const employee = typeof employeeId === "string" ? employeeId.trim() : "";
  const document =
    typeof photoDocumentId === "string" ? photoDocumentId.trim() : "";
  if (!employee || !document) return null;
  return `/api/v1/employees/${encodeURIComponent(employee)}/photo?v=${encodeURIComponent(document)}`;
}
