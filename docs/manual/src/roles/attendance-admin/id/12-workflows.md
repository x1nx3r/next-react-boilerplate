# Alur kerja harian {#attendance-admin-workflows}

Tugas-tugas ini memandu pekerjaan harian dan mingguan Admin Kehadiran pada
aplikasi hasil seed yang berjalan. Setiap langkah menyebutkan layar, token izin
yang menjaganya, kontrol persisnya, dan hasil yang diharapkan. Detail masuk
bersama ada di [Masuk ke aplikasi](#login).

## Masuk dan orientasi {#attendance-admin-daily}

1. Buka `/login` dan masuk sebagai `attendance@example.com` dengan kata sandi
   `password`. Aplikasi mengalihkan ke `/dashboard`.
2. Dasbor menampilkan kartu profil pribadi (inisial avatar **AA**, nama
   **Attendance Admin**, email, lencana peran **Attendance Admin**, status
   **Aktif**, jabatan **Attendance Administrator**, telepon **—**), tiga kartu
   ringkasan (**Peran**, **Status**, **Keamanan** = **Nonaktif**), dan tombol
   **Profil**, **Kata sandi**, **Keamanan**.
3. Sidebar mencantumkan Beranda, Orang (**Direktori**, **Kehadiran**), Saya
   (**Kehadiran saya**, **Cuti saya**), Pekerjaan (**Notifikasi**) dan Laporan
   (**Laporan**, **Ekspor**); menu pengaturan memuat Profil, Kata sandi,
   Tampilan dan Keamanan.

::: figure {#fig-adm-dashboard src="assets/screenshots/id/desktop/dashboard.webp" alt="Dasbor Admin Kehadiran menampilkan kartu profil pribadi, kartu ringkasan Peran, Status dan Keamanan serta tombol pengaturan" caption="Dasbor Admin Kehadiran"}

:::

## Mengelola lokasi kerja dan geofence {#attendance-admin-site-tasks}

1. Buka **Orang → Kehadiran** (`/attendance`). Tab **Lokasi** terpilih secara
   bawaan dan mencantumkan lokasi hasil seed `STC HQ` dengan perusahaan `STC`,
   alamat `Karawang`, zona waktu `Asia/Jakarta`, geofence `-6.30470, 107.30000 ·
150 m`, status **Aktif**, dan aksi baris **Ubah** serta **Arsipkan**.
2. Klik **Buat lokasi**. Isi **Perusahaan** (wajib; hanya `STC` dalam cakupan),
   **Nama** (wajib, maks 200), **Alamat** (opsional, maks 500), **Zona waktu**
   (wajib, maks 100, harus zona IANA seperti `Asia/Jakarta`), **Radius (m)**
   (bilangan bulat positif, bawaan 150), **Lintang** dan **Bujur** (keduanya
   kosong untuk tanpa geofence, atau keduanya terisi dalam −90..90 dan
   −180..180), dan **Aktif**. Kirim **Buat lokasi**.
3. Bila berhasil, toast **Lokasi dibuat.** muncul dan tabel disegarkan.
   Mengubah membuka dialog yang sama berjudul **Ubah lokasi kerja** dengan
   **Simpan lokasi** dan menampilkan **Lokasi diperbarui.**
4. Untuk menonaktifkan lokasi, klik **Arsipkan** dan konfirmasi pada dialog
   peringatan **Arsipkan data ini?** / **Arsipkan STC HQ? Referensi historis
   tetap terjaga.** dengan **Batal** atau **Arsipkan**. Lokasi yang dirujuk
   event kehadiran apa pun tidak dapat diarsipkan; toast menampilkan **Lokasi
   ini dipakai oleh data kehadiran dan tidak dapat diarsipkan.** (`SITE_IN_USE`).
   Basis hasil seed tidak memiliki event kehadiran, sehingga mengarsipkan
   `STC HQ` berhasil sampai ada event yang merujuknya.

::: callout {type="warning" title="Koordinat geofence harus berpasangan lengkap"}

Mengisi lintang tanpa bujur (atau sebaliknya) gagal validasi dengan
**Masukkan lintang dan bujur yang valid bersamaan.** Radius harus bilangan
bulat positif (**Radius harus bilangan bulat positif.**). Zona waktu lokasi
menentukan batas hari untuk setiap absensi dan hari terhitung karyawan yang
ditugaskan pada perusahaan/lokasi tersebut; pastikan nilainya `Asia/Jakarta`
untuk `STC`.

:::

## Mengelola shift {#attendance-admin-shift-tasks}

1. Pada `/attendance`, pilih tab **Shift** (`?tab=shifts`). Shift hasil seed
   adalah `DAY` (**Day Shift**, 08:00–17:00, istirahat 60 menit, toleransi
   terlambat 0 menit) dan `NIGHT` (**Night Shift**, 20:00–05:00 dengan akhiran
   **melewati tengah malam**, istirahat 60 menit, toleransi terlambat 0 menit),
   keduanya aktif dan terpasang ke perusahaan `STC`.
2. Klik **Buat shift**. Isi **Kode** (wajib, maks 64, unik per tenant),
   **Nama** (wajib, maks 200), **Perusahaan** (pilih `STC` atau **Tanpa
   perusahaan (seluruh tenant)**), **Jam mulai** dan **Jam selesai** sebagai
   `HH:MM`, **Melewati tengah malam**, **Istirahat (menit)**, **Toleransi
   terlambat (menit)**, dan **Aktif**. Kirim **Buat shift**.
3. Untuk shift semalam, centang **Melewati tengah malam** dan masukkan jam
   selesai sebelum jam mulai (misalnya 20:00 → 05:00). Shift biasa harus
   berakhir setelah mulai. Bila berhasil, toast **Shift dibuat.** muncul.
4. Untuk mengarsipkan, klik **Arsipkan**; shift yang dipakai jadwal aktif mana
   pun tidak dapat diarsipkan dan toast menampilkan **Shift ini dipakai oleh
   jadwal aktif dan tidak dapat dinonaktifkan.** (`SHIFT_IN_USE`). Pada basis
   hasil seed hanya `DAY` yang dirujuk jadwal `STC-00008`, sehingga `DAY`
   mengembalikan `SHIFT_IN_USE` sedangkan `NIGHT` berhasil diarsipkan.

::: figure {#fig-adm-shifts src="assets/screenshots/id/desktop/attendance-shifts.webp" alt="Tab Shift administrasi kehadiran dengan baris Day Shift dan Night Shift menampilkan rentang waktu, istirahat, toleransi terlambat dan aksi Arsipkan" caption="Tab Shift dengan shift Day dan Night hasil seed"}

:::

::: callout {type="note" title="Konflik kode shift"}

Kode shift unik per tenant. Memakai ulang kode yang ada menghasilkan
`SHIFT_CODE_CONFLICT` dengan pesan **Shift dengan kode ini sudah ada.**
Toleransi terlambat pada shift bekerja bersama konfigurasi global
`late_tolerance_minutes`; nilai pada shift itulah yang dipakai perhitungan
hari.

:::

## Mengelola jadwal karyawan {#attendance-admin-schedule-tasks}

1. Pada `/attendance`, pilih tab **Jadwal** (`?tab=schedules`). Jadwal hasil
   seed menetapkan **STC-00008 — Software Engineer** pada **DAY — Day Shift**,
   berlaku mulai `2026-01-01` tanpa tanggal berakhir, hari kerja **Senin,
   Selasa, Rabu, Kamis, Jumat**, status **Aktif**.
2. Klik **Buat jadwal**. Isi **Karyawan** (wajib; pemilih mencantumkan
   karyawan dalam cakupan sebagai `kode — nama`), **Shift** (`DAY`, `NIGHT`
   atau **Tanpa shift**), **Berlaku mulai** (tanggal wajib), **Berlaku sampai**
   (opsional; kosong berarti terbuka), **Hari kerja** (kotak centang Senin
   sampai Minggu, minimal satu), dan **Aktif**. Kirim **Buat jadwal**.
3. Periode aktif yang tumpang tindih untuk karyawan yang sama ditolak dengan
   **Karyawan ini sudah memiliki periode jadwal yang tumpang tindih.**
   (`SCHEDULE_OVERLAP`). **Berlaku sampai** lebih awal dari **Berlaku mulai**
   gagal dengan **Berlaku sampai harus pada atau setelah berlaku mulai.**
4. Arsipkan jadwal dengan **Arsipkan** dan konfirmasi; toast **Jadwal
   diarsipkan.** muncul. Jadwal diarsipkan tetap terlihat dengan lencana
   **Diarsipkan** dan dapat diubah untuk mencentang **Aktif** lagi.

::: figure {#fig-adm-schedules src="assets/screenshots/id/desktop/attendance-schedules.webp" alt="Tab Jadwal administrasi kehadiran menampilkan jadwal STC-00008 dengan Day Shift, tanggal berlaku dan hari kerja Senin sampai Jumat" caption="Tab Jadwal dengan jadwal karyawan hasil seed"}

:::

::: callout {type="tip" title="Hari kerja dan daftar libur"}

Saat karyawan memiliki jadwal aktif, hari kerja jadwal menentukan apakah hari
kosong dihitung **Libur** (bukan hari kerja) atau **Tidak hadir**. Hari pada
konfigurasi `ATTENDANCE.holidays` selalu **Libur**. Tanpa shift pada jadwal,
karyawan yang tetap memiliki absensi dihitung sebagai hari **Pengecualian**.

:::

## Meninjau hari kehadiran dan pengecualian {#attendance-admin-day-tasks}

1. Buka **Hari kehadiran** dari header `/attendance` (`/attendance/days`).
   Kartu filter berisi **ID karyawan**, **Dari**, **Sampai**, **Status** (Semua
   status, Hadir, Terlambat, Tidak hadir, Cuti, Libur, Pengecualian, Menunggu)
   dan **Saring**. Dengan basis hasil seed dan jam beku, tabel kosong dan
   menampilkan **Tidak ada hari kehadiran ditemukan.**
2. Saring berdasarkan id karyawan, jendela tanggal, dan/atau status. Daftar
   dibatasi 100 baris per muat (maksimum 200), diurutkan tanggal kerja menurun.
   Jendela bawaan adalah 30 hari terakhir berakhir hari ini di zona waktu
   perusahaan; rentang eksplisit paling panjang 366 hari (`RANGE_TOO_LARGE`
   bila lebih besar) dan rentang terbalik gagal validasi.
3. Buka **Pengecualian kehadiran** (`/attendance/exceptions`) dari header atau
   tombol pengecualian. Filternya **ID karyawan**, **Tanggal kerja**, **Status**
   (Terbuka, Menunggu, Disetujui, Ditolak, Dibatalkan) dan **Saring**. Basis
   hasil seed tidak memiliki pengecualian dan menampilkan **Tidak ada
   pengecualian kehadiran** dengan pembantu **Pengecualian absensi hilang tampil
   di sini setelah terdeteksi.** Daftar ini tidak memiliki jendela tanggal
   bawaan atau batas 366 hari: **Tanggal kerja** menyaring satu tanggal persis,
   dan pengecualian lama tetap dikembalikan bila tanggal tidak diisi.

::: figure {#fig-adm-days src="assets/screenshots/id/desktop/attendance-days.webp" alt="Halaman hari kehadiran dengan filter ID karyawan, Dari, Sampai dan Status serta pesan hari kehadiran kosong" caption="Kartu filter hari kehadiran dan daftar kosong"}

:::

::: figure {#fig-adm-exceptions src="assets/screenshots/id/desktop/attendance-exceptions.webp" alt="Halaman pengecualian kehadiran dengan filter ID karyawan, Tanggal kerja dan Status serta pesan keadaan kosong" caption="Halaman pengecualian kehadiran"}

:::

## Mengajukan dan melacak permintaan koreksi {#attendance-admin-correction-tasks}

1. Buka `/attendance/corrections` dari tombol **Permintaan koreksi** pada
   `/attendance`. Halaman memiliki kartu **Ajukan koreksi** dengan **Tanggal
   kerja**, **Jenis koreksi** (Check-in hilang, Check-out hilang, Waktu salah),
   **Waktu absensi yang diusulkan** (datetime-local), **Alasan** dan **Ajukan
   koreksi**.
2. Ajukan koreksi untuk diri sendiri (karyawan pelaku `STC-00010`) atau, karena
   peran ini memegang `hris.attendance.correction.admin`, untuk karyawan lain
   melalui API/layanan. Tanggal kerja tidak boleh di masa depan dan harus dalam
   `ATTENDANCE.correction_window_days` terakhir (bawaan 7 hari); bila tidak,
   Anda mendapat `VALIDATION_FAILED` atau `CORRECTION_WINDOW_EXPIRED`.
3. Koreksi menunggu ganda untuk karyawan, tanggal kerja, dan jenis yang sama
   ditolak dengan `CORRECTION_ALREADY_EXISTS`. Pengajuan sukses dialihkan
   dengan **Permintaan koreksi telah diajukan.**
4. Kartu bawah **Permintaan koreksi** mencantumkan koreksi 30 hari terakhir
   dengan kolom **Karyawan**, **Tanggal kerja**, **Jenis**, **Status**,
   **Alasan**. Karena peran ini tidak memiliki
   `hris.attendance.correction.approve`, kolom **Tindakan** tidak dirender dan
   tidak ada tautan **Tinjau**.
5. Tombol terpisah **Koreksi massal** tampil karena peran memegang
   `hris.attendance.correction.admin`; tombol membuka `/corrections/bulk`.

::: figure {#fig-adm-corrections src="assets/screenshots/id/desktop/attendance-corrections.webp" alt="Halaman koreksi kehadiran dengan formulir permintaan koreksi dan daftar permintaan koreksi kosong" caption="Formulir dan daftar permintaan koreksi kehadiran"}

:::

::: callout {type="warning" title="Persetujuan diri dan keputusan"}

Koreksi yang Anda ajukan memulai alur kerja `ATTENDANCE_CORRECTION` dengan
langkah manajer dan langkah HRD. Anda tidak dapat memutuskannya: rute dan API
keputusan memerlukan `hris.attendance.correction.approve`, yang tidak dimiliki
peran ini, dan pengaju juga diblokir oleh `SELF_APPROVAL_FORBIDDEN`. Gunakan
koreksi admin massal hanya saat Anda sengaja menerapkan koreksi sebagai
administrator kehadiran.

:::

## Menjalankan koreksi admin massal {#attendance-admin-bulk-tasks}

1. Buka `/corrections/bulk` (penjaga `hris.attendance.correction.admin`).
   Formulirnya memiliki **Alasan batch** (wajib, maks 2000), **Baris (JSON)**
   dengan placeholder `Array dari '{' employeeId, workDate, correctionType,
proposedTime, reason? '}'.` dan **Hanya uji coba** (`dryRun`). Kirim **Kirim
   batch**.
2. Setiap baris memerlukan `employeeId`, `workDate` (`YYYY-MM-DD`),
   `correctionType` (`MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`) dan
   `proposedTime` (ISO datetime); `reason` opsional dan jatuh ke alasan batch.
   Batch memuat paling banyak 200 baris (`BATCH_LIMIT_EXCEEDED`).
3. **Hanya uji coba** memvalidasi tiap baris tanpa menulis; banner hasil
   bertuliskan **Uji coba selesai: {applied} valid, {failed} tidak valid.**
   Batch nyata menerapkan tiap baris di dalam savepoint sendiri dan melaporkan
   **Batch {batchId}: {applied} diterapkan, {failed} gagal.**
4. Baris yang diterapkan dibuat sebagai `PENDING` dengan `decidedBy` diisi
   pelaku dan event audit `ATTENDANCE_CORRECTION_BATCH` mencatat id batch,
   total, diterapkan, gagal, dan alasan.

::: figure {#fig-adm-bulk src="assets/screenshots/id/desktop/corrections-bulk.webp" alt="Halaman koreksi kehadiran massal dengan Alasan batch, area teks Baris JSON, kotak centang Hanya uji coba dan tombol Kirim batch" caption="Formulir koreksi massal"}

:::

## Menjalankan laporan dan mengelola tampilan tersimpan {#attendance-admin-report-tasks}

1. Buka **Laporan → Laporan** (`/reports`). Enam kartu terlihat untuk peran
   ini: **Direktori karyawan** (`employee.directory`, 4 filter), **Jumlah
   karyawan** (`employee.headcount`, 9 filter), **Rekap kehadiran**
   (`attendance.recap`, 9 filter), **Saldo cuti** (`leave.balances`, 6 filter),
   **Rekap cuti** (`leave.recap`, 12 filter) dan **Distribusi rating kinerja**
   (`performance.rating_distribution`, 4 filter).
2. Buka **Rekap kehadiran**. Halaman detail menampilkan **Kembali ke laporan**,
   **Simpan tampilan**, **Ekspor**, kartu **Filter** dengan **ID karyawan**,
   **Karyawan**, **Dari**, **Sampai**, **Tanggal mulai**, **Tanggal akhir**,
   **Tanggal dari**, **Tanggal sampai**, **Status**, **Terapkan filter** dan
   **Atur ulang**, lalu jumlah baris, **Per {time}**, kartu **Tampilan
   tersimpan** dan tabel hasil.
3. Simpan filter saat ini dengan **Simpan tampilan** (nama, visibilitas Pribadi
   atau Dibagikan; membagikan memerlukan `hris.report.catalog.manage`, yang
   tidak dimiliki peran ini, sehingga opsi berbagi menjelaskan **Membagikan
   tampilan memerlukan izin pengelola katalog laporan.**). Ubah atau hapus
   tampilan milik Anda sendiri.
4. Nilai tersamar disebutkan dalam peringatan: pada **Direktori karyawan**
   peringatan berbunyi **Beberapa field disamarkan untuk peran Anda** dan
   mencantumkan Bank Account Holder, Bank Account Number, Bank Name, Base
   Salary, NIK, NPWP dan nomor BPJS; pada **Distribusi rating kinerja** field
   tersamar adalah **Rating**. Laporan sensitif tetap menonaktifkan ekspor
   dengan **Laporan sensitif ini juga memerlukan izin ekspor sensitif.**

::: figure {#fig-adm-reports src="assets/screenshots/id/desktop/reports-catalog.webp" alt="Katalog laporan dengan enam kartu laporan dikelompokkan di bawah Karyawan, Kehadiran dan cuti, serta Kinerja" caption="Katalog laporan untuk Admin Kehadiran"}

:::

::: figure {#fig-adm-report-detail src="assets/screenshots/id/desktop/report-attendance-recap.webp" alt="Detail laporan rekap kehadiran dengan filter, kartu tampilan tersimpan dan nol baris" caption="Detail laporan rekap kehadiran"}

:::

## Meminta dan mengunduh ekspor {#attendance-admin-export-tasks}

1. Buka **Laporan → Ekspor** (`/exports`). Header memiliki **Kembali ke
   laporan** dan **Minta ekspor**; basis hasil seed tidak memiliki pekerjaan
   dan menampilkan **Belum ada pekerjaan ekspor** dengan **Jelajahi laporan**.
2. Dari detail laporan atau dari `/exports`, klik **Ekspor** / **Minta
   ekspor**, pilih **Laporan** dan **Format** (CSV atau HTML) lalu kirim **Minta
   ekspor**; toast **Ekspor diminta. Pantau kemajuan di Ekspor.** muncul.
3. Tabel Ekspor mencantumkan **Laporan**, **Format**, **Status** (Dalam
   antrean, Berjalan, Siap, Gagal, Kedaluwarsa), **Baris**, **Diminta**,
   **Kedaluwarsa** dan **Aksi** (**Unduh** saat artefak siap). Artefak
   kedaluwarsa menampilkan **Artefak ekspor ini sudah kedaluwarsa.**

::: figure {#fig-adm-exports src="assets/screenshots/id/desktop/exports.webp" alt="Halaman ekspor dengan tombol Kembali ke laporan dan Minta ekspor serta pesan daftar pekerjaan ekspor kosong" caption="Halaman ekspor dengan daftar pekerjaan kosong"}

:::

## Layanan mandiri: kehadiran saya dan cuti saya {#attendance-admin-self-tasks}

1. Buka **Saya → Kehadiran saya** (`/me/attendance`). Kartu **Hari ini**
   menampilkan tanggal dan zona waktu (`2026-01-01 · Asia/Jakarta` pada jam
   beku), lencana **Belum absen** dengan waktu check-in/check-out, menit
   **Kerja** dan **Terlambat**, **Mode kerja** (`Di kantor (WFO)` atau `Dari
rumah (WFH)`), **Foto absensi** (wajib secara bawaan) dan kolom opsional
   **Lintang** / **Bujur**, lalu tombol **Check-in** dan **Check-out**.
   **Check-in** nonaktif selama check-in terbuka; **Check-out** nonaktif sampai
   ada check-in.
2. Di bawahnya, **Riwayat kehadiran** mencantumkan hari terhitung terakhir Anda
   (kosong pada basis hasil seed: **Belum ada data kehadiran**) dan kartu
   **Kuota cuti** menampilkan saldo 2026 (Annual Leave tersedia 12, Sick Leave
   0, Unpaid Leave 0) dengan tautan **Permintaan koreksi** dan **Cuti saya**.
3. Buka **Saya → Cuti saya** (`/me/leave`). Karena peran tidak memiliki
   `hris.leave.request`, tidak ada tombol **Ajukan cuti** dan tidak ada kontrol
   pembatalan. Kartu saldo menampilkan **Tersedia**, **Hak**, **Terpakai** dan
   **Menunggu** per jenis cuti; **Permintaan cuti saya** kosong (**Belum ada
   permintaan cuti** dengan **Ajukan cuti untuk melihatnya di sini.**).

::: figure {#fig-adm-me-attendance src="assets/screenshots/id/desktop/me-attendance.webp" alt="Halaman kehadiran saya dengan kartu absensi Hari ini, mode kerja, kolom foto dan koordinat, riwayat kehadiran serta kuota cuti" caption="Kartu absensi dan kuota kehadiran saya"}

:::

::: figure {#fig-adm-me-leave src="assets/screenshots/id/desktop/me-leave.webp" alt="Halaman cuti saya menampilkan kartu saldo Annual Leave, Sick Leave dan Unpaid Leave serta daftar permintaan kosong" caption="Saldo cuti saya untuk Admin Kehadiran"}

:::

## Membaca dan membersihkan notifikasi {#attendance-admin-notification-tasks}

1. Buka **Pekerjaan → Notifikasi** (`/notifications`). Akun hasil seed tidak
   memiliki notifikasi: halaman menampilkan **Tidak ada notifikasi** dengan
   **Semua beres. Peringatan baru akan muncul di sini.**, tombol **Kembali ke
   dasbor**, tautan filter **Semua** / **Belum dibaca** dan **Tandai semua
   dibaca** (nonaktif bila tidak ada yang belum dibaca).
2. Saat ada notifikasi, tiap baris memiliki judul, subjek/isi, status baca, dan
   **Tandai dibaca**; **Tandai semua dibaca** menandai semua notifikasi belum
   dibaca. Kedua tindakan berlingkup sesi pengguna yang masuk.

::: figure {#fig-adm-notifications src="assets/screenshots/id/desktop/notifications.webp" alt="Halaman notifikasi dengan filter Semua dan Belum dibaca, tombol Tandai semua dibaca dan keadaan notifikasi kosong" caption="Halaman notifikasi pada basis hasil seed"}

:::

## Memperbarui profil, kata sandi, tampilan, dan autentikasi dua faktor {#attendance-admin-settings-tasks}

1. **Profil** (`/settings/profile`): ubah **Nama** (2–120 karakter), **Email**
   (alamat valid; petunjuk **Mengubah email mungkin memerlukan verifikasi.**),
   **Telepon** dan **Jabatan**, lalu **Simpan profil**. Toast berbunyi
   **Profil diperbarui.**
2. **Kata sandi** (`/settings/password`): masukkan **Kata sandi saat ini**,
   **Kata sandi baru** (8–128 karakter) dan **Konfirmasi kata sandi baru**,
   lalu **Perbarui kata sandi**. Ketidakcocokan menampilkan **Kata sandi tidak
   cocok.**
3. **Tampilan** (`/settings/appearance`): pilih **Tema** (Terang, Gelap,
   Sistem), **Bahasa** (`English` / `Bahasa Indonesia`) dan palet **Tema
   warna**; preferensi disimpan di cookie.
4. **Keamanan** (`/settings/security`): halaman menampilkan **Autentikasi dua
   faktor** dengan lencana **Nonaktif** dan **Aktifkan 2FA**. Mengaktifkan
   meminta **Konfirmasi kata sandi Anda.**, lalu menampilkan kode QR, rahasia
   manual, input **Kode 6 digit**, **Verifikasi kode** dan kode cadangan sekali
   pakai.

::: figure {#fig-adm-settings-security src="assets/screenshots/id/desktop/settings-security.webp" alt="Halaman pengaturan keamanan menampilkan Autentikasi dua faktor Nonaktif dan tombol Aktifkan 2FA" caption="Pengaturan keamanan dengan 2FA nonaktif"}

:::

## Serah terima lintas modul {#attendance-admin-handoffs}

Admin Kehadiran tidak memiliki semua hasil hilir. Tabel di bawah membuat serah
terima eksplisit agar Anda tahu layar atau peran mana yang melanjutkan.

::: table {#tbl-adm-handoffs caption="Serah terima lintas modul untuk Admin Kehadiran"}

| Anda melakukan ini                             | Berikutnya terjadi                                                                   | Siapa yang menyelesaikan                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Mengajukan permintaan koreksi                  | Alur kerja `ATTENDANCE_CORRECTION` dimulai (langkah manajer, langkah HRD)            | Manajer/Admin HR dengan `correction.approve`       |
| Menjalankan koreksi admin massal               | Baris langsung diterapkan dengan `PENDING` + `decidedBy` dan batch audit             | Selesai (tanpa langkah persetujuan)                |
| Mengonfigurasi lokasi/shift/jadwal             | Perhitungan ulang berikutnya memakai zona waktu, jendela shift, atau hari kerja baru | Anda, setelah absensi/ingesti/koreksi berikutnya   |
| Karyawan absen WFO                             | Pemeriksaan geofence memakai lokasi aktif perusahaan dan radius + akurasi            | Sistem, lalu hari terhitung dihitung ulang         |
| Karyawan absen WFH                             | Pemeriksaan `wfh_enabled` dan kuota bulanan                                          | Sistem, lalu hari terhitung dihitung ulang         |
| Job absensi hilang menemukan absensi satu sisi | Membuat pengecualian TERBUKA dan memberi tahu karyawan + manajer utama               | Karyawan mengajukan koreksi; penyetuju memutuskan  |
| Meminta ekspor                                 | Pekerjaan ekspor masuk antrean/diproses; artefak siap dapat diunduh                  | Anda, dari `/exports`                              |
| Saldo cuti berubah                             | Laporan saldo cuti mencerminkan opening/granted/used/pending/available               | Admin HR / peran payroll memiliki konfigurasi cuti |
