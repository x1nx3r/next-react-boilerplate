# Halaman, navigasi, dan aksi yang dapat dijangkau {#payroll-officer-pages}

Petugas Payroll melihat **8 item sidebar di 4 grup** ditambah **4 item
pengaturan akun** (12 item navigasi dalam laporan cakupan), menjangkau **17
halaman** yang dicantumkan CLI cakupan, dapat memanggil **13 dari 102 server
action**, dan mewarisi **6 aksi autentikasi khusus sesi** untuk notifikasi dan
layanan mandiri. Dua belas halaman adalah target tautan di navigasi dan lima
adalah rute detail yang dibuka dari daftar atau kartu laporan. Satu halaman
yang dicantumkan CLI, `/me/payslips`, tercantum karena token penjaga pertamanya
(`hris.payroll.payslip.read`) dipegang, tetapi halaman hidup juga memeriksa
`hris.self.read`, yang tidak dipegang, sehingga mengalihkan ke `/403`.

## Peta navigasi {#payroll-officer-navigation}

Sidebar dibangun dari `src/config/navigation.ts`. Grup tampil hanya bila
setidaknya satu itemnya terlihat dan item tampil hanya bila predikat izinnya
lolos. Petugas Payroll melihat empat grup dan empat tautan pengaturan di menu
akun.

