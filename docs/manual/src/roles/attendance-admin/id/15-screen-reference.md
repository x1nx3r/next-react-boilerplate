# Referensi layar {#attendance-admin-screens}

Bab ini adalah tur layar per layar untuk setiap layar yang dapat dijangkau
Admin Kehadiran. Setiap bagian memberikan rute, penjaga, field dalam urutan
baca, tindakan beserta token izinnya, serta keadaan memuat, kosong, galat,
nonaktif, dan 403. Aturan navigasi bersama ada di
[Navigasi dan model izin](#navigation-and-permissions).

## Dasbor {#attendance-admin-screen-dashboard}

**Rute** `/dashboard` · **Penjaga** tidak ada; merender tampilan statistik
admin hanya dengan `hris.identity.user.read`, selain itu tampilan profil
pribadi · **Navigasi** Beranda → Dasbor.
**Field (peran ini).** Kartu profil: inisial avatar **AA**, nama **Attendance
Admin**, email `attendance@example.com`, lencana peran **Attendance Admin**,
status **Aktif**, **Jabatan** **Attendance Administrator**, **Telepon** **—**.
Tiga kartu ringkasan: **Peran** (Attendance Admin), **Status** (Aktif),
**Keamanan** (Nonaktif). Tombol **Profil**, **Kata sandi**, **Keamanan**. Kartu
statistik admin, grafik peran, grafik pertumbuhan pengguna, dan tabel pengguna
terbaru tidak dirender karena peran tidak memiliki `hris.identity.user.read`.
**Keadaan.** Memuat: kerangka `src/app/(app)/loading.tsx`. Kosong: tidak
berlaku. Galat: batas galat segmen menampilkan **Terjadi kesalahan** dengan
**Coba lagi**. Nonaktif: tanpa kontrol mutasi. 403: tidak ada; halaman jatuh
ke tampilan pribadi.

## Direktori karyawan {#attendance-admin-screen-people}

**Rute** `/people` · **Penjaga** `hris.employee.read` · **Navigasi** Orang →
Direktori.
**Field.** Header **Direktori karyawan** dengan **Cari dan telusuri karyawan
sesuai cakupan akses Anda.** Filter: **Cari** (placeholder `Kode, nama, atau
email`), **Unit organisasi** (Semua unit organisasi, `ENG · Engineering`,
`PLATFORM · Platform`, `PLATFORM_TEAM · Platform Team`, `PRODUCT · Product`,
`PRODUCT_TEAM · Product Team`), **Status** (Semua status, Pra-bergabung,
Probation, Aktif, Masa pemberitahuan, Berakhir, Diarsipkan), **Terapkan** dan
**Bersihkan**. Petunjuk **Beberapa kolom disamarkan untuk peran Anda.** Kolom
tabel **Kode karyawan**, **Nama Lengkap**, **Unit organisasi**, **Jabatan**,
**Status**. Paginasi **Sebelumnya / Berikutnya** dan **Menampilkan 12 baris**
pada basis hasil seed.
**Penyamaran.** Hanya baris pelaku sendiri (`STC-00010 Attendance Admin`, unit
`ENG · Engineering`, status **Aktif**) yang tidak tersamar; 11 baris lain
menampilkan `••••` di setiap kolom. **Karyawan baru** tersembunyi karena peran
tidak memiliki `hris.employee.create`.
**Keadaan.** Memuat: kerangka muat rute. Kosong: **Belum ada karyawan** /
**Karyawan yang cocok dengan filter akan muncul di sini.** Peringatan kursor
tidak valid: **Kursor halaman tidak valid. Menampilkan halaman pertama.** Galat:
batas segmen atau toast berkode untuk kegagalan cakupan. 403: tanpa
`hris.employee.read` dialihkan ke `/403`.

::: figure {#fig-adm-screen-people src="assets/screenshots/id/desktop/people-directory.webp" alt="Direktori karyawan dengan kontrol cari dan filter, petunjuk kolom tersamar, dan 12 baris di mana hanya baris Attendance Admin yang tidak tersamar" caption="Direktori karyawan dengan baris tersamar"}

:::

## Data karyawan {#attendance-admin-screen-person}

**Rute** `/people/[id]` · **Penjaga** `hris.employee.read` · **Dijangkau
dari** tautan baris direktori.
**Field.** Header menampilkan nama legal (atau `••••` untuk data non-diri yang
tersamar), meta `{kode} · {status}`, dan **Kembali ke direktori**. Peringatan
penyamaran mencantumkan label field tersamar. Tab: **Profil**, **Linimasa**,
**Dokumen**, **Onboarding**. Kartu tab Profil: **Identitas** (Nama Lengkap, Nama
panggilan, Tanggal lahir, Jenis kelamin, Dokumen foto), **Kontak dan keluarga**
(Email pribadi, Telepon, Alamat, Status pernikahan, Tanggungan, Kontak darurat,
Pendidikan), **Statutori** (NIK, NPWP, Nomor BPJS Kesehatan, Nomor BPJS
Ketenagakerjaan), **Bank** (Nama bank, Nomor rekening, Nama pemilik rekening),
**Kepegawaian** (Kode karyawan, Status, Unit organisasi, Jabatan, Jenis
kepegawaian, Tanggal mulai, Tanggal berakhir, Tanggal akhir kontrak, Tanggal
akhir probation), **Garis pelaporan** (Atasan, Tipe, Dari, Sampai, Catatan).
**Dua keadaan langsung untuk peran ini.** Pada data pelaku sendiri
(`STC-00010`) nama/kode/unit/tanggal mulai terlihat dan hanya tujuh field
statutori dan bank tersamar `••••`. Pada karyawan hasil seed lain, header dan
setiap field identitas, kontak, administratif, statutori, dan bank adalah
`••••`, sementara tanggal kepegawaian dan garis pelaporan tetap terbaca. Tab
**Linimasa**, **Dokumen**, dan **Onboarding** merender **Tidak tersedia** /
**Anda tidak punya izin untuk melihat tab ini.** karena peran tidak memiliki
`hris.timeline.read`, `hris.document.read`, dan `hris.onboarding.read`.
**Keadaan.** Memuat: kerangka muat segmen. Kosong: nilai kosong menampilkan
`—`. Galat: id tak dikenal merender kartu 404; kegagalan cakupan dialihkan ke
`/403`. Nonaktif: tanpa kontrol ubah, event, atau dokumen untuk peran ini.

::: figure {#fig-adm-screen-person-self src="assets/screenshots/id/desktop/people-profile-self.webp" alt="Profil karyawan sendiri untuk Attendance Admin dengan field identitas, kontak, dan kepegawaian terlihat serta field statutori dan bank tersamar" caption="Data karyawan sendiri dengan field statutori dan bank tersamar"}

:::

::: figure {#fig-adm-screen-person-masked src="assets/screenshots/id/desktop/people-profile-masked.webp" alt="Data karyawan lain sepenuhnya tersamar dengan titik pengganti di field identitas, kontak, administratif, statutori, dan bank" caption="Data karyawan lain sepenuhnya tersamar untuk peran ini"}

:::

## Kehadiran — tab Lokasi {#attendance-admin-screen-attendance-sites}

**Rute** `/attendance` (tab bawaan) · **Penjaga** `hris.attendance.read` ·
**Navigasi** Orang → Kehadiran.
**Field.** Header **Administrasi kehadiran** dengan deskripsi **Kelola lokasi
kerja dan geofence, shift, serta jadwal karyawan.** Tombol header **Hari
kehadiran**, **Koreksi kehadiran**, **Pengecualian kehadiran**. Tab **Lokasi**,
**Shift**, **Jadwal**. Kolom tabel **Nama**, **Perusahaan**, **Alamat**, **Zona
waktu**, **Geofence**, **Status**, **Aksi**. Baris seed: `STC HQ`, `STC`,
`Karawang`, `Asia/Jakarta`, `-6.30470, 107.30000 · 150 m`, **Aktif**, **Ubah**,
**Arsipkan**. Baris tanpa geofence menampilkan **Tanpa geofence**.
**Dialog lokasi.** Field buat/ubah: **Perusahaan** (placeholder **Pilih
perusahaan**), **Nama**, **Alamat**, **Zona waktu** (bawaan `Asia/Jakarta`),
**Radius (m)** (bawaan 150), **Lintang**, **Bujur**, **Aktif**; tombol **Batal**,
**Buat lokasi** atau **Simpan lokasi**. Toast: **Lokasi dibuat.**, **Lokasi
diperbarui.**, **Lokasi diarsipkan.**
**Keadaan.** Memuat: `/attendance/loading.tsx`. Kosong: **Belum ada lokasi
kerja** / **Buat lokasi dengan geofence agar kehadiran dapat direkam.** Galat:
toast atau galat field formulir; `SITE_IN_USE`, `TENANT_SCOPE_VIOLATION`,
`VALIDATION_FAILED`. Nonaktif: **Buat/Ubah/Arsipkan** tersembunyi tanpa
`hris.attendance.site.manage`; **Arsipkan** tersembunyi pada baris yang sudah
diarsipkan. 403: tanpa `hris.attendance.read` dialihkan ke `/403`.

::: figure {#fig-adm-screen-attendance-sites-annotated src="assets/screenshots/id/desktop/attendance-sites-annotated.annotated.webp" alt="Tab Lokasi administrasi kehadiran beranotasi dengan aksi header, tab, tabel lokasi dan tombol Buat lokasi" caption="Tab Lokasi beranotasi: aksi header, tab, tabel lokasi dan Buat lokasi"}

:::

## Kehadiran — tab Shift {#attendance-admin-screen-attendance-shifts}

**Rute** `/attendance?tab=shifts` · **Penjaga** `hris.attendance.read`.
**Field.** Kolom tabel **Kode**, **Nama**, **Perusahaan**, **Waktu**,
**Istirahat**, **Toleransi terlambat**, **Status**, **Aksi**. Baris seed:
`DAY` / **Day Shift** / `STC` / `08:00–17:00` / `60 menit` / `0 menit` /
**Aktif**; `NIGHT` / **Night Shift** / `STC` / `20:00–05:00 (melewati tengah
malam)` / `60 menit` / `0 menit` / **Aktif**. Field **Dialog shift**: **Kode**,
**Nama**, **Perusahaan** (placeholder **Pilih perusahaan**; **Tanpa perusahaan
(seluruh tenant)**), **Jam mulai**, **Jam selesai**, **Melewati tengah malam**,
**Istirahat (menit)**, **Toleransi terlambat (menit)**, **Aktif**; tombol **Buat
shift** / **Simpan shift**. Toast **Shift dibuat.**, **Shift diperbarui.**,
**Shift diarsipkan.**
**Keadaan.** Memuat: `/attendance/loading.tsx`. Kosong: **Belum ada shift** /
**Buat shift agar jadwal dapat merujuk jam kerja.** Galat:
`SHIFT_CODE_CONFLICT`, `SHIFT_IN_USE`, `VALIDATION_FAILED` dengan pesan jendela
waktu. Nonaktif: kontrol tulis tersembunyi tanpa
`hris.attendance.schedule.manage`. 403: sama seperti Lokasi.

::: figure {#fig-adm-screen-attendance-shifts-annotated src="assets/screenshots/id/desktop/attendance-shifts-annotated.annotated.webp" alt="Tab Shift beranotasi menampilkan tombol Buat shift, baris DAY dan NIGHT dengan rentang waktu serta aksi Ubah dan Arsipkan per baris" caption="Tab Shift beranotasi"}

:::

## Kehadiran — tab Jadwal {#attendance-admin-screen-attendance-schedules}

**Rute** `/attendance?tab=schedules` · **Penjaga** `hris.attendance.read`.
**Field.** Kolom tabel **Karyawan**, **Shift**, **Mulai**, **Sampai**, **Hari
kerja**, **Status**, **Aksi**. Baris seed: `STC-00008 — Software Engineer`,
`DAY — Day Shift`, `2026-01-01`, `—`, **Senin, Selasa, Rabu, Kamis, Jumat**,
**Aktif**, **Ubah**, **Arsipkan**. Field **Dialog jadwal**: **Karyawan**
(placeholder **Pilih karyawan**), **Shift** (placeholder **Pilih shift**;
**Tanpa shift**), **Berlaku mulai**, **Berlaku sampai**, **Hari kerja** (tujuh
kotak centang Senin…Minggu), **Aktif**; tombol **Buat jadwal** / **Simpan
jadwal**. Toast **Jadwal dibuat.**, **Jadwal diperbarui.**, **Jadwal
diarsipkan.**
**Keadaan.** Memuat: `/attendance/loading.tsx`. Kosong: **Belum ada jadwal** /
**Tetapkan shift dan hari kerja untuk karyawan.** Galat: `SCHEDULE_OVERLAP`,
`VALIDATION_FAILED` (periode berlaku, hari kerja wajib). Nonaktif: kontrol
tulis tersembunyi tanpa `hris.attendance.schedule.manage`. 403: sama seperti
Lokasi.

::: figure {#fig-adm-screen-attendance-schedules-annotated src="assets/screenshots/id/desktop/attendance-schedules-annotated.annotated.webp" alt="Tab Jadwal beranotasi menampilkan tombol Buat jadwal dan baris jadwal karyawan hasil seed dengan hari kerja" caption="Tab Jadwal beranotasi"}

:::

## Hari kehadiran {#attendance-admin-screen-attendance-days}

**Rute** `/attendance/days` · **Penjaga** `hris.attendance.read` ·
**Dijangkau dari** tombol header **Hari kehadiran**.
**Field.** Header **Hari kehadiran**, deskripsi **Kehadiran harian yang
dihitung untuk karyawan dalam cakupan Anda.**, tombol **Permintaan koreksi**.
Kartu filter berjudul **Saring** dengan **ID karyawan**, **Dari**, **Sampai**,
**Status** (Semua status, Hadir, Terlambat, Tidak hadir, Cuti, Libur,
Pengecualian, Menunggu) dan **Saring**. Kolom tabel **Karyawan**, **Tanggal
kerja**, **Masuk**, **Keluar**, **Kerja (menit)**, **Terlambat (menit)**,
**Status**; waktu masuk/keluar diformat dalam zona waktu perusahaan karyawan.
**Keadaan.** Memuat: `/attendance/loading.tsx`. Kosong: **Tidak ada hari
kehadiran ditemukan.** Galat: `FormAlert` **Gagal memuat hari kehadiran:
{code}** untuk rentang tanggal tidak valid, terbalik, lebih dari 366 hari, atau
galat cakupan. Nonaktif: baca saja. 403: tanpa `hris.attendance.read` dialihkan
ke `/403`.

::: figure {#fig-adm-screen-attendance-days-annotated src="assets/screenshots/id/desktop/attendance-days-annotated.annotated.webp" alt="Halaman hari kehadiran beranotasi dengan tombol Permintaan koreksi, kartu filter dan pesan daftar kosong" caption="Halaman hari kehadiran beranotasi"}

:::

## Koreksi kehadiran {#attendance-admin-screen-attendance-corrections}

**Rute** `/attendance/corrections` · **Penjaga** `hris.attendance.read` ·
**Dijangkau dari** tombol **Permintaan koreksi**.
**Field.** Header **Koreksi kehadiran**, deskripsi **Ajukan dan lacak
permintaan koreksi kehadiran.**, tombol **Koreksi massal** (hanya dengan
`correction.admin`). Kartu permintaan **Ajukan koreksi** dengan **Tanggal
kerja**, **Jenis koreksi** (Check-in hilang, Check-out hilang, Waktu salah),
**Waktu absensi yang diusulkan**, **Alasan**, **Ajukan koreksi**. Kartu daftar
**Permintaan koreksi** dengan kolom **Karyawan**, **Tanggal kerja**, **Jenis**,
**Status**, **Alasan** (dan **Tindakan** hanya dengan `correction.approve`).
Banner selesai **Permintaan koreksi telah diajukan.**; banner galat **Gagal
menyelesaikan tindakan: {code}**.
**Keadaan.** Memuat: kerangka muat rute. Kosong: **Tidak ada permintaan koreksi
ditemukan.** Kode galat dari `createCorrection`: `VALIDATION_FAILED`,
`CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `FORBIDDEN_SCOPE`,
`NOT_FOUND`. Nonaktif: tanpa tautan Tinjau/putuskan karena peran tidak memiliki
`correction.approve`. 403: tanpa `hris.attendance.read` dialihkan ke `/403`.

::: figure {#fig-adm-screen-attendance-corrections-annotated src="assets/screenshots/id/desktop/attendance-corrections-annotated.annotated.webp" alt="Halaman koreksi kehadiran beranotasi dengan tombol Koreksi massal, formulir permintaan dan daftar permintaan koreksi" caption="Halaman koreksi kehadiran beranotasi"}

:::

## Pengecualian kehadiran {#attendance-admin-screen-attendance-exceptions}

**Rute** `/attendance/exceptions` · **Penjaga** `hris.attendance.read` ·
**Dijangkau dari** tombol **Pengecualian kehadiran**.
**Field.** Header **Pengecualian kehadiran**, deskripsi **Absensi yang hilang
dan pengecualian kehadiran untuk karyawan dalam cakupan Anda.**, tombol
**Kembali ke kehadiran** dan **Permintaan koreksi**. Kartu filter **Saring**:
**ID karyawan**, **Tanggal kerja**, **Status** (Semua status, Terbuka,
Menunggu, Disetujui, Ditolak, Dibatalkan) dan **Saring**. Kolom tabel
**Karyawan** (label `kode — nama`), **Tanggal kerja**, **Jenis** (Check-in
hilang, Check-out hilang), **Status**, **Terdeteksi** (diformat dalam zona
waktu perusahaan).
**Keadaan.** Memuat: `/attendance/exceptions/loading.tsx`. Kosong: **Tidak ada
pengecualian kehadiran** / **Pengecualian absensi hilang tampil di sini setelah
terdeteksi.** Galat: tanggal atau status tidak valid menghasilkan pesan galat
ternormalisasi; galat cakupan/tenant dialihkan ke `/403`. Nonaktif: baca saja.
403: tanpa `hris.attendance.read` dialihkan ke `/403`.

## Koreksi massal {#attendance-admin-screen-corrections-bulk}

**Rute** `/corrections/bulk` · **Penjaga** `hris.attendance.correction.admin` ·
**Dijangkau dari** tombol **Koreksi massal**.
**Field.** Header **Koreksi kehadiran massal**, deskripsi **Terapkan atau uji
koreksi admin dalam batch hingga 200 baris.**, tombol **Kembali ke koreksi**.
Field kartu formulir: **Alasan batch** (wajib), **Baris (JSON)** (textarea,
placeholder petunjuk array), kotak centang **Hanya uji coba**, **Kirim batch**.
Banner hasil: **Uji coba selesai: {applied} valid, {failed} tidak valid.** atau
**Batch {batchId}: {applied} diterapkan, {failed} gagal.**; banner galat
**Gagal menjalankan batch: {code}**.
**Keadaan.** Memuat: `/corrections/bulk/loading.tsx`. Kosong: tidak berlaku.
Galat: `VALIDATION_FAILED` untuk JSON/baris rusak, `REASON_REQUIRED`,
`BATCH_LIMIT_EXCEEDED`, hasil `FAILED` per baris dengan kode galat. Nonaktif:
tidak berlaku; penjaga gagal ke `/403` tanpa `correction.admin`.

::: figure {#fig-adm-screen-bulk-annotated src="assets/screenshots/id/desktop/corrections-bulk-annotated.annotated.webp" alt="Halaman koreksi kehadiran massal beranotasi dengan Alasan batch, Baris JSON, kotak Hanya uji coba dan tombol Kirim batch" caption="Formulir koreksi massal beranotasi"}

:::

## Kehadiran saya {#attendance-admin-screen-me-attendance}

**Rute** `/me/attendance` · **Penjaga** nav memerlukan `hris.attendance.read`
atau `hris.self.read`; halaman sendiri menyelesaikan konteks karyawan pelaku ·
**Navigasi** Saya → Kehadiran saya.
**Field.** Header **Kehadiran saya**. Kartu **Hari ini** menampilkan tanggal
dan zona waktu (`2026-01-01 · Asia/Jakarta` pada jam beku), lencana **Belum
absen** atau status hari, **Check-in**, **Check-out**, **Kerja**,
**Terlambat**, **Mode kerja** (`Di kantor (WFO)` / `Dari rumah (WFH)`), **Foto
absensi** (input berkas, petunjuk **Foto diperlukan untuk absensi ini.**), kolom
opsional **Lintang (opsional)** dan **Bujur (opsional)** dengan **Biarkan
kosong untuk memakai lokasi perangkat...**, serta tombol **Check-in** /
**Check-out**. Bagian **Riwayat kehadiran** mencantumkan hari terhitung
terakhir (kosong: **Belum ada data kehadiran**). Bagian **Kuota cuti**
menampilkan kartu saldo dengan **Periode {year}**, **Tersedia**, **Hak**,
**Terpakai**, **Menunggu**; tautan **Permintaan koreksi** dan **Cuti saya**.
**Keadaan.** Memuat: `/me/attendance/loading.tsx`. Kosong: tanpa data karyawan
menampilkan **Belum ada data karyawan tertaut**; pesan riwayat dan kuota seperti
di atas. Galat: toast untuk `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`,
`WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`, `CAMERA_PERMISSION_REQUIRED`,
`NO_OPEN_CHECK_IN`, `EMPLOYMENT_INACTIVE`. Nonaktif: **Check-in** nonaktif saat
check-in terbuka; **Check-out** nonaktif tanpa check-in; opsi **WFH** nonaktif
saat `wfh_enabled` false. 403: tidak ada pada rute itu sendiri.

::: figure {#fig-adm-screen-me-attendance-annotated src="assets/screenshots/id/desktop/me-attendance-annotated.annotated.webp" alt="Halaman kehadiran saya beranotasi dengan kartu absensi Hari ini, mode kerja, field foto dan koordinat, riwayat serta kuota" caption="Halaman kehadiran saya beranotasi"}

:::

## Cuti saya {#attendance-admin-screen-me-leave}

**Rute** `/me/leave` · **Penjaga** `hris.leave.read` · **Navigasi** Saya → Cuti
saya.
**Field.** Header **Cuti saya**, deskripsi **Lihat saldo cuti, ajukan
permintaan, dan batalkan bila rencana berubah.** Tanpa tombol **Ajukan cuti**
karena `hris.leave.request` tidak dimiliki. Kartu **Saldo cuti** per jenis:
Annual Leave (Periode 2026, Tersedia 12, Hak 12, Terpakai 0, Menunggu 0), Sick
Leave (0/0/0/0), Unpaid Leave (0/0/0/0); baris **Dibawa ke depan** dan **Akan
kedaluwarsa** opsional muncul hanya bila bukan nol. Daftar **Permintaan cuti
saya** menampilkan jenis, lencana status, rentang tanggal, hari, dan alasan;
teks kosong **Belum ada permintaan cuti** / **Ajukan cuti untuk melihatnya di
sini.**
**Keadaan.** Memuat: `/me/leave/loading.tsx`. Kosong: seperti di atas; tanpa
data karyawan menampilkan **Belum ada data karyawan tertaut**. Galat: batas
segmen. Nonaktif: kontrol ajukan dan batalkan tersembunyi. 403: tanpa
`hris.leave.read` dialihkan ke `/403`.

## Notifikasi {#attendance-admin-screen-notifications}

**Rute** `/notifications` · **Penjaga** hanya sesi · **Navigasi** Pekerjaan →
Notifikasi.
**Field.** Header **Notifikasi**, deskripsi **Pembaruan dan peringatan untuk
akun Anda.** Tautan filter **Semua** dan **Belum dibaca**, tombol **Tandai
semua dibaca** (nonaktif saat belum dibaca 0), label hitungan **{count}
notifikasi**. Tiap baris menampilkan judul (atau **Notifikasi**),
subjek/isi, status baca, dan **Tandai dibaca**. Paginasi **Sebelumnya /
Berikutnya**.
**Keadaan.** Memuat: kerangka muat rute. Kosong: **Tidak ada notifikasi** /
**Semua beres. Peringatan baru akan muncul di sini.**, **Kembali ke dasbor**;
kosong khusus belum dibaca: **Tidak ada notifikasi belum dibaca** / **Anda
sudah membaca semua notifikasi.** Galat: keadaan galat komponen **Gagal memuat
notifikasi** dengan **Coba lagi**. Nonaktif: **Tandai semua dibaca** nonaktif
saat nol belum dibaca. 403: tidak ada.

## Katalog laporan {#attendance-admin-screen-reports}

**Rute** `/reports` · **Penjaga** `hris.report.view` · **Navigasi** Laporan →
Laporan.
**Field.** Header **Laporan**, deskripsi **Jelajahi katalog laporan berdasarkan
modul. Hanya laporan dalam cakupan izin Anda yang ditampilkan.** Grup dan kartu
untuk peran ini: **Karyawan** — Direktori karyawan (`employee.directory`, 4
filter), Jumlah karyawan (`employee.headcount`, 9 filter); **Kehadiran & cuti**
— Rekap kehadiran (`attendance.recap`, 9 filter), Saldo cuti (`leave.balances`,
6 filter), Rekap cuti (`leave.recap`, 12 filter); **Kinerja** — Distribusi
rating kinerja (`performance.rating_distribution`, 4 filter). Setiap kartu
memiliki **Buka laporan**.
**Keadaan.** Memuat: `/reports/loading.tsx`. Kosong: **Tidak ada laporan
tersedia** / **Peran Anda saat ini tidak memiliki laporan yang dapat dilihat.**
Galat: batas segmen. Nonaktif: tidak berlaku. 403: tanpa `hris.report.view`
dialihkan ke `/403`.

## Detail laporan {#attendance-admin-screen-report-detail}

**Rute** `/reports/[key]` · **Penjaga** `hris.report.view` ditambah izin
laporan itu sendiri · **Dijangkau dari** kartu katalog.
**Field.** Header judul laporan dengan **Kembali ke laporan**, **Simpan
tampilan**, dan **Ekspor** (nonaktif untuk laporan sensitif tanpa `hris.export`,
dengan petunjuk di bawah header). Kartu **Filter** merender hanya filter yang
didukung laporan (misalnya Rekap kehadiran: **ID karyawan**, **Karyawan**,
**Dari**, **Sampai**, **Tanggal mulai**, **Tanggal akhir**, **Tanggal dari**,
**Tanggal sampai**, **Status**), **Terapkan filter** dan **Atur ulang**. Baris
ringkasan `{count} baris` dan **Per {time}** (jam beku merender `Per 1 Jan
2026, 07.00` di ID dan `As of Jan 1, 2026, 7:00 AM` di EN). Peringatan
**Beberapa field disamarkan untuk peran Anda**
mencantumkan kolom yang dihilangkan. Kartu **Tampilan tersimpan**: kosong
**Belum ada tampilan tersimpan** / **Simpan filter saat ini untuk digunakan
kembali nanti.**; tiap tampilan menampilkan nama, lencana Pribadi/Dibagikan,
**Diperbarui {time}**, **Terapkan**, dan bagi pemilik **Ubah** / **Hapus**.
Tabel hasil dengan kolom dari definisi; kosong **Tidak ada baris yang cocok** /
**Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.** dengan
**Hapus filter**.
**Keadaan.** Memuat: `/reports/loading.tsx`. Kosong: seperti di atas (Rekap
kehadiran, Rekap cuti, dan Distribusi rating kinerja hasil seed mengembalikan 0
baris; Direktori karyawan 12, Saldo cuti 36, Jumlah karyawan 1). Galat:
peringatan **Filter tidak diterima** dengan pesan terpetakan untuk
`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, atau `RANGE_TOO_LARGE`. Nonaktif:
Ekspor nonaktif untuk laporan sensitif pada peran ini. 403: tanpa izin laporan
dialihkan ke `/403`; kunci tak dikenal merender 404.

::: figure {#fig-adm-screen-report-annotated src="assets/screenshots/id/desktop/report-detail-annotated.annotated.webp" alt="Detail laporan rekap kehadiran beranotasi dengan aksi header, kartu filter, tampilan tersimpan dan area hasil" caption="Halaman detail laporan beranotasi"}

:::

## Ekspor {#attendance-admin-screen-exports}

**Rute** `/exports` · **Penjaga** `hris.report.view` dan setidaknya satu dari
`hris.report.export` atau `hris.audit.read` · **Navigasi** Laporan → Ekspor.
**Field.** Header **Ekspor**, deskripsi **Pantau pekerjaan ekspor, unduh
artefak yang siap, dan lihat waktu kedaluwarsanya.** Tombol **Kembali ke
laporan** dan **Minta ekspor** (dialog dengan **Laporan**, **Format** CSV/HTML,
**Minta ekspor**). Tabel: **Laporan** (judul dan kunci), **Format**, **Status**
(Dalam antrean, Berjalan, Siap, Gagal, Kedaluwarsa), **Baris**, **Diminta**,
**Kedaluwarsa**, **Aksi** (**Unduh**). Paginasi **Menampilkan {count}
pekerjaan**, **Pekerjaan lebih baru**, **Pekerjaan lebih lama**.
**Keadaan.** Memuat: kerangka muat rute. Kosong: **Belum ada pekerjaan ekspor**
/ **Minta ekspor dari laporan atau dari halaman ini.**, **Jelajahi laporan**.
Galat: `EXPORT_NOT_READY`, `EXPORT_EXPIRED`, `URL_EXPIRED`,
`EXPORT_FORMAT_UNSUPPORTED`. Nonaktif: **Unduh** nonaktif kecuali siap;
**Minta ekspor** nonaktif saat tidak ada laporan yang dapat diekspor. 403:
penjaga dialihkan ke `/403`.

## Pengaturan — Profil {#attendance-admin-screen-settings-profile}

**Rute** `/settings/profile` · **Penjaga** sesi aktif · **Navigasi** menu
pengaturan.
**Field.** Header **Pengaturan** dengan **Kelola profil dan preferensi Anda.**,
nav pengaturan **Profil**, **Kata sandi**, **Tampilan**, **Keamanan**. Kartu
profil **Profil** / **Perbarui informasi pribadi Anda.**: **Nama** (2–120),
**Email** (valid, petunjuk **Mengubah email mungkin memerlukan verifikasi.**),
**Telepon** (maks 40), **Jabatan** (maks 120), **Simpan profil**.
**Keadaan.** Memuat: spinner tombol saat menunggu. Kosong: telepon/jabatan boleh
kosong. Galat: `validation.nameLength`, `validation.email`, `errors.emailInUse`.
Nonaktif: tombol kirim nonaktif saat menyimpan. 403: sesi dialihkan ke `/login`.

::: figure {#fig-adm-screen-settings-profile src="assets/screenshots/id/desktop/settings-profile.webp" alt="Halaman pengaturan profil dengan field Nama, Email, Telepon dan Jabatan serta tombol Simpan profil" caption="Formulir pengaturan profil"}

:::

## Pengaturan — Kata sandi {#attendance-admin-screen-settings-password}

**Rute** `/settings/password` · **Penjaga** sesi aktif.
**Field.** Kartu **Kata sandi** / **Gunakan kata sandi yang kuat dan tidak
dipakai ulang.**: **Kata sandi saat ini**, **Kata sandi baru**, **Konfirmasi
kata sandi baru**, **Perbarui kata sandi**.
**Keadaan.** Memuat: spinner saat menunggu. Kosong: semua wajib. Galat: **Kata
sandi tidak cocok.**, **Kata sandi harus antara 8 dan 128 karakter.**, kata
sandi saat ini salah. Nonaktif: tombol kirim nonaktif saat menunggu. 403: sesi
dialihkan ke `/login`.

::: figure {#fig-adm-screen-settings-password src="assets/screenshots/id/desktop/settings-password.webp" alt="Halaman pengaturan kata sandi dengan field kata sandi saat ini, baru dan konfirmasi serta tombol Perbarui kata sandi" caption="Formulir pengaturan kata sandi"}

:::

## Pengaturan — Tampilan {#attendance-admin-screen-settings-appearance}

**Rute** `/settings/appearance` · **Penjaga** sesi aktif.
**Field.** Kartu **Tampilan** / **Pilih tampilan aplikasi.**: **Tema** (Terang,
Gelap, Sistem), **Bahasa** (`English`, `Bahasa Indonesia`), pemilih palet
**Tema warna** dengan deskripsi **Pilih palet untuk mode terang dan gelap.
Default-nya adalah palet bergaya Stripe.**
**Keadaan.** Memuat: kontrol mencerminkan cookie saat ini. Kosong: tidak
berlaku. Galat: nilai tema tidak valid diabaikan; penulisan locale gagal tanpa
pesan. Nonaktif: tidak berlaku. 403: sesi dialihkan ke `/login`.

::: figure {#fig-adm-screen-settings-appearance src="assets/screenshots/id/desktop/settings-appearance.webp" alt="Halaman pengaturan tampilan dengan toggle tema, pilihan bahasa dan daftar palet tema warna" caption="Halaman pengaturan tampilan"}

:::

## Pengaturan — Keamanan {#attendance-admin-screen-settings-security}

**Rute** `/settings/security` · **Penjaga** sesi aktif.
**Field.** Kartu **Keamanan** / **Lindungi akun Anda dengan autentikasi dua
faktor.**: lencana **Autentikasi dua faktor** **Aktif** atau **Nonaktif**,
tombol **Aktifkan 2FA** atau **Nonaktifkan 2FA**. Alur aktifkan meminta
**Konfirmasi kata sandi Anda.**, menampilkan kode QR, **Atau masukkan rahasia
ini secara manual.**, input **Kode 6 digit**, **Verifikasi kode**, lalu kode
cadangan dengan **Simpan kode cadangan ini di tempat aman. Setiap kode hanya
bisa dipakai sekali.** Alur nonaktifkan meminta kata sandi saat ini.
**Keadaan.** Memuat: spinner dialog. Kosong: tidak berlaku. Galat: **Kata sandi
Anda salah.**, pesan kode tidak valid, `twoFactorNotEnabled`. Nonaktif: 2FA
**Nonaktif** pada seed bersih. 403: sesi dialihkan ke `/login`.

## Halaman galat dan status {#attendance-admin-screen-errors}

**403 Akses ditolak.** Dirender di `/403` dengan judul **Akses ditolak**,
deskripsi **Anda tidak punya izin untuk melihat halaman ini.** dan **Kembali ke
dasbor**. Pengalihan penjaga dari rute di luar cakupan tercantum di
[Batas di luar cakupan dan 403](#attendance-admin-boundaries).
**404 Halaman tidak ditemukan.** Dirender pada rute tak dikenal (misalnya kunci
laporan tak dikenal, id koreksi tak dikenal, atau `/approvals/[id]` yang tidak
cocok) dengan **Halaman tidak ditemukan** / **Halaman yang Anda cari tidak
ada.** dan **Kembali ke beranda**.
**Batas galat segmen.** Segmen kehadiran, pengecualian, koreksi, dan pengaturan
memiliki `error.tsx` yang menampilkan **Terjadi kesalahan** dan aksi **Coba
lagi**; kerangka muat berasal dari berkas `loading.tsx` yang sesuai.
