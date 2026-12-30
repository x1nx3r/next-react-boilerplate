# Referensi layar dan kolom {#manager-screens}

Bab ini mendokumentasikan setiap layar, dialog, dan keadaan yang dapat dijangkau `HRIS-ROLE-007`, termasuk halaman yang dilewatkan coverage. Label adalah string antarmuka yang tepat untuk panduan bahasa Inggris; panduan bahasa Indonesia memakai string lokalisasi yang setara. Setiap layar mencantumkan rute, guard, entri navigasi, kolom, keadaan, dan tindakan. Kolom yang disamarkan tampil `••••` dan dicantumkan dalam peringatan kolom tersamarkan peran.

## Dasbor {#mgr-screen-dashboard}

**Rute** `/dashboard` · **Guard** sesi terautentikasi (halaman memeriksa `hris.identity.user.read` dan memakai fallback bila tidak ada) · **Navigasi** Beranda → Dasbor.
**Kolom.** Header **Dasbor** dengan deskripsi **Ringkasan tim dan akses Anda.** dan aksi **Profil**. Kartu profil: inisial avatar `EM`, label **Profil**, nama tampilan **Engineering Manager**, email `manager@example.com`, lencana **Manager** dan **Aktif**; baris grid **Jabatan** `Engineering Manager` dan **Telepon** `—`. Kartu ringkasan **Peran** `Manager`, **Status** `Aktif`, dan **Keamanan** `Nonaktif`. Tombol pintasan **Profil**, **Kata sandi**, dan **Keamanan** menuju `/settings/profile`, `/settings/password`, dan `/settings/security`.
**Keadaan.** Memuat: skeleton aplikasi (`src/app/(app)/loading.tsx`). Kosong: tidak berlaku. Kesalahan: batas kesalahan aplikasi **Terjadi kesalahan** dengan **Coba lagi**. 403: tidak berlaku. Nonaktif: tidak berlaku. Dasbor statistik pengguna penuh disembunyikan karena peran tidak memegang `hris.identity.user.read`.
**Tindakan.** Navigasi ke pengaturan saja; tanpa mutasi data.

