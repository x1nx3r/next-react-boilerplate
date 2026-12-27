# FAQ dan indeks {#finance-analyst-faq-index}

## Pertanyaan yang sering diajukan {#finance-analyst-faq}

**Mengapa tombol Ekspor nonaktif di Ringkasan gaji?**
Ringkasan gaji adalah laporan sensitif. Mengekspornya memerlukan `hris.export`,
yang tidak dipegang Analis Keuangan. Tombol nonaktif dengan alasan `Laporan
sensitif ini juga memerlukan izin ekspor sensitif.` Anda tetap dapat melihat
laporan dan kolom gajinya karena memegang `hris.salary.view`.

**Laporan mana yang dapat saya ekspor, dan dalam format apa?**
Hanya **Jumlah karyawan** (`employee.headcount`) dan **Tinjauan akses
identitas** (`identity.access_review`) yang non-sensitif. Minta dari halaman
laporan atau dari `/exports` dalam format `CSV` atau `HTML`; dialog default ke
`CSV`.

**Mengapa kolom `Rating` tidak ada di laporan Distribusi rating kinerja?**
Kolom `Rating` memerlukan `hris.performance.cycle.read`. Hasil `runReport`
server memiliki enam kolom dan `maskedFields: ["rating"]` (kolom dihapus dari
`result.columns`, sehingga tidak ada sel `••••`), dan halaman mencatatnya di
alert penyamaran `Beberapa field disamarkan untuk peran Anda` / `Nilai yang
tidak dapat dibaca peran Anda dihilangkan: Rating`. Dengan 0 baris hasil seed,
halaman merender keadaan kosong dan alert tanpa header tabel; kolom lain pada
laporan itu tetap ada di hasil server dan akan dirender bila baris ada.

**Mengapa kode karyawan disembunyikan di `/admin/users` kecuali baris saya?**
Penyamaran field (`maskPersonFields`) menampilkan `employeeCode` hanya kepada HR,
subjek baris, dan manajer subjek. Baris Anda menampilkan `STC-00009`; baris lain
menampilkan `••••` dengan tooltip `Disembunyikan oleh aturan akses field.`

**Mengapa saya tidak dapat membuka Slip gaji saya (`/me/payslips`)?**
Halaman itu juga memerlukan `hris.self.read`, yang tidak dipegang peran Analis
Keuangan, sehingga dialihkan ke `/403`. Gunakan **Penggajian → Slip gaji**
(`/payroll/payslips`) untuk membaca slip gaji perusahaan, termasuk milik Anda.

**Apa beda persetujuan keuangan dan finalisasi?**
Persetujuan keuangan mencatat kontrol keuangan pada proses yang **disetujui** dan
mengisi `financeSignOffAt`/`financeSignOffBy`. Finalisasi adalah langkah
Petugas Penggajian terpisah (`hris.payroll.finalize`) yang membekukan item dan
membuat slip gaji; langkah itu ditolak dengan `FINANCE_APPROVAL_REQUIRED`
sampai persetujuan ada. Analis Keuangan tidak dapat memfinalkan.

**Mengapa persetujuan keuangan bilang pemisahan tugas memblokir saya?**
Aktor persetujuan harus berbeda dari pembuat, pemverifikasi, penyetuju, dan
pemfinal proses. Bila salah satu field itu sudah berisi ID pengguna Anda,
kontrol dinonaktifkan dengan `Anda sudah melakukan langkah lain pada proses ini;
pemisahan tugas memblokir aksi ini.` (atau `Aktor yang membuat proses ini tidak
dapat menyetujui atau memfinalkannya.`), dan server mengembalikan
`SEPARATION_OF_DUTIES_VIOLATION` atau `SELF_APPROVAL_FORBIDDEN`.

**Mengapa saya tidak dapat memasukkan nominal dibayar berbeda?**
`recordPayout` mengharuskan nominal dibayar sama dengan total bersih proses.
Selisih apa pun mengembalikan `AMOUNT_MISMATCH` (`Nominal dibayar tidak sama
dengan total bersih proses.`). Gunakan total bersih persis seperti yang tampil
di proses.

**Apa yang terjadi bila percobaan pembayaran gagal atau dikembalikan?**
Percobaan `FAILED` atau `RETURNED` mencatat `PaymentAttempt` dengan status
tersebut dan menulis audit `PAYROLL_PAYMENT_FAILED`; proses tetap `FINALIZED`
sehingga percobaan pembayaran baru dapat dicatat. Hanya `SUCCEEDED` yang menandai
proses dan slip gaji `PAID`.

**Dapatkah saya membagikan tampilan tersimpan ke analis lain?**
Tidak. Membagikan memerlukan `hris.report.catalog.manage`; select Visibilitas
hanya menawarkan **Pribadi** dan dialog menjelaskan syarat izinnya.

