# Sekilas peran Karyawan {#employee-overview}

Peran Karyawan adalah peran layanan mandiri di STC HRIS. Anda dapat melihat
dan memelihara profil karyawan Anda sendiri, melakukan absensi, mengajukan
dan membatalkan cuti sendiri, membaca slip gaji sendiri, mengikuti kinerja
dan pengembangan, serta mengelola pengaturan akun sendiri. Semua yang Anda
lihat dibatasi pada catatan Anda sendiri (cakupan akses `OWN`).

::: callout {type="note" title="Akun demo hasil seed"}
Masuk dengan `employee@example.com` dan kata sandi `password`. Akun hasil seed
adalah **Software Engineer**, kode karyawan `STC-00008`, di perusahaan `STC`
(zona waktu `Asia/Jakarta`), melapor kepada `manager@example.com`.
:::

## Fakta peran {#employee-role-facts}

::: table {#employee-role-facts-table caption="Identitas peran Karyawan dan konteks hasil seed"}

| Item                    | Nilai                                                      |
| ----------------------- | ---------------------------------------------------------- |
| Kode peran              | `HRIS-ROLE-008`                                            |
| Nama peran              | Karyawan (deskripsi: self-service)                         |
| Cakupan akses bawaan    | `OWN`                                                      |
| Akun demo               | `employee@example.com` / `password`                        |
| Catatan karyawan        | `STC-00008` — Software Engineer                            |
| Perusahaan / zona waktu | `STC` / `Asia/Jakarta`                                     |
| Kepegawaian             | `FULL_TIME`, status `ACTIVE`, tanggal mulai 1 Januari 2024 |
| Manajer utama           | `manager@example.com` (Engineering Manager)                |
| Versi dasar             | `W9.0` (tercetak di header halaman)                        |

:::

## Yang dapat dan tidak dapat dilakukan peran Karyawan {#employee-can-cannot}

Anda **dapat**:

- Membuka dasbor pribadi (`/dashboard`) dan melihat kartu identitas sendiri.
- Melihat ringkasan identitas dan kepegawaian hanya-baca di `/me/profile` dan
  menyunting hanya bidang yang diaktifkan oleh `EMPLOYMENT.self_service_fields`
  (seed: `phone`, `address`, `emergencyContact`, `education`; `photo` hanya
  dibaca). Penyimpanan mencatat audit `EMPLOYEE_UPDATED`.
- Melakukan **check-in** dan **check-out** dari `/me/attendance` dengan mode
  kerja WFO (geofence kantor) atau WFH (kuota bulanan), foto absensi (wajib
  menurut seed), lokasi perangkat atau koordinat manual.
- Meninjau riwayat absensi terhitung (30 hari terakhir), kartu kuota cuti, dan
  permintaan koreksi Anda sendiri di `/me/attendance` dan
  `/me/attendance/corrections`.
- Mengajukan koreksi absensi (`MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`) dalam
  jendela koreksi 7 hari dan memantau statusnya.
- Melihat saldo dan permintaan cuti sendiri di `/me/leave`, mengajukan
  permintaan di `/me/leave/new` (termasuk lampiran untuk `SICK` lebih dari 2
  hari), dan membatalkan permintaan sendiri.
- Membaca slip gaji sendiri di `/me/payslips` dan `/payroll/payslips`; membuka
  detail slip gaji dan tampilan cetak untuk slip gaji sendiri.
- Mengirim penilaian diri dan penilaian rekan yang ditugaskan, serta membaca
  tujuan, kesenjangan kompetensi, rencana pengembangan, dan kesiapan karier
  deskriptif.
- Membaca notifikasi sendiri, menandai satu atau semua sudah dibaca, dan
  menyaring yang belum dibaca.
- Mengelola akun sendiri: profil, kata sandi, tampilan (tema, bahasa, tema
  warna), dan autentikasi dua faktor (TOTP + kode cadangan).
- Membuka halaman administrasi kehadiran dalam mode **hanya-baca**
  (`/attendance`, `/attendance/days`, `/attendance/corrections`,
  `/attendance/exceptions`) karena `hris.attendance.read` diberikan; semua
  kontrol pengelolaan disembunyikan dan setiap daftar dibatasi pada cakupan
  `OWN` Anda.

Anda **tidak dapat**:

- Membuka direktori karyawan, catatan karyawan lain, organisasi, persetujuan,
  administrasi penggajian, rekrutmen, laporan, ekspor, atau layar Administrasi
  apa pun — rute tersebut menampilkan **403 Akses ditolak**.
- Melihat kehadiran, cuti, slip gaji, profil, linimasa, atau dokumen karyawan
  lain. Tautan langsung ke catatan karyawan lain mengembalikan `/403`; slip
  gaji yang tidak ada menampilkan halaman 404.
- Mengelola situs, shift, jadwal, jenis cuti, pengguna, peran, cakupan, log
  audit, laporan, atau ekspor (tidak ada token kelola/setujui/ekspor).
- Menyetujui atau memutus cuti, koreksi absensi, atau penilaian kinerja Anda
  sendiri (`SELF_APPROVAL_FORBIDDEN`); persetujuan milik manajer, HRD, dan HR
  Head. Anda tidak dapat membatalkan cuti yang sudah ditolak atau dibatalkan.
- Mengunggah dokumen ke perpustakaan dokumen HR (`hris.document.upload` tidak
  diberikan); Anda hanya dapat mengunggah lampiran cuti melalui alur
  permintaan cuti dan foto absensi melalui alur punch.
- Mengunduh dokumen slip gaji dari halaman detail (`hris.document.read` tidak
  diberikan, sehingga tombol **Unduh dokumen** disembunyikan).
- Melihat data gaji karyawan lain, menyunting bidang statutori/bank/HR pada
  profil, atau melihat tab linimasa/dokumen organisasi (guard halaman
  `/people/[id]` memerlukan `hris.employee.read`).
- Mengelola jalur karier, kerangka/pemetaan kompetensi, siklus kinerja,
  tinjauan tim, atau menghitung kesenjangan kompetensi.

## Matriks izin {#employee-permission-matrix}

Peran ini memberikan **12** token izin. Setiap guard halaman dan server action
memeriksa ulang token ini di dekat data; sidebar menggunakan token yang sama.

::: table {#employee-permission-table caption="Token izin yang diberikan kepada HRIS-ROLE-008 dan penerapannya"}

| Token                              | Yang diizinkan                                           | Layar dan tindakan yang dijaga                                                                                                         |
| ---------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `hris.self.read`                   | Membaca ringkasan identitas sendiri                      | `/me/profile`; navigasi Slip gaji saya                                                                                                 |
| `hris.self.update`                 | Menyunting bidang layanan mandiri yang diizinkan         | `updateSelfProfileAction`                                                                                                              |
| `hris.timeline.read`               | Membaca linimasa kepegawaian sendiri                     | Kueri linimasa; `/people/[id]?tab=timeline` tetap butuh `hris.employee.read` sehingga tidak ada rute UI karyawan                       |
| `hris.attendance.read`             | Membaca absensi sendiri dan tampilan admin kehadiran     | `/me/attendance`, `/me/attendance/corrections`, `/attendance`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions` |
| `hris.leave.read`                  | Membaca saldo dan permintaan cuti sendiri                | `/me/leave`; bagian kuota cuti di `/me/attendance`                                                                                     |
| `hris.leave.request`               | Mengajukan/membatalkan cuti sendiri, mengunggah lampiran | `/me/leave/new`, `submitLeaveAction`, `cancelLeaveAction`, `POST /api/v1/leave/attachments`                                            |
| `hris.performance.cycle.read`      | Membaca siklus kinerja terbit, tujuan/tinjauan sendiri   | `/performance/my`, `/performance/career`, pemilih siklus                                                                               |
| `hris.performance.assessment.self` | Mengirim penilaian diri sendiri                          | Tab penilaian diri dan `submitSelfAssessmentAction`                                                                                    |
| `hris.performance.assessment.peer` | Mengirim penilaian rekan yang ditugaskan                 | Tab tinjauan rekan dan `submitPeerAssessmentAction`                                                                                    |
| `hris.competency.gap.read`         | Membaca kesenjangan kompetensi sendiri                   | `/performance/competency` (tab Hasil kesenjangan)                                                                                      |
| `hris.developmentplan.manage`      | Membuat dan mengelola rencana pengembangan sendiri       | `/performance/development`, tindakan buat/ubah/kirim/tutup                                                                             |
| `hris.payroll.payslip.read`        | Membaca slip gaji sendiri dan tampilan cetak             | `/me/payslips`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                                        |

:::

## Peta navigasi {#employee-nav-map}

Sidebar hanya menampilkan grup yang memiliki setidaknya satu izin. Sidebar
Karyawan berisi **16** item dalam 6 grup ditambah grup Pengaturan.

::: table {#employee-nav-table caption="Navigasi sidebar yang terlihat untuk peran Karyawan"}

| Grup        | Item           | Tautan                     | Token yang diperlukan                                      |
| ----------- | -------------- | -------------------------- | ---------------------------------------------------------- |
| Home        | Dasbor         | `/dashboard`               | sesi saja                                                  |
| People      | Kehadiran      | `/attendance`              | `hris.attendance.read`                                     |
| Me          | Profil saya    | `/me/profile`              | `hris.self.read`                                           |
| Me          | Kehadiran saya | `/me/attendance`           | `hris.attendance.read` atau `hris.self.read`               |
| Me          | Cuti saya      | `/me/leave`                | `hris.leave.read`                                          |
| Me          | Slip gaji saya | `/me/payslips`             | `hris.self.read` **dan** `hris.payroll.payslip.read`       |
| Work        | Notifikasi     | `/notifications`           | sesi saja                                                  |
| Payroll     | Slip gaji      | `/payroll/payslips`        | `hris.payroll.payslip.read`                                |
| Performance | Kinerja saya   | `/performance/my`          | `hris.performance.cycle.read`                              |
| Performance | Kompetensi     | `/performance/competency`  | `hris.competency.gap.read` (atau kelola kerangka/pemetaan) |
| Performance | Pengembangan   | `/performance/development` | `hris.developmentplan.manage`                              |
| Performance | Karier         | `/performance/career`      | `hris.performance.cycle.read` (atau kelola jalur karier)   |
| Settings    | Profil         | `/settings/profile`        | sesi saja                                                  |
| Settings    | Kata sandi     | `/settings/password`       | sesi saja                                                  |
| Settings    | Tampilan       | `/settings/appearance`     | sesi saja                                                  |
| Settings    | Keamanan       | `/settings/security`       | sesi saja                                                  |

:::

Halaman yang ada tetapi **tidak** di sidebar tetap dapat dijangkau dengan token
atau guard yang tepat: `/me/attendance/corrections`, `/me/leave/new`,
`/payroll/payslips/[id]`, `/payslips/[id]`, `/attendance/corrections`,
`/attendance/days`, `/attendance/exceptions`, `/settings` (mengalihkan ke
`/settings/profile`) dan `/403`. Daftar rute lengkap ada di
[Halaman, layar, dan tindakan](#employee-pages).

## Cakupan hanya-diri dan perilaku 403 {#employee-scope-403}

Izin menentukan **apa** yang boleh Anda lakukan; cakupan akses `OWN`
menentukan **catatan mana** yang boleh Anda sentuh. Cakupan memetakan catatan
karyawan Anda dari email pengguna yang masuk dan membatasi setiap kueri daftar
serta pemeriksaan detail pada id karyawan tersebut.

- Setiap daftar yang dapat dijangkau (hari absensi, koreksi, pengecualian,
  permintaan cuti, slip gaji, tujuan/tinjauan/rencana kinerja, kesiapan karier,
  kesenjangan kompetensi, notifikasi) difilter untuk catatan karyawan atau
  pengguna Anda sendiri.
- Meminta id karyawan lain (misalnya `/people/<id-lain>`,
  `/payroll/payslips/<id-lain>`, `/payslips/<id-lain>`) ditolak dengan
  `FORBIDDEN_SCOPE`, yang dipetakan halaman ke `/403`.
- Meminta id catatan yang tidak ada menampilkan halaman 404 pada rute slip
  gaji dan `/403` pada rute detail ber-cakupan.
- Bidang pribadi yang disamarkan (NIK, NPWP, nomor BPJS, nama/nomor/rekening
  bank) disamarkan di ringkasan profil; halaman menampilkan peringatan
  **Beberapa bidang disamarkan untuk peran Anda**.
- Jika akun Anda tidak tertaut ke catatan karyawan, halaman layanan mandiri
  menampilkan keadaan kosong **Tidak ada catatan karyawan tertaut** alih-alih
  kesalahan.

## Serah terima lintas modul {#employee-handoffs}

::: table {#employee-handoffs-table caption="Serah terima tindakan Karyawan ke peran dan modul lain"}

| Tindakan Karyawan             | Serah terima                                                     | Tujuan / hasil                                                                                                                                                                               |
| ----------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mengajukan cuti               | Workflow `LEAVE_REQUEST` dimulai dengan tingkat manajer lalu HRD | Tugas `/approvals` untuk `manager@example.com` dan HRD; templat `leave.submitted`, `leave.approved`, `leave.rejected`; hari yang disetujui diproyeksikan ke kalender absensi sebagai `LEAVE` |
| Membatalkan cuti              | Instans workflow dibatalkan; reservasi dilepas                   | Audit `LEAVE_CANCELLED`; permintaan `APPROVED` memerlukan alasan; proyeksi absensi dihapus                                                                                                   |
| Punch check-in/out            | Hari absensi dihitung ulang dari event                           | Audit `ATTENDANCE_CHECKED_IN` / `ATTENDANCE_CHECKED_OUT`; job missing-punch mengirim `attendance.correction_required` ke Anda dan manajer utama                                              |
| Mengajukan koreksi absensi    | Workflow `ATTENDANCE_CORRECTION`                                 | Antrean persetujuan; persetujuan membuat event absensi terkoreksi dan menghitung ulang hari; audit `ATTENDANCE_CORRECTION_REQUESTED` / `ATTENDANCE_CORRECTED`                                |
| Memperbarui profil mandiri    | Data induk HR yang dibaca HR Admin, Payroll, dan Manajer         | Audit `EMPLOYEE_UPDATED`; bidang yang disamarkan tetap milik HR                                                                                                                              |
| Melihat slip gaji             | Modul penggajian yang dibaca Payroll Officer / Finance           | Audit `PAYSLIP_ACCESSED`; slip gaji dihasilkan oleh run penggajian yang difinalkan                                                                                                           |
| Mengirim penilaian diri       | Agregasi siklus kinerja                                          | Audit `SELF_ASSESSMENT_SUBMITTED`; saat diri, manajer, dan rekan yang ditugaskan lengkap, tinjauan diagregasi otomatis untuk kalibrasi HRD                                                   |
| Mengirim rencana pengembangan | Workflow `DEVELOPMENT_PLAN`                                      | Persetujuan manajer; templat `development.plan.submitted` / `.approved` / `.closed`; audit `DEVELOPMENT_PLAN_SUBMITTED`                                                                      |
| Mengaktifkan dua faktor       | Keamanan akun Better Auth                                        | Rahasia TOTP + 10 kode cadangan sekali pakai; masuk berikutnya menantang di `/two-factor`                                                                                                    |

:::

## Peristiwa audit dan notifikasi {#employee-audit-overview}

::: table {#employee-audit-table caption="Peristiwa audit dan templat notifikasi yang dapat Anda picu"}

| Area                 | Tindakan audit                                       | Templat notifikasi                                              | Penerima                               |
| -------------------- | ---------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------- |
| Punch                | `ATTENDANCE_CHECKED_IN`, `ATTENDANCE_CHECKED_OUT`    | —                                                               | —                                      |
| Foto absensi         | `DOCUMENT_UPLOADED`                                  | —                                                               | —                                      |
| Kirim koreksi        | `ATTENDANCE_CORRECTION_REQUESTED`                    | — (job missing-punch mengirim `attendance.correction_required`) | Anda + manajer utama saat punch hilang |
| Kirim cuti           | `LEAVE_REQUESTED`                                    | `leave.submitted`                                               | Anda + penyetuju langkah pertama       |
| Keputusan cuti       | `LEAVE_APPROVED`, `LEAVE_REJECTED`, `LEAVE_RETURNED` | `leave.approved`, `leave.rejected`                              | Anda                                   |
| Batal cuti           | `LEAVE_CANCELLED`                                    | —                                                               | —                                      |
| Profil mandiri       | `EMPLOYEE_UPDATED`                                   | —                                                               | —                                      |
| Lihat slip gaji      | `PAYSLIP_ACCESSED`                                   | `payroll.payslip_available` (saat finalisasi)                   | Anda                                   |
| Penilaian diri/rekan | `SELF_ASSESSMENT_SUBMITTED`, `REVIEW_360_SUBMITTED`  | `performance.cycle.published` (saat HRD menerbitkan)            | Anda                                   |
| Rencana pengembangan | `DEVELOPMENT_PLAN_CREATED/UPDATED/SUBMITTED/CLOSED`  | `development.plan.submitted/closed/approved`                    | Anda + manajer utama                   |

:::

## Panduan membaca {#employee-reading-guide}

1. [Halaman, layar, dan tindakan](#employee-pages) — matriks cakupan, setiap
   rute dan layar bidang demi bidang, keadaan dan validasi.
2. [Alur kerja Karyawan](#employee-workflows) — tugas harian langkah demi
   langkah (punch, koreksi, cuti, slip gaji, profil, pengaturan, kinerja).
3. [Pemecahan masalah dan referensi kesalahan](#employee-troubleshooting) —
   kode kesalahan, perbaikan, dan FAQ.
4. [Glosarium Karyawan](#employee-glossary) dan
   [Glosarium](#glossary) bersama.
5. [Indeks](#employee-index) — rute, token, tindakan, dan kode kesalahan.

Bab bersama: [Masuk ke aplikasi](#login),
[Navigasi dan model izin](#navigation-and-permissions),
[Kesalahan umum](#common-errors) dan
[Konvensi tangkapan layar dan anotasi](#screenshot-conventions).

::: figure {#fig-employee-dashboard-id src="shot:employee/id/desktop/dashboard" alt="Dasbor Karyawan menampilkan kartu profil pribadi dengan Software Engineer, lencana peran Employee, status Active, dan tiga kartu statistik peran, status, dan keamanan" caption="Dasbor Karyawan adalah tampilan pribadi karena peran ini tidak memiliki izin administrasi pengguna"}

:::