::: figure {#fig-mgr-screen-dashboard src="assets/screenshots/id/desktop/dashboard.webp" alt="Dasbor Manajer yang menampilkan sidebar, kartu profil Engineering Manager, serta kartu peran, status, dan keamanan dengan pintasan pengaturan" caption="Fallback pribadi Dasbor Manajer"}
:::

## Direktori karyawan {#mgr-screen-directory}

**Rute** `/people` · **Guard** `hris.employee.read` · **Navigasi** Orang → Direktori.
**Kolom.** Filter: **Cari** (`#people-search`, placeholder **Kode, nama, atau email**), pilih **Unit organisasi** (bawaan **Semua unit organisasi**; opsi **Semua unit organisasi**, `ENG · Engineering`, `PLATFORM · Platform`, `PLATFORM_TEAM · Platform Team`, `PRODUCT · Product`, `PRODUCT_TEAM · Product Team`), pilih **Status** (bawaan **Semua status**; opsi **Pra-bergabung**, **Probation**, **Aktif**, **Masa pemberitahuan**, **Berakhir**, **Diarsipkan**), tombol **Terapkan** dan **Bersihkan**. Kolom tabel **Kode karyawan**, **Nama Lengkap**, **Unit organisasi**, **Jabatan**, **Status**. Baris seed: `STC-00008`, tautan **Software Engineer**, `Engineering`, `Software Engineer`, **Aktif**. Footer **Menampilkan 1 baris**, paginasi **Sebelumnya**, `1`, **Berikutnya** (keduanya nonaktif dengan satu halaman).
**Keadaan.** Memuat: skeleton people. Kosong: **Belum ada karyawan** / **Karyawan yang cocok dengan filter akan muncul di sini.** Kursor tidak valid: **Kursor halaman tidak valid. Menampilkan halaman pertama.** Kesalahan: batas kesalahan people **Terjadi kesalahan**. 403: tanpa `hris.employee.read`; kunjungan langsung dialihkan `/403`.
**Tindakan.** Nama Lengkap membuka `/people/[id]`; filter adalah parameter query GET; tidak ada tombol buat atau ubah karena `hris.employee.create` dan `hris.employee.update` tidak ada.

::: figure {#fig-mgr-screen-directory src="assets/screenshots/id/desktop/directory.webp" alt="Direktori karyawan dengan filter Cari, Unit organisasi, dan Status di atas tabel satu baris yang mencantumkan STC-00008 Software Engineer di Engineering" caption="Direktori karyawan sesuai cakupan satu bawahan langsung"}
:::

## Detail karyawan (bawahan langsung) {#mgr-screen-person}

**Rute** `/people/[id]` · **Guard** `hris.employee.read` ditambah pemeriksaan dalam cakupan · **Dibuka dari** nama legal di direktori.
**Kolom.** Header nama legal `Software Engineer`, meta **STC-00008 · Aktif**, **Kembali ke direktori**. Peringatan penyamaran **Beberapa kolom disamarkan untuk peran Anda: Tanggal lahir, Jenis kelamin, Dokumen foto, Email pribadi, Telepon, Alamat, Status pernikahan, Tanggungan, Kontak darurat, Pendidikan, NIK, NPWP, Nomor BPJS Kesehatan, Nomor BPJS Ketenagakerjaan, Nama bank, Nomor rekening, Nama pemilik rekening.** Tab **Profil**, **Linimasa**, **Dokumen**, **Onboarding**. Kartu profil: **Identitas** (Nama Lengkap, Nama panggilan, Tanggal lahir, Jenis kelamin, Dokumen foto); **Kontak dan keluarga** (Email pribadi, Telepon, Alamat, Status pernikahan, Tanggungan, Kontak darurat, Pendidikan); **Statutori** (NIK, NPWP, Nomor BPJS Kesehatan, Nomor BPJS Ketenagakerjaan); **Bank** (Nama bank, Nomor rekening, Nama pemilik rekening); **Kepegawaian** (Kode karyawan, Status, Unit organisasi, Jabatan, Jenis kepegawaian, Tanggal mulai, Tanggal berakhir, Tanggal berakhir kontrak, Tanggal berakhir probation); tabel **Garis pelaporan** kolom **Atasan**, **Tipe**, **Dari**, **Sampai**, **Catatan** dengan baris `Engineering Manager`, `Utama`, `1 Jan 2024`, `—`, `—`.
**Keadaan.** Memuat: skeleton detail. Nilai profil terlihat: Nama Lengkap `Software Engineer`, Nama panggilan `—`, Kode karyawan `STC-00008`, Status **Aktif**, Unit organisasi `ENG · Engineering`, Jabatan `Software Engineer`, Jenis kepegawaian `—`, Tanggal mulai `1 Jan 2024`, tanggal lain `—`; kolom tersamarkan tampil `••••`. Linimasa: **Belum ada entri linimasa** / **Peristiwa kepegawaian akan muncul di sini setelah dibuat.** URL tab Dokumen dan Onboarding dialihkan `/403` (`hris.document.read` / `hris.onboarding.read` tidak ada). Id tidak dikenal 404; id di luar cakupan atau id sendiri `/403`.
**Tindakan.** Baca-saja; tidak ada tombol Ubah (`hris.employee.update` tidak ada), tidak ada Buat peristiwa (`hris.event.create` tidak ada), tidak ada unggah dokumen atau kontrol onboarding.

## Administrasi kehadiran {#mgr-screen-attendance}

**Rute** `/attendance` · **Guard** `hris.attendance.read` · **Navigasi** Orang → Kehadiran.
**Kolom.** Header **Administrasi kehadiran** dengan deskripsi **Kelola lokasi kerja dan geofence, shift, serta jadwal karyawan.**; tombol aksi **Hari kehadiran**, **Koreksi kehadiran**, **Pengecualian kehadiran**. Tab **Lokasi**, **Shift**, **Jadwal**.
**Tab Lokasi.** Kolom **Nama**, **Perusahaan**, **Alamat**, **Zona waktu**, **Geofence**, **Status**. Baris seed: `STC HQ`, `STC`, `Karawang`, `Asia/Jakarta`, `-6.30470, 107.30000 · 150 m`, **Aktif**.
**Tab Shift.** Kolom **Kode**, **Nama**, **Perusahaan**, **Waktu**, **Istirahat**, **Toleransi terlambat**, **Status**. Baris seed: `DAY` / **Day Shift** / `STC` / `08:00–17:00` / `60 menit` / `0 menit` / **Aktif**; `NIGHT` / **Night Shift** / `STC` / `20:00–05:00 (melewati tengah malam)` / `60 menit` / `0 menit` / **Aktif**.
**Tab Jadwal.** Kolom **Karyawan**, **Shift**, **Mulai**, **Sampai**, **Hari kerja**, **Status**. Baris seed: `STC-00008 — Software Engineer`, `DAY — Day Shift`, `2026-01-01`, `—`, `Senin, Selasa, Rabu, Kamis, Jumat`, **Aktif**.
**Keadaan.** Kosong: **Belum ada lokasi kerja** / **Buat lokasi dengan geofence agar kehadiran dapat direkam.**; **Belum ada shift** / **Buat shift agar jadwal dapat merujuk jam kerja.**; **Belum ada jadwal** / **Tetapkan shift dan hari kerja untuk karyawan.** Batas memuat dan kesalahan ada di `/attendance`. 403: tanpa `hris.attendance.read`. Nonaktif: kontrol Baru, Ubah, dan Arsipkan disembunyikan karena token kelola lokasi dan jadwal tidak ada.
**Tindakan.** Tabel baca-saja; tautan dalam ke hari, koreksi, dan pengecualian.

::: figure {#fig-mgr-screen-attendance-shifts src="assets/screenshots/id/desktop/attendance-shifts.webp" alt="Tab Shift administrasi kehadiran dengan baris Day Shift dan Night Shift yang menampilkan waktu, istirahat, toleransi terlambat, dan status Aktif" caption="Tab Shift administrasi kehadiran"}
:::

::: figure {#fig-mgr-screen-attendance-schedules src="assets/screenshots/id/desktop/attendance-schedules.webp" alt="Tab Jadwal administrasi kehadiran dengan STC-00008 Software Engineer ditugaskan ke Day Shift mulai 2026-01-01 pada Senin sampai Jumat" caption="Tab Jadwal administrasi kehadiran"}
:::

## Hari kehadiran {#mgr-screen-attendance-days}

**Rute** `/attendance/days` · **Guard** `hris.attendance.read` · **Dibuka dari** **Hari kehadiran** di Administrasi kehadiran.
**Kolom.** Header **Hari kehadiran**, deskripsi **Kehadiran harian yang dihitung untuk karyawan dalam cakupan Anda.**, aksi **Permintaan koreksi**. Kartu filter: **ID karyawan**, **Dari**, **Sampai**, **Status** (bawaan **Semua status**; opsi **Hadir**, **Terlambat**, **Tidak hadir**, **Cuti**, **Libur**, **Pengecualian**, **Menunggu**), tombol **Saring**. Kolom tabel **Karyawan**, **Tanggal kerja**, **Masuk**, **Keluar**, **Kerja (menit)**, **Terlambat (menit)**, **Status**.
**Keadaan.** Kosong: **Tidak ada hari kehadiran ditemukan.** Kesalahan: peringatan **Gagal memuat hari kehadiran: {code}** untuk `VALIDATION_FAILED` atau kode domain lain. Memuat: skeleton kehadiran; batas kesalahan **Terjadi kesalahan**. 403: tanpa `hris.attendance.read` atau id karyawan eksplisit di luar cakupan.
**Tindakan.** Filter GET; tanpa mutasi. Baris menampilkan id karyawan; nilai jam diformat dalam zona waktu karyawan atau bawaan tenant.

::: figure {#fig-mgr-screen-attendance-days src="assets/screenshots/id/desktop/attendance-days.webp" alt="Halaman Hari kehadiran dengan filter ID karyawan, Dari, Sampai, dan Status serta keadaan kosong Tidak ada hari kehadiran ditemukan" caption="Filter Hari kehadiran dan keadaan kosong hasil seed"}
:::

## Pengecualian kehadiran {#mgr-screen-attendance-exceptions}

**Rute** `/attendance/exceptions` · **Guard** `hris.attendance.read` · **Dibuka dari** **Pengecualian kehadiran** di Administrasi kehadiran.
**Kolom.** Header **Pengecualian kehadiran**, deskripsi **Absensi yang hilang dan pengecualian kehadiran untuk karyawan dalam cakupan Anda.**, aksi **Kembali ke kehadiran** dan **Permintaan koreksi**. Filter **ID karyawan**, **Tanggal kerja**, **Status** (bawaan **Semua status**; opsi **Terbuka**, **Menunggu**, **Disetujui**, **Ditolak**, **Dibatalkan**), **Saring**. Kolom tabel **Karyawan**, **Tanggal kerja**, **Jenis**, **Status**, **Terdeteksi**; jenis **Check-in hilang** dan **Check-out hilang**.
**Keadaan.** Kosong: **Tidak ada pengecualian kehadiran** / **Pengecualian absensi hilang tampil di sini setelah terdeteksi.** Kesalahan: peringatan pesan domain terselesaikan (`VALIDATION_FAILED`, `FORBIDDEN_SCOPE`). Batas memuat dan kesalahan ada. 403 untuk token hilang atau filter karyawan di luar cakupan.
**Tindakan.** Filter baca-saja; tanpa kontrol buat atau putuskan di halaman ini.

## Koreksi kehadiran {#mgr-screen-attendance-corrections}

**Rute** `/attendance/corrections` · **Guard** `hris.attendance.read` · **Dibuka dari** tautan Administrasi kehadiran dan hari.
**Kolom.** Header **Koreksi kehadiran**, deskripsi **Ajukan dan lacak permintaan koreksi kehadiran.** Kartu permintaan **Ajukan koreksi**: **Tanggal kerja** (tanggal), **Jenis koreksi** (opsi **Check-in hilang**, **Check-out hilang**, **Waktu salah**), **Waktu absensi yang diusulkan** (datetime-local), **Alasan** (textarea wajib), **Ajukan koreksi**. Kartu daftar **Permintaan koreksi** dengan kolom **Karyawan**, **Tanggal kerja**, **Jenis**, **Status**, **Alasan**, **Tindakan** (Tindakan ada karena `hris.attendance.correction.approve` dipegang); baris tertunda menampilkan **Tinjau** yang menuju `/corrections/[correctionId]/decision`.
**Keadaan.** Terkirim: **Permintaan koreksi telah diajukan.** Kesalahan: **Gagal menyelesaikan tindakan: {code}** untuk `CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `VALIDATION_FAILED`, `FORBIDDEN_SCOPE`. Daftar kosong: **Tidak ada permintaan koreksi ditemukan.** Nilai filter status tidak valid mengembalikan `VALIDATION_FAILED`. 403: tanpa `hris.attendance.read`.
**Tindakan.** Server action inline `submitCorrection` membuat koreksi hanya untuk karyawan yang masuk; keputusan kolom tinjau tersedia untuk pemberi persetujuan. Daftar tim dibatasi ke bawahan langsung, sehingga pengajuan sendiri muncul di `/me/attendance/corrections`.

::: figure {#fig-mgr-screen-attendance-corrections src="assets/screenshots/id/desktop/attendance-corrections.webp" alt="Halaman Koreksi kehadiran dengan kolom Tanggal kerja, Jenis koreksi, Waktu absensi yang diusulkan, dan Alasan di atas kartu Permintaan koreksi kosong" caption="Formulir permintaan Koreksi kehadiran dan daftar kosong"}
:::

## Keputusan koreksi {#mgr-screen-correction-decision}

**Rute** `/corrections/[correctionId]/decision` · **Guard** `hris.attendance.correction.approve` ditambah cakupan koreksi · **Dibuka dari** **Tinjau** di baris koreksi tertunda.
**Kolom.** Header **Keputusan koreksi** dengan deskripsi **Tinjau dan putuskan koreksi kehadiran {id}.**, aksi **Kembali ke koreksi**. Kartu **Detail koreksi**: **Karyawan**, **Tanggal kerja**, **Jenis**, **Status**, **Waktu yang diusulkan**, **Diajukan oleh**, **Alasan**. Kartu **Keputusan**: **Komentar** (placeholder **Diperlukan untuk tolak atau kembalikan.**), tombol **Setujui**, **Tolak**, **Kembalikan**.
**Keadaan.** Berhasil: peringatan **Keputusan telah dicatat.** Kesalahan: **Gagal memutuskan koreksi: {code}** (`COMMENT_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `CONFLICT_STATE`, `FORBIDDEN_SCOPE`). Batas memuat dan kesalahan ada. Id koreksi tidak dikenal menampilkan 404; token hilang atau data di luar cakupan dialihkan `/403`.
**Tindakan.** Aksi inline `decideCorrection` mencatat keputusan alur kerja; tolak/kembalikan memerlukan komentar; menyetujui membuat peristiwa kehadiran terkoreksi dan menghitung ulang hari.

## Persetujuan {#mgr-screen-approvals}

**Rute** `/approvals` · **Guard** sesi terautentikasi ditambah salah satu `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` · **Navigasi** Pekerjaan → Persetujuan.
**Kolom.** Header **Persetujuan**, deskripsi **Tinjau tugas cuti dan kehadiran yang ditugaskan kepada Anda.** Grup filter **Status persetujuan** dengan **Menunggu** (`/approvals?status=PENDING`, bawaan) dan **Selesai** (`/approvals?status=COMPLETED`). Setiap kartu: judul jenis **Permintaan cuti** atau **Koreksi kehadiran**, **Jatuh tempo**, lencana status (**Diajukan**, **Sedang ditinjau**, **Disetujui**, **Ditolak**, **Dikembalikan**, **Selesai**, **Dibatalkan**), kolom permintaan (cuti: **Jenis cuti**, **Tanggal**, **Hari**, **Status**, **Alasan**; koreksi: **Tanggal kerja**, **Jenis koreksi**, **Waktu yang diusulkan**, **Status**, **Alasan**), waktu **Dibuat**, dan **Tinjau**.
**Keadaan.** Kosong: **Tidak ada persetujuan untuk ditinjau** / **Tugas yang ditugaskan kepada Anda tampil di sini saat permintaan membutuhkan keputusan.** Filter status tidak valid memunculkan peringatan pesan `VALIDATION_FAILED`. Batas memuat dan kesalahan ada. 403: tanpa izin persetujuan; tugas yang ditugaskan ke pengguna lain tidak pernah muncul.
**Tindakan.** Daftar baca-saja dengan navigasi **Tinjau**.

## Detail persetujuan {#mgr-screen-approval-detail}

**Rute** `/approvals/[id]` · **Guard** sesi terautentikasi ditambah visibilitas alur kerja di `getWorkflowInstance` (pemohon, penerima tugas atau delegator aktif, `hris.workflow.config` atau `hris.audit.read`); kontrol keputusan cuti dibatasi `hris.leave.approve` dan kontrol keputusan koreksi dibatasi `hris.attendance.correction.approve` · **Dibuka dari** **Tinjau**.
**Kolom.** Header **Detail persetujuan**, deskripsi **Tinjau alur kerja {id} beserta riwayatnya.**, aksi **Kembali ke persetujuan**. Kartu **Alur kerja**: **Jenis permintaan**, **Status**, **Langkah saat ini**, **Diajukan oleh**, **Dimulai**, **Selesai**, **Dibatalkan**. Kartu **Detail permintaan**: kolom cuti (**Karyawan**, **Jenis cuti**, **Tanggal**, **Hari**, **Status**, **Diajukan oleh**, **Alasan**) atau kolom koreksi (**Karyawan**, **Tanggal kerja**, **Jenis koreksi**, **Waktu yang diusulkan**, **Status**, **Diajukan oleh**, **Alasan**), atau **Detail permintaan tertaut tidak tersedia untuk peran Anda.** Kartu **Linimasa**: **Tugas persetujuan** (label langkah, status tugas, **Penerima tugas**, **Jatuh tempo**) dan **Riwayat keputusan** (label aksi, id aktor, waktu, komentar), atau **Belum ada aktivitas alur kerja.** Kartu **Keputusan**: deskripsi **Setujui, tolak, atau kembalikan permintaan ini. Tolak dan kembalikan memerlukan komentar.**, **Komentar** (placeholder **Diperlukan untuk tolak atau kembalikan.**), **Setujui**, **Tolak**, **Kembalikan**.
**Keadaan.** Formulir keputusan disembunyikan saat tidak ada tugas menunggu yang ditugaskan: **Tidak ada tugas menunggu yang ditugaskan kepada Anda untuk permintaan ini.** Validasi formulir: **Komentar diperlukan untuk tolak atau kembalikan.** Berhasil: **Keputusan telah dicatat.** Kesalahan server: `COMMENT_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `CONFLICT_STATE`, `FORBIDDEN_SCOPE`. Batas memuat dan kesalahan ada. Id tidak dikenal 404; tenant atau cakupan lain 403.
**Tindakan.** `decideLeaveAction` atau `decideCorrectionAction` sesuai jenis permintaan; menyetujui memajukan ke tingkat HRD, menolak atau mengembalikan menutup/mengembalikan tugas.

## Profil saya {#mgr-screen-me-profile}

**Rute** `/me/profile` · **Guard** `hris.self.read` · **Navigasi** Saya → Profil saya.
**Kolom.** Header **Profil saya**, deskripsi **Lihat ringkasan identitas Anda dan perbarui kolom yang diizinkan organisasi.** Peringatan penyamaran **Beberapa kolom disamarkan untuk peran Anda: NIK, NPWP, Nomor BPJS Kesehatan, Nomor BPJS Ketenagakerjaan, Nama bank, Nomor rekening, Nama pemilik rekening.** Kartu **Identitas dan kepegawaian** (`Ringkasan hanya-baca dari data karyawan Anda.`): **Nama Lengkap** `Engineering Manager`, **Kode karyawan** `STC-00007`, **Status** `Aktif`, **Unit organisasi** `Engineering`, **Jabatan** `Engineering Manager`, **Jenis kepegawaian** `Full Time`, **Jenis kelamin** `—`, **Tanggal mulai** `1 Jan 2024`, **Tanggal berakhir** `—`. Kartu **Data yang dapat diubah** (`Hanya kolom yang diaktifkan konfigurasi layanan mandiri organisasi Anda yang ditampilkan.`): input **Dokumen foto** baca-saja dengan **Foto dikelola oleh HR dan hanya-baca di sini.**; **Telepon**, **Baris alamat**, **Kota**, **Provinsi**, **Kode pos**, **Nama kontak darurat**, **Telepon kontak darurat**, **Sekolah atau universitas**, **Jenjang**, **Tahun**; tombol **Simpan perubahan**.
**Keadaan.** Tanpa karyawan tertaut: **Belum ada data karyawan tertaut** / **Akun Anda belum tertaut ke data karyawan dengan email ini. Hubungi HR untuk menautkannya.** Tanpa kolom dapat diubah: **Belum ada kolom layanan mandiri yang dapat diubah untuk akun Anda saat ini.** Peran baca-saja: **Anda dapat melihat profil, tetapi peran Anda tidak mengizinkan perubahan layanan mandiri.** Menyimpan memunculkan **Profil diperbarui.** dan memvalidasi format kolom (`validation.maxLength`, format email/telepon). Batas memuat dan kesalahan ada. 403: tanpa `hris.self.read`.
**Tindakan.** `updateSelfProfileAction` menyimpan kolom daftar putih (`phone`, `address`, `emergencyContact`, `education`, `photo`) dengan diff audit `EMPLOYEE_UPDATED`; kolom statutori dan bank tetap disamarkan dan tidak dapat diubah.

::: figure {#fig-mgr-screen-me-profile src="assets/screenshots/id/desktop/me-profile.webp" alt="Halaman Profil saya untuk Engineering Manager dengan peringatan kolom disamarkan, kartu ringkasan Identitas dan kepegawaian, serta kolom layanan mandiri yang dapat diubah diakhiri tombol Simpan perubahan" caption="Profil saya dengan ringkasan baca-saja dan kolom layanan mandiri yang dapat diubah"}
:::

## Kehadiran saya dan permintaan koreksi sendiri {#mgr-screen-me-attendance}

**Rute** `/me/attendance` · **Guard** `hris.attendance.read` · **Navigasi** Saya → Kehadiran saya.
**Kolom.** Header **Kehadiran saya**, deskripsi **Lakukan check-in dan check-out, lihat riwayat kehadiran, dan ajukan koreksi.** Kartu **Hari ini**: tanggal/zona waktu `2026-01-01 · Asia/Jakarta`, lencana **Belum absen**, **Check-in** `—`, **Check-out** `—`, **Kerja** `0 menit`, **Terlambat** `0 menit`, pilih **Mode kerja** (**Di kantor (WFO)**, **Dari rumah (WFH)**), **Foto absensi** (input file, petunjuk **Foto diperlukan untuk absensi ini.**), **Lintang (opsional)**, **Bujur (opsional)**, petunjuk **Biarkan kosong untuk memakai lokasi perangkat. Bila browser memblokir lokasi, masukkan koordinat secara manual.**, tombol **Check-in** (aktif) dan **Check-out** (nonaktif tanpa check-in terbuka). Tautan **Permintaan koreksi** dan **Cuti saya**. Kartu **Riwayat kehadiran**: **Belum ada data kehadiran** / **Kehadiran harian Anda akan tampil di sini setelah absen pertama.** Kartu **Kuota cuti**: **Annual Leave** periode 2026 tersedia 12, hak 12, terpakai 0, menunggu 0; **Sick Leave** 0/0/0; **Unpaid Leave** 0/0/0.
**Keadaan.** Kesalahan klien: **Ambil atau pilih foto sebelum absen.**; **Lokasi tidak dapat diambil. Izinkan akses lokasi lalu coba lagi.**; **Masukkan lintang (-90 sampai 90) dan bujur (-180 sampai 180) yang valid.** Kesalahan API server dipetakan ke `CAMERA_PERMISSION_REQUIRED`, `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`, `NO_OPEN_CHECK_IN`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`. Toast berhasil **Check-in berhasil.** / **Check-out berhasil.** Batas memuat dan kesalahan ada.
**Tindakan.** Panggilan multipart check-in/out ke `/api/v1/attendance/check-in` dan `/check-out`; **Permintaan koreksi** membuka `/me/attendance/corrections`.

## Koreksi kehadiran saya (halaman dilewatkan coverage) {#mgr-screen-me-attendance-corrections}

**Rute** `/me/attendance/corrections` · **Guard** sesi terautentikasi (tanpa token izin) · **Dibuka dari** **Permintaan koreksi** di Kehadiran saya.
**Kolom.** Header **Koreksi kehadiran**, deskripsi **Ajukan koreksi untuk absensi yang hilang atau salah dan pantau statusnya.**, aksi **Kembali ke kehadiran saya**. Formulir **Ajukan koreksi** (`Sebutkan absensi yang perlu diperbaiki dan waktu yang seharusnya.`): **Tanggal kerja**, **Jenis koreksi** (**Check-in hilang**, **Check-out hilang**, **Waktu salah**), **Waktu absensi yang diusulkan**, **Alasan**, **Ajukan koreksi**. Daftar **Permintaan koreksi saya** dengan kolom **Tanggal kerja**, **Jenis**, **Status**, **Alasan**.
**Keadaan.** Terkirim: **Permintaan koreksi telah diajukan.** Daftar kosong: **Belum ada permintaan koreksi.** Pemetaan kesalahan sama dengan formulir tim (`CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `VALIDATION_FAILED`). Batas memuat dan kesalahan ada. Tidak ada tangkapan layar manifes karena coverage tidak mencantumkan rute ini sebagai dapat dijangkau.
**Tindakan.** `createCorrectionAction` membuat koreksi milik manajer; daftar hanya milik sendiri.

## Cuti saya {#mgr-screen-me-leave}

**Rute** `/me/leave` · **Guard** `hris.leave.read` · **Navigasi** Saya → Cuti saya.
**Kolom.** Header **Cuti saya**, deskripsi **Lihat saldo cuti, ajukan permintaan, dan batalkan bila rencana berubah.** Kartu **Saldo cuti**: **Annual Leave** periode 2026 **Tersedia** 12, **Hak** 12, **Terpakai** 0, **Menunggu** 0; **Sick Leave** dan **Unpaid Leave** semuanya 0 dengan pembantu **Belum ada saldo cuti.** bila kosong. Kartu **Permintaan cuti saya**: **Belum ada permintaan cuti** / **Ajukan cuti untuk melihatnya di sini.**
**Keadaan.** Tidak ada **tombol Ajukan cuti** untuk Manajer karena `hris.leave.request` tidak diberikan. Kontrol pembatalan muncul hanya bila ada permintaan sendiri; gunakan **Batalkan permintaan** dengan **Alasan** (wajib bila permintaan sudah disetujui) dan konfirmasi **Batalkan cuti** / **Pertahankan permintaan**. Batas memuat dan kesalahan ada. `/me/leave/new` dialihkan ke `/403`.
**Tindakan.** Baca saldo dan permintaan sendiri; `cancelLeaveAction` hanya tersedia pada permintaan sendiri yang dapat dibatalkan (seed tidak memiliki).

::: figure {#fig-mgr-screen-me-leave src="assets/screenshots/id/desktop/me-leave.webp" alt="Halaman Cuti saya dengan kartu saldo Annual Leave 12, Sick Leave 0, dan Unpaid Leave 0 untuk periode 2026 di atas keadaan kosong Belum ada permintaan cuti" caption="Saldo Cuti saya dan daftar permintaan kosong hasil seed"}
:::

## Slip gaji saya {#mgr-screen-me-payslips}

**Rute** `/me/payslips` · **Guard** `hris.payroll.payslip.read` DAN `hris.self.read` · **Navigasi** Saya → Slip gaji saya.
**Kolom.** Header **Slip gaji saya**, deskripsi **Lihat slip gaji Anda sendiri dan buka tampilan cetak.** Kartu kosong **Belum ada slip gaji** / **Slip gaji Anda akan muncul di sini setelah penggajian difinalkan.** Bila baris ada, tabel menampilkan kolom **Slip**, **Karyawan**, **Periode**, **Status**, **Bruto**, **Bersih**, **Aksi** (**Lihat**, **Cetak**), dengan label karyawan berbentuk `KODE — Nama` tanpa kolom perusahaan.
**Keadaan.** Kosong hasil seed; batas memuat dan kesalahan ada. 403: salah satu token hilang. Pemberitahuan **Nominal disembunyikan untuk peran Anda.** muncul bila ada baris tersamarkan; baris sendiri tidak disamarkan untuk cakupan pribadi.
**Tindakan.** Lihat membuka `/payroll/payslips/[id]`; Cetak membuka `/payslips/[id]`.

::: figure {#fig-mgr-screen-me-payslips src="assets/screenshots/id/desktop/me-payslips.webp" alt="Halaman Slip gaji saya dengan deskripsi Lihat slip gaji Anda sendiri dan buka tampilan cetak serta keadaan kosong Belum ada slip gaji" caption="Keadaan kosong Slip gaji saya hasil seed"}
:::

## Notifikasi {#mgr-screen-notifications}

**Rute** `/notifications` · **Guard** sesi terautentikasi · **Navigasi** Pekerjaan → Notifikasi dan lonceng bilah atas.
**Kolom.** Header **Notifikasi**, deskripsi **Pembaruan dan peringatan untuk akun Anda.** Tautan filter **Semua** (`/notifications`) dan **Belum dibaca** (`/notifications?unreadOnly=1`), tombol **Tandai semua dibaca** (nonaktif saat jumlah belum dibaca 0). Setiap baris: aksen belum dibaca, subjek atau **Notifikasi**, isi atau **Tidak ada isi pesan.**, stempel waktu, lencana **Belum dibaca** atau **Sudah dibaca**, dan **Tandai dibaca** untuk baris belum dibaca. Footer `{count} notifikasi` dengan **Sebelumnya** / halaman / **Berikutnya**.
**Keadaan.** Kosong: **Tidak ada notifikasi** / **Semua beres. Peringatan baru akan muncul di sini.** dengan **Kembali ke dasbor**; dalam mode belum dibaca **Tidak ada notifikasi belum dibaca** / **Anda sudah membaca semua notifikasi.** dengan **Tampilkan semua notifikasi**. Batas kesalahan **Gagal memuat notifikasi** / **Coba lagi**. Toast berhasil **Notifikasi ditandai sudah dibaca.** / **Semua notifikasi ditandai sudah dibaca.**
**Tindakan.** `markNotificationReadAction` dan `markAllNotificationsReadAction` memperbarui notifikasi aktor saja.

::: figure {#fig-mgr-screen-notifications src="assets/screenshots/id/desktop/notifications.webp" alt="Halaman Notifikasi dengan filter Semua dan Belum dibaca, tombol Tandai semua dibaca nonaktif, dan keadaan kosong Tidak ada notifikasi" caption="Halaman Notifikasi dengan filter dan kotak masuk kosong hasil seed"}
:::

## Slip gaji (cakupan sendiri) {#mgr-screen-payroll-payslips}

**Rute** `/payroll/payslips` · **Guard** `hris.payroll.payslip.read` · **Navigasi** Penggajian → Slip gaji.
**Kolom.** Header **Slip gaji**, deskripsi **Slip gaji dalam cakupan Anda. Nominal disembunyikan bila peran Anda tidak dapat melihat gaji.** Kartu kosong **Belum ada slip gaji** / **Slip gaji dibuat saat proses penggajian difinalkan.** Bila baris ada, kolom **Slip**, **Karyawan**, **Periode**, **Perusahaan**, **Status**, **Bruto**, **Bersih**, **Aksi** (**Lihat**, **Cetak**). Untuk peran ini kueri hanya mengembalikan baris karyawan manajer sendiri; baris bawahan langsung tidak dikembalikan.
**Keadaan.** Kosong hasil seed; pemberitahuan penyamaran bila ada baris tersamarkan; batas memuat/kesalahan di `/payroll`. 403: tanpa `hris.payroll.payslip.read`.
**Tindakan.** Tautan Lihat dan Cetak untuk slip gaji sendiri.

::: figure {#fig-mgr-screen-payroll-payslips src="assets/screenshots/id/desktop/payroll-payslips.webp" alt="Halaman Slip gaji dengan deskripsi Slip gaji dalam cakupan Anda dan keadaan kosong Belum ada slip gaji" caption="Daftar slip gaji penggajian dalam cakupan sendiri"}
:::

## Detail slip gaji dan tampilan cetak {#mgr-screen-payslip-detail}

**Rute** `/payroll/payslips/[id]` dan `/payslips/[id]` · **Guard** `hris.payroll.payslip.read`; rute cetak berada di luar shell aplikasi · **Dibuka dari** **Lihat** dan **Cetak**.
**Kolom (detail).** Header **Slip gaji {number}** dengan deskripsi `{employee} · {period}`, aksi **Kembali ke slip gaji** dan **Tampilan cetak**. **Ringkasan slip gaji**: **Karyawan**, **Periode**, **Nomor slip gaji**, **Status**, **Bruto**, **Bersih**, **Diterbitkan pada**, **Dibayar pada**, dengan nilai tersamarkan tampil `••••`; pemberitahuan **Nominal slip gaji disembunyikan untuk peran Anda.** bila tersamarkan. Kartu **Potongan** dengan **Komponen potongan yang tercatat pada slip gaji ini.**, kolom **Komponen**, **Nominal**, atau **Rincian potongan disembunyikan untuk peran Anda.** / **Tidak ada potongan tercatat.**
**Kolom (cetak).** Header **Slip gaji cetak**, deskripsi nama perusahaan, aksi **Kembali ke slip gaji** dan **Cetak**; pemberitahuan **Nominal slip gaji disembunyikan untuk peran Anda.**; perusahaan, periode, nomor slip gaji, **Karyawan**, **Status**; tabel **Keterangan** / **Nominal** dengan **Bruto**, baris potongan, **Bersih**; catatan kaki **Dihasilkan dari proses penggajian final. Nominal ditampilkan dalam mata uang perusahaan.**
**Keadaan.** Id tidak dikenal menampilkan 404; slip gaji karyawan lain mengembalikan `FORBIDDEN_SCOPE` dan dialihkan `/403`; token hilang 403. Batas memuat/kesalahan ada untuk kedua rute. Audit `PAYSLIP_ACCESSED` ditulis saat detail diakses. Tidak ada tombol Unduh dokumen kecuali `hris.document.read` dipegang dan slip gaji tidak tersamarkan.

## Kinerja saya {#mgr-screen-performance-my}

**Rute** `/performance/my` · **Guard** `hris.performance.cycle.read` · **Navigasi** Kinerja → Kinerja saya.
**Kolom.** Header **Kinerja saya**, deskripsi **Sasaran, penilaian dan hasil Anda untuk setiap siklus yang diterbitkan.** Kartu kosong **Belum ada siklus yang diterbitkan** / **Siklus kinerja Anda akan muncul di sini setelah HRD menerbitkannya.** dengan tombol **Kembali ke dasbor**. Dengan siklus terbit: pemilih **Pilih siklus**, tab **Sasaran** dan **Hasil** saja untuk Manajer (tab diri dan sejawat memerlukan token yang tidak dipegang peran), tombol **Buka tinjauan tim** saat siklus dipilih dan `hris.performance.goal.manage` dipegang.
**Keadaan.** `?tab=self` dan `?tab=peers` dialihkan `/403`; `cycleId` tidak dikenal dialihkan `/403`. Batas memuat dan kesalahan ada. 403: tanpa `hris.performance.cycle.read`.
**Tindakan.** Baca-saja untuk Manajer; tanpa pengiriman penilaian diri.

::: figure {#fig-mgr-screen-performance-my src="assets/screenshots/id/desktop/performance-my.webp" alt="Halaman Kinerja saya dengan deskripsi Sasaran, penilaian dan hasil Anda untuk setiap siklus yang diterbitkan serta keadaan kosong Belum ada siklus yang diterbitkan dengan Kembali ke dasbor" caption="Keadaan kosong Kinerja saya hasil seed"}
:::

## Tinjauan tim {#mgr-screen-performance-team}

**Rute** `/performance/team` · **Guard** `hris.performance.cycle.read` DAN (`hris.performance.goal.manage` ATAU `hris.performance.assessment.manager`) · **Navigasi** Kinerja → Tinjauan tim.
**Kolom.** Header **Tinjauan tim**, deskripsi **Tetapkan sasaran, nilai bawahan langsung dan pantau progres tinjauan tim.** Keadaan kosong **Belum ada siklus yang diterbitkan** / **Siklus kinerja Anda akan muncul di sini setelah HRD menerbitkannya.** Dengan siklus terbit: tombol pemilih siklus, kartu **Laporan tim** kolom **Karyawan**, **Sasaran**, **Diri**, **Atasan**, **Sejawat**, **Tindakan**; aksi baris **Tetapkan sasaran** / **Sasaran** (dialog sasaran), **Nilai** (dialog penilaian atasan), **Tetapkan sejawat** (hanya siklus 360); kartu **Sasaran tim** kolom **Karyawan**, **Sasaran**, **Bobot**, **Nilai target**, **Status**, **Tindakan** dengan **Ubah target** pada sasaran aktif/berubah.
**Keadaan.** Tim kosong: **Tidak ada anggota tim dalam cakupan** / **Bawahan langsung atau karyawan dalam cakupan akses Anda muncul di sini.** Sasaran kosong: keadaan kosong namespace goals. `cycleId` tidak dikenal 403. Batas memuat dan kesalahan ada. Dialog memvalidasi bobot berjumlah 100 (`WEIGHT_CONFIG_INVALID`), skor (`SCORE_OUT_OF_RANGE`), dan jendela penilaian (`ASSESSMENT_WINDOW_CLOSED`).
**Tindakan.** `setGoalsAction`, `changeGoalTargetAction`, `submitManagerAssessmentAction`, `assignPeerReviewersAction`; peristiwa audit `PERFORMANCE_GOALS_SET`, `GOAL_TARGET_CHANGED`, `MANAGER_ASSESSMENT_SUBMITTED`, `PEER_REVIEWER_ASSIGNED`.

## Kompetensi {#mgr-screen-competency}

**Rute** `/performance/competency` · **Guard** salah satu `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage` · **Navigasi** Kinerja → Kompetensi.
**Kolom.** Header **Kompetensi**, deskripsi **Kerangka, pemetaan posisi dan hasil kesenjangan kompetensi.** Manajer hanya melihat tab **Hasil kesenjangan**. Kartu **Kesenjangan kompetensi** dengan deskripsi **Kesenjangan terbaru; data tidak lengkap ditandai tanpa mengarang kesenjangan.** Keadaan kosong **Belum ada kesenjangan kompetensi** / **Hitung kesenjangan setelah memetakan kompetensi ke posisi.** dengan tombol **Hitung kesenjangan**. Bila kesenjangan ada: kolom **Karyawan**, **Kompetensi**, **Diharapkan**, **Saat ini**, **Kesenjangan**, **Status**, **Dihitung**. Dialog **Hitung kesenjangan kompetensi**: **Siklus** (**Semua siklus**), **Karyawan** (**Semua karyawan dalam cakupan** atau `STC-00008 — Software Engineer`), **Posisi** (**Semua posisi**), **Batal**, **Jalankan perhitungan**.
**Keadaan.** `?tab=frameworks` dan `?tab=mappings` dialihkan `/403`. Batas memuat dan kesalahan ada. 403: tidak ada dari tiga token.
**Tindakan.** `computeGapsAction` (guard aksi `hris.competency.mapping.manage` ATAU `hris.competency.gap.read`; halaman juga menampilkan kontrol saat `hris.performance.assessment.manager` dipegang) mencatat `COMPETENCY_GAPS_COMPUTED`.

::: figure {#fig-mgr-screen-performance-competency src="assets/screenshots/id/desktop/performance-competency.webp" alt="Halaman Kompetensi dengan tab Hasil kesenjangan, tombol Hitung kesenjangan, dan keadaan kosong Belum ada kesenjangan kompetensi" caption="Tab Hasil kesenjangan Kompetensi dan kontrol Hitung kesenjangan"}
:::

## Rencana pengembangan {#mgr-screen-development}

**Rute** `/performance/development` · **Guard** `hris.developmentplan.manage` · **Navigasi** Kinerja → Pengembangan.
**Kolom.** Header **Rencana pengembangan**, deskripsi **Rencana pengembangan saya dan tim dengan alur persetujuan.** **Rencana baru** membuka **Rencana pengembangan baru** (`Tambahkan minimal satu item dengan tanggal target.`): **Karyawan** (manajer sendiri dan bawahan langsung), **Siklus** (**Tanpa siklus** bila belum ada siklus terbit), baris item **Tindakan**, **Jenis**, **Tanggal target**, **Kompetensi** (**Tanpa kompetensi**), **Ukuran keberhasilan**, **Tambah item**, **Ajukan untuk persetujuan** dengan petunjuk **Rencana langsung memulai alur persetujuan pengembangan.**, **Batal**, **Buat rencana**. Tabel rencana kolom **Karyawan**, **Status**, **Item**, **Siklus**, **Tindakan**; lencana termasuk **Menunggu persetujuan**; aksi **Ubah** (draf), **Ajukan** (draf), **Tutup rencana** (aktif/selesai). Dialog **Ajukan rencana pengembangan** memiliki **Ajukan rencana**; dialog **Tutup rencana pengembangan** memiliki **Catatan evaluasi** dan **Tutup rencana**.
**Keadaan.** Kosong: **Belum ada rencana pengembangan** / **Buat rencana pengembangan untuk melacak tindakan pertumbuhan.** Pesan validasi tanggal target; `CONFLICT_STATE` bila keadaan rencana tidak mengizinkan transisi. Batas memuat dan kesalahan ada. 403: tanpa `hris.developmentplan.manage`.
**Tindakan.** `createDevelopmentPlanAction`, `updateDevelopmentPlanAction`, `submitDevelopmentPlanAction`, `closeDevelopmentPlanAction`.

## Karier {#mgr-screen-career}

**Rute** `/performance/career` · **Guard** `hris.careerpath.manage` ATAU `hris.performance.cycle.read` · **Navigasi** Kinerja → Karier.
**Kolom.** Header **Karier**, deskripsi **Jalur karier dan kesiapan promosi yang deskriptif.** Tombol pemilih karyawan `STC-00007 — Engineering Manager` dan `STC-00008 — Software Engineer` (bawaan diri sendiri). Kartu **Kesiapan promosi** deskripsi `Tampilan kesiapan deskriptif untuk {name}. Tidak pernah memicu promosi.`; lencana **Data tidak cukup**, catatan **Hanya deskriptif — tidak pernah memicu promosi.**; kolom **Posisi**, **Nilai kinerja**, **Masa jabatan (tahun)** `2`, **Rencana pengembangan terbuka** `0`; daftar **Data yang hilang** (**Nilai kinerja**, **Kesenjangan kompetensi**), **Kesenjangan kompetensi** (**Belum ada kesenjangan kompetensi**), **Jalur karier** (**Belum ada jalur karier** / **Buat jalur karier untuk menampilkan opsi pertumbuhan.**). Tidak ada tombol **Jalur karier baru** karena `hris.careerpath.manage` tidak diberikan.
**Keadaan.** Tanpa karyawan tertaut: **Belum ada data karyawan tertaut** / **Kesiapan muncul saat akun tertaut ke data karyawan.** Batas memuat dan kesalahan ada. 403: tidak ada dari kedua token.
**Tindakan.** Tampilan deskriptif baca-saja; tanpa promosi atau aksi tulis.

::: figure {#fig-mgr-screen-performance-career src="assets/screenshots/id/desktop/performance-career.webp" alt="Halaman Karier dengan pemilih karyawan, kartu Kesiapan promosi yang menampilkan Data tidak cukup, Posisi Engineering Manager, masa jabatan 2 tahun, dan panel Kesenjangan kompetensi serta Jalur karier kosong" caption="Kesiapan karier untuk manajer dan bawahan langsung hasil seed"}
:::

## Katalog laporan {#mgr-screen-reports}

**Rute** `/reports` · **Guard** `hris.report.view` · **Navigasi** Laporan → Laporan.
**Kolom.** Header **Laporan**, deskripsi **Jelajahi katalog laporan berdasarkan modul. Hanya laporan dalam cakupan izin Anda yang ditampilkan.** Bagian **Karyawan** (Direktori karyawan `employee.directory` 4 filter; Jumlah karyawan `employee.headcount` 9 filter), **Kehadiran & cuti** (Rekap kehadiran `attendance.recap` 9 filter; Saldo cuti `leave.balances` 6 filter; Rekap cuti `leave.recap` 12 filter), **Kinerja** (Distribusi rating kinerja `performance.rating_distribution` 4 filter; Kesenjangan kompetensi `performance.competency_gap` 7 filter). Setiap kartu memiliki **Buka laporan**.
**Keadaan.** Kosong: **Tidak ada laporan tersedia** / **Peran Anda saat ini tidak memiliki laporan yang dapat dilihat.** Batas memuat dan kesalahan ada. 403: tanpa `hris.report.view`.
**Tindakan.** Buka laporan menuju `/reports/[key]`.

::: figure {#fig-mgr-screen-reports src="assets/screenshots/id/desktop/reports.webp" alt="Katalog Laporan yang dikelompokkan menjadi Karyawan, Kehadiran dan cuti, serta Kinerja dengan tujuh kartu laporan yang menampilkan kunci, jumlah filter, dan tombol Buka laporan" caption="Katalog Laporan dengan tujuh laporan yang terlihat oleh Manajer"}
:::

## Detail laporan {#mgr-screen-report-detail}

**Rute** `/reports/[key]` · **Guard** `hris.report.view` DAN izin definisi · **Dibuka dari** **Buka laporan**.
**Kolom.** Header judul laporan dengan aksi **Kembali ke laporan**, **Simpan tampilan**, **Ekspor** nonaktif (alasan **Anda memerlukan izin untuk meminta ekspor.**). Kartu **Filter** dengan **Hanya filter yang didukung laporan ini yang dikirim ke kueri.** dan hanya kolom yang didukung, **Terapkan filter** dan **Atur ulang**. Baris hasil `{count} baris` dan **Per {time}**; lencana tampilan diterapkan **Diterapkan: {name}** dengan **Hapus tampilan**. Peringatan penyamaran **Beberapa field disamarkan untuk peran Anda** / **Nilai yang tidak dapat dibaca peran Anda dihilangkan: {fields}**. Kartu **Tampilan tersimpan** (`Tampilan pribadi bersifat personal. Tampilan dibagikan mengevaluasi cakupan Anda sendiri saat diterapkan.`) dengan teks kosong **Belum ada tampilan tersimpan** / **Simpan filter saat ini untuk digunakan kembali nanti.** atau baris yang menampilkan nama tampilan, lencana **Pribadi** / **Dibagikan** / **Dibagikan oleh pengguna lain**, **Diperbarui {time}**, **Terapkan**, dan untuk pemilik **Ubah** dan **Hapus**. Tabel hasil berjudul `Hasil {report}` dengan kolom khusus laporan; keadaan kosong **Tidak ada baris yang cocok** / **Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.** dengan **Hapus filter** bila filter diisi.
**Dialog Simpan tampilan.** **Nama tampilan** (placeholder **mis. Staf Jakarta aktif**), **Visibilitas** (hanya **Pribadi**; petunjuk **Membagikan tampilan memerlukan izin pengelola katalog laporan.**), **Batal**, **Simpan tampilan**. Dialog **Ubah tampilan tersimpan** memiliki **Nama tampilan**, **Visibilitas**, **Batal**, **Simpan perubahan**; **Hapus tampilan tersimpan?** mengonfirmasi **Hapus "{name}"? Tindakan ini tidak dapat dibatalkan.** dengan **Hapus tampilan**.
**Himpunan kolom laporan.** Direktori karyawan: Employee Id, Employee Code, Full Name, Preferred Name, Personal Email, Phone, Status, Org Unit Id, Org Unit Code, Org Unit Name, Position Title, Employment Type Id, Employment Type Code, Start Date (kolom sensitif NIK, NPWP, BPJS, bank, dan gaji dihilangkan dan disebut dalam peringatan penyamaran). Jumlah karyawan: Month, Org Unit Id, Org Unit Code, Org Unit Name, Status, Employment Type Id, Employment Type Code, Headcount. Rekap kehadiran: Record Type, Employee Id, Employee Code, Employee Name, Work Date, Day Status, Clock In At, Clock Out At, Worked Minutes, Late Minutes, Work Mode, Geofence Result, Days. Saldo cuti: Employee Id, Leave Type Id, Leave Type Code, Leave Type Name, Period Year, Opening, Granted, Carried Forward, Used, Pending, Expired, Available. Rekap cuti: Request Id, Employee Id, Employee Code, Employee Name, Leave Type Id, Leave Type Code, Leave Type Name, Start Date, End Date, Days Requested, Status, Decided At, Created At. Distribusi rating kinerja: Cycle Id, Cycle Name, Org Unit Id, Org Unit Code, Org Unit Name, Rating (sensitif, dibatasi `hris.performance.cycle.read`), Count. Kesenjangan kompetensi: Gap Id, Employee Id, Employee Code, Employee Name, Org Unit Id, Org Unit Code, Org Unit Name, Cycle Id, Competency Id, Competency Code, Competency Name, Expected Level, Current Level, Gap, Status, Computed At.
**Keadaan.** Peringatan kesalahan berjudul **Filter tidak diterima** dengan pesan `FILTER_NOT_ALLOWED`, `VALIDATION_FAILED`, `RANGE_TOO_LARGE`. Kunci tidak dikenal 404; definisi di luar cakupan 403; batas memuat dan kesalahan ada. Konflik tampilan tersimpan mengembalikan `REPORT_VIEW_CONFLICT`.
**Tindakan.** `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`; formulir filter GET; kueri laporan berjalan saat halaman dimuat; tanpa mutasi ekspor atau berbagi.

::: figure {#fig-mgr-screen-report-leave src="assets/screenshots/id/desktop/report-leave-balances.webp" alt="Laporan Saldo cuti dengan enam filter, tiga baris Annual Leave, Sick Leave, dan Unpaid Leave pada 2026, keadaan kosong tampilan tersimpan, dan tombol Ekspor nonaktif" caption="Laporan Saldo cuti yang menampilkan tiga baris saldo bawahan langsung"}
:::

## Ekspor (terlarang) {#mgr-screen-exports}

**Rute** `/exports` · **Guard** `hris.report.view` DAN (`hris.report.export` ATAU `hris.audit.read`) · **Coverage** tercantum dapat dijangkau oleh token pertama, ditolak guard halaman langsung.
**Hasil.** Kunjungan langsung dialihkan ke `/403` (Akses ditolak). Tidak ada tangkapan layar manifes yang dikomit karena halaman ini adalah batas kesalahan untuk peran ini. Tombol Ekspor laporan nonaktif dengan **Anda memerlukan izin untuk meminta ekspor.**
**Tindakan.** Tidak ada; aksi permintaan ekspor dan token unduhan tidak dapat dijangkau.

## Pengaturan: profil {#mgr-screen-settings-profile}

**Rute** `/settings/profile` · **Guard** sesi terautentikasi · **Navigasi** Navigasi halaman Pengaturan → Profil (dari `SettingsNav`, bukan sidebar utama; `/settings` dialihkan ke sini dan pintasan dasbor membuka Profil, Kata sandi, dan Keamanan).
**Kolom.** Header **Pengaturan** dengan tab navigasi halaman **Profil**, **Kata sandi**, **Tampilan**, **Keamanan**. Kartu **Profil** (`Perbarui informasi pribadi Anda.`): **Nama** (`#profile-name`), **Email** (`#profile-email`) dengan petunjuk **Mengubah email mungkin memerlukan verifikasi.**, **Telepon**, **Jabatan**, **Simpan profil**.
**Keadaan.** Validasi **Nama harus antara 2 dan 120 karakter.**, **Masukkan alamat email yang valid.**; kesalahan server **emailInUse** bila akun lain memakai email; toast berhasil **Profil diperbarui.** Batas memuat dan kesalahan ada.
**Tindakan.** `updateProfileAction` memperbarui nama, email, telepon, dan jabatan akun; perubahan email menghapus verifikasi dan mungkin mengirim email verifikasi.

::: figure {#fig-mgr-screen-settings-profile src="assets/screenshots/id/desktop/settings-profile.webp" alt="Halaman Pengaturan Profil dengan kolom Nama, Email, Telepon, dan Jabatan serta tombol Simpan profil" caption="Formulir profil Pengaturan"}
:::

## Pengaturan: kata sandi {#mgr-screen-settings-password}

**Rute** `/settings/password` · **Guard** sesi terautentikasi · **Navigasi** Navigasi halaman Pengaturan → Kata sandi (bukan sidebar utama).
**Kolom.** Header **Pengaturan**; kartu **Kata sandi** (`Gunakan kata sandi yang kuat dan tidak dipakai ulang.`): **Kata sandi saat ini**, **Kata sandi baru**, **Konfirmasi kata sandi baru**, **Perbarui kata sandi**.
**Keadaan.** Validasi **Kolom ini wajib diisi.**, **Kata sandi harus antara 8 dan 128 karakter.**, **Kata sandi tidak cocok.**; kata sandi saat ini salah menampilkan **Kata sandi salah.**; toast berhasil **Kata sandi diperbarui.** Batas memuat dan kesalahan ada.
**Tindakan.** Mengirim ke endpoint ubah kata sandi Better Auth; layar ini tidak menulis peristiwa audit.

::: figure {#fig-mgr-screen-settings-password src="assets/screenshots/id/desktop/settings-password.webp" alt="Halaman Pengaturan Kata sandi dengan kolom Kata sandi saat ini, Kata sandi baru, dan Konfirmasi kata sandi baru serta tombol Perbarui kata sandi" caption="Formulir kata sandi Pengaturan"}
:::

## Pengaturan: tampilan {#mgr-screen-settings-appearance}

**Rute** `/settings/appearance` · **Guard** sesi terautentikasi · **Navigasi** Navigasi halaman Pengaturan → Tampilan (bukan sidebar utama).
**Kolom.** Header **Pengaturan**; kartu **Tampilan** (`Pilih tampilan aplikasi.`): grup tombol **Tema** **Terang**, **Gelap**, **Sistem**; pilih **Bahasa** (`English`, `Bahasa Indonesia`); grid **Tema warna** (`Pilih palet untuk mode terang dan gelap. Default-nya adalah palet bergaya Stripe.`) dengan opsi **Stripe default**, **AMOLED amoled**, **Aura aura**, **Ayu ayu**, **Carbonfox carbonfox**, **Catppuccin Frappe catppuccin-frappe**, **Catppuccin Macchiato catppuccin-macchiato**, **Catppuccin catppuccin**, **Cobalt2 cobalt2**, **Cursor cursor**, **Dracula dracula**, **Everforest everforest**, **Flexoki flexoki**, **GitHub github**, **Gruvbox gruvbox**, **Kanagawa kanagawa**, **Lucent Orng lucent-orng**, **Material material**, **Matrix matrix**, **Mercury mercury**, **Monokai monokai**, **Night Owl nightowl**, **Nord nord**, **OC-2 oc-2**, **One Dark one-dark**, **One Dark Pro onedarkpro**, **OpenCode opencode**, **Orng orng**, **Osaka Jade osaka-jade**, **Palenight palenight**, **Rose Pine rosepine**, **Shades of Purple shadesofpurple**, **Solarized solarized**, **Synthwave '84 synthwave84**, **Tokyonight tokyonight**, **Vercel vercel**, **Vesper vesper**, **Zenburn zenburn**.
**Keadaan.** Perubahan bahasa memanggil `setLocale` dan menyegarkan; pilihan disimpan dalam cookie `locale`. Tema dan tema warna disimpan dalam cookie; kunci pesan berhasil `settings.appearance.saved`.
**Tindakan.** `setLocale`; pilihan tema; tanpa izin sisi server.

## Pengaturan: keamanan {#mgr-screen-settings-security}

**Rute** `/settings/security` · **Guard** sesi terautentikasi · **Navigasi** Navigasi halaman Pengaturan → Keamanan (bukan sidebar utama; juga terjangkau dari pintasan Keamanan dasbor).
**Kolom.** Header **Pengaturan**; kartu **Keamanan** (`Lindungi akun Anda dengan autentikasi dua faktor.`): **Autentikasi dua faktor** lencana **Nonaktif**, tombol **Aktifkan 2FA**. Dialog aktifkan berjudul **Aktifkan 2FA** dengan deskripsi **Lindungi akun Anda dengan autentikasi dua faktor.**, kolom **Konfirmasi kata sandi Anda.**, **Batal**, **Aktifkan 2FA** (nonaktif sampai kata sandi diisi). Langkah verifikasi (setelah kata sandi valid) menampilkan **Pindai kode QR ini dengan aplikasi autentikator Anda.**, **Atau masukkan rahasia ini secara manual.**, **Kode 6 digit**, **Verifikasi kode**, lalu **Simpan kode cadangan ini di tempat aman. Setiap kode hanya bisa dipakai sekali.** dan **Konfirmasi kata sandi Anda.**
**Keadaan.** Kata sandi salah menampilkan **Kata sandi Anda salah.**; kode tidak valid menampilkan **Kode itu tidak valid.**; toast berhasil **Autentikasi dua faktor aktif.** atau **Autentikasi dua faktor nonaktif.** Saat aktif kartu menampilkan lencana **Aktif** dan tombol **Nonaktifkan 2FA** dengan dialog konfirmasi kata sandi.
**Tindakan.** Panggilan aktifkan, verifikasi, dan nonaktifkan dua faktor Better Auth; tanpa token izin selain sesi.

::: figure {#fig-mgr-screen-settings-security src="assets/screenshots/id/desktop/settings-security.webp" alt="Halaman Pengaturan Keamanan yang menampilkan Autentikasi dua faktor dengan lencana Nonaktif dan tombol Aktifkan 2FA" caption="Keamanan Pengaturan dengan autentikasi dua faktor nonaktif"}
:::

## Halaman akses ditolak {#mgr-screen-403}

**Rute** `/403` · **Guard** halaman kesalahan publik yang dipakai pengalihan halaman.
**Kolom.** Angka besar `403`, judul **Akses ditolak**, deskripsi **Anda tidak punya izin untuk melihat halaman ini.**, tombol **Kembali ke dasbor** menuju `/dashboard`.
**Keadaan.** Dirender setiap kali guard rute mengalihkan karena izin, cakupan, atau tenant yang hilang; tidak ada tangkapan layar manifes karena gambar batas kesalahan dikecualikan oleh konvensi. Data tidak dikenal merender halaman 404 **Halaman tidak ditemukan** / **Halaman yang Anda cari tidak ada.** dengan **Kembali ke beranda**.