**Mengapa log audit kosong dan dari mana peristiwanya datang?**
Basis hasil seed memiliki nol peristiwa audit. Peristiwa dalam cakupan
perusahaan muncul saat pengguna melakukan aksi (misalnya persetujuan keuangan,
pembayaran, tampilan detail slip gaji, dan aksi identitas serta penggajian
peran lain), difilter ke cakupan perusahaan Anda. Permintaan ekspor Anda tidak
muncul di sini: `EXPORT_REQUESTED` ditulis dengan `company_id = NULL`, yang
tersaring oleh kueri audit bercakupan perusahaan.

**Mengapa `/exports` menampilkan pekerjaan yang diminta pengguna lain?**
Karena Anda memegang `hris.audit.read`, daftar ekspor meluas dari pekerjaan
Anda ke pekerjaan yang diminta pengguna dalam cakupan perusahaan Anda. Anda dapat
mengunduh pekerjaan siap hanya bila masih lolos pemeriksaan izin pekerjaan dan
cakupan perusahaan.

**Apa arti "Per" pada laporan?**
`Per {time}` adalah stempel waktu evaluasi laporan yang dirender dalam zona
waktu pelaporan (`Asia/Jakarta` untuk perusahaan `STC`). Pada tangkapan demo
dengan jam beku `2026-01-01T00:00:00Z`, tampil sebagai `1 Jan 2026, 07.00` (ID)
atau `Jan 1, 2026, 7:00 AM` (EN).

**Mengapa dasbor menampilkan angka seluruh tenant?**
Kueri data dasbor menghitung pengguna dan peran tanpa filter perusahaan per
aktor; ini ringkasan hanya baca dan tidak mengekspos nominal penggajian.
Tersedia karena Anda memegang `hris.identity.user.read`.

**Mengapa tabel di beberapa halaman laporan menggulir ke samping?**
Definisi laporan lebar (misalnya Tinjauan akses identitas dengan 13 kolom)
melebihi viewport. Tabel menggulir di dalam bingkainya; aksi header halaman
dapat berada di luar tepi terlihat pada 1440 px. Gulir horizontal atau
persempit viewport.

**Dapatkah saya mengubah peran atau izin saya dari sini?**
Tidak. Anda dapat mengubah profil, kata sandi, tampilan, dan 2FA sendiri,
tetapi manajemen pengguna, peran, dan akses memerlukan
`hris.identity.user.manage`, `hris.identity.role.manage`, atau
`hris.identity.access.manage`, yang tidak dipegang peran.

## Referensi cepat di luar cakupan {#finance-analyst-out-of-scope}

