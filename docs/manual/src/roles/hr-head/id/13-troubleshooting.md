# Pemecahan masalah, validasi, dan galat {#hr-head-troubleshooting}

Gunakan bab ini saat halaman mengalihkan, daftar kosong, formulir menolak nilai, atau keputusan workflow gagal. Galat tingkat halaman bersama juga dijelaskan di [Kesalahan umum](#common-errors); istilah bersama ada di [Glosarium](#glossary).

## Pemeriksaan awal {#hr-head-troubleshooting-first-checks}

1. Pastikan akun adalah `hr.head@example.com` dan badge peran `HRD / HR Admin` (label peran sistem utama; akun adalah Kepala HR / `HRIS-ROLE-003` + `LEAVE_HR_HEAD`).
2. Pastikan versi dasar di sampul/header adalah `W9.0`; rute dan token dapat berbeda di build lain.
3. Periksa URL terhadap [tabel halaman yang dapat dijangkau](#hr-head-reachable-pages). Halaman di luar tabel sengaja mengalihkan ke `/403` atau tidak ditemukan.
4. Baca ulang kode galat dari alert formulir atau query string (`?error=CODE`) dan cari di [referensi kode galat](#hr-head-error-codes).
5. Bila daftar kosong, periksa [tabel keadaan kosong](#hr-head-troubleshooting-empty-states) sebelum menganggapnya bug.

## 403, 404, dan batas akses khusus peran {#hr-head-403-and-404}

::: table {#hr-head-403-table caption="Situasi 403 dan 404 umum untuk Kepala HR"}

| Gejala                  | Rute atau action                                                                                              | Penyebab                                                                        | Remediasi                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Dialihkan ke `/403`     | `/admin/users`, `/admin/roles`, `/admin/access`                                                               | Tidak ada izin `hris.identity.*`                                                | Gunakan Tenant/Platform Admin untuk administrasi identitas                            |
| Dialihkan ke `/403`     | `/hiring/*`                                                                                                   | Tidak ada `hris.hiring.vacancy.read` / `candidate.read`                         | Recruiter/Hiring Manager memiliki layar hiring                                        |
| Dialihkan ke `/403`     | `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`                                                      | Tidak ada izin `hris.payroll.period/run/adjustment`                             | Payroll Officer memiliki run; Kepala HR hanya membaca slip                            |
| Dialihkan ke `/403`     | `/me/leave/new`                                                                                               | Tidak ada `hris.leave.request`                                                  | Kepala HR tidak dapat mengirim pengajuan cuti baru; pengajuan yang ada tetap terlihat |
| Dialihkan ke `/403`     | `/reports/payroll.summary`, `/reports/hiring.pipeline`, dll.                                                  | Izin tampil laporan tidak ada                                                   | Gunakan laporan yang tercantum di [laporan](#hr-head-reports)                         |
| Dialihkan ke `/403`     | `/reports/[key]` untuk laporan yang tidak boleh dilihat peran                                                 | `canViewReport` gagal                                                           | Pilih dari katalog; kunci tidak dikenal menampilkan tidak ditemukan                   |
| Dialihkan ke `/403`     | `/people/[id]`, `/payslips/[id]`, `/approvals/[id]`, `/performance/cycles/[id]`, `/corrections/[id]/decision` | Data di luar perusahaan/tenant, izin tab tidak ada, atau akses workflow ditolak | Pastikan data di cakupan `COMPANY` dan izin tab ada                                   |
| Tidak ditemukan (404)   | Rute dinamis dengan ID hilang/salah                                                                           | Data tidak ada atau kunci rute salah                                            | Kembali ke daftar dan buka data dari barisnya                                         |
| Dialihkan ke `/login`   | Semua rute app                                                                                                | Sesi kedaluwarsa atau sudah keluar                                              | Masuk lagi; akun pending/suspended tidak dapat membuat sesi                           |
| Tabel laporan kosong    | `/reports/[key]`                                                                                              | Filter tidak cocok atau data seed tidak ada                                     | Hapus filter; lihat keadaan kosong                                                    |
| Capture gagal di `/403` | Harness tangkapan layar                                                                                       | Harness menolak pengalihan ke `/403` secara desain                              | Tangkap halaman terjangkau; dokumentasikan batas dalam teks                           |

:::

## Aturan validasi {#hr-head-validation-rules}

::: table {#hr-head-validation-table caption="Aturan validasi klien dan server pada formulir Kepala HR"}

| Area                 | Aturan                                                                                        | Pesan / kunci                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Field wajib          | Tidak boleh kosong setelah trim                                                               | `validation.required` (_This field is required._)                              |
| Email                | Bentuk alamat valid                                                                           | `validation.email` (_Enter a valid email address._)                            |
| Tanggal              | Tanggal kalender valid, umumnya `YYYY-MM-DD`                                                  | `validation.date` (_Enter a valid date._)                                      |
| Rentang tanggal      | End date >= start date; schedule effectiveTo >= effectiveFrom                                 | `validation.dateRange`, `attendance.field.effectivePeriod`                     |
| Panjang maksimum     | Batas per field                                                                               | `validation.max` / `validation.maxLength`                                      |
| NIK                  | Tepat 16 digit                                                                                | `validation.nik`                                                               |
| NPWP                 | 15–16 digit atau format `00.000.000.0-000.000`                                                | `validation.npwp`                                                              |
| Rekening bank        | Hanya angka, maks 34                                                                          | `validation.bankAccountNumber`                                                 |
| Kata sandi           | 8–128 karakter; konfirmasi harus cocok                                                        | `validation.passwordLength`, `validation.passwordMismatch`                     |
| Field alasan         | Wajib bila dinyatakan; maks 1000/2000 sesuai field                                            | `validation.required`, `validation.max`, `COMMENT_REQUIRED`, `REASON_REQUIRED` |
| Bobot                | Bobot KPI + kompetensi (dan sasaran) harus total 100                                          | `validation.weightsSum`, `WEIGHT_CONFIG_INVALID`                               |
| Skor                 | Bilangan bulat dalam skala rating siklus                                                      | `SCORE_OUT_OF_RANGE`, `validation.scoreRange`                                  |
| Tanggal efektif      | Tidak boleh lebih dari 30 hari ke belakang                                                    | `EFFECTIVE_DATE_INVALID`                                                       |
| Kode karyawan        | Dialokasikan dari template aktif; konflik dapat dicoba ulang                                  | `EMPLOYEE_CODE_CONFLICT`, `EMPLOYEE_CODE_TEMPLATE_MISSING`                     |
| Koordinat situs      | Latitude -90..90 dan longitude -180..180, diisi berpasangan                                   | `attendance.field.invalidCoordinates`                                          |
| Radius situs         | Bilangan bulat positif                                                                        | `attendance.field.invalidRadius`                                               |
| Waktu shift          | `HH:MM`; end setelah start kecuali crosses midnight; shift lintas hari berakhir sebelum mulai | `attendance.field.invalidTime`, `invalidTimeWindow`, `invalidCrossMidnight`    |
| Hari kerja jadwal    | Minimal satu hari dari 1–7                                                                    | `attendance.field.workDaysRequired`                                            |
| Koreksi/baris massal | Tanggal, jenis, waktu usulan, alasan wajib; array JSON; maks 200 baris                        | `validation.required`, `BATCH_LIMIT_EXCEEDED`                                  |
| JSON massal          | Harus parse sebagai array baris                                                               | `VALIDATION_FAILED` / `validation.json`                                        |
| Kriteria karier      | Hanya kriteria numerik; kosong diabaikan                                                      | `validation.number` / `validation.integer`                                     |

:::

## Referensi kode galat {#hr-head-error-codes}

Setiap kode di bawah dapat muncul dari action halaman, panggilan API, atau pengalihan query string. Pesan terjemahan ada di `errors.*`, `attendance.errors.*`, `organization.errors.*`, atau `reports.*` sesuai konteks; kode sendiri adalah pengenal stabil.

### Kode umum, auth, workflow, dan cakupan {#hr-head-error-codes-common}

::: table {#hr-head-errors-common-table caption="Kode galat umum, autentikasi, workflow, dan cakupan"}

| Kode                                                                                 | Arti                                              | Remediasi                                                                        |
| ------------------------------------------------------------------------------------ | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`                                                                  | Satu atau lebih field tidak valid                 | Perbaiki input yang ditandai; cek tabel aturan validasi                          |
| `NOT_FOUND` / `REPORT_NOT_FOUND`                                                     | Data atau laporan tidak ada                       | Muat ulang daftar dan buka data/kunci yang ada                                   |
| `FORBIDDEN_SCOPE` / `TENANT_SCOPE_VIOLATION`                                         | Di luar cakupan peran atau tenant                 | Berhenti; data milik cakupan lain. Gunakan akun perusahaan yang benar atau admin |
| `UNAUTHORIZED` / `unauthorized`                                                      | Sesi hilang/kedaluwarsa                           | Masuk lagi                                                                       |
| `forbidden` / `FIELD_RESTRICTED`                                                     | Action atau field tidak diizinkan peran           | Hapus field terbatas atau minta perubahan izin                                   |
| `CONFLICT_STATE` / `conflictState`                                                   | Data berubah atau status tidak mengizinkan aksi   | Muat ulang dan baca status saat ini; jangan mengulang buta                       |
| `IDEMPOTENCY_CONFLICT`                                                               | Permintaan ulang dengan payload berbeda           | Muat ulang, konfirmasi input, kirim sekali                                       |
| `RATE_LIMITED` / `tooManyRequests`                                                   | Terlalu banyak percobaan                          | Tunggu sebelum mencoba lagi                                                      |
| `SESSION_REVOKED`                                                                    | Sesi tidak valid                                  | Masuk lagi                                                                       |
| `INTERNAL_ERROR` / `unexpected`                                                      | Kegagalan server tak terduga                      | Coba sekali lagi; catat rute, peran, dan waktu untuk dukungan                    |
| `SELF_APPROVAL_FORBIDDEN`                                                            | Approver adalah pemohon atau sudah bertindak      | Gunakan approver berbeda                                                         |
| `SEPARATION_OF_DUTIES_VIOLATION`                                                     | Aktor sama melakukan langkah terpisah lain        | Gunakan aktor berbeda untuk langkah berikutnya                                   |
| `COMMENT_REQUIRED`                                                                   | Reject/return/keputusan butuh komentar            | Tambahkan komentar                                                               |
| `REASON_REQUIRED`                                                                    | Alasan hilang                                     | Tambahkan alasan wajib                                                           |
| `WORKFLOW_TYPE_UNDEFINED`                                                            | Tidak ada definisi workflow aktif                 | Administrator harus mengonfigurasi definisi workflow                             |
| `DELEGATION_CONFLICT`                                                                | Jendela delegasi tumpang tindih                   | Sesuaikan tanggal atau batalkan delegasi yang ada                                |
| `TEMPLATE_NOT_FOUND`                                                                 | Template notifikasi/penawaran hilang              | Seed atau konfigurasi template                                                   |
| `AUDIT_UNAVAILABLE`                                                                  | Penulisan audit gagal                             | Coba lagi; jangan mengakali audit                                                |
| `EMAIL_IN_USE` / `emailInUse`                                                        | Email sudah dipakai akun lain                     | Gunakan email lain atau temukan akun yang ada                                    |
| `INVALID_CREDENTIALS` / `invalidCredentials`                                         | Email/kata sandi salah                            | Masukkan ulang; reset kata sandi bila perlu                                      |
| `incorrectPassword` / `wrongPassword` / `passwordRequired`                           | Konfirmasi kata sandi gagal                       | Masukkan ulang kata sandi saat ini                                               |
| `confirmPasswordRequired` / `wrongPassword`                                          | Alur sensitif butuh konfirmasi kata sandi terkini | Selesaikan `/confirm-password` atau dialog konfirmasi                            |
| `INVALID_TOKEN` / `invalidToken`                                                     | Tautan atau token kedaluwarsa                     | Minta tautan/token baru                                                          |
| `SMTP_NOT_CONFIGURED` / `smtpNotConfigured`                                          | Transport email tidak tersedia                    | Konfigurasi SMTP; cek notifikasi in-app                                          |
| `invalidCode` / `invalidToken`                                                       | Kode 2FA/tautan tidak valid atau kedaluwarsa      | Masukkan kode saat ini atau mulai ulang alur                                     |
| `twoFactorNotEnabled`                                                                | Mencoba menonaktifkan 2FA saat belum aktif        | Muat ulang pengaturan Security                                                   |
| `USER_NOT_FOUND` / `userNotFound`                                                    | Pencarian pengguna gagal                          | Pastikan akun ada                                                                |
| `ROLE_NOT_FOUND` / `roleNotFound`                                                    | Pencarian peran gagal                             | Muat ulang daftar peran                                                          |
| `CANNOT_MODIFY_SELF` / `cannotDeleteSelf`                                            | Aturan perlindungan diri                          | Administrator lain harus melakukan aksi                                          |
| `LAST_SUPERADMIN` / `lastSuperadmin`                                                 | Superadmin terakhir dilindungi                    | Tugaskan superadmin lain terlebih dahulu                                         |
| `PROTECTED_USER` / `IMMUTABLE_ROLE` / `DEFAULT_ROLE` / `ROLE_IN_USE`                 | Aturan perlindungan identitas                     | Gunakan peran admin dengan hak yang diperlukan; jangan ubah data terlindungi     |
| `SELF_ESCALATION_FORBIDDEN`                                                          | Pengguna menaikkan peran/izin sendiri             | Aktor berwenang lain harus memberikan                                            |
| `ROLE_CODE_IN_USE` / `ROLE_ALREADY_ASSIGNED` / `ROLE_ALREADY_REVOKED`                | Konflik peran identitas                           | Muat ulang; pilih kode unik atau penugasan saat ini                              |
| `CANNOT_IMPERSONATE_SELF` / `IMPERSONATION_ACTIVE` / `IMPERSONATION_INACTIVE_TARGET` | Aturan impersonasi                                | Gunakan target lain atau akhiri sesi yang ada                                    |
| `INVALID_SCOPE_COMPANY` / `INVALID_SCOPE_ORG_UNIT`                                   | Target cakupan bukan milik tenant                 | Pilih perusahaan/unit yang valid                                                 |
| `INVALID_CURSOR`                                                                     | Kursor paginasi rusak/kedaluwarsa                 | Halaman kembali ke halaman pertama; muat ulang daftar                            |

:::

### Kode people, dokumen, onboarding, dan organisasi {#hr-head-error-codes-people}

::: table {#hr-head-errors-people-table caption="Kode galat people, dokumen, onboarding, dan organisasi"}

| Kode                             | Arti                                                              | Remediasi                                                              |
| -------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `EMPLOYEE_DUPLICATE`             | Kontak/email sudah tertaut karyawan                               | Cari di direktori untuk orang yang ada; jangan duplikasi               |
| `IDENTITY_ALREADY_REGISTERED`    | Identitas sudah ada                                               | Tautkan/gunakan identitas yang ada; minta admin identitas bila perlu   |
| `EMPLOYEE_CODE_CONFLICT`         | Kolisi alokasi kode                                               | Coba lagi; periksa template kode aktif bila berulang                   |
| `EMPLOYEE_CODE_TEMPLATE_MISSING` | Tidak ada template kode karyawan aktif                            | Administrator harus mengaktifkan template                              |
| `EVENT_DOCUMENT_REQUIRED`        | Promotion/Transfer/Company change tanpa dokumen                   | Unggah dokumen di tab Documents dan lampirkan                          |
| `EFFECTIVE_DATE_INVALID`         | Tanggal peristiwa lebih dari 30 hari ke belakang atau tidak valid | Pilih hari ini/masa depan atau dalam jendela 30 hari ke belakang       |
| `ONBOARDING_INCOMPLETE`          | Tugas onboarding wajib belum selesai                              | Selesaikan atau waive tugas wajib; cek activation gate                 |
| `APPROVAL_REQUIRED`              | Aksi butuh persetujuan waiver onboarding                          | Jalankan melalui izin/persetujuan waiver                               |
| `DOCUMENT_TYPE_NOT_ALLOWED`      | Jenis unggahan tidak dikonfigurasi                                | Pilih jenis dokumen yang diizinkan atau konfigurasi                    |
| `ACTIVE_EMPLOYMENT_EXISTS`       | Karyawan sudah memiliki employment aktif                          | Gunakan peristiwa timeline/status, bukan rehire/duplikasi              |
| `EMPLOYMENT_INACTIVE`            | Employment tidak aktif                                            | Cek status karyawan; hanya employment aktif yang dapat melakukan aksi  |
| `INVALID_COMPANY`                | Perusahaan tidak valid di tenant                                  | Pilih perusahaan dalam cakupan                                         |
| `ASSIGNMENT_CONFLICT`            | Penugasan pelaporan konflik                                       | Akhiri/ubah penugasan yang ada terlebih dahulu                         |
| `MANAGER_INACTIVE`               | Manajer yang dipilih tidak aktif                                  | Pilih manajer aktif                                                    |
| `SELF_MANAGER_INVALID`           | Karyawan dipilih sebagai manajer sendiri                          | Pilih manajer lain                                                     |
| `ORG_CYCLE_DETECTED`             | Unit akan menjadi leluhur dirinya sendiri                         | Pilih induk di luar turunan unit                                       |
| `ORG_DEPTH_EXCEEDED`             | Pohon melebihi kedalaman maksimum                                 | Ratakan hierarki atau pilih induk lebih dangkal                        |
| `ORG_UNIT_CODE_CONFLICT`         | Kode unit duplikat di perusahaan                                  | Gunakan kode unik                                                      |
| `MASTER_IN_USE`                  | Nilai master direferensikan data                                  | Nonaktifkan/hapus referensi dulu atau biarkan nilai sesuai kebijakan   |
| `IMPORT_FORMAT_UNSUPPORTED`      | Format impor tidak didukung                                       | Gunakan CSV/format didukung (bulk import tidak diberikan ke Kepala HR) |
| `VALIDATION_FAILED` (organisasi) | Field unit/posisi/master tidak valid                              | Cek kode/nama/rank/rentang; rank harus bilangan bulat                  |
| `FIELD_RESTRICTED`               | Field di luar cakupan yang diizinkan                              | Kirim hanya field yang dapat diedit                                    |
| `NOT_FOUND`                      | Karyawan/dokumen/unit hilang                                      | Muat ulang dan pilih data yang ada                                     |

:::

### Kode kehadiran dan cuti {#hr-head-error-codes-attendance}

::: table {#hr-head-errors-attendance-table caption="Kode galat kehadiran, koreksi, dan cuti"}

| Kode                                         | Arti                                              | Remediasi                                                               |
| -------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------- |
| `SITE_IN_USE`                                | Situs direferensikan catatan kehadiran            | Jangan arsipkan; pertahankan riwayat                                    |
| `SHIFT_IN_USE`                               | Shift dipakai jadwal aktif                        | Pindahkan/arsipkan jadwal sebelum menonaktifkan shift                   |
| `SHIFT_CODE_CONFLICT`                        | Kode shift sudah ada                              | Gunakan kode unik                                                       |
| `SCHEDULE_OVERLAP`                           | Karyawan punya jadwal efektif tumpang tindih      | Sesuaikan tanggal efektif agar tidak tumpang tindih                     |
| `CORRECTION_ALREADY_EXISTS`                  | Koreksi pending ada untuk tanggal/jenis sama      | Tinjau pengajuan yang ada, jangan duplikasi                             |
| `CORRECTION_WINDOW_EXPIRED`                  | Tanggal di luar jendela koreksi                   | Ikuti kebijakan di luar jendela atau pilih tanggal dalam jendela        |
| `BATCH_LIMIT_EXCEEDED`                       | Batch massal > 200 baris                          | Pecah menjadi batch 200 atau kurang                                     |
| `GEOFENCE_NOT_CONFIGURED`                    | Situs tanpa geofence untuk absen WFO              | Konfigurasi lat/long/radius situs atau gunakan WFH bila memenuhi syarat |
| `OUTSIDE_GEOFENCE`                           | Koordinat absen di luar radius                    | Masuk ke radius situs atau perbaiki lokasi; hubungi admin               |
| `CAMERA_PERMISSION_REQUIRED`                 | Foto wajib tetapi tidak ada                       | Izinkan kamera dan lampirkan JPEG/PNG                                   |
| `NO_OPEN_CHECK_IN`                           | Check-out tanpa check-in terbuka                  | Check-in dulu; perbaiki lewat pengajuan koreksi                         |
| `WFH_NOT_ELIGIBLE`                           | Karyawan/perusahaan tidak mengizinkan WFH         | Gunakan WFO atau perbarui konfigurasi/eligibilitas                      |
| `WFH_QUOTA_EXCEEDED`                         | Kuota WFH bulanan habis                           | Gunakan WFO atau sesuaikan kebijakan dengan HR/attendance admin         |
| `NO_WORKING_DAYS`                            | Rentang cuti tidak memuat hari kerja              | Pilih tanggal yang memuat hari kerja terjadwal                          |
| `BACKDATING_NOT_ALLOWED`                     | Pengajuan cuti mulai terlalu lampau               | Pilih tanggal yang diizinkan atau kebijakan override                    |
| `INSUFFICIENT_LEAVE_BALANCE`                 | Hari diminta melebihi saldo tersedia              | Kurangi hari, sesuaikan saldo (izin API), atau pilih jenis cuti lain    |
| `LEAVE_OVERLAP`                              | Cuti yang ada tumpang tindih                      | Sesuaikan tanggal atau batalkan pengajuan yang tumpang tindih           |
| `OVERRIDE_FORBIDDEN`                         | Override butuh izin dan alasan                    | Berikan alasan dan gunakan aktor override berwenang                     |
| `ATTACHMENT_REQUIRED`                        | Jenis/kebijakan cuti mewajibkan lampiran          | Lampirkan dokumen pendukung dalam format yang diizinkan                 |
| `LEAVE_TYPE_INACTIVE`                        | Jenis cuti nonaktif                               | Pilih jenis cuti aktif                                                  |
| `LEAVE_TYPE_NOT_ELIGIBLE`                    | Jenis employment tidak memenuhi syarat jenis cuti | Pilih jenis cuti yang memenuhi syarat atau sesuaikan konfigurasi        |
| `DUPLICATE_LEAVE_TYPE`                       | Kode jenis cuti sudah ada                         | Gunakan kode unik                                                       |
| `DOCUMENT_TYPE_NOT_ALLOWED`                  | Jenis lampiran tidak dikonfigurasi                | Unggah jenis dokumen yang diizinkan atau konfigurasi                    |
| `RANGE_TOO_LARGE`                            | Rentang tanggal terlalu besar untuk kueri/ekspor  | Persempit tanggal from/to                                               |
| `EMPLOYMENT_INACTIVE`                        | Karyawan tidak aktif untuk kehadiran/cuti         | Verifikasi status employment                                            |
| `VALIDATION_FAILED`                          | Tanggal/status/filter tidak valid                 | Gunakan `YYYY-MM-DD`; pilih status valid dari dropdown                  |
| `REASON_REQUIRED`                            | Alasan pembatalan/keputusan/override hilang       | Masukkan alasan                                                         |
| `SELF_APPROVAL_FORBIDDEN`                    | Menyetujui pengajuan/koreksi sendiri              | Gunakan approver lain                                                   |
| `COMMENT_REQUIRED`                           | Reject/return tanpa komentar                      | Tambahkan komentar                                                      |
| `FORBIDDEN_SCOPE` / `TENANT_SCOPE_VIOLATION` | Data di luar cakupan/tenant                       | Gunakan akun perusahaan yang benar                                      |
| `CONFLICT_STATE`                             | Data tidak dalam status yang mengizinkan aksi     | Muat ulang dan cek status                                               |
| `IDEMPOTENCY_CONFLICT`                       | Payload retry berbeda                             | Muat ulang dan kirim sekali                                             |
| `INTERNAL_ERROR`                             | Kegagalan server                                  | Coba sekali lagi; catat request ID/waktu                                |
| `UNAUTHORIZED`                               | Sesi kedaluwarsa                                  | Masuk lagi                                                              |

:::

### Kode kinerja, laporan, ekspor, dan notifikasi {#hr-head-error-codes-performance}

::: table {#hr-head-errors-performance-table caption="Kode galat kinerja, laporan, ekspor, dan notifikasi"}

| Kode                                             | Arti                                                                       | Remediasi                                                              |
| ------------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `WEIGHT_CONFIG_INVALID`                          | Bobot siklus/sasaran tidak total 100                                       | Sesuaikan bobot agar jumlah 100                                        |
| `ASSESSMENT_WINDOW_CLOSED`                       | Siklus tidak terbuka untuk penilaian                                       | Tunggu siklus terbuka atau cek status siklus                           |
| `SCORE_OUT_OF_RANGE`                             | Skor bukan bilangan bulat dalam skala rating                               | Masukkan skor antara 1 dan skala rating                                |
| `CALIBRATION_NOT_ENABLED`                        | Kalibrasi dicoba saat nonaktif                                             | Aktifkan kalibrasi siklus atau gunakan agregasi saja                   |
| `VALIDATION_FAILED` (kinerja)                    | Judul/target/tanggal sasaran hilang, JSON levels rusak, target item hilang | Perbaiki field; JSON levels valid; minimal satu item punya target date |
| `SELF_APPROVAL_FORBIDDEN` (rencana pengembangan) | Aktor sama tidak dapat menyetujui rencananya                               | Gunakan approver lain                                                  |
| `CONFLICT_STATE` (kinerja)                       | Review/rencana sudah dikirim/ditutup atau transisi tidak valid             | Muat ulang; bertindak hanya pada status yang diizinkan                 |
| `FORBIDDEN_SCOPE` / `TENANT_SCOPE_VIOLATION`     | Data kinerja di luar cakupan                                               | Gunakan akun/data yang benar                                           |
| `NOT_FOUND`                                      | Siklus/review/sasaran/kerangka hilang                                      | Muat ulang daftar dan pilih data valid                                 |
| `FILTER_NOT_ALLOWED`                             | Filter laporan tidak didukung                                              | Hapus parameter kueri yang tidak didukung                              |
| `RANGE_TOO_LARGE`                                | Rentang tanggal laporan/ekspor terlalu lebar                               | Persempit rentang tanggal                                              |
| `REPORT_VIEW_CONFLICT`                           | Nama tampilan tersimpan sudah ada                                          | Pilih nama lain atau edit tampilan yang ada                            |
| `REPORT_NOT_FOUND`                               | Kunci laporan tidak dikenal                                                | Buka laporan dari katalog `/reports`                                   |
| `EXPORT_FORMAT_UNSUPPORTED`                      | Format tidak diizinkan                                                     | Pilih CSV atau HTML                                                    |
| `EXPORT_NOT_READY`                               | Unduh sebelum artefak siap                                                 | Tunggu status Ready; muat ulang `/exports`                             |
| `EXPORT_EXPIRED` / `URL_EXPIRED`                 | Artefak atau URL bertanda tangan kedaluwarsa                               | Minta ekspor baru                                                      |
| `IDEMPOTENCY_CONFLICT` (laporan)                 | Retry berbeda                                                              | Muat ulang dan kirim sekali                                            |
| `conflictState` (notifikasi)                     | Notifikasi sudah dibaca                                                    | Muat ulang kotak masuk; tidak perlu aksi                               |
| `VALIDATION_FAILED` (tampilan tersimpan)         | Nama hilang/visibilitas/filter tidak valid                                 | Perbaiki nama/visibilitas dan nilai filter                             |
| `VALIDATION_FAILED` (ekspor)                     | Kunci laporan/filter/format tidak valid                                    | Pilih laporan dari dialog dan format yang diizinkan                    |
| `RATE_LIMITED`                                   | Terlalu banyak permintaan ekspor/laporan                                   | Tunggu sebelum mencoba lagi                                            |
| `INTERNAL_ERROR`                                 | Kegagalan laporan tak terduga                                              | Coba lagi; catat filter dan waktu                                      |

:::

## Daftar kosong dan keadaan awal {#hr-head-troubleshooting-empty-states}

::: table {#hr-head-empty-states-table caption="Layar berkeadaan kosong pada data demo hasil seed dan cara mengisinya"}

| Layar                                  | Teks kosong                                         | Alasan pada data seed                                                    | Cara mengisi                                                             |
| -------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `/people`                              | _No employees found_                                | Filter/pencarian tidak cocok                                             | Hapus filter/pencarian; ada 12 karyawan seed                             |
| `/people/[id]` Timeline                | _No timeline entries_                               | Seed membuat employment awal tetapi tidak ada peristiwa tambahan         | Buat peristiwa employment (WF-02)                                        |
| `/people/[id]` Documents               | _No documents_                                      | Seed tidak membuat dokumen karyawan                                      | Unggah dokumen di tab Documents                                          |
| `/people/[id]` Onboarding              | _No onboarding tasks_                               | Belum ada tugas dibuat untuk karyawan seed                               | Tekan **Generate tasks** bila template aktif ada                         |
| `/organization` tabs                   | _No organization units / positions / master values_ | Hanya bila filter/seed tidak ada; seed punya 5 unit, 5 posisi, 18 master | Cek filter tipe master; data seed ada                                    |
| `/attendance` sites/shifts/schedules   | _No work sites / shifts / schedules_                | Seed membuat STC HQ, Day/Night shift, dan satu jadwal                    | Verifikasi perusahaan/cakupan; buat via dialog                           |
| `/attendance/days`                     | _No attendance days found._                         | Tidak ada hari terhitung di seed                                         | Karyawan absen; komputasi harian menulis hari                            |
| `/attendance/exceptions`               | _No attendance exceptions found_                    | Tidak ada keluaran job absen hilang di seed                              | Job membuat pengecualian setelah event kehadiran                         |
| `/attendance/corrections`              | _No correction requests found._                     | Tidak ada baris koreksi di seed                                          | Kirim pengajuan koreksi inline                                           |
| `/me/attendance`                       | _No attendance records yet_                         | Tidak ada absen untuk Kepala HR di seed                                  | Gunakan kartu absen atau pengajuan koreksi                               |
| `/me/attendance/corrections`           | _No correction requests yet._                       | Tidak ada di seed                                                        | Kirim koreksi                                                            |
| `/me/leave` requests                   | _No leave requests yet_                             | Tidak ada di seed                                                        | Peran/API lain dapat membuat; Kepala HR tidak punya `hris.leave.request` |
| `/me/payslips`, `/payroll/payslips`    | _No payslips yet_                                   | Belum ada periode/run/slip final di seed                                 | Payroll Officer memfinalisasi run                                        |
| `/approvals`                           | _No approvals to review_                            | Tidak ada workflow instance di seed                                      | Kirim pengajuan cuti/koreksi lalu tugaskan tugas                         |
| `/notifications`                       | _No notifications_                                  | Seed membuat template, bukan baris notifikasi                            | Picu notifikasi lewat action/job                                         |
| `/performance`                         | _No performance cycles yet_                         | Seed tidak membuat siklus                                                | Buat siklus (WF-07)                                                      |
| `/performance/my`, `/performance/team` | _No published cycles_                               | Tidak ada siklus terpublikasi di seed                                    | Publish siklus                                                           |
| `/performance/competency` tabs         | _No competency gaps / frameworks / mappings_        | Tidak ada kerangka/pemetaan di seed                                      | Buat kerangka/kompetensi/pemetaan, hitung celah                          |
| `/performance/development`             | _No development plans yet_                          | Tidak ada di seed                                                        | Buat rencana                                                             |
| `/performance/career` paths            | _No career paths yet_                               | Tidak ada di seed                                                        | Buat jalur karier                                                        |
| `/reports/[key]`                       | _No rows match these filters_                       | Hasil kosong untuk filter                                                | Hapus filter atau sesuaikan tanggal/status                               |
| `/exports`                             | _No export jobs yet_                                | Tidak ada job ekspor di seed                                             | Minta ekspor (WF-10)                                                     |
| `/admin/audit`                         | _No audit events match these filters_               | Event audit dibuat oleh mutasi; seed baru kosong                         | Lakukan mutasi atau hapus filter                                         |

:::

## Pertanyaan yang sering diajukan {#hr-head-faq}

**Mengapa dasbor tidak menampilkan total pengguna atau grafik?**  
Dasbor statistik memerlukan `hris.identity.user.read`, yang tidak dimiliki Kepala HR. Fallback pribadi menampilkan akun, peran, status, dan ringkasan keamanan. Gunakan Tenant/Platform Admin untuk statistik pengguna.

**Mengapa Hiring tidak ada di sidebar?**  
Kepala HR tidak memiliki token baca/kelola hiring; grup Hiring difilter keluar. Hanya `hris.hiring.convert` yang dimiliki, dan endpoint konversi tetap API-only untuk peran ini.

**Mengapa saya dapat melihat pengajuan cuti tetapi tidak ada tombol Request leave?**  
Membaca cuti memakai `hris.leave.read`; membuat pengajuan memerlukan `hris.leave.request`. Kepala HR memiliki izin baca/setujui/override/kebijakan/saldo tetapi tidak izin pembuatan pengajuan. `/me/leave/new` mengalihkan ke `/403`.

**Mengapa pembatalan cuti meminta alasan?**  
Membatalkan pengajuan Approved atau Completed memerlukan alasan dan memakai `hris.leave.override`. Pengajuan Pending dapat dibatalkan tanpa alasan wajib. Dialog menjelaskan persyaratannya.

**Mengapa situs/shift/nilai master tidak dapat diarsipkan?**  
Masih dipakai. `SITE_IN_USE`, `SHIFT_IN_USE`, dan `MASTER_IN_USE` melindungi referensi historis. Pindahkan atau hapus dependensi terlebih dahulu, atau biarkan catatan sesuai kebijakan.

**Mengapa laporan tidak muncul di `/reports`?**  
Hanya laporan yang izin tampilnya dimiliki yang dicantumkan. Laporan payroll dan hiring memerlukan token baca run hiring/payroll yang tidak dimiliki Kepala HR. Membuka URL langsung mengalihkan ke `/403`.

**Mengapa Export nonaktif pada laporan?**  
Laporan tidak memiliki hasil valid, `hris.report.export` tidak ada, atau laporan sensitif dan `hris.export` tidak ada. Kepala HR memiliki kedua token ekspor tetapi dialog tetap dapat nonaktif untuk filter tidak valid (`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE`).

**Mengapa saya tidak dapat membagikan tampilan tersimpan?**  
Berbagi memerlukan `hris.report.catalog.manage`, yang tidak ada di `HRIS-ROLE-003` atau `LEAVE_HR_HEAD`. Anda dapat membuat tampilan pribadi, menerapkan tampilan shared milik orang lain, dan mengedit/menghapus tampilan sendiri.

**Mengapa halaman detail persetujuan menampilkan "No pending task is assigned to you"?**  
Anda dapat membaca riwayat workflow tetapi langkah saat ini milik approver lain, atau Anda sudah memutuskannya. Hanya assignee dengan izin persetujuan yang cocok melihat formulir keputusan.

**Mengapa data kinerja tidak terlihat?**  
Database seed tidak memiliki siklus, sasaran, atau review. Buat dan publish siklus, atur sasaran, kirim penilaian, dan agregasi; layar akan terisi. Peran memiliki semua izin kinerja yang dibutuhkan.

**Mengapa `/me/profile` hanya baca atau field hilang?**  
Field layanan mandiri dikendalikan konfigurasi tenant `EMPLOYMENT.self_service_fields`. Bila tidak ada field dikonfigurasi, formulir menampilkan _No self-service fields are editable for your account right now._ Peran memiliki `hris.self.update`, tetapi konfigurasi menentukan field yang tampil.

**Mengapa harness tangkapan gagal dengan "redirected to /403"?**  
Harness sengaja menolak tangkapan yang mendarat di `/403` atau `/login`. Pilih rute dari [halaman yang dapat dijangkau](#hr-head-reachable-pages); `/403` sendiri didokumentasikan dalam teks dan tidak dapat ditangkap dengan harness.

**Mengapa pemeriksaan baseline database gagal setelah capture?**  
Harness menghapus baris sesi auth yang dibuatnya dan membandingkan setiap tabel publik. Bila ada baris berubah, ada penulisan lain selama capture atau aplikasi terhubung ke database berbeda. Hentikan job yang bermutasi, pastikan `DATABASE_URL` cocok dengan DB dev seed, dan jalankan capture ulang tanpa mengubah data seed di antara run.

**Bagaimana melaporkan cacat?**  
Catat rute, akun yang masuk (`hr.head@example.com`), versi dasar (`W9.0`), kode galat atau query string `?error=`, tangkapan langkah, dan waktu. Sertakan event audit atau request ID bila tersedia dari `/admin/audit`.

**Mengapa lencana peran berbunyi HRD / HR Admin, bukan Kepala HR?**  
Akun demo memegang dua peran: peran sistem `HRIS-ROLE-003` (nama seed `HRD / HR Admin`) dan peran tenant `LEAVE_HR_HEAD` (`Leave HR Head`). Kerangka dan dasbor menampilkan label peran aktif pertama, yaitu `HRD / HR Admin`; nama pengguna dan avatar menampilkan `HR Head` / `HH`. Himpunan izin efektif adalah gabungan 55 token dan sama dengan Admin HR.
**Apakah Kepala HR hasil seed dapat memutuskan koreksi kehadiran?**  
Ya. `hr.head@example.com` memegang `HRIS-ROLE-003` yang mencakup `hris.attendance.correction.approve` dan `hris.attendance.correction.admin`, ditambah `LEAVE_HR_HEAD` (`hris.leave.approve`). Pemeriksaan langsung mengembalikan HTTP 200 untuk `/attendance/corrections` dan `/corrections/bulk`; baris tertunda menampilkan **Review** ke `/corrections/[correctionId]/decision`. Hanya pengguna yang disiapkan terpisah dengan satu-satunya peran `LEAVE_HR_HEAD` (1 token) yang tidak dapat memutuskan koreksi; Kepala HR hasil seed dapat memutuskannya.
**Bagaimana pengajuan cuti mencapai tingkat persetujuan Kepala HR?**  
Bawaan hasil seed `LEAVE.approval_tiers` adalah `["MANAGER", "HRD"]`, sehingga definisi hasil seed memiliki langkah `manager` dan `hrd`. Tambahkan `"HR_HEAD"` melalui `POST /api/v1/config` (memerlukan `hris.config.manage`, dipegang Admin Tenant/Admin Platform, bukan Kepala HR); pengajuan cuti berikutnya menyinkronkan definisi `LEAVE_REQUEST` aktif dengan langkah `hr_head` yang menyelesaikan kode peran `LEAVE_HR_HEAD`. Kepala HR juga sudah menyelesaikan langkah `hrd` karena memegang `HRIS-ROLE-003`; persetujuan diri diblokir (`SELF_APPROVAL_FORBIDDEN`).
**Mengapa saya tidak dapat membuat delegasi sebagai Kepala HR?**  
`hris.workflow.delegate` tidak ada di himpunan 55 token, sehingga `POST/DELETE /api/v1/delegations*` mengembalikan `/403`. Kepala HR tetap dapat bertindak sebagai **delegasi**: penyetuju yang memegang izin delegasi dapat membuat delegasi aktif kepada pengguna Kepala HR; tugas terdelegasi muncul di `/approvals`, terlihat di `/approvals/[id]`, dan keputusan mencatat `delegatedFromUserId`. Beberapa tugas cuti tertunda terdelegasi yang ambigu mengembalikan `CONFLICT_STATE` (`taskId: "ambiguous"`).
**Mengapa saya tidak dapat menyetujui run payroll atau membatalkan alur kerja non-cuti?**  
Kepala HR tidak memegang `hris.payroll.run.approve`, `hris.workflow.cancel`, dan `hris.workflow.force_close`. Tugas persetujuan run payroll tidak dirender di `/approvals`; alur kerja non-cuti tidak dapat dibatalkan kecuali Kepala HR adalah pemohon. Permintaan dan alur kerja cuti tetap dapat dibatalkan dengan `hris.leave.override` (atau sebagai pemohon) dengan alasan.

## Daftar periksa pemecahan masalah {#hr-head-troubleshooting-checklist}

- **Tombol hilang** — konfirmasi izin di [matriks izin](#hr-head-permission-matrix); izin yang hilang menyembunyikan aksi, bukan galat.
- **Halaman mengalihkan ke `/403`** — konfirmasi rute ada di [halaman yang dapat dijangkau](#hr-head-reachable-pages); bila ada, pastikan data dalam cakupan `COMPANY`.
- **Galat formulir menetap** — periksa pesan field dan tabel aturan validasi; bersihkan tanggal/JSON tidak valid sebelum mengirim ulang.
- **Daftar kosong** — periksa filter dulu, lalu [tabel keadaan kosong](#hr-head-troubleshooting-empty-states); data demo sengaja tidak memiliki sebagian modul.
- **Keputusan workflow gagal** — muat ulang persetujuan/tugas; pastikan Anda assignee, workflow `IN_REVIEW`, dan komentar disediakan untuk Reject/Return.
- **Ekspor macet** — cek status `/exports`; job queued/running memerlukan worker latar; job gagal menampilkan galat terjemahan dan dapat dicoba dengan permintaan baru.
- **Capture mengubah DB** — jalankan harness dengan `DATABASE_URL` yang sama dengan aplikasi, biarkan cleanup `finally` menghapus sesi, dan periksa digest sebelum/sesudah di log.
