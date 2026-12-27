# Halaman, aksi dan izin Auditor {#auditor-pages-actions}

Bab ini adalah matriks cakupan zero-gap untuk peran Auditor. Isinya
menggabungkan keluaran statis `node scripts/manual/coverage.mjs --role auditor`
dengan audit rute dan aksi runtime sebagai `auditor@example.com` pada basis data
demo hasil seed.

## Metode dan hasil cakupan {#auditor-coverage-method}

Jalankan dari root repositori:

```sh
node scripts/manual/coverage.mjs --role auditor
```

Hasil statis untuk `auditor`:

- 28 token izin; kode peran `HRIS-ROLE-011`; akun demo ada di `prisma/seed.ts`.
- 29 item navigasi (25 aplikasi + 4 pengaturan).
- 41 halaman statis (29 lewat navigasi, 12 lewat guard langsung).
- 5 server action cocok izin; aksi swalayan terautentikasi dijelaskan di
  [Server action yang dapat dijangkau](#auditor-action-matrix).
- Tidak ada token izin tak dikenal pada navigasi, guard halaman atau aksi, dan
  tidak ada item navigasi tanpa rute.

Audit runtime mengunjungi setiap rute aplikasi dan varian query di browser
sungguhan. Hasilnya **41 halaman aplikasi dapat dijangkau** dan satu false
positive statis dikoreksi:

- `/performance/team` tercantum statis karena token guard pertama
  `hris.performance.cycle.read`, tetapi halaman juga mensyaratkan
  `hris.performance.assessment.manager` atau `hris.performance.goal.manage`;
  runtime mengalihkan ke `/403`.
- `/me/attendance/corrections` dapat dijangkau tanpa token guard halaman dan
  tidak ada di navigasi, sehingga daftar statis melewatkannya. Halaman ini
  dicatat di bawah dan dihitung dalam 41 halaman terjangkau.

::: callout {type="warning" title="Cakupan statis versus guard runtime"}
CLI cakupan mencatat token izin pertama di sumber halaman. Halaman yang memeriksa
token kedua atau izin per tab tetap dapat mengalihkan ke `/403`. Karena itu
matriks di bawah mencatat hasil runtime.
:::

## Peta navigasi {#auditor-nav-map}

Sidebar difilter dari `src/config/navigation.ts`; grup kosong disembunyikan.
Label Indonesia di bawah sama dengan yang tampil di aplikasi.

::: table {#tbl-auditor-nav-top caption="Item navigasi Auditor — Beranda sampai Penggajian"}

| Grup       | Item             | Href                   | Kondisi izin                                              |
| ---------- | ---------------- | ---------------------- | --------------------------------------------------------- |
| Beranda    | Dasbor           | `/dashboard`           | selalu tampil                                             |
| Orang      | Direktori        | `/people`              | `hris.employee.read`                                      |
| Orang      | Organisasi       | `/organization`        | `hris.org.read`                                           |
| Orang      | Kehadiran        | `/attendance`          | `hris.attendance.read`                                    |
| Saya       | Profil saya      | `/me/profile`          | `hris.self.read`                                          |
| Saya       | Kehadiran saya   | `/me/attendance`       | `hris.attendance.read` atau `hris.self.read`              |
| Saya       | Cuti saya        | `/me/leave`            | `hris.leave.read`                                         |
| Saya       | Slip gaji saya   | `/me/payslips`         | `hris.self.read` DAN `hris.payroll.payslip.read`          |
| Pekerjaan  | Notifikasi       | `/notifications`       | selalu tampil                                             |
| Penggajian | Periode & proses | `/payroll`             | `hris.payroll.period.read` atau `hris.payroll.run.read`   |
| Penggajian | Penyesuaian      | `/payroll/adjustments` | `hris.payroll.adjustment.read` atau `hris.payroll.adjust` |
| Penggajian | Slip gaji        | `/payroll/payslips`    | `hris.payroll.payslip.read`                               |

:::

::: table {#tbl-auditor-nav-bottom caption="Item navigasi Auditor — Rekrutmen sampai Pengaturan"}

| Grup         | Item                                   | Href                                               | Kondisi izin                                                                                             |
| ------------ | -------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Rekrutmen    | Lowongan                               | `/hiring/vacancies`                                | `hris.hiring.vacancy.read`                                                                               |
| Rekrutmen    | Pipeline                               | `/hiring/pipeline`                                 | `hris.hiring.vacancy.read`                                                                               |
| Rekrutmen    | Kandidat                               | `/hiring/candidates`                               | `hris.hiring.candidate.read`                                                                             |
| Rekrutmen    | Wawancara                              | `/hiring/interviews`                               | `hris.hiring.candidate.read` atau `hris.hiring.application.manage`                                       |
| Rekrutmen    | Penawaran                              | `/hiring/offers`                                   | `hris.hiring.offer.manage` atau `hris.hiring.candidate.read`                                             |
| Kinerja      | Kinerja saya                           | `/performance/my`                                  | `hris.performance.cycle.read`                                                                            |
| Kinerja      | Kompetensi                             | `/performance/competency`                          | `hris.competency.gap.read` atau `hris.competency.framework.manage` atau `hris.competency.mapping.manage` |
| Kinerja      | Karier                                 | `/performance/career`                              | `hris.performance.cycle.read` atau `hris.careerpath.manage`                                              |
| Laporan      | Laporan                                | `/reports`                                         | `hris.report.view`                                                                                       |
| Laporan      | Ekspor                                 | `/exports`                                         | `hris.report.export` atau `hris.audit.read`, plus grup `hris.report.view`                                |
| Administrasi | Pengguna                               | `/admin/users`                                     | `hris.identity.user.read`                                                                                |
| Administrasi | Peran                                  | `/admin/roles`                                     | `hris.identity.role.read`                                                                                |
| Administrasi | Log audit                              | `/admin/audit`                                     | `hris.audit.read`                                                                                        |
| Pengaturan   | Profil, Kata sandi, Tampilan, Keamanan | `/settings/{profile,password,appearance,security}` | semua pengguna yang masuk                                                                                |

:::

Item tersembunyi karena token tidak dimiliki: Persetujuan, Siklus, Tinjauan
tim, Pengembangan dan Cakupan akses.

## Token izin per modul {#auditor-permission-tokens}

::: table {#tbl-auditor-tokens-core caption="Token izin — modul baca inti"}

| Token                           | Efek praktis untuk Auditor                                               |
| ------------------------------- | ------------------------------------------------------------------------ |
| `hris.identity.user.read`       | Statistik dasbor, daftar Pengguna dan aturan masking kode karyawan       |
| `hris.identity.role.read`       | Daftar Peran dan detail peran read-only                                  |
| `hris.identity.permission.read` | Katalog izin pada detail peran                                           |
| `hris.audit.read`               | Layar log audit, laporan audit events dan daftar semua job ekspor tenant |
| `hris.report.view`              | Katalog, detail laporan dan tampilan tersimpan                           |
| `hris.report.export`            | Meminta job ekspor CSV/HTML                                              |
| `hris.export`                   | Izin untuk laporan sensitif bertanda `sensitive` atau `hris.export`      |
| `hris.employee.read`            | Direktori dan profil karyawan (bermasker)                                |
| `hris.self.read`                | Ringkasan karyawan sendiri, Profil saya, Kehadiran saya, Slip gaji saya  |
| `hris.org.read`                 | Tab pohon Organisasi                                                     |
| `hris.position.read`            | Tab Posisi                                                               |
| `hris.master.read`              | Tab Master data dan label tipe kepegawaian                               |
| `hris.document.read`            | Tab Dokumen profil karyawan                                              |
| `hris.onboarding.read`          | Tab Onboarding profil karyawan                                           |
| `hris.timeline.read`            | Tab Timeline profil karyawan                                             |

:::

::: table {#tbl-auditor-tokens-modules caption="Token izin — modul baca operasional"}

| Token                            | Efek praktis untuk Auditor                                                      |
| -------------------------------- | ------------------------------------------------------------------------------- |
| `hris.attendance.read`           | Situs, shift, jadwal, hari, koreksi dan pengecualian kehadiran (cakupan tenant) |
| `hris.leave.read`                | Saldo cuti dan permintaan cuti sendiri; laporan cuti                            |
| `hris.payroll.period.read`       | Daftar periode penggajian                                                       |
| `hris.payroll.run.read`          | Daftar proses, detail proses, laporan proses                                    |
| `hris.payroll.adjustment.read`   | Daftar penyesuaian penggajian                                                   |
| `hris.payroll.payslip.read`      | Daftar slip gaji, detail dan tampilan cetak                                     |
| `hris.payroll.component.read`    | Data komponen gaji pada tampilan penggajian                                     |
| `hris.payroll.compensation.read` | Ringkasan kompensasi read-only                                                  |
| `hris.payroll.monthlyvalue.read` | Kartu nilai bulanan pada detail proses                                          |
| `hris.hiring.vacancy.read`       | Lowongan, detail lowongan, papan pipeline dan template penawaran                |
| `hris.hiring.candidate.read`     | Kandidat, detail, wawancara dan daftar penawaran                                |
| `hris.performance.cycle.read`    | Kinerja saya (tab tujuan/hasil) dan kesiapan karier                             |
| `hris.competency.gap.read`       | Tab gap kompetensi dan laporan gap kompetensi                                   |

:::

## Halaman terjangkau — dasbor, identitas dan laporan {#auditor-reachable-core}

::: table {#tbl-pages-core caption="Halaman terjangkau: dasbor, identitas, audit dan pengaturan"}

| Rute                   | Guard / kondisi                                                    | Runtime         | Catatan                                              |
| ---------------------- | ------------------------------------------------------------------ | --------------- | ---------------------------------------------------- |
| `/dashboard`           | sesi + `hris.identity.user.read`                                   | 200             | Statistik, grafik, pengguna terbaru                  |
| `/admin/users`         | `hris.identity.user.read`                                          | 200             | Daftar read-only; kode karyawan orang lain bermasker |
| `/admin/roles`         | `hris.identity.role.read`                                          | 200             | 12 peran seed, hanya Lihat peran                     |
| `/admin/roles/[id]`    | `hris.identity.role.read`                                          | 200 / 404       | Detail peran Auditor; id tak dikenal 404             |
| `/admin/audit`         | `hris.audit.read`                                                  | 200             | Log audit read-only dan filter                       |
| `/reports`             | `hris.report.view`                                                 | 200             | 13 kartu laporan dalam 7 grup modul                  |
| `/reports/[key]`       | `hris.report.view` + izin laporan                                  | 200 / 403 / 404 | 13 key diizinkan; key tak dikenal 404                |
| `/exports`             | `hris.report.view` + (`hris.report.export` atau `hris.audit.read`) | 200             | Pusat job ekspor tenant                              |
| `/settings`            | sesi                                                               | redirect        | Mengalihkan ke `/settings/profile`                   |
| `/settings/profile`    | `requireSession`                                                   | 200             | Form profil akun sendiri                             |
| `/settings/password`   | `requireSession`                                                   | 200             | Form kata sandi sendiri                              |
| `/settings/appearance` | `requireSession`                                                   | 200             | Tema, bahasa, tema warna                             |
| `/settings/security`   | `requireSession`                                                   | 200             | Autentikasi dua faktor                               |

:::

## Halaman terjangkau — orang, kehadiran dan penggajian {#auditor-reachable-people}

::: table {#tbl-pages-people-attendance caption="Halaman terjangkau: orang, organisasi dan kehadiran"}

| Rute                         | Guard / kondisi                                                                           | Runtime         | Catatan                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------- |
| `/people`                    | `hris.employee.read`                                                                      | 200             | Direktori bermasker, 12 baris seed                         |
| `/people/[id]`               | `hris.employee.read` + cakupan                                                            | 200 / 403 / 404 | Data sendiri sebagian terlihat; orang lain bermasker penuh |
| `/organization`              | `hris.org.read`                                                                           | 200             | Tab Pohon, Posisi, Master data                             |
| `/attendance`                | `hris.attendance.read`                                                                    | 200             | Tab Situs, Shift, Jadwal                                   |
| `/attendance/days`           | `hris.attendance.read`                                                                    | 200             | Daftar seed kosong                                         |
| `/attendance/corrections`    | `hris.attendance.read`                                                                    | 200             | Daftar koreksi tenant + form permintaan sendiri            |
| `/attendance/exceptions`     | `hris.attendance.read`                                                                    | 200             | Daftar seed kosong                                         |
| `/me/attendance`             | `requireActor` saja (riwayat butuh `hris.attendance.read`; kuota butuh `hris.leave.read`) | 200             | Kartu punch, riwayat, kuota cuti sendiri                   |
| `/me/attendance/corrections` | sesi (tanpa token)                                                                        | 200             | Form koreksi dan permintaan sendiri                        |
| `/me/leave`                  | `hris.leave.read`                                                                         | 200             | Saldo cuti dan permintaan sendiri                          |
| `/me/profile`                | `hris.self.read`                                                                          | 200             | Ringkasan karyawan sendiri read-only                       |

:::

::: table {#tbl-pages-payroll caption="Halaman terjangkau: penggajian dan slip gaji"}

| Rute                     | Guard / kondisi                                         | Runtime         | Catatan                                                   |
| ------------------------ | ------------------------------------------------------- | --------------- | --------------------------------------------------------- |
| `/payroll`               | `hris.payroll.period.read` atau `hris.payroll.run.read` | 200             | Kartu periode dan proses; kosong di seed                  |
| `/payroll/runs/[id]`     | `hris.payroll.run.read`                                 | 200 / 403 / 404 | Detail proses, varians, nilai bulanan; id tak dikenal 404 |
| `/payroll/adjustments`   | `hris.payroll.adjustment.read`                          | 200             | Riwayat penyesuaian; kosong di seed                       |
| `/payroll/payslips`      | `hris.payroll.payslip.read`                             | 200             | Slip gaji tenant; nominal bermasker                       |
| `/payroll/payslips/[id]` | `hris.payroll.payslip.read` + cakupan                   | 200 / 403 / 404 | Detail nominal dan potongan bermasker                     |
| `/payslips/[id]`         | `hris.payroll.payslip.read` + cakupan                   | 200 / 403 / 404 | Slip gaji cetak; pemberitahuan masker                     |
| `/me/payslips`           | `hris.payroll.payslip.read` DAN `hris.self.read`        | 200             | Riwayat slip gaji sendiri; kosong di seed                 |

:::

## Halaman terjangkau — rekrutmen, kinerja dan notifikasi {#auditor-reachable-modules}

::: table {#tbl-pages-hiring caption="Halaman terjangkau: rekrutmen"}

| Rute                      | Guard / kondisi                                                    | Runtime         | Catatan                                   |
| ------------------------- | ------------------------------------------------------------------ | --------------- | ----------------------------------------- |
| `/hiring/vacancies`       | `hris.hiring.vacancy.read`                                         | 200             | Filter dan status; tanpa tombol buat      |
| `/hiring/vacancies/[id]`  | `hris.hiring.vacancy.read` + cakupan                               | 200 / 403 / 404 | Detail lowongan; seed kosong              |
| `/hiring/pipeline`        | `hris.hiring.vacancy.read`                                         | 200             | Pemilih lowongan; state kosong            |
| `/hiring/candidates`      | `hris.hiring.candidate.read`                                       | 200             | Filter kandidat; state kosong             |
| `/hiring/candidates/[id]` | `hris.hiring.candidate.read` + cakupan                             | 200 / 403 / 404 | Detail kandidat dan lamaran               |
| `/hiring/interviews`      | `hris.hiring.candidate.read` atau `hris.hiring.application.manage` | 200             | Daftar read-only; tanpa dialog jadwal     |
| `/hiring/offers`          | `hris.hiring.offer.manage` atau `hris.hiring.candidate.read`       | 200             | Daftar penawaran dan template; tanpa buat |

:::

::: table {#tbl-pages-performance caption="Halaman terjangkau: kinerja dan notifikasi"}

| Rute                      | Guard / kondisi               | Runtime | Catatan                                         |
| ------------------------- | ----------------------------- | ------- | ----------------------------------------------- |
| `/performance/my`         | `hris.performance.cycle.read` | 200     | Tab tujuan bawaan dan hasil; tab self/peers 403 |
| `/performance/competency` | `hris.competency.gap.read`    | 200     | Tab gap bawaan; frameworks/mappings 403         |
| `/performance/career`     | `hris.performance.cycle.read` | 200     | Pemilih karyawan dan kesiapan promosi           |
| `/notifications`          | sesi (tanpa token)            | 200     | Notifikasi sendiri, tandai baca                 |

:::

## Server action yang dapat dijangkau {#auditor-action-matrix}

CLI cakupan mencocokkan lima server action berizin. Audit runtime juga
menemukan aksi swalayan terautentikasi yang dapat dijalankan Auditor. Tidak ada
server action yang memberi izin tulis bisnis.

::: table {#tbl-actions-permissioned caption="Server action berizin yang dapat dijangkau"}

| Aksi                         | Berkas                            | Izin                      | Fungsi untuk Auditor                                    |
| ---------------------------- | --------------------------------- | ------------------------- | ------------------------------------------------------- |
| `refreshIdentityUsersAction` | `src/lib/identity/actions.ts`     | `hris.identity.user.read` | Menyegarkan daftar Pengguna (tombol Refresh)            |
| `requestExportAction`        | `src/lib/reporting/ui-actions.ts` | `hris.report.export`      | Memvalidasi filter dan mengantrekan job ekspor CSV/HTML |
| `createSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`        | Menyimpan filter laporan sebagai tampilan privat        |
| `updateSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`        | Mengubah nama atau visibilitas tampilan milik sendiri   |
| `deleteSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`        | Menghapus tampilan milik sendiri                        |

:::

::: table {#tbl-actions-selfservice caption="Server action swalayan dan autentikasi yang dapat dijangkau"}

| Aksi                                                 | Berkas                                                        | Kondisi            | Fungsi                                              |
| ---------------------------------------------------- | ------------------------------------------------------------- | ------------------ | --------------------------------------------------- |
| `createExportDownloadTokenAction`                    | `src/lib/reporting/ui-actions.ts`                             | sesi + job siap    | Membuat URL unduhan bertanda tangan berumur 5 menit |
| `markNotificationReadAction`                         | `src/app/(app)/notifications/actions.ts`                      | notifikasi sendiri | Menandai satu notifikasi dibaca                     |
| `markAllNotificationsReadAction`                     | `src/app/(app)/notifications/actions.ts`                      | sesi               | Menandai semua notifikasi belum dibaca              |
| `updateProfileAction`                                | `src/lib/settings/actions.ts`                                 | sesi               | Mengubah nama, email, telepon, jabatan akun sendiri |
| `confirmPasswordAction`                              | `src/lib/auth/confirm-password-actions.ts`                    | sesi               | Konfirmasi kata sandi untuk alur sensitif           |
| `setLocale`                                          | `src/lib/i18n/locale-actions.ts`                              | sesi               | Menyimpan cookie `locale` (`en` atau `id`)          |
| `createCorrectionAction` / `submitCorrection` inline | `src/lib/attendance/me-actions.ts`, `/attendance/corrections` | karyawan sendiri   | Mengirim permintaan koreksi kehadiran sendiri       |

:::

Aksi terautentikasi lain ditolak oleh aturan domain: `updateSelfProfileAction`
butuh `hris.self.update`; `cancelLeaveAction` butuh `hris.leave.request` bahkan
untuk pemohon; `moveApplicationStageAction` butuh
`hris.hiring.application.manage` atau penugasan hiring manager; aksi onboarding
butuh kepemilikan tugas atau `hris.onboarding.manage`; `assignPeerReviewersAction`
dan `computeGapsAction` butuh manajemen siklus; `endMyImpersonationAction` tidak
punya sesi penyamaran aktif. Ganti kata sandi dan 2FA memakai endpoint Better
Auth `/api/auth/*`.

## Katalog rute terlarang dan 403 {#auditor-forbidden-routes}

Setiap halaman aplikasi di luar matriks terjangkau mengalihkan ke `/403` atau
404 bila record tidak ada. Seed tidak membuat approval, sehingga
`/approvals/[id]` acak mengembalikan 404 sebelum otorisasi record.

::: table {#tbl-forbidden-routes caption="Rute aplikasi yang mengalihkan ke /403 untuk Auditor"}

| Rute                                                       | Izin atau syarat tambahan                                                                                                     |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/admin/access`                                            | `hris.identity.access.manage`                                                                                                 |
| `/approvals`                                               | salah satu izin approval (`leave.approve`, `attendance.correction.approve`, `developmentplan.approve`, `payroll.run.approve`) |
| `/approvals/[id]`                                          | izin approval; record tidak ada menghasilkan 404 lebih dulu                                                                   |
| `/corrections/bulk`                                        | `hris.attendance.correction.admin`                                                                                            |
| `/corrections/[correctionId]/decision`                     | `hris.attendance.correction.approve`                                                                                          |
| `/me/leave/new`                                            | `hris.leave.request`                                                                                                          |
| `/people/new`                                              | `hris.employee.create`                                                                                                        |
| `/performance`                                             | `hris.performance.cycle.read` DAN (`cycle.manage` atau `calibrate`)                                                           |
| `/performance/cycles/[id]`                                 | manajemen siklus atau kalibrasi                                                                                               |
| `/performance/development`                                 | `hris.developmentplan.manage`                                                                                                 |
| `/performance/team`                                        | `hris.performance.cycle.read` DAN (`assessment.manager` atau `goal.manage`)                                                   |
| `/performance/my?tab=self` / `?tab=peers`                  | `performance.assessment.self` / `assessment.peer`                                                                             |
| `/performance/competency?tab=frameworks` / `?tab=mappings` | `competency.framework.manage` / `competency.mapping.manage`                                                                   |

:::

Data di luar cakupan dibedakan dari izin yang hilang: record tenant lain
menghasilkan `TENANT_SCOPE_VIOLATION` (redirect `/403` pada halaman dengan
probe tenant) atau `NOT_FOUND` (404). Id yang tidak ada seperti
`/people/does-not-exist` atau `/reports/unknown.key` menghasilkan halaman 404.
Respons 403 API memakai `FORBIDDEN_SCOPE` (403) atau `TENANT_SCOPE_VIOLATION`
(403).

## Daftar cannot-do {#auditor-cannot-do}

- **Membuat, mengubah atau menghapus karyawan, event kepegawaian, dokumen atau
  tugas onboarding.** Token: `hris.employee.create`, `hris.employee.update`,
  `hris.event.create`, `hris.document.upload`, `hris.document.manage`,
  `hris.onboarding.manage`, `hris.onboarding.waive`. Serahkan ke HR Admin.
- **Mengajukan atau menyetujui cuti, menyetujui koreksi kehadiran atau
  keputusan approval.** Token: `hris.leave.request` (bahkan untuk diri),
  `hris.leave.approve`, `hris.attendance.correction.approve`,
  `hris.attendance.correction.admin`. Serahkan ke manajer, HR Head atau Admin
  Kehadiran.
- **Membuka, menutup, menghitung, memverifikasi, menyetujui, tanda tangan,
  finalisasi atau membayar proses penggajian; membuat penyesuaian.** Token:
  `hris.payroll.period.manage`, `hris.payroll.run.execute`,
  `hris.payroll.run.verify`, `hris.payroll.run.approve`,
  `hris.payroll.finance.signoff`, `hris.payroll.finalize`,
  `hris.payroll.paid`, `hris.payroll.adjust`. Serahkan ke Petugas Penggajian
  atau Keuangan.
- **Melihat data statutori, bank atau gaji.** Token: `hris.statutory.view`,
  `hris.salary.view`. Nilai tetap bermasker/dihilangkan; minta laporan agregat
  atau tinjauan peran.
- **Mengelola identitas.** Token: `hris.identity.user.manage`,
  `hris.identity.role.manage`, `hris.identity.access.manage`,
  `hris.identity.link.manage`, `hris.identity.impersonate`,
  `hris.identity.mfa.admin`. Serahkan ke Admin Tenant.
- **Mengelola konfigurasi rekrutmen atau kinerja.** Token:
  `hris.hiring.vacancy.edit`, `hris.hiring.application.manage`,
  `hris.hiring.offer.manage`, `hris.hiring.convert`,
  `hris.hiring.config.manage`, `hris.performance.cycle.manage`,
  `hris.performance.assessment.*`, `hris.competency.framework.manage`,
  `hris.competency.mapping.manage`, `hris.developmentplan.manage`,
  `hris.careerpath.manage`. Serahkan ke Recruiter, Hiring Manager, HR Admin
  atau manajer karyawan.
- **Mengubah konfigurasi sistem, template notifikasi, penomoran atau
  impor/ekspor massal.** Token: `hris.config.manage`, `hris.workflow.config`,
  `hris.notification.template.manage`, `hris.bulk.import`, `hris.bulk.export`.
  Serahkan ke Admin Tenant atau HR Admin.

## Permukaan API yang dapat dijangkau Auditor {#auditor-api-surfaces}

Antarmuka memakai layanan yang sama dengan API berversi. Sesi Auditor dapat
membaca dan memakai keluarga API berikut. Permintaan tulis valid di luar
swalayan mengembalikan `FORBIDDEN_SCOPE` (403); permintaan tulis malformed
yang tidak menyertakan `Idempotency-Key`/`client_request_id` gagal
`VALIDATION_FAILED` (422) sebelum pemeriksaan izin.

::: table {#tbl-api-surfaces caption="Keluarga API yang boleh dipakai Auditor"}

| Keluarga API                                                                                 | Diizinkan untuk Auditor                                                    | Batas                                                                       |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `/api/v1/reports`, `/api/v1/reports/[key]`, views                                            | GET katalog, jalankan laporan, kelola tampilan tersimpan                   | Izin laporan dan masking berlaku sama                                       |
| `/api/v1/reports/[key]/export`                                                               | POST antre ekspor CSV/HTML                                                 | Butuh `hris.report.export` dan `hris.export` untuk laporan sensitif         |
| `/api/v1/exports`, `/api/v1/exports/[id]`, download-token, download, `/api/v1/files/[token]` | Daftar job tenant, lihat job, buat token, unduh artefak siap               | Token 5 menit; kedaluwarsa menghasilkan `EXPORT_EXPIRED`                    |
| `/api/v1/notifications`, `/[id]/read`, `/read-all`                                           | Baca notifikasi sendiri dan tandai baca                                    | Hanya pengguna sendiri                                                      |
| `/api/v1/employees`, `/[employeeId]`, timeline, documents                                    | Baca dalam cakupan tenant                                                  | Field bermasker; PATCH butuh `hris.employee.update` atau `hris.self.update` |
| `/api/v1/organization/tree`, `/api/v1/positions`, `/api/v1/job-definitions`                  | GET baca                                                                   | POST/PATCH butuh token manage                                               |
| `/api/v1/attendance/*`, `/api/v1/leave/*`                                                    | GET dalam cakupan tenant; check-in/out dan koreksi sendiri                 | Decision, bulk, tulis situs/shift/jadwal 403                                |
| `/api/v1/payroll/*`                                                                          | GET periode, proses, slip, penyesuaian, varians                            | Semua tulis siklus dan penyesuaian 403                                      |
| `/api/v1/hiring/*`, `/api/v1/performance/*`                                                  | GET lowongan, kandidat, lamaran, wawancara, penawaran, siklus, gap, karier | Semua create/update/transisi/skor 403                                       |

:::
