# Referensi layar {#platform-admin-screens}

Bab ini adalah tur layar per kolom untuk setiap layar yang dapat dijangkau Admin Platform. Setiap bagian mencantumkan rute, penjaga, kolom dalam urutan baca, aksi beserta token izinnya, serta status memuat, kosong, kesalahan, nonaktif, dan 403. Aturan navigasi bersama ada di [Navigasi dan model izin](#navigation-and-permissions).

## Dasbor {#platform-admin-screen-dashboard}

**Rute** `/dashboard` · **Penjaga** tampilan admin saat `hris.identity.user.read`; selain itu tampilan profil pribadi · **Navigasi** Beranda → Dasbor.

**Kolom.** Empat kartu statistik: **Total pengguna** (12 pada seed), **Pengguna aktif** (12), **Menunggu persetujuan** (0), **Peran** (12). Dua grafik: **Pengguna per peran** (akun dikelompokkan per peran) dan **Pertumbuhan pengguna (30 hari)** (akun dibuat 30 hari terakhir; teks kosong **Belum ada data.**). Tabel **Pengguna terbaru** dengan **Nama**, **Peran**, **Status**, **Dibuat**, plus **Lihat semua pengguna**. Tanpa `hris.identity.user.read` halaman menampilkan kartu profil pengguna yang masuk (nama, email, peran, status, jabatan, telepon) dan tiga kartu ringkasan.

**Status.** Memuat: kerangka pemuatan rute dari `src/app/(app)/loading.tsx`, lalu kartu dirender server. Kosong: **Belum ada pengguna.** untuk pengguna terbaru; **Belum ada data.** di grafik. Kesalahan: batas kesalahan segmen menampilkan **Terjadi kesalahan** dengan **Coba lagi**. Nonaktif: tidak ada kontrol mutasi di layar ini. 403: dasbor tidak mengalihkan; ia beralih ke tampilan pribadi saat token tidak ada.

## Pengguna {#platform-admin-screen-users}

**Rute** `/admin/users` · **Penjaga** `hris.identity.user.read` · **Navigasi** Administrasi → Pengguna.

**Kolom.** Aksi header **Buat pengguna** (`hris.identity.user.manage`) dan **Muat ulang** (`hris.identity.user.read`). Panel filter **Cari pengguna**, **Status** (Semua status, Aktif, Menunggu aktivasi, Ditangguhkan, Dicabut), **Tipe akun** (semua tipe hasil seed), **Terapkan filter**, **Hapus**. Kolom tabel **Email**, **Nama** (dengan jabatan), **Tipe akun**, **Status**, **Peran** (kode peran termasuk penetapan berlaku), **Karyawan** (kode karyawan atau `••••••` tersamar), menu **Aksi** baris. Kartu tata kelola **Sesi penyamaran aktif** (untuk tipe akun admin) dengan kolom **Pelaku**, **Target**, **Dimulai**, **Berakhir**, **Mode**, dan **Hentikan**.

Kolom dialog Buat: **Karyawan** (tautan opsional; mengisi nama dan email), **Nama**, **Email**, **Tipe akun**, **Perusahaan** (daftar centang), **Peran** (daftar centang; kosong menetapkan Karyawan), **Kata sandi awal** (opsional, minimal 8). Dialog Ubah: **Nama**, **Email**, **Tipe akun**, **Jabatan**. Dialog Tetapkan peran: **Peran**, **Perusahaan** (opsional), **Berlaku mulai**, **Berlaku sampai**. Dialog Cabut peran: **Penetapan**. Dialog Samar: **Alasan** (5–500), **Durasi (menit)** (1–60, default 30), **Mode** (`READ_ONLY` default, `READ_WRITE`).

**Aksi.** Menu baris: Ubah pengguna, Aktifkan/Tangguhkan/Cabut, Tetapkan peran, Cabut peran, Samar. Tangguhkan dan Cabut memakai AlertDialog konfirmasi dan langsung menghapus sesi target.

**Status.** Memuat: kerangka `src/app/(app)/admin/loading.tsx`. Kosong: **Tidak ada pengguna yang cocok dengan filter.** dengan panduan **Hapus**; tanpa baris sama sekali, **Buat pengguna pertama untuk memulai.** Kesalahan: batas `admin/error.tsx`; aksi gagal menampilkan toast atau `FormAlert` berisi pesan berkode. Nonaktif: **Cabut peran** nonaktif saat pengguna tidak punya penetapan terbuka; Aktifkan/Tangguhkan/Cabut disembunyikan untuk diri sendiri dan status yang sama; Samar hanya tampil untuk tipe akun admin, target ACTIVE, dan bukan diri sendiri; **Muat ulang** nonaktif saat tertunda. 403: `hris.identity.user.read` hilang mengalihkan ke `/403`.

## Peran {#platform-admin-screen-roles}

**Rute** `/admin/roles` · **Penjaga** `hris.identity.role.read` · **Navigasi** Administrasi → Peran.

**Kolom.** Header **Buat peran** (hanya saat aktor memegang `hris.identity.role.manage` dan `hris.identity.permission.read`). Kolom tabel **Nama** (tautan ke detail), **Kode**, **Jenis** (Sistem / Tenant), **Deskripsi**, **Izin** (jumlah), **Pengguna** (jumlah penetapan), **Aksi** (**Lihat peran**, **Ubah peran**, **Hapus peran**). Dialog buat/ubah: **Nama**, **Label**, **Deskripsi**, **Kode** (`CUSTOM_…`, hanya baca setelah dibuat), pemilih **Izin** dengan pencarian, jumlah terpilih, dan minimal satu wajib. Dialog hapus mengonfirmasi nama peran.

**Status.** Memuat: `admin/loading.tsx`. Kosong: **Belum ada peran.** Kesalahan: batas atau toast (`roleInUse`, `ROLE_CODE_IN_USE`, `defaultRole`, `immutableRole`). Nonaktif/tersembunyi: peran sistem tidak menampilkan Ubah atau Hapus; peran tenant hasil seed `LEAVE_HR_HEAD` menampilkan Ubah dan Hapus; Hapus nonaktif atau ditolak saat peran dipakai. 403: `hris.identity.role.read` hilang mengalihkan ke `/403`; tombol Buat tersembunyi tanpa pasangan manage+permission.

## Detail peran {#platform-admin-screen-role-detail}

**Rute** `/admin/roles/[id]` · **Penjaga** `hris.identity.role.read` · **Dari** nama peran atau **Lihat peran**.

**Kolom.** Header menampilkan **nama** dan **deskripsi** atau kode peran, **Kembali ke peran**, dan untuk peran tenant yang dapat diubah **Ubah peran** serta **Hapus peran**. Kartu ringkasan: **Kode**, **Jenis**, jumlah **Izin** (`N izin`), jumlah **Penetapan** (`N pengguna`). **Izin per modul** mengelompokkan setiap kunci dan label izin. Peran sistem menampilkan pemberitahuan hanya baca **Peran sistem dibagikan ke semua tenant dan tidak dapat diubah atau dihapus.** Pemetaan kosong menampilkan **Peran ini tidak memiliki izin.**

**Status.** Memuat: `admin/loading.tsx`. Kosong: teks daftar izin kosong. Kesalahan: ID tidak dikenal menampilkan kartu 404 (`notFound()`); mutasi gagal memunculkan toast. Nonaktif: Ubah/Hapus tersembunyi untuk peran sistem dan operator hanya baca; Hapus ditolak saat dipakai. 403: `hris.identity.role.read` hilang mengalihkan ke `/403`.

## Cakupan akses {#platform-admin-screen-access}

**Rute** `/admin/access` · **Penjaga** `hris.identity.access.manage` · **Navigasi** Administrasi → Cakupan akses.

**Kolom.** Header **Hibah akses baru**. Kolom tabel **Pengguna** (nama dan email), **Cakupan** (label tipe cakupan), **Target** (label unit organisasi dan perusahaan, atau **Seluruh batas**), **Berlaku mulai**, **Berlaku sampai** (`—` saat terbuka), **Status** (`Efektif`, `Terjadwal`, `Kedaluwarsa`), **Aksi** (**Ubah**). Dialog hibah: **Pengguna**, **Tipe cakupan** (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, `TENANT`, `GROUP`), **Perusahaan** (opsional, placeholder **Semua perusahaan tenant**), **Unit organisasi** (wajib untuk departemen), **Berlaku mulai**, **Berlaku sampai** (kosong tanpa tanggal berakhir). Dialog ubah mengubah kolom yang sama kecuali pengguna.

**Status.** Memuat: `admin/loading.tsx`. Kosong: **Belum ada cakupan akses.** dengan **Buat hibah akses pertama.** Kesalahan: batas atau toast; target tidak valid `validation.scopeTarget`, rentang terbalik `validation.effectiveWindow`, perusahaan/unit tidak valid `INVALID_SCOPE_COMPANY` / `INVALID_SCOPE_ORG_UNIT`. Nonaktif: tidak ada kontrol ubah untuk cakupan di luar batas terselesaikan (tidak tercantum). 403: `hris.identity.access.manage` hilang mengalihkan ke `/403`.

## Log audit {#platform-admin-screen-audit}

**Rute** `/admin/audit` · **Penjaga** `hris.audit.read` · **Navigasi** Administrasi → Log audit.

**Kolom.** Pemberitahuan **Rekaman audit bersifat append-only dan tidak dapat diubah atau dihapus.** Filter: **Pelaku** (pemilih orang), **Aksi** (placeholder `mis. IDENTITY_USER_CREATED`), **Tipe entitas** (placeholder `mis. User`), **ID entitas** (placeholder `ID rekaman`), **Dari**, **Sampai**, **Terapkan filter**, **Hapus**. Kolom tabel **Waktu**, **Pelaku** (nama · email atau id), **Aksi**, **Entitas** (`tipe · id`), **Detail** (**Tampilkan detail** / **Sembunyikan detail**). Baris terbuka: **Sebelum**, **Sesudah**, **Alasan**, **ID permintaan**, **Alamat IP**, **Sensitif** (`Ya`/`Tidak`), atau **Tidak ada snapshot**. Paginasi **Sebelumnya** / **Berikutnya**; label jumlah peristiwa.

**Status.** Memuat: `admin/loading.tsx`. Kosong: **Tidak ada peristiwa audit yang cocok dengan filter.** dengan **Sesuaikan atau hapus filter.** Kesalahan: kursor tidak valid atau kedaluwarsa menampilkan peringatan **Kursor halaman kedaluwarsa; menampilkan halaman pertama.** lalu memuat ulang dari halaman pertama; batas untuk kesalahan server. Nonaktif: tidak ada kontrol ubah atau hapus secara desain. 403: `hris.audit.read` hilang mengalihkan ke `/403`; data audit bercakupan tenant asal.

## Pengaturan — Profil {#platform-admin-screen-settings-profile}

**Rute** `/settings/profile` · **Penjaga** sesi aktif (tanpa token izin) · **Dari** menu akun/pengaturan atau `/settings`.

**Kolom.** **Nama** (2–120 karakter), **Email** (alamat valid; petunjuk bahwa perubahannya mungkin memerlukan verifikasi), **Telepon**, **Jabatan**, **Simpan profil**. Formulir divalidasi Zod dan mengirim `updateProfileAction` untuk aktor yang masuk.

**Status.** Memuat: pengiriman tertunda menampilkan spinner dan menonaktifkan tombol. Kosong: kolom boleh kosong kecuali nama dan email. Kesalahan: kesalahan kolom dari `validation.*`; `FormAlert` menampilkan pesan server berkode (misalnya `errors.emailInUse`). Nonaktif: tombol nonaktif saat menyimpan. 403: tanpa token izin; sesi kedaluwarsa mengalihkan ke `/login`.

::: figure {#fig-pa-screen-profile src="assets/screenshots/id/desktop/settings-profile.webp" alt="Formulir profil Pengaturan dengan kolom Nama, Email, Telepon, dan Jabatan serta tombol Simpan profil" caption="Formulir pengaturan profil"}
:::

## Pengaturan — Kata sandi {#platform-admin-screen-settings-password}

**Rute** `/settings/password` · **Penjaga** sesi aktif.

**Kolom.** **Kata sandi saat ini**, **Kata sandi baru**, **Konfirmasi kata sandi baru**, **Perbarui kata sandi**. Kata sandi baru harus 8–128 karakter dan cocok dengan konfirmasi.

**Status.** Memuat: spinner saat mengirim. Kosong: ketiganya wajib. Kesalahan: tidak cocok `validation.passwordMismatch`, panjang `validation.passwordLength`, kata sandi saat ini salah `errors.incorrectPassword`. Nonaktif: kirim nonaktif saat tertunda. 403: sesi mengalihkan ke `/login`.

::: figure {#fig-pa-screen-password src="assets/screenshots/id/desktop/settings-password.webp" alt="Formulir kata sandi Pengaturan dengan kolom kata sandi saat ini, baru, dan konfirmasi" caption="Formulir pengaturan kata sandi"}
:::

## Pengaturan — Tampilan {#platform-admin-screen-settings-appearance}

**Rute** `/settings/appearance` · **Penjaga** sesi aktif.

**Kolom.** **Tema** (`Terang`, `Gelap`, `Sistem`), **Bahasa** (`EN`, `ID`), **Tema warna** (palet yang dihasilkan; default palet bergaya Stripe) beserta deskripsi.

**Status.** Memuat: kontrol preferensi mencerminkan cookie saat ini. Kosong: tidak berlaku. Kesalahan: nilai tema tidak valid diabaikan; penulisan locale mengembalikan `ok: false` tanpa mengubah cookie. Nonaktif: tidak berlaku. 403: sesi mengalihkan ke `/login`.

::: figure {#fig-pa-screen-appearance src="assets/screenshots/id/desktop/settings-appearance.webp" alt="Halaman tampilan Pengaturan dengan kontrol tema, bahasa, dan tema warna" caption="Halaman pengaturan tampilan"}
:::

## Pengaturan — Keamanan (2FA) {#platform-admin-screen-settings-security}

**Rute** `/settings/security` · **Penjaga** sesi aktif.

**Kolom.** Kartu **Keamanan** dengan lencana status **Autentikasi dua faktor** (**Aktif** atau **Nonaktif**) dan tombol **Aktifkan 2FA** atau **Nonaktifkan 2FA**. Dialog aktifkan langkah 1 meminta **Konfirmasi kata sandi Anda.**; langkah 2 menampilkan kode QR, rahasia manual, input **Kode 6 digit**, dan **Verifikasi kode**; kode cadangan dicantumkan dengan peringatan setiap kode berlaku sekali. Dialog nonaktifkan meminta kata sandi saat ini.

**Status.** Memuat: tombol dialog menampilkan spinner saat Better Auth merespons. Kosong: tidak berlaku. Kesalahan: kata sandi salah **Kata sandi Anda salah.**; kode tidak valid **Kode tersebut tidak valid.**; `twoFactorNotEnabled` saat menonaktifkan akun tanpa 2FA. Nonaktif: 2FA **Nonaktif** pada seed bersih; tombol aktifkan aktif. 403: sesi mengalihkan ke `/login`.

## Organisasi {#platform-admin-screen-organization}

**Rute** `/organization` · **Penjaga** `hris.org.read`; tab Jabatan juga memerlukan `hris.position.read` dan tab Data master `hris.master.read` · **Navigasi** Orang → Organisasi.

**Kolom.** Tab **Struktur organisasi**, **Jabatan**, **Data master**. Tab struktur: **Unit baru** (`hris.org.manage`), kartu dengan nama unit, kode, lencana tipe (Divisi/Departemen/Tim), keterisian (`N karyawan`), **Ubah**, **Arsipkan**. Dialog unit: **Perusahaan**, **Tipe**, **Kode**, **Nama**, **Unit induk** (atau **Tanpa induk (akar)**). Tab jabatan: **Jabatan baru**, kolom tabel **Nama jabatan**, **Unit organisasi**, **Keluarga jabatan**, **Level**, **Grade**, **Status**, **Keterisian**; kolom dialog **Nama jabatan**, **Unit organisasi**, **Keluarga jabatan**, **Level**, **Grade**, **Status**. Tab data master: filter **Tipe**, **Nilai baru**, tabel **Kode**, **Nama**, **Peringkat**, **Induk**, **Deskripsi**, **Status**; dialog **Kode**, **Nama**, **Peringkat**, **Deskripsi**, **Nilai induk**, **Aktif**. Arsipkan membuka dialog konfirmasi.

**Status.** Memuat: `src/app/(app)/organization/loading.tsx`. Kosong: **Belum ada unit organisasi**, **Belum ada jabatan**, **Belum ada nilai master untuk tipe ini**, masing-masing dengan baris bantuan. Kesalahan: batas atau toast; `ORG_CYCLE_DETECTED`, `ORG_DEPTH_EXCEEDED`, `ORG_UNIT_CODE_CONFLICT`, `MASTER_IN_USE`, `NOT_FOUND`, `VALIDATION_FAILED`. Nonaktif: kontrol tulis (`Unit baru`, **Jabatan baru**, **Nilai baru**, **Ubah**, **Arsipkan**) tersembunyi tanpa token manage yang cocok; Arsipkan memerlukan konfirmasi. 403: `hris.org.read` hilang, atau membuka tab tanpa token baca-nya, mengalihkan ke `/403`.

::: figure {#fig-pa-screen-positions src="assets/screenshots/id/desktop/organization-positions.webp" alt="Tab jabatan Organisasi dengan tabel jabatan dan tombol Jabatan baru" caption="Tab jabatan organisasi"}
:::

::: figure {#fig-pa-screen-masters src="assets/screenshots/id/desktop/organization-masters.webp" alt="Tab data master Organisasi dengan filter tipe dan tabel nilai master" caption="Tab data master organisasi"}
:::

## Katalog laporan {#platform-admin-screen-reports}

**Rute** `/reports` · **Penjaga** `hris.report.view` · **Navigasi** Laporan → Laporan.

**Kolom.** Bagian dikelompokkan per modul dengan judul **Karyawan**, **Kehadiran & cuti**, **Penggajian**, **Perekrutan**, **Kinerja**, **Identitas**, **Audit**. Setiap kartu menampilkan judul laporan, kunci laporan bertitik (misalnya `employee.directory`), jumlah filter (`N filter`), dan **Buka laporan**. Ke-13 definisi hasil seed terlihat untuk peran ini.

**Status.** Memuat: `src/app/(app)/reports/loading.tsx`. Kosong: **Tidak ada laporan tersedia** dengan **Peran Anda saat ini tidak memiliki laporan yang dapat dilihat.** Kesalahan: batas `reports/error.tsx`. Nonaktif: tidak berlaku. 403: `hris.report.view` hilang mengalihkan ke `/403`.

## Detail laporan {#platform-admin-screen-report-detail}

**Rute** `/reports/[key]` · **Penjaga** `hris.report.view` ditambah izin definisi itu sendiri · **Dari** **Buka laporan**.

**Kolom.** Header judul laporan, **Kembali ke laporan**, **Simpan tampilan** (`hris.report.view`), **Ekspor** (`hris.report.export`; laporan sensitif juga memerlukan `hris.export`). Kartu **Filter** hanya berisi filter yang didukung laporan (untuk `employee.directory`: **Search**, **Organization unit ID**, **Status**, **Employment type ID**), **Terapkan filter**, **Atur ulang**. Baris hasil: jumlah baris (`N baris`) dan **Per {time}**. Peringatan **Beberapa field disamarkan untuk peran Anda** mencantumkan field yang dihilangkan. Kartu **Tampilan tersimpan**: setiap tampilan menampilkan nama, **Pribadi** / **Dibagikan** / **Dibagikan oleh pengguna lain**, waktu pembaruan, **Terapkan**, **Ubah**, **Hapus**; header **Simpan tampilan** membuka dialog dengan **Nama tampilan** dan **Visibilitas** (pribadi/dibagikan; berbagi memerlukan `hris.report.catalog.manage`). Tabel hasil dengan kolom per laporan dan keterangan `Hasil {report}`. Dialog ekspor: **Laporan**, **Format** (`CSV`, `HTML`), **Minta ekspor**.

**Status.** Memuat: `reports/[key]/loading.tsx`. Kosong: **Tidak ada baris yang cocok** dengan **Hapus filter**; **Belum ada tampilan tersimpan**. Kesalahan: kunci tidak dikenal menampilkan 404; kesalahan filter menampilkan **Filter tidak diterima** (`FILTER_NOT_ALLOWED`, `VALIDATION_FAILED`, `RANGE_TOO_LARGE`); batas atau pengalihan pelaporan untuk kesalahan lain. Nonaktif: **Ekspor** nonaktif dengan alasan saat laporan tidak tersedia untuk filter, token ekspor hilang, atau laporan sensitif memerlukan `hris.export`. 403: `hris.report.view` atau izin definisi laporan hilang mengalihkan ke `/403`.

## Ekspor {#platform-admin-screen-exports}

**Rute** `/exports` · **Penjaga** `hris.report.view` DAN (`hris.report.export` ATAU `hris.audit.read`) · **Navigasi** Laporan → Ekspor.

**Kolom.** Header **Kembali ke laporan** dan **Minta ekspor** (nonaktif tanpa `hris.report.export` atau saat tidak ada laporan yang dapat diekspor, dengan alasan ditampilkan). Kolom tabel **Laporan**, **Format**, **Status** (`Dalam antrean`, `Berjalan`, `Siap`, `Gagal`, `Kedaluwarsa`), **Baris**, **Diminta**, **Kedaluwarsa**, **Aksi** (**Unduh**). Tombol halaman **Pekerjaan lebih baru** / **Pekerjaan lebih lama** dan jumlah pekerjaan.

**Status.** Memuat: `exports/loading.tsx`. Kosong: **Belum ada pekerjaan ekspor** dengan **Minta ekspor dari laporan atau dari halaman ini.** dan **Jelajahi laporan**. Kesalahan: batas; kesalahan unduhan menampilkan **Artefak ekspor ini sudah kedaluwarsa.** (`EXPORT_EXPIRED`) atau **Artefak ekspor belum siap.** (`EXPORT_NOT_READY`). Nonaktif: **Minta ekspor** nonaktif dengan `requiresExportPermission` atau `noReportsAvailable`; **Unduh** hanya untuk pekerjaan `Siap`. 403: `hris.report.view` hilang, atau token ekspor dan audit keduanya hilang, mengalihkan ke `/403`.

## Notifikasi {#platform-admin-screen-notifications}

**Rute** `/notifications` · **Penjaga** sesi aktif (tanpa token izin) · **Navigasi** Pekerjaan → Notifikasi dan lonceng bilah atas.

**Kolom.** Tombol filter **Semua** / **Belum dibaca**, **Tandai semua dibaca** (nonaktif saat jumlah belum dibaca 0). Setiap baris: garis aksen belum dibaca, subjek (atau **Notifikasi**), isi (atau **Tidak ada isi pesan.**), waktu, lencana status, dan **Tandai dibaca**. Paginasi untuk notifikasi lebih lama.

**Status.** Memuat: `notifications/loading.tsx`. Kosong: **Tidak ada notifikasi** dengan **Semua beres. Peringatan baru akan muncul di sini.** dan **Kembali ke dasbor**; pada mode belum dibaca **Tidak ada notifikasi belum dibaca** dengan **Tampilkan semua notifikasi**. Kesalahan: `notifications/error.tsx` menampilkan **Gagal memuat notifikasi** dengan **Coba lagi**; aksi tandai dibaca yang basi mengembalikan `conflictState` (notifikasi tidak lagi belum dibaca). Nonaktif: **Tandai semua dibaca** nonaktif saat nol belum dibaca. 403: sesi mengalihkan ke `/login`; pengguna hanya melihat notifikasinya sendiri.

## Persetujuan {#platform-admin-screen-approvals}

**Rute** `/approvals` · **Penjaga** sesi aktif; tautan Pekerjaan → Persetujuan memerlukan salah satu `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` (Admin Platform memegang keempatnya) · **Navigasi** Pekerjaan → Persetujuan.

**Kolom.** Filter **Status persetujuan** (`Menunggu`, `Selesai`). Setiap item menampilkan lencana jenis permintaan (**Permintaan cuti** atau **Koreksi kehadiran**), kolom khusus tipe (jenis cuti, tanggal, hari, status, alasan; atau tanggal kerja, jenis koreksi, waktu yang diusulkan, status), jatuh tempo, waktu dibuat, dan **Tinjau**. Hanya tugas yang ditugaskan ke aktor yang tercantum.

**Status.** Memuat: `approvals/loading.tsx`. Kosong: **Tidak ada persetujuan untuk ditinjau** dengan **Tugas yang ditugaskan kepada Anda tampil di sini saat permintaan membutuhkan keputusan.** Kesalahan: batas `approvals/error.tsx`. Nonaktif: **Tinjau** hanya untuk tugas dengan keputusan menunggu milik aktor; tugas selesai membuka detail hanya baca. 403: sesi mengalihkan ke `/login`; tugas penerima lain tidak pernah tampil.

## Detail persetujuan {#platform-admin-screen-approval-detail}

**Rute** `/approvals/[id]` · **Penjaga** `hris.leave.approve` di gerbang halaman; perintah keputusan memeriksa ulang tipe tugas dan kepemilikan · **Dari** **Tinjau**.

**Kolom.** Header **Detail persetujuan** dengan id alur kerja, **Kembali ke persetujuan**. Ringkasan **Alur kerja**: **Jenis permintaan**, **Status**, **Langkah saat ini**, **Diajukan oleh**, **Dimulai**, **Selesai**, **Dibatalkan**. **Detail permintaan** untuk cuti atau koreksi tertaut, atau **Detail permintaan tertaut tidak tersedia untuk peran Anda.** **Linimasa**, **Tugas persetujuan** (**Penerima tugas**, **Jatuh tempo**, status), **Riwayat keputusan**. Formulir **Keputusan**: **Komentar** (petunjuk **Diperlukan untuk tolak atau kembalikan.**), **Setujui**, **Tolak**, **Kembalikan**.

**Status.** Memuat: `approvals/[id]/loading.tsx`. Kosong: **Belum ada aktivitas alur kerja.**; jika tidak ada tugas menunggu, **Tidak ada tugas menunggu yang ditugaskan kepada Anda untuk permintaan ini.** dan formulir keputusan disembunyikan. Kesalahan: tolak/kembalikan tanpa komentar menampilkan **Komentar diperlukan untuk tolak atau kembalikan.** (`COMMENT_REQUIRED`); persetujuan sendiri menampilkan `SELF_APPROVAL_FORBIDDEN`; status basi menampilkan `CONFLICT_STATE`; id tidak dikenal menampilkan 404. Nonaktif: tombol nonaktif saat mengirim; formulir keputusan disembunyikan tanpa tugas menunggu. 403: sesi mengalihkan ke `/login`; tugas pengguna lain tidak dapat diputuskan.

## Direktori karyawan {#platform-admin-screen-people}

**Rute** `/people` · **Penjaga** `hris.employee.read` · **Navigasi** Orang → Direktori.

**Kolom.** Kotak cari (placeholder **Kode, nama, atau email**), **Karyawan baru** (`hris.employee.create`), petunjuk field tersamar bila relevan, penghitung hasil (`Menampilkan from-to dari total`), kolom tabel **Kode karyawan**, **Nama Lengkap**, **Unit organisasi**, **Jabatan**, **Status**. Setiap baris membuka `/people/[id]`. Kursor tidak valid menampilkan pemberitahuan dan kembali ke halaman pertama.

**Status.** Memuat: `people/loading.tsx`. Kosong: **Tidak ada karyawan ditemukan** dengan **Buat karyawan pertama untuk memulai.** Kesalahan: batas `people/error.tsx`. Nonaktif: **Karyawan baru** tersembunyi tanpa `hris.employee.create`. 403: `hris.employee.read` hilang mengalihkan ke `/403`.

::: figure {#fig-pa-screen-people src="assets/screenshots/id/desktop/people-directory.webp" alt="Tabel direktori karyawan dengan kode karyawan, nama, unit organisasi, jabatan, dan status hasil seed" caption="Daftar direktori karyawan"}
:::

## Rekaman karyawan dan karyawan baru {#platform-admin-screen-people-detail}

**Rute** `/people/[id]` (dinamis) dan `/people/new` · **Penjaga** `hris.employee.read` dan `hris.employee.create` · **Dari** baris direktori dan **Karyawan baru**.

**Kolom.** `/people/new` menampilkan **Karyawan baru** dengan **Kembali ke direktori** dan bagian identitas orang, rekaman karyawan, serta kepegawaian pra-boarding; kirim **Buat karyawan** (`hris.employee.create`) dengan label tertunda. `/people/[id]` menampilkan header karyawan (kode, nama legal, lencana status) dan bagian profil, kepegawaian, peristiwa kepegawaian berlaku tanggal (buat/batal dengan `hris.event.create`), penetapan atasan, dokumen, tugas onboarding (hasilkan/selesaikan/waive), dan linimasa. Field HR yang dapat diubah memerlukan `hris.employee.update`; field tersamar menampilkan petunjuk tersamar.

**Status.** Memuat: `people/[id]/loading.tsx`. Kosong: bagian onboarding atau peristiwa menampilkan bantuan kosongnya. Kesalahan: `people/[id]/error.tsx`; kontak duplikat `EMPLOYEE_DUPLICATE`, konflik kode `EMPLOYEE_CODE_CONFLICT`, templat hilang `EMPLOYEE_CODE_TEMPLATE_MISSING`, dokumen wajib `EVENT_DOCUMENT_REQUIRED`, tanggal efektif `EFFECTIVE_DATE_INVALID`. Nonaktif: kontrol ubah/buat/waive tersembunyi tanpa tokennya. 403: token hilang mengalihkan ke `/403`.

## Administrasi kehadiran {#platform-admin-screen-attendance}

**Rute** `/attendance` · **Penjaga** `hris.attendance.read` (dan token manage yang cocok untuk setiap tab) · **Navigasi** Orang → Kehadiran.

**Kolom.** Tab **Situs**, **Shift**, **Jadwal**; tautan ke **Hari kehadiran**, **Koreksi**, dan **Pengecualian**. Tab Situs kolom **Nama**, **Perusahaan**, **Alamat**, **Zona waktu**, **Geofence** (atau **Tanpa geofence**), **Status**; dialog **Perusahaan**, **Nama**, **Alamat**, **Zona waktu**, **Radius (m)**, **Lintang**, **Bujur**, **Aktif**. Tab Shift kolom **Kode**, **Nama**, **Perusahaan**, **Waktu**, **Istirahat**, **Toleransi terlambat**, **Status** serta **Melewati tengah malam**; dialog **Kode**, **Nama**, **Perusahaan**, **Waktu mulai**, **Waktu selesai**, **Melewati tengah malam**, **Menit istirahat**, **Menit toleransi terlambat**, **Aktif**. Tab Jadwal kolom **Karyawan**, **Shift**, **Berlaku mulai**, **Berlaku sampai**, **Hari kerja**, **Status**; dialog **Karyawan**, **Shift** (atau tidak ada), **Berlaku mulai**, **Berlaku sampai**, **Hari kerja**, **Aktif**. Setiap baris punya **Ubah** dan **Arsipkan** (dialog konfirmasi).

**Status.** Memuat: `attendance/loading.tsx`. Kosong: **Belum ada situs/shift/jadwal** dengan teks bantuan. Kesalahan: batas atau toast; `SITE_IN_USE`, `SHIFT_IN_USE`, `SHIFT_CODE_CONFLICT`, `SCHEDULE_OVERLAP`, kesalahan kolom (angka, koordinat, radius, waktu, jendela waktu, lewat tengah malam, tanggal, periode efektif, hari kerja wajib). Nonaktif: kontrol tulis tersembunyi tanpa `hris.attendance.site.manage`, `hris.attendance.schedule.manage`; Arsipkan memerlukan konfirmasi. 403: token baca atau tab hilang mengalihkan ke `/403`.

::: figure {#fig-pa-screen-attendance src="assets/screenshots/id/desktop/attendance-overview.webp" alt="Halaman administrasi kehadiran dengan tab Situs, Shift, dan Jadwal serta tautan administrasi" caption="Halaman administrasi kehadiran"}
:::

## Hari kehadiran, koreksi, massal, dan pengecualian {#platform-admin-screen-attendance-detail}

**Rute** `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`, `/corrections/[correctionId]/decision`, `/corrections/bulk` · **Penjaga** `hris.attendance.read`, `hris.attendance.correction.approve`, `hris.attendance.correction.admin`.

**Kolom.** Hari: filter **ID karyawan**, **Status**, **Dari**, **Sampai**, **Terapkan**; kolom **Tanggal kerja**, **Karyawan**, **Check-in**, **Check-out**, **Bekerja**, **Terlambat**, **Status**; tautan **Buka koreksi**. Koreksi: kartu permintaan **Tanggal kerja**, **Jenis koreksi** (check-in hilang, check-out hilang, waktu salah), **Waktu yang diusulkan**, **Alasan**, **Kirim**; kolom daftar **Tanggal kerja**, **Jenis**, **Karyawan**, **Alasan**, **Status**, **Aksi** (**Putuskan**); tautan ke massal. Keputusan: ringkasan, **Aksi** setujui/tolak/kembalikan, **Komentar** (petunjuk wajib untuk tolak/kembalikan). Massal: **Alasan**, input baris/JSON, **Dry run**, **Kirim**, ringkasan hasil. Pengecualian: filter **ID karyawan**, **Tanggal kerja**, **Status**, **Terapkan**; kolom **Tanggal kerja**, **Karyawan**, **Jenis**, **Terdeteksi pada**, **Status**, tautan **Koreksi**.

**Status.** Memuat: berkas `loading.tsx` terkait (`attendance/exceptions/loading.tsx`, `corrections/bulk/loading.tsx`, `corrections/[correctionId]/decision/loading.tsx`). Kosong: teks kosong per halaman. Kesalahan: batas; `CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `BATCH_LIMIT_EXCEEDED`, `REASON_REQUIRED`, `COMMENT_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `CONFLICT_STATE`. Nonaktif: Putuskan hanya untuk koreksi menunggu; massal memerlukan token admin. 403: token hilang mengalihkan ke `/403`.

## Halaman layanan mandiri (Saya) {#platform-admin-screen-me}

**Rute** `/me/profile`, `/me/attendance`, `/me/attendance/corrections`, `/me/leave`, `/me/leave/new`, `/me/payslips` · **Penjaga** `hris.self.read`, `hris.attendance.read`, `hris.leave.read`, `hris.leave.request`, `hris.payroll.payslip.read` (beberapa rute hanya sesi).

**Kolom.** Profil saya: ringkasan identitas dan kepegawaian hanya baca, field mandiri yang diaktifkan `self_service_fields` (telepon, alamat, kontak darurat, pendidikan), **Simpan perubahan**; foto hanya baca. Kehadiran saya: kartu **Hari ini** (status, **Check-in**, **Check-out**, **Bekerja**, **Terlambat**, **Mode kerja**, **Foto kehadiran**), koordinat opsional **Lintang**/**Bujur**, tabel riwayat kehadiran, kartu kuota cuti, tautan koreksi dan cuti. Koreksi saya: **Tanggal kerja**, **Jenis koreksi**, **Waktu pukul yang diusulkan**, **Alasan**, **Kirim koreksi**, kolom daftar **Tanggal kerja**, **Jenis**, **Status**, **Alasan**. Cuti saya: saldo (Tersedia, Hak, Terpakai, Menunggu, Dibawa maju, Kedaluwarsa), daftar permintaan dengan status dan **Batalkan permintaan**, tautan **Minta cuti**. Cuti baru: **Jenis cuti**, **Tanggal mulai**, **Tanggal akhir**, **Setengah hari**, **Jam**, **Alasan**, **Lampiran** (saat wajib), pratinjau kuota, **Kirim permintaan**. Slip gaji saya: daftar slip milik sendiri dan tautan detail.

**Status.** Memuat: setiap rute punya `loading.tsx` sendiri. Kosong: **Tidak ada rekaman karyawan tertaut** saat akun tidak cocok dengan karyawan; **Belum ada catatan kehadiran**, **Tidak ada saldo cuti tersedia**, **Belum ada permintaan cuti**, **Belum ada permintaan koreksi**. Kesalahan: batas `error.tsx` rute; `NO_OPEN_CHECK_IN`, `CAMERA_PERMISSION_REQUIRED`, `CORRECTION_WINDOW_EXPIRED`, `INSUFFICIENT_LEAVE_BALANCE`, `LEAVE_OVERLAP`, `ATTACHMENT_REQUIRED`, `NO_WORKING_DAYS`, `BACKDATING_NOT_ALLOWED`. Nonaktif: tombol check-in/out dan kirim nonaktif saat tertunda; edit mandiri tersembunyi saat peran tidak punya `hris.self.update` atau tidak ada field aktif. 403: token baca hilang mengalihkan ke `/403`; rute khusus sesi mengalihkan ke `/login` tanpa sesi.

::: figure {#fig-pa-screen-me-profile src="assets/screenshots/id/desktop/me-profile.webp" alt="Halaman Profil saya dengan ringkasan identitas hanya baca dan field layanan mandiri yang dapat diubah" caption="Halaman layanan mandiri Profil saya"}
:::

::: figure {#fig-pa-screen-me-payslips src="assets/screenshots/id/desktop/me-payslips.webp" alt="Halaman Slip gaji saya yang menampilkan riwayat slip gaji pengguna yang masuk" caption="Halaman Slip gaji saya"}
:::

## Periode dan proses penggajian {#platform-admin-screen-payroll}

**Rute** `/payroll` · **Penjaga** `hris.payroll.period.read` atau `hris.payroll.run.read` · **Navigasi** Penggajian → Periode & proses.

**Kolom.** Bagian **Periode penggajian** dan **Proses penggajian**. Tabel periode kolom **Bulan periode**, **Perusahaan**, **Tanggal cut-off**, **Status**, **Ditutup pada**; aksi buka/tutup periode (`hris.payroll.period.manage`) dengan dialog. Tabel proses kolom **Periode**, **Perusahaan**, **Tipe**, **Versi**, **Status**, **Karyawan**, **Bruto**, **Neto**; aksi **Lihat proses**; dialog buat proses (`hris.payroll.run.execute`).

**Status.** Memuat: `payroll/loading.tsx`. Kosong: **Belum ada periode penggajian** / **Belum ada proses penggajian** dengan teks bantuan; seed bersih tidak punya periode atau proses. Kesalahan: `payroll/error.tsx`; kesalahan periode/proses seperti `CONFLICT_STATE`, `INPUT_DATA_MISSING`, `FINANCE_APPROVAL_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `AMOUNT_MISMATCH`. Nonaktif: kontrol buat/buka/tutup tersembunyi tanpa tokennya; aksi tampil sesuai status proses. 403: token baca hilang mengalihkan ke `/403`.

::: figure {#fig-pa-screen-payroll src="assets/screenshots/id/desktop/payroll-periods.webp" alt="Halaman Penggajian dengan bagian Periode penggajian dan Proses penggajian yang kosong" caption="Halaman periode dan proses penggajian"}
:::

## Detail proses, penyesuaian, dan slip gaji {#platform-admin-screen-payroll-detail}

**Rute** `/payroll/runs/[id]`, `/payroll/adjustments`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]` · **Penjaga** `hris.payroll.run.read`, `hris.payroll.adjustment.read`, `hris.payroll.payslip.read`.

**Kolom.** Detail proses: **Kembali ke proses**, ringkasan proses (**Versi**, **Status**), **Langkah** (buat → hitung → verifikasi → setujui → sign-off keuangan → finalisasi → catat pembayaran), tabel **Populasi** (**Karyawan**, **Kelayakan**, **Snapshot pada**), tabel **Tinjauan** (**Karyawan**, **Komponen**, **Potongan**, **Biaya pemberi kerja**, **Bruto**, **Neto**, **Kelayakan**; pemberitahuan field tersamar), **Variansi**, **Bulanan**, tabel **Penyesuaian** (**Karyawan**, **Tipe**, **Jumlah**, **Alasan**, **Status**, **Dibuat pada**). Halaman penyesuaian: kolom **Karyawan**, **Proses**, **Tipe**, **Jumlah**, **Alasan**, **Status**, **Dibuat pada**, **Diterapkan pada**; dialog buat (`hris.payroll.adjust`). Daftar slip gaji: slip karyawan dalam cakupan (`hris.payroll.payslip.read`); rute detail dan cetak menampilkan slip. Aksi langkah: `calculateRunAction`, `verifyRunAction`, `approveRunAction`, `financeSignOffAction`, `finalizeRunAction`, `recordPayoutAction`.

**Status.** Memuat: `payroll/runs/[id]/loading.tsx`. Kosong: teks kosong populasi/tinjauan/penyesuaian; halaman penyesuaian menampilkan **Belum ada proses penggajian** bila belum ada. Kesalahan: batas; `INPUT_DATA_MISSING`, `FINANCE_APPROVAL_REQUIRED`, `AMOUNT_MISMATCH`, `SELF_APPROVAL_FORBIDDEN`, `ADJUSTMENT_ALREADY_EXISTS`, `CONFLICT_STATE`. Nonaktif: tombol langkah tersembunyi tanpa tokennya dan saat status proses tidak mengizinkan langkah; field tinjauan tersamar saat token gaji/statutori tidak ada (peran ini memegang keduanya). 403: token baca hilang mengalihkan ke `/403`.

## Lowongan perekrutan dan detailnya {#platform-admin-screen-hiring}

**Rute** `/hiring/vacancies` dan `/hiring/vacancies/[id]` · **Penjaga** `hris.hiring.vacancy.read` (aksi tulis `hris.hiring.vacancy.edit`) · **Navigasi** Rekrutmen → Lowongan.

**Kolom.** Daftar: **Cari lowongan** (judul atau deskripsi), filter status, **Lowongan baru**, tabel/kartu dengan judul, status, perusahaan, serta aksi **Lihat detail**, **Terbitkan**, **Tunda**, **Tutup**, **Arsipkan**. Dialog buat/ubah: detail peran dan konfigurasi perekrutan; konfirmasi terbitkan memperingatkan pipeline harus memuat tahap APPLIED dan HIRED serta kriteria scorecard. Detail: **Kembali**, ringkasan **Perusahaan**, **Jenis kepegawaian**, **Headcount**, **Manajer perekrutan**, **Unit organisasi**, **Jabatan**, **Status**, **Diterbitkan pada**; tabel **Pipeline** (**Urutan**, **Kunci tahap**, **Label tahap**, **Terminal**) dengan **Buka pipeline**; tabel **Scorecard** (**Urutan**, **Kunci kriteria**, **Label kriteria**, **Bobot**, **Skor maks**, **Izinkan lewati**); **Persyaratan**.

**Status.** Memuat: `hiring/loading.tsx` dan `hiring/vacancies/[id]/loading.tsx`. Kosong: **Belum ada lowongan** dengan teks bantuan; seed bersih tidak punya lowongan. Kesalahan: batas; `PIPELINE_CONFIG_INVALID`, `VALIDATION_FAILED`, pemberitahuan kursor tidak valid. Nonaktif: aksi buat/ubah/terbitkan/tunda/tutup/arsipkan tersembunyi tanpa `hris.hiring.vacancy.edit`. 403: `hris.hiring.vacancy.read` hilang mengalihkan ke `/403`.

::: figure {#fig-pa-screen-hiring src="assets/screenshots/id/desktop/hiring-vacancies.webp" alt="Halaman Lowongan dengan pencarian, filter status, dan daftar lowongan kosong" caption="Halaman lowongan perekrutan"}
:::

## Pipeline, kandidat, wawancara, dan penawaran perekrutan {#platform-admin-screen-hiring-detail}

**Rute** `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers` · **Penjaga** `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.hiring.offer.manage`.

**Kolom.** Papan pipeline: pemilih **Lowongan**, baris ringkasan, kolom tahap dengan **Pindah** (`hris.hiring.application.manage`). Kandidat: pencarian/filter, kolom tabel **Nama**, **Email**, **Telepon**, **Sumber**, **Lamaran**, **Dilamar pada**, **Lihat detail**; detail menampilkan lamaran, tahap saat ini, wawancara, dan scorecard, dengan aksi konversi (`hris.hiring.convert`). Wawancara: **Semua wawancara** / **Hanya mendatang**, filter status, kolom **Kandidat**, **Lowongan**, **Dijadwalkan pada**, **Durasi**, **Mode**, **Pewawancara**, **Status**; aksi jadwalkan/ubah/batalkan dan kirim scorecard (`hris.hiring.scorecard.submit`). Penawaran: filter status, kolom **Kandidat**, **Lowongan**, **Status**, **Gaji** (petunjuk tersamar tanpa tampilan gaji), **Tanggal mulai**, **Tanggal kedaluwarsa**, **Dikirim pada**, **Kanal**; aksi buat/kirim penawaran (`hris.hiring.offer.manage`); bagian **Templat penawaran** kolom **Nama**, **Aktif**, **Diperbarui pada** dengan buat/ubah templat.

**Status.** Memuat: berkas `hiring/**` terkait (`hiring/candidates/[id]/loading.tsx`). Kosong: **Tidak ada lowongan untuk ditampilkan**, **Belum ada kandidat**, **Belum ada wawancara**, **Belum ada penawaran**, **Belum ada templat** dengan teks bantuan; seed bersih tidak punya kandidat, wawancara, atau penawaran. Kesalahan: batas; `DUPLICATE_APPLICATION`, `STAGE_TRANSITION_INVALID`, `SCORECARD_INCOMPLETE`, `VACANCY_CLOSED`, `TEMPLATE_NOT_FOUND`, `CHANNEL_DISABLED`, `IDENTITY_AMBIGUOUS`. Nonaktif: aksi tersembunyi tanpa token manage yang cocok; kirim penawaran nonaktif saat tertunda. 403: token baca hilang mengalihkan ke `/403`.

## Siklus kinerja dan detailnya {#platform-admin-screen-performance}

**Rute** `/performance` dan `/performance/cycles/[id]` · **Penjaga** `hris.performance.cycle.manage` atau `hris.performance.calibrate` (plus `hris.performance.cycle.read` untuk grup navigasi) · **Navigasi** Kinerja → Siklus.

**Kolom.** Daftar: filter status, **Siklus baru**, kolom tabel **Perusahaan**, **Nama**, **Periode**, **Frekuensi**, **Skala**, **Kalibrasi**, **Status**, **Lihat detail**. Dialog buat/ubah: **Nama siklus**, **Perusahaan**, **Mulai periode**, **Akhir periode**, **Frekuensi**, **Skala penilaian**, bobot KPI/kompetensi, **Aktifkan kalibrasi**, **Aktifkan 360**; ubah hanya untuk siklus draf. Detail siklus: **Kembali**, ringkasan, **Peserta**, **Tujuan** (**Versi tujuan**), **Tinjauan**, **Distribusi**; aksi terbitkan, tutup, agregasi tinjauan (`hris.performance.cycle.manage`) dan kalibrasi (`hris.performance.calibrate`).

**Status.** Memuat: `performance/loading.tsx`. Kosong: **Belum ada siklus kinerja** dengan teks bantuan; seed bersih tidak punya siklus. Kesalahan: batas; `WEIGHT_CONFIG_INVALID`, `SCORE_OUT_OF_RANGE`, `ASSESSMENT_WINDOW_CLOSED`, `CALIBRATION_NOT_ENABLED`, `CONFLICT_STATE`. Nonaktif: buat/ubah tersembunyi tanpa cycle.manage; kalibrasi tersembunyi tanpa token calibrate; tombol mengikuti status siklus. 403: token penjaga hilang mengalihkan ke `/403`.

::: figure {#fig-pa-screen-performance src="assets/screenshots/id/desktop/performance-cycles.webp" alt="Halaman siklus kinerja dengan filter status dan daftar siklus kosong" caption="Halaman siklus kinerja"}
:::

## Kinerja saya, tim, kompetensi, pengembangan, dan karier {#platform-admin-screen-performance-detail}

**Rute** `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career` · **Penjaga** `hris.performance.cycle.read`, `hris.performance.assessment.manager` atau `hris.performance.goal.manage`, `hris.competency.gap.read`/`framework.manage`/`mapping.manage`, `hris.developmentplan.manage`, `hris.careerpath.manage`.

**Kolom.** Kinerja saya: **Pilih siklus**, tab **Tujuan**, **Penilaian diri**, **Tinjauan rekan**, **Hasil**, **Buka tinjauan tim**. Tinjauan tim: daftar laporan tim dengan **Tujuan**, **Diri**, **Manajer**, **Rekan**, **Nilai**; atur/ubah tujuan dan penilaian manajer. Kompetensi: tab untuk analisis celah, pemetaan, kerangka, dan kompetensi; dialog **Hitung celah** dan **Upsert** (kerangka, kompetensi, pemetaan). Pengembangan: daftar rencana, **Rencana baru** dengan item (**Jenis item**, **Tanggal target**, **Ukuran keberhasilan**, **Kompetensi**), **Kirim**, **Tutup** dengan **Catatan evaluasi**. Karier: pemilih **Karyawan**, ringkasan kesiapan, kriteria, celah kompetensi, peran berikutnya, jalur karier; **Jalur karier baru** dengan **Peran**, **Dari jabatan**, **Keluarga jabatan**, **Catatan**, **Aktif**.

**Status.** Memuat: `performance/loading.tsx`. Kosong: **Belum ada siklus terbit**, **Tidak ada anggota tim dalam cakupan**, daftar celah/pemetaan/kerangka/jalur kosong dengan bantuan. Kesalahan: batas; `ASSESSMENT_WINDOW_CLOSED`, `SCORE_OUT_OF_RANGE`, `WEIGHT_CONFIG_INVALID`, `VALIDATION_FAILED`. Nonaktif: formulir penilaian nonaktif di luar jendela penilaian atau tanpa token penilaian yang cocok; tombol kirim/tutup tersembunyi tanpa token manage. 403: token penjaga hilang mengalihkan ke `/403`.

## Halaman kesalahan dan status {#platform-admin-screen-errors}

**Rute** `/403`, halaman 404 not-found, dan batas kesalahan segmen · **Muncul saat** penjaga gagal, rekaman hilang, atau kesalahan server dilempar.

**Kolom.** `/403`: angka besar **403**, judul **Akses ditolak**, deskripsi **Anda tidak punya izin untuk melihat halaman ini.**, tombol **Kembali ke dasbor** (`/dashboard`). 404: **404**, judul **Halaman tidak ditemukan**, deskripsi **Halaman yang Anda cari tidak ada.**, tombol **Kembali ke beranda** (`/`). Batas kesalahan: judul **Terjadi kesalahan**, deskripsi **Terjadi kesalahan tak terduga. Coba lagi.**, tombol **Coba lagi**. Memuat: kerangka rute seperti `admin/loading.tsx`, `reports/loading.tsx`, `notifications/loading.tsx`.

**Status.** `/403` sendiri publik di `proxy.ts` sehingga tampil tanpa sesi. Penjaga halaman mengalihkan ke `/403`; `requireActor` mengalihkan ke `/login` saat tidak ada sesi; `/admin/roles/[id]` dan `/reports/[key]` tidak dikenal menampilkan 404. Kegagalan kelas 500 menampilkan batas dengan **Coba lagi** dan dicatat dengan ID permintaan.
