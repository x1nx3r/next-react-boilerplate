# Aturan dan perhitungan kehadiran {#attendance-admin-rules}

Bab ini menjelaskan aturan di balik layar Admin Kehadiran: bagaimana zona
waktu lokasi menetapkan batas hari, bagaimana shift lewat tengah malam bekerja,
bagaimana hari kehadiran terhitung dihitung ulang dan status mana yang menang,
bagaimana absensi geofence dan WFH divalidasi, bagaimana koreksi bergerak
melalui keputusan dan batch massal, bagaimana pengecualian terdeteksi, serta
alur kerja, notifikasi, dan event audit yang mengikutinya. Setiap nilai di
bawah dibaca dari sumber produk yang disebut di setiap bagian.

## Zona waktu lokasi dan batas hari {#attendance-admin-timezone}

Lokasi kerja menyimpan zona waktu IANA wajib (divalidasi dengan
`Intl.DateTimeFormat`; zona tidak valid gagal dengan `VALIDATION_FAILED`
`timezone: invalid_timezone`). Saat absensi, perhitungan ulang, atau kueri hari
memerlukan kalender lokal, urutan penyelesaiannya adalah:

1. lokasi kerja aktif perusahaan karyawan (pertama menurut nama, lalu id),
2. zona waktu perusahaan (`Company.timezone`),
3. `Asia/Jakarta` (`DEFAULT_ATTENDANCE_TIMEZONE`).
   Seed menetapkan tenant, perusahaan, dan lokasi `STC HQ` ke `Asia/Jakarta`.
   **Batas hari.** Nilai tanggal saja (`YYYY-MM-DD`) disimpan pada tengah malam
   UTC di Prisma; nilai instan (absensi, `detectedAt`) diformat dalam zona waktu
   karyawan yang diselesaikan. Tengah malam lokal dihitung dengan mengubah jam
   dinding lokal tanggal itu ke UTC (`localMidnightUtc`), sehingga batas hari
   berikutnya adalah `nextLocalMidnightUtc`. Untuk hari tanpa event, hari ditutup
   pada instan akhir shift, atau tengah malam lokal berikutnya bila tidak ada
   shift; `now` sebelum batas itu memberi **PENDING**, pada atau setelahnya
   memberi **ABSENT** (pada hari kerja). Pada jam beku
   `2026-01-01T00:00:00.000Z` instan lokalnya adalah `2026-01-01 07:00` di
   `Asia/Jakarta`, sehingga detail laporan menampilkan **Per 1 Jan 2026, 07.00**
   (EN: **As of Jan 1, 2026, 7:00 AM**) dan kartu Hari ini layanan mandiri
   menampilkan `2026-01-01 · Asia/Jakarta`.
   **Bawaan rentang.** Daftar hari, event, dan koreksi kehadiran menyelesaikan
   rentang tanggal: 30 hari terakhir berakhir hari ini di zona waktu perusahaan
   pelaku bila tidak ada rentang (`DEFAULT_RANGE_DAYS = 30`); rentang lebih dari
   366 hari mengangkat `RANGE_TOO_LARGE`, dan `from > to` mengangkat
   `VALIDATION_FAILED`. Daftar pengecualian (`listAttendanceExceptions`,
   `/attendance/exceptions`, `GET /api/v1/attendance/exceptions`) **tidak
   menyelesaikan rentang tanggal**: ia menyaring dengan `workDate` persis bila
   diberikan, `employeeId`, dan `status`, mengembalikan hingga 100 baris (maks
   200), tanpa jendela bawaan 30 hari dan tanpa batas rentang 366 hari.

## Shift lewat tengah malam dan atribusi tanggal kerja {#attendance-admin-overnight}

Shift didefinisikan dalam menit dari tengah malam (`startMinute`, `endMinute`
0–1439). Penanda `crossesMidnight` mengubah validasi dan atribusi:

