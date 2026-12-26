# Alur kerja Karyawan {#employee-workflows}

Setiap alur kerja di bawah ditulis terhadap akun demo hasil seed
(`employee@example.com` / `password`) dan guard, konfigurasi, serta kode
kesalahan nyata di aplikasi. Langkah yang memerlukan data yang tidak di-seed
(run penggajian, siklus kinerja terbit) dinyatakan secara eksplisit.

## Check-in harian di kantor (WFO) {#employee-workflow-checkin-wfo}

1. Masuk dengan `employee@example.com` dan buka **Me → My attendance**
   (`/me/attendance`). Kartu Today menampilkan tanggal kerja dan zona waktu
   (`2026-12-26 · Asia/Jakarta` untuk seed) serta lencana **Not punched**.
2. Biarkan **Work mode** di **At office (WFO)**.
3. Unggah **Attendance photo** (JPEG atau PNG). Foto wajib karena
   `ATTENDANCE.photo_required` bernilai `true`; input membuka kamera di ponsel.
4. Opsional isi **Latitude** dan **Longitude**. Biarkan keduanya kosong untuk
   memakai lokasi perangkat browser; bila browser memblokir lokasi, masukkan
   kedua angka secara manual.
5. Tekan **Check-in**. Tombol menampilkan spinner saat permintaan dikirim.
   Aplikasi mengirim data formulir multipart ke `/api/v1/attendance/check-in`
   dengan header `Idempotency-Key`.
6. Server memverifikasi kepegawaian aktif, menyelesaikan situs kerja dan zona
   waktu, memeriksa geofence (radius situs `150 m` + akurasi yang dilaporkan),
   menyimpan foto sebagai dokumen `ATTENDANCE_PHOTO`, menulis event, dan
   menghitung ulang hari absensi. Toast sukses "Checked in." muncul dan kartu
   menyegar menampilkan waktu check-in, lencana status, dan tombol check-in
   nonaktif.
7. Event menulis audit `ATTENDANCE_CHECKED_IN` (alasan = `WFO`) dan foto menulis
   `DOCUMENT_UPLOADED`.

::: callout {type="warning" title="Kegagalan geofence"}
Bila punch di luar geofence, formulir menampilkan **The punch is outside the
site geofence.** (`OUTSIDE_GEOFENCE`), dan respons server menyertakan jarak
serta radius yang diizinkan. Bila situs tidak memiliki koordinat geofence,
kesalahannya **The work site has no geofence configured.**
(`GEOFENCE_NOT_CONFIGURED`). Pemeriksaan ini tidak dapat dinonaktifkan.
:::

