# Pemecahan masalah Auditor {#auditor-troubleshooting}

Gunakan bab ini saat layar mengalihkan ke `/403`, daftar tampak kosong, ekspor
tidak dapat diunduh atau filter mengembalikan error. Bab ini mendaftar
penyebab yang berlaku untuk peran Auditor dan menautkan
[Kesalahan umum](#common-errors) serta [Glosarium](#glossary).

## Pemecahan masalah 403 dan cakupan {#auditor-ts-403}

Redirect `/403` berarti guard halaman atau layanan menolak peran, cakupan
record atau izin khusus tab. Ini bukan error sementara; coba ulang tidak akan
mengubah hasil kecuali administrator mengubah peran.

::: table {#tbl-ts-403-routes caption="Gejala 403 umum dan penyebabnya"}

| Gejala                                                                                               | Penyebab umum                                                                                                                 | Tindakan                                                                    |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `/admin/access` → `/403`                                                                             | Tidak ada `hris.identity.access.manage`                                                                                       | Gunakan Peran → **Lihat peran**; minta Admin Tenant mengubah cakupan        |
| `/approvals` → `/403`                                                                                | Tidak ada token approval (`leave.approve`, `attendance.correction.approve`, `developmentplan.approve`, `payroll.run.approve`) | Arahkan approval ke approver pemilik; Auditor tidak dapat menyetujui        |
| `/people/new` → `/403`                                                                               | Tidak ada `hris.employee.create`                                                                                              | Minta HR Admin membuat karyawan                                             |
| `/me/leave/new` → `/403`                                                                             | Tidak ada `hris.leave.request`                                                                                                | Pengajuan cuti di luar peran Auditor                                        |
| `/corrections/bulk` atau `/corrections/[id]/decision` → `/403`                                       | Tidak ada `attendance.correction.admin` atau `attendance.correction.approve`                                                  | Minta Admin Kehadiran atau approver                                         |
| `/performance`, `/performance/cycles/[id]`, `/performance/team`, `/performance/development` → `/403` | Token manajemen siklus, kalibrasi atau penilaian tim tidak ada                                                                | Gunakan `/performance/my`, `/performance/competency`, `/performance/career` |
| `/performance/competency?tab=frameworks` atau `?tab=mappings` → `/403`                               | Tidak ada `competency.framework.manage` atau `mapping.manage`                                                                 | Tetap di tab hasil gap                                                      |
| `/performance/my?tab=self` atau `?tab=peers` → `/403`                                                | Tidak ada `performance.assessment.self` atau `peer`                                                                           | Gunakan tab tujuan dan hasil                                                |
| Detail karyawan atau slip gaji → `/403`                                                              | Record milik tenant lain (`TENANT_SCOPE_VIOLATION`) atau di luar cakupan                                                      | Pastikan record milik tenant STC; lintas tenant dilarang                    |
| API → 403 `FORBIDDEN_SCOPE` atau `TENANT_SCOPE_VIOLATION`                                            | Token tidak ada atau record lintas tenant                                                                                     | Periksa token di [Token izin](#auditor-permission-tokens)                   |

:::

## Daftar kosong yang memang diharapkan {#auditor-ts-empty}

Seed membuat master data dasar, 12 pengguna demo dan 12 karyawan, tetapi tidak
membuat transaksi di sebagian besar modul. Daftar kosong bukan error bila teks
bantuannya sesuai state seed.

::: table {#tbl-ts-empty caption="State kosong seed dan data referensi terisi"}

| Layar                                                                   | State seed                                                                               | Penjelasan                                                            |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `/admin/audit`                                                          | _Tidak ada audit event yang cocok_                                                       | Seed tidak membuat audit event; event muncul setelah penulisan server |
| `/exports`                                                              | _Belum ada job ekspor_                                                                   | Tidak ada job di seed; minta dari laporan                             |
| `/payroll`                                                              | _Belum ada periode_ / _Belum ada proses_                                                 | Seed membuat komponen gaji dan kompensasi, bukan periode/proses       |
| `/payroll/adjustments`                                                  | _Belum ada penyesuaian_                                                                  | Belum ada proses final untuk disesuaikan                              |
| `/payroll/payslips` dan `/me/payslips`                                  | _Belum ada slip gaji_                                                                    | Slip dibuat saat proses difinalisasi                                  |
| `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions` | Pesan daftar kosong                                                                      | Seed membuat situs, shift dan satu jadwal, bukan hari kehadiran       |
| `/me/leave` dan `/me/payslips`                                          | Daftar kosong; 3 kartu saldo cuti ada                                                    | Saldo cuti seed: Tahunan 12, Sakit 0, Tanpa Bayar 0                   |
| `/hiring/*`                                                             | _Belum ada lowongan_, _Tidak ada kandidat_, _Tidak ada wawancara_, _Tidak ada penawaran_ | Seed tidak membuat transaksi rekrutmen                                |
| `/performance/my`, `/competency`, `/career`                             | _Belum ada siklus terbit_, _Belum ada gap_, _Belum ada jalur karier_                     | Seed tidak membuat siklus, gap atau jalur karier                      |
| `/notifications`                                                        | _Tidak ada notifikasi_                                                                   | Seed tidak membuat pesan notifikasi untuk Auditor                     |
| `/people`, `/admin/users`, `/admin/roles`                               | 12 karyawan, 12 pengguna, 12 peran                                                       | Daftar ini terisi di seed                                             |
| `/organization`                                                         | 5 unit, 5 posisi, master                                                                 | Pohon organisasi dan data referensi terisi                            |

:::

## Validasi dan kode kesalahan {#auditor-ts-validation}

Pelaporan memakai kode error bertipe yang dipetakan ke pesan terlokalisasi.
Tabel berikut mendaftar kode yang dapat ditemui Auditor, status HTTP dan
remediasinya.

::: table {#tbl-ts-error-codes-1 caption="Error validasi dan resource di layar Auditor"}

| Kode                               | HTTP | Muncul di                                                                      | Remediasi                                                                                                       |
| ---------------------------------- | ---- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`                | 422  | Filter laporan, dialog ekspor, tanggal filter audit, form koreksi, form profil | Perbaiki field yang ditandai; tanggal harus valid; filter angka integer; tanggal koreksi tidak boleh masa depan |
| `FILTER_NOT_ALLOWED`               | 422  | URL laporan atau permintaan ekspor dengan filter tak didukung                  | Hapus parameter; filter yang diizinkan ada di halaman laporan                                                   |
| `RANGE_TOO_LARGE`                  | 422  | Rentang tanggal laporan lebih dari 366 hari                                    | Persempit `from`/`to` atau aliasnya hingga ≤366 hari                                                            |
| `REPORT_NOT_FOUND`                 | 404  | Key laporan tak dikenal atau permintaan ekspor key tak dikenal                 | Gunakan salah satu dari 13 key di [Referensi laporan](#auditor-wf-report-reference)                             |
| `REPORT_VIEW_CONFLICT`             | 409  | Menyimpan tampilan dengan nama duplikat                                        | Pilih nama lain                                                                                                 |
| `NOT_FOUND`                        | 404  | Id karyawan, slip, proses, lowongan, kandidat atau job ekspor tak dikenal      | Kembali ke daftar dan buka record yang ada                                                                      |
| `CONFLICT_STATE`                   | 409  | Notifikasi sudah dibaca atau entitas berubah                                   | Muat ulang lalu ulangi aksi baca                                                                                |
| `IDEMPOTENCY_CONFLICT`             | 409  | ID permintaan sama dipakai dengan payload berbeda                              | Muat ulang lalu kirim lagi; klien membuat ID baru                                                               |
| `FORBIDDEN_SCOPE`                  | 403  | Izin hilang atau record di luar cakupan                                        | Lihat [Pemecahan masalah 403](#auditor-ts-403)                                                                  |
| `TENANT_SCOPE_VIOLATION`           | 403  | Record milik tenant lain                                                       | Gunakan hanya record tenant STC                                                                                 |
| `FIELD_RESTRICTED`                 | 403  | Menulis field terbatas lewat API                                               | Gunakan field swalayan di UI                                                                                    |
| `UNAUTHORIZED` / `SESSION_REVOKED` | 401  | Sesi hilang, kedaluwarsa atau dicabut                                          | Masuk lagi di `/login`                                                                                          |

:::

::: table {#tbl-ts-error-codes-2 caption="Error ekspor, unduhan dan operasional"}

| Kode                        | HTTP | Muncul di                                                 | Remediasi                                              |
| --------------------------- | ---- | --------------------------------------------------------- | ------------------------------------------------------ |
| `EXPORT_NOT_READY`          | 409  | Tombol unduh atau token sebelum job DONE                  | Tunggu job Siap lalu muat ulang Ekspor                 |
| `EXPORT_EXPIRED`            | 410  | Artefak melewati retensi (bawaan 24 jam)                  | Minta job ekspor baru                                  |
| `URL_EXPIRED`               | 403  | URL bertanda tangan lebih dari 5 menit                    | Kembali ke Ekspor dan pilih Unduh untuk token baru     |
| `EXPORT_FORMAT_UNSUPPORTED` | 422  | Format selain CSV atau HTML                               | Pilih CSV atau HTML                                    |
| `RATE_LIMITED`              | 429  | Percobaan auth atau konfirmasi kata sandi berulang        | Tunggu minimal satu menit                              |
| `AUDIT_UNAVAILABLE`         | 503  | Penulisan audit tidak tersedia; tulis gagal tertutup      | Coba lagi atau hubungi operasi; jangan lewati audit    |
| `INTERNAL_ERROR`            | 500  | Kegagalan server tak terduga                              | Coba sekali lagi; catat path, waktu dan request id     |
| `CORRECTION_ALREADY_EXISTS` | 409  | Koreksi pending duplikat untuk karyawan/tanggal/tipe sama | Buka koreksi kehadiran saya untuk permintaan yang ada  |
| `CORRECTION_WINDOW_EXPIRED` | 422  | Tanggal koreksi lebih lama dari jendela (bawaan 7 hari)   | Pilih tanggal dalam jendela atau minta Admin Kehadiran |

:::

## Pemecahan masalah ekspor dan unduhan {#auditor-ts-export-errors}

- **Tombol Ekspor nonaktif** — periksa alasan di bawah header. Auditor biasanya
  tidak melihat alasan karena memegang `hris.report.export`, `hris.export` dan
  token baca semua laporan. Alasan yang mungkin: _Anda memerlukan izin untuk
  meminta ekspor_, _Laporan sensitif ini juga memerlukan izin ekspor sensitif_
  atau _Ekspor tidak tersedia untuk filter ini_.
- **Job tertahan di Antre** — job menunggu `export.process` dijalankan; jangan
  ubah basis data, minta operasi menjalankan job runner internal.
- **Job Gagal** — lencana destruktif dan error terlokalisasi tampil di bawah.
  Jalankan ulang laporan dan minta ekspor baru; bila error sama berulang,
  catat key laporan dan filter untuk operasi.
- **Unduhan membuka JSON error** — 401/403/404/410 dari `/api/v1/files/<token>`
  berarti token kedaluwarsa, job belum siap, job kedaluwarsa atau prinsipal
  kehilangan izin. Kembali ke Ekspor dan muat ulang.
- **Jumlah baris berbeda dari halaman laporan** — job mengeksekusi ulang query
  saat diproses dengan cakupan dan filter terkini; jumlah baris job adalah
  acuan artefak tersebut.

## Pemecahan masalah pengaturan dan keamanan {#auditor-ts-settings}

::: table {#tbl-ts-settings-errors caption="Pesan profil, kata sandi dan dua faktor"}

| Gejala                                | Penyebab                                        | Perbaikan                                                  |
| ------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------- |
| Error email `validation.email`        | Alamat tidak valid                              | Masukkan email seperti `auditor@example.com`               |
| _Email itu sudah dipakai_             | Akun lain memakai email                         | Gunakan alamat unik; minta Admin Tenant bila akun duplikat |
| Error nama `validation.nameLength`    | Nama <2 atau >120 karakter                      | Isi 2–120 karakter                                         |
| Validasi telepon/jabatan              | Telepon >40 atau jabatan >120                   | Persingkat nilai                                           |
| _Kata sandi Anda salah_               | Kata sandi saat ini tidak cocok                 | Masukkan ulang; gunakan Lupa kata sandi bila lupa          |
| Error konfirmasi kata sandi           | Konfirmasi tidak sama atau aturan panjang gagal | Samakan kedua field dan penuhi kebijakan panjang           |
| _Terlalu banyak percobaan_            | Rate limit setelah gagal berulang               | Tunggu satu menit lalu ulangi                              |
| _Kode itu tidak valid_                | Kode TOTP di luar jendela waktu atau salah      | Tunggu kode 6 digit berikutnya                             |
| _Kata sandi Anda salah_ di dialog 2FA | Konfirmasi kata sandi gagal                     | Masukkan ulang kata sandi akun                             |

:::

## Pemecahan masalah masking {#auditor-ts-masking}

- **Mengapa direktori menampilkan `••••` untuk semua kecuali saya?** Auditor
  punya `hris.employee.read` tanpa `hris.employee.update` (flag HR), tanpa
  bawahan langsung (flag manajer) dan hanya subjek record karyawan sendiri.
  Kebijakan masking menyembunyikan identitas, kontak, keluarga/darurat/
  pendidikan dan administratif untuk baris lain.
- **Mengapa NIK, NPWP, BPJS, bank, nomor dan pemilik rekening bermasker pada
  profil sendiri?** Peran tidak punya `hris.statutory.view`.
- **Mengapa gaji bruto, neto, potongan dan varians hilang?** Peran tidak punya
  `hris.salary.view`. Kolom laporan dihilangkan dan disebut di alert; nilai
  slip tampil `••••`.
- **Mengapa alert laporan menyebut field yang terlihat di baris saya?** Alert
  mengagregasi semua field yang bermasker di baris mana pun; sel tetap terlihat
  bila backend mengembalikan nilai.
- **Dapatkah Auditor meminta unmask?** Masking berbasis izin; minta Admin
  Tenant meninjau peran/cakupan. Auditor tidak dapat mengubah peran sendiri.

## Pertanyaan umum {#auditor-ts-faq}

**Dapatkah Auditor mengubah atau menghapus audit event?** Tidak. `/admin/audit`
read-only dan API tidak punya jalur hapus/ubah audit event.

**Bagaimana mengekspor log audit?** Buka **Laporan → Audit events**
(`/reports/audit.events`), atur filter, pilih **Ekspor**, pilih CSV atau HTML,
lalu unduh artefak siap dari **Ekspor** dalam 24 jam.

**Laporan apa saja yang dapat dilihat Auditor?** Semua 13 key seed:
`employee.directory`, `employee.headcount`, `attendance.recap`,
`leave.balances`, `leave.recap`, `payroll.summary`, `payroll.variance`,
`hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution`,
`performance.competency_gap`, `identity.access_review` dan `audit.events`.

**Mengapa `/performance/team` ada di keluaran cakupan tetapi dialihkan ke
403?** Alat cakupan statis mencatat token guard pertama
(`hris.performance.cycle.read`); halaman juga butuh
`hris.performance.assessment.manager` atau `hris.performance.goal.manage`. Lihat
[Metode dan hasil cakupan](#auditor-coverage-method).

**Mengapa log audit kosong?** Seed tidak membuat audit event. Setelah
penulisan teraudit terjadi (misalnya permintaan ekspor), event muncul dan
filter serta detail berfungsi.

**Dapatkah saya melihat nominal slip gaji sendiri?** Akses slip memakai
`hris.payroll.payslip.read`; aturan detail penggajian menerapkan masker
`hris.salary.view` untuk Auditor. Seed tidak punya slip dan detail slip
menampilkan pemberitahuan masking.

**Apa yang terjadi saat mengubah email di Pengaturan → Profil?** Email akun
diperbarui, verifikasi direset dan aplikasi mengirim email verifikasi lewat
transport yang dikonfigurasi. Bila SMTP belum dikonfigurasi, pembaruan profil
tetap berhasil dan kegagalan kirim dicatat di log.

**Dapatkah memakai API langsung?** Ya dalam izin dan cakupan tenant. Endpoint
baca berperilaku seperti layar; endpoint tulis di luar swalayan mengembalikan
`FORBIDDEN_SCOPE`. URL unduhan bertanda tangan berumur pendek dan khusus.

**Mengapa tombol unduh ekspor kadang tetap nonaktif?** Job harus `DONE` dengan
kunci penyimpanan yang belum kedaluwarsa. Job Antre, Berjalan, Gagal atau
Kedaluwarsa menonaktifkan tombol dengan alasan.

**Berapa baris bawaan?** Halaman log audit 50 event per halaman; Ekspor 20 job
per halaman; laporan memakai batas query masing-masing (misalnya audit.events
bawaan 200 dan maksimum 200).

**Dapatkah melihat data tenant lain?** Tidak. Cakupan bawaan `TENANT` untuk
tenant STC; record lintas tenant mengembalikan `TENANT_SCOPE_VIOLATION` (403)
atau 404 tergantung endpoint.

**Apakah Auditor punya aksi tulis?** Hanya swalayan akun sendiri: profil, kata
sandi, 2FA, tampilan, locale, notifikasi, punch/koreksi kehadiran sendiri,
tampilan laporan dan permintaan ekspor. Tidak ada penulisan record bisnis,
penggajian, identitas, rekrutmen, kinerja atau konfigurasi.

## Cara melaporkan error {#auditor-ts-report-error}

Sertakan path halaman, akun yang masuk, versi dasar di sampul, teks atau kode
error persis, request id dari respons error atau detail audit, serta filter atau
id record yang dipakai. Bandingkan halaman dengan
[Matriks halaman terjangkau](#auditor-reachable-core) dan
[Rute terlarang](#auditor-forbidden-routes) sebelum melaporkan cacat.
