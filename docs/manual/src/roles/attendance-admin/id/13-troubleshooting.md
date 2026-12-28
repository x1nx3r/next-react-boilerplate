# Pemecahan masalah Admin Kehadiran {#attendance-admin-troubleshooting}

Bab ini mencakup kesalahan, daftar kosong, kontrol nonaktif, dan kasus 403 yang
dilihat Admin Kehadiran dalam pemakaian sehari-hari. Kesalahan HTTP, sesi, dan
formulir umum ada di [Kesalahan umum](#common-errors).

## 403 dan batas akses {#attendance-admin-403}

URL langsung ke halaman yang izin penjaganya tidak dimiliki peran dialihkan ke
`/403`, yang merender **Akses ditolak** dengan deskripsi **Anda tidak punya izin
untuk melihat halaman ini.** dan tombol **Kembali ke dasbor**. Aplikasi hasil
seed yang berjalan dengan masuk sebagai `attendance@example.com` mengonfirmasi:

::: table {#tbl-adm-403 caption="Kasus 403 dan tidak ditemukan untuk Admin Kehadiran"}

| Layar atau rute                                                 | Yang terjadi                                    | Alasan                                                                           |
| --------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `/approvals`                                                    | Dialihkan ke `/403`                             | Peran tidak memiliki token izin persetujuan apa pun                              |
| `/approvals/[id]` (id tak dikenal)                              | 404 **Halaman tidak ditemukan**                 | Rute berada di luar batas dan id tidak terselesaikan                             |
| `/corrections/[correctionId]/decision`                          | Dialihkan ke `/403`                             | Memerlukan `hris.attendance.correction.approve`                                  |
| `/me/leave/new`                                                 | Dialihkan ke `/403`                             | Memerlukan `hris.leave.request`                                                  |
| `/me/profile`, `/me/payslips`                                   | Dialihkan ke `/403`                             | Tidak ada `hris.self.read` untuk profil/modul diri; slip gaji butuh baca payroll |
| `/people/new`                                                   | Dialihkan ke `/403`                             | Memerlukan `hris.employee.create`                                                |
| `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit` | Dialihkan ke `/403`                             | Tidak ada administrasi identitas atau `hris.audit.read`                          |
| `/organization`                                                 | Dialihkan ke `/403`                             | Memerlukan `hris.org.read`                                                       |
| `/payroll`, `/payroll/adjustments`, `/payroll/payslips`         | Dialihkan ke `/403`                             | Memerlukan token baca payroll                                                    |
| `/hiring/vacancies` dan rute rekrutmen lain                     | Dialihkan ke `/403`                             | Memerlukan token baca rekrutmen                                                  |
| `/performance` dan rute kinerja lain                            | Dialihkan ke `/403`                             | Memerlukan token baca/kelola kinerja                                             |
| Koreksi atau kunci laporan tak dikenal                          | 404 **Halaman tidak ditemukan**                 | Data atau definisi laporan tidak ada                                             |
| Data di luar cakupan atau tenant lain                           | `FORBIDDEN_SCOPE` atau `TENANT_SCOPE_VIOLATION` | Predikat cakupan menolak data dekat dengan data                                  |

:::

## Keadaan kosong dan nonaktif {#attendance-admin-empty}

Basis hasil seed sengaja mengosongkan beberapa daftar. Tabel memetakan setiap
layar ke pesan kosongnya dan kontrol nonaktif yang wajar Anda temui.

::: table {#tbl-adm-empty-states caption="Keadaan kosong dan nonaktif untuk Admin Kehadiran"}

| Layar                                      | Pesan keadaan kosong                                                                                        | Kontrol nonaktif atau tersembunyi                                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `/attendance` Lokasi                       | **Belum ada lokasi kerja** / **Buat lokasi dengan geofence agar kehadiran dapat direkam.**                  | **Buat lokasi** keadaan kosong tampil hanya dengan `site.manage`                                                               |
| `/attendance` Shift                        | **Belum ada shift** / **Buat shift agar jadwal dapat merujuk jam kerja.**                                   | **Buat shift** tampil hanya dengan `schedule.manage`                                                                           |
| `/attendance` Jadwal                       | **Belum ada jadwal** / **Tetapkan shift dan hari kerja untuk karyawan.**                                    | **Buat jadwal** tampil hanya dengan `schedule.manage`                                                                          |
| `/attendance/days`                         | **Tidak ada hari kehadiran ditemukan.**                                                                     | Tidak ada kontrol tulis pada daftar baca ini                                                                                   |
| `/attendance/corrections`                  | **Tidak ada permintaan koreksi ditemukan.**                                                                 | Kolom **Tindakan** tersembunyi tanpa `correction.approve`; **Koreksi massal** tampil karena `correction.admin` dimiliki        |
| `/attendance/exceptions`                   | **Tidak ada pengecualian kehadiran** / **Pengecualian absensi hilang tampil di sini setelah terdeteksi.**   | Daftar baca saja                                                                                                               |
| `/corrections/bulk`                        | Tidak berlaku (formulir)                                                                                    | Kirim mengandalkan validasi server; kotak uji coba opsional                                                                    |
| `/me/attendance`                           | Riwayat **Belum ada data kehadiran** / **Kehadiran harian Anda akan tampil di sini setelah absen pertama.** | **Check-in** nonaktif saat terbuka; **Check-out** nonaktif sampai ada check-in; opsi **WFH** nonaktif saat `wfh_enabled` false |
| `/me/leave`                                | **Belum ada permintaan cuti** / **Ajukan cuti untuk melihatnya di sini.**                                   | Tidak ada tombol **Ajukan cuti** dan tanpa kontrol pembatalan (tidak memiliki `leave.request`/`leave.override`)                |
| `/notifications`                           | **Tidak ada notifikasi** / **Semua beres. Peringatan baru akan muncul di sini.**                            | **Tandai semua dibaca** nonaktif saat jumlah belum dibaca 0                                                                    |
| `/reports`                                 | **Tidak ada laporan tersedia** / **Peran Anda saat ini tidak memiliki laporan yang dapat dilihat.**         | —                                                                                                                              |
| `/reports/[key]`                           | **Tidak ada baris yang cocok** dengan **Hapus filter** saat filter aktif                                    | Ekspor nonaktif pada laporan sensitif tanpa `hris.export`                                                                      |
| `/reports/employee.directory`              | Memiliki 12 baris pada basis hasil seed; kolom sensitif disamarkan                                          | Ekspor nonaktif dengan **Laporan sensitif ini juga memerlukan izin ekspor sensitif.**                                          |
| `/reports/performance.rating_distribution` | 0 baris; **Rating** disamarkan                                                                              | Ekspor nonaktif dengan petunjuk sensitif yang sama                                                                             |
| `/exports`                                 | **Belum ada pekerjaan ekspor** / **Minta ekspor dari laporan atau dari halaman ini.**                       | **Unduh** nonaktif kecuali artefak siap; artefak kedaluwarsa menampilkan **Artefak ekspor ini sudah kedaluwarsa.**             |
| `/people`                                  | **Belum ada karyawan** / **Karyawan yang cocok dengan filter akan muncul di sini.**                         | Tombol Karyawan baru tersembunyi; baris lain tersamar                                                                          |
| `/settings/security`                       | 2FA **Nonaktif** pada seed bersih                                                                           | **Aktifkan 2FA** aktif; nonaktifkan tersembunyi sampai diaktifkan                                                              |

:::

## Pesan validasi formulir {#attendance-admin-validation}

Formulir sisi klien memvalidasi dengan Zod dan menerjemahkan pesan field
melalui `translateFieldError`. Tabel mencantumkan pesan yang dipakai formulir
Admin Kehadiran.

::: table {#tbl-adm-validation caption="Pesan validasi formulir pada layar Admin Kehadiran"}

| Kunci validasi                          | Pesan (ID)                                                     | Tempat muncul                                    |
| --------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------ |
| `validation.required`                   | Kolom ini wajib diisi.                                         | Input wajib pada formulir lokasi/shift/jadwal    |
| `validation.maxLength`                  | Nilai ini terlalu panjang.                                     | Nama/alamat/kode/alasan melebihi maksimum        |
| `validation.invalid`                    | Pilih nilai yang valid.                                        | Fallback enum jenis koreksi                      |
| `validation.dateRange`                  | Tanggal akhir harus sama dengan atau setelah tanggal mulai.    | Formulir cuti (tidak dapat dijangkau peran ini)  |
| `validation.nameLength`                 | Nama harus antara 2 dan 120 karakter.                          | Nama profil                                      |
| `validation.email`                      | Masukkan alamat email yang valid.                              | Email profil                                     |
| `validation.passwordLength`             | Kata sandi harus antara 8 dan 128 karakter.                    | Kata sandi baru                                  |
| `validation.passwordMismatch`           | Kata sandi tidak cocok.                                        | Konfirmasi kata sandi                            |
| `attendance.field.invalidNumber`        | Masukkan angka yang valid.                                     | Menit istirahat dan toleransi terlambat          |
| `attendance.field.invalidCoordinates`   | Masukkan lintang dan bujur yang valid bersamaan.               | Pasangan lintang/bujur lokasi                    |
| `attendance.field.invalidRadius`        | Radius harus bilangan bulat positif.                           | Radius lokasi                                    |
| `attendance.field.invalidTime`          | Masukkan waktu yang valid (HH:MM).                             | Jam mulai/selesai shift                          |
| `attendance.field.invalidTimeWindow`    | Jam selesai harus setelah jam mulai.                           | Shift bukan semalam yang berakhir sebelum mulai  |
| `attendance.field.invalidCrossMidnight` | Shift yang melewati tengah malam harus berakhir sebelum mulai. | Shift semalam dengan selesai >= mulai            |
| `attendance.field.invalidDate`          | Masukkan tanggal yang valid.                                   | Tanggal berlaku jadwal dan tanggal kerja koreksi |
| `attendance.field.effectivePeriod`      | Berlaku sampai harus pada atau setelah berlaku mulai.          | Periode berlaku jadwal                           |
| `attendance.field.workDaysRequired`     | Pilih setidaknya satu hari kerja.                              | Hari kerja jadwal                                |
| `attendance.field.invalidHours`         | Masukkan jam yang valid antara 0 dan 24.                       | Field jam cuti (tidak dapat dijangkau peran ini) |

:::

## Kode kesalahan {#attendance-admin-error-codes}

Kesalahan server diberi kode dalam `DomainError`/`ModuleError` dan dirender
melalui `resolveAttendanceActionError`. Tabel mengelompokkan setiap kode yang
dapat muncul pada layar atau panggilan API Admin Kehadiran, dengan status HTTP
yang diangkat layanan domain dan pesan terlokalisasi yang ditampilkan.

::: table {#tbl-adm-error-codes-1 caption="Kode kesalahan kehadiran (1 dari 2)"}

| Kode                        | HTTP | Pemicu                                                                                              | Pesan (ID)                                                             |
| --------------------------- | ---- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `VALIDATION_FAILED`         | 422  | Kegagalan Zod/skema, rentang tanggal tidak valid, geofence atau jendela shift tidak valid           | Periksa nilai yang dimasukkan lalu coba lagi.                          |
| `NOT_FOUND`                 | 404  | Lokasi, shift, jadwal, koreksi, atau karyawan tidak ada                                             | Data tidak ditemukan.                                                  |
| `UNAUTHORIZED`              | 401  | Sesi/identitas pelaku hilang                                                                        | Silakan masuk untuk melanjutkan.                                       |
| `FORBIDDEN_SCOPE`           | 403  | Izin atau cakupan tidak mencakup data, atau penyamaran hanya baca                                   | Peran atau cakupan Anda tidak mencakup data ini.                       |
| `TENANT_SCOPE_VIOLATION`    | 403  | Perusahaan atau data milik tenant lain                                                              | Data milik tenant lain.                                                |
| `CONFLICT_STATE`            | 409  | Status data tidak mengizinkan tindakan (sudah diputuskan, task hilang, absensi ganda)               | Status data tidak mengizinkan tindakan ini.                            |
| `IDEMPOTENCY_CONFLICT`      | 409  | Kunci idempotensi sama diulang dengan payload berbeda                                               | Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi. |
| `SITE_IN_USE`               | 409  | Mengarsipkan/mengubah lokasi yang dirujuk event kehadiran                                           | Lokasi ini dipakai oleh data kehadiran dan tidak dapat diarsipkan.     |
| `SHIFT_IN_USE`              | 409  | Mengarsipkan/menonaktifkan shift yang dipakai jadwal aktif                                          | Shift ini dipakai oleh jadwal aktif dan tidak dapat dinonaktifkan.     |
| `SHIFT_CODE_CONFLICT`       | 409  | Membuat/mengubah shift dengan kode tenant yang sudah ada                                            | Shift dengan kode ini sudah ada.                                       |
| `SCHEDULE_OVERLAP`          | 409  | Periode jadwal aktif tumpang tindih dengan periode karyawan                                         | Karyawan ini sudah memiliki periode jadwal yang tumpang tindih.        |
| `CORRECTION_WINDOW_EXPIRED` | 422  | Tanggal kerja lebih tua dari `correction_window_days` (bawaan 7)                                    | Tanggal ini berada di luar jendela koreksi.                            |
| `CORRECTION_ALREADY_EXISTS` | 409  | Koreksi menunggu ada untuk karyawan, tanggal kerja, dan jenis sama                                  | Koreksi yang menunggu sudah ada untuk tanggal dan jenis ini.           |
| `BATCH_LIMIT_EXCEEDED`      | 422  | Batch koreksi massal lebih dari 200 baris                                                           | Batch melebihi batas maksimum 200 baris.                               |
| `SELF_APPROVAL_FORBIDDEN`   | 403  | Pengaju mencoba memutuskan koreksinya sendiri                                                       | Anda tidak dapat menyetujui permintaan sendiri.                        |
| `COMMENT_REQUIRED`          | 422  | Keputusan tolak/kembalikan tanpa komentar                                                           | Komentar diperlukan untuk keputusan ini.                               |
| `REASON_REQUIRED`           | 422  | Batch massal tanpa alasan                                                                           | Alasan diperlukan.                                                     |
| `RANGE_TOO_LARGE`           | 422  | Rentang tanggal hari/event/koreksi kehadiran lebih dari 366 hari (pengecualian tanpa batas rentang) | Rentang tanggal yang diminta terlalu besar.                            |

:::

::: table {#tbl-adm-error-codes-2 caption="Kode kesalahan kehadiran (2 dari 2)"}

| Kode                         | HTTP | Pemicu                                                                    | Pesan (ID)                                                           |
| ---------------------------- | ---- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `EMPLOYMENT_INACTIVE`        | 409  | Absensi/event untuk karyawan yang status/kepegawaiannya tidak aktif       | Karyawan tidak aktif.                                                |
| `GEOFENCE_NOT_CONFIGURED`    | 422  | Absensi WFO saat lokasi aktif tidak memiliki lintang/bujur valid          | Lokasi kerja belum memiliki geofence.                                |
| `OUTSIDE_GEOFENCE`           | 422  | Absensi WFO lebih jauh dari radius + akurasi GPS lokasi                   | Absensi berada di luar geofence lokasi.                              |
| `WFH_NOT_ELIGIBLE`           | 422  | Absensi WFH saat `wfh_enabled` tidak true                                 | Kerja dari rumah tidak tersedia untuk karyawan ini.                  |
| `WFH_QUOTA_EXCEEDED`         | 422  | Hari WFH bulan ini sudah mencapai `wfh_monthly_quota_days`                | Kuota kerja dari rumah bulan ini sudah habis.                        |
| `CAMERA_PERMISSION_REQUIRED` | 422  | Absensi saat `photo_required` true tanpa foto                             | Foto diperlukan untuk absensi ini.                                   |
| `NO_OPEN_CHECK_IN`           | 409  | Check-out tanpa check-in terbuka                                          | Belum ada check-in yang terbuka untuk check-out.                     |
| `INSUFFICIENT_LEAVE_BALANCE` | 422  | Permintaan cuti melebihi saldo tersedia (formulir cuti)                   | Saldo cuti tersedia tidak mencukupi.                                 |
| `LEAVE_OVERLAP`              | 409  | Permintaan cuti tumpang tindih dengan permintaan yang ada (formulir cuti) | Sudah ada permintaan cuti yang tumpang tindih pada tanggal tersebut. |
| `OVERRIDE_FORBIDDEN`         | 403  | Override cuti tanpa izin dan alasan (formulir cuti)                       | Izin override cuti dan alasan diperlukan.                            |
| `ATTACHMENT_REQUIRED`        | 422  | Permintaan cuti yang memerlukan lampiran tanpa lampiran (formulir cuti)   | Lampiran diperlukan untuk permintaan cuti ini.                       |
| `LEAVE_TYPE_INACTIVE`        | 422  | Jenis cuti nonaktif (formulir cuti)                                       | Jenis cuti tidak aktif.                                              |
| `LEAVE_TYPE_NOT_ELIGIBLE`    | 422  | Jenis cuti tidak memenuhi syarat tipe kepegawaian (formulir cuti)         | Jenis cuti tidak memenuhi syarat untuk tipe kepegawaian ini.         |
| `NO_WORKING_DAYS`            | 422  | Rentang cuti tanpa hari kerja (formulir cuti)                             | Rentang yang dipilih tidak memiliki hari kerja.                      |
| `BACKDATING_NOT_ALLOWED`     | 422  | Cuti mundur saat tidak diizinkan (formulir cuti)                          | Permintaan cuti mundur tidak diizinkan.                              |
| `DUPLICATE_LEAVE_TYPE`       | 409  | Kode jenis cuti ganda (pengelolaan kebijakan)                             | Jenis cuti dengan kode ini sudah ada.                                |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | 422  | Jenis dokumen lampiran belum dikonfigurasi (formulir cuti)                | Jenis dokumen lampiran belum dikonfigurasi.                          |

:::

## FAQ {#attendance-admin-faq}

**Mengapa saya melihat `••••` di direktori dan profil karyawan?** Penyamaran
kolom menyelesaikan grup identitas, kontak, administratif, keluarga/pendidikan,
statutori, dan bank ke visibilitas diri sendiri, HR, atau manajer. Peran ini
memiliki `hris.employee.read` tetapi bukan HR/manajer, sehingga hanya baris
Anda sendiri (`STC-00010`) yang tidak tersamar; kolom statutori dan bank tetap
tersamar bahkan untuk diri sendiri karena `hris.statutory.view` tidak dimiliki.
Penyamaran adalah penjaga tampilan, bukan kesalahan izin.
**Mengapa tautan Tinjau pada koreksi tidak ada?** Meninjau koreksi memerlukan
`hris.attendance.correction.approve`. Kolom tindakan dan rute keputusan sama-sama
dijaga token itu; hanya `hris.attendance.correction.admin` (jalur massal dan
admin) yang diberikan.
**Mengapa saya tidak dapat mengarsipkan `Day Shift`, sedangkan `STC HQ` dan
`Night Shift` dapat?** `SHIFT_IN_USE` hanya muncul untuk shift yang dirujuk
jadwal aktif: pada basis hasil seed hanya `DAY` yang dirujuk jadwal `STC-00008`,
sehingga mengarsipkan `DAY` gagal sedangkan `NIGHT` berhasil. `SITE_IN_USE`
hanya muncul untuk lokasi yang dirujuk event kehadiran: basis hasil seed tidak
memiliki event kehadiran, sehingga `STC HQ` berhasil diarsipkan sampai ada event
yang merujuknya. Arsipkan atau hapus data yang merujuk terlebih dahulu.
**Mengapa `/attendance/days` menampilkan "Tidak ada hari kehadiran
ditemukan" pada basis hasil seed?** Hari adalah baris terhitung; basis hasil
seed tidak memuat hari kehadiran dan jendela bawaan adalah 30 hari terakhir
berakhir hari ini. Absensi membuat atau menghitung ulang hari, tetapi
`employee@example.com` adalah satu-satunya jadwal hasil seed dan akun demo
sendiri tidak memiliki jadwal: tanpa jadwal dan tanpa event, hari kerja yang
sudah lewat dihitung **Tidak hadir** (ABSENT), hari bukan kerja **Libur**
(HOLIDAY), dan hari ini sebelum hari ditutup **Menunggu** (PENDING);
**Pengecualian** (EXCEPTION) baru muncul setelah ada event yang dapat dipakai
pada hari tanpa jadwal (atau absensi satu sisi setelah hari ditutup pada hari
berjadwal).
**Apa yang diubah "melewati tengah malam"?** Itu mengatribusikan absensi dini
hari ke tanggal kalender sebelumnya (tanggal mulai shift) dan menghitung akhir
shift pada hari lokal berikutnya. Jam selesai harus sebelum jam mulai.
**Di mana layar konfigurasi kebijakan kehadiran?** Tidak ada pada build ini.
`hris.attendance.policy.manage` diberikan, tetapi nilai kebijakan kehadiran
berada pada konfigurasi hasil seed (`late_tolerance_minutes`, `photo_required`,
`geofence_radius_m`, `correction_window_days`, `wfh_enabled`,
`wfh_monthly_quota_days`, `holidays`, `offline_enabled`) dan `/api/v1/config`
memerlukan `hris.config.manage`, yang tidak dimiliki peran ini.
**Mengapa Ekspor nonaktif pada laporan direktori karyawan?** Laporan itu
ditandai sensitif dan memerlukan `hris.export` selain `hris.report.export`.
Peran ini hanya memiliki `hris.report.export`, sehingga dialog menampilkan
petunjuk izin sensitif.
**Dapatkah saya melihat log audit?** Tidak. Membaca audit memerlukan
`hris.audit.read` dan grup Administrasi tersembunyi untuk peran ini; tindakan
yang Anda lakukan tetap menulis event audit (`SITE_CREATED`, `SHIFT_UPDATED`,
`ATTENDANCE_CORRECTION_REQUESTED`, `ATTENDANCE_CORRECTION_BATCH`, dan
sebagainya) untuk dibaca auditor.
**Mengapa halaman permintaan cuti saya hanya baca?** Peran hanya memegang
`hris.leave.read`. `/me/leave` menampilkan saldo dan permintaan Anda sendiri;
mengajukan cuti memerlukan `hris.leave.request` dan membatalkan memerlukan
`hris.leave.request` atau `hris.leave.override`, yang keduanya tidak diberikan.
