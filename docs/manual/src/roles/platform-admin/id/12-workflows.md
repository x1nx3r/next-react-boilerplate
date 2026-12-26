# Alur kerja harian {#platform-admin-workflows}

Bab ini menelusuri tugas yang dijalankan Admin Platform sehari-hari. Setiap bagian mencantumkan langkah, kolom layar yang penting, token izin di balik aksi, dan status yang mungkin ditemui. Gambar memakai data demo hasil seed yang diambil untuk edisi ini.

## Masuk dan orientasi {#platform-admin-daily}

1. Buka `/login` lalu masuk dengan `platform@example.com` dan kata sandi `password`.
2. Aplikasi mengalihkan ke `/dashboard`. Pastikan empat kartu: **Total pengguna** (12), **Pengguna aktif** (12), **Menunggu persetujuan** (0), dan **Peran** (12).
3. Gunakan dua grafik untuk memastikan distribusi peran dan pertumbuhan 30 hari; keduanya membaca data demo hasil seed.
4. Buka **Pengguna terbaru** atau **Lihat semua pengguna** untuk menuju `/admin/users`.
5. Ganti bahasa lewat kontrol bahasa di bilah atas; pilihan disimpan di cookie `locale` dan bertahan antarhalaman.

::: figure {#fig-pa-dashboard src="assets/screenshots/id/desktop/dashboard-annotated.annotated.webp" alt="Dasbor dengan empat kartu ringkasan dikotakkan sebagai area 1, sidebar dikotakkan sebagai area 2, dan label penanda tabel pengguna terbaru" caption="Ringkasan dasbor dengan kartu ringkasan (1), sidebar (2), dan pengguna terbaru"}
:::

::: callout {type="tip" title="Tampilan deterministik"}
Tangkapan layar panduan menetapkan `theme=light`, `color-theme=default`, dan locale halaman agar gambar dapat direproduksi. Peramban Anda mungkin menampilkan tema warna berbeda dari **Pengaturan → Tampilan**.
:::

## Menyiapkan dan memelihara akun pengguna {#platform-admin-identity-tasks}

1. Buka **Administrasi → Pengguna** (`/admin/users`).
2. Saring dengan **Cari pengguna**, **Status**, dan **Tipe akun**, lalu pilih **Terapkan filter**; **Hapus** mengatur ulang.
3. Pilih **Buat pengguna**. Isi **Karyawan** (tautan opsional; mengisi nama dan email dari karyawan), **Nama**, **Email**, **Tipe akun**, **Perusahaan**, **Peran** (kosong berarti peran Karyawan default), dan **Kata sandi awal** (opsional, minimal 8 karakter; akun tetap menunggu hingga diaktifkan).
4. Pada menu baris gunakan **Ubah** untuk mengubah kontak atau tipe akun, **Aktifkan**, **Tangguhkan**, atau **Cabut** untuk status, **Tetapkan peran** / **Cabut peran** untuk penetapan peran berlaku tanggal, dan **Samar** untuk target aktif.
5. Tangguhkan dan cabut membuka dialog konfirmasi lalu langsung menghapus sesi target.

::: table {#tbl-pa-user-actions caption="Aksi baris pengguna dan token penjaganya"}

| Aksi                          | Tampil saat                                                                   | Aksi server dan token                          |
| ----------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------- |
| Ubah pengguna                 | `hris.identity.user.manage`                                                   | `updateIdentityUserAction`                     |
| Aktifkan / Tangguhkan / Cabut | token manage dan bukan diri sendiri; filter mencegah status sama              | `setIdentityUserStatusAction`                  |
| Tetapkan peran / Cabut peran  | `hris.identity.role.manage`                                                   | `assignUserRoleAction`, `revokeUserRoleAction` |
| Samar                         | tipe akun PLATFORM_ADMIN atau TENANT_ADMIN, target ACTIVE, bukan diri sendiri | `startImpersonationAction`                     |
| Muat ulang                    | `hris.identity.user.read`                                                     | `refreshIdentityUsersAction`                   |

:::

::: figure {#fig-pa-users src="assets/screenshots/id/desktop/admin-users-annotated.annotated.webp" alt="Layar Pengguna dengan panel filter dikotakkan 1, tabel pengguna dikotakkan 2, dan panah ke tombol Buat pengguna" caption="Daftar pengguna dengan filter (1), tabel akun (2), dan Buat pengguna"}
:::

::: callout {type="warning" title="Penyamaran berbatas waktu dan dicatat audit"}
Dialog mewajibkan alasan 5–500 karakter, durasi 1–60 menit, dan mode (`READ_ONLY` default atau `READ_WRITE`). Memulai sesi menulis `IMPERSONATION_STARTED` ke log audit dan menampilkan banner. Sesi hanya baca menolak semua mutasi. Hentikan sesi dari kartu sesi aktif atau banner penyamaran; penghentian menulis `IMPERSONATION_STOPPED`.
:::

## Mengelola peran dan pemetaan izin {#platform-admin-rbac-tasks}

1. Buka **Administrasi → Peran** (`/admin/roles`). Tabel mencantumkan **Nama**, **Kode**, **Jenis** (`Sistem` atau `Tenant`), **Deskripsi**, jumlah **Izin**, dan jumlah **Pengguna**.
2. Pilih nama peran untuk membuka `/admin/roles/[id]`. Halaman detail mengelompokkan izin per modul.
3. Buat peran lokal tenant dengan **Buat peran**: **Kode** harus diawali `CUSTOM_` (huruf besar, angka, garis bawah), **Nama** memakai huruf kecil, angka, dan garis bawah, dan minimal satu izin wajib dipilih.
4. Ubah atau hapus peran tenant dari daftar atau halaman detail. Peran yang masih ditetapkan ke pengguna tidak dapat dihapus (`roleInUse`).
5. Peran sistem dibagikan lintas tenant; halaman detailnya menampilkan **Peran sistem dibagikan ke semua tenant dan tidak dapat diubah atau dihapus**, tanpa kontrol ubah atau hapus.

::: figure {#fig-pa-roles src="assets/screenshots/id/desktop/admin-roles-annotated.annotated.webp" alt="Layar Peran dengan tabel peran dikotakkan 1 dan panah ke tombol Buat peran" caption="Daftar peran dengan aksi peran tenant dan Buat peran"}
:::

::: callout {type="warning" title="Peran terlindungi"}
Sebelas peran kanonis (`HRIS-ROLE-001` sampai `HRIS-ROLE-011`) dan peran tenant `LEAVE_HR_HEAD` berasal dari seed. Perintah server menolak `SELF_ESCALATION_FORBIDDEN` jika Anda mencoba memberi peran atau izin ke diri sendiri, dan menolak `immutableRole` / `defaultRole` untuk peran terlindungi.
:::

## Memberikan dan memperbarui cakupan akses {#platform-admin-access-tasks}

1. Buka **Administrasi → Cakupan akses** (`/admin/access`). Setiap baris menampilkan **Pengguna**, **Cakupan**, **Target**, **Berlaku mulai**, **Berlaku sampai**, **Status** turunan (`Efektif`, `Terjadwal`, `Kedaluwarsa`), dan aksi **Ubah**.
2. Pilih **Hibah akses baru**. Pilih **Pengguna**, **Tipe cakupan**, **Perusahaan** dan **Unit organisasi** opsional, lalu **Berlaku mulai** dan **Berlaku sampai** opsional.
3. Target cakupan mengikuti aturan di bawah; kombinasi tidak valid mengembalikan `validation.scopeTarget` dan rentang terbalik mengembalikan `validation.effectiveWindow`.
4. Seed memberi satu cakupan untuk setiap pengguna demo: `Group` untuk `platform@example.com`, `Tenant` untuk admin tenant dan auditor, `Company` untuk peran perusahaan, `Own` untuk karyawan, dan `Direct reports` untuk manajer.

::: table {#tbl-pa-scope-rules caption="Aturan target tipe cakupan"}

| Tipe cakupan   | Syarat target                                                                           |
| -------------- | --------------------------------------------------------------------------------------- |
| OWN            | `companyId` optional; no org unit required; resolves to the actor's employee record     |
| DIRECT_REPORTS | `companyId` optional; resolves to active PRIMARY reports of the actor's employee record |
| DEPARTMENT     | `orgUnitId` required and must belong to the user's tenant; optional company             |
| COMPANY        | `companyId` optional; empty means all tenant companies                                  |
| TENANT         | Whole tenant boundary; no company or org unit target                                    |
| GROUP          | Whole group boundary; resolves the group's companies across tenants                     |

:::

::: figure {#fig-pa-access src="assets/screenshots/id/desktop/admin-access-annotated.annotated.webp" alt="Layar Cakupan akses dengan tabel cakupan dikotakkan 1 dan panah ke tombol Hibah akses baru" caption="Tabel cakupan akses dengan hibah berlaku tanggal"}
:::

## Menelusuri log audit {#platform-admin-audit-tasks}

1. Buka **Administrasi → Log audit** (`/admin/audit`). Halaman menyatakan rekaman bersifat append-only dan tidak dapat diubah atau dihapus.
2. Saring berdasarkan **Pelaku** (pemilih pengguna yang dapat dibaca), **Aksi** (misalnya `IDENTITY_USER_CREATED`), **Tipe entitas** (misalnya `User`), **ID entitas**, **Dari**, dan **Sampai**, lalu pilih **Terapkan filter**.
3. Buka baris dengan **Tampilkan detail** untuk melihat **Sebelum**, **Sesudah**, **Alasan**, **ID permintaan**, **Alamat IP**, dan **Sensitif** (`Ya`/`Tidak`).
4. Pindah halaman dengan **Sebelumnya** / **Berikutnya**; kursor kedaluwarsa menampilkan pemberitahuan dan kembali ke halaman pertama.
5. Seed bersih tidak memiliki peristiwa audit, sehingga halaman menampilkan status kosong `Tidak ada peristiwa audit yang cocok dengan filter.`; peristiwa muncul setelah mutasi teraudit seperti pembuatan pengguna, penetapan peran, atau penyamaran.

::: figure {#fig-pa-audit src="assets/screenshots/id/desktop/admin-audit-annotated.annotated.webp" alt="Layar Log audit dengan panel filter dikotakkan 1, hasil kosong dikotakkan 2, dan label append-only" caption="Filter log audit dan status kosong"}
:::

::: callout {type="note" title="Pembacaan audit terikat tenant"}
Meskipun Admin Platform memiliki cakupan `GROUP`, kueri audit difilter ke tenant asal aktor (`STC`). Peristiwa audit dari `TCN` atau `TCL` tidak dikembalikan layar ini; gunakan akun bercakupan tenant tersebut untuk jejaknya sendiri.
:::

## Memelihara organisasi, jabatan, dan data master {#platform-admin-org-tasks}

1. Buka **Orang → Organisasi** (`/organization`). Halaman memiliki tiga tab: **Struktur organisasi**, **Jabatan**, dan **Data master**.
2. **Struktur organisasi**: setiap kartu menampilkan nama unit, kode, tipe (`Divisi`, `Departemen`, `Tim`), dan keterisian karyawan. Gunakan **Unit baru** untuk membuat; **Ubah** untuk mengubah nama, kode, tipe, perusahaan, atau induk; **Arsipkan** untuk menghapus dari pilihan aktif. Pemindahan yang membuat siklus mengembalikan `ORG_CYCLE_DETECTED`; melebihi `max_org_depth` mengembalikan `ORG_DEPTH_EXCEEDED`; kode duplikat mengembalikan `ORG_UNIT_CODE_CONFLICT`.
3. **Jabatan**: pilih **Jabatan baru**, isi **Nama jabatan**, **Unit organisasi**, **Keluarga jabatan**, **Level**, **Grade**, dan **Status** opsional. Keterisian menghitung karyawan yang ditugaskan. Arsip ditolak saat jabatan tidak dapat diarsipkan.
4. **Data master**: pilih filter **Tipe** (`JOB_FAMILY`, `ROLE_CATEGORY`, `LEVEL`, `GRADE`, `EMPLOYMENT_TYPE`, `EMPLOYMENT_STATUS`), lalu **Nilai baru** dengan **Kode**, **Nama**, **Peringkat** (bilangan bulat), **Deskripsi**, **Nilai induk**, dan **Aktif`. Mengarsipkan nilai yang dipakai mengembalikan `MASTER_IN_USE`.

::: figure {#fig-pa-org src="assets/screenshots/id/desktop/organization-annotated.annotated.webp" alt="Layar Organisasi dengan tiga tab dikotakkan 1, panah ke Unit baru, dan label hierarki struktur" caption="Struktur organisasi dengan tab dan kontrol Unit baru"}
:::

## Menjalankan laporan, menyimpan tampilan, dan meminta ekspor {#platform-admin-report-tasks}

1. Buka **Laporan → Laporan** (`/reports`). Katalog hanya mencantumkan laporan yang izinnya dipegang peran, dikelompokkan per modul: Karyawan, Kehadiran & cuti, Penggajian, Perekrutan, Kinerja, Identitas, dan Audit.
2. Buka laporan, misalnya **Employee directory** (`/reports/employee.directory`). Isi hanya filter yang didukung laporan, pilih **Terapkan filter**; **Atur ulang** menghapusnya. Tabel hasil menampilkan **12 baris** untuk direktori hasil seed dan stempel waktu **Per**.
3. Simpan filter saat ini dengan **Simpan tampilan**. Isi **Nama tampilan** dan pilih **Pribadi** atau **Dibagikan** (membagikan memerlukan `hris.report.catalog.manage`). Terapkan, ubah, atau hapus tampilan tersimpan dari bagian **Tampilan tersimpan**; nama duplikat mengembalikan `REPORT_VIEW_CONFLICT`.
4. Pilih **Ekspor**, pilih **CSV** atau **HTML**, lalu kirim. Toast memastikan pekerjaan masuk antrean; buka **Ekspor** (`/exports`) untuk memantau status (`Dalam antrean`, `Berjalan`, `Siap`, `Gagal`, `Kedaluwarsa`) dan mengunduh artefak siap sebelum kedaluwarsa.
5. Kolom sensitif direktori karyawan (NIK, NPWP, BPJS, bank, gaji) memerlukan `hris.statutory.view` dan `hris.salary.view`; Admin Platform memegang keduanya, dan ekspor sensitif juga memeriksa `hris.export`.

::: figure {#fig-pa-report-catalog src="assets/screenshots/id/desktop/reports-catalog-annotated.annotated.webp" alt="Katalog Laporan dengan kartu laporan pertama dikotakkan 1 dan label bahwa laporan dikelompokkan per modul" caption="Katalog laporan dikelompokkan per modul"}
:::

::: figure {#fig-pa-report-detail src="assets/screenshots/id/desktop/reports-detail.webp" alt="Laporan Employee directory dengan formulir filter, bagian tampilan tersimpan, dan tabel dua belas baris karyawan hasil seed" caption="Laporan Employee directory dengan filter, tampilan tersimpan, dan hasil"}
:::

::: figure {#fig-pa-exports src="assets/screenshots/id/desktop/exports-annotated.annotated.webp" alt="Layar Ekspor dengan tombol Minta ekspor dikotakkan 1 dan panel pekerjaan kosong dikotakkan 2" caption="Daftar Ekspor dengan kontrol permintaan dan status kosong"}
:::

::: callout {type="warning" title="Ekspor asinkron dan kedaluwarsa"}
Ekspor yang diminta adalah pekerjaan latar belakang yang diproses pekerja `export.process`. Pekerjaan yang masih `Dalam antrean` atau `Berjalan` belum dapat diunduh (`EXPORT_NOT_READY`); artefak kedaluwarsa juga tidak dapat diunduh (`EXPORT_EXPIRED`). Minta ekspor baru jika tautan kedaluwarsa. URL unduhan adalah token bertanda tangan HMAC dan kedaluwarsa.
:::

## Meninjau persetujuan yang ditugaskan {#platform-admin-approval-tasks}

1. Buka **Pekerjaan → Persetujuan** (`/approvals`). Daftar hanya menampilkan tugas yang ditugaskan kepada Anda, dengan filter **Menunggu** dan **Selesai**.
2. Pilih **Tinjau** pada permintaan cuti atau koreksi kehadiran untuk membuka `/approvals/[id]`.
3. Halaman detail menampilkan ringkasan alur kerja, detail permintaan tertaut, daftar tugas, linimasa, dan riwayat keputusan.
4. Jika ada tugas menunggu yang ditugaskan kepada Anda, formulir **Keputusan** menerima **Setujui**, **Tolak**, atau **Kembalikan**. **Tolak** dan **Kembalikan** memerlukan komentar; mengirim tanpa komentar menampilkan `Komentar diperlukan untuk tolak atau kembalikan.`.
5. Persetujuan sendiri ditolak (`SELF_APPROVAL_FORBIDDEN`) saat definisi menetapkan `allowSelfApproval: false`, bahkan untuk Admin Platform.

::: figure {#fig-pa-approvals src="assets/screenshots/id/desktop/approvals.webp" alt="Layar Persetujuan dengan filter menunggu dan selesai serta daftar tugas kosong" caption="Daftar persetujuan untuk penyetuju yang masuk"}
:::

## Membaca dan membersihkan notifikasi {#platform-admin-notification-tasks}

1. Buka ikon lonceng di bilah atas atau **Pekerjaan → Notifikasi** (`/notifications`).
2. Gunakan **Semua** / **Belum dibaca** untuk menyaring; **Tandai semua dibaca** nonaktif saat jumlah belum dibaca nol.
3. Setiap baris menampilkan garis aksen belum dibaca, subjek (atau `Notifikasi`), isi (atau `Tidak ada isi pesan.`), dan tombol **Tandai dibaca** untuk item belum dibaca.
4. Seed bersih tidak memiliki notifikasi, sehingga halaman menampilkan **Tidak ada notifikasi** dengan aksi **Kembali ke dasbor**. Baris muncul saat templat notifikasi dalam aplikasi cocok dengan peristiwa.

::: figure {#fig-pa-notifications src="assets/screenshots/id/desktop/notifications-annotated.annotated.webp" alt="Layar Notifikasi dengan filter Semua dan Belum dibaca dikotakkan 1 dan panel kosong dikotakkan 2" caption="Halaman Notifikasi dengan filter dan status kosong"}
:::

## Memperbarui profil, kata sandi, tampilan, dan autentikasi dua faktor {#platform-admin-settings-tasks}

1. **Pengaturan → Profil** (`/settings/profile`): ubah **Nama**, **Email**, **Telepon**, dan **Jabatan**, lalu **Simpan profil**. Nama 2–120 karakter; email harus valid. Mengubah email mungkin memerlukan verifikasi.
2. **Pengaturan → Kata sandi** (`/settings/password`): masukkan **Kata sandi saat ini**, **Kata sandi baru**, dan **Konfirmasi kata sandi baru**. Kata sandi baru 8–128 karakter dan harus cocok dengan konfirmasi.
3. **Pengaturan → Tampilan** (`/settings/appearance`): pilih **Tema** (`Terang`, `Gelap`, `Sistem`), **Bahasa** (`EN`/`ID`), dan **Tema warna**. Perubahan disimpan sebagai cookie.
4. **Pengaturan → Keamanan** (`/settings/security`): pilih **Aktifkan 2FA**, konfirmasi kata sandi, pindai kode QR atau salin rahasia manual, masukkan kode 6 digit, dan simpan kode cadangan. Untuk menonaktifkan, pilih **Nonaktifkan 2FA** dan konfirmasi kata sandi.
5. Dua faktor nonaktif pada seed (`Nonaktif`). Setelah aktif, `/login` mengalihkan ke `/two-factor` untuk kode TOTP atau kode cadangan.

::: figure {#fig-pa-security src="assets/screenshots/id/desktop/settings-security-annotated.annotated.webp" alt="Layar Pengaturan keamanan dengan kartu dua faktor dikotakkan 1 dan label autentikasi dua faktor" caption="Pengaturan keamanan dengan autentikasi dua faktor nonaktif"}
:::

::: callout {type="danger" title="Kode cadangan hanya tampil sekali"}
Saat dua faktor aktif, dialog menampilkan kode cadangan dan memperingatkan setiap kode hanya berlaku sekali. Salin ke tempat aman sebelum menutup dialog; kode tidak ditampilkan lagi. Menonaktifkan 2FA memerlukan kata sandi saat ini.
:::

## Administrasi grup: konfigurasi dan definisi alur kerja {#platform-admin-platform-tasks}

Entri konfigurasi, definisi alur kerja, dan delegasi dikelola lewat `/api/v1` pada build ini (tidak ada layar khusus). Kedua endpoint memerlukan cookie sesi untuk `platform@example.com` dan izin yang ditunjukkan di [permukaan API](#platform-admin-api-surface).

```json
POST /api/v1/config
Idempotency-Key: <kunci baru>
{
  "area": "ATTENDANCE",
  "key": "late_tolerance_minutes",
  "value": 10,
  "reason": "Toleransi pilot untuk STC"
}
```

1. Buat penimpaan konfigurasi dengan `area`, `key`, `value`, `companyId`, `effectiveFrom`, dan `reason` opsional. Pembacaan menyelesaikan penimpaan perusahaan → entri tenant → default kode. Penulisan menambahkan baris baru (riwayat disimpan) dan mencatat audit `CONFIG_UPDATED`.
2. Perbarui definisi alur kerja dengan `type` dan objek `config` tervalidasi berisi `steps` (masing-masing dengan `key`, `mode`, `approverSource`, serta `roleCode`, `slaHours`, `escalateAfterHours` opsional) dan `allowSelfApproval`. Definisi tidak valid mengembalikan `VALIDATION_FAILED` beserta path yang gagal.
3. Buat delegasi untuk penerima dan jendela waktu dengan `delegateUserId`, `startsAt`, `endsAt`, dan `reason`; delegasi tumpang tindih mengembalikan `DELEGATION_CONFLICT`.
4. Batalkan alur kerja lewat rute cancel atau `POST /api/v1/workflows/[instanceId]/cancel`; sesi penyamaran hanya baca tidak dapat menulis.

::: callout {type="note" title="Detail konfigurasi dan alur kerja"}
Bab [Kemampuan platform](#platform-admin-platform) mencantumkan setiap area dan kunci konfigurasi hasil seed, kolom definisi alur kerja, definisi hasil seed, dan templat penomoran.
:::

## Serah terima lintas modul {#platform-admin-handoffs}

::: table {#tbl-pa-handoffs caption="Aksi Admin Platform dan efek hilirnya"}

| Aksi                           | Efek hilir                                                                                                     |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Buat pengguna / tetapkan peran | Penetapan peran berlaku mengubah kumpulan izin pada permintaan berikutnya; sesi baru mewarisinya               |
| Tangguhkan atau cabut pengguna | Semua sesi target langsung dihapus; masuk ditolak                                                              |
| Berikan cakupan akses          | Daftar karyawan, laporan, dan filter audit diselesaikan ke cakupan baru                                        |
| Ubah struktur organisasi       | Jabatan dan penempatan karyawan merujuk unit; pengarsipan menyembunyikannya dari pilihan aktif                 |
| Buat nilai master              | Layar jabatan dan karyawan menawarkan nilai di pemilih Keluarga jabatan, Level, dan Grade                      |
| Perbarui entri konfigurasi     | Modul membaca nilai efektif terbaru saat permintaan; audit mencatat `CONFIG_UPDATED`                           |
| Upsert definisi alur kerja     | Permintaan cuti/koreksi/peristiwa baru memakai definisi aktif; instans terbuka mempertahankan snapshot         |
| Minta ekspor laporan           | `ReportExportJob` dalam antrean tampil di `/exports`; pekerja menghasilkan CSV/HTML; token unduhan kedaluwarsa |
| Simpan tampilan bersama        | Pengguna lain dengan izin laporan dapat menerapkannya; cakupan mereka sendiri yang dievaluasi                  |
| Mulai/hentikan penyamaran      | Banner tampil untuk aktor; setiap aksi dicatat audit; hanya baca memblokir penulisan                           |
| Templat kode karyawan          | Karyawan baru mengalokasikan kode berikutnya dari templat aktif; tabrakan dicoba ulang sekali                  |

:::

::: figure {#fig-pa-mobile-users src="assets/screenshots/id/mobile/admin-users.webp" alt="Tampilan seluler layar Pengguna dengan menu hamburger, panel filter, dan tabel pengguna bertumpuk" caption="Layar Pengguna pada viewport seluler (390 × 844)"}
:::
