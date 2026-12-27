# Pemecahan masalah {#payroll-officer-troubleshooting}

Bab ini mencantumkan kesalahan khusus peran, status kosong, pesan validasi,
dan batas 403 yang ditemui Petugas Payroll. Kesalahan HTTP dan formulir umum
ada di bab bersama [Kesalahan umum](#common-errors).

## Kasus akses dan 403 {#payroll-officer-access-errors}

::: table {#tbl-po-access-errors caption="Kasus akses dan 403 Petugas Payroll"}

| Gejala                                                                               | Penyebab                                                                                  | Penyelesaian                                                                        |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `/me/payslips` mengalihkan ke `/403`                                                 | Halaman juga memerlukan `hris.self.read`, yang tidak dipegang peran; item nav tersembunyi | Gunakan **Penggajian → Slip gaji** (`/payroll/payslips`) untuk slip gaji perusahaan |
| `/approvals/[id]` mengalihkan ke `/403` atau tidak dapat memutuskan                  | Peran tidak memiliki `hris.leave.approve` maupun `hris.attendance.correction.approve`     | Gunakan daftar Persetujuan hanya untuk melihat tidak ada tugas cuti/koreksi         |
| `/approvals` terlihat tetapi kosong                                                  | Daftar hanya menampilkan tugas cuti dan koreksi kehadiran, bukan alur kerja penggajian    | Jangan anggap ini data penggajian hilang; gunakan `/payroll`                        |
| `/reports/<kunci lain>` mengalihkan ke `/403`                                        | Definisi laporan memerlukan token yang tidak dipegang (misalnya `hris.employee.read`)     | Gunakan empat laporan terlihat yang tercantum di bab 11                             |
| `/reports/unknown.key` menampilkan kartu 404                                         | Kunci laporan tidak dikenal                                                               | Periksa kunci bertitik dari `/reports`                                              |
| Seluruh sidebar tidak menampilkan Orang, Saya, Rekrutmen, Kinerja, Administrasi      | Peran tidak memiliki token yang dibutuhkan grup tersebut                                  | Permukaan tersebut di luar cakupan `HRIS-ROLE-004`                                  |
| `/admin/*`, `/people`, `/organization`, `/attendance`, `/me/*` mengalihkan ke `/403` | Token baca/kelola terkait tidak ada                                                       | Minta akses administrator hanya bila pekerjaan memerlukannya                        |
| `/payroll/payslips/<id>` atau `/payslips/<id>` mengalihkan ke `/403`                 | Slip gaji milik perusahaan/tenant lain atau di luar cakupan                               | Buka slip gaji dari `/payroll/payslips` di perusahaan `STC`                         |
| `/payroll/runs/<id>` mengalihkan ke `/403`                                           | Proses milik perusahaan/tenant lain atau perusahaan di luar cakupan `COMPANY`             | Buka proses dari `/payroll` untuk perusahaan `STC`                                  |
| Tombol **Unduh dokumen** tersembunyi di detail slip gaji                             | Tombol memerlukan `hris.document.read`, yang tidak dipegang                               | Gunakan **Tampilan cetak** (`/payslips/[id]`) dan tombol Cetak peramban             |
| Tombol Ekspor nonaktif pada laporan                                                  | Ekspor laporan sensitif memerlukan `hris.export`, yang tidak dipegang                     | Hanya Jumlah karyawan yang dapat diekspor peran ini                                 |
| Login mengalihkan ke `/login?next=…`                                                 | Tidak ada sesi atau sesi kedaluwarsa                                                      | Masuk lagi dengan `payroll@example.com`                                             |

:::

## Status kosong pada basis seed bersih {#payroll-officer-empty-states}

Seed tidak menyertakan periode, proses, slip gaji, penyesuaian, ekspor, atau
notifikasi, sehingga layar berikut terbuka dalam status kosong sampai Anda
membuat record.

::: table {#tbl-po-empty-states caption="Status kosong dan langkah berikutnya"}

| Layar                                      | Judul dan teks bantu kosong                                                                                                            | Langkah berikutnya                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Kartu periode `/payroll`                   | **Belum ada periode penggajian** / **Buka periode untuk mulai menyiapkan proses penggajian.**                                          | Pilih **Buka periode** dan isi perusahaan, bulan, cut-off, dan zona waktu opsional                    |
| Kartu proses `/payroll`                    | **Belum ada proses penggajian** / **Tutup periode, lalu buat proses untuk menghitung penggajian.**                                     | Tutup periode terbuka, lalu pilih **Buat proses** (nonaktif sampai ada periode)                       |
| `/payroll/adjustments`                     | **Belum ada penyesuaian** / **Buat penyesuaian dari proses yang sudah final atau dibayar.**                                            | Finalkan atau bayar proses dulu; **Buat penyesuaian** nonaktif sampai itu                             |
| `/payroll/payslips`                        | **Belum ada slip gaji** / **Slip gaji dibuat saat proses penggajian difinalkan.**                                                      | Finalkan proses penggajian agar slip gaji dibuat                                                      |
| `/reports/employee.headcount`              | **Tidak ada baris yang cocok** / **Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.**                               | Terapkan filter tahun/tanggal atau hapus filter; bulan default mengembalikan jumlah karyawan saat ini |
| `/reports/payroll.summary`                 | **Tidak ada baris yang cocok** / **Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.**                               | Buat, hitung, dan finalkan proses untuk perusahaan `STC`, lalu buka lagi                              |
| `/reports/payroll.variance`                | **Tidak ada baris yang cocok** / **Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.**                               | Finalkan dua proses untuk perusahaan `STC` agar proses sebelumnya ada                                 |
| `/reports/performance.rating_distribution` | **Tidak ada baris yang cocok** / **Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.**                               | Seed tidak punya siklus kinerja; baris muncul saat siklus dan rating ada                              |
| `/exports`                                 | **Belum ada pekerjaan ekspor** / **Minta ekspor dari laporan atau dari halaman ini.** dan **Jelajahi laporan**                         | Minta ekspor Jumlah karyawan dan kembali setelah worker selesai                                       |
| `/notifications`                           | **Tidak ada notifikasi** / **Semua beres. Peringatan baru akan muncul di sini.** dengan **Kembali ke dasbor**                          | Finalkan proses untuk memicu `payroll.payslip_available` bagi pengguna demo yang cocok                |
| `/approvals`                               | **Tidak ada persetujuan untuk ditinjau** / **Tugas yang ditugaskan kepada Anda tampil di sini saat permintaan membutuhkan keputusan.** | Normal untuk peran ini; daftar hanya mencakup tugas cuti/koreksi                                      |
| Kartu tampilan tersimpan laporan           | **Belum ada tampilan tersimpan** / **Simpan filter saat ini untuk digunakan kembali nanti.**                                           | Pilih **Simpan tampilan** dengan visibilitas **Pribadi**                                              |

:::

## Aturan dan pesan validasi {#payroll-officer-validation}

Validasi kolom berjalan di peramban (Zod) dan lagi di server. Pesan kolom
adalah kunci terjemahan yang diselesaikan di formulir.

::: table {#tbl-po-validation caption="Aturan dan pesan validasi formulir penggajian"}

| Formulir atau kolom         | Aturan                                                                                                 | Pesan yang ditampilkan                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Pilihan atau input wajib    | Tidak kosong (`companyId`, `periodId`, `runId`, `employeeId`, referensi pembayaran)                    | **Kolom ini wajib diisi.**                                                                              |
| Panjang teks maksimum       | `timezone` 100, `reason` 500, `paymentRef` 128, nama tampilan 120                                      | **Nilai ini terlalu panjang.**                                                                          |
| Bulan periode               | Cocok `YYYY-MM`                                                                                        | **Gunakan format YYYY-MM.**                                                                             |
| Tanggal cut-off             | Tanggal valid atau kosong; bila ada harus di dalam bulan periode                                       | **Masukkan tanggal yang valid.** / server `VALIDATION_FAILED` (`must_be_inside_period`)                 |
| Kolom uang                  | Digit dengan maksimal 2 desimal (`^\d+(\.\d{1,2})?$`)                                                  | **Masukkan nominal valid dengan maksimal 2 desimal.**                                                   |
| Nominal penyesuaian         | Numerik dan lebih besar dari nol                                                                       | **Nominal harus lebih besar dari nol.**                                                                 |
| Alasan proses khusus        | Wajib bila jenis proses `SPECIAL`                                                                      | **Alasan wajib diisi untuk proses khusus.**                                                             |
| Jenis proses / penyesuaian  | Salah satu `REGULAR`, `SPECIAL` / `EARNING`, `DEDUCTION`                                               | **Pilih nilai yang valid.**                                                                             |
| Status percobaan pembayaran | Salah satu `SUCCEEDED`, `FAILED`, `RETURNED`                                                           | **Pilih nilai yang valid.**                                                                             |
| Nilai filter laporan        | Kunci diizinkan, nilai skalar; kunci numerik integer; tanggal valid; rentang tanggal maksimal 366 hari | **Beberapa isian tidak valid. Periksa kolom yang ditandai.** / `FILTER_NOT_ALLOWED` / `RANGE_TOO_LARGE` |

:::

## Kode kesalahan penggajian {#payroll-officer-payroll-errors}

::: table {#tbl-po-error-codes caption="Kode kesalahan penggajian dan penyelesaiannya"}

| Kode                             | Pesan yang ditampilkan (ID)                                                       | Kapan dan cara menyelesaikan                                                                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CONFLICT_STATE`                 | **Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.** | Periode duplikat, proses aktif memblokir tutup, proses terbuka ada, transisi tidak valid, periode ditutup, versi basi; muat ulang dan baca proses lagi |
| `VALIDATION_FAILED`              | **Beberapa isian tidak valid. Periksa kolom yang ditandai.**                      | Cut-off di luar bulan, alasan khusus hilang, karyawan tidak dalam proses, id kosong; perbaiki kolom yang ditandai                                      |
| `NOT_FOUND`                      | **Data yang diminta tidak ditemukan.**                                            | Id periode/proses/slip gaji/penyesuaian tidak dikenal; kembali ke daftar                                                                               |
| `FORBIDDEN_SCOPE`                | **Peran atau cakupan data Anda tidak mencakup aksi ini.**                         | Perusahaan/tenant di luar cakupan, izin hilang, penyamaran baca saja; gunakan record dalam cakupan atau aktor lain                                     |
| `TENANT_SCOPE_VIOLATION`         | **Catatan ini milik tenant lain.**                                                | Record di `TCN`/`TCL`; hanya record tenant `STC` yang dalam cakupan                                                                                    |
| `UNAUTHORIZED`                   | **Masuk untuk melanjutkan.**                                                      | Sesi kedaluwarsa; masuk lagi                                                                                                                           |
| `INPUT_DATA_MISSING`             | **Sebagian karyawan kekurangan data kompensasi atau kepegawaian.**                | Perhitungan menemukan karyawan snapshot tanpa kepegawaian atau kompensasi efektif; tambah input dan hitung ulang                                       |
| `FINANCE_APPROVAL_REQUIRED`      | **Persetujuan keuangan diperlukan sebelum aksi ini.**                             | Finalkan dicoba sebelum persetujuan keuangan; minta aktor keuangan menyetujui                                                                          |
| `AMOUNT_MISMATCH`                | **Nominal dibayar tidak sama dengan total bersih proses.**                        | Nominal pembayaran berbeda dari `totalNet`; masukkan total bersih yang tepat                                                                           |
| `SELF_APPROVAL_FORBIDDEN`        | **Pemohon tidak dapat menyetujui atau memfinalkan prosesnya sendiri.**            | Akun yang sama membuat lalu mencoba menyetujui/memfinalkan; gunakan penyetuju/pemfinal lain                                                            |
| `SEPARATION_OF_DUTIES_VIOLATION` | **Pengguna yang sama tidak dapat melakukan langkah yang dipisahkan ini.**         | Aktor yang sama melakukan langkah bertentangan; gunakan aktor berbeda untuk verifikasi/persetujuan/keuangan/finalisasi                                 |
| `ADJUSTMENT_ALREADY_EXISTS`      | **Sudah ada penyesuaian terbuka untuk karyawan dan proses ini.**                  | Selesaikan atau tolak penyesuaian terbuka sebelum membuat yang lain                                                                                    |
| `IDEMPOTENCY_CONFLICT`           | **Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi.**        | Kunci idempotensi dipakai ulang dengan payload berbeda; muat ulang dan kirim baru                                                                      |
| `INTERNAL_ERROR`                 | **Terjadi kesalahan server tak terduga.**                                         | Kegagalan urutan nomor slip gaji atau adaptor tak terduga; coba lagi lalu laporkan dengan request id                                                   |
| `EXPORT_EXPIRED`                 | **Artefak ekspor sudah kedaluwarsa.**                                             | Token unduh diminta setelah kedaluwarsa; minta ekspor baru                                                                                             |

:::

::: callout {type="warning" title="Pemisahan tugas dalam praktik"}
UI menonaktifkan langkah siklus dan menampilkan **Aktor yang membuat proses ini
tidak dapat menyetujui atau memfinalkannya.** atau **Anda sudah melakukan
langkah lain pada proses ini; pemisahan tugas memblokir aksi ini.** Server
menegakkan aturan yang sama dengan `SELF_APPROVAL_FORBIDDEN` (403) dan
`SEPARATION_OF_DUTIES_VIOLATION` (422). Dalam demo hasil seed hanya ada satu
akun Petugas Payroll, jadi gunakan peran berbeda (misalnya Admin Platform
`platform@example.com` atau Analis Keuangan `finance@example.com`) untuk langkah
yang bertentangan.

:::

## Kesalahan laporan dan ekspor {#payroll-officer-report-errors}

::: table {#tbl-po-report-errors caption="Kesalahan pelaporan dan ekspor"}

| Kode                                | Pesan yang ditampilkan (ID)                                                                       | Penyelesaian                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `REPORT_NOT_FOUND`                  | **Laporan tidak ditemukan.**                                                                      | Kunci laporan tidak dikenal; kembali ke `/reports`                                |
| `FILTER_NOT_ALLOWED`                | **Satu atau lebih filter laporan tidak diizinkan.**                                               | Gunakan hanya filter yang dirender untuk laporan tersebut                         |
| `RANGE_TOO_LARGE`                   | **Rentang tanggal yang diminta terlalu besar.**                                                   | Persempit rentang dari/sampai menjadi maksimal 366 hari                           |
| `REPORT_VIEW_CONFLICT`              | **Tampilan tersimpan dengan nama ini sudah ada.**                                                 | Pilih nama tampilan lain untuk laporan tersebut                                   |
| `EXPORT_FORMAT_UNSUPPORTED`         | **Hanya ekspor CSV dan HTML yang didukung.**                                                      | Pilih `CSV` atau `HTML`                                                           |
| `EXPORT_NOT_READY`                  | **Artefak ekspor belum siap.**                                                                    | Tunggu sampai status pekerjaan **Siap**; Unduh nonaktif sampai itu                |
| `EXPORT_EXPIRED`                    | **Artefak ekspor sudah kedaluwarsa.** / **Artefak ekspor ini sudah kedaluwarsa.**                 | Minta pekerjaan ekspor baru                                                       |
| `URL_EXPIRED`                       | **Tautan unduhan sudah kedaluwarsa. Siapkan tautan baru.**                                        | Gunakan **Unduh** lagi untuk meminta URL bertanda tangan baru (berlaku 300 detik) |
| Kesalahan izin saat ekspor          | **Laporan sensitif ini juga memerlukan izin ekspor sensitif.**                                    | Hanya Jumlah karyawan yang dapat diekspor; jangan mencoba laporan sensitif        |
| Berbagi tampilan tersimpan diblokir | **Membagikan tampilan memerlukan izin pengelola katalog laporan.** (catatan di bawah visibilitas) | Hanya visibilitas **Pribadi** yang tersedia untuk peran ini                       |

:::

## Kesalahan layanan mandiri dan notifikasi {#payroll-officer-self-service-errors}

::: table {#tbl-po-self-service-errors caption="Kesalahan layanan mandiri, notifikasi, dan autentikasi"}

| Gejala atau kode                        | Arti                                                                            | Yang harus dilakukan                                              |
| --------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `errors.emailInUse`                     | **Email itu sudah dipakai.**                                                    | Pilih email yang tidak dipakai akun lain                          |
| `validation.nameLength`                 | **Nama harus antara 2 dan 120 karakter.**                                       | Persingkat atau lengkapi nama                                     |
| `validation.passwordLength`             | **Kata sandi harus antara 8 dan 128 karakter.**                                 | Gunakan 8–128 karakter                                            |
| `validation.passwordMismatch`           | **Kata sandi tidak cocok.**                                                     | Masukkan ulang konfirmasi                                         |
| `errors.incorrectPassword`              | **Kata sandi Anda salah.**                                                      | Masukkan kata sandi saat ini; kegagalan berulang dibatasi lajunya |
| Kode dua faktor ditolak                 | `errors.invalidCode` — **Kode itu tidak valid.**                                | Masukkan kode TOTP 6 digit terkini dari autentikator              |
| Tanda baca notifikasi basi              | `errors.conflictState` — **Notifikasi ini sudah tidak berstatus belum dibaca.** | Muat ulang daftar; baris sudah dibaca                             |
| `errors.tooManyRequests`                | **Terlalu banyak percobaan. Coba lagi nanti.**                                  | Tunggu sebelum mencoba lagi masuk atau konfirmasi kata sandi      |
| Email profil tersimpan perlu verifikasi | Email diubah menetapkan verifikasi false dan mengirim email verifikasi          | Periksa transport mail dan buka tautan verifikasi                 |

:::

## Pertanyaan yang sering diajukan {#payroll-officer-faq}

::: table {#tbl-po-faq caption="Pertanyaan yang sering diajukan Petugas Payroll"}

| Pertanyaan                                                                        | Jawaban                                                                                                                                                               |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mengapa **Buat proses** nonaktif di `/payroll`?                                   | Belum ada periode penggajian. Buka periode dulu; dialog memerlukan setidaknya satu pilihan periode.                                                                   |
| Mengapa proses Reguler gagal pada periode TERBUKA?                                | Proses reguler memerlukan periode DITUTUP (`period_not_closed`). Tutup periode atau buat proses Khusus dengan alasan.                                                 |
| Mengapa saya tidak melihat **Persetujuan keuangan**?                              | Peran tidak memiliki `hris.payroll.finance.signoff`. Minta Analis Keuangan (`finance@example.com`) atau Admin Platform menyetujui proses DISETUJUI.                   |
| Mengapa saya tidak dapat memfinalkan proses yang disetujui?                       | Finalkan muncul hanya setelah persetujuan keuangan (`financeSignOffAt` terisi) dan hanya untuk aktor berbeda yang tidak memverifikasi/menyetujui atau membuat proses. |
| Mengapa saya tidak dapat menyetujui proses sendiri?                               | Pemisahan tugas melarang persetujuan/finalisasi pemohon (`SELF_APPROVAL_FORBIDDEN`). Gunakan akun penyetuju lain.                                                     |
| Mengapa dasbor bukan dasbor admin?                                                | Peran tidak memiliki `hris.identity.user.read`; `/dashboard` beralih ke tampilan profil pribadi.                                                                      |
| Mengapa `/me/payslips` terlarang?                                                 | Halaman memerlukan `hris.self.read` serta `payslip.read`; peran tidak memiliki `self.read`. Gunakan `/payroll/payslips`.                                              |
| Mengapa **Unduh dokumen** tidak ada di slip gaji?                                 | Memerlukan `hris.document.read`; gunakan **Tampilan cetak** (`/payslips/[id]`).                                                                                       |
| Mengapa saya dapat mengekspor Jumlah karyawan tetapi tidak Ringkasan gaji?        | Jumlah karyawan non-sensitif; Ringkasan gaji, Varians gaji, dan Distribusi rating kinerja sensitif dan memerlukan `hris.export`.                                      |
| Mengapa kolom Rating kosong pada Distribusi rating kinerja?                       | Peran tidak memiliki `hris.performance.cycle.read`; field disamarkan dan tercantum di peringatan penyamaran.                                                          |
| Mengapa saya tidak dapat membagikan tampilan tersimpan?                           | Berbagi memerlukan `hris.report.catalog.manage`; hanya visibilitas **Pribadi** yang tersedia.                                                                         |
| Mengapa halaman Persetujuan kosong padahal saya punya `hris.payroll.run.approve`? | `/approvals` hanya mencantumkan tugas cuti dan koreksi kehadiran; persetujuan proses penggajian terjadi di `/payroll/runs/[id]`.                                      |
| Mengapa periode tertutup menampilkan snapshot yang tidak dapat diubah?            | Penutupan menulis `PopulationSnapshot` imutabel; perubahan berikutnya memerlukan periode/proses baru atau penyesuaian.                                                |
| Mengapa percobaan pembayaran saya membiarkan proses FINAL?                        | Percobaan **Gagal** atau **Dikembalikan** dicatat tanpa memindahkan proses; hanya **Berhasil** yang menandainya DIBAYAR.                                              |
| Mengapa penyesuaian kedua untuk karyawan yang sama gagal?                         | Hanya satu penyesuaian MENUNGGU PERSETUJUAN/DISETUJUI per proses dan karyawan yang diizinkan (`ADJUSTMENT_ALREADY_EXISTS`).                                           |
| Di mana saya melihat peristiwa audit aksi penggajian saya?                        | Peran ini tidak dapat membuka `/admin/audit`; Auditor atau Admin Platform membaca jejak audit. Peristiwa di bab 16 tetap ditulis.                                     |

:::
