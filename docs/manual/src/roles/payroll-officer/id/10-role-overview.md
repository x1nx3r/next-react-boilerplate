# Sekilas peran Petugas Payroll {#payroll-officer-overview}

**Petugas Payroll** adalah operator penggajian perusahaan di STC HRIS. Peran ini
memegang peran sistem `HRIS-ROLE-004` (_Payroll_) dengan cakupan akses bawaan
`COMPANY`, sehingga dapat membuka dan menutup periode penggajian, membuat dan
menjalankan penggajian, memverifikasi dan menyetujui proses, memfinalkan dan
mencatat pembayaran di perusahaannya, membuat dan membaca slip gaji, membuat
penyesuaian pasca-final, menjalankan laporan sesuai cakupan, dan meminta satu
ekspor non-sensitif yang tersedia. Panduan ini mendokumentasikan setiap layar,
aksi, token izin, dan batasan untuk peran tersebut pada versi basis `W9.0`.

## Siapa peran ini {#payroll-officer-who}

Petugas Payroll menyiapkan penggajian bulanan untuk perusahaan `STC`: membuka
periode bulanan, menutupnya untuk mengambil snapshot populasi yang memenuhi
syarat, membuat proses, menghitung dan meninjau hasilnya, memverifikasinya,
menyetujuinya, menunggu persetujuan keuangan yang terpisah, memfinalkannya
untuk membuat slip gaji, lalu mencatat pembayaran. Setelah final, peran ini
dapat mengirim penyesuaian pasca-final dan membaca slip gaji, laporan, serta
ekspor yang dihasilkan. Dalam demo hasil seed, peran ini memegang **21 token
izin dari 100 token terdaftar** dan terikat pada satu perusahaan (`STC`) di
tenant `STC`.

