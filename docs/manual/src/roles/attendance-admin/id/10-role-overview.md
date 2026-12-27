# Ikhtisar peran Admin Kehadiran {#attendance-admin-overview}

**Admin Kehadiran** adalah peran operasional kehadiran pada STC HRIS. Peran ini
memegang peran sistem `HRIS-ROLE-010` (_Admin Kehadiran_) dengan cakupan akses
bawaan `COMPANY`, sehingga mengelola lokasi kerja, geofence, shift, jadwal
karyawan, hari kehadiran terhitung, pengecualian, dan permintaan koreksi untuk
perusahaan hasil seed `STC`. Panduan ini mendokumentasikan setiap layar,
tindakan, dan batas untuk peran tersebut pada versi basis `W9.0`.

## Siapa peran ini {#attendance-admin-who}

Admin Kehadiran menjaga fondasi kehadiran tetap akurat: lokasi kerja mana yang
ada dan di mana geofencenya, shift jam kerja mana yang tersedia, shift dan
hari kerja mana yang diikuti setiap karyawan, serta apakah hari kehadiran
terhitung dan pengecualian absensi hilang sudah tepat. Peran ini juga
mengajukan permintaan koreksi dan menjalankan koreksi admin secara massal,
namun **bukan** penyetuju koreksi dan **bukan** penyetuju cuti. Pada demo hasil
seed, peran ini memiliki **10 token izin** (dari 100 token terdaftar) dan akses
baca ke direktori karyawan, saldo/permintaan cuti, serta laporan.

