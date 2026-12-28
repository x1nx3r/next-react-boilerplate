# Sekilas peran Analis Keuangan {#finance-analyst-overview}

**Analis Keuangan** adalah pengendali keuangan dan pencatat pembayaran STC
HRIS. Peran ini memegang peran sistem `HRIS-ROLE-009` (_Finance_, dengan
deskripsi "financial verification and payout") dan cakupan akses bawaan
`COMPANY`. Pada demo hasil seed, peran ini dapat membaca periode dan proses
penggajian, mencatat **persetujuan keuangan** terpisah pada proses yang sudah
disetujui, mencatat pembayaran proses yang sudah final, membaca slip gaji
perusahaan tanpa penyamaran, menjalankan dan menyimpan laporan sesuai cakupan,
meminta dan mengunduh ekspor yang diizinkan, serta membaca jejak audit,
direktori pengguna, dan pemetaan izin peran dalam cakupan perusahaan. Panduan
ini mendokumentasikan setiap layar, tindakan, token izin, dan batas peran pada
versi basis `W9.0`.

## Siapa peran ini {#finance-analyst-who}

Analis Keuangan menutup siklus penggajian. Proses penggajian bergerak dari
draf ke tinjauan ke terverifikasi ke disetujui di bawah Petugas Penggajian;
Analis Keuangan kemudian mencatat **persetujuan keuangan** pada proses yang
disetujui agar proses dapat difinalkan, lalu mencatat **pembayaran** (referensi
pembayaran, nominal dibayar, dan status percobaan) pada proses yang sudah
final. Selain itu peran ini meninjau laporan penggajian, jumlah karyawan,
kinerja, identitas, dan audit; membaca log audit dalam cakupan perusahaan; dan
memeriksa konfigurasi pengguna serta peran tanpa dapat mengubahnya. Pada demo
hasil seed, peran ini memegang **12 token izin dari 100 token terdaftar** dan
terikat pada perusahaan `STC` di tenant `STC`.

