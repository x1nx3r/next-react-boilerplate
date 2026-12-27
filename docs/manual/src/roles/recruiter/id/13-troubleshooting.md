# Pemecahan masalah Recruiter {#recruiter-troubleshooting}

Bab ini mencantumkan kesalahan, status kosong, aturan validasi, dan batas 403
yang dapat ditemui dengan akun Recruiter hasil seed, plus jawaban pertanyaan
umum dan peta serah terima untuk aksi yang tidak dapat dilakukan Recruiter.
Lihat juga [Kesalahan umum](#common-errors) untuk panduan HTTP dan sesi
bersama.

## Mengapa layar dialihkan ke /403 {#recruiter-403-causes}

Setiap penjaga halaman gagal tertutup dan mengalihkan ke `/403`. Server action
mengembalikan `errors.forbidden` (`Anda tidak punya izin untuk melakukan itu.`
/ `You do not have permission to do that.`) dan API mengembalikan HTTP 403
dengan `FORBIDDEN_SCOPE` atau `TENANT_SCOPE_VIOLATION`.

::: table {#tbl-recruiter-403-causes caption="Penyebab 403 Recruiter dan penyelesaiannya"}

| Layar atau endpoint                                                                          | Pemeriksaan atau penyebab yang hilang                                             | Penyelesaian                                                                    |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `/exports`                                                                                   | Memerlukan `hris.report.view` DAN (`hris.report.export` ATAU `hris.audit.read`)   | Minta izin ekspor dari administrator; Recruiter tidak dapat membuka halaman ini |
| `/people`, `/organization`, `/me/*`, `/attendance`, `/payroll`, `/performance`, `/approvals` | Peran tidak memiliki token baca modul                                             | Gunakan panduan peran pemilik atau minta peran berbeda                          |
| `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit`                              | Peran tidak memiliki `hris.identity.*` atau `hris.audit.read`                     | Administrator identitas atau audit memiliki layar ini                           |
| `/reports/{deniedKey}`                                                                       | Izin definisi laporan tidak dimiliki                                              | Hanya empat laporan recruiter yang terlihat                                     |
| `/hiring/vacancies/{id}` atau `/hiring/candidates/{id}`                                      | Catatan milik perusahaan lain atau di luar cakupan                                | Gunakan catatan perusahaan STC; cakupan tidak melintasi perusahaan              |
| Aksi kartu penilaian wawancara                                                               | Karyawan recruiter bukan pewawancara yang ditugaskan dan bukan manajer perekrutan | Minta pewawancara atau manajer perekrutan mengirim kartu penilaian              |
| `PATCH /api/v1/hiring/config`                                                                | Memerlukan `hris.hiring.config.manage` atau `hris.hiring.portal.manage`           | Konfigurasi perekrutan hanya-baca untuk Recruiter                               |
| Endpoint portal kandidat                                                                     | Tipe akun sesi `RECRUITER`, bukan `CANDIDATE`                                     | Gunakan akun kandidat yang dibuat lewat endpoint pendaftaran publik             |
| Opsi berbagi tampilan tersimpan                                                              | Memerlukan `hris.report.catalog.manage`                                           | Simpan tampilan sebagai pribadi                                                 |
| Gaji penawaran disamarkan                                                                    | Memerlukan `hris.salary.view`                                                     | Visibilitas gaji dikendalikan izin bidang                                       |
| Dialog kartu penilaian tidak terbuka                                                         | `hris.hiring.scorecard.submit` tidak ada atau baca kandidat tidak ada             | Minta token yang hilang; tombol disembunyikan tanpa token                       |

:::

## Status kosong {#recruiter-empty-states}

Basis data hasil seed dimulai dengan nol catatan perekrutan, nol notifikasi,
nol peristiwa audit, nol pekerjaan ekspor, dan nol tampilan tersimpan. Status
kosong berikut adalah perilaku yang diharapkan pada baseline.

::: table {#tbl-recruiter-empty-states caption="Status kosong hasil seed pada layar Recruiter"}

| Layar                     | Judul kosong (ID / EN)                                                              | Teks pembantu (ID / EN)                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Dasbor                    | Tidak ada daftar; kartu profil sendiri selalu tampil                                | Bidang profil menampilkan nilai hasil seed dan Telepon tanda pisah                                     |
| Notifikasi                | Tidak ada notifikasi / No notifications                                             | Semua beres. Peringatan baru akan muncul di sini. / You're all caught up. New alerts will appear here. |
| Lowongan                  | Belum ada lowongan / No vacancies yet                                               | Buat lowongan, atur pipeline dan kartu penilaian, lalu terbitkan ke portal karier.                     |
| Detail lowongan           | Tidak ada persyaratan; Belum ada tahap pipeline; Belum ada kriteria kartu penilaian | Ditampilkan per kartu bila nilai tersimpan kosong                                                      |
| Papan pipeline            | Belum ada lowongan / No vacancies to show                                           | Buat lowongan terlebih dahulu, lalu lacak lamarannya di sini.                                          |
| Kandidat                  | Tidak ada kandidat / No candidates found                                            | Kandidat muncul di sini setelah melamar ke lowongan yang diterbitkan.                                  |
| Detail kandidat           | Tidak ada lamaran dalam cakupan / No applications in scope                          | Kandidat ini tidak memiliki lamaran yang terlihat oleh peran Anda.                                     |
| Riwayat tahap kandidat    | Belum ada perubahan tahap / No stage changes recorded yet                           | Ditampilkan bila tidak ada baris audit `APPLICATION_STAGE_CHANGED`                                     |
| Wawancara                 | Tidak ada wawancara / No interviews found                                           | Jadwalkan wawancara dari lamaran yang aktif.                                                           |
| Penawaran                 | Tidak ada penawaran / No offers found                                               | Pindahkan lamaran ke tahap OFFER, lalu buat penawaran.                                                 |
| Templat penawaran         | Belum ada templat penawaran. / No offer templates yet.                              | Kartu mencantumkan templat dari templat penawaran tenant                                               |
| Katalog laporan           | Tidak ada laporan tersedia / No reports available                                   | Hanya tampil bila peran tidak punya laporan yang dapat dilihat; Recruiter melihat empat                |
| Detail laporan            | Tidak ada baris yang cocok / No rows match these filters                            | Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.                                    |
| Bagian tampilan tersimpan | Belum ada tampilan tersimpan / No saved views yet                                   | Simpan filter saat ini untuk digunakan kembali nanti.                                                  |
| Portal karier publik      | Belum ada posisi terbuka / No open positions                                        | Saat ini belum ada lowongan yang dipublikasikan. Silakan periksa kembali nanti.                        |
| Area profil kandidat      | Profil tidak ditemukan / Profile not found                                          | Ditampilkan ke kandidat tanpa profil; recruiter melihat kartu khusus kandidat                          |

:::

## Aturan validasi {#recruiter-validation-rules}

Validasi form berjalan di browser dengan pesan Zod yang diterjemahkan lewat
`validation.*`; perintah server mengulang pemeriksaan dan mengembalikan
`VALIDATION_FAILED` (HTTP 422) dengan peta `fields`. Kedua lapisan menolak
masukan tidak valid.

::: table {#tbl-recruiter-validation-rules caption="Aturan dan pesan validasi form Recruiter"}

| Bidang atau objek              | Aturan                                                                     | Kunci atau teks pesan                                                         |
| ------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Bidang teks wajib              | Tidak kosong setelah trim                                                  | `validation.required` — Kolom ini wajib diisi. / This field is required.      |
| Panjang maksimum teks          | Melebihi batas bidang                                                      | `validation.maxLength` — Nilai ini terlalu panjang. / This value is too long. |
| Jumlah formasi                 | Bilangan bulat 1–10000                                                     | `validation.positive`, `validation.max`, `validation.integer`                 |
| Kunci tahap pipeline           | Pola huruf besar `[A-Z][A-Z0-9_]{0,63}` setelah normalisasi                | `validation.invalid` — Pilih nilai yang valid. / Choose a valid value.        |
| Tahap pipeline                 | Minimal 1 dan maksimal 50; kunci unik; tahap `HIRED` final                 | `validation.atLeastOne`, `validation.maxLength`, `validation.invalid`         |
| Kunci kriteria kartu penilaian | `[A-Za-z][A-Za-z0-9_.-]{0,63}`, unik tanpa peka huruf besar-kecil          | `validation.invalid`                                                          |
| Bobot dan skor maksimum        | Angka hingga lebih dari 0 dan paling besar 1000                            | `validation.positive`, `validation.number`, `validation.max`                  |
| Tanggal                        | Tanggal-saja `YYYY-MM-DD` valid                                            | `validation.date` — Masukkan tanggal yang valid. / Enter a valid date.        |
| Input uang                     | Digit dengan hingga 2 desimal                                              | `validation.number` — Masukkan angka yang valid. / Enter a valid number.      |
| Durasi wawancara               | Bilangan bulat 1–1440                                                      | `validation.positive`, `validation.max`, `validation.integer`                 |
| Pewawancara                    | Minimal 1 dan maksimal 50 id karyawan                                      | `validation.atLeastOne`, `validation.maxLength`                               |
| Skor kartu penilaian           | Setiap kriteria dinilai antara 0 dan maksimumnya                           | `validation.scoreRange` — Masukkan nilai dalam skala penilaian.               |
| Alasan pindah tahap            | Wajib saat tujuan REJECTED, WITHDRAWN, atau final                          | `validation.required`                                                         |
| Alasan penutupan               | Wajib 1–1000 karakter                                                      | `validation.required`, `validation.maxLength`                                 |
| Nama tampilan tersimpan        | Wajib; maksimal 120 karakter                                               | `validation.required`, `validation.maxLength`                                 |
| Ubah kata sandi                | Kata sandi baru 8–128 karakter; konfirmasi cocok                           | `validation.passwordLength`, `validation.passwordMismatch`                    |
| Email profil                   | Format email valid                                                         | `validation.email` — Masukkan alamat email yang valid.                        |
| Angka filter laporan           | Bilangan bulat untuk `year`, `periodYear`, `limit` dan filter numerik lain | `validation.integer`                                                          |
| Rentang tanggal                | Akhir sama dengan atau setelah mulai; rentang paling lama 366 hari         | `validation.dateRange`, `RANGE_TOO_LARGE`                                     |

:::

### Kunci kesalahan bidang server {#recruiter-field-errors}

::: table {#tbl-recruiter-field-errors caption="Kunci bidang VALIDATION_FAILED server untuk perintah perekrutan"}

| Jalur bidang                                                             | Nilai yang dikembalikan                                                                                                                                                                                                                                                                                                                                     | Arti                                                                                        |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `body`                                                                   | `required`, `invalid_json`                                                                                                                                                                                                                                                                                                                                  | Body JSON hilang atau rusak                                                                 |
| `idempotencyKey`, `client_request_id`                                    | `required`, `must_not_be_empty`                                                                                                                                                                                                                                                                                                                             | Mutasi tanpa kunci idempotensi                                                              |
| `companyId`                                                              | `invalid_company`, `inactive_company`, `not_in_tenant`                                                                                                                                                                                                                                                                                                      | Perusahaan hilang, nonaktif, atau di luar tenant                                            |
| `positionId`, `orgUnitId`, `employmentTypeId`, `hiringManagerEmployeeId` | `invalid_position`, `invalid_org_unit`, `invalid_employment_type`, `invalid_employee`, `not_in_tenant`                                                                                                                                                                                                                                                      | Referensi tidak valid atau di luar tenant; jenis hubungan kerja harus EMPLOYMENT_TYPE aktif |
| `pipelineConfig`                                                         | `must_be_an_array`, `must_not_be_empty`, `too_many_stages`, `stage_{i}_invalid_key`, `duplicate_stage_{KEY}`, `stage_{i}_label_too_long`, `requires_applied_and_hired`, `hired_after_applied`                                                                                                                                                               | Struktur pipeline atau prasyarat terbit gagal                                               |
| `scorecardConfig`                                                        | `must_be_an_array`, `too_many_criteria`, `criterion_{i}_invalid_key`, `duplicate_criterion_{KEY}`, `criterion_{i}_invalid_label`, `criterion_{i}_invalid_weight`, `criterion_{i}_invalid_max_score`, `must_not_be_empty`                                                                                                                                    | Struktur kartu penilaian atau prasyarat terbit gagal                                        |
| `vacancyId`, `applicationId`, `interviewId`, `offerId`, `templateId`     | `must_not_be_empty`, `not_in_tenant`                                                                                                                                                                                                                                                                                                                        | Pengenal kosong atau lintas tenant                                                          |
| `reason`                                                                 | `required`, `too_long`                                                                                                                                                                                                                                                                                                                                      | Alasan hilang pada pindah final atau lebih dari 1000 karakter                               |
| `stage`                                                                  | `required`, `provide_one_target`, `unknown_stage`, `backward_transition`, `skip_not_allowed`, `accepted_offer_required`                                                                                                                                                                                                                                     | Bentuk atau transisi pindah tahap gagal                                                     |
| `status`, `applicationId`                                                | `invalid_status`, `vacancy_not_editable`, `cannot_publish_from_{status}`, `cannot_hold_from_{status}`, `cannot_close_from_{status}`, `cannot_archive_from_{status}`, `application_not_in_offer_stage`, `offer_not_ready_to_send`, `offer_not_pending_response`, `interview_not_scheduled`, `interview_not_evaluable`, `application_terminal`, `stale_stage` | Konflik status lowongan, lamaran, wawancara, atau penawaran                                 |
| `scheduledAt`                                                            | `must_be_in_future`, `invalid_date`, `too_long`                                                                                                                                                                                                                                                                                                             | Waktu wawancara tidak valid atau di masa lalu                                               |
| `interviewerEmployeeIds`                                                 | `must_not_be_empty`, plus `interviewerEmployeeIds.{id}` = `invalid_employee` atau `not_active_employee`, atau `not_in_tenant`                                                                                                                                                                                                                               | Daftar pewawancara gagal                                                                    |
| `scores`                                                                 | `invalid_scores`, `invalid_criterion_key`, `unknown_criterion`, `duplicate_criterion`, `scores.{key}` = `required`, `invalid_score`, `out_of_range`, `invalid_entry`, `invalid_string`, `too_long`                                                                                                                                                          | Payload kartu penilaian gagal                                                               |
| `offeredSalary`, `expiryDate`, `proposedStartDate`                       | `invalid_money`, `too_large`, `invalid_date`                                                                                                                                                                                                                                                                                                                | Uang atau tanggal penawaran gagal                                                           |
| `deliveryChannel`                                                        | `whatsapp_disabled` (lewat `CHANNEL_DISABLED`)                                                                                                                                                                                                                                                                                                              | Kanal WhatsApp ditunda                                                                      |
| `employmentTypeId`, `orgUnitId`, `positionId` saat konversi              | `required`                                                                                                                                                                                                                                                                                                                                                  | Tidak ada nilai konversi dan tidak ada nilai cadangan lowongan                              |
| `candidateId`, `candidate`                                               | `email: already_registered` (daftar), `must_not_be_empty`                                                                                                                                                                                                                                                                                                   | Identitas kandidat gagal                                                                    |
| `filters`, `cursor`, `limit`, `q`                                        | `must_be_an_object`, `must_be_scalar`, `invalid_key`, `invalid_cursor`, `must_be_positive_integer`, `too_long`, `invalid_status`, `invalid_date`, `must_be_on_or_after_from`                                                                                                                                                                                | Filter daftar dan laporan gagal                                                             |

:::

## Kode kesalahan {#recruiter-error-codes}

### Kesalahan global dan izin {#recruiter-error-codes-global}

::: table {#tbl-recruiter-errors-global caption="Kode kesalahan global yang dikembalikan ke Recruiter"}

| Kode                     | HTTP | Pesan (ID)                                                                    | Pemicu dan penyelesaian umum                                                      |
| ------------------------ | ---- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `UNAUTHORIZED`           | 401  | Masuk untuk melanjutkan.                                                      | Sesi hilang atau kedaluwarsa; masuk lagi                                          |
| `FORBIDDEN_SCOPE`        | 403  | Peran atau cakupan data Anda tidak mencakup aksi ini.                         | Token hilang atau catatan di luar cakupan; lihat tabel 403 di atas                |
| `TENANT_SCOPE_VIOLATION` | 403  | Catatan ini milik tenant lain.                                                | Id lintas tenant; gunakan catatan STC saja                                        |
| `FIELD_RESTRICTED`       | 403  | Satu atau lebih kolom di luar cakupan yang diizinkan.                         | Izin bidang hilang; bidang gaji disamarkan                                        |
| `VALIDATION_FAILED`      | 422  | Beberapa isian tidak valid. Periksa kolom yang ditandai.                      | Masukan tidak valid; periksa `fields` dan perbaiki kolom yang ditandai            |
| `NOT_FOUND`              | 404  | Data yang diminta tidak ditemukan.                                            | Id lowongan, kandidat, lamaran, wawancara, penawaran, atau templat tak dikenal    |
| `CONFLICT_STATE`         | 409  | Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi. | Status berubah atau transisi tidak valid; muat ulang dan coba dengan status valid |
| `IDEMPOTENCY_CONFLICT`   | 409  | Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi.        | Kunci idempotensi dipakai ulang dengan payload berbeda; muat ulang                |
| `RATE_LIMITED`           | 429  | Terlalu banyak permintaan.                                                    | Batas laju portal publik atau konfirmasi kata sandi; tunggu lalu coba             |
| `INTERNAL_ERROR`         | 500  | Internal server error.                                                        | Kegagalan tak terduga; catat request id dan hubungi dukungan                      |

:::

### Kesalahan modul perekrutan {#recruiter-error-codes-hiring}

::: table {#tbl-recruiter-errors-hiring caption="Kode kesalahan modul perekrutan yang dikembalikan ke Recruiter"}

| Kode                       | HTTP | Pesan (ID)                                                           | Pemicu dan penyelesaian umum                                                                         |
| -------------------------- | ---- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `PIPELINE_CONFIG_INVALID`  | 422  | Konfigurasi pipeline atau scorecard lowongan tidak valid.            | Urutan APPLIED/HIRED salah, kartu penilaian kosong saat terbit, kunci duplikat; perbaiki konfigurasi |
| `VACANCY_CLOSED`           | 409  | Lowongan tidak dibuka untuk lamaran.                                 | Kandidat melamar lowongan bukan OPEN; terbitkan lowongan lebih dulu                                  |
| `DUPLICATE_APPLICATION`    | 409  | Sudah ada lamaran aktif untuk lowongan ini.                          | Kandidat sudah memiliki lamaran `IN_PROGRESS`                                                        |
| `STAGE_TRANSITION_INVALID` | 409  | Perpindahan tahap lamaran tidak diizinkan.                           | Pindah mundur, lewati tanpa izin, alasan hilang, final tanpa penawaran diterima, lamaran terminal    |
| `SCORECARD_INCOMPLETE`     | 422  | Semua kriteria scorecard harus dinilai.                              | Skor kriteria hilang atau lowongan tidak memiliki kriteria                                           |
| `TEMPLATE_NOT_FOUND`       | 404  | Templat penawaran tidak ditemukan.                                   | Id templat nonaktif atau hilang, atau tidak ada templat aktif                                        |
| `CHANNEL_DISABLED`         | 422  | Saluran pengiriman tidak diaktifkan.                                 | Mengirim penawaran melalui WhatsApp                                                                  |
| `IDENTITY_AMBIGUOUS`       | 409  | Kandidat cocok dengan beberapa identitas yang ada atau bertentangan. | Konversi cocok dengan beberapa baris Person atau karyawan aktif sudah ada                            |

:::

### Kesalahan pelaporan {#recruiter-error-codes-reporting}

::: table {#tbl-recruiter-errors-reporting caption="Kode kesalahan pelaporan yang dikembalikan ke Recruiter"}

| Kode                        | HTTP | Pesan (ID)                                      | Pemicu dan penyelesaian umum                                            |
| --------------------------- | ---- | ----------------------------------------------- | ----------------------------------------------------------------------- |
| `REPORT_NOT_FOUND`          | 404  | Laporan tidak ditemukan.                        | Kunci laporan tak dikenal; gunakan salah satu dari empat kunci terlihat |
| `FILTER_NOT_ALLOWED`        | 422  | Satu atau lebih filter laporan tidak diizinkan. | Kunci filter di luar definisi laporan                                   |
| `RANGE_TOO_LARGE`           | 422  | Rentang tanggal yang diminta terlalu besar.     | Rentang tanggal melebihi 366 hari                                       |
| `REPORT_VIEW_CONFLICT`      | 409  | Tampilan tersimpan dengan nama ini sudah ada.   | Nama tampilan pribadi duplikat untuk laporan yang sama                  |
| `EXPORT_FORMAT_UNSUPPORTED` | 422  | Hanya ekspor CSV dan HTML yang didukung.        | Format ekspor tidak valid; ekspor Recruiter sudah nonaktif karena izin  |
| `EXPORT_NOT_READY`          | 409  | Artefak ekspor belum siap.                      | Mengunduh sebelum pekerjaan selesai                                     |
| `EXPORT_EXPIRED`            | 410  | Artefak ekspor sudah kedaluwarsa.               | Mengunduh setelah masa retensi                                          |

:::

Setiap respons kesalahan API menyertakan `requestId` dan header `X-Request-Id`
yang cocok; sertakan saat melaporkan kegagalan tak terduga.

## Daftar tidak bisa dilakukan dan serah terima {#recruiter-cannot-do}

::: table {#tbl-recruiter-handoffs caption="Daftar tidak bisa dilakukan Recruiter dan serah terima peran pemilik"}

| Tugas yang tidak dapat dilakukan Recruiter                                       | Pemilik atau solusi                                                          |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Membuat, mengubah, menonaktifkan, atau menghapus akun pengguna                   | Admin Platform atau Admin HR                                                 |
| Memberikan peran, membuat peran tenant, atau mengelola cakupan akses             | Admin Platform atau Admin Tenant                                             |
| Mengubah sumber perekrutan, pipeline bawaan, atau label publik                   | Peran dengan `hris.hiring.config.manage` atau `hris.hiring.portal.manage`    |
| Meminta atau mengunduh ekspor laporan, membuka halaman Ekspor                    | Peran dengan `hris.report.export` (dan `hris.export` untuk laporan sensitif) |
| Membaca log audit atau laporan peristiwa audit                                   | Auditor atau administrator dengan `hris.audit.read`                          |
| Melihat nilai gaji yang ditawarkan                                               | Peran dengan `hris.salary.view`                                              |
| Menyetujui cuti, koreksi kehadiran, rencana pengembangan, atau proses penggajian | Penyetuju dan peran Keuangan / Payroll                                       |
| Mengelola profil, dokumen, onboarding, atau status karyawan                      | Admin HR / peran People                                                      |
| Menerima atau menolak penawaran atas nama kandidat                               | Kandidat melalui portal kandidat                                             |
| Melamar lowongan atau mengubah profil portal kandidat                            | Akun kandidat                                                                |
| Mengelola siklus kinerja, target, ulasan, atau kompetensi                        | Admin HR atau peran Manajer                                                  |
| Mengelola lokasi, shift, jadwal, atau koreksi kehadiran                          | Admin Kehadiran atau Admin HR                                                |
| Membuka tenant atau perusahaan lain                                              | Peran berlingkup platform/tenant; Recruiter tetap di perusahaan STC          |

:::

## FAQ {#recruiter-faq}

### Mengapa dasbor saya tidak memiliki grafik pengguna? {#recruiter-faq-dashboard}

Dasbor merender statistik tenant hanya bila aktor memiliki
`hris.identity.user.read`. Recruiter tidak memilikinya, sehingga halaman
merender tampilan profil layanan mandiri dengan peran, status, keamanan, dan
pintasan pengaturan.

### Mengapa halaman Lowongan menampilkan status kosong? {#recruiter-faq-empty-vacancies}

Baseline hasil seed membuat nol lowongan. Pilih **Lowongan baru**, isi form,
buat `DRAFT`, lalu terbitkan dari halaman detail lowongan. Setelah terbit,
lowongan `OPEN` muncul di `/careers/{TENANT}` dan API publik.

### Mengapa saya tidak dapat menerbitkan lowongan? {#recruiter-faq-publish}

Penerbitan memerlukan pipeline berisi `APPLIED` dan `HIRED` dengan `APPLIED`
sebelum `HIRED`, serta minimal satu kriteria kartu penilaian. Setiap pelanggaran
mengembalikan `PIPELINE_CONFIG_INVALID` dengan bidang seperti
`pipelineConfig: requires_applied_and_hired` atau `scorecardConfig:
must_not_be_empty`.

### Mengapa target Pindahkan terbatas? {#recruiter-faq-move}

Dialog pindah hanya mencantumkan tahap setelah tahap saat ini plus **Ditolak**
dan **Dibatalkan**. Pindah mundur ditolak mesin tahap. Melewati tahap
memerlukan tahap tujuan mengaktifkan **Izinkan lewati**. Pindah final dan
penolakan atau pembatalan memerlukan alasan, dan pindah ke `HIRED` memerlukan
penawaran yang diterima.

### Mengapa dialog Kartu penilaian terbuka tetapi pengiriman gagal? {#recruiter-faq-scorecard}

`hris.hiring.scorecard.submit` tidak cukup sendiri. Pengguna pengirim harus
terpetakan ke data karyawan yang ditugaskan sebagai pewawancara wawancara
tersebut atau manajer perekrutan lowongan. Jika tidak, server mengembalikan
`FORBIDDEN_SCOPE` dan form menampilkan pesan terlarang. Tugaskan karyawan
Recruiter sebagai pewawancara atau manajer perekrutan bila kartu penilaian
diharapkan dikirim oleh akun ini.

### Mengapa gaji yang ditawarkan ditampilkan sebagai bulatan? {#recruiter-faq-salary}

Peran tidak memiliki `hris.salary.view`. `maskOfferForActor` mengosongkan
`offeredSalary` dan `fields.salary` serta mencantumkannya di `maskedFields`; UI
merender `••••` dengan tooltip _Disembunyikan karena peran Anda tidak dapat
melihat bidang ini_. Halaman Penawaran juga menampilkan petunjuk gaji
disamarkan.

### Mengapa tombol Ekspor nonaktif dan `/exports` terlarang? {#recruiter-faq-export}

Ekspor memerlukan `hris.report.export`; Recruiter memiliki `hris.export` tetapi
tidak `hris.report.export`. Tombol detail laporan dinonaktifkan dengan pesan
_Anda memerlukan izin untuk meminta ekspor._ dan `/exports` memerlukan
`hris.report.view` serta `hris.report.export` atau `hris.audit.read`, sehingga
dialihkan ke `/403`. Tampilan tersimpan tetap berfungsi dengan
`hris.report.view`.

### Mengapa laporan distribusi rating menyembunyikan kolom Rating? {#recruiter-faq-rating-masked}

Kolom `rating` memerlukan `hris.performance.cycle.read`. Laporan mencantumkannya
di bawah _Beberapa field disamarkan untuk peran Anda_ dan menghilangkannya dari
tabel; kolom lain tetap terlihat sesuai definisi laporan.

### Mengapa halaman Recruiter menampilkan "Akun kandidat diperlukan" di portal karier? {#recruiter-faq-careers-account}

Area kandidat memeriksa `session.user.accountType === "CANDIDATE"`. Tipe akun
Recruiter hasil seed adalah `RECRUITER`, sehingga portal menampilkan kartu
khusus kandidat dan kartu lamaran menampilkan **Masuk untuk melamar**. Gunakan
akun kandidat yang didaftarkan lewat API publik untuk menguji perjalanan
kandidat.

### Mengapa `/careers/stc` mengembalikan halaman tidak ditemukan? {#recruiter-faq-tenant-case}

`resolvePublicTenant` mencari kode tenant secara persis. Kode tenant hasil seed
berhuruf besar `STC`, `TCN`, dan `TCL`; `/careers/TCN` berfungsi sedangkan
`/careers/tcn` mengembalikan 404 `NOT_FOUND`. Pencarian persis yang sama
berlaku untuk kode tenant API publik.

### Mengapa `PATCH /api/v1/hiring/config` mengembalikan 403? {#recruiter-faq-config}

Membaca konfigurasi perekrutan diizinkan dengan `hris.hiring.vacancy.read`,
tetapi memperbarui sumber atau pipeline bawaan memerlukan
`hris.hiring.config.manage`, dan memperbarui label tahap publik memerlukan
`hris.hiring.portal.manage`. Recruiter tidak memiliki keduanya, jadi responsnya
`FORBIDDEN_SCOPE`.

### Mengapa saya melihat kesalahan pada `employee.headcount` di bawah harness jam beku? {#recruiter-faq-headcount}

Laporan berfungsi di server aplikasi normal dan didokumentasikan bidang demi
bidang di [Layar dan bidang Recruiter](#recruiter-screens). Di bawah preload jam
beku panduan, panggilan `Date.UTC` sisi server pada laporan gagal dan error
boundary dirender; karena itu set tangkapan layar yang di-commit mencakup
laporan perekrutan dan laporan kinerja alih-alih `employee.headcount`. Ini
keterbatasan harness tangkapan, bukan masalah izin peran.

### Di mana saya dapat melihat riwayat tahap tanpa akses audit? {#recruiter-faq-stage-history}

Buka profil kandidat (`/hiring/candidates/{id}`). Garis waktu **Riwayat tahap**
di bawah setiap lamaran dibangun dari baris audit `APPLICATION_STAGE_CHANGED`
dan menampilkan tahap asal/tujuan, lencana status, alasan, dan waktu. Layar log
audit lengkap tetap terbatas untuk peran dengan `hris.audit.read`.

### Mengapa tidak ada item Persetujuan di sidebar saya? {#recruiter-faq-approvals}

Item navigasi Persetujuan memerlukan setidaknya satu dari
`hris.leave.approve`, `hris.attendance.correction.approve`,
`hris.developmentplan.approve`, atau `hris.payroll.run.approve`. Recruiter
tidak memiliki satu pun. Persetujuan penawaran pada build ini adalah respons
terima atau tolak kandidat, bukan antrean persetujuan internal.