::: table {#tbl-fin-faq-out-of-scope caption="Apa yang harus dilakukan selain tindakan terlarang"}

| Anda ingin…                                                | Tidak dapat dari peran ini                               | Minta atau gunakan sebagai gantinya                   |
| ---------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------- |
| Membuka atau menutup periode                               | Tanpa `hris.payroll.period.manage`                       | Petugas Penggajian (`payroll@example.com`)            |
| Membuat, menghitung, memverifikasi, atau menyetujui proses | Tanpa token eksekusi/verifikasi/setujui penggajian       | Petugas Penggajian                                    |
| Memfinalkan proses yang sudah ditandatangani               | Tanpa `hris.payroll.finalize`                            | Petugas Penggajian                                    |
| Membuat penyesuaian pasca-final                            | Tanpa `hris.payroll.adjust`                              | Petugas Penggajian (`/payroll/adjustments`)           |
| Mengekspor laporan sensitif                                | Tanpa `hris.export`                                      | Admin Platform atau peran yang memegang `hris.export` |
| Membagikan tampilan tersimpan                              | Tanpa `hris.report.catalog.manage`                       | Admin Platform                                        |
| Membuat, mengubah, atau menghapus pengguna/peran           | Tanpa token kelola identitas                             | Admin Tenant atau Admin Platform                      |
| Membuka layar kehadiran/cuti/rekrutmen/kinerja             | Tanpa token baca modul                                   | Panduan peran terkait                                 |
| Membaca data NIK/NPWP/BPJS/bank                            | Tanpa `hris.statutory.view` dan tanpa Direktori karyawan | HR Admin atau Admin Platform dengan akses statutori   |

:::

## Indeks layar utama {#finance-analyst-index}

::: table {#tbl-fin-index caption="Indeks layar Analis Keuangan dan anchor dokumentasi"}

| Rute                                       | Layar / fitur                        | Didokumentasikan di                                          |
| ------------------------------------------ | ------------------------------------ | ------------------------------------------------------------ |
| `/dashboard`                               | Ringkasan dasbor                     | [Referensi layar](#finance-analyst-screen-dashboard)         |
| `/notifications`                           | Notifikasi                           | [Referensi layar](#finance-analyst-screen-notifications)     |
| `/payroll`                                 | Periode dan proses penggajian        | [Referensi layar](#finance-analyst-screen-payroll)           |
| `/payroll/runs/[id]`                       | Detail proses dan kontrol alur kerja | [Referensi layar](#finance-analyst-screen-run-detail)        |
| `/payroll/payslips`                        | Daftar slip gaji                     | [Referensi layar](#finance-analyst-screen-payslips)          |
| `/payroll/payslips/[id]`                   | Detail slip gaji                     | [Referensi layar](#finance-analyst-screen-payslip-detail)    |
| `/payslips/[id]`                           | Slip gaji cetak                      | [Referensi layar](#finance-analyst-screen-payslip-print)     |
| `/reports`                                 | Katalog laporan                      | [Referensi layar](#finance-analyst-screen-reports)           |
| `/reports/employee.headcount`              | Laporan Jumlah karyawan              | [Detail laporan](#finance-analyst-screen-report-headcount)   |
| `/reports/payroll.summary`                 | Laporan Ringkasan gaji               | [Detail laporan](#finance-analyst-screen-report-summary)     |
| `/reports/payroll.variance`                | Laporan Varians gaji                 | [Detail laporan](#finance-analyst-screen-report-variance)    |
| `/reports/performance.rating_distribution` | Distribusi rating kinerja            | [Detail laporan](#finance-analyst-screen-report-performance) |
| `/reports/identity.access_review`          | Laporan Tinjauan akses identitas     | [Detail laporan](#finance-analyst-screen-report-identity)    |
| `/reports/audit.events`                    | Laporan Peristiwa audit              | [Detail laporan](#finance-analyst-screen-report-audit)       |
| `/exports`                                 | Pelacakan dan unduhan ekspor         | [Referensi layar](#finance-analyst-screen-exports)           |
| `/admin/users`                             | Direktori pengguna                   | [Referensi layar](#finance-analyst-screen-users)             |
| `/admin/roles`                             | Daftar peran                         | [Referensi layar](#finance-analyst-screen-roles)             |
| `/admin/roles/[id]`                        | Detail peran dan pemetaan izin       | [Referensi layar](#finance-analyst-screen-roles)             |
| `/admin/audit`                             | Log audit                            | [Referensi layar](#finance-analyst-screen-audit)             |
| `/settings/profile`                        | Pengaturan profil                    | [Referensi layar](#finance-analyst-screen-profile)           |
| `/settings/password`                       | Pengaturan kata sandi                | [Referensi layar](#finance-analyst-screen-password)          |
| `/settings/appearance`                     | Pengaturan tampilan                  | [Referensi layar](#finance-analyst-screen-appearance)        |
| `/settings/security`                       | Pengaturan keamanan dan 2FA          | [Referensi layar](#finance-analyst-screen-security)          |

:::

## Indeks izin {#finance-analyst-permission-index}

::: table {#tbl-fin-permission-index caption="Indeks token izin yang dipegang Analis Keuangan"}

| Token                           | Tempat dipakai                                                                |
| ------------------------------- | ----------------------------------------------------------------------------- |
| `hris.payroll.period.read`      | Kartu periode penggajian, laporan, pembacaan API                              |
| `hris.payroll.run.read`         | Proses penggajian, detail proses, varians, laporan Ringkasan dan Varians gaji |
| `hris.payroll.finance.signoff`  | Aksi alur persetujuan keuangan                                                |
| `hris.payroll.paid`             | Aksi alur pencatatan pembayaran                                               |
| `hris.payroll.payslip.read`     | Daftar slip gaji, detail, tampilan cetak, pembacaan API                       |
| `hris.salary.view`              | Nominal gaji dan penggajian tanpa samaran di penggajian dan laporan           |
| `hris.report.view`              | Katalog laporan, detail laporan, tampilan tersimpan                           |
| `hris.report.export`            | Permintaan ekspor dan unduhan ekspor                                          |
| `hris.audit.read`               | Log audit, laporan Peristiwa audit, perluasan daftar pekerjaan ekspor         |
| `hris.identity.user.read`       | Direktori pengguna, cabang statistik dasbor, filter aktor audit               |
| `hris.identity.role.read`       | Daftar peran, detail peran, lencana peran pengguna                            |
| `hris.identity.permission.read` | Label katalog izin di detail peran                                            |

:::

## Indeks glosarium {#finance-analyst-glossary-index}

- [Glosarium Analis Keuangan](#finance-analyst-glossary) — istilah khusus peran
  (proses disetujui, persetujuan keuangan, pembayaran, token unduhan bertanda
  tangan, pemisahan tugas, dan lainnya).
- [Glosarium](#glossary) — kosakata bersama semua panduan peran.
- [Kesalahan umum](#common-errors) — referensi pemecahan masalah bersama.
- [Navigasi dan model izin](#navigation-and-permissions) — grup sidebar,
  katalog peran, cakupan, dan perilaku 403.
- [Masuk ke aplikasi](#login) — akun demo dan langkah masuk.
- [Cara menggunakan panduan ini](#how-to-use) — urutan baca dan konvensi.
