# Hiring Manager troubleshooting {#hiring-manager-troubleshooting}

This chapter lists the errors, empty states, disabled controls and validation
messages a Hiring Manager meets, with the exact English and Indonesian UI
text and the server code behind each one. Shared symptoms (login, session,
two-factor, generic page errors) are in [Common errors](#common-errors); this
chapter covers the hiring and self-service surfaces of `HRIS-ROLE-006`.

## First checks {#hiring-manager-troubleshooting-first-checks}

1. Confirm you are signed in as `hiring.manager@example.com`, not another
   demo account. The account menu shows `Hiring Manager` and the sidebar has
   exactly the Home, Work, Hiring and Reports groups.
2. Confirm the employee link: the vacancy must set `Hiring manager` to
   `STC-00006` (the employee record linked through
   `persons.personal_email = hiring.manager@example.com`). Without that
   assignment the assigned-only hiring scope returns no vacancies.
3. Confirm the base version on the manual cover (`W9.0`) matches the app build
   and the route you opened exists.
4. Check the page URL and whether the action belongs to another role (see
   [Forbidden and out-of-scope list](#hiring-manager-boundaries)).
5. If a list is empty on the seeded database, confirm the seed has no hiring
   records: vacancies, candidates, applications, interviews, offers and offer
   templates are created by product actions, not by `prisma/seed.ts`.

## 403 and access boundaries {#hiring-manager-403}

A failed page guard or scope check redirects to `/403`. The page shows a
`403` heading, the title `Access denied` (`Akses ditolak`), the description
`You do not have permission to view this page.` (`Anda tidak punya izin untuk
melihat halaman ini.`) and a `Back to dashboard` (`Kembali ke dasbor`)
button. The table lists the cases you are most likely to hit.
::: table {#tbl-hm-ts-403 caption="403 and scope cases for the Hiring Manager"}

| Situation                                                                                  | Cause                                                                                                                          | What to do                                                                                                            |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `/exports` shows 403                                                                       | Page needs `hris.report.export` or `hris.audit.read` in addition to `hris.report.view`                                         | Use `/reports` for the four reports in scope; ask an administrator for export rights if the business need is approved |
| `/people`, `/organization`, `/attendance`, `/payroll`, `/performance`, `/admin/*` show 403 | Missing employee, org, attendance, payroll, performance or identity tokens                                                     | Use the role that owns the area; do not request ad-hoc permissions for a one-off read                                 |
| `/hiring/vacancies/{id}` shows 403                                                         | The vacancy is not assigned to `STC-00006`, or belongs to another tenant                                                       | Ask the Recruiter/HR Admin to assign the hiring manager; check the id                                                 |
| `/hiring/candidates/{id}` shows 403                                                        | The candidate has no application on a visible (assigned) vacancy                                                               | Open candidates from the assigned vacancy pipeline                                                                    |
| `/reports/{key}` shows 403                                                                 | The report definition permission is not held (e.g. `employee.directory`)                                                       | Open one of the four reports listed in [Permission matrix](#hiring-manager-permissions)                               |
| `/hiring/vacancies/{id}` or `/hiring/candidates/{id}` shows 404                            | The id does not exist in the tenant                                                                                            | Return to the list and reopen from a row                                                                              |
| A stage move returns `FORBIDDEN_SCOPE`                                                     | The vacancy is not assigned to the signed-in employee                                                                          | Only the assigned hiring manager or `application.manage` may move stages                                              |
| A scorecard returns `FORBIDDEN_SCOPE`                                                      | You are neither an assigned interviewer on the interview nor the vacancy hiring manager, or the account has no employee record | Ask the Recruiter to add you as interviewer; verify the employee link                                                 |
| A record from another tenant returns `TENANT_SCOPE_VIOLATION`                              | The id belongs to another tenant                                                                                               | Use ids from the seeded tenant `STC`                                                                                  |

:::

## Empty and disabled states {#hiring-manager-empty}

The seeded baseline intentionally has no hiring records, so most lists show an
empty panel. The table pairs each empty state with the reason and the control
that is hidden or disabled for this role.
::: table {#tbl-hm-ts-empty caption="Empty states and disabled controls on the seeded baseline"}

| Screen                                    | Empty state (English / Indonesian)                                                                                                                                                                                                                                                                    | Hidden or disabled control and why                                                                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/hiring/vacancies`                       | `No vacancies yet` / `Create a vacancy, configure its pipeline and scorecard, then publish it to the career portal.` — `Belum ada lowongan` / `Buat lowongan, atur pipeline dan kartu penilaian, lalu terbitkan ke portal karier.`                                                                    | `New vacancy` is not rendered (needs `hris.hiring.vacancy.edit`)                                                                                             |
| `/hiring/pipeline`                        | `No vacancies to show` / `Create a vacancy first, then track its applications here.` — `Belum ada lowongan` / `Buat lowongan terlebih dahulu, lalu lacak lamarannya di sini.`                                                                                                                         | `Go to vacancies` button opens `/hiring/vacancies`; no `Move` buttons exist without stages                                                                   |
| `/hiring/candidates`                      | `No candidates found` / `Candidates appear here after they apply to a published vacancy.` — `Tidak ada kandidat` / `Kandidat muncul di sini setelah melamar ke lowongan yang diterbitkan.`                                                                                                            | No `Convert` action anywhere (needs `hris.hiring.convert`)                                                                                                   |
| `/hiring/interviews`                      | `No interviews found` / `Schedule an interview from an active application.` — `Tidak ada wawancara` / `Jadwalkan wawancara dari lamaran yang aktif.`                                                                                                                                                  | `Schedule interview` not rendered; row `Update`/`Cancel` hidden (need `application.manage`)                                                                  |
| `/hiring/offers`                          | `No offers found` / `Move an application to the OFFER stage, then create an offer.` — `Tidak ada penawaran` / `Pindahkan lamaran ke tahap OFFER, lalu buat penawaran.`; templates card `No offer templates yet.` / `Belum ada templat penawaran.`                                                     | `New offer`, `Send offer`, `New template`, `Edit` are hidden (need `offer.manage`)                                                                           |
| `/reports`                                | `No reports available` only if no report matches (not on seed; four reports render) — `Tidak ada laporan tersedia`                                                                                                                                                                                    | Four cards render; the other nine reports are filtered out                                                                                                   |
| `/reports/[key]`                          | `No rows match these filters` / `Adjust the filters or clear them to see the scoped data again.` — `Tidak ada baris yang cocok` / `Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.`                                                                                               | `Export` disabled (`You need permission to request exports.`); Saved views `No saved views yet` / `Belum ada tampilan tersimpan`                             |
| `/notifications`                          | `No notifications` / `You're all caught up. New alerts will appear here.` — `Tidak ada notifikasi` / `Semua beres. Peringatan baru akan muncul di sini.`; unread-only `No unread notifications` / `You have read every notification.`                                                                 | `Mark all read` disabled while the unread count is zero                                                                                                      |
| `/hiring/vacancies/[id]`                  | `No requirements listed.` when the optional field is empty; `No pipeline stages configured.`; `No scorecard criteria configured yet.`                                                                                                                                                                 | Edit/publish/hold/close/archive hidden                                                                                                                       |
| `/hiring/candidates/[id]`                 | `No applications in scope` / `No stage changes recorded yet.` when there is nothing to show                                                                                                                                                                                                           | `Move` only for assigned manager on an in-progress application; `Convert` hidden                                                                             |
| `/report performance.rating_distribution` | `Some fields are masked for your role` / `Values your role cannot read are omitted: Rating` when rows exist                                                                                                                                                                                           | `Rating` column always omitted (`hris.performance.cycle.read` absent)                                                                                        |
| `/me/attendance`                          | `No employee record linked` / `Your account is not linked to an employee record. Contact HR to link it.` when no employee is linked (`Belum ada data karyawan tertaut` / `Akun Anda belum tertaut ke data karyawan. Hubungi HR untuk menautkannya.`); with the linked employee the punch card renders | Punch card always renders for a linked employee; `Attendance history`, `Leave quota` and `My leave` hidden (need `hris.attendance.read` / `hris.leave.read`) |
| `/me/attendance/corrections`              | `No correction requests yet.` / `Belum ada permintaan koreksi.`; no-employee panel as above                                                                                                                                                                                                           | `Request a correction` form renders for a linked employee; list is empty on the seeded baseline                                                              |

:::

## Validation rules {#hiring-manager-validation}

Validation messages are translation keys under `validation.*` and are shown
under the offending field; server errors appear in the form alert or toast.
The table lists the rules that apply to actions a Hiring Manager can reach or
observe.
::: table {#tbl-hm-ts-validation-stage caption="Stage move and scorecard validation"}

| Form or action   | Field or rule          | Rule and message key                                                                                                                                                             | UI text (English / Indonesian)                                                                                                                           |
| ---------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Move application | Target stage           | Required, one of the offered forward stages, `REJECTED` or `WITHDRAWN`; `validation.required`                                                                                    | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                     |
| Move application | Reason                 | Max 1000 characters; required when target is terminal, `REJECTED` or `WITHDRAWN`; `validation.required`                                                                          | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                     |
| Move application | Server transition      | `STAGE_TRANSITION_INVALID` with field reasons: `application_terminal`, `unknown_stage`, `backward_transition`, `skip_not_allowed`, `accepted_offer_required`, `reason: required` | `Application stage transition is not allowed.` / `Perpindahan tahap lamaran tidak diizinkan.`                                                            |
| Move application | Stale write            | `CONFLICT_STATE` (`stale_stage`)                                                                                                                                                 | `This change conflicts with the current state. Refresh and try again.` / `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` |
| Scorecard        | Every criterion score  | Required number, finite, `0` to `maxScore`; `validation.number`, `validation.scoreRange`                                                                                         | `Enter a valid number.` / `Enter a value within the rating scale.` — `Masukkan angka yang valid.` / `Masukkan nilai dalam skala penilaian.`              |
| Scorecard        | Missing criterion      | All configured criteria must be scored; `SCORECARD_INCOMPLETE`; `validation.required`                                                                                            | `All scorecard criteria must be scored.` / `Semua kriteria scorecard harus dinilai.`                                                                     |
| Scorecard        | Recommendation         | One of `HIRE`, `NO_HIRE`, `HOLD`; required                                                                                                                                       | Options: `Hire`, `No hire`, `Hold` / `Terima`, `Tolak`, `Tahan`                                                                                          |
| Scorecard        | Comment per criterion  | Optional, max 2000 characters (`validation.maxLength`)                                                                                                                           | `This value is too long.` / `Nilai ini terlalu panjang.`                                                                                                 |
| Scorecard        | Notes                  | Optional, max 5000 characters (`validation.maxLength`)                                                                                                                           | `This value is too long.` / `Nilai ini terlalu panjang.`                                                                                                 |
| Scorecard        | Interview status       | `CANCELLED` or `NO_SHOW` refuses submission (`CONFLICT_STATE`, `interview_not_evaluable`)                                                                                        | `This change conflicts with the current state. Refresh and try again.` / `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` |
| Scorecard        | No criteria configured | Dialog shows `This vacancy has no scorecard criteria configured.`; server `SCORECARD_INCOMPLETE` (`no_criteria`)                                                                 | `This vacancy has no scorecard criteria configured.` / `Lowongan ini belum memiliki kriteria kartu penilaian.`                                           |

:::
::: table {#tbl-hm-ts-validation-settings caption="Profile, password, saved view and report filter validation"}

| Form or action | Field or rule               | Rule and message key                                                                   | UI text (English / Indonesian)                                                                                                                                                                                              |
| -------------- | --------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile        | Name                        | 2–120 characters (`validation.nameLength`)                                             | `Name must be between 2 and 120 characters.` / `Nama harus antara 2 dan 120 karakter.`                                                                                                                                      |
| Profile        | Email                       | Valid email (`validation.email`); duplicate email rejected server-side                 | `Enter a valid email address.` / `Masukkan alamat email yang valid.`; `That email is already in use.` / `Email itu sudah dipakai.`                                                                                          |
| Profile        | Phone                       | Optional, max 40 characters                                                            | —                                                                                                                                                                                                                           |
| Profile        | Job title                   | Optional, max 120 characters                                                           | —                                                                                                                                                                                                                           |
| Password       | Current password            | Required (`validation.required`)                                                       | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                                                                                        |
| Password       | New password                | 8–128 characters (`validation.passwordLength`)                                         | `Password must be between 8 and 128 characters.` / `Kata sandi harus antara 8 dan 128 karakter.`                                                                                                                            |
| Password       | Confirm password            | Required; must equal new password (`validation.passwordMismatch`)                      | `Passwords do not match.` / `Kata sandi tidak cocok.`                                                                                                                                                                       |
| Password       | Wrong current password      | Better Auth rejects; form alert `errors.incorrectPassword`                             | `Your password is incorrect.` / `Kata sandi Anda salah.`                                                                                                                                                                    |
| Saved view     | View name                   | Required, max 120 characters (`validation.required`, `validation.maxLength`)           | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                                                                                        |
| Saved view     | Visibility                  | Only `PRIVATE` is accepted for this role; `SHARED` fails `validation.invalid`          | `Choose a valid value.` / `Pilih nilai yang valid.` and hint `Sharing a view requires the report catalog manager permission.` / `Membagikan tampilan memerlukan izin pengelola katalog laporan.`                            |
| Saved view     | Duplicate name              | `REPORT_VIEW_CONFLICT`                                                                 | `A saved view with this name already exists.` / `Tampilan tersimpan dengan nama ini sudah ada.`                                                                                                                             |
| Report filters | Text filters                | Max 500 characters per value (`validation.maxLength`)                                  | `This value is too long.` / `Nilai ini terlalu panjang.`                                                                                                                                                                    |
| Report filters | Numeric filters             | Must be an integer (`validation.integer` / `VALIDATION_FAILED`)                        | `Enter a whole number.` / `Masukkan bilangan bulat.`                                                                                                                                                                        |
| Report filters | Date filters                | `YYYY-MM-DD`, valid calendar date (`validation.date` / `VALIDATION_FAILED`)            | `Enter a valid date.` / `Masukkan tanggal yang valid.`                                                                                                                                                                      |
| Report filters | Date range                  | `to` on or after `from`; span at most 366 days (`RANGE_TOO_LARGE`)                     | `The end date must be on or after the start date.` / `Tanggal akhir harus sama dengan atau setelah tanggal mulai.` and `The requested date range is too large.` / `Rentang tanggal yang diminta terlalu besar.`             |
| Report filters | Unknown or malformed filter | `FILTER_NOT_ALLOWED` or `VALIDATION_FAILED` when JSON is malformed or a key is unknown | `One or more report filters are not allowed.` / `Satu atau lebih filter laporan tidak diizinkan.` and `Some fields are invalid. Check the highlighted inputs.` / `Beberapa isian tidak valid. Periksa kolom yang ditandai.` |
| Two-factor     | Password confirmation       | Wrong password rejected                                                                | `Your password is incorrect.` / `Kata sandi Anda salah.`                                                                                                                                                                    |
| Two-factor     | 6-digit code                | Invalid code rejected                                                                  | `That code is invalid.` / `Kode itu tidak valid.`                                                                                                                                                                           |

:::

::: table {#tbl-hm-ts-validation-attendance caption="Attendance self-service validation"}

| Form or action       | Field or rule                 | Rule and message key                                                                                                                                                                   | UI text (English / Indonesian)                                                                                                                                                                  |
| -------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Correction request   | Work date                     | Date-only input must be a valid date (`validation.date`); server rejects future dates (`VALIDATION_FAILED`) and dates older than 7 days (`CORRECTION_WINDOW_EXPIRED`)                  | `Enter a valid date.` / `Masukkan tanggal yang valid.`; `The attendance correction window has expired.` / `Jendela koreksi absensi sudah berakhir.`                                             |
| Correction request   | Correction type               | One of `MISSING_IN`, `MISSING_OUT`, `WRONG_TIME` (`validation.invalid`)                                                                                                                | Options: `Missing check-in`, `Missing check-out`, `Wrong time` / `Check-in hilang`, `Check-out hilang`, `Waktu salah`                                                                           |
| Correction request   | Proposed punch time           | Required (`validation.required`)                                                                                                                                                       | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                                                            |
| Correction request   | Reason                        | Required, max 2000 characters (`validation.required`, `validation.maxLength`)                                                                                                          | `This field is required.` / `Kolom ini wajib diisi.`; `This value is too long.` / `Nilai ini terlalu panjang.`                                                                                  |
| Correction request   | Duplicate pending             | One PENDING correction per employee, work date and type; `CORRECTION_ALREADY_EXISTS`                                                                                                   | `A correction already exists for this attendance record.` / `Koreksi sudah ada untuk catatan absensi ini.`                                                                                      |
| Check-in / Check-out | Photo, location and WFH rules | Photo required when configured; geofence and WFH quota enforced; `CAMERA_PERMISSION_REQUIRED`, `GEOFENCE_NOT_CONFIGURED`, `OUTSIDE_GEOFENCE`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED` | `A camera photo is required for this attendance punch.` / `Foto kamera wajib untuk absen ini.`; `Punch location is outside the site geofence.` / `Lokasi absen berada di luar geofence lokasi.` |
| Check-out            | Open check-in                 | Requires an open check-in; `NO_OPEN_CHECK_IN`                                                                                                                                          | `No open check-in was found.` / `Tidak ada check-in yang masih terbuka.`                                                                                                                        |

:::

## Error code reference {#hiring-manager-error-codes}

The table lists the codes that can surface on this role's screens or API
calls, with the UI text from `src/messages/en.json` and `id.json`.
::: table {#tbl-hm-ts-errors-1 caption="Error codes (1 of 3): access, state and validation"}

| Code                     | UI text (English)                                                      | UI text (Indonesian)                                                            | When it appears                                                      |
| ------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `UNAUTHORIZED`           | `Sign in to continue.`                                                 | `Masuk untuk melanjutkan.`                                                      | Session missing or expired on an action or API call                  |
| `FORBIDDEN_SCOPE`        | `Your role or data scope does not cover this action.`                  | `Peran atau cakupan data Anda tidak mencakup aksi ini.`                         | Missing token or assigned-scope violation (`FORBIDDEN_SCOPE`)        |
| `TENANT_SCOPE_VIOLATION` | `This record belongs to another tenant.`                               | `Catatan ini milik tenant lain.`                                                | Record id belongs to another tenant                                  |
| `VALIDATION_FAILED`      | `Some fields are invalid. Check the highlighted inputs.`               | `Beberapa isian tidak valid. Periksa kolom yang ditandai.`                      | Field, cursor, filter or payload validation fails                    |
| `NOT_FOUND`              | `The requested record was not found.`                                  | `Data yang diminta tidak ditemukan.`                                            | Unknown vacancy, candidate, application, interview or offer id       |
| `CONFLICT_STATE`         | `This change conflicts with the current state. Refresh and try again.` | `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` | Stale stage update, non-evaluable interview, non-unread notification |
| `IDEMPOTENCY_CONFLICT`   | `This request was retried with different data. Reload and try again.`  | `Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi.`        | Same idempotency key reused with different payload                   |
| `RATE_LIMITED`           | `Too many requests.`                                                   | `Terlalu banyak permintaan.`                                                    | Login, confirm-password or API rate limit exceeded                   |
| `FIELD_RESTRICTED`       | `One or more fields are outside your allowed scope.`                   | `Satu atau lebih kolom di luar cakupan yang diizinkan.`                         | Payload attempts to write a restricted field                         |
| `SESSION_REVOKED`        | `Session has been revoked.`                                            | `Sesi telah dicabut.`                                                           | Session revoked by password change or admin                          |
| `INTERNAL_ERROR`         | `An unexpected server error occurred.`                                 | `Terjadi kesalahan server tak terduga.`                                         | Unexpected server failure                                            |
| `AUDIT_UNAVAILABLE`      | `Audit logging is unavailable.`                                        | `Pencatatan audit tidak tersedia.`                                              | Audit write cannot be recorded; mutation fails closed                |

:::
::: table {#tbl-hm-ts-errors-2 caption="Error codes (2 of 3): hiring and reporting"}

| Code                        | UI text (English)                                                    | UI text (Indonesian)                                                   | When it appears                                                                       |
| --------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `STAGE_TRANSITION_INVALID`  | `Application stage transition is not allowed.`                       | `Perpindahan tahap lamaran tidak diizinkan.`                           | Backward move, unskipped stage, terminal without reason, HIRED without accepted offer |
| `VACANCY_CLOSED`            | `Vacancy is not open for applications.`                              | `Lowongan tidak dibuka untuk lamaran.`                                 | Applying to a non-open vacancy (public portal)                                        |
| `DUPLICATE_APPLICATION`     | `An active application already exists for this vacancy.`             | `Sudah ada lamaran aktif untuk lowongan ini.`                          | Candidate applies twice to the same open vacancy                                      |
| `SCORECARD_INCOMPLETE`      | `All scorecard criteria must be scored.`                             | `Semua kriteria scorecard harus dinilai.`                              | Scorecard missing a criterion or vacancy has no criteria                              |
| `PIPELINE_CONFIG_INVALID`   | `Vacancy pipeline or scorecard configuration is invalid.`            | `Konfigurasi pipeline atau scorecard lowongan tidak valid.`            | Publish or update with invalid pipeline/scorecard (other roles)                       |
| `TEMPLATE_NOT_FOUND`        | `Offer template was not found.`                                      | `Templat penawaran tidak ditemukan.`                                   | Offer creation with a missing template (other roles)                                  |
| `CHANNEL_DISABLED`          | `Delivery channel is not enabled.`                                   | `Saluran pengiriman tidak diaktifkan.`                                 | WhatsApp offer delivery (other roles)                                                 |
| `IDENTITY_AMBIGUOUS`        | `The candidate matches multiple or conflicting existing identities.` | `Kandidat cocok dengan beberapa identitas yang ada atau bertentangan.` | Conversion matches multiple people (other roles)                                      |
| `EMPLOYMENT_INACTIVE`       | `Employment is not active.`                                          | `Data kepegawaian tidak aktif.`                                        | Conversion or people action on an inactive employment (other roles)                   |
| `REPORT_NOT_FOUND`          | `Report was not found.`                                              | `Laporan tidak ditemukan.`                                             | Unknown `/reports/[key]` or API report key                                            |
| `FILTER_NOT_ALLOWED`        | `One or more report filters are not allowed.`                        | `Satu atau lebih filter laporan tidak diizinkan.`                      | Filter key is not in the report definition                                            |
| `RANGE_TOO_LARGE`           | `The requested date range is too large.`                             | `Rentang tanggal yang diminta terlalu besar.`                          | Date range exceeds 366 days                                                           |
| `REPORT_VIEW_CONFLICT`      | `A saved view with this name already exists.`                        | `Tampilan tersimpan dengan nama ini sudah ada.`                        | Duplicate saved-view name for the same report                                         |
| `EXPORT_FORMAT_UNSUPPORTED` | `Only CSV and HTML exports are supported.`                           | `Hanya ekspor CSV dan HTML yang didukung.`                             | Export request with another format (not reachable for this role)                      |
| `EXPORT_NOT_READY`          | `Export artifact is not ready.`                                      | `Artefak ekspor belum siap.`                                           | Download before the job finishes (not reachable for this role)                        |
| `EXPORT_EXPIRED`            | `Export artifact has expired.`                                       | `Artefak ekspor sudah kedaluwarsa.`                                    | Download after expiry (not reachable for this role)                                   |
| `URL_EXPIRED`               | `This download link has expired. Prepare a new one.`                 | `Tautan unduhan sudah kedaluwarsa. Siapkan tautan baru.`               | Expired signed download token (not reachable for this role)                           |

:::
The server action error resolver also maps `FORBIDDEN_SCOPE` and
`TENANT_SCOPE_VIOLATION` to `errors.forbidden` (`You do not have permission
to do that.`/`Anda tidak punya izin untuk melakukan itu.`),
`VALIDATION_FAILED` and `CONFLICT_STATE` to their shorter UI keys, and any
unknown code to `errors.unexpected` (`Something went wrong. Try again.` /
`Terjadi kesalahan. Coba lagi.`).

::: table {#tbl-hm-ts-errors-3 caption="Error codes (3 of 3): attendance self-service"}

| Code                         | UI text (English)                                         | UI text (Indonesian)                                       | When it appears                                              |
| ---------------------------- | --------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ |
| `CAMERA_PERMISSION_REQUIRED` | `A camera photo is required for this attendance punch.`   | `Foto kamera wajib untuk absen ini.`                       | Check-in/out with photo required and no photo                |
| `GEOFENCE_NOT_CONFIGURED`    | `No geofence is configured for this site.`                | `Tidak ada geofence yang dikonfigurasi untuk lokasi ini.`  | Punch at a site without a geofence                           |
| `OUTSIDE_GEOFENCE`           | `Punch location is outside the site geofence.`            | `Lokasi absen berada di luar geofence lokasi.`             | Punch coordinates outside the allowed radius                 |
| `WFH_NOT_ELIGIBLE`           | `Employee is not eligible for work from home.`            | `Karyawan tidak memenuhi syarat untuk bekerja dari rumah.` | WFH mode selected but not eligible                           |
| `WFH_QUOTA_EXCEEDED`         | `Monthly work-from-home quota is exhausted.`              | `Kuota bekerja dari rumah bulanan sudah habis.`            | WFH quota for the month is used up                           |
| `NO_OPEN_CHECK_IN`           | `No open check-in was found.`                             | `Tidak ada check-in yang masih terbuka.`                   | Check-out without an open check-in                           |
| `CORRECTION_ALREADY_EXISTS`  | `A correction already exists for this attendance record.` | `Koreksi sudah ada untuk catatan absensi ini.`             | Duplicate PENDING correction for the same date and type      |
| `CORRECTION_WINDOW_EXPIRED`  | `The attendance correction window has expired.`           | `Jendela koreksi absensi sudah berakhir.`                  | Work date older than `ATTENDANCE.correction_window_days` (7) |

:::

## Frequently asked questions {#hiring-manager-faq}

**Why do the Vacancies, Pipeline, Candidates, Interviews and Offers pages all
show empty states?** The seed creates no vacancies, candidates, applications,
interviews or offers. A Recruiter or HR Admin must create and publish a
vacancy and assign `STC-00006` as its hiring manager. Until then the assigned
scope legitimately returns zero rows.
**Why does the dashboard not show user totals and charts?** The dashboard
shows those widgets only with `hris.identity.user.read`. The Hiring Manager
lacks it, so the personal fallback card is rendered instead.
**How do I get assigned to a vacancy?** A Recruiter or HR Admin edits the
vacancy and sets the `Hiring manager` field to the employee `STC-00006`. The
demo account is linked to that employee through its personal email.
**Why is there no `New vacancy` or `Edit` button?** Creating, editing,
publishing, holding, closing and archiving need `hris.hiring.vacancy.edit`,
which this role does not hold. The controls are not rendered.
**Why can't I open a vacancy or candidate URL sent to me?** The id is outside
the assigned vacancy scope (or belongs to another tenant), so the page helper
redirects to `/403`; an id that does not exist renders 404.
**Why does `/exports` redirect to `/403`?** The page guard first checks
`hris.report.view` (held) and then requires `hris.report.export` or
`hris.audit.read` (neither held). Use `/reports`.
**Why is the `Export` button disabled on report pages?** Requesting an export
needs `hris.report.export`; the page shows `You need permission to request
exports.` and the button stays disabled.
**Why does the performance rating report mask `Rating`?** The `rating` column
requires `hris.performance.cycle.read`. The report lists `Rating` in the
masked alert and omits the column from the table.
**Why can't I move an application to `Hired`?** Two rules apply: the target
stage needs a reason and the application must have an `ACCEPTED` offer. The
dialog returns `STAGE_TRANSITION_INVALID` with `accepted_offer_required` until
the candidate accepts the offer in the public portal.
**Why does a stage move ask for a reason?** Terminal targets (`HIRED` or any
stage flagged terminal) and the adverse statuses `REJECTED`/`WITHDRAWN`
require a reason, both in the dialog and on the server.
**Why is there no `Move` button on some candidate cards?** The button appears
only when you are the vacancy's assigned hiring manager, the application is
`In progress` and the vacancy has pipeline stages. Other roles or a terminal
application do not offer the move.
**Why can't I schedule or edit an interview?** Scheduling, updating and
cancelling need `hris.hiring.application.manage`; the Hiring Manager holds
only `hris.hiring.candidate.read` for the interviews list. Ask your Recruiter
to schedule or reschedule.
**Why does the Scorecard button appear but submission say forbidden?** The
button is shown for every non-cancelled/non-no-show interview because the role
holds `hris.hiring.scorecard.submit`, but the server also requires you to be
an assigned interviewer on that interview or the vacancy's hiring manager.
**Can I change a scorecard after submitting it?** Yes. Submitting again
replaces the same interview+interviewer scorecard as a new version and writes
`SCORECARD_RESUBMITTED` with the version before and after.
**Can I share a saved view?** No. The `Visibility` selector offers only
`Private`; sharing requires `hris.report.catalog.manage`. The dialog explains
the missing permission.
**Why is the offer salary shown as dots?** The role lacks `hris.salary.view`.
The offers list masks `offeredSalary` and the `salary` offer field and shows
`Offered salary is masked because your role cannot view salary fields.`
**Can I approve or manage offers?** No. This build has no offer approval
workflow, approval task or manage control on `/hiring/offers`, and the Hiring
Manager lacks `hris.hiring.offer.manage`. Offers are created and sent by users
holding that token — the Recruiter (`HRIS-ROLE-005`) and Platform Admin
(`HRIS-ROLE-001`) roles in the seeded registry; the candidate accepts or
declines in the portal. Your involvement is read-only review of assigned
offers/templates and the accepted-offer check on the move to `HIRED`.
**Why is there no screenshot for `Employee headcount`?**
The shared frozen-clock capture preload currently makes that route throw
`Date.UTC is not a function` and render the server error boundary, so the
manual deliberately ships no error-boundary image for it. In the app the
report renders one seeded aggregate row for `2026-12` (Engineering, `ACTIVE`,
`FULL_TIME`, headcount `12`); the report is documented field-by-field in
[Employee headcount state and capture
limitation](#hiring-manager-screen-report-headcount-error).
**Why does `/me/attendance` open when My attendance is not in the sidebar?**
The Me group is hidden because the navigation item requires
`hris.attendance.read`, but the page itself has no redirect: it shows the punch
card for a session with a linked employee. Attendance history and leave quota
sections are hidden without their permissions. The two session-only pages are
listed in [Reachable pages](#hiring-manager-pages-table).
**What can I do on `/me/attendance/corrections`?**
Submit a correction request for your own attendance (Work date, Correction
type, Proposed punch time, Reason) and read your own `My correction requests`
list. The action is `createCorrectionAction`; it requires a signed-in session
and a linked active employee, not a permission token. You cannot approve a
correction; `/approvals` redirects to `/403`.
**Why are some report column names in English on the Indonesian UI?** The
report column labels are English in both `en.json` and `id.json`; the product
displays them as `Name`, `Email`, `Stage`, `Status` and so on. The Indonesian
manual quotes those column names verbatim.
**Why is the Notifications page empty?** The seed creates no notification rows
for this demo account. Notifications appear when you are assigned as an
interviewer and an interview is scheduled, rescheduled, cancelled or reminded.
**Why is there no Delete account card in Security?** The page renders only the
two-factor authentication card; the `Danger zone` translations are present in
the message files but not used by this build.

## Troubleshooting checklist {#hiring-manager-troubleshooting-checklist}

1. Re-check the account email and the linked employee `STC-00006`.
2. Re-check that the vacancy is assigned to that employee and belongs to the
   seeded tenant `STC`.
3. Re-check the route against the reachable pages table and the forbidden
   list.
4. For disabled buttons, check whether the missing control is expected for
   this role; do not look for a way to bypass it.
5. For coded errors, note the code, the screen, the record id (do not include
   real personal data) and the time, then report to an HR Admin or Recruiter.
6. On the seeded baseline, confirm the empty state is expected before raising
   a defect.
7. For own-attendance actions, remember the 7-day correction window and that
   `/me/attendance` stays reachable even though the Me group is hidden.
