# Referensi layar {#tenant-admin-screens}

Bab ini adalah tur bidang-per-bidang untuk setiap layar yang dapat dijangkau
Admin Tenant. Setiap bagian mencantumkan rute, guard, bidang dalam urutan baca,
aksi beserta token izinnya, serta keadaan memuat, kosong, galat, nonaktif, dan 403. Aturan navigasi bersama ada di [Navigasi dan model izin](#navigation-and-permissions).

## Dasbor {#tenant-admin-screen-dashboard}

**Rute** `/dashboard` · **Guard** tampilan admin saat `hris.identity.user.read`
(dipegang); selain itu tampilan profil pribadi · **Navigasi** Beranda → Dasbor.
**Bidang.** Empat kartu statistik: **Total pengguna** (12 di seed), **Pengguna
aktif** (12), **Menunggu persetujuan** (0), **Peran** (12). Dua grafik:
**Pengguna per peran** (akun dikelompokkan per peran) dan **Pertumbuhan pengguna
(30 hari)** (akun dibuat dalam 30 hari terakhir; teks kosong **Belum ada
data.**). Tabel **Pengguna terbaru** dengan **Nama**, **Peran**, **Status**,
**Dibuat**, plus **Lihat semua pengguna**. Tanpa `hris.identity.user.read`
halaman menampilkan kartu profil yang masuk dan tiga kartu ringkasan.
**Keadaan.** Memuat: skeleton `src/app/(app)/loading.tsx`, lalu kartu hasil
render server. Kosong: **Belum ada pengguna.** untuk pengguna terbaru; **Belum
ada data.** di grafik. Galat: batas galat segmen menampilkan **Terjadi
kesalahan** dengan **Coba lagi**. Nonaktif: tidak ada kontrol mutasi. 403:
dasbor tidak mengalihkan; ia jatuh ke tampilan pribadi saat token tidak ada.

## Pengguna {#tenant-admin-screen-users}

**Rute** `/admin/users` · **Guard** `hris.identity.user.read` · **Navigasi**
Administrasi → Pengguna.
**Bidang.** Aksi header **Buat pengguna** (`hris.identity.user.manage`) dan
**Muat ulang** (`hris.identity.user.read`). Panel filter **Cari pengguna**
(placeholder **Cari**, maks 120), **Status** (**Semua status**, **Menunggu
aktivasi**, **Aktif**, **Ditangguhkan**, **Dicabut**), **Tipe akun** (**Semua
tipe akun** plus 12 tipe: Admin Platform, Admin Tenant, HRD / Admin SDM,
Penggajian, Perekrut, Manajer Perekrutan, Manajer, Karyawan, Keuangan, Admin
Kehadiran, Auditor, Kandidat), **Terapkan filter**, **Hapus**. Kolom tabel
**Email**, **Nama** (dengan jabatan), **Tipe akun**, **Status**, **Peran** (kode
peran aktif dengan tooltip jendela berlaku, termasuk `LEAVE_HR_HEAD` untuk HR
Head), **Karyawan** (`STC-00002` untuk admin tenant yang masuk; `••••` untuk
setiap karyawan tertaut lainnya), **Aksi** menu baris. Tidak ada kartu **Sesi
penyamaran aktif** untuk peran ini.
Dialog buat **Buat pengguna** / **Siapkan akun dan tetapkan peran serta akses
awal.** bidang: **Karyawan** (tautan opsional; opsi `kode · nama`, disamarkan
untuk non-HR kecuali diri sendiri), **Nama** (2–120), **Email**, **Tipe akun**,
**Kata sandi awal** (petunjuk **Opsional. Minimal 8 karakter; akun tetap
menunggu hingga diaktifkan.**), daftar centang **Perusahaan** dengan petunjuk
**Pilih perusahaan yang dapat diakses akun ini.** (hanya `STC · STC`), daftar
centang **Peran** dengan petunjuk **Kosongkan untuk menetapkan peran Karyawan
default.** (12 peran), **Batal**, **Buat pengguna**. Dialog ubah **Ubah
pengguna** / **Perbarui detail kontak akun dan tipe akun.** bidang: **Nama**,
**Email**, **Tipe akun**, **Jabatan**, **Simpan perubahan**. Dialog tetapkan
peran: **Peran** (placeholder **Pilih peran**; 12 peran), **Perusahaan**
(placeholder **Semua perusahaan tenant**), **Berlaku mulai** (default hari ini),
**Berlaku sampai** (petunjuk **Kosongkan jika tanpa tanggal berakhir.**),
**Batal**, **Tetapkan peran**. Dialog cabut peran: **Penetapan** (penetapan
terbuka, label `kode peran · tanggal mulai`), **Berlaku sampai** (default hari
ini; petunjuk), **Batal**, **Cabut peran**. Dialog status: **Tangguhkan
{name}?** dengan **Akun tidak dapat masuk lagi dan semua sesinya dihapus.** /
**Tangguhkan akun**; **Cabut {name}?** dengan **Akun dicabut permanen dan semua
sesinya dihapus.** / **Cabut akun**.
**Aksi.** Menu baris: **Ubah**, **Aktifkan** (saat bukan ACTIVE), **Tangguhkan**
(saat bukan SUSPENDED), **Cabut** (saat bukan REVOKED), **Tetapkan peran**,
**Cabut peran** (nonaktif tanpa penetapan terbuka). Aksi status disembunyikan
untuk baris diri sendiri; Ubah dan Tetapkan peran muncul pada diri sendiri
tetapi penetapan peran diri ditolak server dengan `SELF_ESCALATION_FORBIDDEN`.
Setiap menu baris peran ini tidak memiliki item Samar.
**Keadaan.** Memuat: skeleton `src/app/(app)/admin/loading.tsx`. Kosong: **Tidak
ada pengguna yang cocok dengan filter.** dengan pembantu **Buat pengguna pertama
untuk memulai.** Galat: batas `admin/error.tsx`; aksi gagal menampilkan toast
atau `FormAlert` dengan pesan berkode (`errors.emailInUse`,
`SELF_ESCALATION_FORBIDDEN`, `errors.forbidden`, `CANNOT_MODIFY_SELF`,
`ROLE_ALREADY_ASSIGNED`, `ROLE_ALREADY_REVOKED`, `validation.effectiveWindow`,
`errors.EMPLOYEE_EMAIL_MISMATCH`). Nonaktif: **Cabut peran** nonaktif saat
pengguna tidak punya penetapan terbuka; **Muat ulang** nonaktif saat menunggu;
item status disembunyikan untuk keadaan tanpa efek dan diri sendiri. 403: tanpa
`hris.identity.user.read` mengalihkan ke `/403`.

## Peran {#tenant-admin-screen-roles}

**Rute** `/admin/roles` · **Guard** `hris.identity.role.read` (tombol Buat juga
butuh `hris.identity.role.manage` + `hris.identity.permission.read`) ·
**Navigasi** Administrasi → Peran.
**Bidang.** Header **Buat peran**. Kolom tabel **Nama** (tautan ke detail),
**Kode**, **Jenis** (**Sistem** / **Tenant**), **Deskripsi**, **Izin**
(jumlah), **Pengguna** (jumlah penetapan), **Aksi** (**Lihat peran**; untuk
peran tenant juga **Ubah peran** dan **Hapus peran**). Baris seed: 11 peran
sistem (`HRIS-ROLE-001` Platform / Super Admin 100 izin / 1 pengguna;
`HRIS-ROLE-002` Tenant Admin 23 / 1; `HRIS-ROLE-003` HRD / HR Admin 55 / 2;
`HRIS-ROLE-004` Payroll 21 / 1; `HRIS-ROLE-005` Recruiter 9 / 1;
`HRIS-ROLE-006` Hiring Manager 4 / 1; `HRIS-ROLE-007` Manager 15 / 1;
`HRIS-ROLE-008` Employee 12 / 1; `HRIS-ROLE-009` Finance 12 / 1;
`HRIS-ROLE-010` Attendance Admin 10 / 1; `HRIS-ROLE-011` Auditor 28 / 1) dan
peran tenant `LEAVE_HR_HEAD` Leave HR Head 1 izin / 1 pengguna.
Dialog buat **Buat peran tenant** / **Buat peran lokal tenant dengan kode
CUSTOM\_ dan pilih izinnya.** bidang: **Kode** (petunjuk **Harus diawali CUSTOM\_
dan hanya huruf besar, angka, atau garis bawah.**), **Nama** (petunjuk **Huruf
kecil, angka, dan garis bawah.**, 2–120), **Deskripsi** (maks 500), pemilih
**Izin** dengan pencarian **Cari izin...**, centang berkelompok, penghitung
**{count} dipilih**, petunjuk **Pilih minimal satu izin.**, **Batal**, **Buat
peran**. Dialog ubah **Ubah peran tenant** / **Perbarui nama, deskripsi, dan
izin peran.** menampilkan kode baca-saja dengan **Kode peran tidak dapat diubah
setelah dibuat.** dan **Simpan perubahan**. Dialog hapus **Hapus peran** /
**Hapus {name}? Tindakan ini tidak bisa dibatalkan.** / **Hapus peran**; pemicu
nonaktif dengan judul **Peran ini masih ditetapkan ke pengguna dan tidak dapat
dihapus.** saat dipakai.
**Keadaan.** Memuat: `admin/loading.tsx`. Kosong: **Belum ada peran.** Galat:
batas atau toast (`roleInUse`, `ROLE_CODE_IN_USE`, `immutableRole`,
`defaultRole`, `SELF_ESCALATION_FORBIDDEN`, `INVALID_PERMISSION`). Nonaktif:
peran sistem tanpa Ubah atau Hapus; Hapus `LEAVE_HR_HEAD` nonaktif karena satu
penetapan; Ubah/Hapus peran tenant butuh token kelola. 403: tanpa
`hris.identity.role.read` mengalihkan ke `/403`; Buat tersembunyi tanpa kelola +
baca izin.

## Detail peran {#tenant-admin-screen-role-detail}

**Rute** `/admin/roles/[id]` · **Guard** `hris.identity.role.read` ·
**Dicapai dari** nama peran atau **Lihat peran**.
**Bidang.** Header menampilkan **nama** peran, deskripsi (`—` jika kosong),
**Kembali ke peran**, dan untuk peran tenant yang dapat diubah **Ubah peran**
serta **Hapus peran**. Kartu ringkasan: **Kode**, **Jenis**, **Izin** (`{count} izin`), **Penetapan** (`{count} pengguna`). **Izin per modul** mengelompokkan setiap
kunci dan label izin dalam kartu modul (untuk `HRIS-ROLE-002`: AUDIT, CONFIG,
DOCUMENT, HIRING, IDENTITY, MASTER, NUMBERING, ORG, REPORT, WORKFLOW, PLATFORM
/ EXPORT dengan total 23). Peran sistem menampilkan kaki **Peran sistem
dibagikan ke semua tenant dan tidak dapat diubah atau dihapus.** `LEAVE_HR_HEAD`
menampilkan **Ubah peran** dan **Hapus peran** nonaktif dengan judul in-use.
Pemetaan kosong menampilkan **Peran ini tidak memiliki izin.**
**Keadaan.** Memuat: `admin/loading.tsx`. Kosong: teks daftar izin kosong.
Galat: id tak dikenal merender halaman 404 (**Halaman tidak ditemukan** /
**Halaman yang Anda cari tidak ada.** / **Kembali ke beranda**); mutasi gagal
menampilkan toast. Nonaktif: Ubah/Hapus tersembunyi untuk peran sistem; Hapus
nonaktif saat dipakai. 403: tanpa `hris.identity.role.read` mengalihkan ke
`/403`.

## Cakupan akses {#tenant-admin-screen-access}

**Rute** `/admin/access` · **Guard** `hris.identity.access.manage` ·
**Navigasi** Administrasi → Cakupan akses.
**Bidang.** Header **Hibah akses baru**. Kolom tabel **Pengguna** (nama dan
email), **Cakupan** (label tipe cakupan), **Target** (label unit organisasi dan
perusahaan atau **Seluruh batas**), **Berlaku mulai**, **Berlaku sampai** (`—`
saat terbuka), **Status** (**Efektif**, **Terjadwal**, **Kedaluwarsa**),
**Aksi** (**Ubah**). Baris seed mencakup Admin Tenant (`Tenant` / `Seluruh
batas` / 1 Jan 2024 / Efektif), Auditor (`Tenant`), Admin Platform (`Grup` /
`Seluruh batas`), peran perusahaan (`Perusahaan` / `STC · STC`), Manajer
(`Bawahan langsung` / `STC · STC`), dan Karyawan (`Sendiri` / `STC · STC`).
Dialog hibah **Berikan cakupan akses** / **Tambahkan cakupan berlaku tanggal
untuk pengguna terpilih.** bidang: **Pengguna** (placeholder **Pilih
pengguna**), **Tipe cakupan** (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`,
`COMPANY`, `TENANT`, `GROUP`), **Perusahaan** (placeholder **Semua perusahaan
tenant**; petunjuk **Opsional untuk cakupan perusahaan, sendiri, dan
departemen.**; hanya `STC · STC`), **Unit organisasi** (placeholder **Pilih
unit organisasi**; petunjuk **Wajib untuk cakupan departemen.**), **Berlaku
mulai**, **Berlaku sampai** (petunjuk **Kosongkan jika tanpa tanggal
berakhir.**), **Batal**, **Berikan cakupan**. Dialog perbarui mengubah bidang
yang sama kecuali pengguna dan berakhir dengan **Simpan perubahan**.
**Keadaan.** Memuat: `admin/loading.tsx`. Kosong: **Belum ada cakupan akses.**
dengan **Buat hibah akses pertama.** Galat: batas atau toast;
`validation.scopeTarget`, `validation.effectiveWindow`, `INVALID_SCOPE_COMPANY`,
`INVALID_SCOPE_ORG_UNIT`, dan `errors.forbidden` untuk `GROUP` atau aktor di
luar cakupan. Nonaktif: cakupan di luar batas terselesaikan tidak terdaftar;
pilihan GROUP diterima UI lalu ditolak server. 403: tanpa
`hris.identity.access.manage` mengalihkan ke `/403`.

## Log audit {#tenant-admin-screen-audit}

**Rute** `/admin/audit` · **Guard** `hris.audit.read` · **Navigasi**
Administrasi → Log audit.
**Bidang.** Pemberitahuan **Rekaman audit bersifat append-only dan tidak dapat
diubah atau dihapus.** Filter: **Pelaku** (pemilih 12 pengguna seed, `Nama ·
email`; **Semua pelaku**), **Aksi** (placeholder `mis. IDENTITY_USER_CREATED`),
**Tipe entitas** (placeholder `mis. User`), **ID entitas** (placeholder `ID
rekaman`), **Dari**, **Sampai**, **Terapkan filter**, **Hapus**. Kolom tabel
**Waktu**, **Pelaku** (nama · email atau `—`), **Aksi**, **Entitas** (`tipe ·
id`), **Detail** (**Tampilkan detail** / **Sembunyikan detail**). Baris
terbuka menampilkan **Alasan**, **ID permintaan**, **Alamat IP**, **Sensitif**
(**Ya** / **Tidak**), dan snapshot JSON **Sebelum** / **Sesudah** atau **Tidak
ada snapshot**. Paginasi **Sebelumnya** / **Berikutnya** dengan nomor halaman
dan label jumlah peristiwa.
**Keadaan.** Memuat: `admin/loading.tsx`. Kosong: **Tidak ada peristiwa audit yang cocok dengan filter.** dengan **Sesuaikan atau hapus filter.** Galat:
kursor tidak valid/kedaluwarsa menampilkan **Kursor halaman kedaluwarsa;
menampilkan halaman pertama.**; batas untuk galat server. Nonaktif: tidak ada
kontrol ubah atau hapus menurut desain. 403: tanpa `hris.audit.read`
mengalihkan ke `/403`; data tetap di tenant `STC`.

::: figure {#fig-ta-screen-audit src="assets/screenshots/id/desktop/admin-audit.webp" alt="Layar Log audit dengan filter pelaku, aksi, entitas, dan tanggal serta keadaan tabel audit kosong" caption="Filter log audit dengan pemberitahuan append-only dan keadaan kosong seed bersih"}
:::

## Struktur organisasi dan data master {#tenant-admin-screen-organization}

**Rute** `/organization` · **Guard** `hris.org.read`; tab Data master juga
butuh `hris.master.read`; tab Jabatan butuh `hris.position.read` (tidak
dipegang, sehingga tab tersembunyi dan `?tab=positions` mengalihkan `/403`) ·
**Navigasi** Orang → Organisasi.
**Bidang.** Hanya tab **Struktur organisasi** dan **Data master**. Tab struktur:
**Unit baru** (`hris.org.manage`); kartu dengan nama unit, lencana kode,
lencana tipe (Divisi / Departemen / Tim), keterisian (`{count} karyawan`), dan
lencana status saat tidak aktif, **Ubah** dan **Arsipkan**. Struktur seed:
Engineering (`ENG`, Divisi, 12 karyawan) → Platform (`PLATFORM`, Departemen, 0)
→ Platform Team (`PLATFORM_TEAM`, Tim, 0); Engineering → Product (`PRODUCT`,
Departemen, 0) → Product Team (`PRODUCT_TEAM`, Tim, 0). Dialog unit **Unit
organisasi baru** / **Tambahkan divisi, departemen, atau tim ke struktur
organisasi.** bidang: **Perusahaan** (pilih `STC · STC`), **Tipe**, **Kode**,
**Nama**, **Unit induk** (opsi **Tanpa induk (akar)**), **Batal**, **Buat unit**.
Dialog ubah **Ubah unit organisasi** / **Perbarui detail unit atau pindahkan ke
induk lain.** berakhir dengan **Simpan perubahan**. Tab data master: filter
**Tipe** (default Keluarga jabatan), **Nilai baru**, kolom tabel **Kode**,
**Nama**, **Peringkat**, **Induk**, **Deskripsi**, **Status** dengan **Ubah**
dan **Arsipkan**. Dialog master **Nilai master baru** / **Tambahkan nilai untuk
tipe master yang dipilih.** bidang: **Kode** (tersembunyi saat ubah),
**Peringkat** (bilangan bulat), **Nama**, **Deskripsi** (maks 1000), **Nilai
induk** (**Tanpa induk**), sakelar **Aktif**, **Batal**, **Buat nilai** /
**Simpan perubahan**. Arsip membuka konfirmasi **Arsipkan data ini?** /
**Arsipkan {name}? Data yang diarsipkan tetap tersimpan dalam riwayat tetapi
tidak lagi muncul untuk pilihan aktif.** / **Batal** / **Arsipkan**.
**Keadaan.** Memuat: `src/app/(app)/organization/loading.tsx`. Kosong: **Belum
ada unit organisasi**, **Belum ada nilai master untuk tipe ini** (misalnya
Kategori peran), masing-masing dengan teks pembantu. Galat: batas atau toast;
`ORG_CYCLE_DETECTED`, `ORG_DEPTH_EXCEEDED`, `ORG_UNIT_CODE_CONFLICT`,
`MASTER_IN_USE`, `NOT_FOUND`, `VALIDATION_FAILED`,
`organization.field.invalidRank`. Nonaktif: kontrol tulis tersembunyi tanpa
token kelola; Arsip butuh konfirmasi; tab Jabatan tidak ada. 403: tanpa
`hris.org.read` atau membuka data master tanpa `hris.master.read` mengalihkan
ke `/403`.

::: figure {#fig-ta-screen-org-masters src="assets/screenshots/id/desktop/organization-masters.webp" alt="Tab data master Organisasi dengan filter tipe, tombol Nilai baru, dan tabel nilai master keluarga jabatan" caption="Tab data master Organisasi dengan filter tipe Keluarga jabatan"}
:::

## Katalog laporan {#tenant-admin-screen-reports}

**Rute** `/reports` · **Guard** `hris.report.view` · **Navigasi** Laporan →
Laporan.
**Bidang.** Bagian dikelompokkan per modul dengan judul **Karyawan**,
**Kinerja**, **Identitas**, **Audit**. Setiap kartu menampilkan judul laporan,
kunci laporan bertitik, jumlah filter (`{count} filter`), dan **Buka laporan**. Empat
definisi terlihat:

- **Karyawan → Jumlah karyawan** (`employee.headcount`, 9 filter) — terlihat
  karena butuh `hris.report.view`.
- **Kinerja → Distribusi rating kinerja** (`performance.rating_distribution`,
  4 filter) — terlihat karena butuh `hris.report.view`; ditandai sensitif untuk
  ekspor.
- **Identitas → Tinjauan akses identitas** (`identity.access_review`, 6 filter)
  — terlihat melalui `hris.identity.user.read` atau `hris.audit.read`.
- **Audit → Peristiwa audit** (`audit.events`, 11 filter) — terlihat melalui
  `hris.audit.read`; ditandai sensitif untuk ekspor.
  **Keadaan.** Memuat: `src/app/(app)/reports/loading.tsx`. Kosong: **Tidak ada
  laporan yang tersedia** dengan **Peran Anda saat ini tidak memiliki laporan yang dapat dilihat.** Galat: batas `reports/error.tsx`. Nonaktif: tidak
  berlaku. 403: tanpa `hris.report.view` mengalihkan ke `/403`.

## Detail laporan {#tenant-admin-screen-report-detail}

**Rute** `/reports/[key]` · **Guard** `hris.report.view` plus izin definisi ·
**Dicapai dari** **Buka laporan**.
**Bidang.** Judul laporan header, **Kembali ke laporan**, **Simpan tampilan**
(`hris.report.view`), **Ekspor** (`hris.report.export`; laporan sensitif juga
butuh `hris.export`, dipegang). Kartu **Filter** dengan filter yang didukung
laporan, **Terapkan filter**, **Atur ulang**. Baris hasil: jumlah baris (`{count} baris`) dan **Per {time}**. Saat bidang disamarkan, peringatan **Beberapa
field disamarkan untuk peran Anda** mencantumkan kolom yang dihilangkan (**Nilai yang tidak dapat dibaca peran Anda dihilangkan: {fields}**). Kartu **Tampilan
tersimpan** menjelaskan **Tampilan pribadi bersifat personal. Tampilan
dibagikan mengevaluasi cakupan Anda sendiri saat diterapkan.**, mendaftar tiap
tampilan dengan nama, **Pribadi** / **Dibagikan** / **Dibagikan oleh pengguna
lain**, waktu pembaruan, **Terapkan**, **Ubah**, **Hapus** untuk pemilik, atau
**Belum ada tampilan tersimpan** / **Simpan filter saat ini untuk digunakan
kembali nanti.** Dialog **Simpan tampilan** bidang: **Nama tampilan**
(placeholder `mis. Staf Jakarta aktif`), **Visibilitas** (**Pribadi** /
**Dibagikan**), **Batal**, **Simpan tampilan** / **Simpan perubahan**;
membagikan butuh `hris.report.catalog.manage`. Dialog ekspor bidang: **Laporan**
(tetap di detail, dapat dipilih di Ekspor), **Format** (`CSV`, `HTML`),
**Batal**, **Minta ekspor**. Tabel hasil berjudul **Hasil {report}** dengan
label kolom dari definisi laporan. Konfirmasi hapus tampilan **Hapus tampilan
tersimpan?** / **Hapus "{name}"? Tindakan ini tidak dapat dibatalkan.** /
**Hapus tampilan**.
**Bidang per laporan (definisi terlihat).**

- `employee.headcount` — filter **ID unit organisasi**, **Status**, **ID jenis kepegawaian**, **Tanggal**, **Per tanggal**, **Dari**, **Sampai**, **Tahun**, **Tahun periode**; kolom **Month**, **Org Unit Id**, **Org Unit Code**, **Org
  Unit Name**, **Status**, **Employment Type Id**, **Employment Type Code**,
  **Headcount**; seed mengembalikan 1 baris `2026-12 · ENG · Engineering ·
ACTIVE · FULL_TIME · 12`.
- `performance.rating_distribution` — filter **ID siklus**, **Siklus**, **ID unit organisasi**, **ID perusahaan**; kolom **Cycle Id**, **Cycle Name**,
  **Org Unit Id**, **Org Unit Code**, **Org Unit Name**, **Rating** (disamarkan:
  butuh `hris.performance.cycle.read`), **Count**; seed mengembalikan 0 baris
  dan mencantumkan **Rating** di peringatan penyamaran.
- `identity.access_review` — filter **Tampilan**, **Tipe**, **Jenis**, **ID perusahaan**, **Kedaluwarsa dalam hari**, **Dalam hari**; kolom **Record Type**, **User Id**,
  **Name**, **Email**, **Status**, **Account Type**, **Roles**, **Role codes**,
  **Scopes**, **Scope Types**, **Company Ids**, **Expiring**, **Expires At**;
  seed mengembalikan 12 baris (satu per pengguna demo, termasuk baris `GROUP`
  Admin Platform dan baris `TENANT` Admin Tenant).
- `audit.events` — filter **ID pengguna aktor**, **Aktor**, **Aksi**, **Jenis entitas**, **Entitas**, **ID entitas**, **Dari**, **Sampai**, **Tanggal dari**, **Tanggal sampai**, **Batas**; kolom **Audit Event Id**, **Occurred At**, **Action**,
  **Entity Type**, **Entity Id**, **Actor User Id**, **Company Id**, **Request
  Id**, **Sensitive**, **Before**, **After**; seed mengembalikan 0 baris dan
  menampilkan keadaan kosong.
  **Keadaan.** Memuat: `reports/[key]/loading.tsx`. Kosong: **Tidak ada baris yang cocok** dengan **Sesuaikan filter atau hapus untuk
  melihat data sesuai cakupan lagi.** dan **Hapus filter** saat filter aktif;
  **Belum ada tampilan tersimpan**. Galat: kunci tak dikenal merender halaman 404;
  galat filter menampilkan **Filter tidak diterima** (`FILTER_NOT_ALLOWED`,
  `VALIDATION_FAILED`, `RANGE_TOO_LARGE`); penolakan izin definisi mengalihkan
  `/403`. Nonaktif: **Ekspor** nonaktif dengan alasan saat laporan tidak dapat
  berjalan, izin ekspor hilang, atau laporan sensitif tanpa `hris.export`. 403:
  tanpa `hris.report.view` atau izin definisi mengalihkan ke `/403`.

::: figure {#fig-ta-screen-report-detail src="assets/screenshots/id/desktop/reports-detail.webp" alt="Detail laporan Tinjauan akses identitas dengan filter, keadaan kosong tampilan tersimpan, dan tabel akses pengguna dua belas baris" caption="Detail laporan Tinjauan akses identitas dengan filter, tampilan tersimpan, dan dua belas baris seed"}
:::

## Ekspor {#tenant-admin-screen-exports}

**Rute** `/exports` · **Guard** `hris.report.view` DAN (`hris.report.export`
ATAU `hris.audit.read`) · **Navigasi** Laporan → Ekspor.
**Bidang.** Header **Kembali ke laporan** dan **Minta ekspor** (aktif karena
`hris.report.export` dipegang dan 4 laporan dapat diekspor; teks alasan
nonaktif ditampilkan saat tidak tersedia). Tabel berjudul **Pekerjaan ekspor**
dengan kolom **Laporan** (judul plus kunci bertitik), **Format**, **Status**
(**Dalam antrean**, **Berjalan**, **Siap**, **Gagal**, **Kedaluwarsa**),
**Baris**, **Diminta**, **Kedaluwarsa**, **Aksi** (**Unduh**). Halaman
**Pekerjaan lebih baru** / **Pekerjaan lebih lama** dan label **Menampilkan
{count} pekerjaan**. Dialog minta ekspor: **Laporan** (pilihan 4 laporan dapat
diekspor; placeholder **Pilih laporan**), **Format** (CSV/HTML), **Batal**,
**Minta ekspor**.
**Keadaan.** Memuat: `exports/loading.tsx`. Kosong: **Belum ada pekerjaan
ekspor** dengan **Minta ekspor dari laporan atau dari halaman ini.** dan
**Jelajahi laporan**. Galat: batas; galat unduhan **Artefak ekspor ini sudah
kedaluwarsa.** (`EXPORT_EXPIRED`) atau **Artefak ekspor belum siap.**
(`EXPORT_NOT_READY`). Nonaktif: **Minta ekspor** nonaktif dengan
**requiresExportPermission** atau **noReportsAvailable**; **Unduh** hanya untuk
pekerjaan **Siap**. 403: tanpa `hris.report.view`, atau tanpa token ekspor dan
audit, mengalihkan ke `/403`.

## Notifikasi {#tenant-admin-screen-notifications}

**Rute** `/notifications` · **Guard** sesi aktif (tanpa token izin) ·
**Navigasi** Pekerjaan → Notifikasi dan lonceng bilah atas.
**Bidang.** Toggle filter **Semua** / **Belum dibaca**, **Tandai semua dibaca**
(nonaktif saat jumlah belum dibaca 0). Setiap baris: garis aksen belum dibaca,
subjek (atau **Notifikasi**), isi (atau **Tidak ada isi pesan.**), cap waktu,
lencana **Belum dibaca** / **Sudah dibaca**, dan **Tandai dibaca** untuk item belum
dibaca. Paginasi notifikasi lebih lama dengan **Sebelumnya** / **Berikutnya**
dan **{count} notifikasi**.
**Keadaan.** Memuat: `notifications/loading.tsx`. Kosong: **Tidak ada
notifikasi** dengan **Semua beres. Peringatan baru akan muncul di sini.** dan
**Kembali ke dasbor**; belum dibaca menampilkan **Tidak ada notifikasi belum
dibaca** dengan **Anda sudah membaca semua notifikasi.** dan **Tampilkan semua
notifikasi**. Galat: `notifications/error.tsx` menampilkan **Gagal memuat notifikasi** / **Coba lagi**; tandai dibaca basi mengembalikan
`errors.conflictState`. Nonaktif: **Tandai semua dibaca** nonaktif saat belum
dibaca nol. 403: sesi mengalihkan ke `/login`; pengguna hanya melihat
notifikasinya sendiri.

## Pengaturan — Profil {#tenant-admin-screen-settings-profile}

**Rute** `/settings/profile` · **Guard** sesi aktif (tanpa token izin) ·
**Dicapai dari** menu akun/pengaturan atau `/settings`.
**Bidang.** Kartu **Profil** / **Perbarui informasi pribadi Anda.** bidang:
**Nama** (2–120 karakter), **Email** (alamat valid; petunjuk **Mengubah email
mungkin memerlukan verifikasi.**), **Telepon** (maks 40), **Jabatan** (maks
120), **Simpan profil**. Formulir divalidasi Zod dan mengirim
`updateProfileAction` untuk aktor yang masuk.
**Keadaan.** Memuat: kirim tertunda menampilkan spinner dan menonaktifkan
**Simpan profil**. Kosong: telepon dan jabatan boleh kosong; nama dan email
wajib. Galat: galat bidang dari `validation.*`; `FormAlert` menampilkan pesan
server berkode (misalnya `errors.emailInUse`). Nonaktif: tombol nonaktif saat
menyimpan. 403: tanpa token izin; sesi kedaluwarsa mengalihkan ke `/login`.

::: figure {#fig-ta-screen-profile src="assets/screenshots/id/desktop/settings-profile.webp" alt="Formulir profil Pengaturan dengan bidang Nama, Email, Telepon, dan Jabatan serta tombol Simpan profil" caption="Formulir pengaturan profil"}
:::

## Pengaturan — Kata sandi {#tenant-admin-screen-settings-password}

**Rute** `/settings/password` · **Guard** sesi aktif.
**Bidang.** Kartu **Kata sandi** / **Gunakan kata sandi yang kuat dan tidak
dipakai ulang.** bidang: **Kata sandi saat ini**, **Kata sandi baru**,
**Konfirmasi kata sandi baru**, **Perbarui kata sandi**. Kata sandi baru 8–128
karakter dan harus cocok dengan konfirmasi.
**Keadaan.** Memuat: spinner saat mengirim. Kosong: ketiga bidang wajib. Galat:
tidak cocok `validation.passwordMismatch`, panjang `validation.passwordLength`,
kata sandi saat ini salah `errors.incorrectPassword`. Nonaktif: kirim nonaktif
saat menunggu. 403: sesi mengalihkan ke `/login`.

::: figure {#fig-ta-screen-password src="assets/screenshots/id/desktop/settings-password.webp" alt="Formulir kata sandi Pengaturan dengan bidang kata sandi saat ini, baru, dan konfirmasi serta tombol Perbarui kata sandi" caption="Formulir pengaturan kata sandi"}
:::

## Pengaturan — Tampilan {#tenant-admin-screen-settings-appearance}

**Rute** `/settings/appearance` · **Guard** sesi aktif.
**Bidang.** Kartu **Tampilan** / **Pilih tampilan aplikasi.** kontrol: **Tema**
(**Terang**, **Gelap**, **Sistem**), **Bahasa** (**English** / **Bahasa
Indonesia**), **Tema warna** dengan deskripsi **Pilih palet untuk mode terang
dan gelap. Default-nya adalah palet bergaya Stripe.** dan 38 opsi radio hasil
generate (Stripe default pertama, AMOLED, Aura, Ayu, Carbonfox, varian
Catppuccin, Cobalt2, Cursor, Dracula, Everforest, Flexoki, GitHub, Gruvbox,
Kanagawa, Lucent Orng, Material, Matrix, Mercury, Monokai, Night Owl, Nord, One
Dark, …).
**Keadaan.** Memuat: kontrol mencerminkan cookie saat ini. Kosong: tidak
berlaku. Galat: nilai tema tidak valid diabaikan; penulisan locale
mengembalikan `ok: false` tanpa mengubah cookie. Nonaktif: tidak berlaku. 403:
sesi mengalihkan ke `/login`.

::: figure {#fig-ta-screen-appearance src="assets/screenshots/id/desktop/settings-appearance.webp" alt="Halaman tampilan Pengaturan dengan kontrol tema, bahasa, dan tema warna" caption="Halaman pengaturan tampilan dengan 38 tema warna"}
:::

## Pengaturan — Keamanan (2FA) {#tenant-admin-screen-settings-security}

**Rute** `/settings/security` · **Guard** sesi aktif.
**Bidang.** Kartu **Keamanan** / **Lindungi akun Anda dengan autentikasi dua
faktor.** dengan lencana status **Autentikasi dua faktor** (**Aktif** atau
**Nonaktif**) dan **Aktifkan 2FA** atau **Nonaktifkan 2FA**. Langkah 1 dialog
aktif menampilkan **Konfirmasi kata sandi Anda.** dan bidang kata sandi;
langkah 2 menampilkan **Pindai kode QR ini dengan aplikasi autentikator Anda.**,
rahasia manual **Atau masukkan rahasia ini secara manual.**, input **Kode 6
digit**, dan **Verifikasi kode**; setelah verifikasi dialog mencantumkan kode
cadangan dengan **Simpan kode cadangan ini di tempat aman. Setiap kode hanya
bisa dipakai sekali.** Dialog nonaktif meminta kata sandi saat ini.
**Keadaan.** Memuat: tombol dialog menampilkan spinner saat Better Auth
merespons. Kosong: tidak berlaku. Galat: kata sandi salah **Kata sandi Anda
salah.**; kode tidak valid **Kode itu tidak valid.**; `twoFactorNotEnabled`
saat menonaktifkan akun tanpa 2FA. Nonaktif: 2FA **Nonaktif** pada seed bersih;
tombol aktifkan tersedia. 403: sesi mengalihkan ke `/login`.

## Kehadiran mandiri {#tenant-admin-screen-me-attendance}

**Rute** `/me/attendance` · **Guard** URL langsung khusus sesi (tanpa
pengalihan; karyawan tertaut `STC-00002`) · **Navigasi** tidak ada untuk peran
ini.
**Bidang.** **Kehadiran saya** / **Lakukan check-in dan check-out, lihat riwayat
kehadiran, dan ajukan koreksi.** Kartu **Hari ini** menampilkan tanggal lokal di
zona waktu `Asia/Jakarta`; pada jam beku panduan tertulis
`2026-01-01 · Asia/Jakarta`, **Check-in
—**, **Check-out —**, **Kerja 0 menit**, **Terlambat 0 menit**, **Mode kerja**
(**Di kantor (WFO)**, **Dari rumah (WFH)**), **Foto absensi** (petunjuk **Foto
diperlukan untuk absensi ini.**), **Lintang (opsional)** / **Bujur (opsional)**
dengan petunjuk **Biarkan kosong untuk memakai lokasi perangkat. Bila browser
memblokir lokasi, masukkan koordinat secara manual.**, dan tombol **Check-in**
/ **Check-out**. Bagian **Riwayat kehadiran** dan **Kuota cuti** tidak ada
karena `hris.attendance.read` dan `hris.leave.read` tidak dipegang.
::: figure {#fig-ta-me-attendance-mobile src="assets/screenshots/id/mobile/me-attendance.webp" alt="Tampilan seluler Kehadiran saya dengan kartu Hari ini menampilkan 2026-01-01 · Asia/Jakarta" caption="Kehadiran saya pada viewport seluler (390 × 844)"}
:::
**Keadaan.** Memuat: `me/attendance/loading.tsx`. Kosong: jika tautan email
putus, **Belum ada data karyawan tertaut** dengan **Akun Anda belum tertaut ke
data karyawan. Hubungi HR untuk menautkannya.** Galat: pemeriksaan klien
**Ambil atau pilih foto sebelum absen.** dan **Masukkan lintang (-90 sampai 90)
dan bujur (-180 sampai 180) yang valid.**; penolakan lokasi **Lokasi tidak
dapat diambil. Izinkan akses lokasi lalu coba lagi.**; galat API
`CORRECTION_WINDOW_EXPIRED`, `GEOFENCE_NOT_CONFIGURED`, `OUTSIDE_GEOFENCE`,
`WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`, `NO_OPEN_CHECK_IN`,
`CAMERA_PERMISSION_REQUIRED`. Nonaktif: tombol menampilkan **Sedang check-in...**
/ **Sedang check-out...** saat menunggu. 403: tidak berlaku (halaman dirender
untuk sesi apa pun dengan karyawan tertaut); item sidebar Saya tetap tersembunyi.

## Koreksi kehadiran {#tenant-admin-screen-me-attendance-corrections}

**Rute** `/me/attendance/corrections` · **Guard** URL langsung khusus sesi ·
**Navigasi** tidak ada untuk peran ini.
**Bidang.** Header **Koreksi kehadiran** dengan deskripsi **Ajukan koreksi
untuk absensi yang hilang atau salah dan pantau statusnya.** dan **Kembali ke
kehadiran saya**. Kartu **Ajukan koreksi** / **Sebutkan absensi yang perlu
diperbaiki dan waktu yang seharusnya.** bidang: **Tanggal kerja**, **Jenis
koreksi** (**Check-in hilang**, **Check-out hilang**, **Waktu salah**), **Waktu
absensi yang diusulkan**, **Alasan**, **Ajukan koreksi**. Kartu **Permintaan
koreksi saya** kolom tabel **Tanggal kerja**, **Jenis**, **Status**, **Alasan**;
teks kosong **Belum ada permintaan koreksi.**
**Keadaan.** Memuat: `me/attendance/corrections/loading.tsx`. Kosong: **Belum
ada permintaan koreksi.**; tanpa karyawan tertaut menampilkan **Belum ada data
karyawan tertaut**. Galat: toast/FormAlert dari `createCorrectionAction`
(`CORRECTION_ALREADY_EXISTS`, `CORRECTION_WINDOW_EXPIRED`,
`VALIDATION_FAILED`, `errors.forbidden`); toast sukses **Permintaan koreksi
telah diajukan.** Nonaktif: tombol menampilkan **Mengirim...** saat menunggu.
403: tidak berlaku untuk karyawan tertaut seed.

## Halaman karier publik {#tenant-admin-screen-public}

**Rute** `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`,
`/careers/[tenant]/me/profile` · **Akses** halaman publik; `/me/profile`
memerlukan sesi dan hanya `CANDIDATE` tenant itu yang melihat data kandidat.
**Bidang dan keadaan.** Sesi Admin Tenant melihat **Posisi terbuka** dengan
**Area kandidat** dan kartu kosong **Belum ada posisi terbuka** pada tenant
`STC` seed. `/careers/STC/me/profile` menampilkan **Profil kandidat** dengan
kartu **Akun kandidat diperlukan** — **Area ini hanya tersedia untuk akun
kandidat pada portal karier ini.** Anonim `/careers/foo.bar` dialihkan 307 ke
`/login?next=…`; lowongan tak dikenal atau non-OPEN merender halaman 404.
Rincian bidang dan API lengkap ada di [Portal karier publik](#tenant-admin-public-careers).

## Halaman kesalahan dan status {#tenant-admin-screen-errors}

**Rute** `/403`, halaman 404, dan batas galat segmen · **Dicapai saat** guard
gagal, data hilang, atau galat server dilempar.
**Bidang.** `/403`: **403** besar, judul **Akses ditolak**, deskripsi **Anda
tidak punya izin untuk melihat halaman ini.**, tombol **Kembali ke dasbor**
(`/dashboard`). 404: **404**, judul **Halaman tidak ditemukan**, deskripsi
**Halaman yang Anda cari tidak ada.**, tombol **Kembali ke beranda** (`/`).
Batas galat: judul **Terjadi kesalahan**, deskripsi **Terjadi kesalahan tak
terduga. Coba lagi.**, tombol **Coba lagi**. Memuat: skeleton rute seperti
`admin/loading.tsx`, `reports/loading.tsx`, `exports/loading.tsx`,
`notifications/loading.tsx`, `organization/loading.tsx`.
**Keadaan.** `/403` bersifat publik di `proxy.ts` sehingga dirender tanpa sesi.
Guard halaman mengalihkan ke `/403`; `requireActor` mengalihkan ke `/login` saat
tidak ada sesi; `/admin/roles/[id]` dan `/reports/[key]` tak dikenal merender 404. Kegagalan kelas 500 merender batas dengan **Coba lagi** dan dicatat dengan
id permintaan.
