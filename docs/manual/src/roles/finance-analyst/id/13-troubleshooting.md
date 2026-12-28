# Pemecahan masalah Analis Keuangan {#finance-analyst-troubleshooting}

Bab ini mencantumkan galat khusus peran, keadaan kosong, dan pengalihan yang
terlihat dengan `finance@example.com`. Gejala bersama dibahas di
[Kesalahan umum](#common-errors).

## Halaman 403 dan terlarang {#finance-analyst-403}

Saat penjaga halaman atau pemeriksaan cakupan data gagal, aplikasi mengalihkan
ke `/403`. Halaman bahasa Inggris berbunyi **Access denied** / `You do not have
permission to view this page.` dengan tombol **Back to dashboard**; UI bahasa
Indonesia berbunyi **Akses ditolak** / `Anda tidak punya izin untuk melihat
halaman ini.` dengan **Kembali ke dasbor**.

::: table {#tbl-fin-403 caption="Rute yang dialihkan ke /403 untuk Analis Keuangan"}

| Rute                                                                                                                                                                                                           | Penyebab                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `/me/payslips`                                                                                                                                                                                                 | Halaman memerlukan `hris.payroll.payslip.read` DAN `hris.self.read`; hanya yang pertama dipegang |
| `/me/profile`, `/me/attendance`, `/me/leave`, `/me/leave/new`, `/me/attendance/corrections`                                                                                                                    | Tidak ada `hris.self.read`, `hris.attendance.read`, atau `hris.leave.read`                       |
| `/approvals`, `/approvals/[id]`                                                                                                                                                                                | `hasAny(actor, APPROVAL_PERMISSIONS)` bernilai salah; tidak ada token persetujuan yang dipegang  |
| `/payroll/adjustments`                                                                                                                                                                                         | Tidak ada `hris.payroll.adjustment.read` dan `hris.payroll.adjust`                               |
| `/admin/access`                                                                                                                                                                                                | Tidak ada `hris.identity.access.manage`                                                          |
| `/people`, `/people/new`, `/people/[id]`                                                                                                                                                                       | Tidak ada `hris.employee.read` (atau cakupan karyawan)                                           |
| `/organization`                                                                                                                                                                                                | Tidak ada `hris.org.read`                                                                        |
| `/attendance`, `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`                                                                                                                         | Tidak ada `hris.attendance.read`                                                                 |
| `/hiring/vacancies`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/interviews`, `/hiring/offers`                                                                                                          | Tidak ada token baca/kelola rekrutmen                                                            |
| `/performance`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career`                                                                           | Tidak ada token kinerja/kompetensi/pengembangan/karier                                           |
| `/reports/employee.directory`, `/reports/attendance.recap`, `/reports/leave.balances`, `/reports/leave.recap`, `/reports/hiring.pipeline`, `/reports/hiring.candidates`, `/reports/performance.competency_gap` | Definisi laporan memerlukan token yang tidak dipegang                                            |
| `/payroll/payslips/[id]`, `/payslips/[id]` dengan slip perusahaan lain                                                                                                                                         | `FORBIDDEN_SCOPE` di `getPayslip` mengalihkan ke `/403`                                          |
| `/payroll/runs/[id]` dengan proses perusahaan lain                                                                                                                                                             | `FORBIDDEN_SCOPE` di `getRun` mengalihkan ke `/403`                                              |

:::

Pengenal tak dikenal atau di luar cakupan tidak merender batas galat: proses,
slip gaji, atau peran yang tidak ada menghasilkan halaman **404** (`Halaman
tidak ditemukan` / `Halaman yang Anda cari tidak ada.` dalam bahasa Indonesia,
`Page not found` / `The page you are looking for does not exist.` dalam bahasa
Inggris, dengan **Kembali ke beranda**), dan kunci laporan yang tidak dikenal
menghasilkan halaman 404 yang sama.

## Galat alur penggajian {#finance-analyst-payroll-errors}

Dialog persetujuan keuangan dan pembayaran memetakan galat domain ke pesan
`errors.*` bersama dan menampilkannya sebagai toast atau, untuk dialog
pembayaran, sebagai alert formulir merah. Galat field memakai pesan
`payroll.field.*`.

::: table {#tbl-fin-payroll-errors caption="Galat penggajian yang dapat dipicu Analis Keuangan dan cara menyelesaikannya"}

| Kode atau kondisi                       | Pesan yang tampil (ID)                                                          | Kapan terjadi dan apa yang harus dilakukan                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `CONFLICT_STATE` (`run_not_approved`)   | `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` | Persetujuan keuangan dicoba pada proses yang statusnya bukan `APPROVED`; tunggu Petugas Penggajian menyetujuinya                  |
| `CONFLICT_STATE` (`already_signed_off`) | `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` | Aktor lain sudah mencatat persetujuan keuangan; muat ulang proses                                                                 |
| `CONFLICT_STATE` (`stale_version`)      | `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` | Proses berubah sejak halaman dimuat; muat ulang lalu coba lagi dengan versi baru                                                  |
| `CONFLICT_STATE` (`run_not_finalized`)  | `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` | Pembayaran dicoba sebelum proses `FINALIZED`; minta Petugas Penggajian memfinalkan setelah persetujuan                            |
| `AMOUNT_MISMATCH` (422)                 | `Nominal dibayar tidak sama dengan total bersih proses.`                        | Nominal dibayar berbeda dari total bersih proses (field `paidAmount: must_equal_total_net`); masukkan total bersih persis         |
| `SEPARATION_OF_DUTIES_VIOLATION`        | `Pengguna yang sama tidak dapat melakukan langkah yang dipisahkan ini.`         | Aktor sudah memverifikasi, menyetujui, atau memfinalkan proses (atau langkah lain yang bertentangan); gunakan aktor keuangan lain |
| `SELF_APPROVAL_FORBIDDEN`               | `Pemohon tidak dapat menyetujui atau memfinalkan prosesnya sendiri.`            | Aktor membuat proses; aktor lain harus mencatat persetujuan                                                                       |
| `FORBIDDEN_SCOPE`                       | `Peran atau cakupan data Anda tidak mencakup aksi ini.`                         | Proses milik perusahaan lain, atau aktor dalam penyamaran baca saja                                                               |
| `TENANT_SCOPE_VIOLATION`                | `Catatan ini milik tenant lain.`                                                | Proses atau slip gaji milik tenant lain; halaman mengalihkan ke `/403` atau 404                                                   |
| `NOT_FOUND`                             | `Data yang diminta tidak ditemukan.`                                            | ID proses tidak dikenal; halaman merender 404                                                                                     |
| `VALIDATION_FAILED`                     | `Beberapa isian tidak valid. Periksa kolom yang ditandai.`                      | Referensi pembayaran kosong, nominal bukan desimal, atau expected version negatif                                                 |
| `IDEMPOTENCY_CONFLICT`                  | `Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi.`        | ID permintaan klien sama dipakai ulang dengan payload berbeda; muat ulang dialog                                                  |
| `FINANCE_APPROVAL_REQUIRED`             | `Persetujuan keuangan diperlukan sebelum aksi ini.`                             | Dikembalikan ke Petugas Penggajian yang memfinalkan tanpa persetujuan; tidak dipicu aksi peran ini                                |
| Field `payroll.field.required`          | `Kolom ini wajib diisi.`                                                        | Referensi pembayaran kosong, atau expected version tidak valid                                                                    |
| Field `payroll.field.invalidMoney`      | `Masukkan nominal valid dengan maksimal 2 desimal.`                             | Nominal dibayar bukan string desimal dengan maksimal dua desimal                                                                  |
| Field `payroll.field.tooLong`           | `Nilai ini terlalu panjang.`                                                    | Referensi pembayaran lebih dari 128 karakter, atau ID permintaan klien lebih dari 128                                             |

:::

::: callout {type="note" title="Kontrol alur kerja yang diblokir"}
Bila langkah proses terlihat tetapi diblokir pemisahan tugas, tombolnya
nonaktif dan baris alasan berbunyi `Anda sudah melakukan langkah lain pada
proses ini; pemisahan tugas memblokir aksi ini.` atau `Aktor yang membuat
proses ini tidak dapat menyetujui atau memfinalkannya.` Dalam bahasa Inggris
baris yang sama berbunyi `You already performed another step on this run;
separation of duties blocks this action.` dan `The actor who created this run
cannot approve or finalize it.`
:::

## Galat laporan dan tampilan tersimpan {#finance-analyst-report-errors}

Nilai filter divalidasi di server dan penolakan dirender di alert berjudul
**Filter tidak diterima** di atas kartu Filter. Galat tampilan tersimpan muncul
di dalam dialog sebagai alert formulir.

::: table {#tbl-fin-report-errors caption="Galat laporan dan tampilan tersimpan untuk Analis Keuangan"}

| Kode atau kondisi             | Pesan yang tampil (ID)                                                                                        | Penyebab dan penyelesaian                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`           | `Beberapa isian tidak valid. Periksa kolom yang ditandai.`                                                    | JSON buruk pada parameter `filters`, kunci prototipe, filter non-skalar, tanggal tidak valid, atau filter numerik bukan bilangan bulat; hapus filter |
| `VALIDATION_FAILED` (tanggal) | `Beberapa isian tidak valid. Periksa kolom yang ditandai.`                                                    | Input tanggal tidak valid atau `to` lebih awal dari `from`; perbaiki tanggal                                                                         |
| `FILTER_NOT_ALLOWED`          | `Satu atau lebih filter laporan tidak diizinkan.`                                                             | Parameter kueri yang tidak ada di daftar filter laporan dikirim; gunakan kartu Filter saja                                                           |
| `RANGE_TOO_LARGE`             | `Rentang tanggal yang diminta terlalu besar.`                                                                 | Pasangan rentang tanggal lebih dari 366 hari; persempit rentang                                                                                      |
| `REPORT_NOT_FOUND`            | `Laporan tidak ditemukan.`                                                                                    | Kunci laporan tidak dikenal; kembali ke `/reports`                                                                                                   |
| `REPORT_VIEW_CONFLICT`        | `Tampilan tersimpan dengan nama ini sudah ada.`                                                               | Nama tampilan tersimpan duplikat untuk pengguna dan laporan ini; pilih nama lain                                                                     |
| `NOT_FOUND`                   | `Data yang diminta tidak ditemukan.`                                                                          | ID tampilan tersimpan tidak ada lagi; hapus parameter `view`                                                                                         |
| `FORBIDDEN_SCOPE`             | `Peran atau cakupan data Anda tidak mencakup aksi ini.`                                                       | Laporan atau mutasi tampilan di luar izin atau cakupan perusahaan; navigasi ke `/403`                                                                |
| `NOT_FOUND` (slip/proses)     | `Data yang diminta tidak ditemukan.`                                                                          | Data rute dinamis hilang; halaman merender 404                                                                                                       |
| Panjang field filter          | `Nilai ini terlalu panjang.`                                                                                  | Nilai filter lebih dari 500 karakter; persingkat                                                                                                     |
| Nama tampilan wajib           | `Kolom ini wajib diisi.`                                                                                      | Nama kosong; masukkan 1–120 karakter                                                                                                                 |
| Nama tampilan terlalu panjang | `Nilai ini terlalu panjang.`                                                                                  | Nama lebih dari 120 karakter                                                                                                                         |
| Visibilitas tidak valid       | `Pilih nilai yang valid.`                                                                                     | Visibilitas di luar `PRIVATE` / `SHARED`; hanya **Pribadi** yang dapat dipilih peran ini                                                             |
| Kolom disamarkan              | `Beberapa field disamarkan untuk peran Anda` / `Nilai yang tidak dapat dibaca peran Anda dihilangkan: Rating` | Distribusi rating kinerja menyembunyikan kolom `Rating` karena `hris.performance.cycle.read` tidak dipegang                                          |
| Hasil laporan kosong          | `Tidak ada baris yang cocok` / `Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.`          | Tidak ada data hasil seed atau filter tidak cocok; gunakan **Hapus filter** atau **Atur ulang**                                                      |
| Kursor audit tidak valid      | `Kursor halaman kedaluwarsa; menampilkan halaman pertama.`                                                    | Kursor `/admin/audit` kedaluwarsa; halaman memuat ulang halaman pertama dengan alert ini                                                             |

:::

## Galat ekspor dan unduhan {#finance-analyst-export-errors}

::: table {#tbl-fin-export-errors caption="Galat ekspor dan unduhan untuk Analis Keuangan"}

| Kode atau kondisi                      | Pesan yang tampil (ID)                                                                         | Penyebab dan penyelesaian                                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `EXPORT_FORMAT_UNSUPPORTED`            | `Hanya ekspor CSV dan HTML yang didukung.`                                                     | Format selain CSV/HTML; pilih salah satu dari dua nilai yang ditawarkan                                                     |
| `EXPORT_FORMAT_UNSUPPORTED` (formulir) | `Pilih nilai yang valid.`                                                                      | Field format di luar enum; muat ulang dialog                                                                                |
| `EXPORT_NOT_READY`                     | `Artefak ekspor belum siap.`                                                                   | Unduh diklik sebelum pekerjaan `DONE`; tunggu **Siap**                                                                      |
| `EXPORT_EXPIRED` / `URL_EXPIRED`       | `Artefak ekspor sudah kedaluwarsa.` / `Tautan unduhan sudah kedaluwarsa. Siapkan tautan baru.` | Artefak atau token bertanda tangan kedaluwarsa (TTL token 300 detik, retensi artefak default 24 jam); minta ekspor baru     |
| `NOT_FOUND` (artefak)                  | `Data yang diminta tidak ditemukan.`                                                           | Pekerjaan atau artefak dihapus; muat ulang `/exports`                                                                       |
| `FORBIDDEN_SCOPE`                      | `Peran atau cakupan data Anda tidak mencakup aksi ini.`                                        | Meminta laporan sensitif atau pekerjaan perusahaan lain; hanya laporan non-sensitif dan pekerjaan perusahaan yang diizinkan |
| `CONFLICT_STATE`                       | `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.`                | Keadaan idempotensi berubah; muat ulang lalu coba lagi                                                                      |
| `IDEMPOTENCY_CONFLICT`                 | `Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi.`                       | ID permintaan sama dengan payload berbeda                                                                                   |
| Ekspor nonaktif — laporan sensitif     | `Laporan sensitif ini juga memerlukan izin ekspor sensitif.`                                   | Tombol Ekspor pada Ringkasan gaji, Varians gaji, Distribusi rating kinerja, dan Peristiwa audit nonaktif untuk peran ini    |
| Ekspor nonaktif — tanpa izin ekspor    | `Anda memerlukan izin untuk meminta ekspor.`                                                   | Tidak dipicu untuk peran ini (memegang `hris.report.export`), tampil untuk peran tanpa izin itu                             |
| Ekspor nonaktif — tanpa laporan        | `Tidak ada laporan yang tersedia untuk diekspor.`                                              | Dialog minta ekspor `/exports` saat tidak ada laporan yang dapat diekspor; minta dari laporan non-sensitif                  |
| Ekspor nonaktif — tidak tersedia       | `Ekspor tidak tersedia untuk filter ini.`                                                      | Ekspor dipicu tanpa hasil terhitung; terapkan filter valid lebih dulu                                                       |
| Unduh nonaktif                         | `Artefak ekspor belum siap.` / `Artefak ekspor ini sudah kedaluwarsa.`                         | Judul tombol Unduh saat pekerjaan belum siap atau artefaknya kedaluwarsa                                                    |

:::

## Keadaan kosong pada basis hasil seed {#finance-analyst-empty-states}

Basis data hasil seed tidak memiliki data operasional, sehingga layar-layar ini
terbuka dalam keadaan kosong saat masuk pertama kali. Tabel mencantumkan teks
bahasa Indonesia persis; UI bahasa Inggris memakai terjemahan yang sesuai.

::: table {#tbl-fin-empty-states caption="Keadaan kosong pada basis hasil seed"}

| Layar                         | Judul / bantuan kosong (ID)                                                                                                               |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Kartu periode `/payroll`      | `Belum ada periode penggajian` / `Buka periode untuk mulai menyiapkan proses penggajian.`                                                 |
| Kartu proses `/payroll`       | `Belum ada proses penggajian` / `Tutup periode, lalu buat proses untuk menghitung penggajian.`                                            |
| `/payroll/payslips`           | `Belum ada slip gaji` / `Slip gaji dibuat saat proses penggajian difinalkan.`                                                             |
| `/reports`                    | `Tidak ada laporan tersedia` / `Peran Anda saat ini tidak memiliki laporan yang dapat dilihat.` (tidak tercapai untuk peran ini)          |
| Detail laporan tanpa baris    | `Tidak ada baris yang cocok` / `Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.`                                      |
| Kartu tampilan tersimpan      | `Belum ada tampilan tersimpan` / `Simpan filter saat ini untuk digunakan kembali nanti.`                                                  |
| `/exports`                    | `Belum ada pekerjaan ekspor` / `Minta ekspor dari laporan atau dari halaman ini.` dengan **Jelajahi laporan**                             |
| `/notifications`              | `Tidak ada notifikasi` / `Semua beres. Peringatan baru akan muncul di sini.` dengan **Kembali ke dasbor**                                 |
| `/notifications` belum dibaca | `Tidak ada notifikasi belum dibaca` / `Anda sudah membaca semua notifikasi.` dengan **Tampilkan semua notifikasi**                        |
| `/admin/audit`                | `Tidak ada peristiwa audit yang cocok dengan filter.` / `Sesuaikan atau hapus filter.`                                                    |
| `/admin/users` (terfilter)    | `Tidak ada pengguna yang cocok dengan filter.` / `Tidak ada hasil.`                                                                       |
| `/admin/roles`                | `Belum ada peran.` / `Peran sistem dan tenant beserta pemetaan izinnya.` (tidak tercapai saat seed)                                       |
| Sub-kartu detail proses       | `Tidak ada snapshot populasi`, `Tidak ada karyawan dalam proses ini`, `Tidak ada baris varians`, `Tidak ada penyesuaian untuk proses ini` |

:::

## Pesan validasi {#finance-analyst-validation}

::: table {#tbl-fin-validation caption="Pesan validasi formulir yang dipakai layar Analis Keuangan"}

| Formulir                      | Field / aturan                         | Pesan yang tampil (ID)                                                                                      |
| ----------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Pengaturan → Profil           | Nama di luar 2–120 karakter            | `Nama harus antara 2 dan 120 karakter.`                                                                     |
| Pengaturan → Profil           | Email tidak valid                      | `Masukkan alamat email yang valid.`                                                                         |
| Pengaturan → Profil           | Email sudah dipakai (server)           | `Email itu sudah dipakai.`                                                                                  |
| Pengaturan → Kata sandi       | Saat ini/baru/konfirmasi kosong        | `Kolom ini wajib diisi.`                                                                                    |
| Pengaturan → Kata sandi       | Kata sandi baru di luar 8–128 karakter | `Kata sandi harus antara 8 dan 128 karakter.`                                                               |
| Pengaturan → Kata sandi       | Konfirmasi berbeda                     | `Kata sandi tidak cocok.`                                                                                   |
| Dialog pembayaran             | Nominal dibayar / referensi pembayaran | `Kolom ini wajib diisi.`, `Masukkan nominal valid dengan maksimal 2 desimal.`, `Nilai ini terlalu panjang.` |
| Dialog tampilan tersimpan     | Nama / visibilitas                     | `Kolom ini wajib diisi.`, `Nilai ini terlalu panjang.`, `Pilih nilai yang valid.`                           |
| Dialog ekspor                 | Laporan / format                       | `Kolom ini wajib diisi.`, `Nilai ini terlalu panjang.`, `Pilih nilai yang valid.`                           |
| Filter laporan                | Filter apa pun                         | `Nilai ini terlalu panjang.` (lebih dari 500 karakter); pesan yang sama dipakai untuk payload `filters`     |
| Aktifkan/nonaktifkan keamanan | Kata sandi salah / kode tidak valid    | `Kata sandi Anda salah.` / `Kode itu tidak valid.`                                                          |
| Notifikasi                    | Konflik sudah dibaca                   | `Notifikasi ini sudah tidak berstatus belum dibaca.`                                                        |

:::

## Galat layanan mandiri dan keamanan {#finance-analyst-security-errors}

- **Ubah kata sandi gagal** — kata sandi saat ini salah menampilkan `Kata
sandi Anda salah.` di alert formulir; perubahan berhasil mencabut sesi lain
  dan menampilkan toast `Kata sandi diperbarui.`
- **Aktivasi dua faktor gagal** — kata sandi salah saat aktivasi menampilkan
  `Kata sandi Anda salah.`; kode 6 digit tidak valid menampilkan galat auth
  (`Kode itu tidak valid.` sebagai cadangan). Aktivasi berhasil dengan toast
  `Autentikasi dua faktor aktif.`; penonaktifan dengan `Autentikasi dua faktor
nonaktif.`
- **Dua faktor diminta saat masuk** — setelah 2FA aktif, masuk berikutnya
  dialihkan ke `/two-factor` untuk kode sekali pakai; tidak ada jalan pintas.
- **Ubah email profil** — mengubah email menghapus verifikasi dan mengirim email
  verifikasi melalui transport email yang dikonfigurasi; bila email tidak
  dikonfigurasi pembaruan tetap tersimpan dan kegagalan dicatat di server.
- **Sesi hilang** — sesi kedaluwarsa mengalihkan ke `/login`; masuk lagi dengan
  `finance@example.com` / `password`.
