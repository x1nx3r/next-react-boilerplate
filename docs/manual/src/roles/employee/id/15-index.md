# Indeks {#employee-index}

Pencarian ringkas untuk panduan Karyawan. Deskripsi rinci ada di
[Halaman, layar, dan tindakan](#employee-pages) dan
[Pemecahan masalah dan referensi kesalahan](#employee-troubleshooting).

## Indeks rute {#employee-route-index}

::: table {#employee-route-index-table caption="Indeks rute untuk peran Karyawan"}

| Rute                         | Bagian                                                       | Hasil akses                           |
| ---------------------------- | ------------------------------------------------------------ | ------------------------------------- |
| `/dashboard`                 | [Dasbor](#employee-screen-dashboard)                         | Dasbor pribadi                        |
| `/me/profile`                | [Profil saya](#employee-screen-profile)                      | Profil sendiri + daftar putih sunting |
| `/me/attendance`             | [Kehadiran saya](#employee-screen-attendance)                | Punch, riwayat, kuota                 |
| `/me/attendance/corrections` | [Koreksi kehadiran](#employee-screen-attendance-corrections) | Koreksi sendiri                       |
| `/me/leave`                  | [Cuti saya](#employee-screen-leave)                          | Saldo, permintaan, batal              |
| `/me/leave/new`              | [Ajukan cuti](#employee-screen-leave-new)                    | Formulir cuti                         |
| `/me/payslips`               | [Slip gaji saya](#employee-screen-payslips)                  | Slip gaji sendiri                     |
| `/payroll/payslips`          | [Slip gaji saya](#employee-screen-payslips)                  | Slip gaji sendiri                     |
| `/payroll/payslips/[id]`     | [Detail slip gaji](#employee-screen-payslip-detail)          | Detail sendiri, lainnya 403           |
| `/payslips/[id]`             | [Detail slip gaji](#employee-screen-payslip-detail)          | Cetak sendiri, lainnya 403            |
| `/notifications`             | [Notifikasi](#employee-screen-notifications)                 | Pesan sendiri                         |
| `/performance/my`            | [Kinerja saya](#employee-screen-performance-my)              | Tujuan, diri, rekan, hasil            |
| `/performance/competency`    | [Kompetensi](#employee-screen-competency)                    | Hanya hasil kesenjangan               |
| `/performance/development`   | [Rencana pengembangan](#employee-screen-development)         | Rencana sendiri                       |
| `/performance/career`        | [Karier](#employee-screen-career)                            | Kesiapan deskriptif                   |
| `/settings`                  | [Pengaturan profil](#employee-screen-settings-profile)       | Mengalihkan ke profil                 |
| `/settings/profile`          | [Pengaturan profil](#employee-screen-settings-profile)       | Profil akun                           |
| `/settings/password`         | [Pengaturan kata sandi](#employee-screen-settings-password)  | Ubah kata sandi                       |
| `/settings/appearance`       | [Pengaturan tampilan](#employee-screen-settings-appearance)  | Tema, bahasa, palet                   |
| `/settings/security`         | [Pengaturan keamanan](#employee-screen-settings-security)    | Autentikasi dua faktor                |
| `/attendance`                | [Admin kehadiran](#employee-screen-attendance-admin)         | Situs/shift/jadwal hanya-baca         |
| `/attendance/days`           | [Admin kehadiran](#employee-screen-attendance-admin)         | Hari sendiri hanya-baca               |
| `/attendance/corrections`    | [Admin kehadiran](#employee-screen-attendance-admin)         | Formulir koreksi lama                 |
| `/attendance/exceptions`     | [Admin kehadiran](#employee-screen-attendance-admin)         | Pengecualian sendiri hanya-baca       |
| `/403`                       | [Rute di luar cakupan](#employee-screen-403)                 | Akses ditolak                         |

:::

## Indeks token izin {#employee-token-index}

::: table {#employee-token-index-table caption="Pencarian token izin untuk HRIS-ROLE-008"}

| Token                              | Entri matriks                               | Dipakai di                                                          |
| ---------------------------------- | ------------------------------------------- | ------------------------------------------------------------------- |
| `hris.self.read`                   | [Matriks izin](#employee-permission-matrix) | `/me/profile`, `/me/payslips`                                       |
| `hris.self.update`                 | [Matriks izin](#employee-permission-matrix) | `updateSelfProfileAction`                                           |
| `hris.timeline.read`               | [Matriks izin](#employee-permission-matrix) | Kueri linimasa (tanpa rute UI karyawan)                             |
| `hris.attendance.read`             | [Matriks izin](#employee-permission-matrix) | `/me/attendance`, `/me/attendance/corrections`, `/attendance/**`    |
| `hris.leave.read`                  | [Matriks izin](#employee-permission-matrix) | `/me/leave`, bagian kuota                                           |
| `hris.leave.request`               | [Matriks izin](#employee-permission-matrix) | `/me/leave/new`, `submitLeaveAction`, `cancelLeaveAction`, lampiran |
| `hris.performance.cycle.read`      | [Matriks izin](#employee-permission-matrix) | `/performance/my`, `/performance/career`                            |
| `hris.performance.assessment.self` | [Matriks izin](#employee-permission-matrix) | Tab/aksi penilaian diri                                             |
| `hris.performance.assessment.peer` | [Matriks izin](#employee-permission-matrix) | Tab/aksi tinjauan rekan                                             |
| `hris.competency.gap.read`         | [Matriks izin](#employee-permission-matrix) | Kesenjangan `/performance/competency`                               |
| `hris.developmentplan.manage`      | [Matriks izin](#employee-permission-matrix) | `/performance/development`, aksi rencana                            |
| `hris.payroll.payslip.read`        | [Matriks izin](#employee-permission-matrix) | `/me/payslips`, `/payroll/payslips`, detail, cetak                  |

:::

## Indeks tindakan {#employee-action-index}

::: table {#employee-action-index-table caption="Pencarian server action dan endpoint untuk peran Karyawan"}

| Action / endpoint                   | Izin atau cakupan                      | Bagian                                      |
| ----------------------------------- | -------------------------------------- | ------------------------------------------- |
| `submitLeaveAction`                 | `hris.leave.request`                   | [Action statis](#employee-static-actions)   |
| `submitSelfAssessmentAction`        | `hris.performance.assessment.self`     | [Action statis](#employee-static-actions)   |
| `submitPeerAssessmentAction`        | `hris.performance.assessment.peer`     | [Action statis](#employee-static-actions)   |
| `createDevelopmentPlanAction`       | `hris.developmentplan.manage`          | [Action statis](#employee-static-actions)   |
| `updateDevelopmentPlanAction`       | `hris.developmentplan.manage`          | [Action statis](#employee-static-actions)   |
| `submitDevelopmentPlanAction`       | `hris.developmentplan.manage`          | [Action statis](#employee-static-actions)   |
| `closeDevelopmentPlanAction`        | `hris.developmentplan.manage`          | [Action statis](#employee-static-actions)   |
| `createCorrectionAction`            | Cakupan sendiri                        | [Action runtime](#employee-runtime-actions) |
| `cancelLeaveAction`                 | Cakupan sendiri + `hris.leave.request` | [Action runtime](#employee-runtime-actions) |
| `updateSelfProfileAction`           | `hris.self.update` + daftar putih      | [Action runtime](#employee-runtime-actions) |
| `updateProfileAction`               | Akun sendiri (sesi)                    | [Action runtime](#employee-runtime-actions) |
| `markNotificationReadAction`        | Notifikasi sendiri                     | [Action runtime](#employee-runtime-actions) |
| `markAllNotificationsReadAction`    | Notifikasi sendiri                     | [Action runtime](#employee-runtime-actions) |
| `setLocale`                         | Sesi                                   | [Action runtime](#employee-runtime-actions) |
| `confirmPasswordAction`             | Sesi                                   | [Action runtime](#employee-runtime-actions) |
| `POST /api/v1/attendance/check-in`  | Karyawan sendiri                       | [Action runtime](#employee-runtime-actions) |
| `POST /api/v1/attendance/check-out` | Karyawan sendiri                       | [Action runtime](#employee-runtime-actions) |
| `POST /api/v1/leave/attachments`    | `hris.leave.request`                   | [Action runtime](#employee-runtime-actions) |
| `submitCorrection` (inline)         | Karyawan sendiri                       | [Action runtime](#employee-runtime-actions) |

:::

## Indeks kode kesalahan {#employee-error-index}

::: table {#employee-error-index-table caption="Pencarian cepat kode kesalahan"}

| Kode                                                                                                                                                                                                         | Area                | Entri rinci                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- | -------------------------------------------------------------------------------------------- |
| `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`, `CAMERA_PERMISSION_REQUIRED`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`, `NO_OPEN_CHECK_IN`, `EMPLOYMENT_INACTIVE`, `CONFLICT_STATE`                           | Punch               | [Kesalahan punch](#employee-error-attendance-punch)                                          |
| `CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`                                                                                                                                                     | Koreksi             | [Kesalahan koreksi](#employee-error-correction)                                              |
| `NO_WORKING_DAYS`, `INSUFFICIENT_LEAVE_BALANCE`, `LEAVE_OVERLAP`, `ATTACHMENT_REQUIRED`, `LEAVE_TYPE_INACTIVE`, `LEAVE_TYPE_NOT_ELIGIBLE`, `BACKDATING_NOT_ALLOWED`, `REASON_REQUIRED`, `OVERRIDE_FORBIDDEN` | Cuti                | [Kesalahan cuti](#employee-error-leave)                                                      |
| `FIELD_RESTRICTED`, `errors.emailInUse`, `validation.*`                                                                                                                                                      | Profil / pengaturan | [Kesalahan profil dan pengaturan](#employee-error-profile-settings)                          |
| `ASSESSMENT_WINDOW_CLOSED`, `SCORE_OUT_OF_RANGE`, `WEIGHT_CONFIG_INVALID`                                                                                                                                    | Kinerja             | [Kesalahan kinerja](#employee-error-performance)                                             |
| `DOCUMENT_TYPE_NOT_ALLOWED`, `IDEMPOTENCY_CONFLICT`, `VALIDATION_FAILED`, `NOT_FOUND`, `FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`, `UNAUTHORIZED`                                                           | Bersama lintas area | [Kesalahan cuti](#employee-error-leave), [Kesalahan punch](#employee-error-attendance-punch) |

:::

## Indeks gambar {#employee-figure-index}

::: table {#employee-figure-index-table caption="Anchor gambar yang dipakai di panduan ini"}

| Gambar                                                        | Bagian                                                       |
| ------------------------------------------------------------- | ------------------------------------------------------------ |
| [Dasbor](#fig-employee-dashboard-id)                          | [Sekilas peran](#employee-overview)                          |
| [Dasbor seluler](#fig-employee-dashboard-mobile-id)           | [Dasbor](#employee-screen-dashboard)                         |
| [Profil saya](#fig-employee-profile-desktop-id)               | [Profil saya](#employee-screen-profile)                      |
| [Kehadiran saya desktop](#fig-employee-attendance-desktop-id) | [Kehadiran saya](#employee-screen-attendance)                |
| [Kehadiran saya seluler](#fig-employee-attendance-mobile-id)  | [Kehadiran saya](#employee-screen-attendance)                |
| [Koreksi seluler](#fig-employee-corrections-mobile-id)        | [Koreksi kehadiran](#employee-screen-attendance-corrections) |
| [Cuti saya](#fig-employee-leave-desktop-id)                   | [Cuti saya](#employee-screen-leave)                          |
| [Ajukan cuti](#fig-employee-leave-new-desktop-id)             | [Ajukan cuti](#employee-screen-leave-new)                    |
| [Slip gaji saya](#fig-employee-payslips-desktop-id)           | [Slip gaji saya](#employee-screen-payslips)                  |
| [Kinerja saya](#fig-employee-performance-desktop-id)          | [Kinerja saya](#employee-screen-performance-my)              |
| [Kompetensi](#fig-employee-competency-desktop-id)             | [Kompetensi](#employee-screen-competency)                    |
| [Rencana pengembangan](#fig-employee-development-desktop-id)  | [Rencana pengembangan](#employee-screen-development)         |
| [Karier](#fig-employee-career-desktop-id)                     | [Karier](#employee-screen-career)                            |
| [Keamanan pengaturan](#fig-employee-security-desktop-id)      | [Pengaturan keamanan](#employee-screen-settings-security)    |
| [Admin kehadiran](#fig-employee-attendance-admin-desktop-id)  | [Admin kehadiran](#employee-screen-attendance-admin)         |
| [Alur check-in WFO](#fig-employee-workflow-checkin-id)        | [Check-in WFO](#employee-workflow-checkin-wfo)               |
| [Alur koreksi](#fig-employee-workflow-correction-id)          | [Alur koreksi](#employee-workflow-correction)                |
| [Alur lampiran SICK](#fig-employee-workflow-leave-new-id)     | [Lampiran SICK](#employee-workflow-sick-attachment)          |

:::
