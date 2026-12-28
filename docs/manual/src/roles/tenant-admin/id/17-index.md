# Indeks dan referensi cepat {#tenant-admin-index}

Bab ini adalah indeks pencarian panduan Admin Tenant: peta dokumen, indeks rute,
setiap token izin beserta status kepemilikannya, indeks cepat kode kesalahan,
dan manifes tangkapan layar.

## Peta dokumen {#tenant-admin-doc-map}

::: table {#tbl-ta-docmap caption="Peta dokumen"}

| Bab                               | Jangkar                         | Isi                                                                                   |
| --------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------- |
| Sekilas peran                     | `#tenant-admin-overview`        | Fakta peran, kemampuan, daftar tidak dapat, cakupan tenant                            |
| Halaman dan tindakan terjangkau   | `#tenant-admin-pages`           | Peta navigasi, matriks izin, halaman, action, API, cakupan, batas                     |
| Alur kerja harian                 | `#tenant-admin-workflows`       | Tugas langkah demi langkah dengan gambar dan contoh API                               |
| Pemecahan masalah                 | `#tenant-admin-troubleshooting` | 403, keadaan kosong, validasi, kode kesalahan, FAQ                                    |
| Glosarium peran                   | `#tenant-admin-glossary`        | Kosakata khusus peran                                                                 |
| Referensi layar                   | `#tenant-admin-screens`         | Tur bidang-per-bidang dan keadaan untuk setiap layar                                  |
| Kemampuan tenant                  | `#tenant-admin-capabilities`    | Cakupan tenant, config, alur kerja, portal karier, org/master/dokumen, khusus layanan |
| Portal karier publik              | `#tenant-admin-public-careers`  | Halaman karier publik dan endpoint `/api/v1/public`, sesi, respons, kesalahan         |
| Bersama: Masuk ke aplikasi        | `#login`                        | Akun, masuk, keamanan sesi                                                            |
| Bersama: Navigasi dan model izin  | `#navigation-and-permissions`   | Grup sidebar, peran, cakupan, 403                                                     |
| Bersama: Kesalahan umum           | `#common-errors`                | Kesalahan HTTP dan formulir umum                                                      |
| Bersama: Glosarium                | `#glossary`                     | Kosakata bersama                                                                      |
| Bersama: Konvensi tangkapan layar | `#screenshot-conventions`       | Harness tangkapan, anotasi, dan aturan privasi                                        |

:::

## Indeks rute {#tenant-admin-route-index}

::: table {#tbl-ta-route-index-1 caption="Indeks rute — rute internal Admin Tenant"}

| Rute                         | Tujuan                                                  | Akses                                   |
| ---------------------------- | ------------------------------------------------------- | --------------------------------------- |
| `/admin/access`              | Hibah dan pembaruan cakupan akses                       | `hris.identity.access.manage`           |
| `/admin/audit`               | Pencarian dan detail jejak audit tenant                 | `hris.audit.read`                       |
| `/admin/roles`               | Peran sistem dan tenant                                 | `hris.identity.role.read`               |
| `/admin/roles/[id]`          | Detail peran dan izin per modul                         | `hris.identity.role.read`               |
| `/admin/users`               | Pengguna tenant, aksi status, penetapan peran           | `hris.identity.user.read`               |
| `/dashboard`                 | Dasbor peran                                            | `hris.identity.user.read`               |
| `/exports`                   | Pekerjaan ekspor dan unduhan                            | `hris.report.view` + token ekspor/audit |
| `/notifications`             | Notifikasi sendiri                                      | sesi                                    |
| `/organization`              | Struktur organisasi dan data master                     | `hris.org.read` + baca master           |
| `/reports`                   | Katalog laporan (4 laporan terlihat)                    | `hris.report.view`                      |
| `/reports/[key]`             | Detail laporan, tampilan tersimpan, dan ekspor          | `hris.report.view` + token definisi     |
| `/settings`                  | Mengalihkan ke `/settings/profile`                      | sesi                                    |
| `/settings/appearance`       | Tampilan dan bahasa                                     | sesi                                    |
| `/settings/password`         | Perubahan kata sandi                                    | sesi                                    |
| `/settings/profile`          | Pengaturan profil sendiri                               | sesi                                    |
| `/settings/security`         | Autentikasi dua faktor                                  | sesi                                    |
| `/me/attendance`             | Kartu absen mandiri langsung                            | sesi (karyawan tertaut)                 |
| `/me/attendance/corrections` | Formulir dan daftar permintaan koreksi mandiri langsung | sesi (karyawan tertaut)                 |
| `/403`                       | Akses ditolak                                           | rute publik                             |

:::

::: table {#tbl-ta-route-index-2 caption="Indeks rute — rute karier publik dan autentikasi"}

| Rute                             | Tujuan                                   | Akses                                        |
| -------------------------------- | ---------------------------------------- | -------------------------------------------- |
| `/careers/[tenant]`              | Daftar posisi terbuka publik             | publik                                       |
| `/careers/[tenant]/jobs/[id]`    | Detail lowongan publik dan kartu lamaran | publik; formulir lamaran butuh sesi kandidat |
| `/careers/[tenant]/me/profile`   | Profil kandidat dan lamaran              | sesi; CANDIDATE tenant yang sama             |
| `/login`                         | Masuk                                    | publik                                       |
| `/forgot-password`               | Minta reset kata sandi                   | publik                                       |
| `/reset-password`                | Atur kata sandi baru                     | publik                                       |
| `/verify-email`                  | Verifikasi alamat email                  | publik                                       |
| `/two-factor`                    | Tantangan faktor kedua                   | publik                                       |
| `/api/health`                    | Pemeriksaan kesehatan                    | publik                                       |
| `/api/v1/public/[tenantCode]/**` | API karier publik (7 endpoint)           | publik / CANDIDATE tenant yang sama          |

:::

## Indeks token izin {#tenant-admin-permission-index}

Semua 100 token terdaftar beserta apakah `HRIS-ROLE-002` memegangnya. 23 token
yang diberikan dan 77 yang tidak diberikan dijelaskan di [Matriks
izin](#tenant-admin-permissions).

::: table {#tbl-ta-perm-index-1 caption="Token izin dan status kepemilikan (1 dari 4)"}

| Token                               | Dipegang | Modul        |
| ----------------------------------- | -------- | ------------ |
| `hris.identity.user.read`           | Ya       | identity     |
| `hris.identity.user.manage`         | Ya       | identity     |
| `hris.identity.role.read`           | Ya       | identity     |
| `hris.identity.role.manage`         | Ya       | identity     |
| `hris.identity.permission.read`     | Ya       | identity     |
| `hris.identity.link.manage`         | Ya       | identity     |
| `hris.identity.access.manage`       | Ya       | identity     |
| `hris.identity.impersonate`         | Tidak    | identity     |
| `hris.identity.mfa.admin`           | Tidak    | identity     |
| `hris.audit.read`                   | Ya       | audit        |
| `hris.config.manage`                | Ya       | config       |
| `hris.workflow.config`              | Ya       | workflow     |
| `hris.workflow.cancel`              | Tidak    | workflow     |
| `hris.workflow.delegate`            | Tidak    | workflow     |
| `hris.workflow.force_close`         | Tidak    | workflow     |
| `hris.document.read`                | Ya       | document     |
| `hris.document.upload`              | Ya       | document     |
| `hris.document.manage`              | Ya       | document     |
| `hris.notification.template.manage` | Tidak    | notification |
| `hris.report.view`                  | Ya       | report       |
| `hris.report.export`                | Ya       | report       |
| `hris.report.catalog.manage`        | Ya       | report       |
| `hris.export`                       | Ya       | platform     |
| `hris.employee.read`                | Tidak    | employee     |
| `hris.employee.create`              | Tidak    | employee     |

:::

::: table {#tbl-ta-perm-index-2 caption="Token izin dan status kepemilikan (2 dari 4)"}

| Token                                | Dipegang | Modul      |
| ------------------------------------ | -------- | ---------- |
| `hris.employee.update`               | Tidak    | employee   |
| `hris.employee.purge`                | Tidak    | employee   |
| `hris.self.read`                     | Tidak    | self       |
| `hris.self.update`                   | Tidak    | self       |
| `hris.timeline.read`                 | Tidak    | timeline   |
| `hris.org.read`                      | Ya       | org        |
| `hris.org.manage`                    | Ya       | org        |
| `hris.position.read`                 | Tidak    | position   |
| `hris.position.manage`               | Tidak    | position   |
| `hris.master.read`                   | Ya       | master     |
| `hris.master.manage`                 | Ya       | master     |
| `hris.assignment.manage`             | Tidak    | assignment |
| `hris.event.create`                  | Tidak    | event      |
| `hris.numbering.configure`           | Ya       | numbering  |
| `hris.bulk.import`                   | Tidak    | bulk       |
| `hris.bulk.export`                   | Tidak    | bulk       |
| `hris.onboarding.read`               | Tidak    | onboarding |
| `hris.onboarding.manage`             | Tidak    | onboarding |
| `hris.onboarding.waive`              | Tidak    | onboarding |
| `hris.attendance.read`               | Tidak    | attendance |
| `hris.attendance.schedule.manage`    | Tidak    | attendance |
| `hris.attendance.site.manage`        | Tidak    | attendance |
| `hris.attendance.policy.manage`      | Tidak    | attendance |
| `hris.attendance.correction.approve` | Tidak    | attendance |
| `hris.attendance.correction.admin`   | Tidak    | attendance |

:::

::: table {#tbl-ta-perm-index-3 caption="Token izin dan status kepemilikan (3 dari 4)"}

| Token                              | Dipegang | Modul      |
| ---------------------------------- | -------- | ---------- |
| `hris.attendance.event.ingest`     | Tidak    | attendance |
| `hris.leave.read`                  | Tidak    | leave      |
| `hris.leave.request`               | Tidak    | leave      |
| `hris.leave.approve`               | Tidak    | leave      |
| `hris.leave.override`              | Tidak    | leave      |
| `hris.leave.policy.manage`         | Tidak    | leave      |
| `hris.leave.balance.adjust`        | Tidak    | leave      |
| `hris.payroll.period.read`         | Tidak    | payroll    |
| `hris.payroll.period.manage`       | Tidak    | payroll    |
| `hris.payroll.component.read`      | Tidak    | payroll    |
| `hris.payroll.component.manage`    | Tidak    | payroll    |
| `hris.payroll.compensation.read`   | Tidak    | payroll    |
| `hris.payroll.compensation.manage` | Tidak    | payroll    |
| `hris.payroll.run.read`            | Tidak    | payroll    |
| `hris.payroll.run.execute`         | Tidak    | payroll    |
| `hris.payroll.run.verify`          | Tidak    | payroll    |
| `hris.payroll.run.approve`         | Tidak    | payroll    |
| `hris.payroll.finance.signoff`     | Tidak    | payroll    |
| `hris.payroll.finalize`            | Tidak    | payroll    |
| `hris.payroll.paid`                | Tidak    | payroll    |
| `hris.payroll.adjust`              | Tidak    | payroll    |
| `hris.payroll.adjustment.read`     | Tidak    | payroll    |
| `hris.payroll.payslip.read`        | Tidak    | payroll    |
| `hris.payroll.monthlyvalue.read`   | Tidak    | payroll    |
| `hris.payroll.integration.manage`  | Tidak    | payroll    |

:::

::: table {#tbl-ta-perm-index-4 caption="Token izin dan status kepemilikan (4 dari 4)"}

| Token                                 | Dipegang | Modul           |
| ------------------------------------- | -------- | --------------- |
| `hris.salary.view`                    | Tidak    | salary          |
| `hris.statutory.view`                 | Tidak    | statutory       |
| `hris.hiring.vacancy.read`            | Tidak    | hiring          |
| `hris.hiring.vacancy.edit`            | Tidak    | hiring          |
| `hris.hiring.config.manage`           | Tidak    | hiring          |
| `hris.hiring.candidate.read`          | Tidak    | hiring          |
| `hris.hiring.application.manage`      | Tidak    | hiring          |
| `hris.hiring.scorecard.submit`        | Tidak    | hiring          |
| `hris.hiring.offer.manage`            | Tidak    | hiring          |
| `hris.hiring.convert`                 | Tidak    | hiring          |
| `hris.hiring.portal.manage`           | Ya       | hiring          |
| `hris.performance.cycle.read`         | Tidak    | performance     |
| `hris.performance.cycle.manage`       | Tidak    | performance     |
| `hris.performance.goal.manage`        | Tidak    | performance     |
| `hris.performance.assessment.self`    | Tidak    | performance     |
| `hris.performance.assessment.manager` | Tidak    | performance     |
| `hris.performance.assessment.peer`    | Tidak    | performance     |
| `hris.performance.calibrate`          | Tidak    | performance     |
| `hris.competency.framework.manage`    | Tidak    | competency      |
| `hris.competency.mapping.manage`      | Tidak    | competency      |
| `hris.competency.gap.read`            | Tidak    | competency      |
| `hris.developmentplan.manage`         | Tidak    | developmentplan |
| `hris.developmentplan.approve`        | Tidak    | developmentplan |
| `hris.careerpath.manage`              | Tidak    | careerpath      |
| `hris.talent.review`                  | Tidak    | talent          |

:::

## Indeks kode kesalahan {#tenant-admin-code-index}

::: table {#tbl-ta-code-index-1 caption="Kode kesalahan (1 dari 3)"}

| Kode                             | Rujukan cepat                       |
| -------------------------------- | ----------------------------------- |
| `SELF_ESCALATION_FORBIDDEN`      | Lihat #tenant-admin-errors-identity |
| `SEPARATION_OF_DUTIES_VIOLATION` | Lihat #tenant-admin-errors-identity |
| `CANNOT_MODIFY_SELF`             | Lihat #tenant-admin-errors-identity |
| `CANNOT_IMPERSONATE_SELF`        | Lihat #tenant-admin-errors-identity |
| `IMPERSONATION_ACTIVE`           | Lihat #tenant-admin-errors-identity |
| `IMPERSONATION_INACTIVE_TARGET`  | Lihat #tenant-admin-errors-identity |
| `immutableRole`                  | Lihat #tenant-admin-errors-identity |
| `defaultRole`                    | Lihat #tenant-admin-errors-identity |
| `roleInUse`                      | Lihat #tenant-admin-errors-identity |
| `ROLE_CODE_IN_USE`               | Lihat #tenant-admin-errors-identity |
| `ROLE_ALREADY_ASSIGNED`          | Lihat #tenant-admin-errors-identity |
| `ROLE_ALREADY_REVOKED`           | Lihat #tenant-admin-errors-identity |
| `userNotFound`                   | Lihat #tenant-admin-errors-identity |
| `roleNotFound`                   | Lihat #tenant-admin-errors-identity |
| `INVALID_COMPANY`                | Lihat #tenant-admin-errors-identity |
| `INVALID_PERMISSION`             | Lihat #tenant-admin-errors-identity |
| `INVALID_SCOPE_COMPANY`          | Lihat #tenant-admin-errors-identity |
| `INVALID_SCOPE_ORG_UNIT`         | Lihat #tenant-admin-errors-identity |
| `UNAUTHORIZED`                   | Lihat #tenant-admin-errors-identity |
| `SESSION_REVOKED`                | Lihat #tenant-admin-errors-identity |
| `FORBIDDEN_SCOPE`                | Lihat #tenant-admin-errors-identity |
| `TENANT_SCOPE_VIOLATION`         | Lihat #tenant-admin-errors-identity |
| `IDEMPOTENCY_CONFLICT`           | Lihat #tenant-admin-errors-identity |
| `CONFLICT_STATE`                 | Lihat #tenant-admin-errors-identity |
| `VALIDATION_FAILED`              | Lihat #tenant-admin-errors-identity |
| `NOT_FOUND`                      | Lihat #tenant-admin-errors-identity |
| `RATE_LIMITED`                   | Lihat #tenant-admin-errors-identity |

:::

::: table {#tbl-ta-code-index-2 caption="Kode kesalahan (2 dari 3)"}

| Kode                             | Rujukan cepat                        |
| -------------------------------- | ------------------------------------ |
| `ORG_CYCLE_DETECTED`             | Lihat #tenant-admin-errors-org       |
| `ORG_DEPTH_EXCEEDED`             | Lihat #tenant-admin-errors-org       |
| `ORG_UNIT_CODE_CONFLICT`         | Lihat #tenant-admin-errors-org       |
| `MASTER_IN_USE`                  | Lihat #tenant-admin-errors-org       |
| `ASSIGNMENT_CONFLICT`            | Lihat #tenant-admin-errors-org       |
| `EMPLOYEE_DUPLICATE`             | Lihat #tenant-admin-errors-org       |
| `EMPLOYEE_CODE_CONFLICT`         | Lihat #tenant-admin-errors-org       |
| `MANAGER_INACTIVE`               | Lihat #tenant-admin-errors-org       |
| `SELF_MANAGER_INVALID`           | Lihat #tenant-admin-errors-org       |
| `organization.field.invalidRank` | Lihat #tenant-admin-errors-org       |
| `REPORT_NOT_FOUND`               | Lihat #tenant-admin-errors-reporting |
| `FILTER_NOT_ALLOWED`             | Lihat #tenant-admin-errors-reporting |
| `RANGE_TOO_LARGE`                | Lihat #tenant-admin-errors-reporting |
| `REPORT_VIEW_CONFLICT`           | Lihat #tenant-admin-errors-reporting |
| `EXPORT_NOT_READY`               | Lihat #tenant-admin-errors-reporting |
| `EXPORT_EXPIRED`                 | Lihat #tenant-admin-errors-reporting |
| `EXPORT_FORMAT_UNSUPPORTED`      | Lihat #tenant-admin-errors-reporting |
| `URL_EXPIRED`                    | Lihat #tenant-admin-errors-reporting |
| `DOCUMENT_TYPE_NOT_ALLOWED`      | Lihat #tenant-admin-errors-reporting |
| `WORKFLOW_TYPE_UNDEFINED`        | Lihat #tenant-admin-errors-identity  |
| `PIPELINE_CONFIG_INVALID`        | Lihat #tenant-admin-errors-identity  |
| `INVALID_CURSOR`                 | Lihat #tenant-admin-errors-identity  |

:::

::: table {#tbl-ta-code-index-3 caption="Kode kesalahan (3 dari 3)"}

| Kode                         | Rujukan cepat                        |
| ---------------------------- | ------------------------------------ |
| `errors.incorrectPassword`   | Lihat #tenant-admin-errors-reporting |
| `errors.emailInUse`          | Lihat #tenant-admin-errors-reporting |
| `errors.invalidCode`         | Lihat #tenant-admin-errors-reporting |
| `errors.twoFactorNotEnabled` | Lihat #tenant-admin-errors-reporting |
| `errors.smtpNotConfigured`   | Lihat #tenant-admin-errors-reporting |
| `errors.accountInactive`     | Lihat #tenant-admin-errors-reporting |
| `errors.tooManyRequests`     | Lihat #tenant-admin-errors-reporting |
| `CORRECTION_ALREADY_EXISTS`  | Lihat #tenant-admin-errors-self      |
| `CORRECTION_WINDOW_EXPIRED`  | Lihat #tenant-admin-errors-self      |
| `CAMERA_PERMISSION_REQUIRED` | Lihat #tenant-admin-errors-self      |
| `GEOFENCE_NOT_CONFIGURED`    | Lihat #tenant-admin-errors-self      |
| `OUTSIDE_GEOFENCE`           | Lihat #tenant-admin-errors-self      |
| `WFH_NOT_ELIGIBLE`           | Lihat #tenant-admin-errors-self      |
| `WFH_QUOTA_EXCEEDED`         | Lihat #tenant-admin-errors-self      |
| `NO_OPEN_CHECK_IN`           | Lihat #tenant-admin-errors-self      |
| `VACANCY_CLOSED`             | Lihat #tenant-admin-errors-identity  |
| `DUPLICATE_APPLICATION`      | Lihat #tenant-admin-errors-identity  |
| `STAGE_TRANSITION_INVALID`   | Lihat #tenant-admin-errors-identity  |
| `SCORECARD_INCOMPLETE`       | Lihat #tenant-admin-errors-identity  |

:::

## Manifes tangkapan layar {#tenant-admin-index-shots}

Peran ini mengirimkan **24 shot** di `screenshots.json` — 15 biasa (desktop +
mobile, EN + ID = 60 WebP) dan 9 beranotasi (desktop, EN + ID; masing-masing
menghasilkan berkas biasa dan `.annotated.webp` = 36 WebP) — **96 berkas WebP
yang di-commit** di
`docs/manual/src/roles/tenant-admin/assets/screenshots/<locale>/<viewport>/`.
Manifes tambahan `screenshots-me-attendance.json` menambahkan halaman langsung
khusus sesi `/me/attendance` (desktop, mobile; EN, ID = **4 berkas WebP yang
di-commit**), sehingga total **100 berkas WebP yang di-commit**. Semua 96 aset
manifes direproduksi byte-per-byte pada baseline DB dev seed tetap (87 tabel,
rowsum 1010, digest `1a508b54496722b7`); empat aset tambahan `me-attendance`
direproduksi byte-per-byte pada baseline tetap saat tangkapan ulang (87 tabel,
rowsum 1029, digest `57d454a12df83942`) dengan jam beku menampilkan
`2026-01-01 · Asia/Jakarta`.

::: table {#tbl-ta-shots-1 caption="Manifes tangkapan layar — shot biasa"}

| Shot                   | Rute                              | Varian                   | Beranotasi |
| ---------------------- | --------------------------------- | ------------------------ | ---------- |
| `dashboard`            | `/dashboard`                      | desktop, mobile / en, id | —          |
| `admin-users`          | `/admin/users`                    | desktop, mobile / en, id | —          |
| `admin-roles`          | `/admin/roles`                    | desktop, mobile / en, id | —          |
| `admin-access`         | `/admin/access`                   | desktop, mobile / en, id | —          |
| `admin-audit`          | `/admin/audit`                    | desktop, mobile / en, id | —          |
| `organization-tree`    | `/organization`                   | desktop, mobile / en, id | —          |
| `organization-masters` | `/organization?tab=masters`       | desktop, mobile / en, id | —          |
| `reports-catalog`      | `/reports`                        | desktop, mobile / en, id | —          |
| `reports-detail`       | `/reports/identity.access_review` | desktop, mobile / en, id | —          |
| `exports`              | `/exports`                        | desktop, mobile / en, id | —          |
| `notifications`        | `/notifications`                  | desktop, mobile / en, id | —          |
| `settings-profile`     | `/settings/profile`               | desktop, mobile / en, id | —          |
| `settings-security`    | `/settings/security`              | desktop, mobile / en, id | —          |
| `settings-password`    | `/settings/password`              | desktop, mobile / en, id | —          |
| `settings-appearance`  | `/settings/appearance`            | desktop, mobile / en, id | —          |

:::

::: table {#tbl-ta-shots-2 caption="Manifes tangkapan layar — shot beranotasi"}

| Shot                          | Rute                 | Varian           | Beranotasi                     |
| ----------------------------- | -------------------- | ---------------- | ------------------------------ |
| `dashboard-annotated`         | `/dashboard`         | desktop / en, id | ya (biasa + `.annotated.webp`) |
| `admin-users-annotated`       | `/admin/users`       | desktop / en, id | ya (biasa + `.annotated.webp`) |
| `admin-roles-annotated`       | `/admin/roles`       | desktop / en, id | ya (biasa + `.annotated.webp`) |
| `admin-access-annotated`      | `/admin/access`      | desktop / en, id | ya (biasa + `.annotated.webp`) |
| `organization-annotated`      | `/organization`      | desktop / en, id | ya (biasa + `.annotated.webp`) |
| `reports-catalog-annotated`   | `/reports`           | desktop / en, id | ya (biasa + `.annotated.webp`) |
| `settings-security-annotated` | `/settings/security` | desktop / en, id | ya (biasa + `.annotated.webp`) |
| `notifications-annotated`     | `/notifications`     | desktop / en, id | ya (biasa + `.annotated.webp`) |
| `exports-annotated`           | `/exports`           | desktop / en, id | ya (biasa + `.annotated.webp`) |

:::
