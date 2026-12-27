# Alur kerja keuangan {#finance-analyst-workflows}

Pekerjaan Analis Keuangan berada di ujung siklus penggajian dan dalam lingkaran
tinjauan pelaporan/audit. Bab ini menelusuri setiap alur langkah demi langkah,
dengan kontrol, konfirmasi, efek samping, dan kode galat persis seperti yang
ditampilkan aplikasi. Setiap aksi juga diperiksa ulang di server; UI hanya
menjelaskan apa yang akan ditegakkan server.

## Rutinitas tinjauan harian {#finance-analyst-daily}

1. Masuk sebagai `finance@example.com` dan tiba di `/dashboard`. Periksa empat
   kartu statistik (**Total pengguna**, **Pengguna aktif**, **Menunggu
   persetujuan**, **Peran**), grafik **Pengguna per peran** dan **Pertumbuhan
   pengguna (30 hari)**, serta tabel **Pengguna terbaru** (lima akun terakhir).
2. Buka **Penggajian → Periode & proses** (`/payroll`) untuk melihat periode dan
   proses perusahaan `STC`. Peran hanya melihat keadaan saat ini; tidak dapat
   membuat atau memindahkan proses.
3. Buka **Penggajian → Slip gaji** (`/payroll/payslips`) saat Petugas Penggajian
   telah memfinalkan proses. Nominal slip gaji terlihat dan tidak disamarkan
   bagi peran ini karena memegang `hris.salary.view`.
4. Buka **Laporan → Laporan** (`/reports`) dan jalankan pemeriksaan berkala:
   **Ringkasan gaji**, **Varians gaji**, **Jumlah karyawan**, **Distribusi
   rating kinerja**, **Tinjauan akses identitas**, dan **Peristiwa audit**.
5. Buka **Administrasi → Log audit** (`/admin/audit`) untuk meninjau aktivitas
   perusahaan, dan **Laporan → Ekspor** (`/exports`) untuk melacak pekerjaan
   ekspor Anda.
6. Tinjau **Notifikasi** untuk peringatan akun (tidak ada notifikasi hasil seed).

