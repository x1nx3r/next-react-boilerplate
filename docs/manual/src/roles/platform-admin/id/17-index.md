# Indeks dan rujukan cepat {#platform-admin-index}

Bab ini adalah indeks rujukan untuk panduan Admin Platform: peta dokumen, indeks rute lengkap, setiap token izin yang dipegang peran, indeks cepat kode kesalahan, dan manifes tangkapan layar.

## Peta dokumen {#platform-admin-doc-map}

::: table {#tbl-pa-docmap caption="Peta dokumen"}

| Bab                        | Anchor                            | Isi                                                                           |
| -------------------------- | --------------------------------- | ----------------------------------------------------------------------------- |
| Sekilas peran              | `#platform-admin-overview`        | Fakta peran, kemampuan, daftar tidak bisa, cakupan                            |
| Halaman dan aksi           | `#platform-admin-pages`           | Peta navigasi, matriks izin, halaman, aksi, API, cakupan                      |
| Alur kerja harian          | `#platform-admin-workflows`       | Tugas langkah demi langkah dengan gambar                                      |
| Pemecahan masalah          | `#platform-admin-troubleshooting` | 403, status kosong, validasi, kode kesalahan, FAQ                             |
| Glosarium peran            | `#platform-admin-glossary`        | Kosakata khusus peran                                                         |
| Referensi layar            | `#platform-admin-screens`         | Tur per kolom dan status setiap layar                                         |
| Kemampuan platform         | `#platform-admin-platform`        | Tenancy, konfigurasi, alur kerja, penomoran, permukaan layanan                |
| Portal karier publik       | `#platform-admin-public-careers`  | Halaman karier publik dan endpoint `/api/v1/public`, sesi, respons, kesalahan |
| Bersama: Masuk             | `#login`                          | Akun, masuk, keamanan sesi                                                    |
| Bersama: Navigasi dan izin | `#navigation-and-permissions`     | Grup sidebar, peran, cakupan, 403                                             |
| Bersama: Kesalahan umum    | `#common-errors`                  | Kesalahan HTTP dan formulir umum                                              |
| Bersama: Glosarium         | `#glossary`                       | Kosakata bersama                                                              |

:::

## Indeks rute {#platform-admin-route-index}

::: table {#tbl-pa-route-index-1 caption="Indeks rute A–M"}

| Rute                                   | Tujuan                            |
| -------------------------------------- | --------------------------------- |
| `/admin/access`                        | Hibah dan pembaruan cakupan akses |
| `/admin/audit`                         | Pencarian dan detail jejak audit  |
| `/admin/roles`                         | Peran sistem dan tenant           |
| `/admin/roles/[id]`                    | Detail peran dan izin per modul   |
| `/admin/users`                         | Akun pengguna, peran, penyamaran  |
| `/approvals`                           | Tugas persetujuan yang ditugaskan |
| `/approvals/[id]`                      | Detail dan keputusan persetujuan  |
| `/attendance`                          | Situs, shift, dan jadwal          |
| `/attendance/corrections`              | Antrean koreksi                   |
| `/attendance/days`                     | Hari kehadiran                    |
| `/attendance/exceptions`               | Pengecualian kehadiran            |
| `/corrections/[correctionId]/decision` | Keputusan koreksi                 |
| `/corrections/bulk`                    | Koreksi massal                    |
| `/dashboard`                           | Dasbor peran                      |
| `/exports`                             | Pekerjaan ekspor dan unduhan      |
| `/hiring/candidates`                   | Daftar kandidat                   |
| `/hiring/candidates/[id]`              | Detail kandidat                   |
| `/hiring/interviews`                   | Wawancara dan scorecard           |
| `/hiring/offers`                       | Penawaran dan templat             |
| `/hiring/pipeline`                     | Papan pipeline                    |
| `/hiring/vacancies`                    | Lowongan                          |
| `/hiring/vacancies/[id]`               | Detail dan konfigurasi lowongan   |
| `/me/attendance`                       | Kehadiran dan pukulan sendiri     |
| `/me/attendance/corrections`           | Koreksi kehadiran sendiri         |
| `/me/leave`                            | Saldo dan permintaan cuti sendiri |
| `/me/leave/new`                        | Minta cuti                        |
| `/me/payslips`                         | Slip gaji sendiri                 |

:::

::: table {#tbl-pa-route-index-2 caption="Indeks rute N–Z"}

| Rute                       | Tujuan                                     |
| -------------------------- | ------------------------------------------ |
| `/me/profile`              | Profil karyawan sendiri                    |
| `/notifications`           | Daftar notifikasi dan status baca          |
| `/organization`            | Struktur, jabatan, dan data master         |
| `/payroll`                 | Periode dan proses penggajian              |
| `/payroll/adjustments`     | Penyesuaian penggajian                     |
| `/payroll/payslips`        | Daftar slip gaji                           |
| `/payroll/payslips/[id]`   | Detail slip gaji                           |
| `/payroll/runs/[id]`       | Detail dan siklus proses                   |
| `/payslips/[id]`           | Slip gaji cetak                            |
| `/people`                  | Direktori karyawan                         |
| `/people/[id]`             | Rekaman karyawan                           |
| `/people/new`              | Karyawan baru                              |
| `/performance`             | Siklus kinerja                             |
| `/performance/career`      | Jalur karier                               |
| `/performance/competency`  | Manajemen kompetensi                       |
| `/performance/cycles/[id]` | Detail siklus                              |
| `/performance/development` | Rencana pengembangan                       |
| `/performance/my`          | Kinerja saya                               |
| `/performance/team`        | Tinjauan tim                               |
| `/reports`                 | Katalog laporan                            |
| `/reports/[key]`           | Detail laporan, tampilan tersimpan, ekspor |
| `/settings`                | Mengalihkan ke /settings/profile           |
| `/settings/appearance`     | Tampilan dan bahasa                        |
| `/settings/password`       | Ubah kata sandi                            |
| `/settings/profile`        | Pengaturan profil sendiri                  |
| `/settings/security`       | Autentikasi dua faktor                     |

:::

## Indeks token izin {#platform-admin-permission-index}

::: table {#tbl-pa-perm-index-1 caption="Token izin (1 dari 4)"}

| Token                                | Keluarga                |
| ------------------------------------ | ----------------------- |
| `hris.assignment.manage`             | Karyawan dan organisasi |
| `hris.attendance.correction.admin`   | Kehadiran dan cuti      |
| `hris.attendance.correction.approve` | Kehadiran dan cuti      |
| `hris.attendance.event.ingest`       | Kehadiran dan cuti      |
| `hris.attendance.policy.manage`      | Kehadiran dan cuti      |
| `hris.attendance.read`               | Kehadiran dan cuti      |
| `hris.attendance.schedule.manage`    | Kehadiran dan cuti      |
| `hris.attendance.site.manage`        | Kehadiran dan cuti      |
| `hris.audit.read`                    | Identitas dan platform  |
| `hris.bulk.export`                   | Karyawan dan organisasi |
| `hris.bulk.import`                   | Karyawan dan organisasi |
| `hris.careerpath.manage`             | Kinerja                 |
| `hris.competency.framework.manage`   | Kinerja                 |
| `hris.competency.gap.read`           | Kinerja                 |
| `hris.competency.mapping.manage`     | Kinerja                 |
| `hris.config.manage`                 | Identitas dan platform  |
| `hris.developmentplan.approve`       | Kinerja                 |
| `hris.developmentplan.manage`        | Kinerja                 |
| `hris.document.manage`               | Identitas dan platform  |
| `hris.document.read`                 | Identitas dan platform  |
| `hris.document.upload`               | Identitas dan platform  |
| `hris.employee.create`               | Karyawan dan organisasi |
| `hris.employee.purge`                | Karyawan dan organisasi |
| `hris.employee.read`                 | Karyawan dan organisasi |
| `hris.employee.update`               | Karyawan dan organisasi |

:::

::: table {#tbl-pa-perm-index-2 caption="Token izin (2 dari 4)"}

| Token                            | Keluarga                |
| -------------------------------- | ----------------------- |
| `hris.event.create`              | Karyawan dan organisasi |
| `hris.export`                    | Identitas dan platform  |
| `hris.hiring.application.manage` | Perekrutan              |
| `hris.hiring.candidate.read`     | Perekrutan              |
| `hris.hiring.config.manage`      | Perekrutan              |
| `hris.hiring.convert`            | Perekrutan              |
| `hris.hiring.offer.manage`       | Perekrutan              |
| `hris.hiring.portal.manage`      | Perekrutan              |
| `hris.hiring.scorecard.submit`   | Perekrutan              |
| `hris.hiring.vacancy.edit`       | Perekrutan              |
| `hris.hiring.vacancy.read`       | Perekrutan              |
| `hris.identity.access.manage`    | Identitas dan platform  |
| `hris.identity.impersonate`      | Identitas dan platform  |
| `hris.identity.link.manage`      | Identitas dan platform  |
| `hris.identity.mfa.admin`        | Identitas dan platform  |
| `hris.identity.permission.read`  | Identitas dan platform  |
| `hris.identity.role.manage`      | Identitas dan platform  |
| `hris.identity.role.read`        | Identitas dan platform  |
| `hris.identity.user.manage`      | Identitas dan platform  |
| `hris.identity.user.read`        | Identitas dan platform  |
| `hris.leave.approve`             | Kehadiran dan cuti      |
| `hris.leave.balance.adjust`      | Kehadiran dan cuti      |
| `hris.leave.override`            | Kehadiran dan cuti      |
| `hris.leave.policy.manage`       | Kehadiran dan cuti      |
| `hris.leave.read`                | Kehadiran dan cuti      |

:::

::: table {#tbl-pa-perm-index-3 caption="Token izin (3 dari 4)"}

| Token                               | Keluarga                |
| ----------------------------------- | ----------------------- |
| `hris.leave.request`                | Kehadiran dan cuti      |
| `hris.master.manage`                | Karyawan dan organisasi |
| `hris.master.read`                  | Karyawan dan organisasi |
| `hris.notification.template.manage` | Identitas dan platform  |
| `hris.numbering.configure`          | Identitas dan platform  |
| `hris.onboarding.manage`            | Karyawan dan organisasi |
| `hris.onboarding.read`              | Karyawan dan organisasi |
| `hris.onboarding.waive`             | Karyawan dan organisasi |
| `hris.org.manage`                   | Karyawan dan organisasi |
| `hris.org.read`                     | Karyawan dan organisasi |
| `hris.payroll.adjust`               | Penggajian              |
| `hris.payroll.adjustment.read`      | Penggajian              |
| `hris.payroll.compensation.manage`  | Penggajian              |
| `hris.payroll.compensation.read`    | Penggajian              |
| `hris.payroll.component.manage`     | Penggajian              |
| `hris.payroll.component.read`       | Penggajian              |
| `hris.payroll.finalize`             | Penggajian              |
| `hris.payroll.finance.signoff`      | Penggajian              |
| `hris.payroll.integration.manage`   | Penggajian              |
| `hris.payroll.monthlyvalue.read`    | Penggajian              |
| `hris.payroll.paid`                 | Penggajian              |
| `hris.payroll.payslip.read`         | Penggajian              |
| `hris.payroll.period.manage`        | Penggajian              |
| `hris.payroll.period.read`          | Penggajian              |
| `hris.payroll.run.approve`          | Penggajian              |

:::

::: table {#tbl-pa-perm-index-4 caption="Token izin (4 dari 4)"}

| Token                                 | Keluarga                |
| ------------------------------------- | ----------------------- |
| `hris.payroll.run.execute`            | Penggajian              |
| `hris.payroll.run.read`               | Penggajian              |
| `hris.payroll.run.verify`             | Penggajian              |
| `hris.performance.assessment.manager` | Kinerja                 |
| `hris.performance.assessment.peer`    | Kinerja                 |
| `hris.performance.assessment.self`    | Kinerja                 |
| `hris.performance.calibrate`          | Kinerja                 |
| `hris.performance.cycle.manage`       | Kinerja                 |
| `hris.performance.cycle.read`         | Kinerja                 |
| `hris.performance.goal.manage`        | Kinerja                 |
| `hris.position.manage`                | Karyawan dan organisasi |
| `hris.position.read`                  | Karyawan dan organisasi |
| `hris.report.catalog.manage`          | Identitas dan platform  |
| `hris.report.export`                  | Identitas dan platform  |
| `hris.report.view`                    | Identitas dan platform  |
| `hris.salary.view`                    | Penggajian              |
| `hris.self.read`                      | Karyawan dan organisasi |
| `hris.self.update`                    | Karyawan dan organisasi |
| `hris.statutory.view`                 | Penggajian              |
| `hris.talent.review`                  | Kinerja                 |
| `hris.timeline.read`                  | Karyawan dan organisasi |
| `hris.workflow.cancel`                | Identitas dan platform  |
| `hris.workflow.config`                | Identitas dan platform  |
| `hris.workflow.delegate`              | Identitas dan platform  |
| `hris.workflow.force_close`           | Identitas dan platform  |

:::

## Indeks kode kesalahan {#platform-admin-code-index}

::: table {#tbl-pa-code-index-1 caption="Kode kesalahan (1 dari 2)"}

| Kode                             | Rujukan cepat                     |
| -------------------------------- | --------------------------------- |
| `SELF_ESCALATION_FORBIDDEN`      | Lihat #platform-admin-error-codes |
| `SEPARATION_OF_DUTIES_VIOLATION` | Lihat #platform-admin-error-codes |
| `CANNOT_MODIFY_SELF`             | Lihat #platform-admin-error-codes |
| `CANNOT_IMPERSONATE_SELF`        | Lihat #platform-admin-error-codes |
| `IMPERSONATION_ACTIVE`           | Lihat #platform-admin-error-codes |
| `IMPERSONATION_INACTIVE_TARGET`  | Lihat #platform-admin-error-codes |
| `ROLE_CODE_IN_USE`               | Lihat #platform-admin-error-codes |
| `ROLE_ALREADY_ASSIGNED`          | Lihat #platform-admin-error-codes |
| `ROLE_ALREADY_REVOKED`           | Lihat #platform-admin-error-codes |
| `INVALID_COMPANY`                | Lihat #platform-admin-error-codes |
| `INVALID_PERMISSION`             | Lihat #platform-admin-error-codes |
| `INVALID_SCOPE_COMPANY`          | Lihat #platform-admin-error-codes |
| `INVALID_SCOPE_ORG_UNIT`         | Lihat #platform-admin-error-codes |
| `immutableRole`                  | Lihat #platform-admin-error-codes |
| `defaultRole`                    | Lihat #platform-admin-error-codes |
| `roleInUse`                      | Lihat #platform-admin-error-codes |
| `lastSuperadmin`                 | Lihat #platform-admin-error-codes |
| `VALIDATION_FAILED`              | Lihat #platform-admin-error-codes |
| `NOT_FOUND`                      | Lihat #platform-admin-error-codes |
| `IDENTITY_ALREADY_REGISTERED`    | Lihat #platform-admin-error-codes |
| `IDENTITY_AMBIGUOUS`             | Lihat #platform-admin-error-codes |
| `ORG_CYCLE_DETECTED`             | Lihat #platform-admin-error-codes |
| `ORG_DEPTH_EXCEEDED`             | Lihat #platform-admin-error-codes |
| `ORG_UNIT_CODE_CONFLICT`         | Lihat #platform-admin-error-codes |
| `MASTER_IN_USE`                  | Lihat #platform-admin-error-codes |
| `EMPLOYEE_CODE_CONFLICT`         | Lihat #platform-admin-error-codes |

:::

::: table {#tbl-pa-code-index-2 caption="Kode kesalahan (2 dari 2)"}

| Kode                        | Rujukan cepat                     |
| --------------------------- | --------------------------------- |
| `EMPLOYMENT_INACTIVE`       | Lihat #platform-admin-error-codes |
| `WORKFLOW_TYPE_UNDEFINED`   | Lihat #platform-admin-error-codes |
| `COMMENT_REQUIRED`          | Lihat #platform-admin-error-codes |
| `SELF_APPROVAL_FORBIDDEN`   | Lihat #platform-admin-error-codes |
| `DELEGATION_CONFLICT`       | Lihat #platform-admin-error-codes |
| `CONFLICT_STATE`            | Lihat #platform-admin-error-codes |
| `IDEMPOTENCY_CONFLICT`      | Lihat #platform-admin-error-codes |
| `INVALID_CURSOR`            | Lihat #platform-admin-error-codes |
| `REPORT_NOT_FOUND`          | Lihat #platform-admin-error-codes |
| `FILTER_NOT_ALLOWED`        | Lihat #platform-admin-error-codes |
| `RANGE_TOO_LARGE`           | Lihat #platform-admin-error-codes |
| `REPORT_VIEW_CONFLICT`      | Lihat #platform-admin-error-codes |
| `EXPORT_NOT_READY`          | Lihat #platform-admin-error-codes |
| `EXPORT_EXPIRED`            | Lihat #platform-admin-error-codes |
| `EXPORT_FORMAT_UNSUPPORTED` | Lihat #platform-admin-error-codes |
| `URL_EXPIRED`               | Lihat #platform-admin-error-codes |
| `DOCUMENT_TYPE_NOT_ALLOWED` | Lihat #platform-admin-error-codes |
| `RATE_LIMITED`              | Lihat #platform-admin-error-codes |
| `FORBIDDEN_SCOPE`           | Lihat #platform-admin-error-codes |
| `TENANT_SCOPE_VIOLATION`    | Lihat #platform-admin-error-codes |
| `UNAUTHORIZED`              | Lihat #platform-admin-error-codes |
| `SESSION_REVOKED`           | Lihat #platform-admin-error-codes |
| `errors.incorrectPassword`  | Lihat #platform-admin-error-codes |
| `errors.invalidCode`        | Lihat #platform-admin-error-codes |
| `errors.smtpNotConfigured`  | Lihat #platform-admin-error-codes |
| `CONFIG_UPDATED`            | Lihat #platform-admin-error-codes |

:::

## Manifes tangkapan layar {#platform-admin-index-shots}

::: table {#tbl-pa-shots-1 caption="Manifes tangkapan layar (1 dari 2)"}

| Tangkapan              | Rute                          | Varian                   | Beranotasi |
| ---------------------- | ----------------------------- | ------------------------ | ---------- |
| dashboard              | `/dashboard`                  | desktop, mobile / en, id | —          |
| admin-users            | `/admin/users`                | desktop, mobile / en, id | —          |
| admin-roles            | `/admin/roles`                | desktop, mobile / en, id | —          |
| admin-access           | `/admin/access`               | desktop, mobile / en, id | —          |
| admin-audit            | `/admin/audit`                | desktop, mobile / en, id | —          |
| organization-tree      | `/organization`               | desktop, mobile / en, id | —          |
| organization-positions | `/organization?tab=positions` | desktop, mobile / en, id | —          |
| organization-masters   | `/organization?tab=masters`   | desktop, mobile / en, id | —          |
| reports-catalog        | `/reports`                    | desktop, mobile / en, id | —          |
| reports-detail         | `/reports/employee.directory` | desktop, mobile / en, id | —          |
| exports                | `/exports`                    | desktop, mobile / en, id | —          |
| notifications          | `/notifications`              | desktop, mobile / en, id | —          |
| approvals              | `/approvals`                  | desktop, mobile / en, id | —          |
| settings-profile       | `/settings/profile`           | desktop, mobile / en, id | —          |
| settings-security      | `/settings/security`          | desktop, mobile / en, id | —          |
| settings-password      | `/settings/password`          | desktop, mobile / en, id | —          |
| settings-appearance    | `/settings/appearance`        | desktop, mobile / en, id | —          |

:::

::: table {#tbl-pa-shots-2 caption="Manifes tangkapan layar (2 dari 2)"}

| Tangkapan                   | Rute                 | Varian                   | Beranotasi |
| --------------------------- | -------------------- | ------------------------ | ---------- |
| people-directory            | `/people`            | desktop, mobile / en, id | —          |
| attendance-overview         | `/attendance`        | desktop, mobile / en, id | —          |
| payroll-periods             | `/payroll`           | desktop, mobile / en, id | —          |
| hiring-vacancies            | `/hiring/vacancies`  | desktop, mobile / en, id | —          |
| performance-cycles          | `/performance`       | desktop, mobile / en, id | —          |
| me-profile                  | `/me/profile`        | desktop, mobile / en, id | —          |
| me-payslips                 | `/me/payslips`       | desktop, mobile / en, id | —          |
| dashboard-annotated         | `/dashboard`         | desktop / en, id         | ya         |
| admin-users-annotated       | `/admin/users`       | desktop / en, id         | ya         |
| admin-roles-annotated       | `/admin/roles`       | desktop / en, id         | ya         |
| admin-access-annotated      | `/admin/access`      | desktop / en, id         | ya         |
| admin-audit-annotated       | `/admin/audit`       | desktop / en, id         | ya         |
| organization-annotated      | `/organization`      | desktop / en, id         | ya         |
| reports-catalog-annotated   | `/reports`           | desktop / en, id         | ya         |
| settings-security-annotated | `/settings/security` | desktop / en, id         | ya         |
| notifications-annotated     | `/notifications`     | desktop / en, id         | ya         |
| exports-annotated           | `/exports`           | desktop / en, id         | ya         |

:::
