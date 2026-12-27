# Indeks Manajer Perekrutan {#hiring-manager-index}

Indeks rujukan cepat untuk panduan Manajer Perekrutan: peta bab, setiap rute
yang dapat dijangkau, pencarian izin dan aksi, kode kesalahan, jangkar gambar,
dan manifes tangkapan layar. Jangkar di bab ini stabil dan sama pada edisi
bahasa Inggris dan Indonesia.

## Peta dokumen {#hiring-manager-doc-map}

::: table {#tbl-hm-index-doc-map caption="Peta bab panduan"}

| Bab | Judul                                                                     | Yang dijawab                                                                                   |
| --- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 10  | [Sekilas peran Manajer Perekrutan](#hiring-manager-overview)              | Siapa peran ini, fakta peran, cakupan, dapat dan tidak dapat dilakukan, token, sebelum memulai |
| 11  | [Halaman, navigasi, dan aksi yang dapat dijangkau](#hiring-manager-pages) | Peta navigasi, matriks izin, halaman terjangkau, aksi, permukaan API, batas                    |
| 12  | [Alur kerja harian](#hiring-manager-workflows)                            | Tugas langkah demi langkah, gambar, aturan, serah terima, audit dan notifikasi                 |
| 13  | [Penanganan masalah Manajer Perekrutan](#hiring-manager-troubleshooting)  | Kasus 403, status kosong, aturan validasi, kode kesalahan, FAQ, daftar periksa                 |
| 14  | [Glosarium Manajer Perekrutan](#hiring-manager-glossary)                  | Istilah khusus peran                                                                           |
| 15  | [Referensi layar](#hiring-manager-screens)                                | Layar, dialog, dan status bidang demi bidang dengan gambar                                     |
| 16  | [Indeks Manajer Perekrutan](#hiring-manager-index)                        | Indeks rujukan cepat ini                                                                       |

:::
Bab bersama: [Cara menggunakan panduan ini](#how-to-use), [Masuk ke
aplikasi](#login), [Navigasi dan model izin](#navigation-and-permissions),
[Kesalahan umum](#common-errors), [Glosarium](#glossary), dan [Konvensi
tangkapan layar dan anotasi](#screenshot-conventions).

## Indeks rute {#hiring-manager-route-index}

::: table {#tbl-hm-index-routes caption="Indeks rute dengan guard, akses efektif, dan dokumentasi"}

| Rute                         | Guard atau aturan                                      | Hasil efektif                                                     | Didokumentasikan di                                                                                                 |
| ---------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`                 | `hris.identity.user.read` (tidak dipegang)             | Dasbor cadangan pribadi                                           | [Dasbor](#hiring-manager-screen-dashboard), [Masuk dan berorientasi](#hiring-manager-wf-start)                      |
| `/hiring/vacancies`          | `hris.hiring.vacancy.read`                             | Daftar lowongan yang ditugaskan, hanya-baca                       | [Daftar lowongan](#hiring-manager-screen-vacancies), [Meninjau lowongan](#hiring-manager-wf-vacancies)              |
| `/hiring/vacancies/[id]`     | `hris.hiring.vacancy.read` + cakupan yang ditugaskan   | Detail lowongan hanya-baca                                        | [Detail lowongan](#hiring-manager-screen-vacancy-detail)                                                            |
| `/hiring/pipeline`           | `hris.hiring.vacancy.read`                             | Papan tahap; pindah untuk manajer yang ditugaskan                 | [Papan pipeline](#hiring-manager-screen-pipeline), [Memindahkan lamaran](#hiring-manager-wf-pipeline)               |
| `/hiring/candidates`         | `hris.hiring.candidate.read`                           | Daftar kandidat dalam cakupan yang ditugaskan                     | [Daftar kandidat](#hiring-manager-screen-candidates), [Meninjau kandidat](#hiring-manager-wf-candidates)            |
| `/hiring/candidates/[id]`    | `hris.hiring.candidate.read` + cakupan yang ditugaskan | Profil kandidat dan riwayat tahap                                 | [Detail kandidat](#hiring-manager-screen-candidate-detail)                                                          |
| `/hiring/interviews`         | `candidate.read` ATAU `application.manage`             | Daftar wawancara; aksi kartu penilaian                            | [Wawancara](#hiring-manager-screen-interviews), [Alur wawancara](#hiring-manager-wf-interviews)                     |
| `/hiring/offers`             | `offer.manage` ATAU `candidate.read`                   | Penawaran dan templat hanya-baca; gaji disamarkan                 | [Penawaran](#hiring-manager-screen-offers), [Alur penawaran](#hiring-manager-wf-offers)                             |
| `/reports`                   | `hris.report.view`                                     | Empat kartu laporan                                               | [Katalog laporan](#hiring-manager-screen-reports)                                                                   |
| `/reports/[key]`             | `report.view` + izin laporan                           | Empat kunci laporan; lainnya 403                                  | [Detail laporan](#hiring-manager-screen-report-detail), [Menjalankan laporan](#hiring-manager-wf-reports)           |
| `/exports`                   | `report.view` lalu `report.export` ATAU `audit.read`   | Pengalihan ke `/403`                                              | [Rute terlarang](#hiring-manager-boundaries)                                                                        |
| `/notifications`             | sesi                                                   | Notifikasi sendiri                                                | [Notifikasi](#hiring-manager-screen-notifications), [Alur notifikasi](#hiring-manager-wf-notifications)             |
| `/settings/profile`          | sesi                                                   | Profil sendiri                                                    | [Pengaturan Profil](#hiring-manager-screen-settings-profile)                                                        |
| `/settings/password`         | sesi                                                   | Ubah kata sandi                                                   | [Pengaturan Kata sandi](#hiring-manager-screen-settings-password)                                                   |
| `/settings/appearance`       | sesi                                                   | Tema, bahasa, tema warna                                          | [Pengaturan Tampilan](#hiring-manager-screen-settings-appearance)                                                   |
| `/settings/security`         | sesi                                                   | Autentikasi dua faktor                                            | [Pengaturan Keamanan](#hiring-manager-screen-settings-security)                                                     |
| `/me/attendance`             | — (sesi)                                               | Kartu absen kehadiran sendiri; riwayat dan kuota cuti tersembunyi | [Kehadiran saya](#hiring-manager-screen-my-attendance), [Alur kehadiran](#hiring-manager-wf-attendance)             |
| `/me/attendance/corrections` | — (sesi)                                               | Formulir dan daftar permintaan koreksi sendiri                    | [Koreksi kehadiran](#hiring-manager-screen-attendance-corrections), [Alur kehadiran](#hiring-manager-wf-attendance) |
| `/settings`                  | pengalihan                                             | Mengalihkan ke `/settings/profile`                                | [Halaman terjangkau](#tbl-hm-pages-settings)                                                                        |
| `/403`                       | tujuan guard global                                    | Halaman akses ditolak                                             | [403 dan batas akses](#hiring-manager-403)                                                                          |

:::

## Indeks izin dan aksi {#hiring-manager-permission-index}

::: table {#tbl-hm-index-permissions caption="Indeks token izin dan aksi"}

| Token atau aksi                  | Jenis         | Layar atau titik masuk                                                                                                                                                   |
| -------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `hris.hiring.vacancy.read`       | izin          | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, kartu templat penawaran, `GET /api/v1/hiring/vacancies*`, `GET .../config`, `GET .../offer-templates` |
| `hris.hiring.candidate.read`     | izin          | `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers`, laporan kandidat/pipeline rekrutmen, `GET` kandidat/lamaran/wawancara/penawaran |
| `hris.hiring.scorecard.submit`   | izin          | Dialog kartu penilaian di `/hiring/interviews`; `submitScorecardAction`; `POST .../scorecard`                                                                            |
| `hris.report.view`               | izin          | `/reports`, `/reports/[key]`, tampilan tersimpan, guard `/exports`                                                                                                       |
| `submitScorecardAction`          | server action | Dialog kartu penilaian di `/hiring/interviews`                                                                                                                           |
| `createSavedViewAction`          | server action | Dialog Simpan tampilan di `/reports/[key]`                                                                                                                               |
| `updateSavedViewAction`          | server action | Ubah tampilan tersimpan di `/reports/[key]`                                                                                                                              |
| `deleteSavedViewAction`          | server action | Hapus tampilan tersimpan di `/reports/[key]`                                                                                                                             |
| `moveApplicationStageAction`     | server action | Dialog pindah tahap di `/hiring/pipeline` dan `/hiring/candidates/[id]` (hanya manajer yang ditugaskan)                                                                  |
| `createCorrectionAction`         | server action | CorrectionForm di `/me/attendance/corrections`; hanya karyawan sendiri                                                                                                   |
| `updateProfileAction`            | server action | `/settings/profile`                                                                                                                                                      |
| `markNotificationReadAction`     | server action | `Tandai dibaca` di `/notifications`                                                                                                                                      |
| `markAllNotificationsReadAction` | server action | `Tandai semua dibaca` di `/notifications`                                                                                                                                |
| `setLocale`                      | server action | Pengalih bahasa di header dan select Bahasa di `/settings/appearance`                                                                                                    |
| `confirmPasswordAction`          | server action | Rute autentikasi `/confirm-password`                                                                                                                                     |

:::

## Indeks kesalahan dan status {#hiring-manager-error-index}

::: table {#tbl-hm-index-errors caption="Indeks cepat kode kesalahan dan status"}

| Kode atau status                    | Tempat muncul                                                                                           | Rujukan                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `FORBIDDEN_SCOPE`                   | Halaman mengalihkan ke `/403`, penolakan aksi dan API                                                   | [Referensi kode kesalahan](#hiring-manager-error-codes), [Kasus 403](#hiring-manager-403)     |
| `TENANT_SCOPE_VIOLATION`            | Halaman mengalihkan ke `/403`, penolakan API, konversi                                                  | [Referensi kode kesalahan](#hiring-manager-error-codes)                                       |
| `UNAUTHORIZED`                      | Sesi kedaluwarsa pada aksi dan API                                                                      | [Referensi kode kesalahan](#hiring-manager-error-codes)                                       |
| `VALIDATION_FAILED`                 | Peringatan filter laporan, validasi bidang formulir, kursor tidak valid                                 | [Aturan validasi](#hiring-manager-validation)                                                 |
| `NOT_FOUND`                         | ID data tak dikenal merender 404                                                                        | [Referensi kode kesalahan](#hiring-manager-error-codes)                                       |
| `CONFLICT_STATE`                    | Pindah tahap basi, kartu penilaian wawancara dibatalkan/tidak hadir, notifikasi sudah dibaca            | [Aturan tahap](#tbl-hm-wf-stage-rules)                                                        |
| `STAGE_TRANSITION_INVALID`          | Dialog pindah tahap dan API                                                                             | [Aturan tahap](#tbl-hm-wf-stage-rules)                                                        |
| `SCORECARD_INCOMPLETE`              | Dialog kartu penilaian dan API                                                                          | [Validasi kartu penilaian](#tbl-hm-ts-validation-stage)                                       |
| `REPORT_VIEW_CONFLICT`              | Dialog tampilan tersimpan                                                                               | [Tampilan tersimpan](#hiring-manager-screen-saved-views)                                      |
| `RANGE_TOO_LARGE`                   | Peringatan filter laporan                                                                               | [Aturan validasi](#hiring-manager-validation)                                                 |
| `FILTER_NOT_ALLOWED`                | Peringatan filter laporan                                                                               | [Aturan validasi](#hiring-manager-validation)                                                 |
| `RATE_LIMITED`                      | Pembatasan login, konfirmasi kata sandi, dan API                                                        | [Referensi kode kesalahan](#hiring-manager-error-codes)                                       |
| Status kosong                       | Semua daftar perekrutan dan laporan pada baseline hasil seed                                            | [Status kosong](#hiring-manager-empty)                                                        |
| Halaman khusus sesi                 | `/me/attendance` dan `/me/attendance/corrections` terjangkau lewat sesi                                 | [Halaman khusus sesi](#tbl-hm-pages-selfservice)                                              |
| Batasan tangkapan jam beku          | `/reports/employee.headcount` tidak memiliki tangkapan selama preload bersama tidak memiliki `Date.UTC` | [Status Jumlah karyawan dan batasan tangkapan](#hiring-manager-screen-report-headcount-error) |
| Kesalahan layanan mandiri kehadiran | Peringatan check-in/out dan formulir koreksi                                                            | [Kode kesalahan kehadiran](#tbl-hm-ts-errors-3)                                               |

:::

## Indeks gambar {#hiring-manager-figure-index}

::: table {#tbl-hm-index-figures caption="Indeks jangkar dan keterangan gambar"}

| Jangkar                                      | Keterangan                                                                                                 | Bab |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --- |
| `#fig-hm-wf-dashboard`                       | Dasbor dengan profil cadangan pribadi, kartu statistik, dan pintasan pengaturan                            | 12  |
| `#fig-hm-wf-vacancies`                       | Daftar lowongan pada baseline hasil seed dengan filter status dan status kosong                            | 12  |
| `#fig-hm-wf-candidates`                      | Daftar kandidat dengan filter lowongan, tahap, sumber, dan tanggal                                         | 12  |
| `#fig-hm-wf-pipeline`                        | Status kosong papan pipeline dengan aksi Ke halaman lowongan                                               | 12  |
| `#fig-hm-wf-interviews`                      | Daftar wawancara dengan filter status dan tanpa kontrol penjadwalan                                        | 12  |
| `#fig-hm-wf-offers`                          | Daftar penawaran dengan kartu templat penawaran hanya-baca                                                 | 12  |
| `#fig-hm-wf-report`                          | Laporan Kandidat rekrutmen dengan filter, Ekspor nonaktif, dan hasil kosong                                | 12  |
| `#fig-hm-wf-notifications`                   | Halaman Notifikasi dengan filter Semua dan Belum dibaca dan status kosong                                  | 12  |
| `#fig-hm-screen-dashboard-annotated`         | Dasbor beranotasi: 1 grup sidebar terlihat, 2 profil cadangan pribadi, 3 kartu peran, status, dan keamanan | 15  |
| `#fig-hm-screen-vacancies-annotated`         | Daftar Lowongan beranotasi: 1 filter status dan pencarian, 2 status kosong                                 | 15  |
| `#fig-hm-screen-candidates-annotated`        | Daftar Kandidat beranotasi: 1 filter, 2 status kosong                                                      | 15  |
| `#fig-hm-screen-reports-catalog`             | Katalog laporan menampilkan empat laporan yang terlihat oleh Manajer Perekrutan                            | 15  |
| `#fig-hm-screen-report-hiring-pipeline`      | Laporan Pipeline rekrutmen dengan filter, tampilan tersimpan kosong, dan hasil kosong                      | 15  |
| `#fig-hm-screen-report-candidates-annotated` | Laporan Kandidat rekrutmen beranotasi: 1 Ekspor nonaktif, 2 panel filter                                   | 15  |
| `#fig-hm-screen-report-rating`               | Laporan Distribusi rating kinerja dengan kolom Rating disamarkan                                           | 15  |
| `#fig-hm-screen-settings-profile`            | Formulir pengaturan Profil                                                                                 | 15  |
| `#fig-hm-screen-settings-password`           | Formulir pengaturan Kata sandi                                                                             | 15  |
| `#fig-hm-screen-settings-appearance`         | Pengaturan Tampilan dengan tema, bahasa, dan tema warna                                                    | 15  |
| `#fig-hm-screen-settings-security`           | Pengaturan Keamanan dengan autentikasi dua faktor nonaktif                                                 | 15  |
| `#fig-hm-screen-mobile-dashboard`            | Dasbor seluler dengan navigasi diciutkan dan kartu bertumpuk                                               | 15  |
| `#fig-hm-screen-mobile-vacancies`            | Halaman Lowongan seluler dengan filter membungkus dan status kosong                                        | 15  |
| `#fig-hm-screen-mobile-notifications`        | Halaman Notifikasi seluler dengan filter dan status kosong                                                 | 15  |
| `#fig-hm-screen-mobile-appearance`           | Pengaturan Tampilan seluler dengan kontrol bertumpuk                                                       | 15  |

:::

## Manifes tangkapan layar {#hiring-manager-index-shots}

Manifes di `docs/manual/src/roles/hiring-manager/screenshots.json`
mendefinisikan **19 bidikan**: 15 bidikan dasar yang ditangkap pada desktop
dan seluler dalam EN dan ID, ditambah 4 bidikan desktop beranotasi dalam EN
dan ID. Semua 76 file WebP hasilnya di-commit di bawah
`docs/manual/src/roles/hiring-manager/assets/<locale>/<viewport>/`.
::: table {#tbl-hm-index-shots-1 caption="Manifes tangkapan layar (1 dari 2): bidikan dasar"}

| Nama bidikan                 | Jalur                                      | Viewport         | Locale |
| ---------------------------- | ------------------------------------------ | ---------------- | ------ |
| `dashboard`                  | `/dashboard`                               | desktop, seluler | en, id |
| `vacancies`                  | `/hiring/vacancies`                        | desktop, seluler | en, id |
| `pipeline`                   | `/hiring/pipeline`                         | desktop, seluler | en, id |
| `candidates`                 | `/hiring/candidates`                       | desktop, seluler | en, id |
| `interviews`                 | `/hiring/interviews`                       | desktop, seluler | en, id |
| `offers`                     | `/hiring/offers`                           | desktop, seluler | en, id |
| `reports-catalog`            | `/reports`                                 | desktop, seluler | en, id |
| `report-hiring-pipeline`     | `/reports/hiring.pipeline`                 | desktop, seluler | en, id |
| `report-hiring-candidates`   | `/reports/hiring.candidates`               | desktop, seluler | en, id |
| `report-rating-distribution` | `/reports/performance.rating_distribution` | desktop, seluler | en, id |
| `notifications`              | `/notifications`                           | desktop, seluler | en, id |
| `settings-profile`           | `/settings/profile`                        | desktop, seluler | en, id |
| `settings-password`          | `/settings/password`                       | desktop, seluler | en, id |
| `settings-appearance`        | `/settings/appearance`                     | desktop, seluler | en, id |
| `settings-security`          | `/settings/security`                       | desktop, seluler | en, id |

:::
::: table {#tbl-hm-index-shots-2 caption="Manifes tangkapan layar (2 dari 2): bidikan desktop beranotasi"}

| Nama bidikan                  | Jalur                        | Viewport | Locale | Anotasi                              |
| ----------------------------- | ---------------------------- | -------- | ------ | ------------------------------------ |
| `dashboard-annotated`         | `/dashboard`                 | desktop  | en, id | 3 kotak (sidebar, profil, statistik) |
| `vacancies-annotated`         | `/hiring/vacancies`          | desktop  | en, id | 2 kotak (filter, status kosong)      |
| `candidates-annotated`        | `/hiring/candidates`         | desktop  | en, id | 2 kotak (filter, status kosong)      |
| `report-candidates-annotated` | `/reports/hiring.candidates` | desktop  | en, id | 2 kotak (aksi ekspor, filter)        |

:::
Bidikan `report-employee-headcount` sengaja tidak ada di manifes selama preload jam beku bersama membuat rute itu merender batas kesalahan; laporan didokumentasikan secara tekstual di [Status Jumlah karyawan dan batasan tangkapan](#hiring-manager-screen-report-headcount-error). Halaman khusus sesi `/me/attendance` dan `/me/attendance/corrections` juga didokumentasikan tekstual; validator manifes hanya menerima rute terjangkau/direct CLI.
Bidikan beranotasi hanya dirujuk oleh gambar beranotasi di referensi layar;
varian `report-candidates-annotated.annotated.webp` menunjukkan aksi Ekspor
nonaktif dan panel filter, sedangkan `report-hiring-candidates.webp` (bidikan
dasar) adalah gambar yang dipakai di bab alur kerja. Semua sumber gambar
diselesaikan ke aset yang di-commit, bukan ke cache
`.manus/manual/screenshots` yang diabaikan, sehingga build ulang PDF yang
deterministik tidak membutuhkan cache tangkapan layar.
