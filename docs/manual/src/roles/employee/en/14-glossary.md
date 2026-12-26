# Employee glossary {#employee-glossary}

Terms specific to the Employee role. Shared vocabulary lives in the
[shared glossary](#glossary).

::: glossary
Attendance correction :: A request to fix a missing or incorrect punch. Types are `MISSING_IN`, `MISSING_OUT` and `WRONG_TIME`; must be within the 7-day correction window; approved corrections create corrected attendance events and recompute the day.
Attendance photo :: The JPEG/PNG image attached to a check-in or check-out when `ATTENDANCE.photo_required` is true. Stored as a document of type `ATTENDANCE_PHOTO` and audited with `DOCUMENT_UPLOADED`.
Backup code :: One of ten single-use 10-character codes shown when two-factor authentication is enabled on `/settings/security`; use it at `/two-factor` if the authenticator is unavailable.
Check-in / check-out :: The two mobile attendance events recorded by `/me/attendance` through `POST /api/v1/attendance/check-in` and `/check-out`, each requiring an `Idempotency-Key` and, per seed config, a photo.
Correction window :: The number of days after a work date during which an attendance correction can be submitted (`ATTENDANCE.correction_window_days`, seed 7).
Day status :: The computed state of an attendance day: `PRESENT`, `LATE`, `ABSENT`, `LEAVE`, `HOLIDAY`, `EXCEPTION` or `PENDING`.
Development plan :: Your own growth plan with item action, type and target date. Starts `DRAFT`, is submitted to the `DEVELOPMENT_PLAN` workflow, becomes `ACTIVE` on approval and closes through `COMPLETED` to `CLOSED`.
Geofence :: A site latitude/longitude with a radius in metres. A WFO punch is accepted when its distance from the site is within `radiusM + accuracyM` (seed site `STC HQ`, radius 150 m).
Leave attachment :: Optional or required supporting evidence for a leave request (PDF, PNG, JPEG, DOCX, XLSX or TXT, ≤ 10 MB). For `SICK` it is required when computed days exceed 2 (`attachmentRequiredOverDays`).
Leave balance :: Your entitlement and consumption for a leave type in a period year. Annual Leave is quota-enforced (12 in the seed); Sick Leave and Unpaid Leave have no annual quota and show 0 entitlement.
Idempotency key :: The `client_request_id` / `Idempotency-Key` sent with punch, leave, attachment and correction requests so retries replay the stored result instead of duplicating records.
Masked field :: A person field hidden from the Employee role and displayed as `••••`: NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number, bank name, bank account number and bank account holder.
Missing punch :: An attendance day with exactly one of check-in or check-out. The daily `attendance.missingPunch` job creates an `OPEN` exception and notifies you and your primary manager with `attendance.correction_required`.
OWN scope :: The default access scope for HRIS-ROLE-008; every query and detail check is limited to the employee record linked to your signed-in email.
Self-service field :: A person field the Employee may edit on `/me/profile`, controlled by `EMPLOYMENT.self_service_fields` (seed: phone, address, emergencyContact, education; photo read-only). Other fields return `FIELD_RESTRICTED`.
Two-factor authentication (2FA) :: TOTP protection managed by Better Auth at `/settings/security` (6-digit code, 30-second period, 10 backup codes). When enabled, sign-in challenges at `/two-factor`.
WFH quota :: The monthly number of distinct work dates you may punch with work mode `WFH` (`ATTENDANCE.wfh_monthly_quota_days`, seed 4). Exceeding it returns `WFH_QUOTA_EXCEEDED`.
:::
