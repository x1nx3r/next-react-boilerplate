# Indeks {#manager-index}

Indeks ini mencantumkan istilah khusus peran, layar, token izin, dan kode kesalahan yang didokumentasikan dalam panduan ini. Istilah bersama ada di [glosarium bersama](#glossary); aturan navigasi bersama ada di [Navigasi dan model izin](#navigation-and-permissions).

## Bab secara sekilas {#manager-index-chapters}

::: table {#tbl-manager-index-chapters caption="Bab panduan Manajer dan anchor"}

| Bab                                   | Anchor                       | Isi                                                                                      |
| ------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------- |
| Sekilas peran Manajer                 | `#manager-overview`          | Fakta peran, akun demo, dapat dan tidak dapat melakukan, cakupan secara singkat          |
| Halaman, navigasi, dan tindakan       | `#manager-pages-and-actions` | Peta sidebar, matriks izin, halaman coverage, aksi, laporan, daftar terlarang            |
| Alur kerja dan tugas harian           | `#manager-workflows`         | Sepuluh rutinitas dengan langkah bernomor, notifikasi, peristiwa audit, dan serah terima |
| Pemecahan masalah, kesalahan, dan FAQ | `#manager-troubleshooting`   | Kode kesalahan, pesan validasi, keadaan kosong, kasus 403, dan pertanyaan                |
| Glosarium peran Manajer               | `#manager-glossary`          | Kosakata khusus peran                                                                    |
| Referensi layar dan kolom             | `#manager-screens`           | Perilaku kolom setiap layar dan keadaan yang dapat dijangkau                             |
| Cakupan DIRECT_REPORTS dan penyamaran | `#manager-scope-masking`     | Penyelesaian cakupan, matriks visibilitas, daftar kolom tersamarkan, dan skenario batas  |
| Indeks                                | `#manager-index`             | Indeks ini                                                                               |

:::

## Indeks layar {#manager-index-screens}

::: table {#tbl-manager-index-screens caption="Indeks layar dengan rute dan bagian rujukan"}

| Layar                      | Rute                                       | Baca                                                                 |
| -------------------------- | ------------------------------------------ | -------------------------------------------------------------------- |
| Detail persetujuan         | `/approvals/[id]`                          | [Detail persetujuan](#mgr-screen-approval-detail)                    |
| Persetujuan                | `/approvals`                               | [Persetujuan](#mgr-screen-approvals)                                 |
| Administrasi kehadiran     | `/attendance`                              | [Administrasi kehadiran](#mgr-screen-attendance)                     |
| Koreksi kehadiran          | `/attendance/corrections`                  | [Koreksi kehadiran](#mgr-screen-attendance-corrections)              |
| Hari kehadiran             | `/attendance/days`                         | [Hari kehadiran](#mgr-screen-attendance-days)                        |
| Pengecualian kehadiran     | `/attendance/exceptions`                   | [Pengecualian kehadiran](#mgr-screen-attendance-exceptions)          |
| Karier                     | `/performance/career`                      | [Karier](#mgr-screen-career)                                         |
| Kompetensi                 | `/performance/competency`                  | [Kompetensi](#mgr-screen-competency)                                 |
| Keputusan koreksi          | `/corrections/[correctionId]/decision`     | [Keputusan koreksi](#mgr-screen-correction-decision)                 |
| Dasbor                     | `/dashboard`                               | [Dasbor](#mgr-screen-dashboard)                                      |
| Rencana pengembangan       | `/performance/development`                 | [Rencana pengembangan](#mgr-screen-development)                      |
| Detail karyawan            | `/people/[id]`                             | [Detail karyawan](#mgr-screen-person)                                |
| Direktori karyawan         | `/people`                                  | [Direktori karyawan](#mgr-screen-directory)                          |
| Ekspor (terlarang)         | `/exports`                                 | [Ekspor](#mgr-screen-exports)                                        |
| Kehadiran saya             | `/me/attendance`                           | [Kehadiran saya](#mgr-screen-me-attendance)                          |
| Koreksi kehadiran saya     | `/me/attendance/corrections`               | [Halaman dilewatkan coverage](#mgr-screen-me-attendance-corrections) |
| Cuti saya                  | `/me/leave`                                | [Cuti saya](#mgr-screen-me-leave)                                    |
| Slip gaji saya             | `/me/payslips`                             | [Slip gaji saya](#mgr-screen-me-payslips)                            |
| Kinerja saya               | `/performance/my`                          | [Kinerja saya](#mgr-screen-performance-my)                           |
| Profil saya                | `/me/profile`                              | [Profil saya](#mgr-screen-me-profile)                                |
| Notifikasi                 | `/notifications`                           | [Notifikasi](#mgr-screen-notifications)                              |
| Detail slip gaji dan cetak | `/payroll/payslips/[id]`, `/payslips/[id]` | [Detail slip gaji](#mgr-screen-payslip-detail)                       |
| Slip gaji                  | `/payroll/payslips`                        | [Slip gaji](#mgr-screen-payroll-payslips)                            |
| Detail laporan             | `/reports/[key]`                           | [Detail laporan](#mgr-screen-report-detail)                          |
| Katalog laporan            | `/reports`                                 | [Katalog laporan](#mgr-screen-reports)                               |
| Tampilan pengaturan        | `/settings/appearance`                     | [Tampilan pengaturan](#mgr-screen-settings-appearance)               |
| Kata sandi pengaturan      | `/settings/password`                       | [Kata sandi pengaturan](#mgr-screen-settings-password)               |
| Profil pengaturan          | `/settings/profile`                        | [Profil pengaturan](#mgr-screen-settings-profile)                    |
| Keamanan pengaturan        | `/settings/security`                       | [Keamanan pengaturan](#mgr-screen-settings-security)                 |
| Tinjauan tim               | `/performance/team`                        | [Tinjauan tim](#mgr-screen-performance-team)                         |
| Akses ditolak              | `/403`                                     | [Halaman akses ditolak](#mgr-screen-403)                             |

:::

## Indeks token izin {#manager-index-permissions}

::: table {#tbl-manager-index-permissions caption="Token izin dan tempat dokumentasinya"}

| Token                                 | Anchor dokumentasi                         |
| ------------------------------------- | ------------------------------------------ |
| `hris.employee.read`                  | [Matriks izin](#manager-permission-matrix) |
| `hris.self.read`                      | [Matriks izin](#manager-permission-matrix) |
| `hris.self.update`                    | [Matriks izin](#manager-permission-matrix) |
| `hris.timeline.read`                  | [Matriks izin](#manager-permission-matrix) |
| `hris.attendance.read`                | [Matriks izin](#manager-permission-matrix) |
| `hris.attendance.correction.approve`  | [Matriks izin](#manager-permission-matrix) |
| `hris.leave.read`                     | [Matriks izin](#manager-permission-matrix) |
| `hris.leave.approve`                  | [Matriks izin](#manager-permission-matrix) |
| `hris.performance.cycle.read`         | [Matriks izin](#manager-permission-matrix) |
| `hris.performance.goal.manage`        | [Matriks izin](#manager-permission-matrix) |
| `hris.performance.assessment.manager` | [Matriks izin](#manager-permission-matrix) |
| `hris.competency.gap.read`            | [Matriks izin](#manager-permission-matrix) |
| `hris.developmentplan.manage`         | [Matriks izin](#manager-permission-matrix) |
| `hris.report.view`                    | [Matriks izin](#manager-permission-matrix) |
| `hris.payroll.payslip.read`           | [Matriks izin](#manager-permission-matrix) |

:::

## Indeks kode kesalahan {#manager-index-errors}

::: table {#tbl-manager-index-errors caption="Kode kesalahan dan anchor pemulihan"}

| Kode                                                                                            | Baca                                                |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `FORBIDDEN`, `FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`, `NOT_FOUND`                           | [Kode kesalahan khusus peran](#manager-error-codes) |
| `COMMENT_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `CONFLICT_STATE`                                 | [Kode kesalahan khusus peran](#manager-error-codes) |
| `CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `VALIDATION_FAILED`                   | [Kode kesalahan khusus peran](#manager-error-codes) |
| `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`, `NO_OPEN_CHECK_IN`, `CAMERA_PERMISSION_REQUIRED` | [Kode kesalahan khusus peran](#manager-error-codes) |
| `RANGE_TOO_LARGE`, `FILTER_NOT_ALLOWED`, `REPORT_VIEW_CONFLICT`                                 | [Kode kesalahan khusus peran](#manager-error-codes) |
| `WEIGHT_CONFIG_INVALID`, `ASSESSMENT_WINDOW_CLOSED`, `SCORE_OUT_OF_RANGE`                       | [Kode kesalahan khusus peran](#manager-error-codes) |
| `IDEMPOTENCY_CONFLICT`                                                                          | [Kode kesalahan khusus peran](#manager-error-codes) |

:::

## Indeks topik {#manager-index-topics}

::: table {#tbl-manager-index-topics caption="Indeks topik menurut abjad"}

| Topik                       | Baca                                                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Kasus 403                   | [Kasus 403 dan pengalihan](#manager-403-cases)                                                                              |
| Persetujuan dan keputusan   | [Rutinitas 5](#mgr-flow-approvals), [Persetujuan](#mgr-screen-approvals), [Detail persetujuan](#mgr-screen-approval-detail) |
| Pengajuan koreksi kehadiran | [Rutinitas 4](#mgr-flow-correction-submit), [Koreksi kehadiran](#mgr-screen-attendance-corrections)                         |
| Peristiwa audit             | [Notifikasi, peristiwa audit, dan serah terima](#mgr-flow-notifications-audit)                                              |
| Kesiapan karier             | [Rutinitas 8](#mgr-flow-development), [Karier](#mgr-screen-career)                                                          |
| Celah coverage              | [Celah coverage dan cara membacanya](#manager-coverage-gaps)                                                                |
| Dasbor                      | [Rutinitas 1](#mgr-flow-dashboard), [Dasbor](#mgr-screen-dashboard)                                                         |
| Rencana pengembangan        | [Rencana pengembangan](#mgr-screen-development)                                                                             |
| Profil bawahan langsung     | [Rutinitas 2](#mgr-flow-person), [Detail karyawan](#mgr-screen-person)                                                      |
| Keadaan kosong              | [Keadaan kosong pada baseline seed](#manager-empty-states)                                                                  |
| Ekspor                      | [Ekspor (terlarang)](#mgr-screen-exports)                                                                                   |
| FAQ                         | [Pertanyaan yang sering diajukan](#manager-faq)                                                                             |
| Penyamaran                  | [Grup penyamaran dan visibilitas Manajer](#mgr-masking-groups)                                                              |
| Peta navigasi               | [Peta sidebar](#manager-sidebar-map)                                                                                        |
| Notifikasi                  | [Notifikasi](#mgr-screen-notifications)                                                                                     |
| Absensi sendiri             | [Rutinitas 6](#mgr-flow-punch), [Kehadiran saya](#mgr-screen-me-attendance)                                                 |
| Slip gaji                   | [Slip gaji](#mgr-screen-payroll-payslips), [Detail slip gaji](#mgr-screen-payslip-detail)                                   |
| Matriks izin                | [Matriks izin](#manager-permission-matrix)                                                                                  |
| Laporan                     | [Rutinitas 9](#mgr-flow-reports), [Detail laporan](#mgr-screen-report-detail)                                               |
| Penyelesaian cakupan        | [Cara cakupan diselesaikan](#mgr-scope-resolution)                                                                          |
| Pengaturan layanan mandiri  | [Rutinitas 10](#mgr-flow-self-service), [Keamanan pengaturan](#mgr-screen-settings-security)                                |
| Server action               | [Server action yang dapat dijangkau](#manager-server-actions)                                                               |
| Pesan validasi              | [Pesan validasi](#manager-validation-messages)                                                                              |

:::

| Kembali ke [Sekilas peran Manajer](#manager-overview) atau [Cara menggunakan panduan ini](#how-to-use) bersama untuk urutan membaca. |
