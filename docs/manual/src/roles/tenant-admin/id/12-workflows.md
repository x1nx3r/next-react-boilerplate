# Alur kerja harian {#tenant-admin-workflows}

Bab ini membahas tugas harian Admin Tenant. Setiap bagian mencantumkan langkah,
bidang layar yang penting, token izin di balik tindakan, dan keadaan yang bisa
dijumpai. Gambar memakai data demo `STC` hasil seed yang diambil oleh harness
jam beku untuk edisi ini.

## Masuk dan orientasi {#tenant-admin-daily}

1. Buka `/login` dan masuk dengan `tenant.admin@example.com` dan kata sandi
   `password`.
2. Aplikasi mengalihkan ke `/dashboard`. Pastikan empat kartu: **Total
   pengguna** (12), **Pengguna aktif** (12), **Menunggu persetujuan** (0), dan
   **Peran** (12).
3. Gunakan dua grafik — **Pengguna per peran** dan **Pertumbuhan pengguna (30
   hari)** — untuk orientasi pada dataset seed; tabel pengguna terbaru
   mencantumkan lima akun dengan **Nama**, **Peran**, **Status**, dan **Dibuat**.
4. Buka **Pengguna terbaru** atau **Lihat semua pengguna** untuk menuju
   `/admin/users`.
5. Sidebar menampilkan lima grup untuk peran ini: **Beranda**, **Orang**
   (**Organisasi**), **Pekerjaan** (**Notifikasi**), **Laporan** (**Laporan**,
   **Ekspor**), dan **Administrasi** (**Pengguna**, **Peran**, **Cakupan akses**,
   **Log audit**). Menu akun memuat **Profil**, **Kata sandi**, **Tampilan**, dan
   **Keamanan**.
6. Ganti bahasa dengan kontrol bahasa di bilah atas; pilihan disimpan pada
   cookie `locale` dan bertahan lintas halaman.