::: table {#tbl-po-facts caption="Fakta peran Petugas Payroll"}

| Fakta              | Nilai                                                  |
| ------------------ | ------------------------------------------------------ |
| Id peran           | `payroll-officer` (slice panduan W9.4)                 |
| Kode peran         | `HRIS-ROLE-004` — Payroll                              |
| Jenis akun         | `PAYROLL`                                              |
| Akun demo          | `payroll@example.com` / kata sandi `password`          |
| Nama tampilan demo | Payroll Officer                                        |
| Jabatan demo       | Payroll Specialist                                     |
| Karyawan tertaut   | `STC-00004` (record karyawan hasil seed)               |
| Tenant asal        | `STC`                                                  |
| Cakupan perusahaan | `STC` (`COMPANY`, efektif 1 Januari 2024, tanpa akhir) |
| Token izin         | 21 dari 100 token terdaftar                            |
| Versi basis        | `W9.0`                                                 |

:::

## Akun demo dan cakupan {#payroll-officer-demo}

Masuk dengan `payroll@example.com` dan kata sandi `password`. Jika berhasil,
aplikasi membuka `/dashboard`. Akun berstatus **aktif** dan memegang cakupan
akses `COMPANY` yang diberikan pada 1 Januari 2024 tanpa tanggal akhir. Akun
yang sama tampil sebagai `STC-00004 — Payroll Officer` pada label karyawan
penggajian dan memiliki record kompensasi hasil seed sebesar gaji pokok
`7,500,000` IDR ditambah tunjangan `transport: 500000` di perusahaan `STC`
(mata uang `IDR`, zona waktu `Asia/Jakarta`).

::: callout {type="note" title="Hanya data demo hasil seed"}
Setiap nama, email, perusahaan, kode, dan nilai dalam panduan ini berasal dari
`prisma/seed.ts`. Seed membuat satu grup (`STC Group`), tiga tenant (`STC`,
`TCN`, `TCL`), satu perusahaan per tenant, dua belas pengguna demo, dua belas
karyawan `STC-00001` sampai `STC-00012`, lima unit organisasi, lima posisi,
komponen gaji (`BASIC`, `ALLOWANCE_TRANSPORT`, `DEDUCTION_PPH21`,
`DEDUCTION_BPJS_KES`, `DEDUCTION_BPJS_JHT`, `DEDUCTION_BPJS_JP`,
`EMPLOYER_BPJS_KES`, `EMPLOYER_BPJS_JHT`, `EMPLOYER_BPJS_JP`), konfigurasi
penggajian hasil seed, dan **tidak ada periode, proses, slip gaji, penyesuaian,
ekspor, atau notifikasi penggajian**. Layar yang bergantung pada record tersebut
karena itu terbuka dalam status kosong sampai Anda membuat record di lingkungan
demo.

:::

## Cakupan panduan ini {#payroll-officer-what-it-covers}

- Akun demo hasil seed, `HRIS-ROLE-004`, cakupan `COMPANY`, dan setiap rute yang terjangkau.
- 21 token izin yang dipegang, 13 server action yang terjangkau, dan aksi
  layanan mandiri yang hanya membutuhkan sesi.
- Navigasi, matriks izin, layar per kolom, dan statusnya.
- Siklus proses penggajian dari buka periode sampai pembayaran dan penyesuaian
  pasca-final.
- Daftar, detail, tampilan cetak, dan aturan penyamaran slip gaji.
- Katalog laporan, tampilan tersimpan, ekspor yang diizinkan, dan aturan unduh.
- Notifikasi, batas persetujuan, pengaturan layanan mandiri, FAQ, glosarium,
  dan indeks.
  Baca [Masuk ke aplikasi](#login), [Navigasi dan model izin](#navigation-and-permissions),
  [Kesalahan umum](#common-errors), dan [Glosarium](#glossary) bersama bab peran.

## Yang dapat dilakukan Petugas Payroll {#payroll-officer-can}

Peran ini menggabungkan operasi penggajian perusahaan dengan pelaporan sesuai
cakupan. Setiap kemampuan di bawah dibatasi token izin yang dipegang peran; bab
[Halaman, navigasi, dan aksi yang dapat dijangkau](#payroll-officer-pages)
mencantumkan setiap rute, aksi, dan token.

::: table {#tbl-po-capabilities caption="Area kemampuan Petugas Payroll"}

| Area                           | Yang dilakukan peran                                                                                                 | Layar atau aksi utama                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Periode penggajian             | Membuka periode bulanan per perusahaan; menutupnya untuk snapshot populasi dan mengunci periode                      | `/payroll`, `openPeriodAction`, `closePeriodAction`                                     |
| Proses penggajian              | Membuat draf reguler atau khusus, menghitung ke tinjauan, membaca item, varians, dan nilai bulanan                   | `/payroll`, `/payroll/runs/[id]`, `createRunAction`, `calculateRunAction`               |
| Tinjauan dan persetujuan       | Memverifikasi proses tinjauan, menyetujui proses terverifikasi, memfinalkan setelah persetujuan keuangan             | `/payroll/runs/[id]`, `verifyRunAction`, `approveRunAction`, `finalizeRunAction`        |
| Pembayaran                     | Mencatat referensi pembayaran bank dan nominal dibayar untuk proses final                                            | `/payroll/runs/[id]`, `recordPayoutAction`                                              |
| Slip gaji                      | Mendaftar slip gaji perusahaan, membuka detail, membuka tampilan cetak; nominal tidak disamarkan                     | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                         |
| Penyesuaian pasca-final        | Mengirim penyesuaian pendapatan atau potongan untuk proses final atau dibayar dan melacak alur kerjanya              | `/payroll/adjustments`, `createAdjustmentAction`                                        |
| Laporan dan tampilan tersimpan | Membaca empat laporan sesuai cakupan, memfilter, menyimpan tampilan pribadi, mengubah dan menghapus tampilan sendiri | `/reports`, `/reports/[key]`, aksi baris `/reports/[key]`                               |
| Ekspor                         | Meminta dan mengunduh ekspor Jumlah karyawan yang non-sensitif (CSV atau HTML)                                       | `/exports`, `requestExportAction`, aksi unduh ekspor                                    |
| Notifikasi                     | Membaca notifikasi dalam aplikasi milik sendiri, menandai satu atau semua terbaca                                    | `/notifications`                                                                        |
| Batas persetujuan              | Layar Persetujuan terbuka karena `hris.payroll.run.approve`, tetapi hanya menampilkan tugas cuti/koreksi             | `/approvals`                                                                            |
| Layanan mandiri dan keamanan   | Memperbarui profil, kata sandi, tampilan/bahasa/tema, dan autentikasi dua faktor                                     | `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security` |
| Akses API penggajian           | Membaca dan menulis periode, proses, penyesuaian, slip gaji, komponen, kompensasi, nilai bulanan, dan laporan        | `/api/v1/payroll/*`, `/api/v1/reports/*`, `/api/v1/exports/*`                           |

:::

## Yang tidak dapat dilakukan Petugas Payroll {#payroll-officer-cannot}

Izin, cakupan perusahaan, dan pemisahan tugas tetap menegakkan invarian untuk
peran ini. Tindakan berikut ditolak atau disembunyikan untuk `HRIS-ROLE-004`:

::: table {#tbl-po-cannot caption="Tindakan yang tidak dapat dilakukan Petugas Payroll"}

| Tidak dapat melakukan                                                                                             | Alasan, penjaga, atau kode kesalahan                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mencatat persetujuan keuangan                                                                                     | Token `hris.payroll.finance.signoff` tidak dipegang; `financeSignOffAction` tidak tersedia                                                                 |
| Memfinalkan proses sebelum persetujuan keuangan                                                                   | Langkah disembunyikan sampai `financeSignOffAt` terisi; server mengembalikan `FINANCE_APPROVAL_REQUIRED`                                                   |
| Menyetujui atau memfinalkan proses yang dibuat akun yang sama                                                     | `SELF_APPROVAL_FORBIDDEN` (403); UI menonaktifkan langkah beserta alasannya                                                                                |
| Melakukan dua langkah siklus yang bertentangan pada satu proses                                                   | `SEPARATION_OF_DUTIES_VIOLATION` (422); UI menonaktifkan langkah beserta alasannya                                                                         |
| Membuka `/me/payslips`                                                                                            | Halaman juga memerlukan `hris.self.read`, yang tidak dipegang, sehingga mengalihkan ke `/403`                                                              |
| Melihat grup sidebar **Me**, **People**, **Hiring**, **Performance**, atau **Administration**                     | Peran tidak memiliki token baca/kelola yang dibutuhkan grup tersebut                                                                                       |
| Membuka `/people`, `/organization`, `/attendance`, `/me/*`, `/admin/*`                                            | Tidak memiliki `hris.employee.read`, `hris.org.read`, `hris.attendance.read`, `hris.self.read`, `hris.leave.read`, `hris.audit.read`, atau token identitas |
| Memutuskan persetujuan cuti atau kehadiran, atau membuka `/approvals/[id]`                                        | Tidak memiliki `hris.leave.approve` dan `hris.attendance.correction.approve`                                                                               |
| Mengekspor laporan sensitif (Ringkasan gaji, Varians gaji, Distribusi rating kinerja, atau laporan sensitif lain) | Memerlukan `hris.export`; tombol Ekspor dinonaktifkan dengan `requiresSensitivePermission`                                                                 |
| Membagikan tampilan tersimpan                                                                                     | Berbagi memerlukan `hris.report.catalog.manage`; hanya visibilitas **Pribadi** yang tersedia                                                               |
| Mengunduh dokumen slip gaji yang dibuat                                                                           | Tombol unduh memerlukan `hris.document.read`; gunakan tampilan cetak                                                                                       |
| Membuka laporan katalog di luar empat laporan yang terlihat                                                       | Setiap definisi memerlukan izin lain seperti `hris.employee.read` atau `hris.audit.read`                                                                   |
| Mengelola pengguna, peran, cakupan akses, audit, organisasi, master, konfigurasi, atau alur kerja                 | Token identitas, konfigurasi, dan alur kerja tidak dipegang                                                                                                |
| Mengubah komponen gaji atau kompensasi dari layar                                                                 | Tidak ada layar khusus; token yang dipegang membatasi perintah `/api/v1/payroll/*` saja                                                                    |
| Membaca kolom statutori tanpa samaran di laporan                                                                  | Satu-satunya laporan dengan kolom NIK/NPWP/BPJS/bank (`employee.directory`) tidak dapat dilihat                                                            |
| Menulis saat menyamar dalam mode baca saja                                                                        | `assertPayrollWritable` menolak mutasi dengan `FORBIDDEN_SCOPE`                                                                                            |

:::

## Cakupan, tenancy, dan batasan {#payroll-officer-scope}

Izin menentukan _apa_ yang boleh dilakukan aksi; cakupan akses menentukan
_record mana_ yang boleh disentuh. Cakupan `COMPANY` menyelesaikan daftar
perusahaan aktor menjadi perusahaan `STC` di tenant `STC`, sehingga setiap
daftar penggajian, pencarian label, laporan, dan ekspor difilter ke perusahaan
tersebut.

::: table {#tbl-po-scope caption="Cara cakupan COMPANY diselesaikan untuk payroll@example.com"}

| Dimensi                       | Penyelesaian                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| Tenant asal                   | `STC`                                                                                      |
| Perusahaan terselesaikan      | Hanya `STC` (id perusahaan `STC`, mata uang `IDR`, zona waktu `Asia/Jakarta`)              |
| Periode dan proses penggajian | Perusahaan `STC`; perusahaan lain di tenant berada di luar cakupan                         |
| Slip gaji dan penyesuaian     | Proses yang perusahaannya `STC`; slip gaji perusahaan lain mengembalikan `FORBIDDEN_SCOPE` |
| Label karyawan                | Karyawan di tenant `STC` yang dirujuk record dalam cakupan                                 |
| Laporan                       | Hanya empat definisi terlihat; baris dibatasi ke perusahaan `STC`                          |
| Ekspor                        | Pekerjaan ekspor yang diminta aktor; hanya Jumlah karyawan yang dapat diminta              |
| Jejak audit                   | Tidak ada layar `/admin/audit`; peran tidak dapat membaca peristiwa audit                  |

:::

::: callout {type="warning" title="Peran ini bukan penyetuju keuangan"}
`HRIS-ROLE-004` dapat membuat, menghitung, memverifikasi, menyetujui, dan
memfinalkan proses penggajian, tetapi tidak dapat mencatat persetujuan keuangan
terpisah dan tidak dapat memfinalkan sampai aktor keuangan (misalnya Analis
Keuangan hasil seed `finance@example.com` atau Admin Platform) menyetujui
proses yang sudah disetujui. Rencanakan serah terima di
[Alur kerja harian](#payroll-officer-workflows).

:::

## Sebelum mulai {#payroll-officer-before-start}

1. Baca [Masuk ke aplikasi](#login) dan masuk sebagai `payroll@example.com`.
2. Pahami [Navigasi dan model izin](#navigation-and-permissions) untuk model
   izin dan cakupan.
3. Biarkan [Kesalahan umum](#common-errors) terbuka saat mempelajari layar;
   kasus khusus peran ada di
   [Pemecahan masalah Petugas Payroll](#payroll-officer-troubleshooting).
4. Gunakan [Glosarium](#glossary) bersama dan glosarium peran di
   [Glosarium Petugas Payroll](#payroll-officer-glossary).
5. Ingat bahwa basis hasil seed tidak memiliki periode, proses, slip gaji,
   penyesuaian, ekspor, atau notifikasi; mulailah dari panduan status kosong di
   [Referensi layar](#payroll-officer-screens).
