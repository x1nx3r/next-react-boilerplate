# Alur kerja dan tugas harian {#manager-workflows}

Bab ini memandu tugas yang dijalankan Manajer di lingkungan STC HRIS hasil seed. Setiap rute, label, dan nilai seed telah diperiksa terhadap aplikasi langsung dengan akun demo `manager@example.com`; gambar merujuk tangkapan layar yang dikomit dari harness jam beku.

## Rutinitas 1: memulai hari di dasbor {#mgr-flow-dashboard}

1. Buka URL aplikasi dan masuk di `/login` dengan `manager@example.com` dan kata sandi `password`.
2. Aplikasi membuka `/dashboard`. Karena peran tidak memegang `hris.identity.user.read`, dasbor menampilkan fallback pribadi: kartu profil dengan inisial avatar, **Engineering Manager**, `manager@example.com`, lencana **Manager** dan **Aktif**, **Jabatan** `Engineering Manager`, dan **Telepon** `—`.
3. Tiga kartu ringkasan menampilkan **Peran** `Manager`, **Status** `Aktif`, dan **Keamanan** `Nonaktif` (dua faktor belum aktif).
4. Gunakan sidebar untuk membuka **Orang → Direktori** atau **Orang → Kehadiran**, layanan mandiri **Saya**, **Pekerjaan → Persetujuan** dan **Notifikasi**, **Penggajian → Slip gaji**, tampilan **Kinerja**, dan **Laporan → Laporan**. Halaman pengaturan tidak ada di sidebar utama; buka dari pintasan dasbor **Profil**, **Kata sandi**, dan **Keamanan** atau dari navigasi halaman `/settings`.
5. Tombol pintasan **Profil**, **Kata sandi**, dan **Keamanan** membuka `/settings/profile`, `/settings/password`, dan `/settings/security`.