::: figure {#fig-employee-workflow-checkin-id src="shot:employee/id/desktop/me-attendance" alt="Layar Kehadiran saya siap untuk check-in WFO dengan mode kerja At office, input foto, input lintang dan bujur opsional dan tombol Check-in" caption="Langkah 1-5: formulir check-in WFO sebelum dikirim"}

:::

## Check-in dari rumah (WFH) {#employee-workflow-checkin-wfh}

1. Di `/me/attendance`, ubah **Work mode** menjadi **Work from home (WFH)**.
   Opsi dinonaktifkan bila `ATTENDANCE.wfh_enabled` false; seed mengaktifkannya
   (`true`).
2. Lampirkan foto wajib (aturan sama dengan WFO). Input lintang dan bujur
   menghilang karena WFH tidak memiliki geofence.
3. Tekan **Check-in**. Server memeriksa `wfh_enabled`, menghitung tanggal kerja
   WFH berbeda pada bulan berjalan untuk catatan karyawan Anda, dan menolak
   punch bila jumlahnya sudah mencapai `ATTENDANCE.wfh_monthly_quota_days`
   (seed `4`).
4. Saat sukses event menyimpan `workMode = WFH`, `geofenceResult =
NOT_APPLICABLE`, tanpa id situs, menulis audit `ATTENDANCE_CHECKED_IN`
   (alasan `WFH`) dan menghitung ulang hari tersebut.

Kesalahan WFH: **Work from home is not available for this employee.**
(`WFH_NOT_ELIGIBLE`) dan **The monthly work-from-home quota has been used.**
(`WFH_QUOTA_EXCEEDED`). Tanggal kerja saat ini tidak dihitung terhadap kuota
sebelum punch WFH pertama pada tanggal tersebut.

## Check-out dan punch hilang {#employee-workflow-checkout-missing}

1. Setelah check-in, tombol **Check-out** menjadi aktif. Unggah foto untuk
   punch check-out juga (aturan foto berlaku untuk setiap punch).
2. Tekan **Check-out**. Server mengharuskan punch terakhir tanggal kerja adalah
   check-in; jika tidak mengembalikan **There is no open check-in to check out
   from.** (`NO_OPEN_CHECK_IN`). Saat sukses menampilkan "Checked out.", menulis
   audit `ATTENDANCE_CHECKED_OUT`, dan menghitung ulang menit kerja serta menit
   terlambat hari itu.
3. Bila Anda lupa satu sisi, job missing-punch harian (`attendance.missingPunch`
   melalui `/api/internal/jobs/run`) memeriksa jadwal aktif setelah akhir shift
   (shift `DAY` 08:00–17:00, hari kerja Senin–Jumat untuk seed). Bila tepat satu
   sisi ada, job membuat pengecualian absensi **OPEN** (`MISSING_IN` atau
   `MISSING_OUT`), menghitung ulang hari, menulis audit
   `ATTENDANCE_EXCEPTION_CREATED`, dan mengirim templat
   `attendance.correction_required` kepada Anda dan manajer utama
   (`manager@example.com`). Hari tanpa punch tidak ditandai.
4. Perbaiki hari dengan permintaan koreksi (alur berikutnya). Koreksi yang
   disetujui membuat event terkoreksi, menghitung ulang hari, dan menulis audit
   `ATTENDANCE_CORRECTED`.

::: callout {type="note" title="Shift lewat tengah malam"}
Untuk shift bertanda `crossesMidnight` (seed `NIGHT`, 20:00–05:00), punch pada
atau sebelum menit akhir shift diatribusikan ke tanggal kerja sebelumnya. Kartu
Today dan riwayat selalu menampilkan tanggal kerja yang diatribusikan dalam
zona waktu situs.
:::

## Mengajukan koreksi absensi {#employee-workflow-correction}

1. Dari `/me/attendance` tekan **Correction requests** (atau buka
   `/me/attendance/corrections` langsung).
2. Lengkapi formulir:
   - **Work date** — tidak boleh di masa depan dan harus dalam
     `ATTENDANCE.correction_window_days` (seed `7`);
   - **Correction type** — `MISSING_IN`, `MISSING_OUT` atau `WRONG_TIME`;
   - **Proposed punch time** — instan yang dikoreksi;
   - **Reason** — wajib, hingga 2000 karakter.
3. Tekan **Submit correction**. Action `createCorrectionAction` mengirim id
   permintaan klien, memulai workflow `ATTENDANCE_CORRECTION`, menautkan
   pengecualian missing-punch terbuka untuk tanggal/jenis yang sama
   (memindahkannya ke `PENDING`), dan menulis audit
   `ATTENDANCE_CORRECTION_REQUESTED`.
4. Permintaan baru muncul di **My correction requests** dengan status
   `PENDING`; toast sukses "Correction request submitted." muncul. Pantau status
   (`PENDING`, `APPROVED`, `REJECTED`, `RETURNED`, `CANCELLED`) di daftar.
5. Penyetuju dengan `hris.attendance.correction.approve` memutus di
   `/approvals`; persetujuan diri dilarang. Persetujuan menerapkan event
   terkoreksi dan menghitung ulang hari.

Kesalahan: di luar jendela → **This date is outside the correction window.**
(`CORRECTION_WINDOW_EXPIRED`); pending duplikat → **A pending correction
already exists for this date and type.** (`CORRECTION_ALREADY_EXISTS`); tanggal
masa depan → kesalahan bidang (`VALIDATION_FAILED`, `workDate` =
`must_not_be_in_future`).

::: figure {#fig-employee-workflow-correction-id src="shot:employee/id/desktop/me-attendance-corrections" alt="Halaman Koreksi kehadiran dengan formulir permintaan koreksi di atas daftar My correction requests yang kosong" caption="Kirim koreksi dengan tanggal kerja, jenis koreksi, waktu yang diusulkan dan alasan"}

:::

## Mengajukan cuti {#employee-workflow-leave}

1. Buka **Me → My leave** (`/me/leave`) dan tinjau saldo cuti Anda. Saldo seed
   2026 adalah Annual Leave 12 tersedia, Sick Leave 0, dan Unpaid Leave 0.
2. Tekan **Request leave** untuk membuka `/me/leave/new`.
3. Pilih **Leave type** (`ANNUAL`, `SICK`, `UNPAID`), **Start date** dan
   **End date**. Panel **Quota impact** meninjau perkiraan hari kerja
   (Senin–Jumat dikurangi hari libur terkonfigurasi) dan sisa saldo untuk jenis
   yang ditegakkan kuotanya (`ANNUAL`). Centang **Half day** hanya untuk satu
   hari kerja (unit `DAY`).
4. Isi **Reason** (wajib, maks 1000 karakter). Bila lampiran diwajibkan (lihat
   [SICK lebih dari dua hari](#employee-workflow-sick-attachment)) lampirkan
   file bukti sebelum mengirim.
5. Tekan **Submit request**. `submitLeaveAction` memvalidasi jenis cuti,
   kelayakan kepegawaian, tanggal, hari kerja, tumpang tindih, saldo, dan
   lampiran; mereservasi saldo pending; menulis audit `LEAVE_REQUESTED`;
   memulai workflow `LEAVE_REQUEST` dengan tingkat seed **MANAGER** lalu
   **HRD**; dan mengirim templat `leave.submitted` kepada Anda dan penyetuju
   langkah pertama.
6. Saat sukses toast "Leave request submitted." muncul dan Anda kembali ke
   `/me/leave`, tempat permintaan menampilkan status `SUBMITTED` (lalu
   `IN_REVIEW` setelah manajer memutus, lalu `APPROVED`/`REJECTED`/`RETURNED`).
7. Saat disetujui, permintaan mengonsumsi saldo reservasi menjadi terpakai,
   memproyeksikan hari absensi `LEAVE`, menulis audit `LEAVE_APPROVED`, dan
   memberi tahu Anda dengan `leave.approved`. Penolakan menulis
   `LEAVE_REJECTED` dan mengirim `leave.rejected`.

Kesalahan validasi dan aturan: `NO_WORKING_DAYS`,
`INSUFFICIENT_LEAVE_BALANCE`, `LEAVE_OVERLAP`, `LEAVE_TYPE_INACTIVE`,
`LEAVE_TYPE_NOT_ELIGIBLE`, `BACKDATING_NOT_ALLOWED` (hanya bila
`LEAVE.allow_backdated` bernilai `false`; seed mengizinkan backdate),
`ATTACHMENT_REQUIRED` dan `VALIDATION_FAILED` (rentang tanggal, setengah hari
pada rentang multi-hari, jam pada tipe DAY).

## Cuti SICK lebih dari dua hari (lampiran) {#employee-workflow-sick-attachment}

Jenis cuti `SICK` hasil seed memiliki `requiresAttachment = true` dan
`expiryPolicy = { "attachmentRequiredOverDays": 2 }`. Kebijakan menimpa flag:
lampiran wajib hanya bila hari cuti terhitung **lebih dari 2**.

1. Di `/me/leave/new` pilih **Sick Leave (SICK)**.
2. Pilih tanggal yang terhitung **3 hari kerja atau lebih**. Petunjuk lampiran
   di bawah input file berubah menjadi **This request requires an attachment
   for the selected dates.**
3. Di **Attachment**, pilih file pendukung. Tipe yang diterima: `.pdf`, PNG,
   JPEG, `.docx`, `.xlsx`, `.txt`. Ukuran maksimum `DOCUMENTS.max_upload_mb`
   (seed 10 MB) dan file tidak boleh kosong.
4. Tekan **Submit request**. Formulir lebih dulu mengunggah file ke
   `POST /api/v1/leave/attachments` dengan `Idempotency-Key`; respons
   mengembalikan `documentId`, yang dikirim sebagai `attachmentDocumentId` ke
   `submitLeaveAction`. Unggahan menyimpan Dokumen bertipe `OTHER` yang tertaut
   ke catatan karyawan Anda dan menulis audit `DOCUMENT_UPLOADED`.
5. Bila file hilang untuk permintaan SICK >2 hari, server menolak dengan **An
   attachment is required for this leave request.** (`ATTACHMENT_REQUIRED`).
   Permintaan 2 hari atau kurang tidak mewajibkan lampiran (petunjuk tetap
   generik). Kegagalan unggah menampilkan `VALIDATION_FAILED` (file kosong,
   terlalu besar, MIME tidak didukung) atau `DOCUMENT_TYPE_NOT_ALLOWED`.

::: figure {#fig-employee-workflow-leave-new-id src="shot:employee/id/desktop/me-leave-new" alt="Formulir Ajukan cuti menampilkan pemilih jenis cuti dengan Sick Leave tersedia, bidang tanggal, input lampiran dan pratinjau dampak kuota" caption="Pilih Sick Leave dan tanggal lebih dari dua hari kerja untuk melihat syarat lampiran"}

:::

## Membatalkan permintaan cuti {#employee-workflow-leave-cancel}

1. Di `/me/leave`, temukan permintaan yang statusnya bukan `CANCELLED` atau
   `REJECTED`. Tekan **Cancel request**.
2. Di dialog **Cancel this leave request?**, isi **Reason**. Alasan wajib bila
   permintaan sudah `APPROVED` atau `COMPLETED`; untuk
   `SUBMITTED`/`IN_REVIEW`/`RETURNED` alasan opsional.
3. Tekan **Cancel leave**. `cancelLeaveAction` memastikan Anda pemohon dengan
   `hris.leave.request` (atau memegang `hris.leave.override`), membatalkan
   instans workflow (atau memproyeksikan pembatalan langsung bila workflow
   tidak ada), melepas reservasi pending atau mengompensasi saldo yang sudah
   disetujui, menulis audit `LEAVE_CANCELLED`, dan mengembalikan permintaan
   yang diperbarui.
4. Saat sukses toast "Leave request cancelled." muncul dan status baris menjadi
   `CANCELLED`. Membatalkan permintaan yang sudah dibatalkan atau ditolak
   bersifat idempoten dan mengembalikan permintaan tanpa perubahan. Tanpa
   alasan pada permintaan yang disetujui dialog menampilkan **A reason is
   required to cancel an approved leave request.** (`REASON_REQUIRED`);
   membatalkan permintaan orang lain mengembalikan `FORBIDDEN_SCOPE`.

## Melihat dan mencetak slip gaji {#employee-workflow-payslip}

1. Buka **Me → My payslips** (`/me/payslips`) atau **Payroll → Payslips**
   (`/payroll/payslips`). Tanpa run penggajian yang difinalkan halaman
   menampilkan **No payslips yet** dengan petunjuk "Your payslips will appear
   here after payroll is finalized."
2. Saat slip gaji ada, tiap baris menawarkan **View**
   (`/payroll/payslips/[id]`) dan **Print** (`/payslips/[id]`). Jumlah milik
   Anda tidak disamarkan karena cakupan `OWN` dihitung sebagai cakupan slip
   gaji pribadi; halaman detail mencatat audit `PAYSLIP_ACCESSED`.
3. Di halaman detail tinjau karyawan, periode, nomor slip gaji, status, bruto,
   neto, potongan dan stempel waktu. **Download document** disembunyikan karena
   peran tidak memiliki `hris.document.read`.
4. Tekan **Printable view** atau **Print**. Halaman cetak merender dokumen bersih
   bergaya A4; **Print** memanggil `window.print()` dan gaya cetak menyembunyikan
   tombol aksi serta menghapus margin halaman.
5. Membuka id slip gaji karyawan lain mengembalikan `/403` (`FORBIDDEN_SCOPE`);
   id tidak dikenal mengembalikan halaman 404.

::: callout {type="note" title="Slip gaji dihasilkan penggajian"}
Panduan Karyawan hanya mendokumentasikan membaca dan mencetak. Payroll Officer
atau Finance Analyst memfinalkan run untuk menghasilkan slip gaji dan mengirim
`payroll.payslip_available`; sampai saat itu halaman karyawan kosong.
:::

## Memperbarui profil layanan mandiri {#employee-workflow-profile}

1. Buka **Me → My profile** (`/me/profile`). Periksa ringkasan hanya-baca
   (nama legal, kode karyawan `STC-00008`, status, organisasi Engineering,
   posisi Software Engineer, jenis kepegawaian, tanggal mulai) dan peringatan
   bidang tersamar.
2. Di **Editable details**, ubah bidang berdaftar putih: **phone**, **address**
   (jalan, kota, provinsi, kode pos), **emergency contact** (nama, telepon) atau
   **education** (sekolah, jenjang, tahun). **Photo** hanya-baca dan menyatakan
   bahwa HR mengelola foto.
3. Tekan **Save changes** (`updateSelfProfileAction`). Hanya bidang yang berubah
   yang ditulis; string kosong menjadi null.
4. Saat sukses toast "Profile updated." muncul, halaman menyegar, dan audit
   `EMPLOYEE_UPDATED` mencatat diff sebelum/sesudah (ditandai sensitif bila
   bidang sensitif berubah).
5. Mengirim bidang di luar daftar putih (misalnya `nik`, `bankAccountNumber`,
   atau `legalName`) gagal dengan `FIELD_RESTRICTED`. Kegagalan validasi
   menyorot bidang (misalnya format email pribadi tidak valid bila bidang itu
   diaktifkan).

## Pengaturan akun: profil, kata sandi, 2FA, dan tampilan {#employee-workflow-settings}

### Profil akun (`/settings/profile`) {#employee-workflow-settings-profile}

Sunting **Name**, **Email**, **Phone**, dan **Job title**, lalu **Save profile**.
Mengubah email menandainya belum terverifikasi dan memicu email verifikasi;
memakai email yang sudah dimiliki akun lain gagal dengan **That email is already
in use.** Nama harus 2–120 karakter dan email harus valid.

### Kata sandi (`/settings/password`) {#employee-workflow-settings-password}

Isi **Current password**, **New password** (8–128 karakter), dan **Confirm new
password**, lalu **Update password**. Toast sukses "Password updated."; semua
sesi lain dicabut. Kata sandi saat ini salah menampilkan **Your password is
incorrect.**

### Autentikasi dua faktor (`/settings/security`) {#employee-workflow-settings-2fa}

1. Tekan **Enable 2FA**. Masukkan kata sandi di **Confirm your password.** dan
   lanjutkan.
2. Pindai QR code dengan aplikasi autentikator (TOTP, 6 digit, periode 30
   detik). Simpan 10 kode cadangan yang ditampilkan (masing-masing sekali
   pakai).
3. Masukkan kode 6 digit dan tekan **Verify code**. Toast "Two-factor
   authentication enabled." dan lencana berubah menjadi **Enabled**.
4. Saat masuk berikutnya aplikasi mengalihkan ke `/two-factor`; masukkan kode
   TOTP atau kode cadangan. Untuk menonaktifkan, tekan **Disable 2FA**,
   konfirmasi kata sandi, dan harapkan toast "Two-factor authentication
   disabled."

### Tampilan (`/settings/appearance`) {#employee-workflow-settings-appearance}

Pilih **Theme** (Light/Dark/System), **Language** (English / Bahasa Indonesia —
disimpan di cookie `locale` dan diterapkan setelah penyegaran) dan palet
**Color theme**. Perubahan berlaku langsung; tidak ada tombol simpan.

## Notifikasi {#employee-workflow-notifications}

1. Buka **Work → Notifications** (`/notifications`) atau klik lonceng sidebar.
   Daftar menampilkan pesan Anda sendiri terbaru dulu, 50 per halaman, dengan
   lencana belum dibaca menghitung pesan `SENT` (dibatasi `99+`).
2. Gunakan **All** / **Unread only** untuk menyaring; filter aktif memperbarui
   query string. Gunakan **Previous** / **Next** (riwayat kursor) untuk
   berpindah halaman.
3. Tekan **Mark read** pada baris belum dibaca (`markNotificationReadAction`)
   atau **Mark all read** (`markAllNotificationsReadAction`). Toast sukses:
   "Notification marked as read." / "All notifications marked as read."
4. Baris terbaca menyimpan subjek/isi dan menampilkan lencana **Read**; baris
   belum dibaca memiliki garis aksen kiri dan latar redup. Keadaan kosong
   berbunyi **No notifications** / "You're all caught up. New alerts will appear
   here."
5. Anda hanya dapat menyentuh pesan sendiri; id pengguna lain mengembalikan
   `NOT_FOUND` dan pesan yang bukan `SENT` mengembalikan `CONFLICT_STATE`
   ("This notification is no longer unread.").

## Penilaian diri dan tujuan kinerja {#employee-workflow-performance}

1. Buka **Performance → My performance** (`/performance/my`). Tanpa siklus
   terbit halaman menampilkan **No published cycles**. Setelah HRD menerbitkan
   siklus (notifikasi `performance.cycle.published`), pilih siklus dan buka
   tab.
2. **Goals** mencantumkan tujuan, bobot, unit, dan versi Anda untuk siklus.
   Anda tidak dapat menyunting tujuan (tanpa `hris.performance.goal.manage`).
3. Buka **Self assessment** dan tekan **Submit self assessment** (atau
   **Continue self assessment**). Beri skor tiap kriteria tujuan dalam
   `1..ratingScale` dan tambahkan komentar opsional. Pengiriman hanya diizinkan
   saat siklus `IN_PROGRESS` (`ASSESSMENT_WINDOW_CLOSED` selain itu). Skor di
   luar skala mengembalikan `SCORE_OUT_OF_RANGE`; bobot yang tidak berjumlah 100
   mengembalikan `WEIGHT_CONFIG_INVALID`.
4. Kirim. Skor terkunci; pengiriman ulang identik memutar ulang, yang berbeda
   mengembalikan `CONFLICT_STATE` ("Submitted assessment scores cannot be
   overwritten."). Audit `SELF_ASSESSMENT_SUBMITTED` ditulis.
5. **Peer reviews** muncul saat Anda ditugaskan sebagai peninjau rekan; kirim
   dengan `submitPeerAssessmentAction` (selain itu `FORBIDDEN_SCOPE`). Audit
   `REVIEW_360_SUBMITTED`.
6. Saat diri, manajer, dan semua rekan yang ditugaskan telah mengirim, tinjauan
   diagregasi otomatis. **Result** menampilkan peringkat akhir/terkalibrasi/
   berbobot dan band; skor manajer tetap tersembunyi dari Anda (**Manager
   scores are hidden from your view; the aggregate rating is shown.**). Hingga
   saat itu tampil **Result not available yet**.

## Rencana pengembangan {#employee-workflow-development}

1. Buka **Performance → Development** (`/performance/development`). Tanpa
   rencana, keadaan kosong menawarkan **New plan**.
2. Tekan **New plan**. Pilih karyawan (diri sendiri; cakupan OWN membatasi
   daftar), siklus opsional (tidak ada di seed), dan minimal satu item dengan
   **Action**, **Type**, **Target date** (wajib), **Success measure** opsional,
   dan **Competency** opsional. Kirim ke `createDevelopmentPlanAction`; draf
   dibuat dengan status `DRAFT` dan audit `DEVELOPMENT_PLAN_CREATED`.
3. Sunting draf dengan **Edit** (`updateDevelopmentPlanAction`, audit
   `DEVELOPMENT_PLAN_UPDATED`). Anda juga dapat membuat dan mengirim sekaligus
   dengan **Submit for approval**.
4. Tekan **Submit** dan konfirmasi **Submit plan**
   (`submitDevelopmentPlanAction`). Hanya rencana `DRAFT` yang dapat dikirim
   (`CONFLICT_STATE` selain itu); workflow yang ditolak atau dibatalkan dapat
   dikirim ulang. Workflow `DEVELOPMENT_PLAN` dimulai, rencana menampilkan
   **Pending approval**, Anda dan manajer utama menerima
   `development.plan.submitted`, dan audit `DEVELOPMENT_PLAN_SUBMITTED` ditulis.
5. Setelah disetujui rencana menjadi `ACTIVE` (notifikasi
   `development.plan.approved`, audit `DEVELOPMENT_PLAN_APPROVED`). Tekan
   **Close plan**, isi **Evaluation note** dan konfirmasi
   (`closeDevelopmentPlanAction`): `ACTIVE` → `COMPLETED` → `CLOSED`, audit
   `DEVELOPMENT_PLAN_CLOSED`, notifikasi `development.plan.closed`.
6. Kesalahan: `FORBIDDEN_SCOPE` untuk karyawan di luar cakupan Anda,
   `VALIDATION_FAILED` untuk target date hilang atau kompetensi tidak dikenal,
   `CONFLICT_STATE` untuk transisi status tidak valid.

## Kesiapan karier {#employee-workflow-career}

1. Buka **Performance → Career** (`/performance/career`). Kartu **Promotion
   readiness** menggambarkan kesiapan untuk catatan Anda sendiri dan membawa
   penafian **Descriptive only — never triggers promotion.**
2. Tinjau bidang: lencana status (`Ready`, `Not ready`, `Insufficient data`),
   **Position**, **Performance rating**, **Tenure (years)**, **Open development
   plans**, dan **Missing data**. Pada seed tidak ada siklus terbit atau
   kesenjangan kompetensi, sehingga kesiapan adalah **Insufficient data** dan
   data hilang mencantumkan **Performance rating** serta **Competency gaps**.
3. Kartu **Career paths** mencantumkan jalur terkonfigurasi; tidak ada di seed
   dan peran tidak dapat membuat jalur (`hris.careerpath.manage` tidak ada),
   sehingga menampilkan **No career paths yet**.

## Ringkasan serah terima lintas modul {#employee-workflow-handoffs}

::: table {#employee-workflow-handoffs-table caption="Ke mana setiap alur kerja Karyawan berlanjut setelah pengajuan"}

| Alur kerja Karyawan  | Aktor berikutnya                      | Tempat berlanjut                                | Yang dilihat karyawan setelahnya                                                                                                        |
| -------------------- | ------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Check-in / check-out | Perhitungan hari absensi              | Layar kehadiran / tampilan admin                | Status hari, baris riwayat, menit kerja/terlambat                                                                                       |
| Punch hilang         | Job missing-punch → manajer           | `/approvals` / lonceng notifikasi               | Notifikasi `attendance.correction_required` dan pengecualian terbuka                                                                    |
| Koreksi absensi      | Manajer / Attendance Admin            | `/approvals`, `/attendance/corrections`         | Status `PENDING` → `APPROVED`/`REJECTED`/`RETURNED`                                                                                     |
| Permintaan cuti      | Manajer, lalu HRD                     | `/approvals`                                    | Status `SUBMITTED` → `IN_REVIEW` → `APPROVED`/`REJECTED`/`RETURNED`; notifikasi `leave.approved`/`leave.rejected`; hari absensi `LEAVE` |
| Rencana pengembangan | Manajer, HRD                          | `/approvals`                                    | Lencana `Pending approval`; notifikasi `development.plan.approved`; status `ACTIVE`                                                     |
| Penilaian diri       | Manajer dan rekan, lalu kalibrasi HRD | `/performance/team`, `/performance/cycles/[id]` | Hasil agregat di tab **Result** setelah semua penilai mengirim                                                                          |
| Profil / pengaturan  | —                                     | Data induk HR / Better Auth                     | Audit `EMPLOYEE_UPDATED`; perubahan akun berlaku langsung                                                                               |
| Slip gaji            | —                                     | Modul penggajian                                | Tampilan detail dan cetak; audit `PAYSLIP_ACCESSED`                                                                                     |

:::