::: figure {#fig-fin-reports-annotated src="assets/screenshots/id/desktop/reports-annotated.annotated.webp" alt="Katalog Laporan beranotasi menampilkan empat kartu laporan dalam grup Karyawan, Penggajian dan Kinerja dengan kotak bernomor di sekitar Jumlah karyawan, Ringkasan gaji, Varians gaji dan Distribusi rating kinerja" caption="Entri katalog laporan yang terlihat oleh Analis Keuangan" width="100%"}
:::

## Persetujuan keuangan pada proses penggajian yang disetujui {#finance-analyst-signoff-workflow}

Persetujuan keuangan adalah langkah kontrol antara persetujuan penggajian dan
finalisasi. Analis Keuangan mencatatnya pada proses yang **disetujui**, lalu
Petugas Penggajian dapat memfinalkan proses tersebut (persetujuan dewan tetap
aktor berbeda menurut pemisahan tugas).

1. Dari `/payroll`, klik **Lihat proses** pada proses dengan lencana status
   **Disetujui**. Atau buka `/payroll/runs/[run-id]` langsung; penjaga halaman
   memerlukan `hris.payroll.run.read`.
2. Tinjau lima kartu ringkasan: **Status** (dengan petunjuk `Versi`),
   **Karyawan**, **Bruto**, **Bersih**, dan **Persetujuan keuangan** (tanda
   pisah sebelum ditandatangani). Nominal ditampilkan karena peran memegang
   `hris.salary.view`.
3. Tinjau tabel **Snapshot populasi** (Karyawan, Kelayakan, Waktu snapshot),
   tabel **Tinjauan karyawan** (Karyawan, Kelayakan, Komponen, Bruto,
   Potongan, Biaya pemberi kerja, Bersih), dan blok **Varians** (dibandingkan
   dengan proses final sebelumnya untuk perusahaan). Blok **Nilai bulanan**
   tidak dirender untuk peran ini, dan kartu **Penyesuaian** tidak ada.
4. Pada kartu **Kontrol alur kerja** (`Aksi dibatasi oleh izin, status proses,
dan pemisahan tugas.`), tombol **Persetujuan keuangan** hanya tampil bila
   status proses `APPROVED` dan `financeSignOffAt` kosong. Bila langkah siklus
   lain mencatat aktor yang sama, tombol dinonaktifkan dengan salah satu baris
   alasan: `Anda sudah melakukan langkah lain pada proses ini; pemisahan tugas
memblokir aksi ini.` atau `Aktor yang membuat proses ini tidak dapat
menyetujui atau memfinalkannya.`
5. Klik **Persetujuan keuangan** untuk membuka dialog konfirmasi berjudul
   **Catat persetujuan keuangan?** dengan deskripsi `Persetujuan keuangan
diperlukan sebelum finalisasi dan harus dilakukan aktor berbeda.` Konfirmasi
   dengan tombol aksi **Persetujuan keuangan**, atau **Batal**.
6. Saat berhasil, toast berbunyi `Persetujuan keuangan dicatat.` (bahasa
   Inggris `Finance sign-off recorded.`). Server:
   - memerlukan `hris.payroll.finance.signoff` dan aktor yang dapat menulis
     (bukan penyamaran baca saja);
   - memuat proses dalam cakupan perusahaan aktor dan memeriksa
     `expectedVersion`;
   - mengembalikan `CONFLICT_STATE` (`runId: run_not_approved`) bila status
     bukan `APPROVED` dan `CONFLICT_STATE` (`financeSignOffAt:
already_signed_off`) bila persetujuan sudah ada;
   - menolak aktor yang sama yang memverifikasi, menyetujui, atau memfinalkan
     proses dengan `SEPARATION_OF_DUTIES_VIOLATION`, dan aktor yang membuatnya
     dengan `SELF_APPROVAL_FORBIDDEN`;
   - mengisi `financeSignOffAt` dan `financeSignOffBy`, menaikkan `version`
     proses, dan menulis peristiwa audit `FINANCE_SIGN_OFF` pada `PayrollRun`
     dengan sebelum `{ status: "APPROVED", financeSignOffAt: null }` dan
     snapshot sesudah berisi `financeSignOffBy`, `financeSignOffAt`, serta
     `totalNet`, ditandai **sensitif**;
   - merevalidasi `/payroll`, `/payroll/runs/[id]`, `/payroll/adjustments`, dan
     `/payroll/payslips`.
7. Dialog menutup dan halaman dimuat ulang. Kartu **Persetujuan keuangan** kini
   menampilkan stempel waktu dalam zona waktu perusahaan (`Asia/Jakarta`),
   tombol **Persetujuan keuangan** hilang (status sudah ditandatangani), dan
   tombol **Finalkan** milik Petugas Penggajian tersedia bagi aktor berbeda.

::: callout {type="warning" title="Persetujuan tidak dapat dibatalkan dari UI"}
Tidak ada tombol urungkan untuk persetujuan keuangan. Bila proses yang salah
ditandatangani, proses harus ditangani lewat siklus penggajian oleh Petugas
Penggajian; Analis Keuangan tidak dapat memfinalkan, mengubah, atau membalik
proses dari peran ini.
:::

## Mencatat pembayaran dan percobaan gagal {#finance-analyst-payout-workflow}

Setelah finalisasi status proses `FINALIZED` dan slip gaji ada untuk karyawan
snapshot. Analis Keuangan mencatat percobaan pembayaran pada proses final
menggunakan `hris.payroll.paid`.

1. Buka proses final dari `/payroll` dengan **Lihat proses**, atau navigasi ke
   `/payroll/runs/[run-id]`.
2. Kartu **Kontrol alur kerja** kini menampilkan **Catat pembayaran** untuk
   proses `FINALIZED` (tombol terkait izin dan status proses saja).
3. Klik **Catat pembayaran**. Dialog berjudul **Catat pembayaran** menjelaskan:
   `Catat referensi pembayaran. Nominal dibayar harus sama dengan total bersih
proses.` Dialog berisi tiga field plus nilai tersembunyi:
   - **Nominal dibayar** — terisi default total bersih proses dari halaman
     (kosong bila bersih tidak dapat dilihat); string desimal maksimal dua
     desimal.
   - **Referensi pembayaran** — teks bebas, placeholder `Referensi transfer
bank`, wajib, maksimal 128 karakter.
   - **Status percobaan** — pilihan `Berhasil`, `Gagal`, dan `Dikembalikan`;
     default `Berhasil`.
   - Nilai tersembunyi `expectedVersion` dan `clientRequestId` melindungi kunci
     optimistis dan idempotensi.
4. Kirim dengan **Catat pembayaran** atau batal dengan **Batal**. Validasi
   klien memakai pesan penggajian `Kolom ini wajib diisi.`, `Masukkan nominal
valid dengan maksimal 2 desimal.`, dan `Nilai ini terlalu panjang.`
5. Perilaku server (`recordPayout`):
   - memerlukan `hris.payroll.paid` dan menolak penyamaran baca saja dengan
     `FORBIDDEN_SCOPE`;
   - memverifikasi proses milik perusahaan `STC`, memeriksa `expectedVersion`
     (`CONFLICT_STATE` `stale_version`) dan status `FINALIZED`
     (`CONFLICT_STATE` `run_not_finalized`);
   - membandingkan nominal dibayar dengan `run.totalNet`; selisih apa pun
     mengembalikan `AMOUNT_MISMATCH` (HTTP 422, field `paidAmount:
must_equal_total_net`, pesan `Nominal dibayar tidak sama dengan total
bersih proses.`);
   - pada **Berhasil**: mengubah proses menjadi `PAID` dengan `paidAt`,
     menaikkan versi, menandai setiap slip gaji dalam proses `PAID` dengan
     `paidAt`, membuat `PaymentAttempt` berstatus `SUCCEEDED`, mengantrekan
     event domain `payroll.payment.recorded`, dan menulis audit **sensitif**
     `PAYROLL_RUN_PAID` dengan referensi dan nominal pembayaran;
   - pada **Gagal** atau **Dikembalikan**: membiarkan proses `FINALIZED`,
     membuat `PaymentAttempt` dengan status tersebut, dan menulis audit
     **sensitif** `PAYROLL_PAYMENT_FAILED` (dengan field alasan bila dikirim;
     layar tidak mengirimnya);
   - merevalidasi halaman penggajian.
6. Saat berhasil, toast berbunyi `Pembayaran dicatat.` (bahasa Inggris `Payout
recorded.`), dialog menutup dan halaman dimuat ulang. Percobaan gagal
   mempertahankan dialog terbuka dengan galat tingkat formulir (alert `FORM`)
   agar operator dapat memperbaiki nominal atau referensi; proses tetap
   `FINALIZED` dan **Catat pembayaran** tetap tersedia.
7. Pembayaran untuk proses `PAID` tidak lagi ditawarkan karena status tidak lagi
   cocok dengan `FINALIZED`.

::: callout {type="danger" title="Nominal dibayar harus sama dengan total bersih proses"}
Server tidak pernah menerima pembayaran sebagian atau kelebihan. Masukkan total
bersih persis seperti yang tampil di proses; jika tidak, dialog mengembalikan
alert formulir merah `Nominal dibayar tidak sama dengan total bersih proses.`
dan tidak ada peristiwa audit yang ditulis.
:::

## Memfilter laporan, menyimpan, dan menerapkan tampilan {#finance-analyst-report-workflow}

Setiap halaman detail laporan (`/reports/[key]`) berbagi alur yang sama:
filter, tampilan tersimpan, dan tabel hasil.

1. Buka `/reports` dan klik **Buka laporan** pada salah satu dari enam kartu.
2. Di halaman laporan, isi input filter yang terdaftar (kartu **Filter**,
   deskripsi `Hanya filter yang didukung laporan ini yang dikirim ke kueri.`)
   lalu klik **Terapkan filter** (atau **Atur ulang** untuk menghapus). Filter
   dikirim lewat query string dan server memvalidasinya terhadap daftar izin
   laporan.
3. Baris status menampilkan `{count} baris` dan `Per {time}` dalam zona waktu
   perusahaan. Laporan lebar meluas secara horizontal dan tabel menggulir di
   dalam bingkainya.
4. Untuk menyimpan kombinasi filter, klik **Simpan tampilan** di header halaman.
   Dialog **Simpan tampilan** meminta **Nama tampilan** (wajib, 1–120 karakter,
   placeholder `mis. Staf Jakarta aktif`) dan **Visibilitas**. Karena peran tidak
   memegang `hris.report.catalog.manage`, pilihan Visibilitas hanya menawarkan
   **Pribadi** dan petunjuknya berbunyi `Membagikan tampilan memerlukan izin
pengelola katalog laporan.` Kirim dengan **Simpan tampilan**.
5. Saat berhasil toast berbunyi `Tampilan tersimpan dibuat.` Kartu **Tampilan
   tersimpan** mencantumkan tampilan dengan lencana **Pribadi** dan metadata
   `Diperbarui {time}`, plus tombol **Terapkan**, **Ubah**, dan **Hapus** milik
   pemilik.
6. Klik **Terapkan** (tautan `?view=<id>`) untuk menjalankan ulang laporan
   dengan filter tersimpan. Baris status menampilkan lencana `Diterapkan`
   berikut nama tampilan dan tombol **Hapus tampilan**. Filter URL menimpa
   filter tersimpan untuk kunci yang sama.
7. **Ubah** membuka **Ubah tampilan tersimpan** dengan field nama dan
   visibilitas yang sama serta **Simpan perubahan**; **Hapus** membuka konfirmasi
   **Hapus tampilan tersimpan?** (`Hapus "<name>"? Tindakan ini tidak dapat
dibatalkan.`) dengan **Hapus tampilan**. Toast berbunyi `Tampilan tersimpan
diperbarui.` dan `Tampilan tersimpan dihapus.`
8. Nama duplikat untuk pengguna dan laporan yang sama mengembalikan
   `REPORT_VIEW_CONFLICT` (`Tampilan tersimpan dengan nama ini sudah ada.`).
   Galat validasi filter muncul di alert berjudul **Filter tidak diterima**
   (lihat [Galat laporan dan tampilan tersimpan](#finance-analyst-report-errors)).

## Meminta, melacak, dan mengunduh ekspor {#finance-analyst-export-workflow}

Analis Keuangan hanya dapat meminta ekspor untuk laporan yang dapat dilihat
peran dan tidak ditandai sensitif (tanpa `hris.export`).

1. Buka `/exports` dan klik **Minta ekspor** di header (atau gunakan tombol
   **Ekspor** di halaman detail laporan, yang memilih laporan itu lebih dulu dan
   meneruskan filter saat ini).
2. Pada dialog **Minta ekspor** (`Pilih format. Pekerjaan berjalan di latar
belakang dan muncul di Ekspor.`):
   - di `/exports`, pilih **Laporan** dari select; untuk peran ini daftarnya
     berisi **Jumlah karyawan** dan **Tinjauan akses identitas** saja;
   - di halaman laporan field **Laporan** berupa teks tetap berisi judul laporan;
   - pilih **Format**: `CSV` atau `HTML` (default `CSV`);
   - kirim dengan **Minta ekspor** atau batal dengan **Batal**.
3. Saat berhasil toast berbunyi `Ekspor diminta. Pantau kemajuan di Ekspor.`
   Server `requestExport` memerlukan `hris.report.export`, izin lihat laporan,
   dan `hris.export` bila laporan sensitif atau `exportPermission`-nya
   `hris.export`; memvalidasi filter; `requestExport` hanya menerima `CSV`/`HTML`
   (`EXPORT_FORMAT_UNSUPPORTED` selain itu); mengantrekan `ReportExportJob`
   berstatus `QUEUED`; dan menulis peristiwa audit `EXPORT_REQUESTED` (filter
   `q` disunting menjadi `[REDACTED]` pada ringkasan audit).
4. `/exports` mencantumkan pekerjaan dengan kolom **Laporan** (judul plus kunci
   laporan), **Format**, **Status**, **Baris**, **Diminta**, **Kedaluwarsa**, dan
   **Aksi**. Lencana status dipetakan ke **Dalam antrean**, **Berjalan**,
   **Siap**, **Gagal**, dan **Kedaluwarsa**; pekerjaan gagal juga mencetak teks
   galat yang dipetakan. Paginasi memakai `50` pekerjaan per halaman dengan
   **Pekerjaan lebih baru** dan **Pekerjaan lebih lama**.
5. Saat pekerjaan **Siap**, klik **Unduh**. Tombol memanggil
   `createExportDownloadTokenAction`, yang menerbitkan URL token bertanda tangan
   berlaku 300 detik (`/api/v1/files/<token>`), lalu mengunduh artefak tanpa
   cookie sesi. Saat berhasil toast berbunyi `Unduhan dimulai.`
6. Galat unduhan muncul sebagai kode yang dipetakan: `Artefak ekspor sudah
kedaluwarsa.` (`EXPORT_EXPIRED` / `URL_EXPIRED`), `Artefak ekspor belum
siap.` (`EXPORT_NOT_READY` / `NOT_FOUND`), atau `Hanya ekspor CSV dan HTML
yang didukung.` (`EXPORT_FORMAT_UNSUPPORTED`). Artefak kedaluwarsa setelah
   periode retensi (default 24 jam, dapat dikonfigurasi lewat `DOCUMENTS` /
   `export_retention_hours`); pekerjaan siap yang kedaluwarsa menampilkan
   lencana **Kedaluwarsa** dan tombol Unduh nonaktif dengan judul `Artefak
ekspor ini sudah kedaluwarsa.`
7. Karena peran memegang `hris.audit.read`, `/exports` mencantumkan pekerjaan
   yang diminta pengguna dalam cakupan perusahaan serta milik aktor, sesuai
   visibilitas audit dalam cakupan perusahaan.

::: figure {#fig-fin-summary-annotated src="assets/screenshots/id/desktop/report-payroll-summary-annotated.annotated.webp" alt="Halaman Ringkasan gaji beranotasi dengan kotak bernomor di sekitar tautan Kembali ke laporan, tombol Simpan tampilan, tombol Ekspor nonaktif, kartu Filter, kartu Tampilan tersimpan dan keadaan hasil kosong" caption="Kontrol detail laporan, filter, tampilan tersimpan dan keadaan hasil kosong" width="100%"}
:::

::: figure {#fig-fin-exports-annotated src="assets/screenshots/id/desktop/exports-annotated.annotated.webp" alt="Halaman Ekspor beranotasi dengan kotak bernomor di sekitar sidebar, tombol Minta ekspor dan keadaan pekerjaan ekspor kosong dengan tombol Jelajahi laporan" caption="Halaman Ekspor: kontrol permintaan dan daftar pekerjaan kosong" width="100%"}
:::

## Meninjau jejak audit {#finance-analyst-audit-workflow}

1. Buka **Administrasi → Log audit** (`/admin/audit`). Halaman menjelaskan
   `Rekaman audit bersifat append-only dan tidak dapat diubah atau dihapus.`
2. Filter berdasarkan **Pelaku** (select pengguna tenant bila
   `hris.identity.user.read` dipegang), **Aksi** (placeholder
   `mis. IDENTITY_USER_CREATED`), **Tipe entitas** (placeholder `mis. User`),
   **ID entitas** (placeholder `ID rekaman`), **Dari**, dan **Sampai** tanggal.
   Klik **Terapkan filter** atau **Hapus**.
3. Hasil dibatasi cakupan perusahaan (`companyId` dalam id perusahaan yang
   terselesaikan) dan dipaginasi `50` per halaman. Kolom tabel adalah **Waktu**,
   **Pelaku**, **Aksi**, **Entitas**, dan **Detail**. Tombol **Tampilkan detail**
   membuka baris untuk menunjukkan **Alasan**, **ID permintaan**, **Alamat IP**,
   **Sensitif** (`Ya`/`Tidak`), serta snapshot JSON **Sebelum** dan **Sesudah**
   (atau `Tidak ada snapshot`).
4. Log audit kosong pada basis hasil seed. Peristiwa dalam cakupan perusahaan
   dari peran lain dan dari persetujuan keuangan, pembayaran, serta tampilan
   detail slip gaji Anda muncul di sini; permintaan ekspor Anda menulis
   `EXPORT_REQUESTED` dengan `company_id = NULL`, sehingga tidak muncul di log
   audit bercakupan perusahaan ini. Kursor paginasi kedaluwarsa menampilkan
   alert `Kursor halaman kedaluwarsa; menampilkan halaman pertama.`
5. Data audit yang sama tersedia sebagai laporan **Peristiwa audit** dengan
   filter ID pengguna aktor, nama aktor, aksi, tipe entitas, nama entitas, ID
   entitas, rentang tanggal, dan batas (hasil tetap dalam cakupan perusahaan).

## Apa yang terjadi di balik layar {#finance-analyst-behind-the-scenes}

::: table {#tbl-fin-side-effects caption="Efek samping mutasi Analis Keuangan"}

| Aksi pengguna                   | Izin                                   | Baris dan keadaan                                                                                               | Peristiwa audit (sensitivitas)                                                                                                  | Event atau notifikasi                                                         |
| ------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Persetujuan keuangan            | `hris.payroll.finance.signoff`         | `PayrollRun.financeSignOffAt/By` diisi, `version` dinaikkan                                                     | `FINANCE_SIGN_OFF` pada `PayrollRun` (sensitif)                                                                                 | Tidak ada                                                                     |
| Pembayaran — Berhasil           | `hris.payroll.paid`                    | Proses `PAID` dengan `paidAt`, slip gaji `PAID`, `PaymentAttempt` `SUCCEEDED`, versi dinaikkan                  | `PAYROLL_RUN_PAID` pada `PayrollRun` (sensitif)                                                                                 | Event `payroll.payment.recorded`                                              |
| Pembayaran — Gagal/Dikembalikan | `hris.payroll.paid`                    | Proses tetap `FINALIZED`, `PaymentAttempt` dibuat dengan status tersebut                                        | `PAYROLL_PAYMENT_FAILED` pada `PayrollRun` (sensitif)                                                                           | Tidak ada                                                                     |
| Minta ekspor                    | `hris.report.export`                   | `ReportExportJob` `QUEUED` (idempoten per `client_request_id`), merevalidasi `/exports` dan halaman laporan     | `EXPORT_REQUESTED` dengan ringkasan filter `q` disunting (`company_id` NULL; tidak tampil di layar audit bercakupan perusahaan) | Pemrosesan latar menetapkan `RUNNING`/`DONE`/`FAILED` dan kedaluwarsa artefak |
| Unduh ekspor                    | `hris.report.export` (diperiksa ulang) | URL token bertanda tangan berlaku 300 detik; pekerjaan dan cakupan perusahaan diperiksa ulang                   | Entri audit ditulis oleh pipeline ekspor                                                                                        | Tidak ada                                                                     |
| Buat/ubah/hapus tampilan        | `hris.report.view`                     | Baris tampilan tersimpan pribadi untuk aktor dan laporan; nama duplikat ditolak                                 | Jejak audit mutasi pelaporan                                                                                                    | Tidak ada                                                                     |
| Muat ulang pengguna             | `hris.identity.user.read`              | Hanya merevalidasi `/admin/users`                                                                               | Tidak ada                                                                                                                       | Tidak ada                                                                     |
| Ubah profil                     | sesi                                   | Memperbarui nama, email, telepon, jabatan pengguna; ubah email menghapus verifikasi dan memicu email verifikasi | —                                                                                                                               | Email verifikasi saat email berubah                                           |

:::

Semua mutasi keuangan menerima `client_request_id` (atau kunci idempotensi) dan
ditulis lewat pembungkus mutasi pelaporan/penggajian sehingga percobaan ulang
dengan kunci sama tidak menggandakan pekerjaan. Percobaan ulang dengan data
berbeda di bawah kunci sama mengembalikan `IDEMPOTENCY_CONFLICT` (`Permintaan
ini diulang dengan data berbeda. Muat ulang lalu coba lagi.`). Saat proses
sedang ditandatangani atau dibayar, pemeriksaan versi optimistis mengembalikan
`CONFLICT_STATE` (`Perubahan ini bertentangan dengan status saat ini. Muat ulang
lalu coba lagi.`) bila permintaan lain mengubah proses lebih dulu.

## Serah terima dan notifikasi {#finance-analyst-handoffs}

- **Petugas Penggajian → Analis Keuangan:** Petugas Penggajian memverifikasi
  dan menyetujui proses (aktor berbeda), lalu Analis Keuangan menandatanganinya
  dan Petugas Penggajian memfinalkan. Finalisasi menandai slip gaji `GENERATED`
  dan mengirim template dalam aplikasi `payroll.payslip_available` ke pengguna
  aktif yang email pribadinya cocok dengan karyawan snapshot; Analis Keuangan
  tidak menerima notifikasi otomatis untuk serah terima ini pada konfigurasi
  hasil seed.
- **Analis Keuangan → Petugas Penggajian:** event pembayaran berhasil
  `payroll.payment.recorded` diantrekan untuk konsumen hilir, dan proses menjadi
  `PAID`. Percobaan gagal atau dikembalikan membiarkan proses `FINALIZED` agar
  pembayaran dapat dicoba ulang.
- **Notifikasi Analis Keuangan:** `/notifications` hanya menampilkan pesan yang
  dialamatkan ke aktor. Tidak ada template notifikasi yang menargetkan peran
  Analis Keuangan secara khusus; akun hasil seed memiliki nol notifikasi.
- **Batas alur persetujuan:** definisi alur `PAYROLL_ADJUSTMENT` hasil seed
  mencantumkan langkah persetujuan keuangan `HRIS-ROLE-009` setelah pemilik
  penggajian, tetapi Analis Keuangan tidak memegang token izin persetujuan, jadi
  halaman `/approvals` dialihkan ke `/403` dan peran tidak dapat bertindak atas
  tugas persetujuan dari UI. Pembuatan penyesuaian pasca-final sendiri milik
  Petugas Penggajian (`hris.payroll.adjust`).
