# Indeks dan referensi cepat {#attendance-admin-index}

Bab ini adalah indeks pencarian untuk panduan Admin Kehadiran: peta dokumen,
indeks rute, setiap token izin yang dimiliki peran, indeks cepat kode
kesalahan, dan manifes tangkapan layar.

## Peta dokumen {#attendance-admin-doc-map}

::: table {#tbl-adm-docmap caption="Peta dokumen"}

| Bab                               | Jangkar                             | Isi                                                                                                              |
| --------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Ikhtisar peran                    | `#attendance-admin-overview`        | Fakta peran, kemampuan, daftar tidak-bisa, cakupan                                                               |
| Halaman, navigasi, dan tindakan   | `#attendance-admin-pages`           | Peta navigasi, matriks izin, halaman, tindakan, API, cakupan, batas                                              |
| Alur kerja harian                 | `#attendance-admin-workflows`       | Tugas langkah demi langkah dengan gambar                                                                         |
| Pemecahan masalah                 | `#attendance-admin-troubleshooting` | 403, keadaan kosong, validasi, kode kesalahan, FAQ                                                               |
| Glosarium peran                   | `#attendance-admin-glossary`        | Kosakata khusus peran                                                                                            |
| Referensi layar                   | `#attendance-admin-screens`         | Tur field per field dan keadaan untuk setiap layar                                                               |
| Aturan dan perhitungan kehadiran  | `#attendance-admin-rules`           | Zona waktu/batas hari, shift semalam, prioritas hitung ulang, geofence/WFH, koreksi, massal, pengecualian, audit |
| Bersama: Masuk ke aplikasi        | `#login`                            | Akun, masuk, keamanan sesi                                                                                       |
| Bersama: Navigasi dan model izin  | `#navigation-and-permissions`       | Grup sidebar, peran, cakupan, 403                                                                                |
| Bersama: Kesalahan umum           | `#common-errors`                    | Kesalahan HTTP dan formulir umum                                                                                 |
| Bersama: Glosarium                | `#glossary`                         | Kosakata bersama                                                                                                 |
| Bersama: Konvensi tangkapan layar | `#screenshot-conventions`           | Harness tangkapan, viewport, anotasi                                                                             |

:::

## Indeks rute {#attendance-admin-route-index}

::: table {#tbl-adm-route-index caption="Indeks rute"}

| Rute                         | Tujuan                                                                   | Keterjangkauan                        |
| ---------------------------- | ------------------------------------------------------------------------ | ------------------------------------- |
| `/attendance`                | Tab lokasi, shift, dan jadwal                                            | nav + penjaga (`attendance.read`)     |
| `/attendance?tab=sites`      | Tab Lokasi (bawaan)                                                      | nav + penjaga                         |
| `/attendance?tab=shifts`     | Tab Shift                                                                | nav + penjaga                         |
| `/attendance?tab=schedules`  | Tab Jadwal                                                               | nav + penjaga                         |
| `/attendance/days`           | Hari kehadiran terhitung                                                 | penjaga saja                          |
| `/attendance/corrections`    | Formulir dan daftar permintaan koreksi                                   | penjaga saja                          |
| `/attendance/exceptions`     | Pengecualian absensi hilang                                              | penjaga saja                          |
| `/corrections/bulk`          | Koreksi admin massal                                                     | penjaga saja (`correction.admin`)     |
| `/dashboard`                 | Varian dasbor profil pribadi                                             | nav                                   |
| `/exports`                   | Pekerjaan ekspor dan unduhan                                             | nav + penjaga (`report.view`)         |
| `/me/attendance`             | Kartu absensi, riwayat, dan kuota sendiri                                | nav + penjaga (`attendance.read`)     |
| `/me/leave`                  | Saldo dan permintaan cuti sendiri                                        | nav + penjaga (`leave.read`)          |
| `/me/attendance/corrections` | Formulir dan daftar koreksi sendiri (dihilangkan cakupan, tanpa penjaga) | hanya sesi, didokumentasikan tekstual |
| `/notifications`             | Daftar notifikasi dan status baca                                        | nav                                   |
| `/people`                    | Direktori karyawan                                                       | nav + penjaga (`employee.read`)       |
| `/people/[id]`               | Data karyawan dengan penyamaran                                          | penjaga saja                          |
| `/reports`                   | Katalog laporan                                                          | nav + penjaga (`report.view`)         |
| `/reports/[key]`             | Detail laporan, filter, tampilan tersimpan                               | penjaga saja                          |
| `/settings/profile`          | Formulir profil                                                          | menu pengaturan / sesi                |
| `/settings/password`         | Formulir kata sandi                                                      | menu pengaturan / sesi                |
| `/settings/appearance`       | Tema, bahasa, tema warna                                                 | menu pengaturan / sesi                |
| `/settings/security`         | Autentikasi dua faktor                                                   | menu pengaturan / sesi                |
| `/403`                       | Halaman akses ditolak                                                    | target pengalihan                     |

:::

## Indeks token izin {#attendance-admin-permission-index}

::: table {#tbl-adm-permission-index caption="Indeks token izin"}

| Token                                            | Diberikan | Permukaan yang memeriksanya                                              |
| ------------------------------------------------ | --------- | ------------------------------------------------------------------------ |
| `hris.attendance.read`                           | ya        | Layar kehadiran, hari, koreksi, pengecualian, `/me/attendance`, API baca |
| `hris.attendance.schedule.manage`                | ya        | Dialog shift dan jadwal, aksi arsip, API schedules/shifts                |
| `hris.attendance.site.manage`                    | ya        | Dialog lokasi, aksi arsip, API geofence                                  |
| `hris.attendance.policy.manage`                  | ya        | Tidak ada layar/API berpenjaga pada build ini                            |
| `hris.attendance.correction.admin`               | ya        | `/corrections/bulk`, koreksi admin untuk orang lain, API event manual    |
| `hris.attendance.event.ingest`                   | ya        | `POST /api/v1/attendance/events`                                         |
| `hris.employee.read`                             | ya        | `/people`, `/people/[id]`, laporan karyawan                              |
| `hris.report.view`                               | ya        | `/reports`, `/reports/[key]`, `/exports`, tampilan tersimpan             |
| `hris.report.export`                             | ya        | `/exports`, dialog ekspor, `requestExportAction`                         |
| `hris.leave.read`                                | ya        | `/me/leave`, laporan saldo/rekap cuti                                    |
| `hris.attendance.correction.approve`             | tidak     | Rute/API keputusan (mengembalikan 403)                                   |
| `hris.leave.approve`                             | tidak     | `/approvals` (mengembalikan 403)                                         |
| `hris.leave.request`                             | tidak     | `/me/leave/new` (mengembalikan 403)                                      |
| `hris.leave.override`                            | tidak     | Pembatalan/override cuti                                                 |
| `hris.employee.create` / `.update`               | tidak     | Karyawan baru dan penyuntingan                                           |
| `hris.statutory.view` / `hris.salary.view`       | tidak     | Field statutori, bank, dan gaji tetap tersamar                           |
| `hris.export`                                    | tidak     | Ekspor laporan sensitif                                                  |
| `hris.identity.*` / `hris.audit.read`            | tidak     | Layar administrasi                                                       |
| `hris.config.manage`                             | tidak     | Perubahan kebijakan `/api/v1/config`                                     |
| `hris.org.read`, baca payroll/hiring/performance | tidak     | Modulnya                                                                 |

:::

## Indeks kode kesalahan {#attendance-admin-code-index}

::: table {#tbl-adm-code-index caption="Indeks kode kesalahan"}

| Kode                         | Kunci pesan                                    | Layar atau API umum                             |
| ---------------------------- | ---------------------------------------------- | ----------------------------------------------- |
| `VALIDATION_FAILED`          | `attendance.errors.VALIDATION_FAILED`          | Semua formulir dan endpoint tulis               |
| `NOT_FOUND`                  | `attendance.errors.NOT_FOUND`                  | Id data yang hilang                             |
| `UNAUTHORIZED`               | `attendance.errors.UNAUTHORIZED`               | Sesi hilang                                     |
| `FORBIDDEN_SCOPE`            | `attendance.errors.FORBIDDEN_SCOPE`            | Di luar cakupan atau penyamaran hanya baca      |
| `TENANT_SCOPE_VIOLATION`     | `attendance.errors.TENANT_SCOPE_VIOLATION`     | Perusahaan/data lintas tenant                   |
| `CONFLICT_STATE`             | `attendance.errors.CONFLICT_STATE`             | Keputusan non-pending, absensi ganda            |
| `IDEMPOTENCY_CONFLICT`       | `attendance.errors.IDEMPOTENCY_CONFLICT`       | Kunci sama, payload berbeda                     |
| `SITE_IN_USE`                | `attendance.errors.SITE_IN_USE`                | Arsip/ubah lokasi terpakai                      |
| `SHIFT_IN_USE`               | `attendance.errors.SHIFT_IN_USE`               | Arsip shift dipakai jadwal aktif                |
| `SHIFT_CODE_CONFLICT`        | `attendance.errors.SHIFT_CODE_CONFLICT`        | Kode shift ganda                                |
| `SCHEDULE_OVERLAP`           | `attendance.errors.SCHEDULE_OVERLAP`           | Jadwal aktif tumpang tindih                     |
| `CORRECTION_WINDOW_EXPIRED`  | `attendance.errors.CORRECTION_WINDOW_EXPIRED`  | Koreksi lebih tua dari jendela                  |
| `CORRECTION_ALREADY_EXISTS`  | `attendance.errors.CORRECTION_ALREADY_EXISTS`  | Koreksi menunggu ganda                          |
| `BATCH_LIMIT_EXCEEDED`       | `attendance.errors.BATCH_LIMIT_EXCEEDED`       | Batch massal lebih dari 200 baris               |
| `SELF_APPROVAL_FORBIDDEN`    | `attendance.errors.SELF_APPROVAL_FORBIDDEN`    | Menyetujui koreksi sendiri                      |
| `COMMENT_REQUIRED`           | `attendance.errors.COMMENT_REQUIRED`           | Tolak/kembalikan tanpa komentar                 |
| `REASON_REQUIRED`            | `attendance.errors.REASON_REQUIRED`            | Batch massal tanpa alasan                       |
| `RANGE_TOO_LARGE`            | `attendance.errors.RANGE_TOO_LARGE`            | Rentang tanggal lebih dari 366 hari             |
| `EMPLOYMENT_INACTIVE`        | `attendance.errors.EMPLOYMENT_INACTIVE`        | Absensi karyawan tidak aktif                    |
| `GEOFENCE_NOT_CONFIGURED`    | `attendance.errors.GEOFENCE_NOT_CONFIGURED`    | Absensi WFO tanpa geofence lokasi               |
| `OUTSIDE_GEOFENCE`           | `attendance.errors.OUTSIDE_GEOFENCE`           | Absensi WFO di luar radius + akurasi            |
| `WFH_NOT_ELIGIBLE`           | `attendance.errors.WFH_NOT_ELIGIBLE`           | WFH nonaktif                                    |
| `WFH_QUOTA_EXCEEDED`         | `attendance.errors.WFH_QUOTA_EXCEEDED`         | Kuota WFH bulanan tercapai                      |
| `CAMERA_PERMISSION_REQUIRED` | `attendance.errors.CAMERA_PERMISSION_REQUIRED` | Foto wajib tetapi tidak ada                     |
| `NO_OPEN_CHECK_IN`           | `attendance.errors.NO_OPEN_CHECK_IN`           | Check-out tanpa check-in terbuka                |
| `INSUFFICIENT_LEAVE_BALANCE` | `attendance.errors.INSUFFICIENT_LEAVE_BALANCE` | Permintaan cuti melebihi saldo (formulir cuti)  |
| `LEAVE_OVERLAP`              | `attendance.errors.LEAVE_OVERLAP`              | Permintaan cuti tumpang tindih                  |
| `OVERRIDE_FORBIDDEN`         | `attendance.errors.OVERRIDE_FORBIDDEN`         | Override cuti tanpa izin/alasan                 |
| `ATTACHMENT_REQUIRED`        | `attendance.errors.ATTACHMENT_REQUIRED`        | Lampiran cuti wajib                             |
| `LEAVE_TYPE_INACTIVE`        | `attendance.errors.LEAVE_TYPE_INACTIVE`        | Jenis cuti nonaktif                             |
| `LEAVE_TYPE_NOT_ELIGIBLE`    | `attendance.errors.LEAVE_TYPE_NOT_ELIGIBLE`    | Jenis cuti tidak memenuhi syarat                |
| `NO_WORKING_DAYS`            | `attendance.errors.NO_WORKING_DAYS`            | Rentang cuti tanpa hari kerja                   |
| `BACKDATING_NOT_ALLOWED`     | `attendance.errors.BACKDATING_NOT_ALLOWED`     | Cuti mundur tidak diizinkan                     |
| `DUPLICATE_LEAVE_TYPE`       | `attendance.errors.DUPLICATE_LEAVE_TYPE`       | Kode jenis cuti ganda                           |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | `attendance.errors.DOCUMENT_TYPE_NOT_ALLOWED`  | Jenis dokumen lampiran belum dikonfigurasi      |
| `REPORT_NOT_FOUND`           | `errors.REPORT_NOT_FOUND`                      | Kunci laporan tak dikenal di API ekspor/laporan |
| `FILTER_NOT_ALLOWED`         | `errors.FILTER_NOT_ALLOWED`                    | Filter laporan tidak didukung                   |
| `REPORT_VIEW_CONFLICT`       | `errors.REPORT_VIEW_CONFLICT`                  | Konflik nama tampilan tersimpan                 |
| `EXPORT_FORMAT_UNSUPPORTED`  | `errors.EXPORT_FORMAT_UNSUPPORTED`             | Format ekspor tidak didukung                    |
| `EXPORT_NOT_READY`           | `errors.EXPORT_NOT_READY`                      | Unduh sebelum ekspor selesai                    |
| `URL_EXPIRED`                | `errors.URL_EXPIRED`                           | Token unduhan kedaluwarsa                       |

:::

## Manifes tangkapan layar {#attendance-admin-index-shots}

Aset WebP yang dikomit berada di
`docs/manual/src/roles/attendance-admin/assets/screenshots/<locale>/<viewport>/`
dan dirujuk dari bab 12 dan 15. Setiap tangkapan biasa diambil dalam desktop
1440×900 dan mobile 390×844, dalam EN dan ID; tangkapan beranotasi adalah
desktop EN dan ID. Halaman yang dihilangkan cakupan
`/me/attendance/corrections` tidak memiliki tangkapan.

::: table {#tbl-adm-shot-manifest-1 caption="Manifes tangkapan layar — tangkapan biasa"}

| Nama tangkapan              | Rute                                          | Viewport        | Lokal  |
| --------------------------- | --------------------------------------------- | --------------- | ------ |
| `dashboard`                 | `/dashboard`                                  | desktop, mobile | EN, ID |
| `people-directory`          | `/people`                                     | desktop, mobile | EN, ID |
| `people-profile-self`       | `/people/[id]` (karyawan sendiri `STC-00010`) | desktop, mobile | EN, ID |
| `people-profile-masked`     | `/people/[id]` (karyawan seed lain)           | desktop, mobile | EN, ID |
| `attendance-sites`          | `/attendance`                                 | desktop, mobile | EN, ID |
| `attendance-shifts`         | `/attendance?tab=shifts`                      | desktop, mobile | EN, ID |
| `attendance-schedules`      | `/attendance?tab=schedules`                   | desktop, mobile | EN, ID |
| `attendance-days`           | `/attendance/days`                            | desktop, mobile | EN, ID |
| `attendance-corrections`    | `/attendance/corrections`                     | desktop, mobile | EN, ID |
| `attendance-exceptions`     | `/attendance/exceptions`                      | desktop, mobile | EN, ID |
| `corrections-bulk`          | `/corrections/bulk`                           | desktop, mobile | EN, ID |
| `me-attendance`             | `/me/attendance`                              | desktop, mobile | EN, ID |
| `me-leave`                  | `/me/leave`                                   | desktop, mobile | EN, ID |
| `notifications`             | `/notifications`                              | desktop, mobile | EN, ID |
| `reports-catalog`           | `/reports`                                    | desktop, mobile | EN, ID |
| `report-attendance-recap`   | `/reports/attendance.recap`                   | desktop, mobile | EN, ID |
| `report-employee-directory` | `/reports/employee.directory`                 | desktop, mobile | EN, ID |
| `exports`                   | `/exports`                                    | desktop, mobile | EN, ID |
| `settings-profile`          | `/settings/profile`                           | desktop, mobile | EN, ID |
| `settings-password`         | `/settings/password`                          | desktop, mobile | EN, ID |
| `settings-appearance`       | `/settings/appearance`                        | desktop, mobile | EN, ID |
| `settings-security`         | `/settings/security`                          | desktop, mobile | EN, ID |

:::

::: table {#tbl-adm-shot-manifest-2 caption="Manifes tangkapan layar — tangkapan desktop beranotasi"}

| Nama tangkapan                     | Rute                        | Viewport | Lokal  | Penggunaan gambar                |
| ---------------------------------- | --------------------------- | -------- | ------ | -------------------------------- |
| `attendance-sites-annotated`       | `/attendance`               | desktop  | EN, ID | Gambar tab Lokasi beranotasi     |
| `attendance-shifts-annotated`      | `/attendance?tab=shifts`    | desktop  | EN, ID | Gambar tab Shift beranotasi      |
| `attendance-schedules-annotated`   | `/attendance?tab=schedules` | desktop  | EN, ID | Gambar tab Jadwal beranotasi     |
| `attendance-days-annotated`        | `/attendance/days`          | desktop  | EN, ID | Gambar hari kehadiran beranotasi |
| `attendance-corrections-annotated` | `/attendance/corrections`   | desktop  | EN, ID | Gambar koreksi beranotasi        |
| `corrections-bulk-annotated`       | `/corrections/bulk`         | desktop  | EN, ID | Gambar koreksi massal beranotasi |
| `me-attendance-annotated`          | `/me/attendance`            | desktop  | EN, ID | Gambar kehadiran saya beranotasi |
| `report-detail-annotated`          | `/reports/attendance.recap` | desktop  | EN, ID | Gambar detail laporan beranotasi |

:::
