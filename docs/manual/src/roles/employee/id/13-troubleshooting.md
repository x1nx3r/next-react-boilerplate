# Pemecahan masalah, FAQ dan referensi kesalahan {#employee-troubleshooting}

Gunakan bab ini saat layar menampilkan peringatan kesalahan, pesan validasi
bidang, atau pengalihan tak terduga. Bab bersama [Kesalahan umum](#common-errors)
mencakup perilaku HTTP dan formulir umum; bab ini mencantumkan setiap kode dan
pesan kesalahan yang dapat ditemui peran Karyawan, beserta perbaikannya.

## Kesalahan punch kehadiran {#employee-error-attendance-punch}

Kesalahan punch dikembalikan oleh `POST /api/v1/attendance/check-in` dan
`/check-out` serta ditampilkan di peringatan formulir melalui
`attendance.errors.<CODE>`.

::: table {#employee-punch-error-table caption="Kode kesalahan punch kehadiran dan perbaikannya"}

| Kode                         | Pesan yang tampil                                                   | Penyebab                                                                                     | Perbaikan                                                                                       |
| ---------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `UNAUTHORIZED`               | Sign in to continue.                                                | Tanpa sesi atau sesi kedaluwarsa                                                             | Masuk lagi di `/login`                                                                          |
| `EMPLOYMENT_INACTIVE`        | The employee is not active.                                         | Status karyawan atau kepegawaian bukan `ACTIVE`, `PROBATION`, atau `NOTICE_PERIOD`           | Minta HR memeriksa status kepegawaian                                                           |
| `GEOFENCE_NOT_CONFIGURED`    | The work site has no geofence configured.                           | Situs WFO tanpa lintang/bujur                                                                | Minta Attendance Admin mengatur geofence situs; gunakan WFH hanya bila memenuhi syarat          |
| `OUTSIDE_GEOFENCE`           | The punch is outside the site geofence.                             | Jarak melebihi `radiusM + accuracyM`                                                         | Mendekat ke situs, perbaiki akurasi GPS, atau koordinat manual hanya bila benar-benar di lokasi |
| `CAMERA_PERMISSION_REQUIRED` | A photo is required for this punch.                                 | `photo_required` true dan tidak ada foto dikirim                                             | Lampirkan foto JPEG/PNG sebelum punch                                                           |
| `VALIDATION_FAILED`          | Check the entered values and try again.                             | Koordinat hilang/tidak valid, tipe foto salah, foto terlalu besar, data formulir tidak valid | Lampirkan JPEG/PNG ≤ 10 MB, masukkan koordinat valid, coba lagi                                 |
| `WFH_NOT_ELIGIBLE`           | Work from home is not available for this employee.                  | `ATTENDANCE.wfh_enabled` bukan `true`                                                        | Gunakan WFO; tanyakan kebijakan WFH ke HR/Attendance Admin                                      |
| `WFH_QUOTA_EXCEEDED`         | The monthly work-from-home quota has been used.                     | Hari WFH berbeda bulan ini mencapai `wfh_monthly_quota_days` (4)                             | Gunakan WFO sisa bulan atau tanyakan Attendance Admin                                           |
| `NO_OPEN_CHECK_IN`           | There is no open check-in to check out from.                        | Check-out dicoba tanpa check-in pada tanggal kerja                                           | Check-in dulu; bila check-in hilang gunakan koreksi absensi                                     |
| `CONFLICT_STATE`             | The record is not in a state that allows this action.               | Punch duplikat jenis sama pada instan sama                                                   | Tunggu dan coba lagi; jangan ketuk dua kali (`Idempotency-Key` sama aman diputar ulang)         |
| `IDEMPOTENCY_CONFLICT`       | This request was retried with different data. Reload and try again. | Kunci sama dipakai ulang dengan payload berubah                                              | Muat ulang halaman dan kirim lagi                                                               |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | The attachment document type is not configured.                     | Tipe dokumen `ATTENDANCE_PHOTO` hilang/nonaktif                                              | Minta HR/Platform Admin memulihkan tipe dokumen                                                 |
| `NOT_FOUND`                  | The record was not found.                                           | Tidak ada catatan karyawan tertaut atau situs tidak ditemukan                                | Minta HR menautkan catatan karyawan / periksa konfigurasi situs                                 |
| `FORBIDDEN_SCOPE`            | Your role or scope does not cover this record.                      | melakukan punch di luar cakupan sendiri                                                      | Gunakan akun Anda sendiri                                                                       |

:::

Pemeriksaan sisi klien sebelum permintaan: foto hilang menampilkan **Take or
choose a photo before punching.**; koordinat manual tidak valid menampilkan
**Enter a valid latitude (-90 to 90) and longitude (-180 to 180).**; prompt
geolokasi ditolak menampilkan **Could not get your location. Allow location
access and try again.** Menghapus prompt lokasi atau mengetik kedua koordinat
menyelesaikannya.

## Kesalahan koreksi kehadiran {#employee-error-correction}

::: table {#employee-correction-error-table caption="Kesalahan koreksi kehadiran dan perbaikannya"}

| Kode                        | Pesan                                                               | Penyebab                                                                  | Perbaikan                                                 |
| --------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------- |
| `CORRECTION_WINDOW_EXPIRED` | This date is outside the correction window.                         | Tanggal kerja lebih lama dari `ATTENDANCE.correction_window_days` (7)     | Minta Attendance Admin mengoreksi tanggal lebih lama      |
| `CORRECTION_ALREADY_EXISTS` | A pending correction already exists for this date and type.         | Koreksi pending untuk tanggal kerja + jenis sama                          | Tunggu permintaan ada diputus atau ubah permintaan        |
| `VALIDATION_FAILED`         | Check the entered values and try again.                             | Tanggal kerja masa depan, tanggal buruk, alasan kosong, waktu tidak valid | Pilih tanggal lampau dalam 7 hari, isi alasan, beri waktu |
| `NOT_FOUND`                 | The record was not found.                                           | Tidak ada catatan karyawan tertaut                                        | Minta HR menautkan catatan karyawan                       |
| `FORBIDDEN_SCOPE`           | Your role or scope does not cover this record.                      | Meminta koreksi karyawan lain                                             | Gunakan akun Anda sendiri                                 |
| `IDEMPOTENCY_CONFLICT`      | This request was retried with different data. Reload and try again. | Id permintaan sama dengan payload berbeda                                 | Muat ulang dan kirim lagi                                 |
| `errors.forbidden`          | You do not have permission to do that.                              | Pemeriksaan izin gagal                                                    | Pastikan Anda masuk sebagai `employee@example.com`        |
| `errors.unexpected`         | Something went wrong. Try again.                                    | Kegagalan server tidak dikenal                                            | Coba lagi; laporkan dengan versi dasar dan waktu          |

:::

## Kesalahan permintaan cuti {#employee-error-leave}

::: table {#employee-leave-error-table caption="Kesalahan permintaan cuti dan lampiran serta perbaikannya"}

| Kode                         | Pesan                                                               | Penyebab                                                                                                                                | Perbaikan                                                            |
| ---------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `NO_WORKING_DAYS`            | The selected range contains no working days.                        | Rentang hanya mencakup akhir pekan/libur                                                                                                | Perluas rentang agar mencakup hari kerja Senin–Jumat                 |
| `INSUFFICIENT_LEAVE_BALANCE` | Available leave balance is insufficient.                            | Hari yang diminta melebihi saldo Annual Leave                                                                                           | Pilih tanggal lebih pendek atau jenis lain (SICK/UNPAID tanpa kuota) |
| `LEAVE_OVERLAP`              | An existing leave request overlaps these dates.                     | Beririsan dengan permintaan `SUBMITTED`, `IN_REVIEW`, `RETURNED`, `APPROVED`, atau `COMPLETED`                                          | Batalkan atau sesuaikan permintaan yang ada dulu                     |
| `ATTACHMENT_REQUIRED`        | An attachment is required for this leave request.                   | Permintaan SICK lebih dari 2 hari tanpa lampiran                                                                                        | Lampirkan PDF/gambar/DOCX/XLSX/TXT (≤ 10 MB)                         |
| `LEAVE_TYPE_INACTIVE`        | The leave type is inactive.                                         | Jenis cuti dinonaktifkan                                                                                                                | Pilih jenis aktif; tanyakan HR bila seharusnya aktif                 |
| `LEAVE_TYPE_NOT_ELIGIBLE`    | The leave type is not eligible for the employment type.             | Jenis dibatasi `eligibleEmploymentTypes` (seed FULL_TIME/CONTRACT)                                                                      | Tanyakan kelayakan jenis kepegawaian Anda ke HR                      |
| `BACKDATING_NOT_ALLOWED`     | Backdated leave requests are not allowed.                           | Tanggal mulai sebelum hari ini dengan `LEAVE.allow_backdated = false`                                                                   | Pilih tanggal mulai hari ini atau setelahnya                         |
| `REASON_REQUIRED`            | A reason is required.                                               | Membatalkan permintaan `APPROVED`/`COMPLETED` tanpa alasan                                                                              | Isi alasan di dialog batal                                           |
| `OVERRIDE_FORBIDDEN`         | Leave override permission and a reason are required.                | Mencoba mengajukan/membatalkan untuk karyawan lain                                                                                      | Gunakan hanya permintaan sendiri                                     |
| `FORBIDDEN_SCOPE`            | Your role or scope does not cover this record.                      | Permintaan cuti karyawan lain                                                                                                           | Gunakan akun Anda sendiri                                            |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | The attachment document type is not configured.                     | Tipe dokumen `OTHER` hilang                                                                                                             | Minta HR/Platform Admin memulihkannya                                |
| `VALIDATION_FAILED`          | Some fields are invalid. Check the highlighted inputs.              | Tanggal/alasan hilang, selesai sebelum mulai, > 366 hari, setengah hari multi-hari, jam pada tipe DAY, lampiran kosong/besar/tipe salah | Perbaiki bidang yang disorot; lihat tabel validasi bidang            |
| `IDEMPOTENCY_CONFLICT`       | This request was retried with different data. Reload and try again. | Kunci permintaan sama dipakai ulang dengan payload berubah                                                                              | Muat ulang dan kirim lagi                                            |

:::

Terjemahan tingkat bidang yang dipakai formulir: `validation.required` ("This
field is required."), `validation.maxLength` ("This value is too long."),
`validation.dateRange` ("The end date must be on or after the start date."),
`validation.date` ("Enter a valid date."), `attendance.field.invalidHours`
("Enter valid hours between 0 and 24.").

## Kesalahan profil dan pengaturan {#employee-error-profile-settings}

::: table {#employee-profile-settings-error-table caption="Kesalahan Profil saya, pengaturan akun, dan 2FA"}

| Kode / pesan                                    | Lokasi                           | Penyebab                                                              | Perbaikan                                                                         |
| ----------------------------------------------- | -------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `FIELD_RESTRICTED`                              | Simpan `/me/profile`             | Bidang di luar `EMPLOYMENT.self_service_fields`                       | Hanya sunting telepon, alamat, kontak darurat, pendidikan; minta HR untuk lainnya |
| `VALIDATION_FAILED` / `errors.validationFailed` | `/me/profile`                    | Nilai bidang tidak valid                                              | Perbaiki bidang yang disorot                                                      |
| `CONFLICT_STATE`                                | `/me/profile`                    | Bidang terkendali kepegawaian dicoba                                  | Gunakan bidang layanan mandiri yang diizinkan                                     |
| `errors.emailInUse`                             | `/settings/profile`              | Email sudah dimiliki akun lain                                        | Gunakan email berbeda                                                             |
| `errors.unauthorized`                           | `/settings/profile`              | Sesi kedaluwarsa                                                      | Masuk lagi                                                                        |
| `validation.nameLength`                         | Nama di `/settings/profile`      | Nama di luar 2–120 karakter                                           | Perpendek/perpanjang nama                                                         |
| `validation.email`                              | Email di `/settings/profile`     | Format email tidak valid                                              | Masukkan alamat valid                                                             |
| `Your password is incorrect.`                   | `/settings/password`, dialog 2FA | Kata sandi saat ini salah                                             | Ketik ulang kata sandi saat ini                                                   |
| `validation.passwordLength`                     | `/settings/password`             | Kata sandi baru di luar 8–128 karakter                                | Gunakan 8–128 karakter                                                            |
| `validation.passwordMismatch`                   | `/settings/password`             | Konfirmasi tidak cocok                                                | Ketik ulang kata sandi yang cocok                                                 |
| `That code is invalid.` / kesalahan kode server | Verifikasi 2FA                   | Kode TOTP salah atau kedaluwarsa                                      | Masukkan kode 6 digit saat ini atau kode cadangan                                 |
| `errors.twoFactorNotEnabled`                    | Nonaktifkan 2FA                  | 2FA sudah nonaktif                                                    | Segarkan `/settings/security`                                                     |
| `errors.forbidden`                              | Aksi notifikasi                  | Mencoba mengubah notifikasi pengguna lain atau impersonasi hanya-baca | Segarkan dan bertindak pada notifikasi sendiri                                    |

:::

## Kesalahan kinerja {#employee-error-performance}

::: table {#employee-performance-error-table caption="Kesalahan kinerja, pengembangan, dan karier"}

| Kode                       | Lokasi                                | Penyebab                                                              | Perbaikan                                                               |
| -------------------------- | ------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `ASSESSMENT_WINDOW_CLOSED` | Kirim penilaian diri/rekan            | Status siklus bukan `IN_PROGRESS`                                     | Tunggu jendela penilaian terbuka                                        |
| `SCORE_OUT_OF_RANGE`       | Dialog penilaian                      | Skor di luar `1..ratingScale` atau bukan bilangan bulat               | Masukkan bilangan bulat dalam skala peringkat siklus                    |
| `WEIGHT_CONFIG_INVALID`    | Kirim penilaian                       | Bobot tujuan tidak berjumlah 100                                      | Minta HRD/manajer memperbaiki bobot tujuan                              |
| `CONFLICT_STATE`           | Kirim penilaian                       | Skor terkirim tidak dapat ditimpa; status rencana tidak valid         | Muat ulang; hanya kiriman ulang identik yang diputar ulang              |
| `FORBIDDEN_SCOPE`          | Tinjauan rekan / rencana pengembangan | Tidak ditugaskan sebagai peninjau rekan; rencana milik karyawan lain  | Hanya bertindak pada tinjauan rekan yang ditugaskan dan rencana sendiri |
| `VALIDATION_FAILED`        | Rencana pengembangan                  | Target date item hilang, kompetensi tidak dikenal, siklus tidak valid | Isi target date tiap item; pilih kompetensi/siklus valid                |
| `TENANT_SCOPE_VIOLATION`   | Pengembangan/kompetensi               | Catatan milik tenant lain                                             | Gunakan catatan tenant sendiri                                          |
| `NOT_FOUND`                | Karier/siklus/rencana                 | Id tidak dikenal                                                      | Muat ulang halaman dari sidebar                                         |
| Pengalihan ke `/403`       | `/performance/my?cycleId=…`           | Id siklus tidak dikenal atau tidak terbit                             | Buka `/performance/my` tanpa parameter kueri                            |

:::

## Kesalahan slip gaji, notifikasi, dan sesi {#employee-error-payroll-auth}

::: table {#employee-payroll-auth-error-table caption="Kesalahan slip gaji, notifikasi, dan sesi"}

| Situasi                    | Pesan / hasil                                                 | Penyebab                                                | Perbaikan                                                                      |
| -------------------------- | ------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Daftar slip gaji kosong    | **No payslips yet**                                           | Belum ada run penggajian difinalkan untuk karyawan Anda | Tunggu finalisasi penggajian dan notifikasi `payroll.payslip_available`        |
| Id slip gaji tidak dikenal | 404 **Page not found**                                        | Id tidak ada                                            | Kembali ke `/me/payslips`                                                      |
| Slip gaji karyawan lain    | `/403` **Access denied**                                      | `FORBIDDEN_SCOPE` di `getPayslip`                       | Hanya slip gaji sendiri yang terlihat                                          |
| Slip gaji disamarkan       | **Payslip amounts are masked for your role.**                 | Peran tanpa cakupan slip gaji pribadi                   | Untuk Karyawan slip gaji sendiri tidak disamarkan; hubungi HR bila tak terduga |
| Notifikasi sudah dibaca    | **This notification is no longer unread.** (`CONFLICT_STATE`) | Sesi atau tab lain membacanya lebih dulu                | Segarkan daftar                                                                |
| Notifikasi tidak ditemukan | Toast `errors.notFound`                                       | Notifikasi milik pengguna lain atau dihapus             | Segarkan; hanya pesan sendiri yang tercantum                                   |
| Sesi kedaluwarsa           | Pengalihan ke `/login`                                        | Sesi kedaluwarsa atau akun dinonaktifkan                | Masuk lagi dengan `employee@example.com`                                       |
| Akun pending/suspended     | Masuk ditolak dengan pesan akun                               | Status akun bukan `ACTIVE`                              | Minta administrator mengaktifkan akun                                          |
| Dibatasi laju              | **Too many attempts. Try again later.**                       | Percobaan gagal berulang                                | Tunggu sebelum mencoba lagi                                                    |

:::

## Referensi validasi bidang {#employee-validation-reference}

::: table {#employee-validation-table caption="Pesan validasi yang tampil di formulir Karyawan"}

| Kunci                           | Pesan bahasa Inggris                             | Muncul di                                                                                         |
| ------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `validation.required`           | This field is required.                          | Tanggal kerja/alasan/waktu koreksi, jenis cuti/tanggal/alasan, bidang kata sandi, bidang kode 2FA |
| `validation.date`               | Enter a valid date.                              | Fallback waktu koreksi, tanggal cuti                                                              |
| `validation.dateRange`          | The end date must be on or after the start date. | Tanggal mulai/selesai cuti                                                                        |
| `validation.maxLength`          | This value is too long.                          | Alasan koreksi (2000), alasan cuti (1000), bidang profil mandiri                                  |
| `validation.email`              | Enter a valid email address.                     | Email pengaturan profil                                                                           |
| `validation.nameLength`         | Name must be between 2 and 120 characters.       | Nama pengaturan profil                                                                            |
| `validation.passwordLength`     | Password must be between 8 and 128 characters.   | Kata sandi baru pengaturan                                                                        |
| `validation.passwordMismatch`   | Passwords do not match.                          | Konfirmasi kata sandi                                                                             |
| `validation.invalid`            | Choose a valid value.                            | Jenis koreksi, item pengembangan                                                                  |
| `attendance.field.invalidHours` | Enter valid hours between 0 and 24.              | Permintaan cuti HOUR                                                                              |

:::

## FAQ {#employee-faq}

**Mengapa dasbor menampilkan profil saya alih-alih grafik?**
Halaman Dasbor memeriksa `hris.identity.user.read`. Karyawan tidak memegang
token itu, sehingga halaman merender kartu pribadi dengan identitas, peran,
status, dan ringkasan keamanan. Ini disengaja.

**Mengapa riwayat kehadiran atau daftar permintaan cuti kosong?**
Seed tidak membuat event absensi, permintaan cuti, slip gaji, siklus kinerja,
atau notifikasi. Daftar mulai kosong sampai Anda punch, mengajukan, atau
menerima catatan (atau HRD/penggajian menghasilkannya). Saldo cuti seed adalah
Annual Leave 12, Sick Leave 0, Unpaid Leave 0.

**Mengapa saya mendapat 403 di `/people/[id]`, `/approvals`, atau `/reports`?**
Rute tersebut memerlukan token yang tidak dipegang peran Anda (misalnya
`hris.employee.read`, `hris.leave.approve`, `hris.report.view`). Sidebar
menyembunyikannya karena alasan yang sama. Lihat
[daftar rute 403](#employee-403-reference).

**Di mana dokumen dan linimasa kepegawaian saya?**
Tidak ada layar dokumen/linimasa layanan mandiri karyawan. Tab `/people/[id]`
(linimasa, dokumen, onboarding) memerlukan `hris.employee.read` (dan
`hris.document.read` untuk dokumen), sehingga Karyawan melihat `/403`.
Lampiran cuti dan foto absensi Anda disimpan sebagai dokumen di balik layar.

**Mengapa formulir cuti SICK meminta lampiran hanya untuk tanggal lebih panjang?**
`SICK` memiliki `attachmentRequiredOverDays = 2`; lampiran wajib hanya bila
hari kerja terhitung lebih dari 2. Permintaan SICK 1 atau 2 hari tidak
memerlukannya.

**Mengapa saya tidak dapat memilih WFH?**
Entah `ATTENDANCE.wfh_enabled` bernilai `false` (opsi select dinonaktifkan) atau
kuota bulanan (`wfh_monthly_quota_days`, seed 4 hari berbeda) sudah terpakai.
Kesalahan WFH adalah `WFH_NOT_ELIGIBLE` dan `WFH_QUOTA_EXCEEDED`.

**Mengapa check-in gagal dengan "outside the site geofence"?**
Punch WFO harus dalam radius situs plus akurasi perangkat (situs seed `STC HQ`,
radius 150 m). Perbaiki akurasi GPS, mendekat, atau periksa koordinat situs
dengan Attendance Admin. Koordinat manual tetap diperiksa jaraknya di server.

**Mengapa foto wajib untuk setiap punch?**
`ATTENDANCE.photo_required` bernilai `true` di seed. Kartu punch menampilkan
bidang foto dan memblokir pengiriman tanpa gambar JPEG/PNG.

**Mengapa waktu yang ditampilkan berbeda tanggal dengan ponsel saya?**
Kehadiran memakai zona waktu situs, lalu perusahaan, lalu bawaan tenant (seed
`Asia/Jakarta`). Shift lewat tengah malam mengatribusikan punch pagi awal ke
tanggal kerja sebelumnya. Kartu Today menampilkan zona waktu yang diselesaikan.

**Mengapa saya tidak dapat membatalkan cuti yang disetujui tanpa alasan?**
Cuti yang disetujui atau selesai sudah memengaruhi saldo dan hari absensi;
dialog batal karena itu mewajibkan alasan (`REASON_REQUIRED`) dan menulis audit
`LEAVE_CANCELLED`.

**Mengapa saya melihat bidang tersamar seperti NIK, NPWP, dan data bank?**
Bidang tersebut milik HR dan disamarkan untuk peran Karyawan. Anda hanya dapat
menyunting daftar putih layanan mandiri (seed: telepon, alamat, kontak darurat,
pendidikan). Mencoba bidang lain mengembalikan `FIELD_RESTRICTED`.

**Mengapa tombol "Download document" slip gaji tidak ada?**
Tombol memerlukan `hris.document.read` selain dokumen terlampir; Karyawan tidak
memegang token itu. Gunakan **Printable view** dan dialog cetak browser.

**Mengapa halaman kinerja saya kosong?**
Tidak ada siklus kinerja di seed. HRD harus menerbitkan siklus; siklus lalu
muncul di pemilih dengan tab Goals, Self assessment, Peer reviews, dan Result.

**Mengapa saya tidak dapat melihat `/performance/team` atau `/performance`?**
Halaman tersebut memerlukan token manajer/HRD (`assessment.manager`,
`goal.manage`, `cycle.manage`, atau `calibrate`). Alat cakupan statis
mencantumkannya karena menyebut `cycle.read`, tetapi guard runtime merender
`/403`.

**Mengapa masuk berikutnya meminta kode?**
Anda mengaktifkan autentikasi dua faktor di `/settings/security`. Masukkan kode
TOTP 6 digit atau salah satu dari 10 kode cadangan di `/two-factor`. Nonaktifkan
2FA dari halaman yang sama bila perlu mengatur ulang.

**Mengapa mengubah email membuat saya keluar atau email berhenti terkirim?**
Mengubah email di `/settings/profile` menandainya belum terverifikasi dan
mengirim email verifikasi melalui transport surat terkonfigurasi; gunakan
`/verify-email` untuk mengonfirmasi. Bila surat tidak dikonfigurasi di
lingkungan Anda, email verifikasi mungkin tidak tiba.

**Mengapa bahasa atau tema kembali di perangkat/browser lain?**
Tema, tema warna, dan bahasa disimpan di cookie/local storage browser, sehingga
mengikuti profil browser, bukan akun server.

**Mengapa tidak ada tombol "Delete account"?**
Halaman keamanan Karyawan hanya menampilkan kontrol dua faktor. Penghapusan akun
bukan bagian dari permukaan peran Karyawan pada build ini.

## Referensi keadaan kosong {#employee-empty-states}

::: table {#employee-empty-state-table caption="Keadaan kosong yang terlihat oleh akun demo Karyawan"}

| Layar                            | Keadaan kosong                 | Petunjuk / aksi                                                                    |
| -------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------- |
| Riwayat kehadiran                | No attendance records yet      | Your daily attendance appears here after your first punch.                         |
| Kuota cuti                       | No leave balances available.   | —                                                                                  |
| Permintaan cuti                  | No leave requests yet          | Submit a leave request to see it here. + Request leave                             |
| Permintaan koreksi               | No correction requests yet.    | —                                                                                  |
| Slip gaji saya / Slip gaji       | No payslips yet                | Your payslips will appear here after payroll is finalized.                         |
| Notifikasi                       | No notifications               | You're all caught up. New alerts will appear here. + Back to dashboard             |
| Notifikasi (filter belum dibaca) | No unread notifications        | You have read every notification. + Show all notifications                         |
| Kinerja saya                     | No published cycles            | Your performance cycle will appear here once HRD publishes it. + Back to dashboard |
| Kesenjangan kompetensi           | No competency gaps yet         | Compute gaps after mapping competencies to positions.                              |
| Rencana pengembangan             | No development plans yet       | Create a development plan to track growth actions. + New plan                      |
| Jalur karier                     | No career paths yet            | Create a career path to show growth options.                                       |
| Hari kehadiran                   | No attendance days found.      | —                                                                                  |
| Pengecualian kehadiran           | No attendance exceptions found | Missing punch exceptions appear here when the job detects them.                    |
| Tanpa karyawan tertaut           | No employee record linked      | Contact HR to link your employee record.                                           |

:::

## Referensi 403 dan di luar cakupan {#employee-403-reference}

::: table {#employee-403-reference-table caption="Hasil 403 / 404 untuk permintaan Karyawan"}

| Permintaan                                                                           | Hasil       | Alasan                                              |
| ------------------------------------------------------------------------------------ | ----------- | --------------------------------------------------- |
| `/people`, `/people/new`, `/people/[id]` (tab apa pun)                               | `/403`      | `hris.employee.read` tidak ada                      |
| `/organization`                                                                      | `/403`      | `hris.org.read` tidak ada                           |
| `/approvals`, `/approvals/[id]`, `/corrections/**`                                   | `/403`      | Token persetujuan tidak ada                         |
| `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`                             | `/403`      | Token admin penggajian tidak ada                    |
| `/hiring/**`                                                                         | `/403`      | Token rekrutmen tidak ada                           |
| `/reports`, `/reports/[key]`, `/exports`                                             | `/403`      | Token pelaporan tidak ada                           |
| `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/audit` | `/403`      | Token identitas/audit tidak ada                     |
| `/performance`, `/performance/team`, `/performance/cycles/[id]`                      | `/403`      | Token cycle manage/calibrate/manager/goal tidak ada |
| `/performance/my?cycleId=<tidak-ada>`                                                | `/403`      | Siklus tidak ada di daftar terbit                   |
| `/payroll/payslips/<id-lain>`, `/payslips/<id-lain>`                                 | `/403`      | Pemeriksaan cakupan sendiri `FORBIDDEN_SCOPE`       |
| `/payroll/payslips/<tidak-ada>`, `/payslips/<tidak-ada>`                             | Halaman 404 | `NOT_FOUND`                                         |
| `/settings/unknown`                                                                  | Halaman 404 | Rute tidak ada                                      |

:::

## Melaporkan masalah {#employee-escalation}

Bila kesalahan tidak dapat diselesaikan dari bab ini, catat: jalur halaman,
pesan atau kode kesalahan persis, waktu (dengan zona waktu), versi dasar di
sampul (`W9.0`), dan bahwa Anda masuk sebagai `employee@example.com`. Hubungi
manajer untuk persetujuan dan penjadwalan, HR untuk data induk dan kebijakan
cuti, Attendance Admin untuk situs/geofence/jadwal dan jendela koreksi, serta
Payroll Officer untuk slip gaji yang hilang. Jangan pernah membagikan kata
sandi, cookie sesi, atau kode cadangan Anda.
