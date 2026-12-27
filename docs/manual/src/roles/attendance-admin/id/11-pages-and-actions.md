# Halaman, navigasi, dan tindakan yang dapat dijangkau {#attendance-admin-pages}

Semua dalam bab ini dihasilkan dari sumber produk dengan
`node scripts/manual/coverage.mjs --role attendance-admin` dan diverifikasi terhadap
aplikasi hasil seed yang berjalan dengan masuk sebagai `attendance@example.com`. Aturan navigasi
bersama ada di [Navigasi dan model izin](#navigation-and-permissions).

## Peta navigasi {#attendance-admin-navigation}

Sidebar untuk Admin Kehadiran menampilkan lima grup dan dua belas item. Grup
muncul hanya bila setidaknya satu itemnya cocok dengan izin yang dimiliki; visibilitas item memakai semantik salah-satu pada daftar izin item.

::: table {#tbl-adm-nav caption="Peta navigasi untuk Admin Kehadiran"}

| Grup       | Item           | Rute                   | Tampil bila                                                          |
| ---------- | -------------- | ---------------------- | -------------------------------------------------------------------- |
| Beranda    | Dasbor         | `/dashboard`           | — (selalu tampil)                                                    |
| Orang      | Direktori      | `/people`              | `hris.employee.read`                                                 |
| Orang      | Kehadiran      | `/attendance`          | `hris.attendance.read`                                               |
| Saya       | Kehadiran saya | `/me/attendance`       | `hris.attendance.read` ATAU `hris.self.read`                         |
| Saya       | Cuti saya      | `/me/leave`            | `hris.leave.read`                                                    |
| Pekerjaan  | Notifikasi     | `/notifications`       | — (selalu tampil)                                                    |
| Laporan    | Laporan        | `/reports`             | `hris.report.view`                                                   |
| Laporan    | Ekspor         | `/exports`             | (`hris.report.export` ATAU `hris.audit.read`) DAN `hris.report.view` |
| Pengaturan | Profil         | `/settings/profile`    | — (menu pengaturan, selalu tampil)                                   |
| Pengaturan | Kata sandi     | `/settings/password`   | — (menu pengaturan, selalu tampil)                                   |
| Pengaturan | Tampilan       | `/settings/appearance` | — (menu pengaturan, selalu tampil)                                   |
| Pengaturan | Keamanan       | `/settings/security`   | — (menu pengaturan, selalu tampil)                                   |

:::

Item yang **tidak** tampil di sidebar untuk peran ini: Profil saya
(`/me/profile`), Slip gaji saya (`/me/payslips`), Persetujuan (`/approvals`),
Penggajian (`/payroll*`), Rekrutmen (`/hiring*`), Kinerja (`/performance*`),
Organisasi (`/organization`), dan Administrasi (`/admin/users`, `/admin/roles`,
`/admin/access`, `/admin/audit`). Tidak ada grup yang dirender kosong.

## Matriks izin {#attendance-admin-permissions}

`HRIS-ROLE-010` memberikan **10 token izin** di registri
(`src/lib/identity/permission-registry.ts`). Tabel mencantumkan setiap token
yang dimiliki beserta modul, aksi, label registri, dan permukaan yang
memeriksanya.

::: table {#tbl-adm-permissions caption="Token izin yang dimiliki Admin Kehadiran"}

| Token                              | Modul      | Aksi               | Label registri                                                 | Diperiksa oleh                                                                                                               |
| ---------------------------------- | ---------- | ------------------ | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `hris.attendance.read`             | attendance | `read`             | read attendance events/days/history in scope                   | `/attendance`, `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`, `/me/attendance`, API baca kehadiran |
| `hris.attendance.schedule.manage`  | attendance | `schedule.manage`  | shifts and employee schedules                                  | Dialog shift dan jadwal, aksi arsip, API tulis shift/jadwal                                                                  |
| `hris.attendance.site.manage`      | attendance | `site.manage`      | sites and geofences                                            | Dialog lokasi, aksi arsip, API tulis geofence                                                                                |
| `hris.attendance.policy.manage`    | attendance | `policy.manage`    | attendance policy config (late threshold, WFH, photo, offline) | Tidak ada layar atau API berpenjaga pada build ini (token tanpa efek untuk slice ini)                                        |
| `hris.attendance.correction.admin` | attendance | `correction.admin` | admin/bulk corrections                                         | `/corrections/bulk`, koreksi admin untuk karyawan lain, API event manual                                                     |
| `hris.attendance.event.ingest`     | attendance | `event.ingest`     | device/agent event ingestion (service accounts)                | `POST /api/v1/attendance/events`                                                                                             |
| `hris.employee.read`               | employee   | `read`             | read employee records in scope                                 | `/people`, `/people/[id]`, laporan `employee.directory`                                                                      |
| `hris.report.view`                 | report     | `view`             | run and save reports in scope                                  | `/reports`, `/reports/[key]`, `/exports`, tampilan tersimpan                                                                 |
| `hris.report.export`               | report     | `export`           | request report exports                                         | `/exports`, `requestExportAction`, dialog ekspor                                                                             |
| `hris.leave.read`                  | leave      | `read`             | read leave requests and balances in scope                      | `/me/leave`, laporan `leave.balances` dan `leave.recap`                                                                      |

:::

Token berikut sengaja **tidak** dimiliki, dan permukaan yang bergantung
padanya tetap tersembunyi atau mengembalikan `/403`:

::: table {#tbl-adm-missing-tokens caption="Token relevan yang tidak dimiliki Admin Kehadiran"}

| Token                                            | Konsekuensi untuk peran ini                                                         |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `hris.attendance.correction.approve`             | Tidak dapat memutuskan koreksi; rute dan API keputusan mengembalikan 403            |
| `hris.leave.approve`                             | Tidak dapat memutuskan cuti; `/approvals` mengembalikan 403                         |
| `hris.leave.request`                             | Tidak dapat mengajukan cuti; `/me/leave/new` mengembalikan 403, tanpa tombol ajukan |
| `hris.leave.override`                            | Tidak dapat membatalkan atau meng-override permintaan cuti                          |
| `hris.self.read`                                 | Tidak diperlukan untuk `/me/attendance` karena `hris.attendance.read` memenuhi OR   |
| `hris.employee.create` / `.update`               | Tanpa tombol Karyawan baru; `/people/new` mengembalikan 403                         |
| `hris.statutory.view` / `hris.salary.view`       | Kolom statutori, bank, dan gaji tetap disamarkan                                    |
| `hris.export`                                    | Ekspor laporan sensitif tetap nonaktif                                              |
| `hris.identity.*` / `hris.audit.read`            | Grup Administrasi tersembunyi; `/admin/*` mengembalikan 403                         |
| `hris.config.manage`                             | Tidak dapat mengubah konfigurasi kebijakan kehadiran lewat `/api/v1/config`         |
| `hris.org.read`, baca payroll/hiring/performance | Modulnya tersembunyi dan URL langsung mengembalikan 403                             |

:::

## Halaman yang dapat dijangkau {#attendance-admin-pages-table}

`coverage.mjs` melaporkan **18 halaman dapat dijangkau**: 12 dijangkau melalui
navigasi (dan sebagian besar juga lolos penjaga halaman) dan 6 hanya melalui
penjaga halaman, tidak ditautkan dari sidebar.

::: table {#tbl-adm-pages caption="Halaman yang dapat dijangkau Admin Kehadiran"}

| Rute                      | Grup | Izin penjaga                       | Jalur         |
| ------------------------- | ---- | ---------------------------------- | ------------- |
| `/attendance`             | app  | `hris.attendance.read`             | nav + penjaga |
| `/attendance/corrections` | app  | `hris.attendance.read`             | penjaga saja  |
| `/attendance/days`        | app  | `hris.attendance.read`             | penjaga saja  |
| `/attendance/exceptions`  | app  | `hris.attendance.read`             | penjaga saja  |
| `/corrections/bulk`       | app  | `hris.attendance.correction.admin` | penjaga saja  |
| `/dashboard`              | app  | `hris.identity.user.read`          | nav saja      |
| `/exports`                | app  | `hris.report.view`                 | nav + penjaga |
| `/me/attendance`          | app  | `hris.attendance.read`             | nav + penjaga |
| `/me/leave`               | app  | `hris.leave.read`                  | nav + penjaga |
| `/notifications`          | app  | — (hanya sesi)                     | nav saja      |
| `/people`                 | app  | `hris.employee.read`               | nav + penjaga |
| `/people/[id]`            | app  | `hris.employee.read`               | penjaga saja  |
| `/reports`                | app  | `hris.report.view`                 | nav + penjaga |
| `/reports/[key]`          | app  | `hris.report.view`                 | penjaga saja  |
| `/settings/appearance`    | app  | — (hanya sesi)                     | nav saja      |
| `/settings/password`      | app  | — (hanya sesi)                     | nav saja      |
| `/settings/profile`       | app  | — (hanya sesi)                     | nav saja      |
| `/settings/security`      | app  | — (hanya sesi)                     | nav saja      |

:::

Catatan yang membedakan tabel statis dari perilaku langsung:

- `/dashboard` tidak memiliki pengalihan penjaga `hris.identity.user.read`;
  tanpa token tersebut halaman merender varian dasbor profil pribadi (nama,
  email, peran, status, jabatan, telepon, kartu peran/status/keamanan, serta
  tautan pengaturan) alih-alih dasbor statistik pengguna.
- `/attendance` memakai parameter kueri `tab`: `tab=sites` (bawaan),
  `tab=shifts`, `tab=schedules`. Ketiga tab berada pada rute yang sama dan
  ketiganya dapat dijangkau peran ini.
- `/attendance/days`, `/attendance/corrections`, dan `/attendance/exceptions`
  ditautkan dari tombol header `/attendance`; ketiganya dapat dijangkau lewat
  penjaga meskipun bukan item sidebar.
- `/corrections/bulk` ditautkan dari tombol **Koreksi massal** pada
  `/attendance/corrections` bila `hris.attendance.correction.admin` dimiliki.
- `/people/[id]` dijangkau dari tautan baris direktori; `/reports/[key]`
  dijangkau dari kartu laporan di katalog.
- `/settings` mengalihkan ke `/settings/profile`; keempat halaman pengaturan
  ada dan dapat dijangkau tanpa token izin karena hanya memerlukan sesi aktif.
- Enam halaman penjaga saja cocok dengan celah cakupan "Halaman dapat
  dijangkau yang tidak ditautkan dari navigasi": `/attendance/corrections`,
  `/attendance/days`, `/attendance/exceptions`, `/corrections/bulk`,
  `/people/[id]`, `/reports/[key]`.

## Tindakan server yang dapat dijangkau {#attendance-admin-actions}

`coverage.mjs` memindai fungsi async yang diekspor pada berkas `"use server"`
dan melaporkan **13 tindakan server yang dapat dijangkau dari 102** untuk peran
ini. Setiap tindakan yang cocok memeriksa token izin yang dimiliki
`HRIS-ROLE-010`.

::: table {#tbl-adm-actions caption="Tindakan server yang dapat dijangkau Admin Kehadiran"}

| Tindakan                | Berkas                             | Izin yang dimiliki                | Layar atau pemicu                            |
| ----------------------- | ---------------------------------- | --------------------------------- | -------------------------------------------- |
| `createSiteAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`     | Dialog buat lokasi                           |
| `updateSiteAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`     | Dialog ubah lokasi                           |
| `archiveSiteAction`     | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`     | Konfirmasi arsip lokasi                      |
| `createShiftAction`     | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Dialog buat shift                            |
| `updateShiftAction`     | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Dialog ubah shift                            |
| `archiveShiftAction`    | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Konfirmasi arsip shift                       |
| `createScheduleAction`  | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Dialog buat jadwal                           |
| `updateScheduleAction`  | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Dialog ubah jadwal                           |
| `archiveScheduleAction` | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage` | Konfirmasi arsip jadwal                      |
| `requestExportAction`   | `src/lib/reporting/ui-actions.ts`  | `hris.report.export`              | Dialog ekspor pada detail laporan dan Ekspor |
| `createSavedViewAction` | `src/lib/reporting/ui-actions.ts`  | `hris.report.view`                | Dialog simpan tampilan pada laporan          |
| `updateSavedViewAction` | `src/lib/reporting/ui-actions.ts`  | `hris.report.view`                | Dialog ubah tampilan tersimpan               |
| `deleteSavedViewAction` | `src/lib/reporting/ui-actions.ts`  | `hris.report.view`                | Konfirmasi hapus tampilan tersimpan          |

:::

### Tindakan inline dan tanpa penjaga pada layar yang dapat dijangkau {#attendance-admin-inline-actions}

Pemindai cakupan hanya menghitung tindakan yang diekspor. Beberapa permukaan
yang dapat dijangkau mengirim melalui tindakan server inline yang dideklarasikan
di dalam `page.tsx`, atau melalui tindakan berlingkup sesi yang tidak membawa
token izin (dilaporkan di celah cakupan sebagai "Tindakan server tanpa
pemeriksaan izin"). Tindakan tersebut tetap bagian dari perilaku peran:

::: table {#tbl-adm-inline-actions caption="Tindakan inline dan berlingkup sesi yang dapat dijangkau Admin Kehadiran"}

| Tindakan                          | Lokasi                                          | Penjaga                                                             | Dipakai dari                                             |
| --------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------- |
| `submitCorrection` (inline)       | `src/app/(app)/attendance/corrections/page.tsx` | Memanggil `createCorrection` (diri sendiri atau `correction.admin`) | Formulir permintaan koreksi di `/attendance/corrections` |
| `submitBulk` (inline)             | `src/app/(app)/corrections/bulk/page.tsx`       | Memanggil `bulkAdminCorrection` (`correction.admin`)                | Formulir koreksi massal di `/corrections/bulk`           |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`              | `authActionClient` (hanya diri sendiri)                             | Formulir koreksi di `/me/attendance/corrections`         |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`               | `authActionClient` + pemeriksaan kepemilikan ekspor                 | Tombol unduh di `/exports`                               |
| `updateProfileAction`             | `src/lib/settings/actions.ts`                   | `authActionClient` (hanya profil sendiri)                           | Formulir profil di `/settings/profile`                   |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`        | `authActionClient` (notifikasi sendiri)                             | **Tandai dibaca** di `/notifications`                    |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`        | `authActionClient` (notifikasi sendiri)                             | **Tandai semua dibaca** di `/notifications`              |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`                | `authActionClient` (preferensi sesi)                                | Pemilih bahasa di `/settings/appearance`                 |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts`      | `authActionClient`                                                  | Konfirmasi kata sandi sebelum perubahan 2FA              |

:::

::: callout {type="note" title="Mengapa hitungan cakupan 13"}

Hanya tindakan yang diekspor yang sumbernya memuat panggilan izin untuk token
yang dimiliki yang dihitung sebagai "tindakan server yang dapat dijangkau".
Tindakan inline di atas divalidasi oleh layanan domain yang dipanggilnya
(misalnya `createCorrection` memeriksa `hris.attendance.correction.admin` saat
menargetkan karyawan lain) dan tindakan berlingkup sesi dibatasi oleh pelaku
yang masuk. Daftar celah lengkap tanpa filter dari `coverage.mjs` direproduksi
di [Ringkasan cakupan](#attendance-admin-coverage).

:::

## Permukaan API {#attendance-admin-api}

API kehadiran mencerminkan layar dan memeriksa izin yang sama dekat dengan
data. Admin Kehadiran dapat memakai endpoint baca, endpoint tulis lokasi/shift/
jadwal, pembuatan koreksi, koreksi admin massal, pembuatan event manual,
ingesti event, serta check-in/check-out sendiri. Endpoint keputusan koreksi
memerlukan `hris.attendance.correction.approve` dan mengembalikan 403 untuk
peran ini. Endpoint tulis menerima kunci idempotensi (header atau
`client_request_id`) dan memutar ulang respons awal pada percobaan ulang dengan
kunci yang sama.

::: table {#tbl-adm-api caption="Endpoint API kehadiran yang dapat dipakai Admin Kehadiran"}

| Metode   | Endpoint                                                 | Izin                                                 | Catatan                                                             |
| -------- | -------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------- |
| `GET`    | `/api/v1/attendance/days`                                | `hris.attendance.read`                               | Filter `employeeId`, `from`, `to`, `status`, `limit`, `cursor`      |
| `GET`    | `/api/v1/attendance/days/[employeeId]/[workDate]`        | `hris.attendance.read`                               | Satu hari terhitung untuk karyawan yang dapat diakses               |
| `GET`    | `/api/v1/attendance/events`                              | `hris.attendance.read`                               | Filter `employeeId`, `from`, `to`, `eventType`, `limit`, `cursor`   |
| `POST`   | `/api/v1/attendance/events`                              | `hris.attendance.event.ingest`                       | Body `events` array; ingesti idempoten per item                     |
| `POST`   | `/api/v1/attendance/events/manual`                       | `hris.attendance.correction.admin`                   | Koreksi manual CLOCK_IN/CLOCK_OUT untuk karyawan yang dapat diakses |
| `GET`    | `/api/v1/attendance/exceptions`                          | `hris.attendance.read`                               | Filter `employeeId`, `workDate`, `status`                           |
| `GET`    | `/api/v1/attendance/corrections`                         | `hris.attendance.read`                               | Filter `employeeId`, `from`, `to`, `status`, `limit`, `cursor`      |
| `POST`   | `/api/v1/attendance/corrections`                         | diri sendiri atau `hris.attendance.correction.admin` | Membuat koreksi `PENDING` dan memulai alur kerja koreksi            |
| `GET`    | `/api/v1/attendance/corrections/[correctionId]`          | `hris.attendance.read`                               | Satu koreksi dalam tenant dan cakupan                               |
| `POST`   | `/api/v1/attendance/corrections/bulk`                    | `hris.attendance.correction.admin`                   | Body `reason`, `rows` (maks 200), `dryRun`                          |
| `POST`   | `/api/v1/attendance/corrections/[correctionId]/decision` | `hris.attendance.correction.approve`                 | Tidak dapat dipakai peran ini (403)                                 |
| `POST`   | `/api/v1/attendance/check-in`                            | sesi (karyawan sendiri)                              | Kunci header/idempotensi wajib                                      |
| `POST`   | `/api/v1/attendance/check-out`                           | sesi (karyawan sendiri)                              | Kunci header/idempotensi wajib                                      |
| `GET`    | `/api/v1/attendance/geofences`                           | `hris.attendance.read`                               | Mencantumkan lokasi dalam cakupan perusahaan                        |
| `POST`   | `/api/v1/attendance/geofences`                           | `hris.attendance.site.manage`                        | Membuat lokasi kerja                                                |
| `GET`    | `/api/v1/attendance/geofences/[siteId]`                  | `hris.attendance.read`                               | Satu lokasi kerja                                                   |
| `PATCH`  | `/api/v1/attendance/geofences/[siteId]`                  | `hris.attendance.site.manage`                        | Mengubah lokasi kerja                                               |
| `DELETE` | `/api/v1/attendance/geofences/[siteId]`                  | `hris.attendance.site.manage`                        | Mengarsipkan lokasi (ditolak bila terpakai)                         |
| `GET`    | `/api/v1/attendance/shifts`                              | `hris.attendance.read`                               | Filter `companyId`, `active`                                        |
| `POST`   | `/api/v1/attendance/shifts`                              | `hris.attendance.schedule.manage`                    | Membuat shift                                                       |
| `GET`    | `/api/v1/attendance/shifts/[shiftId]`                    | `hris.attendance.read`                               | Satu shift                                                          |
| `PATCH`  | `/api/v1/attendance/shifts/[shiftId]`                    | `hris.attendance.schedule.manage`                    | Mengubah shift                                                      |
| `DELETE` | `/api/v1/attendance/shifts/[shiftId]`                    | `hris.attendance.schedule.manage`                    | Mengarsipkan shift (ditolak bila dipakai jadwal aktif)              |
| `GET`    | `/api/v1/attendance/schedules`                           | `hris.attendance.read`                               | Filter `employeeId`, `shiftId`, `active`                            |
| `POST`   | `/api/v1/attendance/schedules`                           | `hris.attendance.schedule.manage`                    | Membuat jadwal                                                      |
| `GET`    | `/api/v1/attendance/schedules/[scheduleId]`              | `hris.attendance.read`                               | Satu jadwal                                                         |
| `PATCH`  | `/api/v1/attendance/schedules/[scheduleId]`              | `hris.attendance.schedule.manage`                    | Mengubah jadwal                                                     |
| `DELETE` | `/api/v1/attendance/schedules/[scheduleId]`              | `hris.attendance.schedule.manage`                    | Mengarsipkan jadwal                                                 |

:::

## Ringkasan cakupan {#attendance-admin-coverage}

`node scripts/manual/coverage.mjs --role attendance-admin` melaporkan matriks
berikut. Setiap celah pada keluaran alat dijelaskan oleh batas peran atau
merupakan catatan seluruh produk yang tidak spesifik untuk slice ini.

::: table {#tbl-adm-coverage-summary caption="Ringkasan matriks cakupan"}

| Metrik                                              | Nilai                                                                                                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Kode peran                                          | `HRIS-ROLE-010`                                                                                                                                                    |
| Akun demo                                           | `attendance@example.com`                                                                                                                                           |
| Token izin diberikan                                | 10                                                                                                                                                                 |
| Item navigasi yang dapat dijangkau                  | 12                                                                                                                                                                 |
| Halaman yang dapat dijangkau                        | 18 (6 lewat penjaga langsung, tidak di nav)                                                                                                                        |
| Tindakan server yang dapat dijangkau                | 13 dari 102                                                                                                                                                        |
| Kode peran hilang di registri                       | tidak ada                                                                                                                                                          |
| Akun demo hilang dari `prisma/seed.ts`              | tidak                                                                                                                                                              |
| Item nav tanpa rute halaman (terlihat peran)        | tidak ada                                                                                                                                                          |
| Token izin tak dikenal di navigasi/halaman/tindakan | tidak ada                                                                                                                                                          |
| Halaman app tanpa token izin                        | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security` |
| Tindakan server tanpa pemeriksaan izin              | 16 (lihat daftar di bawah)                                                                                                                                         |
| Halaman dapat dijangkau tidak ditautkan dari nav    | `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/corrections/bulk`, `/people/[id]`, `/reports/[key]`                                     |

:::

Enam belas tindakan server yang tidak memuat panggilan izin di sumber yang
dipindai adalah helper seluruh produk:
`src/lib/attendance/me-actions.ts#createCorrectionAction`,
`src/lib/attendance/me-actions.ts#cancelLeaveAction`,
`src/lib/auth/confirm-password-actions.ts#confirmPasswordAction`,
`src/lib/hiring/ui-actions.ts#moveApplicationStageAction`,
`src/lib/i18n/locale-actions.ts#setLocale`,
`src/lib/identity/actions.ts#endMyImpersonationAction`,
`src/lib/people/ui-actions.ts#updateSelfProfileAction`,
`src/lib/people/ui-record-actions.ts#completeOnboardingTaskAction`,
`src/lib/people/ui-record-actions.ts#waiveOnboardingTaskAction`,
`src/lib/people/ui-record-actions.ts#generateOnboardingTasksAction`,
`src/lib/performance/ui-actions.ts#assignPeerReviewersAction`,
`src/lib/performance/ui-actions.ts#computeGapsAction`,
`src/lib/reporting/ui-actions.ts#createExportDownloadTokenAction`,
`src/lib/settings/actions.ts#updateProfileAction`,
`src/app/(app)/notifications/actions.ts#markNotificationReadAction`,
`src/app/(app)/notifications/actions.ts#markAllNotificationsReadAction`.
Hanya helper layanan mandiri, pengaturan, locale, notifikasi, dan unduh ekspor
yang dapat dijangkau peran ini; sisanya milik modul yang tidak dapat dibuka
peran ini (`/hiring`, `/performance`, `/people/new`, administrasi).

## Batas di luar cakupan dan 403 {#attendance-admin-boundaries}

Navigasi langsung ke rute yang token penjaganya tidak dimiliki peran ini
mengalihkan ke `/403` (HTTP 200 dengan halaman 403). Aplikasi hasil seed yang
berjalan mengonfirmasi pengalihan berikut untuk peran ini:

::: table {#tbl-adm-out-of-scope caption="Rute di luar batas Admin Kehadiran"}

| Grup rute                | Rute                                                                                                                                                             | Hasil langsung                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Persetujuan              | `/approvals`, `/approvals/[id]`                                                                                                                                  | `/approvals` → `/403`; id tak dikenal → 404      |
| Keputusan koreksi        | `/corrections/[correctionId]/decision`                                                                                                                           | Dialihkan ke `/403` (butuh `correction.approve`) |
| Pengajuan cuti mandiri   | `/me/leave/new`                                                                                                                                                  | Dialihkan ke `/403` (butuh `hris.leave.request`) |
| Profil/slip gaji sendiri | `/me/profile`, `/me/payslips`                                                                                                                                    | Dialihkan ke `/403`                              |
| Karyawan baru            | `/people/new`                                                                                                                                                    | Dialihkan ke `/403`                              |
| Administrasi             | `/admin/access`, `/admin/audit`, `/admin/roles`, `/admin/roles/[id]`, `/admin/users`                                                                             | Dialihkan ke `/403`                              |
| Organisasi               | `/organization`                                                                                                                                                  | Dialihkan ke `/403`                              |
| Penggajian               | `/payroll`, `/payroll/adjustments`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`                                                          | Dialihkan ke `/403`                              |
| Rekrutmen                | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers`       | Dialihkan ke `/403`                              |
| Kinerja                  | `/performance`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career`, `/performance/cycles/[id]` | Dialihkan ke `/403`                              |

:::

### Halaman yang dihilangkan cakupan tetapi tetap ada di aplikasi {#attendance-admin-coverage-omitted}

`coverage.mjs` menghilangkan halaman dari daftar yang dapat dijangkau bila
halaman itu tidak memiliki panggilan izin penjaga di sumbernya dan bukan item
sidebar. Dua halaman semacam itu penting untuk peran ini dan didokumentasikan
secara tekstual di sini; keduanya **tidak** ada di `screenshots.json`:

- **`/me/attendance/corrections`** — halaman app tanpa penjaga (hanya sesi)
  yang merender formulir koreksi layanan mandiri dan daftar koreksi milik
  pelaku. Halaman ini dapat dijangkau di aplikasi langsung dan ditautkan dari
  `/me/attendance` melalui **Permintaan koreksi**; formulir mengirim
  `createCorrectionAction`. Karena cakupan mengklasifikasikannya sebagai
  halaman app tanpa token izin dan tidak ada di navigasi, halaman ini
  dikecualikan dari manifes tangkapan layar dan kumpulan gambar, tetapi
  merupakan permukaan layanan mandiri yang nyata.
- **`/settings`** — mengalihkan ke `/settings/profile`; dicantumkan sebagai
  halaman app tanpa penjaga oleh pemindai dan tidak dapat dijangkau
  terpisah sebagai konten.
- **`/notifications`** — item sidebar tanpa token izin; muncul di daftar yang
  dapat dijangkau melalui navigasi, sehingga didokumentasikan dan ditangkap
  secara normal.
  Sisa halaman app tanpa penjaga pada keluaran pemindai (`/approvals`,
  `/settings/appearance`, `/settings/password`, `/settings/profile`,
  `/settings/security`) entah dijaga pada perilaku langsung (`/approvals` → 403)
  atau merupakan halaman pengaturan khusus sesi yang sudah ada di tabel halaman
  yang dapat dijangkau.