::: table {#tbl-attendance-admin-facts caption="Fakta peran Admin Kehadiran"}

| Fakta                | Nilai                                               |
| -------------------- | --------------------------------------------------- |
| Id peran             | `attendance-admin` (slice panduan W9.10)            |
| Kode peran           | `HRIS-ROLE-010` — Admin Kehadiran                   |
| Tipe akun            | `ATTENDANCE_ADMIN`                                  |
| Akun demo            | `attendance@example.com` / kata sandi `password`    |
| Nama tampilan demo   | Attendance Admin                                    |
| Karyawan tertaut     | `STC-00010` (Attendance Administrator, Engineering) |
| Tenant asal demo     | `STC` (perusahaan `STC`, zona waktu `Asia/Jakarta`) |
| Cakupan akses bawaan | `COMPANY`                                           |
| Token izin           | 10 dari 100 token terdaftar                         |
| Versi basis          | `W9.0`                                              |

:::

## Akun demo dan cakupan {#attendance-admin-demo}

Masuk dengan `attendance@example.com` dan kata sandi `password`. Bila berhasil,
aplikasi membuka `/dashboard`. Akun berstatus **aktif**, memegang peran
`HRIS-ROLE-010` dan cakupan `COMPANY` yang diberikan pada 1 Januari 2024 tanpa
tanggal berakhir. Data karyawan hasil seed adalah `STC-00010` di perusahaan
`STC`, tertaut ke orang `Attendance Admin`. Karena akun tertaut ke data
karyawan, layar layanan mandiri (`/me/attendance`, `/me/leave`) menyelesaikan
konteks kehadiran, saldo cuti, dan status absensi milik pelaku.

::: callout {type="note" title="Hanya data demo hasil seed"}

Setiap nama, email, perusahaan, kode, lokasi, shift, jadwal, dan nilai laporan
dalam panduan ini berasal dari `prisma/seed.ts` dan aplikasi hasil seed yang
berjalan. Seed membuat satu grup (`STC Group`), tiga tenant (`STC`, `TCN`,
`TCL`), satu perusahaan per tenant, dua belas pengguna demo dengan data
karyawan tertaut, lokasi kerja `STC HQ` (seed jam beku: `Karawang`,
`Asia/Jakarta`, radius geofence 150 m), shift `DAY` dan `NIGHT`, satu jadwal
kerja untuk `STC-00008` (`employee@example.com`) mencakup Senin–Jumat dengan
`DAY`, tiga jenis cuti beserta saldo 2026, dan satu definisi alur kerja
`ATTENDANCE_CORRECTION`.

:::

## Apa yang dapat dilakukan Admin Kehadiran {#attendance-admin-can}

Peran ini menggabungkan konfigurasi kehadiran dengan tinjauan kehadiran dan
administrasi koreksi. Tabel di bawah mengelompokkan kemampuannya; bab
[Halaman, navigasi, dan tindakan yang dapat dijangkau](#attendance-admin-pages)
mencantumkan setiap rute, tindakan, dan token izin.

::: table {#tbl-attendance-admin-capabilities caption="Area kemampuan Admin Kehadiran"}

| Area                         | Yang dilakukan peran                                                                                                          | Layar atau permukaan utama                                     |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Lokasi kerja dan geofence    | Membuat, mengubah, dan mengarsipkan lokasi kerja; mengatur zona waktu dan geofence opsional (lintang, bujur, radius)          | `/attendance` (tab Lokasi)                                     |
| Shift                        | Membuat, mengubah, dan mengarsipkan shift jam kerja, termasuk shift lewat tengah malam, istirahat, dan toleransi terlambat    | `/attendance?tab=shifts`                                       |
| Jadwal karyawan              | Menetapkan shift, periode berlaku, dan hari kerja untuk karyawan; mengarsipkan jadwal                                         | `/attendance?tab=schedules`                                    |
| Hari kehadiran               | Membaca dan menyaring kehadiran harian terhitung (status, masuk/keluar, menit kerja dan terlambat)                            | `/attendance/days`                                             |
| Pengecualian kehadiran       | Membaca dan menyaring pengecualian check-in/check-out hilang dalam cakupan perusahaan                                         | `/attendance/exceptions`                                       |
| Permintaan koreksi           | Mengajukan permintaan koreksi untuk diri sendiri atau (dengan `correction.admin`) untuk karyawan; mencantumkan dan melacaknya | `/attendance/corrections`, `/me/attendance/corrections`        |
| Koreksi admin massal         | Menerapkan atau menguji hingga 200 baris koreksi admin dalam satu batch dengan savepoint per baris                            | `/corrections/bulk`                                            |
| Ingesti event                | Mengingesti event jam perangkat/agen melalui API kehadiran (kemampuan layanan, tanpa layar)                                   | `/api/v1/attendance/events`                                    |
| Direktori karyawan (baca)    | Menjelajah direktori dalam cakupan perusahaan dan membuka data karyawan dengan penyamaran kolom                               | `/people`, `/people/[id]`                                      |
| Cuti (baca)                  | Membaca saldo dan permintaan cuti sendiri; melihat laporan saldo dan rekap cuti                                               | `/me/leave`, `/reports/leave.balances`, `/reports/leave.recap` |
| Pelaporan                    | Menjalankan enam laporan yang diizinkan token, menyimpan tampilan pribadi/dibagikan, meminta ekspor CSV/HTML                  | `/reports`, `/reports/[key]`, `/exports`                       |
| Layanan mandiri dan keamanan | Check-in/out, riwayat kehadiran sendiri, memperbarui profil, kata sandi, tampilan, dan 2FA                                    | `/me/attendance`, `/settings/*`                                |
| Notifikasi                   | Membaca daftar notifikasi dan menandai notifikasi dibaca                                                                      | `/notifications`                                               |

:::

## Apa yang tidak dapat dilakukan Admin Kehadiran {#attendance-admin-cannot}

Izin tetap menegakkan aturan untuk peran ini. Tindakan berikut ditolak atau
disembunyikan meskipun untuk `HRIS-ROLE-010`:

::: table {#tbl-attendance-admin-cannot caption="Tindakan yang tidak dapat dilakukan Admin Kehadiran"}

| Tidak dapat melakukan                                                                 | Alasan atau kode kesalahan                                                                                                                                    |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menyetujui, menolak, atau mengembalikan koreksi kehadiran                             | Tidak memiliki `hris.attendance.correction.approve`; `/corrections/[correctionId]/decision` dialihkan ke `/403`                                               |
| Menyetujui atau menolak permintaan cuti                                               | Tidak memiliki `hris.leave.approve`; `/approvals` dialihkan ke `/403`                                                                                         |
| Mengajukan atau membatalkan permintaan cuti                                           | Tidak memiliki `hris.leave.request` dan `hris.leave.override`; `/me/leave/new` dialihkan ke `/403` dan tombol ajukan/batalkan disembunyikan                   |
| Memperbarui konfigurasi kebijakan kehadiran (ambang terlambat, WFH, foto, offline)    | Memegang `hris.attendance.policy.manage` tetapi tidak ada layar atau API berpenjaga untuk itu pada build ini; API konfigurasi memerlukan `hris.config.manage` |
| Mengubah nilai konfigurasi hasil seed                                                 | `/api/v1/config` memerlukan `hris.config.manage`, yang tidak dimiliki peran ini                                                                               |
| Membuat, mengubah, atau mengimpor karyawan                                            | Tidak memiliki `hris.employee.create`, `hris.employee.update`; `/people/new` dialihkan ke `/403`                                                              |
| Melihat tab linimasa, dokumen, atau onboarding karyawan                               | Tidak memiliki `hris.timeline.read`, `hris.document.read`, `hris.onboarding.read`; tab menampilkan **Tidak tersedia**                                         |
| Membaca kolom statutori, bank, atau gaji pada data karyawan                           | Tidak memiliki `hris.statutory.view` dan `hris.salary.view`; nilai disamarkan `••••`                                                                          |
| Melihat kolom profil karyawan lain tanpa penyamaran                                   | Penyamaran kolom hanya mengizinkan diri sendiri/HR/manajer; data non-diri menampilkan `••••`                                                                  |
| Mengekspor laporan sensitif (`employee.directory`, `performance.rating_distribution`) | Tidak memiliki `hris.export`; ekspor tetap nonaktif dengan petunjuk izin sensitif                                                                             |
| Membaca log audit, pengguna admin, peran, cakupan akses, atau organisasi              | Tidak memiliki `hris.audit.read`, `hris.identity.*`, `hris.org.read`; URL langsung dialihkan ke `/403`                                                        |
| Membaca atau menyesuaikan layar payroll, rekrutmen, atau kinerja                      | Tidak memiliki token baca modul terkait; URL langsung dialihkan ke `/403`                                                                                     |
| Menghapus atau menghilangkan permanen lokasi, shift, atau jadwal                      | Hanya arsip (nonaktifkan) yang tersedia; arsip lokasi yang terpakai menghasilkan `SITE_IN_USE`, shift terpakai menghasilkan `SHIFT_IN_USE`                    |
| Mengaktifkan kembali lokasi/shift/jadwal yang diarsipkan dalam satu langkah           | Baris diarsipkan tetap memiliki dialog ubah tetapi tombol arsip hilang; pengaktifan kembali adalah ubahan eksplisit (kolom `active`)                          |

:::

## Cakupan, tenant, dan batas {#attendance-admin-scope}

Izin menentukan _apa_ yang boleh dilakukan tindakan; cakupan akses menentukan
_data mana_ yang boleh disentuh. Cakupan `COMPANY` menyelesaikan daftar
perusahaan pelaku menjadi perusahaan hasil seed `STC`. Daftar kehadiran juga
menerapkan predikat cakupan karyawan, sehingga hanya karyawan di dalam batas
perusahaan yang tercantum, dan memilih karyawan di luar cakupan ditolak dekat
dengan data.

::: table {#tbl-attendance-admin-scope caption="Cara cakupan COMPANY diselesaikan untuk attendance@example.com"}

| Dimensi                             | Penyelesaian                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| Tenant asal                         | `STC`                                                                                |
| Perusahaan terselesaikan            | Hanya `STC` (zona waktu perusahaan `Asia/Jakarta`)                                   |
| Lokasi/shift kehadiran              | Lokasi dan shift perusahaan `STC` ditambah shift seluruh tenant (`companyId = null`) |
| Jadwal                              | Jadwal karyawan di dalam cakupan perusahaan yang terselesaikan                       |
| Hari/pengecualian/koreksi kehadiran | Data karyawan di dalam cakupan perusahaan yang terselesaikan                         |
| Direktori karyawan                  | Karyawan di `STC`; karyawan lain tampil tersamar per baris                           |
| Konteks kehadiran sendiri           | Karyawan `STC-00010`; zona waktu lokasi diselesaikan dari lokasi aktif `STC HQ`      |
| Data cuti                           | Saldo/permintaan cuti sendiri; laporan cuti dibatasi perusahaan terselesaikan        |
| Laporan dan ekspor                  | Hanya enam definisi laporan yang token izinnya dimiliki peran ini                    |
| Audit dan admin identitas           | Tidak dapat dijangkau (`/admin/*` dialihkan ke `/403`)                               |

:::

::: callout {type="warning" title="Koreksi yang Anda ajukan bukan koreksi yang Anda setujui"}

`createCorrection` menerima permintaan diri sendiri atau, bila
`hris.attendance.correction.admin` dimiliki, permintaan untuk karyawan lain
yang dapat diakses. Menyetujui koreksi apa pun memerlukan
`hris.attendance.correction.approve`, yang tidak dimiliki peran ini; rute
keputusan dialihkan ke `/403`. Koreksi admin massal adalah jalur admin terpisah
yang diterapkan langsung dalam bentuk `PENDING` + `decidedBy` melalui
`hris.attendance.correction.admin`.

:::

## Sebelum memulai {#attendance-admin-before-start}

1. Baca [Masuk ke aplikasi](#login) dan masuk sebagai `attendance@example.com`.
2. Pelajari sekilas [Navigasi dan model izin](#navigation-and-permissions) untuk
   model izin dan cakupan.
3. Biarkan [Kesalahan umum](#common-errors) terbuka saat mempelajari layar;
   kasus khusus peran ada di
   [Pemecahan masalah Admin Kehadiran](#attendance-admin-troubleshooting).
4. Baca [Aturan dan perhitungan kehadiran](#attendance-admin-rules) sebelum
   mengubah lokasi, shift, atau jadwal, karena zona waktu, shift lewat tengah
   malam, dan prioritas perhitungan ulang langsung mengubah hari kehadiran
   terhitung.
5. Gunakan [Glosarium](#glossary) bersama dan glosarium peran di
   [Glosarium Admin Kehadiran](#attendance-admin-glossary).