::: table {#tbl-adm-overnight caption="Aturan jendela shift dan lewat tengah malam"}

| Aturan                | Perilaku                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Shift biasa           | `endMinute` harus lebih besar dari `startMinute`; jika tidak `VALIDATION_FAILED endMinute: must_be_after_start`                 |
| Shift semalam         | `crossesMidnight` mensyaratkan `endMinute < startMinute`; jika tidak `VALIDATION_FAILED crossesMidnight: must_end_before_start` |
| Instan akhir shift    | Semalam: menit selesai pada hari lokal berikutnya; biasa: menit selesai pada hari lokal yang sama                               |
| Atribusi absensi      | Untuk shift semalam, absensi yang menit-hari-lokal-nya `<= endMinute` milik tanggal kalender sebelumnya (tanggal mulai shift)   |
| Perhitungan terlambat | `lateMinutes = max(0, floor((clockIn - (shiftStart + lateTolerance)) / 60000))`, memakai tanggal kerja dan zona waktu lokasi    |
| Menit kerja           | `max(0, floor((clockOut - clockIn) / 60000) - breakMinutes)`; lembur selalu 0 (BR-070)                                          |

:::

Shift `NIGHT` hasil seed adalah 20:00 → 05:00 dengan `crossesMidnight = true`
dan istirahat 60 menit. Absensi dini hari pada atau sebelum 05:00 lokal
terpasang ke tanggal kerja sebelumnya; istirahat dikurangkan dari menit kerja,
dan nilai `lateToleranceMinutes` pada shift (bukan konfigurasi global) dipakai
perhitungan.

## Perhitungan ulang hari dan prioritas status {#attendance-admin-recompute}

Baris `AttendanceDay` bersifat turunan, tidak pernah diedit langsung.
`recomputeAttendanceDay` dipanggil setelah absensi, event manual, ingesti
event, penerapan koreksi, dan pembuatan pengecualian absensi hilang. Fungsi ini
mengurutkan per karyawan/tanggal kerja dengan kunci advisory Postgres
(`pg_advisory_xact_lock`), memuat jadwal dan shift yang mencakup tanggal kerja,
event yang dapat dipakai, daftar libur (`ATTENDANCE.holidays`), minggu kerja
(`EMPLOYMENT.working_week`, bawaan 1–5), dan cuti disetujui yang mencakup
tanggal, lalu menulis baris terhitung dengan `version` bertambah.
Hanya event dengan `normalizedStatus` kosong atau `VALID`/`EXCEPTION` yang
dapat dipakai. Clock-in adalah `CLOCK_IN` paling awal yang dapat dipakai;
clock-out adalah `CLOCK_OUT` terakhir yang dapat dipakai. Mode kerja dan hasil
geofence berasal dari event penentu (`CLOCK_IN` pertama, jika tidak
`CLOCK_OUT` pertama).
**Urutan prioritas** (cabang pertama yang cocok menang):

::: table {#tbl-adm-recompute caption="Prioritas perhitungan ulang hari dan hasil status"}

| Prioritas | Kondisi                                                                                                            | Status hasil                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| 1         | Permintaan cuti disetujui mencakup tanggal kerja (`startDate <= date <= endDate`, status `APPROVED`)               | `LEAVE`                                               |
| 2         | Tidak ada event dapat dipakai dan (tanggal ada di `ATTENDANCE.holidays` atau bukan hari kerja jadwal/minggu kerja) | `HOLIDAY`                                             |
| 3         | Tidak ada event dapat dipakai pada hari kerja, sebelum hari ditutup                                                | `PENDING`                                             |
| 4         | Tidak ada event dapat dipakai pada hari kerja, pada/setelah hari ditutup                                           | `ABSENT`                                              |
| 5         | Event dapat dipakai ada tetapi karyawan tidak memiliki jadwal (`hasSchedule = false`)                              | `EXCEPTION`                                           |
| 6         | Jadwal ada, hanya satu sisi absensi, sebelum hari ditutup (terlambat dihitung dari clock-in yang ada)              | `LATE` bila menit terlambat > 0, jika tidak `PRESENT` |
| 7         | Jadwal ada, hanya satu sisi absensi, pada/setelah hari ditutup                                                     | `EXCEPTION`                                           |
| 8         | Jadwal ada, clock-in dan clock-out keduanya ada                                                                    | `LATE` bila menit terlambat > 0, jika tidak `PRESENT` |

:::

Menit kerja dihitung kapan pun kedua stempel waktu ada, bahkan pada `LEAVE`
atau `EXCEPTION`. Hari akhir pekan/bukan kerja adalah `HOLIDAY` hanya bila
tidak ada event dapat dipakai; absensi pada hari bukan kerja tetap menghasilkan
status terhitung.

## Validasi geofence, WFH, dan absensi {#attendance-admin-punch}

Absensi seluler berasal dari kartu absensi layanan mandiri (`/me/attendance`)
dan API check-in/check-out. Sebelum menulis event, layanan memvalidasi
identitas, status kepegawaian, mode kerja, aturan geofence/WFH, perlindungan
ganda, dan syarat foto.

::: table {#tbl-adm-punch caption="Aturan validasi absensi"}

| Langkah                     | Aturan                                                                                                                                                          | Kode kegagalan                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Kepegawaian aktif           | Status karyawan dan status kepegawaian harus `ACTIVE`, `PROBATION`, atau `NOTICE_PERIOD`                                                                        | `EMPLOYMENT_INACTIVE` (409)                                |
| Mode kerja                  | Hanya `WFO` atau `WFH`                                                                                                                                          | `VALIDATION_FAILED`                                        |
| Geofence WFO terkonfigurasi | Lokasi aktif harus memiliki lintang dan bujur berhingga; koordinat hilang tanpa geofence ditolak                                                                | `GEOFENCE_NOT_CONFIGURED` (422)                            |
| Koordinat WFO wajib         | Lintang dan bujur harus disuplai                                                                                                                                | `VALIDATION_FAILED`                                        |
| Jarak geofence              | Jarak haversine (radius bumi 6.371.000 m) harus `<= radiusM + accuracyM`                                                                                        | `OUTSIDE_GEOFENCE` (422) dengan `distanceM` dan `allowedM` |
| WFH aktif                   | `ATTENDANCE.wfh_enabled` harus `true`                                                                                                                           | `WFH_NOT_ELIGIBLE` (422)                                   |
| Kuota bulanan WFH           | Tanggal kerja WFH berbeda dalam bulan harus `< wfh_monthly_quota_days` (bawaan 4); kuota `0` menonaktifkan pemeriksaan batas                                    | `WFH_QUOTA_EXCEEDED` (422)                                 |
| Urutan check-out            | Check-out memerlukan event dapat dipakai terakhir berupa `CLOCK_IN`                                                                                             | `NO_OPEN_CHECK_IN` (409)                                   |
| Absensi ganda               | Karyawan, jenis, dan `occurredAt` sama dengan sumber `MOBILE`; kunci idempotensi sama mengembalikan event yang ada, kunci lain mengembalikan konflik            | `CONFLICT_STATE` (409)                                     |
| Syarat foto                 | Saat `ATTENDANCE.photo_required` true, foto JPEG/PNG wajib (maks `DOCUMENTS.max_upload_mb`, bawaan 10 MB) dan disimpan sebagai jenis dokumen `ATTENDANCE_PHOTO` | `CAMERA_PERMISSION_REQUIRED` (422)                         |
| Hasil geofence disimpan     | WFO diterima → `INSIDE` dengan `siteId`; WFH → `NOT_APPLICABLE` tanpa lokasi                                                                                    | —                                                          |

:::

**Offline.** `ATTENDANCE.offline_enabled` bernilai `false` pada seed; absensi
ditangkap daring dan kartu absensi tidak menawarkan antrean offline. API
menerima `capturedOffline` sebagai penanda tersimpan tetapi tidak ada layar
sinkronisasi offline pada build ini.
**Nilai seed.** `late_tolerance_minutes = 0`, `photo_required = true`,
`geofence_radius_m = 150`, `correction_window_days = 7`, `wfh_enabled = true`,
`wfh_monthly_quota_days = 4`, `holidays = []`, `offline_enabled = false`.
Lokasi `STC HQ` memakai radius 150 m pada `-6.3047, 107.3`.

## Siklus hidup koreksi dan keputusan {#attendance-admin-correction-rules}

Koreksi diajukan dengan tanggal kerja, jenis koreksi (`MISSING_IN`,
`MISSING_OUT`, `WRONG_TIME`), waktu usulan, alasan (1–2000 karakter), dan
`correctsEventId` / `attachmentDocumentId` opsional. `createCorrection`:

1. Menyelesaikan karyawan: karyawan sendiri bila `employeeId` tidak ada; selain
   itu memerlukan `hris.attendance.correction.admin`, kesamaan tenant, dan akses
   cakupan karyawan.
2. Mengambil kunci advisory untuk `employeeId:workDate:correctionType`.
3. Menolak tanggal masa depan (`VALIDATION_FAILED workDate:
must_not_be_in_future`), tanggal lebih tua dari `correction_window_days`
   (`CORRECTION_WINDOW_EXPIRED`), dan koreksi menunggu ganda untuk karyawan/
   tanggal/jenis sama (`CORRECTION_ALREADY_EXISTS`).
4. Menautkan pengecualian `OPEN`/`PENDING` bertipe cocok (memindahkan `OPEN` →
   `PENDING`) untuk `MISSING_IN`/`MISSING_OUT`; `WRONG_TIME` tidak menautkan
   pengecualian.
5. Membuat koreksi `PENDING`, memulai alur kerja `ATTENDANCE_CORRECTION`, dan
   menulis audit `ATTENDANCE_CORRECTION_REQUESTED`.
   **Keputusan.** `decideCorrection` memerlukan
   `hris.attendance.correction.approve`. Fungsi menolak koreksi non-pending atau
   alur kerja/task yang hilang dengan `CONFLICT_STATE`, menolak persetujuan diri
   (`SELF_APPROVAL_FORBIDDEN`), menyelesaikan task pelaku atau delegasi aktif, dan
   memanggil mesin alur kerja dengan `APPROVE`/`REJECT`/`RETURN`. Tolak dan
   kembalikan memerlukan komentar (`COMMENT_REQUIRED`). Saat disetujui, sinkronisasi
   alur kerja menerapkan koreksi: jenis event turunan dibuat (`CLOCK_IN` untuk
   `MISSING_IN`, `CLOCK_OUT` untuk `MISSING_OUT`, atau mengganti event asli untuk
   `WRONG_TIME`), hari dihitung ulang, dan audit `ATTENDANCE_CORRECTED` ditulis.
   **Batas untuk peran ini.** Admin Kehadiran memegang
   `hris.attendance.correction.admin`, bukan `correction.approve`, sehingga dapat
   meminta koreksi (untuk diri sendiri dan, melalui jalur admin, untuk karyawan
   yang dapat diakses) dan membaca antrean, tetapi tidak dapat membuka layar
   keputusan atau menyetujui.

## Koreksi admin massal {#attendance-admin-bulk-rules}

`bulkAdminCorrection` memerlukan `hris.attendance.correction.admin`, alasan
batch yang tidak kosong (`REASON_REQUIRED`), array baris (maks 200,
`BATCH_LIMIT_EXCEEDED`), dan `dryRun` opsional.

::: table {#tbl-adm-bulk-rules caption="Kontrak baris dan hasil koreksi massal"}

| Elemen         | Aturan                                                                                                                                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Field baris    | `employeeId` (wajib), `workDate` (`YYYY-MM-DD`), `correctionType` (`MISSING_IN`/`MISSING_OUT`/`WRONG_TIME`), `proposedTime` (ISO datetime), `reason` opsional (jatuh ke alasan batch), `correctsEventId` opsional |
| Validasi       | Akses karyawan, tenant, dan kepemilikan `correctsEventId` sama dengan koreksi tunggal                                                                                                                             |
| Uji coba       | Memvalidasi tiap baris; mengembalikan `{ applied, failed, dryRun: true, results }` dengan status `VALID` atau `INVALID` + kode galat; tanpa penulisan dan tanpa id batch                                          |
| Penerapan      | Tiap baris berjalan dalam `SAVEPOINT attendance_bulk_[n]`; kegagalan hanya membatalkan baris itu                                                                                                                  |
| Koreksi dibuat | `status: PENDING`, `requestedBy` = pelaku, `decidedBy` = pelaku, `decidedAt = now`, `batchId`; diterapkan via `applyApprovedCorrection` yang membuat event/tautan dan menghitung ulang hari                       |
| Hasil          | `{ batchId, dryRun: false, applied, failed, results }` dengan status per baris `APPLIED` atau `FAILED` dan kode galat                                                                                             |
| Audit          | Satu event `ATTENDANCE_CORRECTION_BATCH` per batch nyata (`entityType: AttendanceCorrectionBatch`, id batch sebagai entity, total/applied/failed/reason); tanpa event batch untuk uji coba                        |

:::

## Pengecualian dan job absensi hilang {#attendance-admin-exception-rules}

Job harian `attendance.missingPunch` (`runAttendanceMissingPunchJob`) memindai
jadwal aktif di tenant aktif dan, untuk setiap hari kerja terjadwal yang instan
akhir shift-nya pada atau sebelum `now`:

- melewati hari bila tidak ada event dapat dipakai di kedua sisi atau bila
  check-in dan check-out keduanya ada;
- membuat satu pengecualian `OPEN` bertipe `MISSING_OUT` bila hanya ada
  check-in, atau `MISSING_IN` bila hanya ada check-out, dengan deduplikasi per
  karyawan/tanggal kerja/jenis;
- menghitung ulang hari, menulis audit `ATTENDANCE_EXCEPTION_CREATED` dengan
  pelaku sistem (`userId: system`, request id `attendance.missingPunch`), dan
  memberi tahu karyawan serta manajer utama memakai templat
  `attendance.correction_required` dengan `work_date`, `employee_name`, dan
  `exception_type`.
  Status pengecualian di layar adalah `OPEN`, `PENDING`, `APPROVED`, `REJECTED`,
  `CANCELLED`; menautkan koreksi memindahkan `OPEN` ke `PENDING`. Admin Kehadiran
  dapat menyaring pengecualian berdasarkan karyawan, tanggal kerja, dan status
  serta meminta koreksi yang cocok, tetapi tidak dapat menyetujui pengecualian.

## Alur kerja, notifikasi, dan audit {#attendance-admin-audit-notifications}

::: table {#tbl-adm-workflow-audit caption="Alur kerja, notifikasi, dan event audit di sekitar kehadiran"}

| Area                   | Detail                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Alur kerja koreksi     | Definisi `ATTENDANCE_CORRECTION` hasil seed: langkah `manager` (sumber penyetuju `MANAGER`, SLA 48 jam) lalu langkah `hrd` (sumber penyetuju `ROLE` `HRIS-ROLE-003`, SLA 72 jam), `allowSelfApproval: false` |
| Penugasan task         | Mesin alur kerja menugaskan task dari definisi; keputusan dapat didelegasikan melalui `WorkflowDelegation` aktif                                                                                             |
| Templat absensi hilang | `attendance.correction_required` (IN_APP/EMAIL, EN/ID): subjek **Attendance correction required**, isi **Please correct attendance for** variabel `work_date`                                                |
| Templat cuti           | `leave.submitted`, `leave.approved`, `leave.rejected` ada untuk alur cuti (tidak digerakkan peran ini)                                                                                                       |
| Notifikasi layar       | `/notifications` mencantumkan notifikasi dalam aplikasi untuk pengguna yang masuk; akun hasil seed tidak memiliki notifikasi                                                                                 |
| Audit — lokasi         | `SITE_CREATED`, `SITE_UPDATED`, `SITE_ARCHIVED` (entity `WorkSite`, snapshot sebelum/sesudah)                                                                                                                |
| Audit — shift          | `SHIFT_CREATED`, `SHIFT_UPDATED`, `SHIFT_ARCHIVED` (entity `Shift`)                                                                                                                                          |
| Audit — jadwal         | `SCHEDULE_CREATED`, `SCHEDULE_UPDATED`, `SCHEDULE_ARCHIVED` (entity `WorkSchedule`)                                                                                                                          |
| Audit — koreksi        | `ATTENDANCE_CORRECTION_REQUESTED`, `ATTENDANCE_CORRECTION_BATCH`, `ATTENDANCE_CORRECTED`, `ATTENDANCE_CORRECTION_RESUBMITTED`                                                                                |
| Audit — event          | `ATTENDANCE_CHECKED_IN`, `ATTENDANCE_CHECKED_OUT`, `ATTENDANCE_EVENTS_INGESTED`, `DOCUMENT_UPLOADED` (foto absensi)                                                                                          |
| Audit — pengecualian   | `ATTENDANCE_EXCEPTION_CREATED` (pelaku sistem)                                                                                                                                                               |

:::

Admin Kehadiran tidak dapat membaca log audit (`hris.audit.read` tidak
dimiliki), tetapi setiap tindakan di atas tetap menulis event audit yang tidak
dapat diubah dengan pelaku, tenant, perusahaan, entity, request id, dan
snapshot sebelum/sesudah untuk auditor dan administrator platform.

## Batas token konfigurasi kebijakan {#attendance-admin-policy}

Peran memegang `hris.attendance.policy.manage`, yang label registrinya adalah
"attendance policy config (late threshold, WFH, photo, offline)". Tidak ada
layar pada build ini yang memanggil token itu, dan satu-satunya API konfigurasi
(`PATCH /api/v1/config`) memerlukan `hris.config.manage`, yang tidak dimiliki
Admin Kehadiran. Nilai yang tercantum di
[Validasi geofence, WFH, dan absensi](#attendance-admin-punch) adalah bawaan
hasil seed; mengubahnya memerlukan administrator platform/tenant. Panduan ini
mendokumentasikan batasnya alih-alih mengarang layar kebijakan.