::: figure {#fig-ta-dashboard src="assets/screenshots/id/desktop/dashboard-annotated.annotated.webp" alt="Dasbor dengan empat kartu ringkasan dikotaki sebagai area 1, sidebar dikotaki sebagai area 2, dan label penanda tabel pengguna terbaru" caption="Ringkasan dasbor dengan kartu ringkasan (1), sidebar tenant (2), dan pengguna terbaru"}
:::

::: callout {type="tip" title="Tampilan deterministik"}
Tangkapan layar panduan mematok `theme=light`, `color-theme=default`, dan
locale halaman agar gambar dapat direproduksi. Peramban Anda sendiri dapat
menampilkan tema warna berbeda dari **Pengaturan → Tampilan**. Kueri dasbor
pada build ini mengagregasi dataset seed (semua 12 akun seed milik `STC`),
sehingga penghitungnya mencerminkan baseline demo.
:::

## Menyiapkan dan memelihara akun pengguna tenant {#tenant-admin-identity-tasks}

1. Buka **Administrasi → Pengguna** (`/admin/users`).
2. Filter dengan **Cari pengguna**, **Status** (**Semua status**, **Menunggu
   aktivasi**, **Aktif**, **Ditangguhkan**, **Dicabut**), dan **Tipe akun** (12
   tipe akun, termasuk `Kandidat`), lalu pilih **Terapkan filter**; **Hapus**
   meresetnya.
3. Pilih **Buat pengguna**. Isi **Karyawan** (tautan opsional; memilih karyawan
   tertaut mengisi nama dan email), **Nama** (2–120 karakter), **Email** (alamat
   valid), **Tipe akun**, **Perusahaan** (daftar centang; hanya perusahaan `STC`
   yang ditawarkan), **Peran** (daftar centang; kosong menetapkan peran Karyawan
   default), dan **Kata sandi awal** (opsional, 8–128 karakter; akun tetap
   `PENDING_ACTIVATION` sampai diaktifkan).
4. Pada menu baris gunakan **Ubah** untuk mengganti **Nama**, **Email**, **Tipe
   akun**, dan **Jabatan**; **Aktifkan**, **Tangguhkan**, atau **Cabut** untuk
   mengubah status; **Tetapkan peran** dan **Cabut peran** untuk penetapan peran
   berlaku tanggal. Tangguhkan dan Cabut membuka dialog konfirmasi dan langsung
   menghapus sesi target.
5. Kolom **Karyawan** menampilkan `••••` untuk setiap karyawan tertaut kecuali
   akun yang sedang masuk, yang kode miliknya `STC-00002` terlihat. Menu baris
   tidak memiliki aksi **Samar** dan kartu **Sesi penyamaran aktif** tidak ada
   karena peran tidak memiliki `hris.identity.impersonate`.
6. Penolakan yang perlu diantisipasi: mengubah, menangguhkan, atau mencabut
   target `PLATFORM_ADMIN` mengembalikan `errors.forbidden`; menetapkan peran
   `HRIS-ROLE-001` ditolak; menetapkan peran ke akun sendiri mengembalikan
   `SELF_ESCALATION_FORBIDDEN`; aksi status disembunyikan untuk diri sendiri dan
   mengubah tipe akun sendiri mengembalikan `CANNOT_MODIFY_SELF`.

::: table {#tbl-ta-user-actions caption="Aksi baris pengguna dan token penjaganya"}

| Aksi                          | Ditampilkan bila                                                                  | Server action dan token                        |
| ----------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------- |
| Ubah pengguna                 | `hris.identity.user.manage`                                                       | `updateIdentityUserAction`                     |
| Aktifkan / Tangguhkan / Cabut | token kelola dan bukan diri sendiri; filter status menyembunyikan item tanpa efek | `setIdentityUserStatusAction`                  |
| Tetapkan / Cabut peran        | `hris.identity.role.manage`; Cabut nonaktif tanpa peran terbuka                   | `assignUserRoleAction`, `revokeUserRoleAction` |
| Samar                         | Tidak pernah untuk peran ini (tidak ada `hris.identity.impersonate`)              | `startImpersonationAction` ditolak             |
| Muat ulang                    | `hris.identity.user.read`                                                         | `refreshIdentityUsersAction`                   |

:::

::: figure {#fig-ta-users src="assets/screenshots/id/desktop/admin-users-annotated.annotated.webp" alt="Layar Pengguna dengan panel filter dikotaki sebagai 1, tabel pengguna dikotaki sebagai 2, dan panah ke tombol Buat pengguna" caption="Daftar pengguna dengan filter (1), tabel akun tenant (2), dan Buat pengguna"}
:::

::: callout {type="warning" title="Tautan karyawan disamarkan dan akun dilindungi"}
Admin Tenant tidak memiliki `hris.employee.update`, sehingga label karyawan di
tabel pengguna disamarkan (`••••`) kecuali `STC-00002` milik akun yang masuk.
Ini penyamaran bidang yang disengaja, bukan data hilang. Akun Admin Platform
dilindungi dari aktor non-platform: server menolak pembaruan, perubahan status,
dan penetapan `HRIS-ROLE-001` meskipun kontrolnya tampak di menu baris.
:::

## Mengelola peran dan pemetaan izin {#tenant-admin-rbac-tasks}

1. Buka **Administrasi → Peran** (`/admin/roles`). Tabel mencantumkan **Nama**,
   **Kode**, **Jenis** (`Sistem` atau `Tenant`), **Deskripsi**, jumlah **Izin**,
   dan jumlah **Pengguna** pada 12 peran: 11 peran sistem bersama
   (`HRIS-ROLE-001` … `HRIS-ROLE-011`) dan peran tenant `STC` `LEAVE_HR_HEAD`.
2. Pilih nama peran atau **Lihat peran** untuk membuka `/admin/roles/[id]`.
   Kartu detail menampilkan **Kode**, **Jenis**, **Izin** (`{count} izin`), dan
   **Penetapan** (`{count} pengguna`), lalu **Izin per modul** yang dikelompokkan dan
   diurutkan berdasarkan modul dan kunci token.
3. Buat peran lokal tenant dengan **Buat peran**: **Kode** harus cocok dengan
   `CUSTOM_` ditambah 2–48 huruf besar, angka, atau garis bawah, **Nama**
   2–120 karakter, **Deskripsi** opsional hingga 500 karakter, dan pemilih
   **Izin** mewajibkan minimal satu izin (daftar dapat dicari dengan penghitung
   **{count} dipilih**). Tombol hanya tampil saat aktor memegang
   `hris.identity.role.manage` dan `hris.identity.permission.read`.
4. Ubah atau hapus peran tenant dari daftar atau halaman detail. Peran yang
   ditetapkan ke minimal satu pengguna menampilkan **Hapus peran** nonaktif
   dengan judul **Peran ini masih ditetapkan ke pengguna dan tidak dapat
   dihapus.** dan server mengembalikan `roleInUse`. Peran seed `LEAVE_HR_HEAD`
   memiliki satu penetapan (`hr.head@example.com`), sehingga tombol Hapusnya
   nonaktif.
5. Peran sistem tidak menampilkan kontrol Ubah atau Hapus dan kaki detail
   menampilkan **Peran sistem dibagikan ke semua tenant dan tidak dapat diubah
   atau dihapus.** Server mengembalikan `immutableRole` jika aksi dipaksa.
   Mengubah peran tenant yang dipegang aktor tidak dapat menambah izin yang
   tidak dimiliki aktor: `SELF_ESCALATION_FORBIDDEN`.

::: figure {#fig-ta-roles src="assets/screenshots/id/desktop/admin-roles-annotated.annotated.webp" alt="Layar Peran dengan tabel peran dikotaki sebagai 1 dan panah ke tombol Buat peran" caption="Daftar peran dengan peran sistem dan tenant serta Buat peran"}
:::

::: figure {#fig-ta-roles-mobile src="assets/screenshots/id/mobile/admin-users.webp" alt="Tampilan seluler layar Pengguna dengan menu hamburger, panel filter, dan tabel pengguna bertumpuk" caption="Layar Pengguna pada viewport seluler (390 × 844)"}
:::

## Memberikan dan memperbarui cakupan akses {#tenant-admin-access-tasks}

1. Buka **Administrasi → Cakupan akses** (`/admin/access`). Tabel menampilkan
   **Pengguna**, **Cakupan**, **Target**, **Berlaku mulai**, **Berlaku sampai**,
   **Status** (**Efektif**, **Terjadwal**, **Kedaluwarsa**), dan **Aksi**
   (**Ubah**) untuk 12 cakupan seed. Baris Admin Tenant adalah `Tenant` /
   `Seluruh batas`; baris lainnya `Perusahaan` (`STC · STC`), `Sendiri`
   (`STC · STC`), `Bawahan langsung` (`STC · STC`), dan `Grup` / `Seluruh
batas` untuk Admin Platform.
2. Pilih **Hibah akses baru**. Pilih **Pengguna** (12 pengguna di tenant
   `STC`), **Tipe cakupan** (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`,
   `TENANT`, `GROUP`), **Perusahaan** opsional (placeholder **Semua perusahaan
   tenant**; hanya perusahaan `STC`), **Unit organisasi** opsional (**Wajib
   untuk cakupan departemen.**), **Berlaku mulai**, dan **Berlaku sampai**
   opsional (**Kosongkan jika tanpa tanggal berakhir.**).
3. Target cakupan mengikuti aturan di bawah; target tidak valid mengembalikan
   `validation.scopeTarget`, jendela terbalik atau sama mengembalikan
   `validation.effectiveWindow`, dan perusahaan/unit tak dikenal mengembalikan
   `INVALID_SCOPE_COMPANY` / `INVALID_SCOPE_ORG_UNIT`.
4. Admin Tenant dapat memberikan cakupan `OWN`, `DIRECT_REPORTS`, `DEPARTMENT`,
   `COMPANY`, dan `TENANT`. Memilih `GROUP` ditolak dengan `errors.forbidden`
   karena aktor tidak memiliki cakupan `GROUP`; target perusahaan dan unit
   organisasi di luar cakupan `STC` aktor juga ditolak.
5. **Perbarui cakupan akses** mengubah bidang yang sama kecuali pengguna;
   berlaku mulai default ke sekarang saat kosong dan jendela divalidasi di
   server.

::: table {#tbl-ta-scope-rules caption="Aturan target tipe cakupan"}

| Tipe cakupan   | Syarat target                                                                      |
| -------------- | ---------------------------------------------------------------------------------- |
| OWN            | `companyId` opsional; tanpa unit organisasi; diselesaikan ke data karyawan aktor   |
| DIRECT_REPORTS | `companyId` opsional; diselesaikan ke bawahan PRIMARY aktif karyawan aktor         |
| DEPARTMENT     | `orgUnitId` wajib dan harus milik tenant pengguna; perusahaan diturunkan dari unit |
| COMPANY        | `companyId` opsional; kosong berarti semua perusahaan tenant                       |
| TENANT         | Seluruh batas tenant; tanpa target perusahaan atau unit organisasi                 |
| GROUP          | Seluruh batas grup; ditolak untuk peran ini (aktor tidak memiliki cakupan GROUP)   |

:::

::: figure {#fig-ta-access src="assets/screenshots/id/desktop/admin-access-annotated.annotated.webp" alt="Layar Cakupan akses dengan tabel cakupan dikotaki sebagai 1 dan panah ke tombol Hibah akses baru" caption="Tabel cakupan akses dengan hibah tenant berlaku tanggal"}
:::

## Menelusuri log audit {#tenant-admin-audit-tasks}

1. Buka **Administrasi → Log audit** (`/admin/audit`). Pemberitahuan berbunyi
   **Rekaman audit bersifat append-only dan tidak dapat diubah atau dihapus.**
2. Filter dengan **Pelaku** (12 pengguna seed, tampil `Nama · email`; **Semua
   pelaku** default), **Aksi** (placeholder `mis. IDENTITY_USER_CREATED`),
   **Tipe entitas** (`mis. User`), **ID entitas** (`ID rekaman`), **Dari**,
   **Sampai**, lalu **Terapkan filter**; **Hapus** mereset.
3. Seed bersih tidak memiliki baris audit: halaman menampilkan **Tidak ada peristiwa audit yang cocok dengan filter.** dengan **Sesuaikan atau hapus
   filter.** Tindakan yang Anda lakukan sebagai Admin Tenant (misalnya membuat
   pengguna, menetapkan peran, memberikan cakupan, mengubah data organisasi,
   atau meminta ekspor) menambahkan peristiwa audit yang terlihat di sini pada
   permintaan berikutnya.
4. Hasil menampilkan **Waktu**, **Pelaku**, **Aksi**, **Entitas**, dan
   **Detail**. **Tampilkan detail** membuka **Alasan**, **ID permintaan**,
   **Alamat IP**, **Sensitif** (`Ya` / `Tidak`), dan snapshot JSON **Sebelum** /
   **Sesudah** (atau **Tidak ada snapshot**), dengan paginasi **Sebelumnya** /
   **Berikutnya** dan label jumlah peristiwa. Kursor kedaluwarsa menampilkan
   **Kursor halaman kedaluwarsa; menampilkan halaman pertama.**
5. Pembacaan audit terikat ke tenant `STC`; peristiwa dari `TCN` atau `TCL`
   tidak pernah terlihat oleh sesi ini.

## Memelihara struktur organisasi dan data master {#tenant-admin-org-tasks}

1. Buka **Orang → Organisasi** (`/organization`). Hanya dua tab yang dirender
   untuk peran ini: **Struktur organisasi** dan **Data master** (tab Jabatan
   butuh `hris.position.read` yang tidak dipegang; `/organization?tab=positions`
   mengalihkan ke `/403`).
2. **Struktur organisasi** menampilkan hierarki seed: **Engineering** (`ENG`,
   Divisi, 12 karyawan) → **Platform** (`PLATFORM`, Departemen) → **Platform
   Team** (`PLATFORM_TEAM`, Tim) dan **Product** (`PRODUCT`, Departemen) →
   **Product Team** (`PRODUCT_TEAM`, Tim). **Unit baru** membuka **Unit
   organisasi baru** dengan **Perusahaan**, **Tipe** (Divisi, Departemen, Tim),
   **Kode**, **Nama**, dan **Unit induk** (**Tanpa induk (akar)**). Setiap kartu
   memiliki **Ubah** dan **Arsipkan**; Arsipkan membuka konfirmasi **Arsipkan
   data ini?** dan data terarsip tetap di riwayat tetapi keluar dari pilihan
   aktif.
3. **Data master** menampilkan filter **Tipe** (Keluarga jabatan, Kategori
   peran, Level, Grade, Jenis kepegawaian, Status kepegawaian), **Nilai baru**, dan
   kolom tabel **Kode**, **Nama**, **Peringkat**, **Induk**, **Deskripsi**,
   **Status** dengan **Ubah** dan **Arsipkan**. Jumlah tipe seed: 2 Keluarga
   jabatan, 4 Level, 4 Grade, 2 Jenis kepegawaian, 6 Status kepegawaian; **Kategori
   peran** tidak punya nilai seed dan menampilkan **Belum ada nilai master untuk
   tipe ini**.
4. Kode kesalahan yang perlu diantisipasi: `ORG_CYCLE_DETECTED`,
   `ORG_DEPTH_EXCEEDED` (kedalaman maksimum config `ORGANIZATION.max_org_depth`
   = 5), `ORG_UNIT_CODE_CONFLICT`, `MASTER_IN_USE`, `NOT_FOUND`,
   `VALIDATION_FAILED`.

::: figure {#fig-ta-org src="assets/screenshots/id/desktop/organization-annotated.annotated.webp" alt="Halaman Organisasi dengan tab dikotaki sebagai 1, panah ke tombol Unit baru, dan label penanda hierarki pohon" caption="Tab struktur organisasi dengan Unit baru dan hierarki tenant"}
:::

::: table {#tbl-ta-master-types caption="Tipe dan nilai master hasil seed"}

| Label filter tipe  | Kode tipe           | Nilai seed                        |
| ------------------ | ------------------- | --------------------------------- |
| Keluarga jabatan   | `JOB_FAMILY`        | 2 (`ENGINEERING`, `PEOPLE`)       |
| Kategori peran     | `ROLE_CATEGORY`     | 0 (keadaan kosong untuk tipe ini) |
| Level              | `LEVEL`             | 4                                 |
| Grade              | `GRADE`             | 4                                 |
| Jenis kepegawaian  | `EMPLOYMENT_TYPE`   | 2                                 |
| Status kepegawaian | `EMPLOYMENT_STATUS` | 6                                 |

:::

## Menelusuri laporan, menyimpan tampilan, dan meminta ekspor {#tenant-admin-report-tasks}

1. Buka **Laporan → Laporan** (`/reports`). Empat laporan terlihat dalam empat
   bagian modul: **Karyawan → Jumlah karyawan** (`employee.headcount`, 9
   filter), **Kinerja → Distribusi rating kinerja**
   (`performance.rating_distribution`, 4 filter), **Identitas → Tinjauan akses
   identitas** (`identity.access_review`, 6 filter), dan **Audit → Peristiwa
   audit** (`audit.events`, 11 filter). **Buka laporan** membuka
   `/reports/[key]`.
2. Pada halaman detail laporan, isi kartu **Filter** (hanya bidang yang
   didukung laporan itu yang dirender), pilih **Terapkan filter** atau **Atur
   ulang**, lalu tinjau jumlah baris dan **Per {time}**. Baseline seed
   mengembalikan 12 baris untuk Tinjauan akses identitas, 1 baris untuk Jumlah
   karyawan, dan 0 baris untuk Distribusi rating kinerja serta Peristiwa audit.
3. Pilih **Simpan tampilan** untuk menyimpan kombinasi filter saat ini dengan
   **Nama tampilan** dan **Visibilitas** (**Pribadi** atau **Dibagikan**).
   Membagikan butuh `hris.report.catalog.manage`, yang dipegang peran ini.
   Tampilan dibagikan mengevaluasi cakupan penampil sendiri saat diterapkan.
   Pemilik dapat **Ubah** atau **Hapus** tampilan; menghapus membuka konfirmasi
   **Hapus tampilan tersimpan?**.
4. Pilih **Ekspor** pada laporan (atau **Minta ekspor** di `/exports`), pilih
   **Format** `CSV` atau `HTML`, lalu kirim. Dialog berbunyi **Pilih format.
   Pekerjaan berjalan di latar belakang dan muncul di Ekspor.** dan toast
   mengonfirmasi **Ekspor diminta. Pantau kemajuan di Ekspor.** Kedua laporan
   sensitif yang terlihat (`performance.rating_distribution`, `audit.events`)
   dapat diekspor karena peran memegang `hris.export`.
5. `/exports` mencantumkan pekerjaan dengan **Laporan**, **Format**, **Status**
   (**Dalam antrean**, **Berjalan**, **Siap**, **Gagal**, **Kedaluwarsa**),
   **Baris**, **Diminta**, **Kedaluwarsa**, dan **Unduh**. Seed bersih
   menampilkan **Belum ada pekerjaan ekspor** dengan **Minta ekspor dari
   laporan atau dari halaman ini.** dan **Jelajahi laporan**.

::: figure {#fig-ta-reports src="assets/screenshots/id/desktop/reports-catalog-annotated.annotated.webp" alt="Katalog laporan dengan kartu laporan pertama dikotaki sebagai 1 dan label yang menandai bagian dikelompokkan per modul" caption="Katalog laporan dikelompokkan per modul dengan empat laporan tenant yang terlihat"}
:::

::: callout {type="warning" title="Ekspor asinkron dan kedaluwarsa"}
Ekspor yang diminta adalah pekerjaan latar yang diproses worker
`export.process`. Pekerjaan yang masih `Queued` atau `Running` tidak dapat
diunduh (`EXPORT_NOT_READY`); artefak yang kedaluwarsa juga tidak dapat diunduh
(`EXPORT_EXPIRED`). Token unduhan bertanda tangan HMAC dan berbatas waktu;
gunakan `/api/v1/files/[token]` tanpa sesi hanya dengan token yang valid.
:::

## Membaca dan membersihkan notifikasi {#tenant-admin-notification-tasks}

1. Buka lonceng di bilah atas atau **Pekerjaan → Notifikasi**
   (`/notifications`).
2. Gunakan **Semua** / **Belum dibaca** untuk memfilter; **Tandai semua dibaca**
   nonaktif saat jumlah belum dibaca nol.
3. Setiap baris menampilkan garis aksen belum dibaca, subjek (atau
   **Notifikasi**), isi (atau **Tidak ada isi pesan.**), cap waktu, lencana
   **Belum dibaca** atau **Sudah dibaca**, dan tombol **Tandai dibaca** untuk item
   belum dibaca.
4. Seed bersih tidak memiliki notifikasi, sehingga halaman menampilkan **Tidak
   ada notifikasi** dengan **Semua beres. Peringatan baru akan muncul di sini.**
   dan **Kembali ke dasbor**; mode belum dibaca menampilkan **Tidak ada
   notifikasi belum dibaca** dengan **Anda sudah membaca semua notifikasi.**
   Baris muncul saat templat dalam aplikasi cocok dengan peristiwa.

::: figure {#fig-ta-notifications src="assets/screenshots/id/desktop/notifications-annotated.annotated.webp" alt="Layar Notifikasi dengan filter Semua dan Belum dibaca dikotaki sebagai 1 dan panel kosong dikotaki sebagai 2" caption="Halaman notifikasi dengan filter dan keadaan kosong"}
:::

## Memperbarui profil, kata sandi, tampilan, dan autentikasi dua faktor {#tenant-admin-settings-tasks}

1. **Pengaturan → Profil** (`/settings/profile`): ubah **Nama**, **Email**,
   **Telepon**, dan **Jabatan**, lalu **Simpan profil**. Nama 2–120 karakter;
   email harus valid dan unik; mengubah email mungkin memerlukan verifikasi.
   Toast sukses **Profil diperbarui.**
2. **Pengaturan → Kata sandi** (`/settings/password`): isi **Kata sandi saat
   ini**, **Kata sandi baru**, dan **Konfirmasi kata sandi baru**. Kata sandi
   baru 8–128 karakter dan harus cocok dengan konfirmasi. Sukses **Kata sandi
   diperbarui.**
3. **Pengaturan → Tampilan** (`/settings/appearance`): pilih **Tema** (**Terang**,
   **Gelap**, **Sistem**), **Bahasa** (**English** / **Bahasa Indonesia**), dan
   **Tema warna** (38 palet hasil generate; default Stripe). Perubahan disimpan
   sebagai cookie dan bahasa juga langsung mengubah antarmuka.
4. **Pengaturan → Keamanan** (`/settings/security`): kartu menampilkan
   **Autentikasi dua faktor** dengan **Nonaktif** pada seed dan **Aktifkan 2FA**.
   Mengaktifkan meminta **Konfirmasi kata sandi Anda.**, lalu menampilkan kode
   QR, rahasia manual, input **Kode 6 digit**, dan **Verifikasi kode**, diikuti
   kode cadangan sekali pakai. **Nonaktifkan 2FA** mengonfirmasi kata sandi saat
   ini. Autentikasi dua faktor nonaktif pada seed.

::: figure {#fig-ta-security src="assets/screenshots/id/desktop/settings-security-annotated.annotated.webp" alt="Layar pengaturan Keamanan dengan kartu dua faktor dikotaki sebagai 1 dan label autentikasi dua faktor" caption="Pengaturan keamanan dengan autentikasi dua faktor nonaktif"}
:::

::: callout {type="danger" title="Kode cadangan hanya ditampilkan sekali"}
Saat dua faktor diaktifkan, dialog mencantumkan kode cadangan dan memperingatkan
setiap kode hanya bekerja sekali. Salin ke tempat aman sebelum menutup dialog;
kode tidak ditampilkan lagi. Menonaktifkan 2FA memerlukan kata sandi saat ini.
:::

## Kehadiran mandiri dan permintaan koreksi {#tenant-admin-self-attendance-tasks}

1. Buka `/me/attendance` langsung. Halaman tidak memiliki pengalihan izin;
   halaman menyelesaikan karyawan tertaut `STC-00002`. Tanpa
   `hris.attendance.read`, bagian **Riwayat kehadiran** disembunyikan; tanpa
   `hris.leave.read`, bagian **Kuota cuti** dan tautan **Permintaan koreksi**
   disembunyikan.
2. Kartu **Hari ini** menampilkan tanggal lokal di zona waktu `Asia/Jakarta`;
   pada jam beku panduan tertulis `2026-01-01 · Asia/Jakarta`, lalu
   **Belum absen**, **Check-in —**, **Check-out —**,
   **Kerja 0 menit**, **Terlambat 0 menit**, **Mode kerja** (**Di kantor
   (WFO)** atau **Dari rumah (WFH)**), **Foto absensi** (foto diperlukan untuk
   absensi ini), **Lintang (opsional)** / **Bujur (opsional)** dengan teks
   petunjuk, serta tombol **Check-in** / **Check-out**. Absen memakai
   `POST /api/v1/attendance/check-in` atau `/check-out` dengan
   `Idempotency-Key`; kesalahan meliputi `CORRECTION_WINDOW_EXPIRED`,
   `GEOFENCE_NOT_CONFIGURED`, `OUTSIDE_GEOFENCE`, `WFH_NOT_ELIGIBLE`,
   `WFH_QUOTA_EXCEEDED`, `NO_OPEN_CHECK_IN`, `CAMERA_PERMISSION_REQUIRED`, dan
   pemeriksaan koordinat/foto di klien.
3. Buka `/me/attendance/corrections` langsung (atau ikuti tautan **Permintaan
   koreksi** saat terlihat). **Ajukan koreksi** meminta **Tanggal kerja**,
   **Jenis koreksi** (**Check-in hilang**, **Check-out hilang**, **Waktu
   salah**), **Waktu absensi yang diusulkan**, dan **Alasan**, lalu **Ajukan
   koreksi**. Sukses menampilkan **Permintaan koreksi telah diajukan.**
4. **Permintaan koreksi saya** mencantumkan **Tanggal kerja**, **Jenis**,
   **Status** (**Menunggu**, **Disetujui**, **Ditolak**, **Dikembalikan**,
   **Dibatalkan**), dan **Alasan**; pada seed bersih halaman menampilkan **Belum
   ada permintaan koreksi.** Tautan **Kembali ke kehadiran saya** kembali ke
   `/me/attendance`.

::: figure {#fig-ta-me-attendance-desktop src="assets/screenshots/id/desktop/me-attendance.webp" alt="Layar Kehadiran saya pada viewport desktop dengan kartu Hari ini menampilkan 2026-01-01 · Asia/Jakarta, Mode kerja, Foto absensi, dan kontrol Check-in" caption="Kehadiran mandiri pada jam beku (2026-01-01 · Asia/Jakarta)"}
:::

::: callout {type="note" title="Mengapa halaman ini terjangkau tanpa navigasi Saya"}
Grup sidebar `Saya` tersembunyi karena peran tidak memiliki `hris.self.read`
maupun `hris.attendance.read`, tetapi dua halaman kehadiran tidak mengalihkan
pada token tersebut. Keduanya adalah permukaan layanan mandiri khusus sesi yang
terikat pada karyawan tertaut; catat di onboarding meskipun tidak tampil di
sidebar atau daftar halaman cakupan statis.
:::

## API administrasi tenant {#tenant-admin-api-tasks}

Entri konfigurasi, definisi alur kerja, konfigurasi portal karier, unit
organisasi, nilai master, dan dokumen dikelola melalui `/api/v1` pada build ini
(tidak ada layar admin khusus untuk itu). Semua mutasi memerlukan cookie sesi
dan header `Idempotency-Key` baru atau bidang `client_request_id`. Contoh
memakai tenant `STC` hasil seed.

```json
POST /api/v1/config
Idempotency-Key: <fresh key>
{
  "area": "ATTENDANCE",
  "key": "late_tolerance_minutes",
  "value": 10,
  "reason": "Pilot tolerance for STC"
}
```

1. **Konfigurasi** — `GET /api/v1/config` mendaftar 35 kunci aktif (dengan
   `area`, `key`, `companyId`, `limit`, `cursor`); `GET
/api/v1/config?area=…&key=…` membaca satu nilai; `POST /api/v1/config`
   menambahkan baris berlaku tanggal baru dan mengaudit `CONFIG_UPDATED`.
   Pembacaan menyelesaikan override perusahaan → entri tenant → default kode.
   Area tak dikenal mengembalikan `422 VALIDATION_FAILED` dengan `area:
invalid_config_area`.
2. **Definisi alur kerja** — `GET /api/v1/workflow-definitions` mengembalikan
   lima definisi tenant (`LEAVE_REQUEST`, `ATTENDANCE_CORRECTION`,
   `EMPLOYMENT_EVENT`, `PAYROLL_ADJUSTMENT`, `DEVELOPMENT_PLAN`). `POST
/api/v1/workflow-definitions` melakukan upsert definisi menurut `type` dan
   JSON `config` tervalidasi berisi `steps` (`key`, `mode`, `approverSource`,
   `roleCode` opsional, `slaHours`, `escalateAfterHours`) dan
   `allowSelfApproval`; definisi tidak valid mengembalikan `VALIDATION_FAILED`
   dengan path yang gagal dan penulisan valid mengaudit
   `WORKFLOW_DEFINITION_UPDATED`. `GET /api/v1/workflows/[instanceId]` dapat
   dibaca peran ini melalui `hris.workflow.config` atau `hris.audit.read`;
   memulai, membatalkan, mendelegasikan, atau memutuskan instans butuh token
   atau kepemilikan tugas yang tidak dipegang peran.
3. **Pengaturan portal karier** — `GET /api/v1/hiring/config` mengembalikan
   `sources`, `defaultPipeline`, dan `publicStageLabels`. `PATCH
/api/v1/hiring/config` memperbarui `sources` dan `defaultPipeline` (butuh
   `hris.config.manage`, dipegang peran) serta `publicStageLabels` (butuh
   `hris.hiring.portal.manage`, juga dipegang). Sumber default `CAREER_PORTAL`,
   `REFERRAL`, `JOB_BOARD`, `SOCIAL`, `OTHER`; pipeline default `APPLIED`,
   `SCREENING`, `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`;
   label tahap publik default `applied: Diterima`, `screening: Sedang
ditinjau`, `interview: Wawancara`, `offer: Penawaran`, `hired: Diterima
kerja`, `rejected: Belum sesuai`, `withdrawn: Dibatalkan`. Daftar sumber
   kosong atau tahap `APPLIED`/`HIRED` hilang mengembalikan `VALIDATION_FAILED`
   / `PIPELINE_CONFIG_INVALID`.
4. **Organisasi dan data master** — `GET /api/v1/organization/tree`, `POST
/api/v1/organization/units`, `PATCH /api/v1/organization/units/[unitId]`,
   `GET/POST /api/v1/job-definitions`, `PATCH /api/v1/job-definitions/[id]`
   mencerminkan validasi layar. `GET /api/v1/job-definitions` membutuhkan
   `type` valid (`JOB_FAMILY`, `ROLE_CATEGORY`, `LEVEL`, `GRADE`,
   `EMPLOYMENT_TYPE`, `EMPLOYMENT_STATUS`); jenis tak dikenal mengembalikan 422.
5. **Dokumen** — `GET/POST /api/v1/documents`, `GET
/api/v1/documents/[id]`, `POST /api/v1/documents/[id]/versions`, `POST
/api/v1/documents/[id]/archive`, dan `POST
/api/v1/documents/[id]/download-token` memakai `hris.document.read`,
   `hris.document.upload`, dan `hris.document.manage`. Unggahan menerima tipe
   MIME yang diizinkan, dibatasi `DOCUMENTS.max_upload_mb` (10 MB), dan
   mendukung entitas terikat karyawan atau tenant; arsip menghormati legal hold
   dan aturan versi saat ini.

::: callout {type="note" title="Detail konfigurasi dan alur kerja"}
Bab [Kemampuan tenant](#tenant-admin-capabilities) mencantumkan kunci
konfigurasi seed, bidang definisi alur kerja, default konfigurasi rekrutmen,
aturan dokumen, dan permukaan khusus layanan.
:::

## Serah terima lintas modul {#tenant-admin-handoffs}

::: table {#tbl-ta-handoffs caption="Tindakan Admin Tenant dan efek hilirnya"}

| Tindakan                        | Efek hilir                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Buat pengguna / tetapkan peran  | Penetapan peran berlaku mengubah kumpulan izin pada permintaan berikutnya; sesi baru mewarisinya          |
| Tangguhkan atau cabut pengguna  | Semua sesi target langsung dihapus; masuk ditolak sampai diaktifkan kembali                               |
| Berikan atau perbarui cakupan   | Daftar karyawan, laporan, filter audit, dan cakupan dokumen menyelesaikan ke batas baru                   |
| Buat atau ubah peran tenant     | Pengguna yang ditetapkan peran menerima kumpulan izin baru pada permintaan berikutnya                     |
| Hapus peran tenant tak terpakai | Peran hilang dari daftar dan pemilih; peran yang ditetapkan tidak dapat dihapus                           |
| Ubah struktur organisasi        | Jabatan dan penempatan karyawan merujuk unit; arsip menyembunyikannya dari pilihan aktif                  |
| Buat atau ubah nilai master     | Layar jabatan dan orang menawarkan nilai pada pemilih Keluarga jabatan, Level, dan Grade                  |
| Perbarui entri konfigurasi      | Modul membaca nilai efektif terbaru saat permintaan; audit mencatat `CONFIG_UPDATED`                      |
| Upsert definisi alur kerja      | Proses cuti/koreksi/peristiwa baru memakai definisi aktif; instans terbuka menyimpan snapshot             |
| Perbarui konfigurasi portal     | Label tahap publik berubah untuk lamaran kandidat; audit mencatat `CONFIG_UPDATED`                        |
| Minta ekspor laporan            | `ReportExportJob` masuk antrean dan tampil di `/exports`; worker menghasilkan CSV/HTML; token kedaluwarsa |
| Simpan tampilan dibagikan       | Pengguna lain dengan izin laporan dapat menerapkannya; dievaluasi dengan cakupan mereka sendiri           |
| Ajukan koreksi kehadiran        | Membuat permintaan koreksi untuk `STC-00002` dan merutekannya lewat alur koreksi                          |
| Perbarui profil atau kata sandi | Pengguna sesi berubah segera; perubahan email menghapus verifikasi dan memicu percobaan email             |
| Aktifkan atau nonaktifkan 2FA   | Better Auth menyimpan faktor; masuk berikutnya membutuhkan TOTP atau kode cadangan                        |

:::
