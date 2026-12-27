# Indeks dan referensi cepat {#payroll-officer-index}

Bab ini adalah indeks pencarian panduan Petugas Payroll: peta dokumen, indeks
rute, setiap token izin yang dipegang, indeks cepat kode kesalahan, indeks
gambar, dan manifes tangkapan layar.

## Peta dokumen {#payroll-officer-doc-map}

::: table {#tbl-po-docmap caption="Peta dokumen"}

| Bab                              | Jangkar                            | Isi                                                                        |
| -------------------------------- | ---------------------------------- | -------------------------------------------------------------------------- |
| Sekilas peran                    | `#payroll-officer-overview`        | Fakta peran, kemampuan, daftar tidak dapat, cakupan                        |
| Halaman, navigasi, dan aksi      | `#payroll-officer-pages`           | Peta navigasi, matriks izin, halaman, akses laporan, aksi, API, cakupan    |
| Alur kerja harian                | `#payroll-officer-workflows`       | Tugas langkah demi langkah dengan gambar dan callout                       |
| Pemecahan masalah                | `#payroll-officer-troubleshooting` | 403, status kosong, validasi, kode kesalahan, FAQ                          |
| Glosarium peran                  | `#payroll-officer-glossary`        | Kosakata khusus peran                                                      |
| Referensi layar                  | `#payroll-officer-screens`         | Tur per kolom, status, dan rute tidak terjangkau                           |
| Siklus dan layanan penggajian    | `#payroll-officer-lifecycle`       | Mesin status, pemisahan tugas, perhitungan, slip gaji, penyesuaian, ekspor |
| Indeks dan referensi cepat       | `#payroll-officer-index`           | Bab ini                                                                    |
| Bersama: Masuk ke aplikasi       | `#login`                           | Akun, masuk, keamanan sesi                                                 |
| Bersama: Navigasi dan model izin | `#navigation-and-permissions`      | Grup sidebar, peran, cakupan, 403                                          |
| Bersama: Kesalahan umum          | `#common-errors`                   | Kesalahan HTTP dan formulir umum                                           |
| Bersama: Glosarium               | `#glossary`                        | Kosakata bersama                                                           |

:::

## Indeks rute {#payroll-officer-route-index}

::: table {#tbl-po-route-index caption="Indeks rute untuk halaman yang dapat dijangkau"}

| Rute                     | Penjaga atau perilaku                                                                       | Tujuan                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `/approvals`             | sesi + salah satu izin persetujuan (`hris.payroll.run.approve` dipegang); `/403` bila tidak | Tugas cuti/koreksi yang ditugaskan (kosong untuk peran ini)         |
| `/dashboard`             | sesi; fallback pribadi                                                                      | Dasbor profil pribadi                                               |
| `/exports`               | `hris.report.view` + ekspor/audit                                                           | Pekerjaan ekspor, minta Jumlah karyawan, unduh artefak siap         |
| `/me/payslips`           | `payslip.read` + hidup `self.read`                                                          | Mengalihkan ke `/403` untuk peran ini                               |
| `/notifications`         | sesi                                                                                        | Notifikasi sendiri, tandai dibaca/semua                             |
| `/payroll`               | `period.read` atau `run.read`                                                               | Periode dan proses penggajian                                       |
| `/payroll/adjustments`   | `adjustment.read` atau `adjust`                                                             | Riwayat penyesuaian dan Buat penyesuaian                            |
| `/payroll/payslips`      | `payslip.read`                                                                              | Daftar slip gaji perusahaan                                         |
| `/payroll/payslips/[id]` | `payslip.read`                                                                              | Detail slip gaji                                                    |
| `/payroll/runs/[id]`     | `run.read`                                                                                  | Detail proses, kontrol alur kerja, tinjauan, varians, nilai bulanan |
| `/payslips/[id]`         | `payslip.read`                                                                              | Slip gaji cetak                                                     |
| `/reports`               | `report.view`                                                                               | Katalog laporan (4 laporan terlihat)                                |
| `/reports/[key]`         | `report.view` + izin definisi                                                               | Filter laporan, hasil, tampilan tersimpan, dan ekspor               |
| `/settings`              | sesi                                                                                        | Mengalihkan ke `/settings/profile`                                  |
| `/settings/appearance`   | sesi                                                                                        | Tema, bahasa, tema warna                                            |
| `/settings/password`     | sesi                                                                                        | Ubah kata sandi sendiri                                             |
| `/settings/profile`      | sesi                                                                                        | Perbarui profil sendiri                                             |
| `/settings/security`     | sesi                                                                                        | Autentikasi dua faktor                                              |

:::

## Indeks token izin {#payroll-officer-permission-index}

::: table {#tbl-po-perm-index-1 caption="Token izin yang dipegang (1 dari 2)"}

| Token                              | Keluarga | Label registry                      |
| ---------------------------------- | -------- | ----------------------------------- |
| `hris.payroll.period.read`         | Payroll  | read payroll periods                |
| `hris.payroll.period.manage`       | Payroll  | open/close payroll periods          |
| `hris.payroll.component.read`      | Payroll  | read salary components              |
| `hris.payroll.component.manage`    | Payroll  | manage salary components            |
| `hris.payroll.compensation.read`   | Payroll  | read compensation records           |
| `hris.payroll.compensation.manage` | Payroll  | manage effective-dated compensation |
| `hris.payroll.run.read`            | Payroll  | read runs, items, variance          |
| `hris.payroll.run.execute`         | Payroll  | create run, calculate               |
| `hris.payroll.run.verify`          | Payroll  | verify run                          |
| `hris.payroll.run.approve`         | Payroll  | approve run (Payroll Owner tier)    |
| `hris.payroll.finalize`            | Payroll  | finalize run (Owner tier)           |

:::

::: table {#tbl-po-perm-index-2 caption="Token izin yang dipegang (2 dari 2)"}

| Token                             | Keluarga  | Label registry                                          |
| --------------------------------- | --------- | ------------------------------------------------------- |
| `hris.payroll.paid`               | Payroll   | record payout                                           |
| `hris.payroll.adjust`             | Payroll   | create post-final adjustments                           |
| `hris.payroll.adjustment.read`    | Payroll   | read adjustments                                        |
| `hris.payroll.payslip.read`       | Payroll   | read payslips in scope (own/team/company by data scope) |
| `hris.payroll.monthlyvalue.read`  | Payroll   | read monthly value / total reward                       |
| `hris.payroll.integration.manage` | Payroll   | payroll integration status and retry                    |
| `hris.salary.view`                | Salary    | unmask salary fields                                    |
| `hris.statutory.view`             | Statutory | unmask NIK/NPWP/BPJS/bank fields                        |
| `hris.report.view`                | Report    | view reports in scope                                   |
| `hris.report.export`              | Report    | request report exports                                  |

:::

## Indeks kode kesalahan {#payroll-officer-error-index}

::: table {#tbl-po-error-index-1 caption="Kode kesalahan (1 dari 2)"}

| Kode                             | Arti singkat dan bab                                  |
| -------------------------------- | ----------------------------------------------------- |
| `CONFLICT_STATE`                 | Konflik status atau versi basi; muat ulang; bab 13    |
| `VALIDATION_FAILED`              | Payload kolom tidak valid; perbaiki isian; bab 13     |
| `NOT_FOUND`                      | Record atau artefak tidak ada; bab 13                 |
| `FORBIDDEN_SCOPE`                | Izin atau cakupan ditolak; bab 11 dan 13              |
| `TENANT_SCOPE_VIOLATION`         | Record di tenant lain; bab 13                         |
| `UNAUTHORIZED`                   | Sesi diperlukan; bab 13                               |
| `INPUT_DATA_MISSING`             | Karyawan kekurangan kepegawaian/kompensasi; bab 13    |
| `FINANCE_APPROVAL_REQUIRED`      | Finalkan sebelum persetujuan keuangan; bab 13         |
| `AMOUNT_MISMATCH`                | Nominal bayar berbeda dari total bersih; bab 13       |
| `SELF_APPROVAL_FORBIDDEN`        | Pemohon menyetujui/memfinalkan proses sendiri; bab 16 |
| `SEPARATION_OF_DUTIES_VIOLATION` | Aktor sama melakukan langkah bertentangan; bab 16     |

:::

::: table {#tbl-po-error-index-2 caption="Kode kesalahan (2 dari 2)"}

| Kode                                                                    | Arti singkat dan bab                                    |
| ----------------------------------------------------------------------- | ------------------------------------------------------- |
| `ADJUSTMENT_ALREADY_EXISTS`                                             | Penyesuaian terbuka untuk proses+karyawan; bab 13       |
| `IDEMPOTENCY_CONFLICT`                                                  | Kunci diulang dengan payload berbeda; bab 16            |
| `INTERNAL_ERROR`                                                        | Kesalahan server tak terduga; bab 13                    |
| `REPORT_NOT_FOUND`                                                      | Kunci laporan tidak dikenal; bab 13                     |
| `FILTER_NOT_ALLOWED`                                                    | Filter tidak didukung definisi; bab 13                  |
| `RANGE_TOO_LARGE`                                                       | Rentang tanggal lebih dari 366 hari; bab 13             |
| `REPORT_VIEW_CONFLICT`                                                  | Nama tampilan tersimpan duplikat; bab 13                |
| `EXPORT_FORMAT_UNSUPPORTED`                                             | Hanya CSV dan HTML diterima; bab 13                     |
| `EXPORT_NOT_READY`                                                      | Artefak belum siap; bab 13                              |
| `EXPORT_EXPIRED` / `URL_EXPIRED`                                        | Artefak atau tautan bertanda tangan kedaluwarsa; bab 13 |
| `errors.emailInUse` / `errors.incorrectPassword` / `errors.invalidCode` | Kesalahan layanan mandiri dan 2FA; bab 13               |

:::

## Indeks gambar {#payroll-officer-figure-index}

::: table {#tbl-po-figure-index caption="Indeks gambar"}

| Gambar | Jangkar                       | Keterangan                                                                                             |
| ------ | ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1      | `#fig-po-dashboard`           | Tampilan profil pribadi dasbor Petugas Payroll dengan kartu profil (1), detail kontak (2), sidebar (3) |
| 2      | `#fig-po-payroll`             | Layar periode dan proses dengan kartu periode (1) dan kartu proses (2) pada seed bersih                |
| 3      | `#fig-po-mobile-payroll`      | Layar Penggajian pada viewport seluler (390 × 844)                                                     |
| 4      | `#fig-po-payslips`            | Layar Slip gaji pada seed bersih dengan panel status kosong (1)                                        |
| 5      | `#fig-po-adjustments`         | Layar Penyesuaian dengan Buat penyesuaian (1) dan riwayat kosong (2)                                   |
| 6      | `#fig-po-report-summary`      | Laporan Ringkasan gaji dengan tombol aksi (1) dan filter yang didukung (2)                             |
| 7      | `#fig-po-report-variance`     | Laporan Varians gaji pada basis penggajian hasil seed yang kosong                                      |
| 8      | `#fig-po-report-rating`       | Laporan Distribusi rating kinerja dengan field Rating disamarkan                                       |
| 9      | `#fig-po-notifications`       | Halaman Notifikasi dengan filter (1) dan status kosong (2)                                             |
| 10     | `#fig-po-approvals`           | Layar Persetujuan untuk Petugas Payroll dengan hanya tugas cuti/koreksi                                |
| 11     | `#fig-po-exports`             | Layar Ekspor dengan Minta ekspor (1) dan pekerjaan kosong (2)                                          |
| 12     | `#fig-po-report-mobile`       | Laporan Ringkasan gaji pada viewport seluler (390 × 844)                                               |
| 13     | `#fig-po-settings-profile`    | Formulir pengaturan profil untuk payroll@example.com                                                   |
| 14     | `#fig-po-settings-password`   | Formulir pengaturan kata sandi                                                                         |
| 15     | `#fig-po-settings-appearance` | Pengaturan tampilan dengan pemilih tema, bahasa, dan tema warna                                        |
| 16     | `#fig-po-settings-security`   | Pengaturan keamanan dengan autentikasi dua faktor nonaktif (1)                                         |

:::

## Manifes tangkapan layar {#payroll-officer-screenshot-manifest}

Manifes mendeklarasikan 25 bidikan: 15 bidikan dasar diambil dalam
desktop+mobile dan EN+ID (60 berkas WebP) serta 10 bidikan beranotasi desktop
diambil dalam EN+ID (20 WebP mentah dan 20 WebP beranotasi), total **100 berkas
WebP yang di-commit** di bawah `assets/screenshots/<locale>/<viewport>/`.
Gambar merujuk aset yang di-commit, bukan cache tangkapan yang diabaikan.

::: table {#tbl-po-shots-base caption="Manifes tangkapan layar — bidikan dasar"}

| Nama bidikan                | Jalur                                      | Viewport        | Locale | Anotasi | Dirujuk sebagai               |
| --------------------------- | ------------------------------------------ | --------------- | ------ | ------- | ----------------------------- |
| `dashboard`                 | `/dashboard`                               | desktop, mobile | en, id | tidak   | aset dasar                    |
| `payroll`                   | `/payroll`                                 | desktop, mobile | en, id | tidak   | aset dasar dan gambar seluler |
| `payroll-adjustments`       | `/payroll/adjustments`                     | desktop, mobile | en, id | tidak   | aset dasar                    |
| `payroll-payslips`          | `/payroll/payslips`                        | desktop, mobile | en, id | tidak   | aset dasar                    |
| `reports`                   | `/reports`                                 | desktop, mobile | en, id | tidak   | aset dasar                    |
| `report-payroll-summary`    | `/reports/payroll.summary`                 | desktop, mobile | en, id | tidak   | gambar seluler                |
| `report-payroll-variance`   | `/reports/payroll.variance`                | desktop, mobile | en, id | tidak   | gambar 7                      |
| `report-performance-rating` | `/reports/performance.rating_distribution` | desktop, mobile | en, id | tidak   | gambar 8                      |
| `exports`                   | `/exports`                                 | desktop, mobile | en, id | tidak   | aset dasar                    |
| `notifications`             | `/notifications`                           | desktop, mobile | en, id | tidak   | aset dasar                    |
| `approvals`                 | `/approvals`                               | desktop, mobile | en, id | tidak   | aset dasar                    |
| `settings-profile`          | `/settings/profile`                        | desktop, mobile | en, id | tidak   | gambar 13                     |
| `settings-password`         | `/settings/password`                       | desktop, mobile | en, id | tidak   | gambar 14                     |
| `settings-appearance`       | `/settings/appearance`                     | desktop, mobile | en, id | tidak   | gambar 15                     |
| `settings-security`         | `/settings/security`                       | desktop, mobile | en, id | tidak   | aset dasar                    |

:::

::: table {#tbl-po-shots-annotated caption="Manifes tangkapan layar — bidikan beranotasi desktop"}

| Nama bidikan                    | Jalur                      | Viewport | Locale | Anotasi | Dirujuk sebagai |
| ------------------------------- | -------------------------- | -------- | ------ | ------- | --------------- |
| `dashboard-annotated`           | `/dashboard`               | desktop  | en, id | 3 kotak | gambar 1        |
| `payroll-annotated`             | `/payroll`                 | desktop  | en, id | 2 kotak | gambar 2        |
| `payroll-adjustments-annotated` | `/payroll/adjustments`     | desktop  | en, id | 2 kotak | gambar 5        |
| `payroll-payslips-annotated`    | `/payroll/payslips`        | desktop  | en, id | 1 kotak | gambar 4        |
| `reports-annotated`             | `/reports`                 | desktop  | en, id | 2 kotak | aset dasar      |
| `report-summary-annotated`      | `/reports/payroll.summary` | desktop  | en, id | 2 kotak | gambar 6        |
| `exports-annotated`             | `/exports`                 | desktop  | en, id | 2 kotak | gambar 11       |
| `notifications-annotated`       | `/notifications`           | desktop  | en, id | 2 kotak | gambar 9        |
| `approvals-annotated`           | `/approvals`               | desktop  | en, id | 2 kotak | gambar 10       |
| `settings-security-annotated`   | `/settings/security`       | desktop  | en, id | 1 kotak | gambar 16       |

:::