::: figure {#fig-mgr-workflow-mobile src="assets/screenshots/id/mobile/dashboard.webp" alt="Dasbor seluler 390 kali 844 piksel dengan header navigasi terlipat, kartu profil Engineering Manager, kartu peran dan status, serta tombol pintasan pengaturan" caption="Dasbor seluler dengan navigasi terlipat dan kartu fallback pribadi"}
:::

::: callout {type="note" title="Mengapa dasbor menampilkan kartu profil"}
Dasbor hanya menampilkan statistik identitas dan tabel pengguna terbaru bila `hris.identity.user.read` diberikan. Manajer tidak memegang token itu, sehingga dasbor adalah ringkasan pribadi dan tidak pernah mencantumkan pengguna di luar cakupan peran.
:::

## Rutinitas 2: memeriksa bawahan langsung {#mgr-flow-person}

1. Buka **Orang → Direktori** (`/people`). Judul halaman adalah **Direktori karyawan** dengan deskripsi **Cari dan telusuri karyawan sesuai cakupan akses Anda.**
2. Tabel menampilkan tepat satu baris: **Kode karyawan** `STC-00008`, **Nama Lengkap** `Software Engineer`, **Unit organisasi** `Engineering`, **Jabatan** `Software Engineer`, **Status** `Aktif`, dan footer **Menampilkan 1 baris** dengan paginasi **Sebelumnya**, `1`, **Berikutnya** (kedua panah nonaktif).
3. Filter adalah **Cari** (placeholder **Kode, nama, atau email**), **Unit organisasi** (bawaan **Semua unit organisasi**; opsi mencakup `ENG · Engineering`, `PLATFORM · Platform`, `PLATFORM_TEAM · Platform Team`, `PRODUCT · Product`, `PRODUCT_TEAM · Product Team`), **Status** (bawaan **Semua status**; opsi **Pra-bergabung**, **Probation**, **Aktif**, **Masa pemberitahuan**, **Berakhir**, **Diarsipkan**), **Terapkan** dan **Bersihkan**. Pencarian mencocokkan kode karyawan, nama legal/panggilan, dan untuk baris manajer hanya kolom administratif; kolom kontak tidak dapat dicari oleh manajer.
4. Pilih nama legal untuk membuka `/people/<id-karyawan>`. Header menampilkan **Software Engineer** dengan meta **STC-00008 · Aktif** dan tombol **Kembali ke direktori**.
5. Peringatan baca-saja mencantumkan kolom tersamarkan: **Beberapa kolom disamarkan untuk peran Anda: Tanggal lahir, Jenis kelamin, Dokumen foto, Email pribadi, Telepon, Alamat, Status pernikahan, Tanggungan, Kontak darurat, Pendidikan, NIK, NPWP, Nomor BPJS Kesehatan, Nomor BPJS Ketenagakerjaan, Nama bank, Nomor rekening, Nama pemilik rekening.** Nilai tersamarkan tampil sebagai `••••`.
6. Tab **Profil** menampilkan bagian yang terlihat: **Identitas** (Nama Lengkap, Nama panggilan), **Kontak dan keluarga** (disamarkan), **Statutori** (disamarkan), **Bank** (disamarkan), **Kepegawaian** (Kode karyawan, Status, Unit organisasi `ENG · Engineering`, Jabatan, Jenis kepegawaian, Tanggal mulai `1 Jan 2024`, Tanggal berakhir, Tanggal berakhir kontrak, Tanggal berakhir probation), dan **Garis pelaporan** (`Atasan` `Engineering Manager`, `Tipe` `Utama`, `Dari` `1 Jan 2024`, `Sampai` `—`, `Catatan` `—`).
7. Tab **Linimasa** menampilkan **Belum ada entri linimasa** dan **Peristiwa kepegawaian akan muncul di sini setelah dibuat.** Tidak ada tombol Buat peristiwa karena `hris.event.create` tidak diberikan.
8. Tab **Dokumen** dan **Onboarding** terlihat di strip tab, tetapi membuka URL tab keduanya (`?tab=documents` atau `?tab=onboarding`) dialihkan ke `/403` karena peran tidak memegang `hris.document.read` dan `hris.onboarding.read`.

::: figure {#fig-mgr-workflow-person src="assets/screenshots/id/desktop/person-detail-annotated.annotated.webp" alt="Profil bawahan langsung dengan peringatan kolom disamarkan dikotaki 1, tab Profil, Linimasa, Dokumen, dan Onboarding dikotaki 2, kartu Identitas dikotaki 3, dan label bahwa kolom tersamarkan tetap tersembunyi" caption="Profil bawahan langsung: peringatan penyamaran (1), tab (2), kartu identitas (3)"}
:::

::: callout {type="warning" title="Data sendiri tidak ada di direktori"}
Cakupan `DIRECT_REPORTS` tidak mencakup data karyawan manajer sendiri. `/people/<id-sendiri>` dialihkan ke `/403`; gunakan **Saya → Profil saya** untuk `STC-00007`.
:::

## Rutinitas 3: meninjau tampilan kehadiran tim {#mgr-flow-attendance}

1. Buka **Orang → Kehadiran** (`/attendance`). Tombol header membuka **Hari kehadiran**, **Koreksi kehadiran**, dan **Pengecualian kehadiran**.
2. Tab **Lokasi** mencantumkan `STC HQ` · perusahaan `STC` · alamat `Karawang` · zona waktu `Asia/Jakarta` · geofence `-6.30470, 107.30000 · 150 m` · **Aktif**. Tidak ada kontrol Lokasi baru atau Ubah karena `hris.attendance.site.manage` tidak diberikan.
3. Tab **Shift** mencantumkan `DAY` **Day Shift** (`08:00–17:00`, istirahat `60 menit`, toleransi terlambat `0 menit`, **Aktif**) dan `NIGHT` **Night Shift** (`20:00–05:00 (melewati tengah malam)`, istirahat `60 menit`, toleransi terlambat `0 menit`, **Aktif**). Kontrol buat, ubah, dan arsipkan disembunyikan.
4. Tab **Jadwal** mencantumkan `STC-00008 — Software Engineer`, shift `DAY — Day Shift`, mulai `2026-01-01`, sampai `—`, hari kerja `Senin, Selasa, Rabu, Kamis, Jumat`, **Aktif**. Kontrol buat, ubah, dan arsipkan disembunyikan.
5. Buka **Hari kehadiran** (`/attendance/days`) dan saring berdasarkan **ID karyawan** (ULID karyawan yang terlihat di URL profil, bukan kode `STC-00008`), **Dari**, **Sampai**, dan **Status** (**Semua status**, **Hadir**, **Terlambat**, **Tidak hadir**, **Cuti**, **Libur**, **Pengecualian**, **Menunggu**). Kirim dengan **Saring**.
6. Buka **Pengecualian kehadiran** (`/attendance/exceptions`) untuk menyaring **ID karyawan**, **Tanggal kerja**, dan **Status** (**Semua status**, **Terbuka**, **Menunggu**, **Disetujui**, **Ditolak**, **Dibatalkan**). Panel kosong berbunyi **Tidak ada pengecualian kehadiran** dan **Pengecualian absensi hilang tampil di sini setelah terdeteksi.**
7. Kedua halaman memakai cakupan bawahan langsung (ditambah karyawan yang diminta eksplisit hanya bila karyawan itu dalam cakupan). Pada baseline seed keduanya tidak memiliki baris karena seed tidak membuat peristiwa atau hari kehadiran.

::: figure {#fig-mgr-workflow-attendance src="assets/screenshots/id/desktop/attendance-annotated.annotated.webp" alt="Halaman administrasi kehadiran dengan tiga tombol pintasan dikotaki 1, tab Lokasi, Shift, dan Jadwal dikotaki 2, tabel lokasi dikotaki 3, dan label yang menyebut lokasi, shift, dan jadwal" caption="Administrasi kehadiran: pintasan (1), tab (2), tabel lokasi baca-saja (3)"}
:::

::: callout {type="tip" title="Konteks zona waktu"}
Wajah karyawan dan waktu deteksi pengecualian memakai zona waktu karyawan atau bawaan tenant `Asia/Jakarta`; gambar jam beku manual menampilkan `2026-01-01` di Asia/Jakarta dan laporan "Per 1 Jan 2026, 07.00" untuk instan jam yang sama.
:::

## Rutinitas 4: mengajukan koreksi kehadiran sendiri {#mgr-flow-correction-submit}

1. Buka **Saya → Kehadiran saya** (`/me/attendance`) dan pilih **Permintaan koreksi**, atau buka **Kehadiran → Koreksi kehadiran** (`/attendance/corrections`).
2. Kedua halaman menampilkan formulir **Ajukan koreksi** yang sama: **Tanggal kerja** (tanggal), **Jenis koreksi** (opsi **Check-in hilang**, **Check-out hilang**, **Waktu salah**), **Waktu absensi yang diusulkan** (datetime-local), **Alasan** (textarea wajib), dan **Ajukan koreksi**.
3. Formulir mengajukan untuk data karyawan manajer yang masuk; tidak ada pemilih karyawan. Batas berasal dari konfigurasi tenant: `correction_window_days` bernilai 7 dan tanggal kerja di masa depan ditolak.
4. Saat berhasil halaman kembali `?submitted=1` dan menampilkan **Permintaan koreksi telah diajukan.** Instans alur kerja adalah `ATTENDANCE_CORRECTION` dengan tingkat berurutan **Manager** lalu **HRD** dan `allowSelfApproval: false`.
5. `/attendance/corrections` mencantumkan koreksi bawahan langsung dalam cakupan; `/me/attendance/corrections` mencantumkan koreksi milik sendiri. Karena cakupan manajer mengecualikan data karyawan manajer, koreksi sendiri yang baru diajukan muncul di `/me/attendance/corrections`, bukan di daftar tim.
6. `CORRECTION_WINDOW_EXPIRED` berarti tanggal lebih tua dari jendela 7 hari; `CORRECTION_ALREADY_EXISTS` berarti koreksi tertunda sudah ada untuk tanggal dan jenis yang sama; `VALIDATION_FAILED` mencakup tanggal masa depan dan kolom wajib yang hilang.

## Rutinitas 5: memutuskan tugas cuti atau koreksi kehadiran {#mgr-flow-approvals}

1. Buka **Pekerjaan → Persetujuan** (`/approvals`). Filter beralih **Menunggu** (bawaan) dan **Selesai**. Kotak masuk seed menampilkan **Tidak ada persetujuan untuk ditinjau** dan **Tugas yang ditugaskan kepada Anda tampil di sini saat permintaan membutuhkan keputusan.**
2. Saat bawahan langsung mengajukan permintaan cuti atau koreksi kehadiran, tugas alur kerja pertama diselesaikan ke manajer PRIMARY subjek, yaitu `manager@example.com`. Kartu menampilkan lencana jenis (**Permintaan cuti** atau **Koreksi kehadiran**), kolom permintaan (jenis cuti, tanggal, hari, status, alasan; atau tanggal kerja, jenis koreksi, waktu yang diusulkan, status, alasan), waktu **Dibuat**, dan **Tinjau**.
3. Pilih **Tinjau** untuk membuka `/approvals/<id-alur-kerja>`. Halaman menampilkan detail **Alur kerja**, **Detail permintaan**, **Linimasa** dengan **Tugas persetujuan** dan **Riwayat keputusan**, serta kartu **Keputusan** saat Anda memegang tugas tertunda.
4. Masukkan **Komentar** opsional lalu pilih **Setujui**, **Tolak**, atau **Kembalikan**. Tolak dan kembalikan memerlukan komentar: formulir menampilkan **Komentar diperlukan untuk tolak atau kembalikan.** dan server menolak dengan `COMMENT_REQUIRED` bila dilewati.
5. Manajer tidak dapat menyetujui permintaan sendiri (`SELF_APPROVAL_FORBIDDEN`); tugas pemberi persetujuan lain mengembalikan `FORBIDDEN_SCOPE`. Setelah persetujuan tingkat pertama alur kerja maju ke langkah HRD; persetujuan akhir menerapkan proyeksi cuti atau peristiwa kehadiran yang dikoreksi.
6. `CONFLICT_STATE` berarti permintaan sudah diputuskan atau tidak lagi tertunda; muat ulang dan tinjau keadaan saat ini.

::: figure {#fig-mgr-workflow-approvals src="assets/screenshots/id/desktop/approvals-annotated.annotated.webp" alt="Halaman Persetujuan dengan filter Menunggu dan Selesai dikotaki 1, panel persetujuan kosong dikotaki 2, dan label bahwa tugas yang ditugaskan kepada Anda tampil di sini" caption="Kotak masuk Persetujuan: filter Menunggu dan Selesai (1) dan panel tugas kosong (2)"}
:::

::: callout {type="danger" title="Keputusan adalah aksi alur kerja"}
Menyetujui, menolak, atau mengembalikan menulis aksi alur kerja, memperbarui status cuti atau koreksi, dan mencatat peristiwa audit (`LEAVE_APPROVED` atau `ATTENDANCE_CORRECTION_APPROVED`, serta kerabatnya). Pastikan detail permintaan dan komentar benar sebelum mengirim.
:::

## Rutinitas 6: mencatat absensi sendiri {#mgr-flow-punch}

1. Buka **Saya → Kehadiran saya** (`/me/attendance`). Kartu **Hari ini** berbunyi `2026-01-01 · Asia/Jakarta`, lencana **Belum absen**, **Check-in** `—`, **Check-out** `—`, **Kerja** `0 menit`, **Terlambat** `0 menit`.
2. Pilih **Mode kerja** (**Di kantor (WFO)** atau **Dari rumah (WFH)**), lampirkan **Foto absensi** (foto wajib karena `photo_required` bernilai true), dan opsional isi **Lintang (opsional)** dan **Bujur (opsional)**. Membiarkan koordinat kosong memakai geolokasi perangkat; bila peramban memblokir lokasi, masukkan keduanya secara manual dalam -90 sampai 90 dan -180 sampai 180.
3. **Check-in** aktif; **Check-out** tetap nonaktif sampai ada check-in terbuka. Absensi yang berhasil memunculkan toast **Check-in berhasil.** atau **Check-out berhasil.** dan tampil di **Riwayat kehadiran** setelah hari dihitung.
4. Kesalahan dipetakan dari API: `CAMERA_PERMISSION_REQUIRED` bila foto hilang, `OUTSIDE_GEOFENCE` bila titik di luar radius 150 m, `GEOFENCE_NOT_CONFIGURED` bila lokasi tidak punya geofence, `NO_OPEN_CHECK_IN` saat check-out tanpa check-in terbuka, `WFH_NOT_ELIGIBLE` / `WFH_QUOTA_EXCEEDED` untuk aturan kerja dari rumah.
5. Kartu **Kuota cuti** menampilkan saldo sendiri untuk periode 2026: **Annual Leave** tersedia 12, hak 12, terpakai 0, menunggu 0; **Sick Leave** dan **Unpaid Leave** semuanya 0.

::: figure {#fig-mgr-workflow-me-attendance src="assets/screenshots/id/desktop/me-attendance.webp" alt="Halaman Kehadiran saya dengan kartu Hari ini untuk 2026-01-01 Asia/Jakarta berisi mode kerja, foto dan kolom koordinat, tombol Check-in dan Check-out, keadaan kosong Riwayat kehadiran, serta kartu Kuota cuti" caption="Kehadiran saya: kartu absensi sendiri, keadaan kosong riwayat, dan kuota cuti"}
:::

## Rutinitas 7: menjalankan pekerjaan kinerja tim {#mgr-flow-performance}

1. Buka **Kinerja → Tinjauan tim** (`/performance/team`). Pada baseline seed belum ada siklus kinerja, sehingga halaman menampilkan **Belum ada siklus yang diterbitkan** dan **Siklus kinerja Anda akan muncul di sini setelah HRD menerbitkannya.**
2. Setelah HRD menerbitkan siklus dan memindahkannya ke `IN_PROGRESS`, halaman mencantumkan bawahan langsung dalam cakupan dengan kolom **Karyawan**, **Sasaran**, **Diri**, **Atasan**, **Sejawat**, dan **Tindakan**, ditambah kartu **Sasaran tim**. Pemilih siklus memakai nama dan periode siklus.
3. **Tetapkan sasaran** membuka dialog sasaran untuk bawahan langsung saat siklus diterbitkan atau sedang berjalan dan belum ada sasaran. Sasaran memerlukan judul, bobot yang berjumlah 100 (`WEIGHT_CONFIG_INVALID`), dan target; menyimpan mencatat audit `PERFORMANCE_GOALS_SET`.
4. **Nilai** membuka formulir penilaian atasan saat siklus `IN_PROGRESS`, sasaran ada, dan tinjauan atasan belum ada atau draf. Skor harus bilangan bulat dalam skala penilaian (`SCORE_OUT_OF_RANGE`); menyimpan atau mengirim mencatat `MANAGER_ASSESSMENT_SUBMITTED`. Jendela yang ditutup mengembalikan `ASSESSMENT_WINDOW_CLOSED`.
5. Saat siklus mengaktifkan tinjauan 360, **Penetapan sejawat** tersedia; menetapkan peninjau mencatat `PEER_REVIEWER_ASSIGNED`. Peran dapat melakukan ini karena memegang `hris.performance.assessment.manager`.
6. **Kinerja → Kinerja saya** (`/performance/my`) membaca sasaran dan hasil manajer sendiri untuk siklus yang diterbitkan; karena peran tidak memegang token penilaian diri dan sejawat, `?tab=self` dan `?tab=peers` dialihkan ke `/403`.

::: figure {#fig-mgr-workflow-team src="assets/screenshots/id/desktop/performance-team.webp" alt="Halaman Tinjauan tim dengan deskripsi Tetapkan sasaran nilai bawahan langsung dan pantau progres tinjauan tim serta keadaan kosong Belum ada siklus yang diterbitkan" caption="Tinjauan tim pada baseline seed: belum ada siklus yang diterbitkan"}
:::

## Rutinitas 8: mengelola rencana pengembangan, kesenjangan, dan kesiapan karier {#mgr-flow-development}

1. Buka **Kinerja → Pengembangan** (`/performance/development`). Halaman seed menampilkan **Belum ada rencana pengembangan** / **Buat rencana pengembangan untuk melacak tindakan pertumbuhan.** dan tombol **Rencana baru**.
2. **Rencana baru** membuka **Rencana pengembangan baru** dengan **Karyawan** (manajer sendiri `STC-00007 — Engineering Manager` dan bawahan langsung `STC-00008 — Software Engineer`), **Siklus** (**Tanpa siklus** bila belum ada siklus terbit), baris item **Tindakan**, **Jenis**, **Tanggal target**, **Kompetensi** (**Tanpa kompetensi**), **Ukuran keberhasilan**, **Tambah item**, **Ajukan untuk persetujuan**, **Batal**, dan **Buat rencana**.
3. Setiap item memerlukan tanggal target (`validation.targetDateRequired`). Rencana dimulai pada `DRAFT`; draf menampilkan **Ubah** (`updateDevelopmentPlanAction`), **Ajukan** (`submitDevelopmentPlanAction`), dan alur tutup untuk rencana `ACTIVE`/`COMPLETED` (`closeDevelopmentPlanAction` dengan **Catatan evaluasi**). Membuat, memperbarui, mengajukan, menyetujui, menolak, dan menutup menulis peristiwa audit `DEVELOPMENT_PLAN_*` dan memancarkan notifikasi `development.plan.submitted`, `.approved`, atau `.closed`.
4. Buka **Kinerja → Kompetensi** (`/performance/competency`). Hanya **Hasil kesenjangan** yang terlihat karena peran memegang `hris.competency.gap.read` dan tidak memegang token kelola kerangka dan pemetaan. Halaman seed menampilkan **Belum ada kesenjangan kompetensi** / **Hitung kesenjangan setelah memetakan kompetensi ke posisi.**
5. **Hitung kesenjangan** membuka **Hitung kesenjangan kompetensi** dengan **Siklus** (**Semua siklus**), **Karyawan** (**Semua karyawan dalam cakupan** atau `STC-00008 — Software Engineer`), dan **Posisi** (**Semua posisi**), plus **Batal** dan **Jalankan perhitungan**. Menjalankan mencatat `COMPETENCY_GAPS_COMPUTED`; data tidak lengkap ditandai tanpa mengarang kesenjangan.
6. Buka **Kinerja → Karier** (`/performance/career`). Pemilih mencantumkan `STC-00007 — Engineering Manager` dan `STC-00008 — Software Engineer`; bawaan adalah data manajer sendiri. **Kesiapan promosi** menampilkan lencana **Data tidak cukup**, catatan **Hanya deskriptif — tidak pernah memicu promosi.**, **Posisi** `Engineering Manager`, **Nilai kinerja** `—`, **Masa jabatan (tahun)** `2`, **Rencana pengembangan terbuka** `0`, **Data yang hilang** **Nilai kinerja** dan **Kesenjangan kompetensi**, lalu panel kosong **Kesenjangan kompetensi** dan **Jalur karier**. Tidak ada tombol Jalur karier baru karena `hris.careerpath.manage` tidak ada.

::: figure {#fig-mgr-workflow-development src="assets/screenshots/id/desktop/performance-development.webp" alt="Halaman Rencana pengembangan dengan deskripsi Rencana pengembangan saya dan tim dengan alur persetujuan, tombol Rencana baru, dan keadaan kosong Belum ada rencana pengembangan" caption="Rencana pengembangan pada baseline seed: Rencana baru dan keadaan kosong"}
:::

## Rutinitas 9: menjalankan dan menyimpan laporan sesuai cakupan {#mgr-flow-reports}

1. Buka **Laporan → Laporan** (`/reports`). Tujuh kartu muncul dalam tiga bagian modul: **Karyawan** (Direktori karyawan, Jumlah karyawan), **Kehadiran & cuti** (Rekap kehadiran, Saldo cuti, Rekap cuti), dan **Kinerja** (Distribusi rating kinerja, Kesenjangan kompetensi). Setiap kartu menampilkan kunci laporan, jumlah filter, dan **Buka laporan**.
2. Pilih **Buka laporan** untuk **Direktori karyawan** (`/reports/employee.directory`). Halaman menampilkan **Kembali ke laporan**, **Simpan tampilan**, tombol **Ekspor** nonaktif dengan **Anda memerlukan izin untuk meminta ekspor.**, kartu **Filter** dengan **Cari**, **ID unit organisasi**, **Status**, **ID jenis kepegawaian**, **Terapkan filter**, dan **Atur ulang**, lalu `1 baris`, **Per 1 Jan 2026, 07.00**.
3. Peringatan **Beberapa field disamarkan untuk peran Anda** menyatakan **Nilai yang tidak dapat dibaca peran Anda dihilangkan: Bank Account Holder, Bank Account Number, Bank Name, Base Salary, Bpjs Kesehatan No, Bpjs Tk No, Nik, Npwp, Personal Email, Phone.** Tabel hasil memiliki 14 kolom (Employee Id sampai Start Date) dan satu baris untuk `STC-00008`, dengan Personal Email dan Phone tampil sebagai `••••`.
4. **Tampilan tersimpan** awalnya kosong: **Belum ada tampilan tersimpan** / **Simpan filter saat ini untuk digunakan kembali nanti.** Gunakan **Simpan tampilan** untuk membuka dialog dengan **Nama tampilan** dan **Visibilitas** (hanya **Pribadi**; **Membagikan tampilan memerlukan izin pengelola katalog laporan.**) serta **Simpan tampilan**. Tampilan tersimpan dapat **Terapkan**, **Ubah**, atau **Hapus** oleh pemiliknya; mutasi tampilan tersimpan menulis audit `REPORT_VIEW_CREATED`, `REPORT_VIEW_UPDATED`, dan `REPORT_VIEW_DELETED`.
5. Gunakan **Saldo cuti** untuk melihat tiga baris saldo bawahan langsung (`Annual Leave` 12, `Sick Leave` 0, `Unpaid Leave` 0 untuk 2026). Empat laporan lain yang dapat diakses menampilkan **Tidak ada baris yang cocok** dengan **Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.** dan tombol **Hapus filter** bila filter diberikan.
6. Nilai filter divalidasi: filter tidak didukung mengembalikan `FILTER_NOT_ALLOWED`, nilai tidak valid `VALIDATION_FAILED`, rentang terlalu besar `RANGE_TOO_LARGE`, dan judul peringatan halaman adalah **Filter tidak diterima**.

::: figure {#fig-mgr-workflow-report src="assets/screenshots/id/desktop/report-detail-annotated.annotated.webp" alt="Laporan Direktori karyawan dengan kartu Filter dikotaki 1, peringatan kolom disamarkan dikotaki 2, dan label yang menunjuk baris sesuai cakupan dan tampilan tersimpan" caption="Laporan Direktori karyawan: filter (1), peringatan kolom disamarkan (2), baris sesuai cakupan dan tampilan tersimpan"}
:::

::: callout {type="warning" title="Ekspor di luar cakupan"}
Halaman Ekspor (`/exports`) dan tombol Ekspor memerlukan `hris.report.export` (ditambah `hris.export` untuk laporan sensitif) dan halaman juga menerima `hris.audit.read`. Manajer tidak memegang token tersebut: Ekspor tetap nonaktif dengan petunjuk izin dan `/exports` dialihkan ke `/403`.
:::

## Rutinitas 10: layanan mandiri profil, notifikasi, dan keamanan {#mgr-flow-self-service}

1. Buka **Saya → Profil saya** (`/me/profile`). Peringatan penyamaran mencantumkan **NIK, NPWP, Nomor BPJS Kesehatan, Nomor BPJS Ketenagakerjaan, Nama bank, Nomor rekening, Nama pemilik rekening.** **Identitas dan kepegawaian** menampilkan baca-saja `Nama Lengkap` Engineering Manager, `Kode karyawan` `STC-00007`, `Status` Aktif, `Unit organisasi` Engineering, `Jabatan` Engineering Manager, `Jenis kepegawaian` Full Time, `Jenis kelamin` `—`, `Tanggal mulai` 1 Jan 2024, `Tanggal berakhir` `—`.
2. **Data yang dapat diubah** menampilkan `self_service_fields` hasil seed (`phone`, `address`, `emergencyContact`, `education`, `photo`): **Dokumen foto** baca-saja dengan **Foto dikelola oleh HR dan hanya-baca di sini.**; **Telepon**, **Baris alamat**, **Kota**, **Provinsi**, **Kode pos**, **Nama kontak darurat**, **Telepon kontak darurat**, **Sekolah atau universitas**, **Jenjang**, **Tahun**, dan **Simpan perubahan** dapat diubah. Menyimpan memanggil `updateSelfProfileAction` dan menulis diff audit `EMPLOYEE_UPDATED`.
3. **Saya → Cuti saya** (`/me/leave`) menampilkan saldo dan **Permintaan cuti saya** kosong (**Belum ada permintaan cuti** / **Ajukan cuti untuk melihatnya di sini.**). Tidak ada tombol **Ajukan cuti** karena `hris.leave.request` tidak diberikan; `/me/leave/new` dialihkan ke `/403`. Pembatalan muncul hanya bila ada permintaan sendiri.
4. **Saya → Slip gaji saya** (`/me/payslips`) menampilkan **Belum ada slip gaji** / **Slip gaji Anda akan muncul di sini setelah penggajian difinalkan.** **Penggajian → Slip gaji** menampilkan keadaan kosong yang sama dengan **Belum ada slip gaji** / **Slip gaji dibuat saat proses penggajian difinalkan.**
5. **Pekerjaan → Notifikasi** (`/notifications`) menawarkan **Semua**, **Belum dibaca**, **Tandai semua dibaca** (nonaktif saat 0 belum dibaca) dan panel kosong **Tidak ada notifikasi** / **Semua beres. Peringatan baru akan muncul di sini.** dengan **Kembali ke dasbor**. Baris belum dibaca akan menawarkan **Tandai dibaca**.
6. **Pengaturan → Profil** mengubah `Nama`, `Email`, `Telepon`, dan `Jabatan` akun dengan **Simpan profil**; mengubah email menampilkan **Mengubah email mungkin memerlukan verifikasi.** **Pengaturan → Kata sandi** memvalidasi kata sandi saat ini, baru (8–128 karakter), dan konfirmasi. **Pengaturan → Tampilan** beralih **Tema** (**Terang**, **Gelap**, **Sistem**), **Bahasa** (`English`, `Bahasa Indonesia`), dan palet tema warna. **Pengaturan → Keamanan** menampilkan **Autentikasi dua faktor** `Nonaktif` dengan **Aktifkan 2FA**, yang membuka dialog konfirmasi kata sandi lalu langkah verifikasi QR/rahasia dengan kode cadangan.

## Notifikasi, peristiwa audit, dan serah terima {#mgr-flow-notifications-audit}

::: table {#tbl-manager-audit-notifications caption="Aksi alur kerja, peristiwa audit, dan templat notifikasi yang dapat dijangkau dari layar Manajer"}

| Aksi Manajer                           | Alur kerja / efek                                              | Aksi audit                                                                         | Templat notifikasi                                                                    |
| -------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Ajukan koreksi kehadiran               | alur kerja `ATTENDANCE_CORRECTION`; manajer lalu HRD           | `ATTENDANCE_CORRECTION_REQUESTED`                                                  | Job absensi hilang mengirim `attendance.correction_required`; tanpa templat keputusan |
| Putuskan koreksi                       | Setujui membuat peristiwa terkoreksi dan menghitung ulang hari | `ATTENDANCE_CORRECTION_APPROVED`, `_REJECTED`, `_RETURNED`, `ATTENDANCE_CORRECTED` | Tidak ada templat saat keputusan                                                      |
| Tinjau permintaan cuti                 | alur kerja `LEAVE_REQUEST`; manajer lalu HRD                   | `LEAVE_APPROVED`, `LEAVE_REJECTED`, `LEAVE_RETURNED`                               | `leave.approved` atau `leave.rejected` ke pemohon                                     |
| Batalkan permintaan cuti sendiri       | Melepas reservasi; batal yang disetujui perlu alasan           | `LEAVE_CANCELLED`                                                                  | Tidak ada templat                                                                     |
| Check-in / check-out                   | Menghitung hari kehadiran                                      | `ATTENDANCE_CHECKED_IN`, `ATTENDANCE_CHECKED_OUT`                                  | Tidak ada templat                                                                     |
| Tetapkan sasaran / ubah target         | Sasaran dan riwayat versi                                      | `PERFORMANCE_GOALS_SET`, `GOAL_TARGET_CHANGED`                                     | Tidak ada templat                                                                     |
| Kirim penilaian atasan                 | Tinjauan dan agregasi otomatis saat lengkap                    | `MANAGER_ASSESSMENT_SUBMITTED`, `RATING_AGGREGATED`                                | Tidak ada templat                                                                     |
| Tetapkan peninjau sejawat              | Penugasan tinjauan 360                                         | `PEER_REVIEWER_ASSIGNED`                                                           | Tidak ada templat                                                                     |
| Hitung kesenjangan kompetensi          | Snapshot kesenjangan untuk cakupan                             | `COMPETENCY_GAPS_COMPUTED`                                                         | Tidak ada templat                                                                     |
| Buat, ubah, ajukan, tutup rencana      | alur kerja `DEVELOPMENT_PLAN`; persetujuan mengaktifkan        | `DEVELOPMENT_PLAN_CREATED`, `_UPDATED`, `_SUBMITTED`, `_APPROVED`, `_CLOSED`       | `development.plan.submitted`, `.approved`, `.closed`                                  |
| Simpan, ubah, hapus tampilan tersimpan | Catatan tampilan pribadi atau dibagikan                        | `REPORT_VIEW_CREATED`, `REPORT_VIEW_UPDATED`, `REPORT_VIEW_DELETED`                | Tidak ada templat                                                                     |
| Perbarui profil karyawan sendiri       | Kolom layanan mandiri; kolom disamarkan tetap milik HR         | `EMPLOYEE_UPDATED`                                                                 | Tidak ada templat                                                                     |
| Lihat slip gaji sendiri                | Bendera penyamaran dicatat                                     | `PAYSLIP_ACCESSED`                                                                 | Tidak ada templat                                                                     |

:::

::: table {#tbl-manager-handoffs caption="Cara aksi Manajer diserahterimakan ke peran dan modul lain"}

| Aksi Manajer                                | Serah terima                                                                    | Tujuan / hasil                                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Setujui cuti bawahan langsung               | Keluar dari tingkat manajer dan masuk tingkat HRD                               | HRD menyetujui atau menolak; persetujuan akhir memproyeksikan hari sebagai `LEAVE` di kalender kehadiran           |
| Setujui koreksi                             | Penyelesaian alur kerja memanggil penangan koreksi                              | Peristiwa kehadiran terkoreksi baru dibuat dan `AttendanceDay` dihitung ulang; status pengecualian disinkronkan    |
| Tetapkan sasaran dan kirim penilaian atasan | Memberi skor tinjauan dan kalibrasi HRD                                         | Laporan distribusi rating dan kesenjangan kompetensi mencerminkan siklus setelah HRD memfinalkannya                |
| Buat dan ajukan rencana pengembangan        | alur kerja `DEVELOPMENT_PLAN` dengan tingkat manajer lalu HRD                   | Rencana aktif saat disetujui; karyawan menerima `development.plan.approved`                                        |
| Simpan tampilan laporan                     | Pribadi secara bawaan; visibilitas dibagikan perlu `hris.report.catalog.manage` | Peran lain tidak pernah melihat tampilan pribadi; tampilan dibagikan mengevaluasi cakupan penampil saat diterapkan |
| Perbarui profil layanan mandiri             | Menulis kolom kontak, alamat, kontak darurat, dan pendidikan pada person        | Tampilan HR, Penggajian, dan Manajer membaca data terbaru; kolom statutori dan bank tetap disamarkan               |

:::
