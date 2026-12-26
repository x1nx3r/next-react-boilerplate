# Halaman, layar, dan tindakan {#employee-pages}

Bab ini mencantumkan setiap halaman dan server action yang dapat dijangkau
peran Karyawan, lalu mendokumentasikan setiap layar bidang demi bidang.
Inventaris berasal dari `node scripts/manual/coverage.mjs --role employee`
ditambah audit rute runtime terhadap akun demo hasil seed.

## Ringkasan cakupan {#employee-coverage-summary}

Laporan cakupan statis untuk `HRIS-ROLE-008` melaporkan:

::: table {#employee-coverage-counts caption="Ringkasan cakupan yang dilaporkan CLI cakupan"}

| Ukuran                                                   | Nilai                                       |
| -------------------------------------------------------- | ------------------------------------------- |
| Token izin yang diberikan                                | 12                                          |
| Item navigasi yang dapat dijangkau                       | 16                                          |
| Halaman yang dapat dijangkau                             | 23 (7 melalui guard langsung, tidak di nav) |
| Server action yang dapat dijangkau (cocok token statis)  | 7 dari 102                                  |
| Token tidak dikenal di navigasi / guard halaman / action | tidak ada                                   |
| Kode peran / akun demo hilang di seed                    | tidak ada                                   |
| Item nav tanpa rute halaman                              | tidak ada                                   |

:::

Bagian **celah** CLI adalah kebisingan analisis statis untuk slice ini:

- _Halaman aplikasi tanpa token izin_: `/approvals`,
  `/me/attendance/corrections`, `/notifications`, `/settings`,
  `/settings/appearance`, `/settings/password`, `/settings/profile`,
  `/settings/security`. Halaman ini mengandalkan `requireActor()` / sesi plus
  kueri cakupan sendiri; `/approvals` mengalihkan ke `/403` karena halaman
  memerlukan token persetujuan. Hanya `/notifications`, `/settings/**`, dan
  `/me/attendance/corrections` yang dapat dijangkau Karyawan.
- _Server action tanpa pemeriksaan izin_: 16 action yang tercantum adalah
  `createCorrectionAction`, `cancelLeaveAction`, `confirmPasswordAction`,
  `moveApplicationStageAction`, `setLocale`, `endMyImpersonationAction`,
  `updateSelfProfileAction`, `completeOnboardingTaskAction`,
  `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`,
  `assignPeerReviewersAction`, `computeGapsAction`,
  `createExportDownloadTokenAction`, `updateProfileAction`,
  `markNotificationReadAction`, `markAllNotificationsReadAction`. Action yang
  benar-benar dapat dipanggil Karyawan tercantum di
  [Tindakan yang dapat dijangkau saat runtime](#employee-runtime-actions):
  action akun sendiri (`createCorrectionAction`, `cancelLeaveAction`,
  `updateSelfProfileAction`, `updateProfileAction`,
  `markNotificationReadAction`, `markAllNotificationsReadAction`) dan action
  sesi (`setLocale`, `confirmPasswordAction`). Delapan lainnya memerlukan izin
  atau konteks yang tidak dimiliki Karyawan —
  `moveApplicationStageAction` (hiring application manage),
  `endMyImpersonationAction` (hanya saat impersonasi aktif),
  `complete/waive/generateOnboardingTasksAction` (rute onboarding HR),
  `assignPeerReviewersAction` / `computeGapsAction` (cycle/manager/kompetensi
  manage), `createExportDownloadTokenAction` (report export) — dan tidak ada
  layar Karyawan yang menampilkannya.
- _Halaman yang dapat dijangkau tidak tertaut dari navigasi_:
  `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`,
  `/me/leave/new`, `/payroll/payslips/[id]`, `/payslips/[id]`,
  `/performance/team`. Halaman kehadiran tertaut dari tombol header
  `/attendance`; `/me/attendance/corrections` tertaut dari `/me/attendance`;
  `/me/leave/new` tertaut dari `/me/leave`; `/performance/team` mengalihkan ke
  `/403` saat runtime untuk Karyawan (lihat di bawah).

::: callout {type="note" title="Statis vs keterjangkauan runtime"}
`coverage.mjs` mengambil token izin pertama di berkas halaman sebagai guard.
`/performance` dan `/performance/team` karena itu tampak dapat dijangkau
secara statis karena menyebut `hris.performance.cycle.read`, tetapi guard-nya
juga memerlukan `hris.performance.cycle.manage`/`calibrate` atau
`hris.performance.assessment.manager`/`goal.manage`. Audit runtime dengan
`employee@example.com` memastikan keduanya menampilkan **403 Akses ditolak**.
:::

## Halaman yang dapat dijangkau {#employee-pages-table}

::: table {#employee-pages-inventory caption="Setiap rute yang dapat dijangkau peran Karyawan (terverifikasi runtime)"}

| Rute                         | Guard / gerbang                                                                             | Akses               | Layar                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------- |
| `/dashboard`                 | sesi                                                                                        | nav                 | Tampilan dasbor pribadi                        |
| `/me/profile`                | `hris.self.read` (+`hris.self.update` untuk menyunting)                                     | nav                 | Ringkasan identitas + formulir layanan mandiri |
| `/me/attendance`             | sesi + konteks sendiri; riwayat perlu `hris.attendance.read`, kuota perlu `hris.leave.read` | nav                 | Kartu punch, riwayat, kuota                    |
| `/me/attendance/corrections` | sesi + konteks sendiri (tanpa token izin di halaman)                                        | tautan              | Formulir koreksi + daftar koreksi sendiri      |
| `/me/leave`                  | `hris.leave.read` (`hris.leave.request` untuk aksi)                                         | nav                 | Saldo cuti + permintaan sendiri                |
| `/me/leave/new`              | `hris.leave.request`                                                                        | tautan              | Formulir permintaan cuti                       |
| `/me/payslips`               | `hris.payroll.payslip.read` **dan** `hris.self.read`                                        | nav                 | Tabel slip gaji sendiri                        |
| `/payroll/payslips`          | `hris.payroll.payslip.read`                                                                 | nav                 | Tabel slip gaji dalam cakupan sendiri          |
| `/payroll/payslips/[id]`     | `hris.payroll.payslip.read` + cakupan sendiri                                               | tautan tabel        | Detail slip gaji                               |
| `/payslips/[id]`             | `hris.payroll.payslip.read` + cakupan sendiri                                               | tautan tabel/detail | Slip gaji cetak                                |
| `/notifications`             | sesi (pengguna sendiri saja)                                                                | nav + lonceng       | Daftar notifikasi                              |
| `/performance/my`            | `hris.performance.cycle.read`                                                               | nav                 | Tujuan, penilaian diri, rekan, hasil           |
| `/performance/competency`    | `hris.competency.gap.read`                                                                  | nav                 | Tab hasil kesenjangan                          |
| `/performance/development`   | `hris.developmentplan.manage`                                                               | nav                 | Rencana pengembangan sendiri                   |
| `/performance/career`        | `hris.performance.cycle.read`                                                               | nav                 | Kesiapan promosi deskriptif                    |
| `/settings`                  | sesi                                                                                        | —                   | Mengalihkan ke `/settings/profile`             |
| `/settings/profile`          | sesi                                                                                        | nav                 | Formulir profil akun                           |
| `/settings/password`         | sesi                                                                                        | nav                 | Ubah kata sandi                                |
| `/settings/appearance`       | sesi                                                                                        | nav                 | Tema, bahasa, tema warna                       |
| `/settings/security`         | sesi                                                                                        | nav                 | Autentikasi dua faktor                         |
| `/attendance`                | `hris.attendance.read`                                                                      | nav                 | Situs/shift/jadwal hanya-baca                  |
| `/attendance/days`           | `hris.attendance.read`                                                                      | tautan              | Hari kehadiran hanya-baca                      |
| `/attendance/corrections`    | `hris.attendance.read`                                                                      | tautan              | Formulir koreksi + daftar ber-cakupan          |
| `/attendance/exceptions`     | `hris.attendance.read`                                                                      | tautan              | Pengecualian hanya-baca                        |
| `/403`                       | tidak ada                                                                                   | tujuan pengalihan   | Halaman akses ditolak                          |

:::

Rute publik dan autentikasi yang dapat diakses browser tanpa sesi atau dengan
sesi berlaku lintas peran: `/login`, `/forgot-password`, `/reset-password`,
`/verify-email`, `/two-factor` (tantangan saat 2FA aktif) dan
`/confirm-password` (konfirmasi kata sandi terbaru). Lihat
[Masuk ke aplikasi](#login).

## Tindakan yang dapat dijangkau {#employee-actions-table}

### Server action yang cocok token statis {#employee-static-actions}

::: table {#employee-static-actions-table caption="Server action yang dilaporkan CLI cakupan untuk Karyawan"}

| Action                        | Berkas                              | Izin yang dipegang                 | Dipicu dari                 |
| ----------------------------- | ----------------------------------- | ---------------------------------- | --------------------------- |
| `submitLeaveAction`           | `src/lib/attendance/me-actions.ts`  | `hris.leave.request`               | Formulir `/me/leave/new`    |
| `submitSelfAssessmentAction`  | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.self` | Dialog penilaian diri       |
| `submitPeerAssessmentAction`  | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.peer` | Dialog tinjauan rekan       |
| `createDevelopmentPlanAction` | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`      | Dialog rencana pengembangan |
| `updateDevelopmentPlanAction` | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`      | Ubah rencana draf           |
| `submitDevelopmentPlanAction` | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`      | Kirim rencana draf          |
| `closeDevelopmentPlanAction`  | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`      | Tutup rencana aktif/selesai |

:::

### Action dan endpoint cakupan-sendiri yang dapat dijangkau saat runtime {#employee-runtime-actions}

Beberapa action sengaja tidak memiliki token izin di pembungkus action karena
action menyelesaikan catatan aktor sendiri dan menegakkan cakupan `OWN` di
fungsi domain (`authActionClient`). Action tersebut dapat dijangkau Karyawan:

::: table {#employee-own-actions-table caption="Action dan endpoint cakupan-sendiri yang dapat dipanggil Karyawan"}

| Action / endpoint                         | Berkas                                          | Penegakan cakupan / izin                                                                                                                                                         |
| ----------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createCorrectionAction`                  | `src/lib/attendance/me-actions.ts`              | Aktor yang masuk; memulai workflow `ATTENDANCE_CORRECTION` untuk karyawan sendiri                                                                                                |
| `cancelLeaveAction`                       | `src/lib/attendance/me-actions.ts`              | Pemohon sendiri + `hris.leave.request`; `REASON_REQUIRED` saat sudah disetujui                                                                                                   |
| `updateSelfProfileAction`                 | `src/lib/people/ui-actions.ts`                  | `hris.self.update`; daftar putih `EMPLOYMENT.self_service_fields`; selain itu `FIELD_RESTRICTED`                                                                                 |
| `updateProfileAction`                     | `src/lib/settings/actions.ts`                   | Akun yang masuk saja (`authActionClient`); memperbarui nama/email/telepon/jabatan User sendiri; `errors.emailInUse`; ubah email mereset verifikasi dan mengirim email verifikasi |
| `markNotificationReadAction`              | `src/app/(app)/notifications/actions.ts`        | Baris notifikasi sendiri saja (`NOT_FOUND` selain itu)                                                                                                                           |
| `markAllNotificationsReadAction`          | `src/app/(app)/notifications/actions.ts`        | Notifikasi `SENT` milik sendiri saja                                                                                                                                             |
| `setLocale`                               | `src/lib/i18n/locale-actions.ts`                | Sesi apa pun; mengatur cookie `locale`                                                                                                                                           |
| `confirmPasswordAction`                   | `src/lib/auth/confirm-password-actions.ts`      | Sesi apa pun; konfirmasi kata sandi terbaru                                                                                                                                      |
| `POST /api/v1/attendance/check-in`        | `src/app/api/v1/attendance/check-in/route.ts`   | Karyawan sendiri, `Idempotency-Key`, kepegawaian aktif, aturan geofence/WFH/foto                                                                                                 |
| `POST /api/v1/attendance/check-out`       | `src/app/api/v1/attendance/check-out/route.ts`  | Sama dengan check-in ditambah syarat check-in terbuka                                                                                                                            |
| `POST /api/v1/leave/attachments`          | `src/app/api/v1/leave/attachments/route.ts`     | `hris.leave.request`; maks 10 MB; tipe MIME diizinkan                                                                                                                            |
| `submitCorrection` (server action inline) | `src/app/(app)/attendance/corrections/page.tsx` | Aktor yang masuk; karyawan sendiri melalui `createCorrection`                                                                                                                    |

:::

## Dasbor {#employee-screen-dashboard}

Halaman Dasbor memeriksa `hris.identity.user.read`. Karyawan tidak memiliki
token itu, sehingga halaman menampilkan **tampilan pribadi** alih-alih dasbor
statistik pengguna.

::: table {#employee-dashboard-fields caption="Bidang tampilan pribadi dasbor"}

| Wilayah         | Konten                                                                             | Catatan                                               |
| --------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Header          | **Dashboard** / "A quick view of your team and access." + tombol **Profile**       | Tombol menuju `/settings/profile`                     |
| Kartu profil    | Avatar inisial, nama, email, lencana peran (`Employee`), lencana status (`Active`) | Hasil seed: Software Engineer, `employee@example.com` |
| Detail profil   | Jabatan (`Software Engineer`), telepon (`—` bila kosong)                           | Dari catatan pengguna                                 |
| Kartu statistik | Peran, Status, Keamanan (`Disabled` hingga 2FA aktif)                              | Keamanan mencerminkan `twoFactorEnabled`              |
| Tautan cepat    | **Profile**, **Password**, **Security**                                            | Menuju halaman pengaturan                             |

:::

Keadaan: tidak ada keadaan kosong. Tampilan ini tidak pernah menampilkan
jumlah pengguna atau karyawan lain. Lihat [Masuk ke aplikasi](#login) untuk
proses masuk dan [gambar dasbor](#fig-employee-dashboard-id).

::: figure {#fig-employee-dashboard-mobile-id src="assets/id/mobile/dashboard.webp" alt="Dasbor Karyawan versi seluler dengan kartu profil pribadi, lencana peran dan status serta kartu statistik bertumpuk" caption="Dasbor pribadi yang sama pada viewport seluler 390x844"}

:::

## Profil saya {#employee-screen-profile}

`/me/profile` memerlukan `hris.self.read`. Ringkasan hanya-baca dimuat dari
catatan karyawan Anda sendiri; formulir yang dapat disunting muncul hanya bila
`hris.self.update` dipegang.

::: table {#employee-profile-summary-fields caption="Profil saya — ringkasan identitas dan kepegawaian hanya-baca"}

| Bidang            | Nilai hasil seed               | Sumber                      |
| ----------------- | ------------------------------ | --------------------------- |
| Nama legal        | Software Engineer              | `Person.legalName`          |
| Kode karyawan     | `STC-00008`                    | `Employee.employeeCode`     |
| Status            | Active                         | `Employee.status`           |
| Unit organisasi   | Engineering                    | `Employment.orgUnit`        |
| Posisi            | Software Engineer              | `Employment.position`       |
| Jenis kepegawaian | Full Time                      | `Employment.employmentType` |
| Jenis kelamin     | —                              | `Person.gender`             |
| Tanggal mulai     | 1 Januari 2024 (format locale) | `Employment.startDate`      |
| Tanggal selesai   | —                              | `Employment.endDate`        |

:::

### Bidang yang disamarkan {#employee-profile-masked}

Halaman menampilkan peringatan **Beberapa bidang disamarkan untuk peran Anda:
…** yang mencantumkan bidang tersamar: NIK, NPWP, nomor BPJS Kesehatan, nomor
BPJS Ketenagakerjaan, nama bank, nomor rekening bank, pemilik rekening bank.
Bidang tersamar ditampilkan sebagai placeholder `••••` dan tidak dapat
disunting.

### Bidang layanan mandiri yang dapat disunting {#employee-profile-editable}

Bidang yang dapat disunting berasal dari `EMPLOYMENT.self_service_fields`.
Nilai seed adalah `["phone", "address", "emergencyContact", "education", "photo"]`.
`SELF_PROFILE_SUPPORTED_FIELDS` hanya merender bidang yang ada di konfigurasi;
`personalEmail`, `preferredName`, dan `maritalStatus` disembunyikan pada
konfigurasi seed.

::: table {#employee-profile-edit-fields caption="Bidang layanan mandiri yang dapat disunting dan validasinya"}

| Grup bidang    | Input                                                                | Validasi / perilaku                                          |
| -------------- | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| Foto           | Input hanya-baca menampilkan **Photo available** / **Photo missing** | Petunjuk: "Photos are managed by HR and are read-only here." |
| Telepon        | `phone` (tel)                                                        | Teks opsional, maks 40; disimpan null bila kosong            |
| Alamat         | `addressLine`, `addressCity`, `addressProvince`, `addressPostalCode` | Teks opsional; maks 200/120/120/20                           |
| Kontak darurat | `emergencyName`, `emergencyPhone`                                    | Teks opsional; maks 160/40                                   |
| Pendidikan     | `educationSchool`, `educationLevel`, `educationYear`                 | Teks opsional; maks 200/120/20                               |
| Simpan         | Tombol **Save changes** (spinner saat menyimpan)                     | Toast "Profile updated."; peringatan formulir saat gagal     |

:::

Keadaan dan kesalahan: peringatan **No editable fields** bila daftar putih
konfigurasi tidak menghasilkan input yang dapat disunting; **You can view your
profile, but your role does not allow self-service edits** bila
`hris.self.update` tidak ada; **No employee record linked** bila akun tidak
memiliki catatan karyawan; bidang di luar daftar mengembalikan
`FIELD_RESTRICTED`; kegagalan validasi menampilkan kesalahan bidang
terjemahan. Penyimpanan menulis diff audit `EMPLOYEE_UPDATED`.

::: figure {#fig-employee-profile-desktop-id src="assets/id/desktop/me-profile.webp" alt="Halaman Profil saya menampilkan peringatan bidang tersamar, ringkasan identitas dan kepegawaian hanya-baca serta kartu detail yang dapat disunting untuk telepon, alamat, kontak darurat dan pendidikan" caption="Profil saya menggabungkan ringkasan HR hanya-baca dengan formulir layanan mandiri berdaftar putih"}

:::

## Kehadiran saya {#employee-screen-attendance}

`/me/attendance` adalah layar punch layanan mandiri. Halaman menyelesaikan
konteks karyawan Anda sendiri (zona waktu perusahaan/situs, tanggal hari ini)
lalu merender kartu punch, riwayat kehadiran (bila `hris.attendance.read`), dan
kartu kuota cuti (bila `hris.leave.read`).

### Bidang kartu punch {#employee-punch-fields}

::: table {#employee-punch-fields-table caption="Bidang kartu punch dan aturannya di /me/attendance"}

| Bidang / wilayah  | Kontrol                                                | Perilaku                                                                                                                                                                                            |
| ----------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header hari ini   | Teks + lencana status                                  | `YYYY-MM-DD · Asia/Jakarta`; lencana `Not punched`, `Pending` (event ada, hari belum dihitung) atau status hari terhitung (`Present`, `Late`, `Absent`, `Leave`, `Holiday`, `Exception`, `Pending`) |
| Strip ringkasan   | Check-in, Check-out, Worked, Late                      | Waktu diformat dalam zona waktu situs/perusahaan; menit ditampilkan `{count} min`                                                                                                                   |
| Mode kerja        | Select: **At office (WFO)** / **Work from home (WFH)** | Opsi WFH dinonaktifkan bila `ATTENDANCE.wfh_enabled` false (seed `true`)                                                                                                                            |
| Foto absensi      | Input file (`image/jpeg,image/png`, `capture="user"`)  | Tampil bila `ATTENDANCE.photo_required` true (seed `true`); wajib sebelum punch; petunjuk "A photo is required for this punch."                                                                     |
| Lintang / Bujur   | Input teks (`inputMode=decimal`), WFO saja             | Override manual opsional; kosong memakai geolokasi browser. Klien memvalidasi lintang -90..90 bujur -180..180 (`coordinatesError`)                                                                  |
| Tombol Check-in   | Tombol utama                                           | Nonaktif saat pending atau check-in terbuka ada; memanggil `POST /api/v1/attendance/check-in`                                                                                                       |
| Tombol Check-out  | Tombol outline                                         | Nonaktif saat pending atau tanpa check-in terbuka; memanggil `POST /api/v1/attendance/check-out`                                                                                                    |
| Tombol pintasan   | **Correction requests**, **My leave**                  | Menuju `/me/attendance/corrections` dan `/me/leave`                                                                                                                                                 |
| Riwayat kehadiran | Daftar 30 hari terhitung terakhir                      | Tiap baris: tanggal kerja, lencana status hari, check-in, check-out, menit kerja; keadaan kosong "No attendance records yet"                                                                        |
| Kuota cuti        | Kartu per saldo cuti                                   | Nama jenis cuti, tahun periode, Available/Entitlement/Used/Pending; keadaan kosong "No leave balances available."                                                                                   |

:::

### Aturan punch {#employee-punch-rules}

- **Zona waktu**: diselesaikan sebagai zona waktu situs → perusahaan → bawaan
  tenant → `Asia/Jakarta`. Punch diatribusikan ke tanggal kerja di zona waktu
  itu; shift lewat tengah malam (`crossesMidnight`) mengatribusikan punch pagi
  awal ke tanggal kerja sebelumnya bila menit lokal ≤ akhir shift. Kartu
  menampilkan `today` dan zona waktu yang diselesaikan di samping judul Today.
- **Geofence WFO**: situs harus memiliki lintang dan bujur (seed `STC HQ`,
  `-6.3047, 107.3`, radius `150 m`). Jarak yang diizinkan adalah
  `radiusM + accuracyM` (akurasi perangkat memperlebar radius). Geofence tidak
  ada → `GEOFENCE_NOT_CONFIGURED`; di luar radius → `OUTSIDE_GEOFENCE`.
- **Kuota WFH**: `ATTENDANCE.wfh_enabled` harus `true`; hari WFH berbeda dalam
  bulan yang sama dihitung dari event WFH valid pada bulan tanggal kerja,
  tidak termasuk tanggal kerja saat ini. Kuota adalah
  `ATTENDANCE.wfh_monthly_quota_days` (seed 4). Melebihi →
  `WFH_QUOTA_EXCEEDED`; nonaktif → `WFH_NOT_ELIGIBLE`. WFH menyimpan
  `geofenceResult = NOT_APPLICABLE` tanpa id situs.
- **Foto**: wajib bila `photo_required` true. MIME harus `image/jpeg` atau
  `image/png`, tidak kosong, dan ≤ `DOCUMENTS.max_upload_mb` (seed 10 MB);
  disimpan sebagai Dokumen bertipe `ATTENDANCE_PHOTO`. Foto hilang →
  `CAMERA_PERMISSION_REQUIRED`; tipe salah/terlalu besar → `VALIDATION_FAILED`.
- **Check-out**: event terakhir pada tanggal kerja harus check-in; jika tidak →
  `NO_OPEN_CHECK_IN`. Punch duplikat jenis sama pada instan sama mengembalikan
  `CONFLICT_STATE` kecuali `Idempotency-Key` sama memutar ulang hasil tersimpan.
  Kepegawaian tidak aktif → `EMPLOYMENT_INACTIVE`.
- **Idempotensi**: tombol menghasilkan `client_request_id` dan mengirimnya
  sebagai header `Idempotency-Key`; percobaan ulang dengan kunci sama memutar
  ulang respons, payload berubah mengembalikan `IDEMPOTENCY_CONFLICT`.

::: callout {type="warning" title="Izin lokasi dan kamera"}
Browser harus mengizinkan tangkapan kamera untuk input foto dan geolokasi
kecuali Anda memasukkan koordinat manual. Bila geolokasi diblokir, masukkan
lintang dan bujur keduanya; mengisi salah satu atau di luar rentang
menampilkan **Enter a valid latitude (-90 to 90) and longitude (-180 to 180).**
:::

### Keadaan kehadiran {#employee-attendance-states}

::: table {#employee-attendance-state-table caption="Keadaan yang terlihat di layar kehadiran"}

| Keadaan                | Lokasi                 | Tampilan                                                                |
| ---------------------- | ---------------------- | ----------------------------------------------------------------------- |
| Belum punch            | Lencana Today          | Lencana outline, tanpa baris hari atau event                            |
| Pending                | Lencana Today          | Event ada tetapi hari belum dihitung                                    |
| Hari terhitung         | Lencana Today, riwayat | `PRESENT`, `LATE`, `ABSENT`, `LEAVE`, `HOLIDAY`, `EXCEPTION`, `PENDING` |
| Check-in terbuka       | Tombol                 | Check-in nonaktif, check-out aktif                                      |
| Tanpa check-in terbuka | Tombol                 | Check-in aktif, check-out nonaktif                                      |
| Mengirim               | Tombol                 | Spinner dan "Checking in…" / "Checking out…"                            |
| Sukses                 | Toast                  | "Checked in." / "Checked out."; kartu menyegar                          |
| Kesalahan              | Peringatan formulir    | Pesan terjemahan dari tabel kode kesalahan                              |
| Tanpa karyawan         | Seluruh halaman        | Keadaan kosong "No employee record linked"                              |

:::

::: figure {#fig-employee-attendance-desktop-id src="assets/id/desktop/me-attendance.webp" alt="Halaman Kehadiran saya dengan kartu Today yang menampilkan mode kerja, foto absensi, bidang lintang dan bujur, tombol check-in dan check-out, riwayat kehadiran kosong dan tiga kartu kuota cuti" caption="Kartu punch desktop, riwayat, dan kuota cuti di /me/attendance"}

:::

::: figure {#fig-employee-attendance-mobile-id src="assets/id/mobile/me-attendance.webp" alt="Layar Kehadiran saya versi seluler dengan kartu Today bertumpuk untuk jempol, bidang foto dan mode kerja serta tombol check-in dan check-out selebar penuh" caption="Tangkapan kehadiran mobile-first: kartu punch menumpuk kontrol selebar penuh pada 390x844"}

:::

## Koreksi kehadiran {#employee-screen-attendance-corrections}

`/me/attendance/corrections` tertaut dari kartu punch dan bagian kuota.
Halaman tidak memiliki token izin di sumbernya; halaman memerlukan sesi dan
menyelesaikan konteks karyawan Anda sendiri sebelum merender formulir dan
daftar koreksi Anda sendiri (50 terakhir).

::: table {#employee-correction-form-fields caption="Bidang formulir koreksi absensi"}

| Bidang                     | Kontrol                | Aturan                                                                                                                                                               |
| -------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tanggal kerja              | Input tanggal          | Wajib `YYYY-MM-DD`; tidak boleh di masa depan (`VALIDATION_FAILED`); harus dalam `ATTENDANCE.correction_window_days` (seed 7) selain itu `CORRECTION_WINDOW_EXPIRED` |
| Jenis koreksi              | Select                 | `MISSING_IN` (Missing check-in), `MISSING_OUT` (Missing check-out), `WRONG_TIME` (Wrong time)                                                                        |
| Waktu punch yang diusulkan | Input `datetime-local` | Wajib; dikirim sebagai instan ISO                                                                                                                                    |
| Alasan                     | Textarea               | Wajib, maks 2000 karakter                                                                                                                                            |
| Kirim                      | **Submit correction**  | Spinner saat pending; toast sukses "Correction request submitted."                                                                                                   |

:::

Kolom daftar: Tanggal kerja, Jenis, Status (`PENDING`, `APPROVED`,
`REJECTED`, `RETURNED`, `CANCELLED`), Alasan (terpotong). Keadaan kosong:
"No correction requests yet." Koreksi pending duplikat untuk tanggal dan jenis
sama mengembalikan `CORRECTION_ALREADY_EXISTS`. Menautkan pengecualian
missing-punch terbuka memindahkannya ke `PENDING`. Pengajuan memulai workflow
`ATTENDANCE_CORRECTION` dan menulis `ATTENDANCE_CORRECTION_REQUESTED`.

Halaman lama `/attendance/corrections` (dapat dijangkau dari Kehadiran)
menampilkan bidang yang sama sebagai formulir biasa yang mengirim ke action
inline `submitCorrection`; halaman mengalihkan kembali dengan `?submitted=1`
atau `?error=<CODE>` dan mencantumkan koreksi dalam cakupan (milik sendiri).
Lihat [layar koreksi lama](#employee-screen-attendance-admin).

::: figure {#fig-employee-corrections-mobile-id src="assets/id/mobile/me-attendance-corrections.webp" alt="Halaman Koreksi kehadiran versi seluler menampilkan formulir permintaan koreksi dengan bidang tanggal kerja, jenis koreksi, waktu punch yang diusulkan dan alasan serta riwayat koreksi kosong di bawahnya" caption="Koreksi kehadiran dapat digunakan di ponsel untuk melaporkan punch hilang"}

:::

## Cuti saya {#employee-screen-leave}

`/me/leave` memerlukan `hris.leave.read`. Halaman menampilkan saldo cuti,
permintaan cuti Anda sendiri (50 terakhir), dan aksi **Request leave** saat
`hris.leave.request` dipegang.

### Kartu saldo cuti {#employee-leave-balances}

Setiap kartu menampilkan nama jenis cuti, `Period {year}`, **Available**
(menonjol), **Entitlement**, **Used**, **Pending**, dan secara bersyarat
**Carried forward** serta **Expiring** bila lebih dari nol. Saldo seed 2026:
Annual Leave 12 tersedia / 12 hak; Sick Leave 0; Unpaid Leave 0.

### Daftar permintaan cuti {#employee-leave-requests}

Setiap baris menampilkan jenis cuti, lencana status (`DRAFT`, `SUBMITTED`,
`IN_REVIEW`, `APPROVED`, `REJECTED`, `RETURNED`, `COMPLETED`, `CANCELLED`),
rentang tanggal `start → end · N day(s)`, dan alasan. Tombol **Cancel request**
muncul saat Anda memegang `hris.leave.request` (atau `hris.leave.override`) dan
status bukan `CANCELLED` atau `REJECTED`.

Dialog batal berisi: judul **Cancel this leave request?**, deskripsi bahwa
permintaan akan dibatalkan dan saldo yang direservasi dilepas, textarea
**Reason** (wajib saat permintaan `APPROVED` atau `COMPLETED`, opsional
selainnya), tombol **Keep request** dan **Cancel leave**. Validasi: alasan
kosong pada permintaan yang disetujui menampilkan **A reason is required to
cancel an approved leave request.** Toast sukses: "Leave request cancelled."

Keadaan: saldo kosong (**No leave balances available.**), permintaan kosong
(**No leave requests yet** dengan petunjuk "Submit a leave request to see it
here." dan tombol **Request leave**), tanpa catatan karyawan (keadaan kosong),
dan peringatan kesalahan per aksi.

::: figure {#fig-employee-leave-desktop-id src="assets/id/desktop/me-leave.webp" alt="Halaman Cuti saya menampilkan tiga kartu saldo cuti untuk Annual Leave, Sick Leave dan Unpaid Leave serta keadaan permintaan cuti kosong dengan tombol Request leave" caption="Cuti saya mencantumkan saldo dan permintaan sendiri dengan aksi batal bila memenuhi syarat"}

:::

## Ajukan cuti {#employee-screen-leave-new}

`/me/leave/new` memerlukan `hris.leave.request`. Formulir meninjau dampak kuota
sebelum pengajuan.

::: table {#employee-leave-form-fields caption="Bidang formulir permintaan cuti dan aturannya"}

| Bidang          | Kontrol                                   | Aturan                                                                                                                                                                                                                      |
| --------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jenis cuti      | Select                                    | Jenis cuti aktif yang terlihat karyawan: Annual Leave (`ANNUAL`), Sick Leave (`SICK`), Unpaid Leave (`UNPAID`). Jenis nonaktif → `LEAVE_TYPE_INACTIVE`; jenis kepegawaian tidak memenuhi syarat → `LEAVE_TYPE_NOT_ELIGIBLE` |
| Tanggal mulai   | Tanggal                                   | Wajib; `YYYY-MM-DD`; harus ≤ tanggal selesai (`dateRange`)                                                                                                                                                                  |
| Tanggal selesai | Tanggal                                   | Wajib; rentang ≤ 366 hari kalender; backdate diizinkan bila `LEAVE.allow_backdated` bukan false (seed `true`)                                                                                                               |
| Setengah hari   | Checkbox (unit DAY saja)                  | Hanya valid pada satu hari kerja (`halfDay` = 0,5 hari)                                                                                                                                                                     |
| Jam             | Input angka (unit HOUR saja)              | 0–24 dengan langkah 0,25; cuti HOUR satu hari dan hari = jam / 8; tidak ada tipe HOUR di seed                                                                                                                               |
| Alasan          | Textarea                                  | Wajib, maks 1000 karakter                                                                                                                                                                                                   |
| Lampiran        | Input file                                | Menerima `.pdf`, PNG, JPEG, `.docx`, `.xlsx`, `.txt`; opsional kecuali diwajibkan oleh jenis cuti/jumlah hari                                                                                                               |
| Dampak kuota    | Panel pratinjau                           | Menampilkan perkiraan hari, sisa tersedia, peringatan tidak cukup, atau "No balance record for this leave type."                                                                                                            |
| Kirim           | **Submit request** / **Back to my leave** | Spinner saat mengirim atau mengunggah; toast "Leave request submitted." lalu mengalihkan ke `/me/leave`                                                                                                                     |

:::

### Perhitungan cuti dan aturan lampiran {#employee-leave-rules}

- Hari kerja dihitung atas `EMPLOYMENT.working_week` (seed `[1,2,3,4,5]`,
  Senin–Jumat) tidak termasuk `ATTENDANCE.holidays` (seed `[]`). Rentang tanpa
  hari kerja gagal dengan `NO_WORKING_DAYS`.
- Saldo hanya ditegakkan untuk jenis cuti dengan kuota tahunan (`ANNUAL`, kuota
  12). `SICK` dan `UNPAID` memiliki `annualQuota = null`, sehingga saldo tidak
  ditegakkan; kartunya menampilkan hak 0.
- **Aturan lampiran SICK**: `SICK.expiryPolicy.attachmentRequiredOverDays = 2`
  menimpa `requiresAttachment`; lampiran wajib bila hari terhitung lebih dari 2. Petunjuk berubah menjadi **This request requires an attachment for the
  selected dates.** Lampiran hilang saat kirim mengembalikan
  `ATTACHMENT_REQUIRED`.
- Unggah lampiran berjalan lebih dulu melalui `POST /api/v1/leave/attachments`
  dengan `Idempotency-Key`; tipe MIME diizinkan PDF, PNG, JPEG, teks biasa, DOCX,
  XLSX; file harus tidak kosong dan paling besar `DOCUMENTS.max_upload_mb`
  (10 MB, seed). Kesalahan unggah: `VALIDATION_FAILED` (file wajib/terlalu
  besar/tipe), `DOCUMENT_TYPE_NOT_ALLOWED` bila tipe dokumen `OTHER` tidak ada.
- Pemeriksaan tumpang tindih menolak tanggal yang beririsan dengan permintaan
  berstatus `SUBMITTED`, `IN_REVIEW`, `RETURNED`, `APPROVED`, atau `COMPLETED`
  dengan `LEAVE_OVERLAP`.
- Pengajuan mereservasi saldo, menulis audit `LEAVE_REQUESTED`, memulai
  workflow `LEAVE_REQUEST` (tingkat seed: `MANAGER` lalu `HRD`) dan memberi
  tahu Anda serta penyetuju langkah pertama dengan templat `leave.submitted`.
- Pesan pratinjau: **Estimated days: {days}**, **Available after request:
  {available}**, **Requested days exceed available balance ({available}).**,
  **Select a valid date range to preview the quota impact.**, **No balance
  record for this leave type.**

Keadaan: tidak ada jenis cuti aktif → **No leave types available**; tanpa
karyawan → **No employee record linked**; semua kesalahan validasi muncul di
bawah bidangnya dan kesalahan server di peringatan formulir melalui
`attendance.errors.<CODE>`.

::: figure {#fig-employee-leave-new-desktop-id src="assets/id/desktop/me-leave-new.webp" alt="Formulir Ajukan cuti dengan pemilih jenis cuti Annual Leave, Sick Leave dan Unpaid Leave, input tanggal mulai dan selesai, checkbox setengah hari, textarea alasan, unggah lampiran dan pratinjau dampak kuota" caption="Formulir permintaan cuti meninjau dampak kuota dan memperingatkan saat lampiran diwajibkan"}

:::

## Slip gaji saya dan daftar slip gaji {#employee-screen-payslips}

`/me/payslips` memerlukan `hris.payroll.payslip.read` **dan** `hris.self.read`;
`/payroll/payslips` memerlukan `hris.payroll.payslip.read`. Keduanya memanggil
`listPayslips`, yang membatasi cakupan sendiri pada id karyawan Anda.
`/me/payslips` menyembunyikan kolom Perusahaan.

::: table {#employee-payslips-columns caption="Kolom tabel slip gaji"}

| Kolom       | Konten                                                            |
| ----------- | ----------------------------------------------------------------- |
| Payslip     | `payslipNumber` atau `—`                                          |
| Employee    | `employeeCode — nama legal`                                       |
| Period      | Bulan periode diformat untuk locale                               |
| Company     | Hanya di `/payroll/payslips`                                      |
| Status      | Lencana (`GENERATED`, `ISSUED`, `PAID`, `FAILED`, `REVOKED`)      |
| Gross / Net | Uang diformat dalam mata uang perusahaan; `••••` bila disamarkan  |
| Aksi        | **View** → `/payroll/payslips/[id]`; **Print** → `/payslips/[id]` |

:::

Jumlah **tidak disamarkan untuk slip gaji Anda sendiri** karena cakupan `OWN`
dihitung sebagai cakupan slip gaji pribadi (`hasPersonalPayslipScope`), meski
peran tidak memegang `hris.salary.view`. Pemberitahuan **Payslip amounts are
masked for your role** hanya muncul bila beberapa baris disamarkan. Keadaan
kosong: **No payslips yet** dengan petunjuk "Your payslips will appear here
after payroll is finalized." Tidak ada slip gaji di seed, sehingga akun demo
Karyawan melihat keadaan kosong sampai run penggajian difinalkan.

::: figure {#fig-employee-payslips-desktop-id src="assets/id/desktop/me-payslips.webp" alt="Halaman Slip gaji saya menampilkan judul, deskripsi dan keadaan kosong yang menyatakan slip gaji akan muncul setelah penggajian difinalkan" caption="Slip gaji saya kosong pada demo hasil seed sampai run penggajian difinalkan"}

:::

## Detail slip gaji dan tampilan cetak {#employee-screen-payslip-detail}

`/payroll/payslips/[id]` memerlukan `hris.payroll.payslip.read` dan melewati
pemeriksaan cakupan sendiri di `getPayslip`. Slip gaji karyawan lain
mengembalikan `FORBIDDEN_SCOPE` → `/403`; id yang tidak ada mengembalikan
`NOT_FOUND` → halaman 404. Melihat menulis audit `PAYSLIP_ACCESSED`
(ditandai sensitif).

Bidang: judul **Payslip {number}**, kode dan nama karyawan, periode, nomor slip
gaji, status, bruto, neto, stempel terbit/dibayar (bila ada), tabel potongan
(kode komponen dan jumlah), pemberitahuan tersamar hanya bila disamarkan.
Aksi: **Back to payslips**, **Printable view** (`/payslips/[id]`), dan
**Download document** hanya bila dokumen ada dan `hris.document.read` dipegang
(bukan untuk Karyawan).

`/payslips/[id]` adalah halaman slip gaji cetak: nama perusahaan, periode,
nomor slip gaji, karyawan, status, bruto, baris potongan dan neto, ditambah
**Back to payslip** dan **Print** (`window.print()`). Gaya cetak menyembunyikan
tombol aksi dan memakai lebar penuh. Nilai tersamar menampilkan `••••` dengan
pemberitahuan tersamar. Lihat juga bagian penggajian di
[bab alur kerja](#employee-workflow-payslip).

## Notifikasi {#employee-screen-notifications}

`/notifications` mencantumkan pesan notifikasi pengguna yang masuk (`tenantId` +
`userId`), terbaru dulu, dengan paginasi kursor (50 per halaman).

::: table {#employee-notifications-fields caption="Kontrol halaman notifikasi dan bidang baris"}

| Wilayah               | Konten                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Header                | **Notifications**, deskripsi, grup filter (**All** / **Unread only**), tombol **Mark all read** (nonaktif bila jumlah belum dibaca 0) |
| Baris                 | Subjek (atau "Notification"), lencana belum/sudah dibaca, isi (atau "No message content."), stempel waktu dibuat                      |
| Baris belum dibaca    | Garis aksen kiri, latar redup, tombol **Mark read**                                                                                   |
| Footer                | "{count} notifications" dan tautan paginasi Previous/Next                                                                             |
| Kosong (semua)        | **No notifications** / "You're all caught up. New alerts will appear here." + **Back to dashboard**                                   |
| Kosong (belum dibaca) | **No unread notifications** / "You have read every notification." + **Show all notifications**                                        |

:::

Aksi: `markNotificationReadAction` menandai satu pesan milik sendiri
`SENT → READ` (id pengguna lain mengembalikan `NOT_FOUND`; pesan yang bukan
`SENT` mengembalikan `CONFLICT_STATE`); `markAllNotificationsReadAction`
menandai semua pesan `SENT` milik sendiri sudah dibaca. Toast sukses:
"Notification marked as read." / "All notifications marked as read." Lonceng
sidebar menampilkan lencana belum dibaca dibatasi `99+`. Jumlah belum dibaca
tersembunyi untuk demo Karyawan karena tidak ada notifikasi di seed (keadaan
kosong).

## Kinerja saya {#employee-screen-performance-my}

`/performance/my` memerlukan `hris.performance.cycle.read`. Hanya siklus
terbit yang tercantum (`includeDraft: false`); seed demo tidak memiliki siklus
kinerja, sehingga halaman menampilkan **No published cycles** dengan petunjuk
"Your performance cycle will appear here once HRD publishes it." dan tombol
**Back to dashboard**.

Saat siklus diterbitkan, halaman merender pemilih siklus dan tab: **Goals**,
**Self assessment** (bila `assessment.self`), **Peer reviews** (bila
`assessment.peer`) dan **Result**.

::: table {#employee-performance-my-fields caption="Tab, bidang, dan aturan Kinerja saya"}

| Tab             | Konten                                                           | Perilaku / aturan                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Goals           | Tujuan untuk siklus terpilih dengan judul, bobot, unit dan versi | Hanya-baca untuk Karyawan (tanpa `goal.manage`)                                                                                                                   |
| Self assessment | Dialog **Submit self assessment** / **Continue self assessment** | Skor per kriteria tujuan dalam `1..ratingScale`; textarea komentar; bawaan skor 1; hanya dapat disunting saat status siklus `IN_PROGRESS`; skor terkirim terkunci |
| Peer reviews    | Tinjauan rekan yang ditugaskan untuk siklus                      | Hanya terlihat bila Anda ditugaskan sebagai peninjau; `submitPeerAssessmentAction`                                                                                |
| Result          | Peringkat akhir, terkalibrasi, atau berbobot dan band            | Skor manajer disembunyikan; peringkat agregat ditampilkan; **Result not available yet** hingga penilaian manajer diagregasi                                       |

:::

Kesalahan: `ASSESSMENT_WINDOW_CLOSED` saat siklus bukan `IN_PROGRESS`;
`SCORE_OUT_OF_RANGE` untuk skor di luar skala peringkat;
`WEIGHT_CONFIG_INVALID` saat bobot tidak berjumlah 100; `CONFLICT_STATE` saat
skor terkirim ditimpa; `FORBIDDEN_SCOPE` untuk tinjauan rekan yang tidak
ditugaskan kepada Anda. Mengirim penilaian diri menulis audit
`SELF_ASSESSMENT_SUBMITTED`; saat diri, manajer, dan rekan yang ditugaskan
telah mengirim, tinjauan diagregasi otomatis.

::: figure {#fig-employee-performance-desktop-id src="assets/id/desktop/performance-my.webp" alt="Halaman Kinerja saya menampilkan keadaan kosong No published cycles dengan tombol Back to dashboard" caption="Kinerja saya kosong pada demo hasil seed sampai HRD menerbitkan siklus"}

:::

## Kompetensi {#employee-screen-competency}

`/performance/competency` memerlukan setidaknya satu dari
`hris.competency.gap.read`, `hris.competency.framework.manage` atau
`hris.competency.mapping.manage`. Peran Karyawan hanya memegang
`hris.competency.gap.read`, sehingga hanya tab **Gap results** yang tampil; tab
**Frameworks** dan **Mappings** serta aksi **Compute gaps** disembunyikan
(compute juga memerlukan mapping manage atau penilaian manajer).

Kartu hasil kesenjangan mencantumkan kompetensi dengan status kesenjangan
(`OPEN`, `ACKNOWLEDGED`, `RESOLVED`) dalam cakupan catatan karyawan Anda
sendiri. Keadaan kosong: **No competency gaps yet** / "Compute gaps after
mapping competencies to positions." Tidak ada kesenjangan di seed.

::: figure {#fig-employee-competency-desktop-id src="assets/id/desktop/performance-competency.webp" alt="Halaman Kompetensi dengan hanya tab Gap results aktif dan kartu kesenjangan kompetensi kosong" caption="Karyawan hanya melihat tab Gap results hanya-baca pada halaman kompetensi"}

:::

## Rencana pengembangan {#employee-screen-development}

`/performance/development` memerlukan `hris.developmentplan.manage`.
Mencantumkan rencana pengembangan dalam cakupan Anda (hanya karyawan sendiri)
dengan kolom Employee, Status, Items, Cycle dan Actions. Status: `DRAFT`,
`ACTIVE`, `COMPLETED`, `CLOSED`; draf dengan instans workflow menampilkan
lencana **Pending approval**.

::: table {#employee-development-dialogs caption="Dialog dan bidang rencana pengembangan"}

| Dialog               | Bidang                                                                                                                                                                                                        | Aturan                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| New development plan | Employee (bawaan Anda; cakupan OWN membatasi opsi ke diri sendiri), Cycle (opsional; tidak ada di seed), Items: **Action**, **Type**, **Target date** (wajib), **Success measure**, **Competency** (opsional) | Minimal satu item; target date wajib per item; kompetensi harus ada; selain itu `VALIDATION_FAILED`                                         |
| Edit (draf)          | Bidang item sama; rencana harus `DRAFT` atau `ACTIVE` (selesai/ditutup mengembalikan `CONFLICT_STATE`)                                                                                                        | Audit `DEVELOPMENT_PLAN_UPDATED`                                                                                                            |
| Submit               | Dialog konfirmasi **Submit development plan**; hanya rencana `DRAFT`; workflow yang ditolak/dibatalkan dapat dikirim ulang                                                                                    | Memulai workflow `DEVELOPMENT_PLAN`; memberi tahu Anda dan manajer utama (`development.plan.submitted`); audit `DEVELOPMENT_PLAN_SUBMITTED` |
| Close                | Textarea **Evaluation note**; hanya `ACTIVE` → `COMPLETED` → `CLOSED`                                                                                                                                         | `CONFLICT_STATE` untuk status lain; memberi tahu Anda (`development.plan.closed`); audit `DEVELOPMENT_PLAN_CLOSED`                          |

:::

Membuat menulis `DEVELOPMENT_PLAN_CREATED`. Keadaan kosong: **No development
plans yet** / "Create a development plan to track growth actions." dengan aksi
**New plan**. Kesalahan tampil sebagai pesan terjemahan seperti
`FORBIDDEN_SCOPE` (di luar cakupan sendiri), `CONFLICT_STATE`, dan
`VALIDATION_FAILED`.

::: figure {#fig-employee-development-desktop-id src="assets/id/desktop/performance-development.webp" alt="Halaman Rencana pengembangan dengan tombol New plan dan keadaan kosong No development plans yet" caption="Rencana pengembangan mulai kosong untuk akun Karyawan hasil seed"}

:::

## Karier {#employee-screen-career}

`/performance/career` memerlukan `hris.performance.cycle.read` (atau
`hris.careerpath.manage`, yang tidak dipegang Karyawan). Halaman menampilkan
kartu **Promotion readiness** untuk karyawan Anda sendiri dan kartu **Career
paths**.

Bidang kesiapan: lencana status (`Ready`, `Not ready`, `Insufficient data`;
seed: **Insufficient data**), **Descriptive only — never triggers promotion.**,
**Position** (Software Engineer), **Performance rating** (`—` / data hilang),
**Tenure (years)** (sekitar 2,99 untuk tanggal mulai seed), **Open development
plans** (0), daftar **Missing data** (Performance rating, Competency gaps),
kriteria kesiapan dan kriteria gagal bila ada. Kartu **Career paths** kosong
(**No career paths yet**) karena tidak ada jalur di seed dan dialog kelola
tidak ditampilkan untuk Karyawan. Pemilih karyawan disembunyikan bila hanya
diri sendiri dalam cakupan.

::: figure {#fig-employee-career-desktop-id src="assets/id/desktop/performance-career.webp" alt="Halaman Karier menampilkan kesiapan promosi Insufficient data dengan posisi Software Engineer, masa kerja, nol rencana pengembangan terbuka dan data hilang Performance rating serta Competency gaps, plus kartu jalur karier kosong" caption="Kesiapan karier hanya deskriptif dan mencantumkan data hilang alih-alih mengarang peringkat"}

:::

## Pengaturan profil {#employee-screen-settings-profile}

`/settings` mengalihkan ke `/settings/profile`. Tata letak pengaturan merender
judul **Settings**, deskripsi, dan navigasi samping (Profile, Password,
Appearance, Security). Formulir Profil menyunting catatan pengguna Better Auth:

::: table {#employee-settings-profile-fields caption="Bidang dan validasi Settings → Profile"}

| Bidang       | Validasi                                  | Catatan                                                                                                                         |
| ------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Name         | 2–120 karakter (`validation.nameLength`)  | Wajib                                                                                                                           |
| Email        | Email valid; dihuruf kecilkan saat simpan | Perubahan menetapkan `emailVerified=false` dan mengirim email verifikasi; email pengguna lain mengembalikan `errors.emailInUse` |
| Phone        | Opsional, maks 40                         | Kosong menjadi null                                                                                                             |
| Job title    | Opsional, maks 120                        | Kosong menjadi null                                                                                                             |
| Save profile | —                                         | Toast "Profile updated."; kesalahan di peringatan formulir                                                                      |

:::

Formulir mengirim ke `updateProfileAction` (`authActionClient`; tidak ada
token izin selain sesi yang masuk; action hanya memperbarui baris `User` aktor
sendiri, mengembalikan `errors.emailInUse` untuk email duplikat, dan mengirim
email verifikasi saat email berubah). Formulir ini terpisah dari profil layanan
mandiri HR di `/me/profile`: formulir ini mengubah bidang tampilan akun/masuk,
bukan catatan induk karyawan.

## Pengaturan kata sandi {#employee-screen-settings-password}

Bidang: **Current password** (wajib), **New password** (8–128 karakter),
**Confirm new password** (harus cocok). Kirim **Update password** memanggil
Better Auth `changePassword` dengan `revokeOtherSessions: true` (sesi lain
dikeluarkan). Toast sukses: "Password updated." Kata sandi saat ini salah
menampilkan **Your password is incorrect.** Pesan validasi: wajib, panjang
kata sandi (8–128), kata sandi tidak cocok.

## Pengaturan tampilan {#employee-screen-settings-appearance}

Kontrol langsung berlaku tanpa tombol simpan: toggle **Theme**
(Light/Dark/System), select **Language** (English / Bahasa Indonesia — menulis
cookie `locale` melalui `setLocale` lalu menyegarkan), dan kisi **Color theme**
palet yang dihasilkan (bawaan Stripe; semua opsi dari `COLOR_THEME_OPTIONS`,
termasuk AMOLED, Aura, Catppuccin, Dracula, GitHub, Gruvbox, Nord, One Dark,
Solarized, Tokyo Night, Vercel, dan lainnya). Tema dan tema warna disimpan di
sisi klien dan dipatok ke `light` / `default` untuk tangkapan layar manual.

## Pengaturan keamanan {#employee-screen-settings-security}

Menampilkan **Two-factor authentication** dengan lencana status **Disabled**
(seed) atau **Enabled** dan satu aksi: **Enable 2FA** atau **Disable 2FA**.

Dialog aktifkan: langkah 1 meminta **Confirm your password.** (kata sandi salah
→ **Your password is incorrect.**); langkah 2 menampilkan QR code (TOTP, 6
digit, periode 30 detik), label "Scan this QR code with your authenticator
app.", 10 kode cadangan (masing-masing 10 karakter, sekali pakai), dan input
kode 6 digit ditambah **Verify code**. Toast sukses: "Two-factor
authentication enabled."; lencana status menyegar. Dialog nonaktifkan meminta
kata sandi dan menampilkan toast "Two-factor authentication disabled." Kode
tidak valid menampilkan kesalahan server / **That code is invalid.** Setelah
diaktifkan, masuk berikutnya mengalihkan ke `/two-factor` untuk tantangan TOTP
atau kode cadangan.

::: figure {#fig-employee-security-desktop-id src="assets/id/desktop/settings-security.webp" alt="Halaman Settings Security menampilkan Two-factor authentication dengan lencana Disabled dan tombol Enable 2FA" caption="Autentikasi dua faktor mulai nonaktif untuk akun Karyawan hasil seed"}

:::

## Administrasi kehadiran (hanya-baca) {#employee-screen-attendance-admin}

Karena `hris.attendance.read` diberikan dan cakupannya `OWN`, Karyawan dapat
membuka area kehadiran dalam kapasitas hanya-baca. Semua tombol kelola
(buat/arsipkan situs/shift/jadwal) disembunyikan dan daftar dibatasi pada
cakupan Anda.

::: table {#employee-attendance-admin-pages caption="Halaman kehadiran yang dapat dijangkau Karyawan"}

| Halaman                   | Tab / konten                                                                                                                       | Tampilan Karyawan                                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/attendance`             | Tab **Sites**, **Shifts**, **Schedules**; tombol header **Attendance days**, **Attendance corrections**, **Attendance exceptions** | Tabel situs menampilkan situs seed `STC HQ` dengan zona waktu dan geofence (`-6.30470, 107.30000 · 150 m`); tanpa kontrol buat/ubah                             |
| `/attendance/days`        | Formulir filter (Employee ID, From, To, Status) + tabel                                                                            | Hanya hari kehadiran sendiri; keadaan kosong **No attendance days found.**                                                                                      |
| `/attendance/corrections` | Formulir koreksi inline + tabel **Correction requests**                                                                            | Kirim koreksi sendiri; daftar dalam cakupan sendiri; `?submitted=1` atau `?error=<CODE>`                                                                        |
| `/attendance/exceptions`  | Formulir filter (Employee ID, Work date, Status) + tabel                                                                           | Hanya pengecualian missing-punch sendiri; keadaan kosong **No attendance exceptions found** / "Missing punch exceptions appear here when the job detects them." |

:::

Nilai filter tidak valid menampilkan **Check the entered values and try again.**
(`VALIDATION_FAILED`); filter status tidak valid menetapkan `errorCode` sebelum
kueri. Halaman ini adalah titik masuk sekunder; layar layanan mandiri utama
tetap `/me/attendance` dan `/me/attendance/corrections`.

::: figure {#fig-employee-attendance-admin-desktop-id src="assets/id/desktop/attendance-admin.webp" alt="Halaman Administrasi kehadiran dalam mode hanya-baca menampilkan tab Sites dengan situs seed STC HQ, zona waktu Asia/Jakarta dan geofence 150 meter, serta tab Shifts dan Schedules" caption="Karyawan melihat halaman admin kehadiran hanya-baca dengan data dalam cakupan sendiri"}

:::

## Rute di luar cakupan dan 403 {#employee-screen-403}

Rute berikut menampilkan **403 Akses ditolak** (judul "Access denied",
deskripsi "You do not have permission to view this page." dan tombol **Back to
dashboard**) saat diminta peran Karyawan:

::: table {#employee-403-routes caption="Rute yang ditolak untuk peran Karyawan"}

| Area                          | Rute yang ditolak                                                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| People                        | `/people`, `/people/new`, `/people/[id]` (semua tab termasuk linimasa, dokumen, onboarding)                                                                |
| Organisasi                    | `/organization`                                                                                                                                            |
| Persetujuan                   | `/approvals`, `/approvals/[id]`                                                                                                                            |
| Admin penggajian              | `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`                                                                                                   |
| Persetujuan/koreksi kehadiran | `/corrections/[correctionId]/decision`, `/corrections/bulk`                                                                                                |
| Rekrutmen                     | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers` |
| Admin kinerja                 | `/performance`, `/performance/cycles/[id]`, `/performance/team`                                                                                            |
| Laporan & ekspor              | `/reports`, `/reports/[key]`, `/exports`                                                                                                                   |
| Administrasi                  | `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/audit`                                                                       |

:::

Perilaku lain di luar cakupan:

- **Dokumen dan linimasa**: tidak ada layar dokumen atau linimasa layanan
  mandiri karyawan. `/people/[id]?tab=timeline` dan `?tab=documents` memerlukan
  `hris.employee.read` (tab dokumen juga `hris.document.read`), sehingga
  Karyawan hanya pernah melihat `/403` di sana. Foto absensi dan lampiran cuti
  Anda disimpan sebagai dokumen tetapi tidak ditampilkan melalui peramban
  dokumen untuk peran ini.
- **Catatan karyawan lain**: `/payroll/payslips/<id-lain>` dan
  `/payslips/<id-lain>` lolos pemeriksaan izin tetapi gagal pemeriksaan
  cakupan sendiri (`FORBIDDEN_SCOPE` → `/403`); id yang tidak ada mengembalikan
  halaman 404.
- **Id slip gaji tidak dikenal**: `/payslips/<tidak-ada>` dan
  `/payroll/payslips/<tidak-ada>` merender halaman 404 ("Page not found").
- **Id siklus tidak dikenal**: `/performance/my?cycleId=<tidak-ada>` mengalihkan
  ke `/403`.

## Daftar lengkap yang tidak dapat dilakukan {#employee-cannot-do}

::: table {#employee-cannot-do-table caption="Tindakan yang tidak dapat dilakukan peran Karyawan dan aturan pelindungnya"}

| Upaya                                                              | Hasil                                                         | Aturan pelindung                                                                            |
| ------------------------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Melihat karyawan lain                                              | `/403`                                                        | `hris.employee.read` tidak ada; cakupan sendiri                                             |
| Melihat slip gaji karyawan lain                                    | `/403`                                                        | `FORBIDDEN_SCOPE` di `getPayslip`                                                           |
| Melihat linimasa atau dokumen /people                              | `/403`                                                        | `hris.employee.read` / `hris.document.read` tidak ada                                       |
| Menyetujui cuti/koreksi                                            | `/403` di rute persetujuan; action menolak `errors.forbidden` | `hris.leave.approve` / `hris.attendance.correction.approve` tidak ada                       |
| Menyetujui tinjauan sendiri                                        | `SELF_APPROVAL_FORBIDDEN`                                     | Guard keputusan workflow                                                                    |
| Mengelola situs, shift, jadwal kehadiran                           | Kontrol disembunyikan; API mengembalikan 403                  | `hris.attendance.*.manage` tidak ada                                                        |
| Mengelola pengguna/peran/cakupan/audit                             | `/403`                                                        | `hris.identity.*`, `hris.audit.read` tidak ada                                              |
| Melihat laporan atau membuat ekspor                                | `/403`                                                        | `hris.report.view` / `hris.report.export` tidak ada                                         |
| Mengelola lowongan/kandidat/penawaran rekrutmen                    | `/403`                                                        | `hris.hiring.*` tidak ada                                                                   |
| Mengelola siklus kinerja/tinjauan tim                              | `/403`                                                        | `hris.performance.cycle.manage`, `calibrate`, `assessment.manager`, `goal.manage` tidak ada |
| Mengelola kerangka/pemetaan kompetensi atau menghitung kesenjangan | Tab/tombol disembunyikan; API menolak                         | `hris.competency.framework.manage` / `mapping.manage` tidak ada                             |
| Mengelola jalur karier                                             | Buat/ubah disembunyikan; API menolak                          | `hris.careerpath.manage` tidak ada                                                          |
| Mengunggah dokumen HR / mengunduh dokumen slip gaji                | Tombol disembunyikan; API menolak                             | `hris.document.upload` / `hris.document.read` tidak ada                                     |
| Mengubah bidang statutori atau bank                                | `FIELD_RESTRICTED`                                            | Daftar putih bidang layanan mandiri                                                         |
| Melihat gaji karyawan lain                                         | `/403` / disamarkan                                           | Cakupan `OWN` + tanpa `hris.salary.view`                                                    |
| Mengubah pemeriksaan keamanan atau menonaktifkan persetujuan       | Tidak tersedia                                                | Tidak ada token admin                                                                       |
| Menghapus akun sendiri dari UI                                     | Tidak ada UI hapus akun di halaman keamanan Karyawan          | Hanya kontrol dua faktor yang dirender                                                      |

:::