::: table {#tbl-po-nav caption="Peta navigasi untuk Petugas Payroll"}

| Grup       | Item             | Rute                   | Tampil bila                                                                                                            | Untuk peran ini                                      |
| ---------- | ---------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Beranda    | Dasbor           | `/dashboard`           | —                                                                                                                      | tampil                                               |
| Pekerjaan  | Persetujuan      | `/approvals`           | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` | tampil via `hris.payroll.run.approve`                |
| Pekerjaan  | Notifikasi       | `/notifications`       | —                                                                                                                      | tampil                                               |
| Penggajian | Periode & proses | `/payroll`             | `hris.payroll.period.read`, `hris.payroll.run.read`                                                                    | tampil                                               |
| Penggajian | Penyesuaian      | `/payroll/adjustments` | `hris.payroll.adjustment.read`, `hris.payroll.adjust`                                                                  | tampil                                               |
| Penggajian | Slip gaji        | `/payroll/payslips`    | `hris.payroll.payslip.read`                                                                                            | tampil                                               |
| Laporan    | Laporan          | `/reports`             | `hris.report.view`                                                                                                     | tampil                                               |
| Laporan    | Ekspor           | `/exports`             | (`hris.report.export`, `hris.audit.read`) DAN `hris.report.view`                                                       | tampil via `hris.report.export` + `hris.report.view` |
| Pengaturan | Profil           | `/settings/profile`    | —                                                                                                                      | tampil di menu akun                                  |
| Pengaturan | Kata sandi       | `/settings/password`   | —                                                                                                                      | tampil di menu akun                                  |
| Pengaturan | Tampilan         | `/settings/appearance` | —                                                                                                                      | tampil di menu akun                                  |
| Pengaturan | Keamanan         | `/settings/security`   | —                                                                                                                      | tampil di menu akun                                  |

:::

Grup navigasi yang disembunyikan dan token yang dibutuhkannya:

::: table {#tbl-po-nav-hidden caption="Grup navigasi yang disembunyikan untuk Petugas Payroll"}

| Grup         | Item                                                                 | Token yang dibutuhkan (salah satu)                                                                                                                                                                                                                                                                                             | Alasan disembunyikan               |
| ------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| Orang        | Direktori, Organisasi, Kehadiran                                     | `hris.employee.read`, `hris.org.read`, `hris.attendance.read`                                                                                                                                                                                                                                                                  | tidak ada yang dipegang            |
| Saya         | Profil saya, Kehadiran saya, Cuti saya, Slip gaji saya               | `hris.self.read`, `hris.attendance.read`, `hris.leave.read`; Slip gaji saya butuh `hris.self.read` DAN `hris.payroll.payslip.read`                                                                                                                                                                                             | tidak ada token baca yang dipegang |
| Rekrutmen    | Lowongan, Pipeline, Kandidat, Wawancara, Penawaran                   | `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.hiring.offer.manage`                                                                                                                                                                                                         | tidak ada yang dipegang            |
| Kinerja      | Siklus, Kinerja saya, Tinjauan tim, Kompetensi, Pengembangan, Karier | `hris.performance.cycle.read`, `hris.performance.cycle.manage`, `hris.performance.calibrate`, `hris.performance.assessment.manager`, `hris.performance.goal.manage`, `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage`, `hris.developmentplan.manage`, `hris.careerpath.manage` | tidak ada yang dipegang            |
| Administrasi | Pengguna, Peran, Cakupan akses, Log audit                            | `hris.identity.user.read`, `hris.identity.role.read`, `hris.identity.access.manage`, `hris.audit.read`                                                                                                                                                                                                                         | tidak ada yang dipegang            |

:::

::: callout {type="note" title="Sidebar dan menu akun"}
Delapan tautan sidebar dirender di dalam empat grup yang terlihat; empat
tautan pengaturan dirender di menu akun di bagian bawah sidebar dan di navigasi
samping `/settings/*`. CLI cakupan menghitung tautan pengaturan sebagai item
navigasi, sehingga laporannya menunjukkan 12 item di empat grup bernama ditambah
pengaturan.

:::

## Matriks izin {#payroll-officer-permissions}

Peran memegang **21 dari 100 token izin terdaftar**. Token tersebut mencakup
siklus penggajian lengkap, akses layanan kompensasi dan komponen, baca
penggajian dan gaji, pembukaan samaran statutori, tampilan laporan, dan ekspor
laporan. Tabel di bawah mencantumkan setiap token yang dipegang beserta label
registry dan tempat token itu membatasi.

::: table {#tbl-po-perms-1 caption="Token izin Petugas Payroll (1 dari 2)"}

| Token                              | Label registry                      | Yang dibatasi untuk peran ini                                                                      |
| ---------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| `hris.payroll.period.read`         | read payroll periods                | Tabel periode `/payroll`, item nav Periode & proses, baca API periode                              |
| `hris.payroll.period.manage`       | open/close payroll periods          | Dialog Buka periode dan Tutup periode, `openPeriodAction`, `closePeriodAction`, API tutup          |
| `hris.payroll.component.read`      | read salary components              | `GET /api/v1/payroll/salary-components` dan detail (tanpa layar khusus)                            |
| `hris.payroll.component.manage`    | manage salary components            | `POST` dan `PATCH /api/v1/payroll/salary-components` (tanpa layar khusus)                          |
| `hris.payroll.compensation.read`   | read compensation records           | `GET /api/v1/payroll/compensations` dan detail (tanpa layar khusus)                                |
| `hris.payroll.compensation.manage` | manage effective-dated compensation | `POST /api/v1/payroll/compensations` (tanpa layar khusus)                                          |
| `hris.payroll.run.read`            | read runs, items, variance          | Tabel proses `/payroll`, `/payroll/runs/[id]`, laporan Ringkasan gaji dan Varians gaji, API proses |
| `hris.payroll.run.execute`         | create run, calculate               | Dialog Buat proses dan `createRunAction`, kontrol Hitung dan `calculateRunAction`, API buat/hitung |
| `hris.payroll.run.verify`          | verify run                          | Dialog Verifikasi dan `verifyRunAction`, API verifikasi                                            |
| `hris.payroll.run.approve`         | approve run (Payroll Owner tier)    | Konfirmasi Setujui dan `approveRunAction`, API setujui, visibilitas nav Persetujuan                |
| `hris.payroll.finalize`            | finalize run (Owner tier)           | Konfirmasi Finalkan dan `finalizeRunAction`, API finalkan                                          |
| `hris.payroll.paid`                | record payout                       | Dialog Catat pembayaran dan `recordPayoutAction`, API dibayar                                      |

:::

::: table {#tbl-po-perms-2 caption="Token izin Petugas Payroll (2 dari 2)"}

| Token                             | Label registry                                          | Yang dibatasi untuk peran ini                                                                           |
| --------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `hris.payroll.adjust`             | create post-final adjustments                           | Dialog Buat penyesuaian dan `createAdjustmentAction`, nav Penyesuaian, tulis API penyesuaian            |
| `hris.payroll.adjustment.read`    | read adjustments                                        | Tabel `/payroll/adjustments`, kartu Penyesuaian di detail proses, baca API penyesuaian                  |
| `hris.payroll.payslip.read`       | read payslips in scope (own/team/company by data scope) | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`, nav Slip gaji, API slip gaji           |
| `hris.payroll.monthlyvalue.read`  | read monthly value / total reward                       | Kartu Nilai bulanan di `/payroll/runs/[id]`, API nilai bulanan                                          |
| `hris.payroll.integration.manage` | payroll integration status and retry                    | Hanya kemampuan layanan; tidak ada layar atau rute yang memanggilnya di build ini                       |
| `hris.salary.view`                | unmask salary fields                                    | Menjaga bruto, bersih, potongan, nominal item, varians, dan nilai bulanan tetap tanpa samaran           |
| `hris.statutory.view`             | unmask NIK/NPWP/BPJS/bank fields                        | Akan membuka kolom statutori di `employee.directory`, yang tidak dapat dibuka peran ini                 |
| `hris.report.view`                | view reports in scope                                   | `/reports`, `/reports/[key]`, `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction` |
| `hris.report.export`              | request report exports                                  | `requestExportAction`, item nav Ekspor, token unduh ekspor untuk pekerjaan sendiri                      |

:::

::: callout {type="tip" title="Nominal gaji tanpa samaran untuk peran ini"}
Karena peran memegang `hris.salary.view`, nilai bruto/bersih/potongan
penggajian dan kolom gaji pada laporan Ringkasan gaji serta Varians gaji
dirender dalam mata uang perusahaan (`IDR`) alih-alih samaran `••••`. Tombol
Ekspor pada Ringkasan gaji dan Varians gaji tetap nonaktif karena ekspor juga
memerlukan `hris.export`, yang tidak dipegang peran ini.

:::

Token penting yang **tidak** dipegang peran dan dampaknya:

::: table {#tbl-po-perms-missing caption="Token terkait yang tidak dipegang dan efeknya"}

| Token yang tidak dipegang                                                        | Efek bagi Petugas Payroll                                                                                           |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `hris.payroll.finance.signoff`                                                   | Langkah persetujuan keuangan disembunyikan; `financeSignOffAction` dan API finance-sign-off mengembalikan terlarang |
| `hris.export`                                                                    | Semua ekspor laporan sensitif dinonaktifkan (`requiresSensitivePermission`); hanya Jumlah karyawan yang diekspor    |
| `hris.document.read`                                                             | Unduhan dokumen slip gaji yang dibuat disembunyikan; gunakan halaman slip gaji cetak                                |
| `hris.self.read`                                                                 | Grup Saya disembunyikan; `/me/payslips` mengalihkan ke `/403`                                                       |
| `hris.report.catalog.manage`                                                     | Visibilitas tampilan tersimpan hanya menawarkan **Pribadi**; catatan berbagi ditampilkan                            |
| `hris.leave.approve`                                                             | Tidak dapat memutuskan persetujuan cuti; penjaga cakupan `/approvals/[id]` tidak terjangkau                         |
| `hris.attendance.correction.approve`                                             | Tidak dapat memutuskan persetujuan koreksi kehadiran                                                                |
| `hris.audit.read`                                                                | Tidak ada layar Log audit, tidak ada tampilan daftar ekspor seluruh audit                                           |
| `hris.employee.read`, `hris.org.read`, `hris.attendance.read`, `hris.leave.read` | Layar Orang, Organisasi, Kehadiran, Kehadiran saya, dan Cuti saya tertutup                                          |
| `hris.identity.user.read`                                                        | Dasbor menampilkan tampilan profil pribadi alih-alih dasbor admin                                                   |
| `hris.config.manage`, `hris.workflow.config`                                     | Tidak ada administrasi konfigurasi atau definisi alur kerja                                                         |
| `hris.report.view` dipegang, tetapi izin definisi berbeda                        | Hanya 4 dari 13 definisi laporan yang terlihat                                                                      |

:::

## Halaman yang dapat dijangkau {#payroll-officer-pages-table}

Tujuh belas halaman dicantumkan CLI cakupan untuk peran ini: 12 target
navigasi dan 5 rute detail langsung. Pemeriksaan hidup menambahkan dua nuansa:
`/me/payslips` mengalihkan ke `/403` karena juga memerlukan `hris.self.read`,
dan `/settings` mengalihkan ke `/settings/profile` (tidak dihitung sebagai
halaman konten).

::: table {#tbl-po-pages-nav caption="Target halaman navigasi"}

| Rute                   | Izin penjaga                                                             | Dijangkau via | Hasil hidup untuk payroll@example.com                                   |
| ---------------------- | ------------------------------------------------------------------------ | ------------- | ----------------------------------------------------------------------- |
| `/approvals`           | sesi + salah satu izin persetujuan (`hris.payroll.run.approve` dipegang) | nav           | 200; kosong karena hanya tugas cuti/koreksi yang didaftar               |
| `/dashboard`           | fallback pribadi                                                         | nav           | 200; tampilan profil pribadi karena `hris.identity.user.read` tidak ada |
| `/exports`             | `hris.report.view`                                                       | nav           | 200; Minta ekspor aktif hanya untuk Jumlah karyawan                     |
| `/notifications`       | khusus sesi                                                              | nav           | 200; status kosong pada seed bersih                                     |
| `/payroll`             | `hris.payroll.period.read`                                               | nav           | 200; periode dan proses kosong pada seed bersih                         |
| `/payroll/adjustments` | `hris.payroll.adjustment.read`                                           | nav           | 200; riwayat kosong; Buat penyesuaian nonaktif (belum ada proses final) |
| `/payroll/payslips`    | `hris.payroll.payslip.read`                                              | nav           | 200; daftar slip gaji kosong pada seed bersih                           |
| `/reports`             | `hris.report.view`                                                       | nav           | 200; mencantumkan 4 kartu laporan sesuai cakupan di 3 grup modul        |
| `/settings/appearance` | khusus sesi                                                              | nav           | 200; pemilih tema, bahasa, dan tema warna                               |
| `/settings/password`   | khusus sesi                                                              | nav           | 200; formulir ubah kata sandi                                           |
| `/settings/profile`    | khusus sesi                                                              | nav           | 200; formulir profil sendiri                                            |
| `/settings/security`   | khusus sesi                                                              | nav           | 200; kartu autentikasi dua faktor (Nonaktif pada seed bersih)           |

:::

::: table {#tbl-po-pages-direct caption="Halaman langsung dan detail"}

| Rute                     | Izin penjaga                                           | Dijangkau via                | Hasil hidup untuk payroll@example.com                                               |
| ------------------------ | ------------------------------------------------------ | ---------------------------- | ----------------------------------------------------------------------------------- |
| `/me/payslips`           | `hris.payroll.payslip.read` (+ hidup `hris.self.read`) | langsung                     | **mengalihkan ke `/403`**; item nav tersembunyi karena `hris.self.read` tidak ada   |
| `/payroll/payslips/[id]` | `hris.payroll.payslip.read`                            | Lihat di daftar slip gaji    | id dinamis; 404 untuk id tidak dikenal, `/403` untuk perusahaan di luar cakupan     |
| `/payroll/runs/[id]`     | `hris.payroll.run.read`                                | Lihat proses di tabel proses | id dinamis; 404 untuk id tidak dikenal, `/403` untuk perusahaan di luar cakupan     |
| `/payslips/[id]`         | `hris.payroll.payslip.read`                            | Cetak di daftar slip gaji    | id dinamis; tampilan cetak dengan tombol Cetak                                      |
| `/reports/[key]`         | `hris.report.view` + izin definisi                     | Buka kartu laporan           | hanya 4 kunci laporan terlihat yang resolve; kunci lain mengalihkan `/403` atau 404 |

:::

::: callout {type="note" title="Pengalihan dan rute detail"}

- `/settings` mengalihkan ke `/settings/profile`.
- `/reports/[key]` merender kartu 404 untuk kunci tidak dikenal dan
  mengalihkan ke `/403` bila izin definisi laporan tidak ada.
- `/payroll/payslips/[id]`, `/payslips/[id]`, dan `/payroll/runs/[id]`
  merender 404 untuk id tidak dikenal atau salah format dan mengalihkan ke
  `/403` untuk record di luar perusahaan `STC` atau tenant `STC`.
- `/approvals/[id]` tidak termasuk himpunan terjangkau: penjaga cakupannya
  `hris.leave.approve`, dan halaman detail hanya terbuka untuk pemohon,
  penerima tugas/delegasi yang ditugaskan, atau pembaca audit/konfigurasi alur
  kerja; kontrol keputusan memerlukan `hris.leave.approve` atau
  `hris.attendance.correction.approve`.

:::

## Akses katalog laporan {#payroll-officer-report-access}

Katalog hanya mencantumkan definisi yang izinnya dipegang peran. Empat dari 13
laporan hasil seed terlihat; sembilan lainnya tersembunyi dan URL-nya
mengalihkan ke `/403`.

::: table {#tbl-po-reports-visible caption="Definisi laporan yang terlihat"}

| Kunci laporan                     | Judul (EN / ID)                                             | Izin definisi           | Filter | Kolom | Status ekspor untuk peran ini                                 |
| --------------------------------- | ----------------------------------------------------------- | ----------------------- | ------ | ----- | ------------------------------------------------------------- |
| `employee.headcount`              | Employee headcount / Jumlah karyawan                        | `hris.report.view`      | 9      | 8     | aktif (non-sensitif; CSV atau HTML)                           |
| `payroll.summary`                 | Payroll summary / Ringkasan gaji                            | `hris.payroll.run.read` | 7      | 12    | nonaktif: memerlukan `hris.export`                            |
| `payroll.variance`                | Payroll variance / Varians gaji                             | `hris.payroll.run.read` | 3      | 9     | nonaktif: memerlukan `hris.export`                            |
| `performance.rating_distribution` | Performance rating distribution / Distribusi rating kinerja | `hris.report.view`      | 4      | 7     | nonaktif: memerlukan `hris.export`; kolom `rating` disamarkan |

:::

::: table {#tbl-po-reports-hidden caption="Definisi laporan yang disembunyikan untuk peran ini"}

| Kunci laporan                | Izin yang dibutuhkan         | Alasan tidak terlihat              |
| ---------------------------- | ---------------------------- | ---------------------------------- |
| `employee.directory`         | `hris.employee.read`         | tidak ada token direktori karyawan |
| `attendance.recap`           | `hris.attendance.read`       | tidak ada token baca kehadiran     |
| `leave.balances`             | `hris.leave.read`            | tidak ada token baca cuti          |
| `leave.recap`                | `hris.leave.read`            | tidak ada token baca cuti          |
| `hiring.pipeline`            | `hris.hiring.vacancy.read`   | tidak ada token rekrutmen          |
| `hiring.candidates`          | `hris.hiring.candidate.read` | tidak ada token rekrutmen          |
| `performance.competency_gap` | `hris.competency.gap.read`   | tidak ada token kompetensi         |
| `identity.access_review`     | `hris.identity.user.read`    | tidak ada token identitas          |
| `audit.events`               | `hris.audit.read`            | tidak ada token audit              |

:::

## Server action yang dapat dijangkau {#payroll-officer-actions}

Tiga belas dari 102 server action yang diekspor cocok dengan token izin yang
dipegang Petugas Payroll. Setiap aksi memeriksa ulang token yang sama dekat
data, menerapkan cakupan perusahaan, memvalidasi payload, memakai kunci
idempotensi, dan menulis peristiwa audit.

::: table {#tbl-po-actions caption="Server action yang dapat dijangkau dan tokennya"}

| Aksi                     | Berkas                            | Izin yang dipegang           | Pemicu UI dan efek                                                                                                                        |
| ------------------------ | --------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `openPeriodAction`       | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.period.manage` | Dialog Buka periode; membuat periode bulanan TERBUKA; audit `PAYROLL_PERIOD_OPENED`                                                       |
| `closePeriodAction`      | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.period.manage` | Konfirmasi Tutup periode; snapshot populasi dan kunci periode; audit `PAYROLL_PERIOD_CLOSED`                                              |
| `createRunAction`        | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.run.execute`   | Dialog Buat proses; membuat proses DRAF dengan snapshot populasi; audit `PAYROLL_RUN_CREATED`                                             |
| `calculateRunAction`     | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.run.execute`   | Konfirmasi Hitung; memindahkan DRAF melalui MENGHITUNG ke TINJAUAN dengan item; audit `PAYROLL_RUN_CALCULATED`                            |
| `verifyRunAction`        | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.run.verify`    | Dialog Verifikasi dengan Catatan; TINJAUAN ke TERVERIFIKASI; audit `PAYROLL_RUN_VERIFIED`                                                 |
| `approveRunAction`       | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.run.approve`   | Konfirmasi Setujui; TERVERIFIKASI ke DISETUJUI dengan pemeriksaan pemisahan tugas; audit `PAYROLL_RUN_APPROVED`                           |
| `finalizeRunAction`      | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.finalize`      | Konfirmasi Finalkan; DISETUJUI ke FINAL setelah persetujuan keuangan; membekukan item, membuat slip gaji, memberi notifikasi, audit       |
| `recordPayoutAction`     | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.paid`          | Dialog Catat pembayaran; FINAL ke DIBAYAR pada percobaan BERHASIL; slip gaji ke DIBAYAR; audit `PAYROLL_RUN_PAID`                         |
| `createAdjustmentAction` | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.adjust`        | Dialog Buat penyesuaian; menyimpan penyesuaian MENUNGGU PERSETUJUAN dan memulai alur kerja PAYROLL_ADJUSTMENT; audit `ADJUSTMENT_CREATED` |
| `requestExportAction`    | `src/lib/reporting/ui-actions.ts` | `hris.report.export`         | Dialog Ekspor; mengantrekan ReportExportJob untuk Jumlah karyawan; audit `EXPORT_REQUESTED`                                               |
| `createSavedViewAction`  | `src/lib/reporting/ui-actions.ts` | `hris.report.view`           | Dialog Simpan tampilan; membuat tampilan tersimpan PRIBADI (berbagi nonaktif); audit pembuatan tampilan                                   |
| `updateSavedViewAction`  | `src/lib/reporting/ui-actions.ts` | `hris.report.view`           | Dialog Ubah tampilan tersimpan; mengganti nama tampilan sendiri; kepemilikan diperiksa                                                    |
| `deleteSavedViewAction`  | `src/lib/reporting/ui-actions.ts` | `hris.report.view`           | Konfirmasi Hapus tampilan tersimpan; menghapus tampilan sendiri                                                                           |

:::

Aksi yang hanya dapat dijangkau melalui titik masuk khusus sesi atau yang
diperiksa domain (CLI cakupan mencantumkan seluruh 16 sebagai "tanpa token izin
literal"):

::: table {#tbl-po-actions-session caption="Server action tanpa pemeriksaan token literal"}

| Aksi                              | Berkas                                     | Penjaga dan penjelasan                                                               | Dapat dipakai peran ini           |
| --------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ | --------------------------------- |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | Konfirmasi kata sandi Better Auth untuk aktor yang masuk; terikat sesi               | gerbang autentikasi saja          |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | Hanya menulis cookie `locale` setelah memvalidasi `en`/`id`                          | ya (pengalih bahasa)              |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | Layanan ekspor memeriksa kepemilikan pekerjaan, izin ekspor, dan kesiapan            | ya (pekerjaan siap milik sendiri) |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | Pembaruan profil layanan mandiri untuk aktor yang masuk                              | ya                                |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | Layanan notifikasi memeriksa penerima adalah aktor                                   | ya                                |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | Menandai hanya notifikasi belum terbaca milik aktor                                  | ya                                |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | Koreksi kehadiran layanan mandiri; tidak ada halaman/token kehadiran untuk peran ini | tidak                             |
| `cancelLeaveAction`               | `src/lib/attendance/me-actions.ts`         | Pembatalan cuti layanan mandiri; tidak ada token cuti                                | tidak                             |
| `moveApplicationStageAction`      | `src/lib/hiring/ui-actions.ts`             | Perintah domain rekrutmen memeriksa token rekrutmen                                  | tidak                             |
| `endMyImpersonationAction`        | `src/lib/identity/actions.ts`              | Mengakhiri hanya sesi penyamaran milik aktor yang masuk                              | tidak                             |
| `updateSelfProfileAction`         | `src/lib/people/ui-actions.ts`             | Profil orang layanan mandiri; tidak ada `hris.self.update`                           | tidak                             |
| `completeOnboardingTaskAction`    | `src/lib/people/ui-record-actions.ts`      | Perintah domain onboarding memeriksa `hris.onboarding.manage`                        | tidak                             |
| `waiveOnboardingTaskAction`       | `src/lib/people/ui-record-actions.ts`      | Perintah domain onboarding memeriksa `hris.onboarding.waive`                         | tidak                             |
| `generateOnboardingTasksAction`   | `src/lib/people/ui-record-actions.ts`      | Perintah domain onboarding memeriksa `hris.onboarding.manage`                        | tidak                             |
| `assignPeerReviewersAction`       | `src/lib/performance/ui-actions.ts`        | Layanan kinerja memeriksa izin siklus/penilaian                                      | tidak                             |
| `computeGapsAction`               | `src/lib/performance/ui-actions.ts`        | Layanan kinerja memeriksa izin kesenjangan kompetensi                                | tidak                             |

:::

## Permukaan API {#payroll-officer-api}

Mutasi web memakai server action. Perintah penggajian, pelaporan, dan ekspor
yang sama juga tersedia di `/api/v1`; setiap permintaan mutasi harus berasal
dari origin yang sama dan membawa header `Idempotency-Key` atau bidang badan
`client_request_id`. Respons membawa `X-Request-Id` dan kesalahan memakai
`{ "error": { "code", "message", "requestId", "fields"? } }`.

::: table {#tbl-po-api-payroll caption="Endpoint API penggajian dan izinnya"}

| Endpoint                                          | Metode     | Izin                                                                 | Catatan                                                                      |
| ------------------------------------------------- | ---------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `/api/v1/payroll/periods`                         | GET, POST  | `hris.payroll.period.read`, `hris.payroll.period.manage`             | Daftar periode atau buka periode (`periodMonth` YYYY-MM unik per perusahaan) |
| `/api/v1/payroll/periods/[periodId]`              | GET        | `hris.payroll.period.read`                                           | Detail periode dengan jumlah populasi                                        |
| `/api/v1/payroll/periods/[periodId]/close`        | POST       | `hris.payroll.period.manage`                                         | Snapshot populasi; menolak proses aktif                                      |
| `/api/v1/payroll/runs`                            | GET, POST  | `hris.payroll.run.read`, `hris.payroll.run.execute`                  | Daftar proses atau buat proses DRAF                                          |
| `/api/v1/payroll/runs/[runId]`                    | GET        | `hris.payroll.run.read`                                              | Detail proses dengan snapshot dan item                                       |
| `/api/v1/payroll/runs/[runId]/calculate`          | POST       | `hris.payroll.run.execute`                                           | DRAF ke TINJAUAN; 422 `INPUT_DATA_MISSING`                                   |
| `/api/v1/payroll/runs/[runId]/verify`             | POST       | `hris.payroll.run.verify`                                            | TINJAUAN ke TERVERIFIKASI; catatan opsional                                  |
| `/api/v1/payroll/runs/[runId]/approve`            | POST       | `hris.payroll.run.approve`                                           | TERVERIFIKASI ke DISETUJUI; pemeriksaan pemisahan tugas                      |
| `/api/v1/payroll/runs/[runId]/finance-sign-off`   | POST       | `hris.payroll.finance.signoff`                                       | **tidak dipegang** — 403 untuk peran ini                                     |
| `/api/v1/payroll/runs/[runId]/finalize`           | POST       | `hris.payroll.finalize`                                              | Memerlukan persetujuan keuangan; membuat slip gaji                           |
| `/api/v1/payroll/runs/[runId]/paid`               | POST       | `hris.payroll.paid`                                                  | Pembayaran; nominal harus sama dengan `totalNet`                             |
| `/api/v1/payroll/runs/[runId]/variance`           | GET        | `hris.payroll.run.read`                                              | Varians terhadap proses final sebelumnya                                     |
| `/api/v1/payroll/runs/[runId]/adjustments`        | GET, POST  | `hris.payroll.adjustment.read`, `hris.payroll.adjust`                | Daftar atau buat penyesuaian pasca-final                                     |
| `/api/v1/payroll/adjustments`                     | GET        | `hris.payroll.adjustment.read`                                       | Daftar penyesuaian dengan filter cakupan                                     |
| `/api/v1/payroll/salary-components`               | GET, POST  | `hris.payroll.component.read`, `hris.payroll.component.manage`       | Daftar komponen dan buat/upsert                                              |
| `/api/v1/payroll/salary-components/[componentId]` | GET, PATCH | `hris.payroll.component.read`, `hris.payroll.component.manage`       | Detail komponen dan ubah (hanya arsip)                                       |
| `/api/v1/payroll/compensations`                   | GET, POST  | `hris.payroll.compensation.read`, `hris.payroll.compensation.manage` | Daftar kompensasi dan buat                                                   |
| `/api/v1/payroll/compensations/[employeeId]`      | GET        | `hris.payroll.compensation.read`                                     | Riwayat kompensasi satu karyawan                                             |
| `/api/v1/payroll/monthly-value`                   | GET        | `hris.payroll.monthlyvalue.read`                                     | Nilai kompensasi bulanan per karyawan                                        |
| `/api/v1/payroll/payslips`                        | GET        | `hris.payroll.payslip.read`                                          | Daftar slip gaji sesuai perusahaan; nominal tanpa samaran                    |
| `/api/v1/payroll/payslips/[payslipId]`            | GET        | `hris.payroll.payslip.read`                                          | Detail slip gaji; audit `PAYSLIP_ACCESSED`                                   |

:::

::: table {#tbl-po-api-reporting caption="Endpoint API pelaporan, ekspor, dan dokumen"}

| Endpoint                                | Metode        | Izin / aturan                                                                           | Catatan                                                                 |
| --------------------------------------- | ------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `/api/v1/reports`                       | GET           | `hris.report.view`                                                                      | Mencantumkan hanya 4 definisi laporan sesuai cakupan                    |
| `/api/v1/reports/[key]`                 | GET           | `hris.report.view` + izin definisi                                                      | 403 `FORBIDDEN_SCOPE` untuk laporan tersembunyi; 404 `REPORT_NOT_FOUND` |
| `/api/v1/reports/[key]/export`          | POST          | `hris.report.export` + lihat + `hris.export` bila sensitif                              | Hanya Jumlah karyawan yang berhasil untuk peran ini                     |
| `/api/v1/reports/[key]/views`           | GET, POST     | `hris.report.view`; berbagi butuh `hris.report.catalog.manage`                          | Tampilan pribadi; kepemilikan diperiksa                                 |
| `/api/v1/reports/[key]/views/[viewId]`  | PATCH, DELETE | `hris.report.view` + pemilik                                                            | Ubah atau hapus tampilan tersimpan sendiri                              |
| `/api/v1/exports`                       | GET, POST     | GET butuh `hris.report.export` atau `hris.audit.read`; POST butuh izin ekspor + laporan | Daftar pekerjaan sesuai pemohon; permintaan mengantrekan pekerjaan      |
| `/api/v1/exports/[id]`                  | GET           | Pemohon atau pembaca audit dengan izin                                                  | Ringkasan pekerjaan; kesalahan `EXPORT_EXPIRED` / belum siap            |
| `/api/v1/exports/[id]/download-token`   | POST          | Pemohon dengan izin terkini; artefak SELESAI dan belum kedaluwarsa                      | Mengembalikan `/api/v1/files/{token}` bertanda tangan berlaku 300 detik |
| `/api/v1/exports/[id]/download`         | GET           | Token bertanda tangan atau unduhan berizin                                              | Mengalirkan artefak CSV/HTML; audit `EXPORT_DOWNLOADED`                 |
| `/api/v1/documents/[id]/download-token` | POST          | `hris.document.read`                                                                    | **tidak dipegang** — 403 untuk peran ini                                |

:::

## Ringkasan cakupan dan celah {#payroll-officer-coverage}

CLI cakupan melaporkan nol token tidak dikenal, nol rute nav hilang, nol kode
peran hilang, dan akun demo ada di seed. Satu-satunya temuan adalah halaman
yang dilaporkan CLI tanpa token penjaga literal (termasuk `/approvals`, yang
memakai `hasAny(APPROVAL_PERMISSIONS)`) dan aksi yang diperiksa domain di bawah;
masing-masing dijelaskan dan tidak ada yang merupakan celah tak terjelaskan
untuk peran ini.

::: table {#tbl-po-coverage-summary caption="Ringkasan CLI cakupan untuk payroll-officer"}

| Metrik                                               | Nilai                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Token izin yang dipegang                             | 21 dari 100                                                                                            |
| Grup / item navigasi                                 | 4 grup / 12 item (8 sidebar + 4 pengaturan)                                                            |
| Halaman terjangkau (CLI)                             | 17 (12 target navigasi + 5 rute langsung)                                                              |
| Halaman terjangkau hidup                             | 16; `/me/payslips` mengalihkan ke `/403` tanpa `hris.self.read`                                        |
| Pengalihan `/settings` (terpisah, tidak dihitung)    | `/settings` ke `/settings/profile`                                                                     |
| Server action terjangkau                             | 13 dari 102                                                                                            |
| Aksi khusus sesi/diperiksa domain yang dapat dipakai | 5 (`setLocale`, `updateProfileAction`, tandai baca semua notifikasi, token unduh ekspor)               |
| Kode peran hilang                                    | 0                                                                                                      |
| Akun demo hilang dari seed                           | false                                                                                                  |
| Item nav tanpa rute halaman                          | 0                                                                                                      |
| Token tidak dikenal (nav / halaman / aksi)           | 0 / 0 / 0                                                                                              |
| Halaman app tanpa token izin                         | 8 (CLI melaporkan tanpa token penjaga literal; dijelaskan di `tbl-po-gaps-pages`)                      |
| Aksi tanpa pemeriksaan token literal                 | 16 (diperiksa perintah domain atau kepemilikan)                                                        |
| Halaman terjangkau yang tidak ada di navigasi        | 5 (`/me/payslips`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`, `/payslips/[id]`, `/reports/[key]`) |

:::

::: table {#tbl-po-gaps-pages caption="Halaman app tanpa penjaga dijelaskan"}

| Rute                         | Penjaga dan penjelasan                                                                                                                                                                                                                         | Relevansi untuk peran ini                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `/approvals`                 | Di navigasi; halaman mengalihkan `/403` kecuali aktor memegang salah satu `APPROVAL_PERMISSIONS` (`hasAny`), yang tidak dideteksi CLI sebagai token literal. Mencantumkan tugas cuti/koreksi aktor; keputusan per jenis memeriksa ulang token. | terbuka via `hris.payroll.run.approve`; daftar kosong untuk peran ini |
| `/me/attendance/corrections` | Halaman layanan mandiri tertaut dari Kehadiran saya; hanya koreksi sendiri; tanpa token izin.                                                                                                                                                  | tidak tertaut; grup Saya disembunyikan                                |
| `/notifications`             | Daftar khusus sesi untuk notifikasi milik aktor; aksi tandai baca memeriksa kepemilikan.                                                                                                                                                       | terjangkau                                                            |
| `/settings`                  | Mengalihkan ke `/settings/profile`; tanpa konten atau token.                                                                                                                                                                                   | pengalihan terjangkau                                                 |
| `/settings/appearance`       | Tampilan dan locale layanan mandiri; menulis preferensi cookie.                                                                                                                                                                                | terjangkau                                                            |
| `/settings/password`         | Ubah kata sandi layanan mandiri yang dijaga kata sandi saat ini dan Better Auth.                                                                                                                                                               | terjangkau                                                            |
| `/settings/profile`          | Formulir profil layanan mandiri divalidasi Zod; pembaruan sesuai aktor.                                                                                                                                                                        | terjangkau                                                            |
| `/settings/security`         | Pendaftaran/penonaktifan dua faktor melalui Better Auth dengan konfirmasi kata sandi.                                                                                                                                                          | terjangkau                                                            |

:::

## Batas di luar cakupan dan 403 {#payroll-officer-boundaries}

::: table {#tbl-po-boundaries caption="Titik batas yang ditemui Petugas Payroll"}

| Situasi                                                       | Hasil                                                                       |
| ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Tidak ada cookie sesi atau sesi kedaluwarsa                   | Mengalihkan ke `/login?next=…` oleh `proxy.ts` dan `requireActor`           |
| Token izin halaman tidak ada                                  | Penjaga halaman memanggil `redirect("/403")`                                |
| `/me/payslips` tanpa `hris.self.read`                         | Mengalihkan ke `/403`                                                       |
| Record di tenant lain (`TCN`, `TCL`)                          | `TENANT_SCOPE_VIOLATION`; halaman mengalihkan `/403`                        |
| Record di perusahaan lain dalam tenant yang sama              | `FORBIDDEN_SCOPE`; daftar hanya mengembalikan baris perusahaan `STC`        |
| Kunci laporan tersembunyi                                     | `redirect("/403")`; kunci tidak dikenal merender 404 (`NOT_FOUND`)          |
| Ekspor laporan sensitif tanpa `hris.export`                   | Tombol nonaktif; API mengembalikan kesalahan izin                           |
| Persetujuan keuangan dicoba peran ini                         | Langkah tersembunyi; API mengembalikan kesalahan izin                       |
| Persetujuan diri sendiri atau langkah siklus bertentangan     | `SELF_APPROVAL_FORBIDDEN` (403) atau `SEPARATION_OF_DUTIES_VIOLATION` (422) |
| Finalkan sebelum persetujuan keuangan                         | `FINANCE_APPROVAL_REQUIRED` (422)                                           |
| Versi proses basi dari permintaan lain                        | `CONFLICT_STATE` (`stale_version`); muat ulang dan coba lagi                |
| Penulisan saat penyamaran baca saja                           | `FORBIDDEN_SCOPE`; aksi diblokir di server                                  |
| Id slip gaji, proses, penyesuaian, atau laporan tidak dikenal | Kartu 404 atau `NOT_FOUND`                                                  |

:::