::: table {#tbl-fin-facts caption="Fakta peran Analis Keuangan"}

| Fakta              | Nilai                                                  |
| ------------------ | ------------------------------------------------------ |
| Id peran           | `finance-analyst` (slice panduan W9.9)                 |
| Kode peran         | `HRIS-ROLE-009` — Finance                              |
| Deskripsi peran    | financial verification and payout                      |
| Tipe akun          | `FINANCE`                                              |
| Akun demo          | `finance@example.com` / kata sandi `password`          |
| Nama tampilan demo | Finance Analyst                                        |
| Jabatan demo       | Finance Analyst                                        |
| Karyawan tertaut   | `STC-00009` (data karyawan hasil seed)                 |
| Tenant asal        | `STC`                                                  |
| Cakupan perusahaan | `STC` (`COMPANY`, berlaku 1 Januari 2024, tanpa akhir) |
| Token izin         | 12 dari 100 token terdaftar                            |
| Versi basis        | `W9.0`                                                 |

:::

## Akun demo dan cakupan {#finance-analyst-demo}

Masuk dengan `finance@example.com` dan kata sandi `password`. Setelah berhasil,
aplikasi membuka `/dashboard`. Akun berstatus **aktif**, autentikasi dua faktor
nonaktif, memegang cakupan akses `COMPANY` yang diberikan pada 1 Januari 2024
tanpa tanggal berakhir, dan memiliki penetapan peran `HRIS-ROLE-009` yang
berlaku sejak tanggal yang sama. Akun yang sama tampil sebagai
`STC-00009 — Finance Analyst` pada label karyawan penggajian dan memiliki data
karyawan `STC-00009` di perusahaan `STC` (mata uang `IDR`, zona waktu
`Asia/Jakarta`).

::: callout {type="note" title="Hanya data demo hasil seed"}
Semua nama, email, perusahaan, kode, dan nilai dalam panduan ini berasal dari
`prisma/seed.ts`. Seed membuat satu grup (`STC Group`), tiga tenant (`STC`,
`TCN`, `TCL`) dengan satu perusahaan masing-masing (`STC`, `TCN`, `TCL`, semua
`IDR` / `Asia/Jakarta`), dua belas pengguna demo, dua belas karyawan `STC-00001`
sampai `STC-00012`, lima unit organisasi, 100 izin, 12 peran, dan basis
operasional kosong: **tidak ada periode penggajian, proses, slip gaji,
penyesuaian, peristiwa audit, notifikasi, pekerjaan ekspor, atau tampilan
tersimpan**. Layar yang bergantung pada data tersebut tampil dalam keadaan
kosong sampai data dibuat oleh peran lain atau klien API.
:::

## Cakupan panduan ini {#finance-analyst-what-it-covers}

- Akun demo hasil seed, `HRIS-ROLE-009`, cakupan `COMPANY`, dan setiap rute yang dapat dijangkau.
- 12 token izin yang dipegang, 13 item navigasi yang terlihat, 19 halaman yang
  dapat dijangkau, dan 7 server action berizin yang dilaporkan matriks cakupan,
  ditambah aksi khusus sesi yang dipakai layar.
- Peta navigasi, matriks izin, layar field demi field beserta keadaannya.
- Alur persetujuan keuangan dan pembayaran, termasuk pemisahan tugas,
  validasi nominal, serta efek samping audit/event.
- Katalog laporan (enam laporan terlihat), filter, kolom, tampilan tersimpan,
  kelayakan ekspor, token unduhan, dan aturan penyamaran.
- Log audit, direktori pengguna, pemetaan izin peran, dan laporan tinjauan akses identitas.
- Notifikasi, pengaturan mandiri, FAQ, glosarium, dan indeks.
  Baca [Masuk ke aplikasi](#login), [Navigasi dan model izin](#navigation-and-permissions),
  [Kesalahan umum](#common-errors) dan [Glosarium](#glossary) bersama bab peran.

## Yang dapat dilakukan Analis Keuangan {#finance-analyst-can}

Setiap kemampuan di bawah dibatasi token izin yang dipegang peran; bab
[Halaman, navigasi, dan tindakan yang dapat dijangkau](#finance-analyst-pages)
mendaftar setiap rute, aksi, dan token. Bab
[Referensi layar](#finance-analyst-screens) menjelaskan setiap layar field demi
field, dan bab [Laporan, tampilan tersimpan, dan ekspor](#finance-analyst-reporting)
membahas permukaan pelaporan.

::: table {#tbl-fin-capabilities caption="Area kemampuan Analis Keuangan"}

| Area                           | Yang dilakukan peran                                                                                                                   | Layar atau aksi utama                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Dasbor                         | Membaca total pengguna, jumlah aktif/menunggu, jumlah peran, grafik distribusi peran, grafik pertumbuhan 30 hari, dan pengguna terbaru | `/dashboard`                                                                                            |
| Baca penggajian                | Mendaftar periode dan proses perusahaan; membuka detail proses dengan populasi, tinjauan, varians, dan kontrol alur kerja              | `/payroll`, `/payroll/runs/[id]`                                                                        |
| Persetujuan keuangan           | Mencatat persetujuan keuangan pada proses `APPROVED` yang belum ditandatangani                                                         | `/payroll/runs/[id]`, `financeSignOffAction`                                                            |
| Pencatatan pembayaran          | Mencatat percobaan pembayaran `SUCCEEDED`, `FAILED`, atau `RETURNED` pada proses `FINALIZED`                                           | `/payroll/runs/[id]`, `recordPayoutAction`                                                              |
| Slip gaji                      | Mendaftar slip gaji perusahaan tanpa penyamaran, membuka detail dan tampilan cetak                                                     | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                         |
| Laporan dan tampilan tersimpan | Membaca enam laporan sesuai cakupan, memfilter, menyimpan tampilan pribadi, mengubah dan menghapus tampilan miliknya                   | `/reports`, `/reports/[key]`, `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction` |
| Ekspor                         | Meminta ekspor CSV atau HTML untuk dua laporan non-sensitif, melacak dan mengunduh pekerjaan perusahaan                                | `/exports`, `/reports/employee.headcount`, `/reports/identity.access_review`, `requestExportAction`     |
| Log audit                      | Membaca jejak audit append-only dalam cakupan perusahaan dan memfilternya                                                              | `/admin/audit`                                                                                          |
| Pengguna dan peran (baca)      | Membaca pengguna tenant dan kode karyawan tersamarkan; membaca peran dan pemetaan izin per modul                                       | `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `refreshIdentityUsersAction`                       |
| Notifikasi                     | Membaca notifikasi dalam aplikasi miliknya, memfilter belum dibaca, menandai satu atau semua sudah dibaca                              | `/notifications`                                                                                        |
| Layanan mandiri dan keamanan   | Memperbarui profil, kata sandi, tampilan/bahasa/tema, dan autentikasi dua faktor                                                       | `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`                 |

:::

## Yang tidak dapat dilakukan Analis Keuangan {#finance-analyst-cannot}

Izin, cakupan perusahaan, dan pemisahan tugas menegakkan batas berikut. Setiap
baris ditolak oleh penjaga, disembunyikan UI, atau tidak ada dalam daftar token
peran.

::: table {#tbl-fin-cannot caption="Tindakan yang tidak dapat dilakukan Analis Keuangan"}

| Tidak dapat melakukan                                                                                  | Alasan, penjaga, atau kode galat                                                                                                                        |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Membuka, menutup, atau mengelola periode penggajian                                                    | `hris.payroll.period.manage` tidak dipegang; kontrol **Buka periode** dan **Tutup periode** tidak ada                                                   |
| Membuat, menghitung, memverifikasi, menyetujui, atau memfinalkan proses penggajian                     | `hris.payroll.run.execute`, `hris.payroll.run.verify`, `hris.payroll.run.approve`, dan `hris.payroll.finalize` tidak dipegang                           |
| Menandatangani proses yang dibuat, diverifikasi, atau disetujui akun yang sama                         | `SEPARATION_OF_DUTIES_VIOLATION` (diblokir di UI); `SELF_APPROVAL_FORBIDDEN` bila aktor membuat proses                                                  |
| Menandatangani proses yang bukan `APPROVED` atau sudah ditandatangani                                  | `CONFLICT_STATE` (`run_not_approved`, `already_signed_off`)                                                                                             |
| Mencatat pembayaran sebelum final atau dengan nominal yang berbeda dari total bersih proses            | `CONFLICT_STATE` (`run_not_finalized`); `AMOUNT_MISMATCH` (422, `paidAmount: must_equal_total_net`)                                                     |
| Membuka `/payroll/adjustments`, membaca atau membuat penyesuaian                                       | `hris.payroll.adjustment.read` dan `hris.payroll.adjust` tidak dipegang; item navigasi dan kartu penyesuaian detail proses tidak ada                    |
| Membaca blok nilai bulanan pada proses                                                                 | `hris.payroll.monthlyvalue.read` tidak dipegang; blok tidak dirender                                                                                    |
| Membuka `/me/payslips` atau rute `/me/*` lainnya                                                       | Halaman juga memerlukan `hris.self.read`, yang tidak dipegang, sehingga dialihkan ke `/403`                                                             |
| Membuka `/approvals` atau memutuskan persetujuan cuti, koreksi, atau pengembangan                      | Tidak ada token `APPROVAL_PERMISSIONS` yang dipegang, halaman dialihkan ke `/403` dan item navigasi disembunyikan                                       |
| Mengekspor laporan sensitif (Ringkasan gaji, Varians gaji, Distribusi rating kinerja, Peristiwa audit) | Memerlukan `hris.export`; tombol Ekspor nonaktif dengan alasan izin ekspor sensitif dan laporan tidak ditawarkan di `/exports`                          |
| Membaca kolom `Rating` yang disamarkan pada Distribusi rating kinerja                                  | Kolom memerlukan `hris.performance.cycle.read`; kolom dihapus dari kolom yang dirender dan tercantum pada pemberitahuan penyamaran                      |
| Membagikan tampilan tersimpan                                                                          | Membagikan memerlukan `hris.report.catalog.manage`; hanya visibilitas **Pribadi** yang ditawarkan                                                       |
| Melihat laporan Direktori karyawan atau laporan di luar enam definisi terlihat                         | Memerlukan `hris.employee.read`, `hris.attendance.read`, `hris.leave.read`, `hris.hiring.*`, atau `hris.competency.gap.read`                            |
| Mengunduh dokumen slip gaji dari detail slip                                                           | Tombol memerlukan `hris.document.read`; gunakan tampilan cetak                                                                                          |
| Membuat, mengubah, menghapus peran; membuat pengguna; mengubah status; menetapkan atau mencabut peran  | `hris.identity.user.manage` dan `hris.identity.role.manage` tidak dipegang; aksi baris pengguna kosong dan tabel peran hanya menawarkan **Lihat peran** |
| Menyamar sebagai pengguna atau menghentikan penyamaran                                                 | `hris.identity.impersonate` dan tipe akun admin/platform tidak dipegang                                                                                 |
| Mengelola cakupan akses (`/admin/access`)                                                              | `hris.identity.access.manage` tidak dipegang                                                                                                            |
| Membaca layar karyawan, organisasi, kehadiran, cuti, rekrutmen, atau kinerja                           | Setiap grup navigasi dan penjaga halaman modul itu memerlukan token yang tidak dipegang                                                                 |
| Melihat kode karyawan pengguna lain tanpa samaran di `/admin/users`                                    | `maskPersonFields` menyamarkan `employeeCode` untuk baris selain milik aktor `STC-00009`                                                                |
| Mengubah atau menghapus rekaman audit                                                                  | Audit bersifat append-only; peran hanya memegang izin baca                                                                                              |
| Menulis saat menyamar dalam mode baca saja                                                             | Mutasi penggajian dan ekspor menolak penyamaran baca saja dengan `FORBIDDEN_SCOPE`                                                                      |

:::

## Permukaan terlarang dan di luar cakupan {#finance-analyst-forbidden}

Rute dan grup navigasi berikut berada di luar cakupan Analis Keuangan pada
versi basis `W9.0`. Navigasi langsung ke rute berpenjaga dialihkan ke `/403`;
rute publik atau pemasaran tanpa penjaga bukan permukaan peran.

::: table {#tbl-fin-out-of-scope caption="Rute terlarang dan di luar cakupan untuk Analis Keuangan"}

| Rute atau grup                                                                                                                                                                                                 | Efek untuk `finance@example.com`                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/people`, `/people/new`, `/people/[id]`                                                                                                                                                                       | Tersembunyi dari navigasi; penjaga memerlukan `hris.employee.read`                                                                  |
| `/organization`                                                                                                                                                                                                | Tersembunyi; penjaga memerlukan `hris.org.read`                                                                                     |
| `/attendance`, `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`                                                                                                                         | Tersembunyi; penjaga memerlukan `hris.attendance.read`                                                                              |
| `/me/profile`, `/me/attendance`, `/me/leave`, `/me/leave/new`, `/me/payslips`                                                                                                                                  | Tersembunyi; penjaga memerlukan `hris.self.read`, `hris.attendance.read` atau `hris.leave.read`; `/me/payslips` dialihkan ke `/403` |
| `/corrections/bulk`, `/corrections/[correctionId]/decision`                                                                                                                                                    | Tersembunyi; penjaga memerlukan izin koreksi kehadiran                                                                              |
| `/approvals`, `/approvals/[id]`                                                                                                                                                                                | Tersembunyi; halaman persetujuan dialihkan ke `/403` karena tidak ada token `APPROVAL_PERMISSIONS` yang dipegang                    |
| `/payroll/adjustments`                                                                                                                                                                                         | Tersembunyi; penjaga memerlukan `hris.payroll.adjustment.read` atau `hris.payroll.adjust`                                           |
| `/hiring/vacancies`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/interviews`, `/hiring/offers`, `/hiring/vacancies/[id]`, `/hiring/candidates/[id]`                                                     | Tersembunyi; penjaga memerlukan token rekrutmen                                                                                     |
| `/performance`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career`, `/performance/cycles/[id]`                                               | Tersembunyi; penjaga memerlukan token kinerja, kompetensi, atau karier                                                              |
| `/admin/access`                                                                                                                                                                                                | Tersembunyi; penjaga memerlukan `hris.identity.access.manage`                                                                       |
| `/reports/employee.directory`, `/reports/attendance.recap`, `/reports/leave.balances`, `/reports/leave.recap`, `/reports/hiring.pipeline`, `/reports/hiring.candidates`, `/reports/performance.competency_gap` | Dialihkan ke `/403` karena definisi laporan memerlukan token yang tidak dipegang                                                    |
| `/careers/*`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/two-factor`, `/confirm-password`, `/403`                                                                                     | Bukan bagian ruang kerja peran; halaman autentikasi dan publik dibahas bab bersama                                                  |

:::

## Cakupan, tenancy, dan batas {#finance-analyst-scope}

Izin menentukan _apa_ yang boleh dilakukan aksi; cakupan akses menentukan
_data mana_ yang boleh disentuh. Cakupan `COMPANY` menyelesaikan daftar
perusahaan aktor menjadi perusahaan `STC` di tenant `STC`, sehingga daftar
penggajian, slip gaji, laporan, ekspor, dan log audit difilter ke perusahaan
tersebut (pembacaan audit, daftar pekerjaan ekspor, dan daftar penggajian
dibatasi ke id perusahaan yang terselesaikan; laporan dan kueri slip gaji
juga mengharuskan perusahaan ada di `actor.companyIds`).

::: table {#tbl-fin-scope caption="Cara cakupan COMPANY diselesaikan untuk finance@example.com"}

| Dimensi                  | Penyelesaian                                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Tenant asal              | `STC`                                                                                                                        |
| Perusahaan terselesaikan | Hanya `STC` (id perusahaan `STC`, mata uang `IDR`, zona waktu `Asia/Jakarta`)                                                |
| Periode dan proses       | Perusahaan `STC`; perusahaan lain di tenant berada di luar cakupan                                                           |
| Slip gaji                | Proses dengan perusahaan `STC`; slip perusahaan lain mengembalikan `FORBIDDEN_SCOPE` atau `/403`                             |
| Laporan                  | Enam definisi terlihat; kueri baris memfilter ke perusahaan `STC`; penyamaran berlaku per kolom                              |
| Ekspor                   | Pekerjaan yang diminta pengguna dalam cakupan perusahaan ditambah milik aktor; hanya laporan non-sensitif yang dapat diminta |
| Jejak audit              | `/admin/audit` dan laporan Peristiwa audit memfilter baris audit ke perusahaan `STC`                                         |
| Direktori pengguna       | Pengguna di tenant yang diizinkan dan cocok cakupannya; kode karyawan disamarkan kecuali milik aktor                         |
| Peran                    | Semua peran sistem dan peran tenant `LEAVE_HR_HEAD`, hanya baca                                                              |
| Data organisasi          | Tidak dapat dibaca; peran tidak memiliki token baca organisasi, karyawan, kehadiran, atau kinerja                            |

:::

::: callout {type="warning" title="Peran ini bukan operator penggajian"}
`HRIS-ROLE-009` dapat membaca penggajian, menandatangani proses yang disetujui,
dan mencatat pembayarannya, tetapi tidak dapat membuka atau menutup periode,
membuat atau menghitung proses, memverifikasi, menyetujui, memfinalkan, atau
membuat penyesuaian. Rencanakan serah terima dengan Petugas Penggajian
(`HRIS-ROLE-004`) di [Alur kerja keuangan](#finance-analyst-workflows).
:::

## Sebelum memulai {#finance-analyst-before-start}

1. Baca [Masuk ke aplikasi](#login) dan masuk sebagai `finance@example.com`.
2. Pelajari sekilas [Navigasi dan model izin](#navigation-and-permissions) untuk
   model izin dan cakupan.
3. Biarkan [Kesalahan umum](#common-errors) terbuka saat mempelajari layar;
   kasus khusus peran ada di [Pemecahan masalah Analis Keuangan](#finance-analyst-troubleshooting).
4. Gunakan [Glosarium](#glossary) bersama dan glosarium peran di
   [Glosarium Analis Keuangan](#finance-analyst-glossary).
5. Ingat basis hasil seed tidak memiliki periode, proses, slip gaji, peristiwa
   audit, notifikasi, ekspor, atau tampilan tersimpan; mulailah dari panduan
   keadaan kosong di [Referensi layar](#finance-analyst-screens).

::: figure {#fig-fin-dashboard src="assets/screenshots/id/desktop/dashboard.webp" alt="Dasbor Analis Keuangan menampilkan grup navigasi Beranda, Pekerjaan, Penggajian, Laporan, dan Administrasi, empat kartu statistik berisi dua belas pengguna, dua belas pengguna aktif, nol menunggu persetujuan dan dua belas peran, dua grafik dan tabel pengguna terbaru" caption="Dasbor Analis Keuangan pada basis hasil seed" width="100%"}
:::
