# Indeks Recruiter {#recruiter-index}

Pencarian cepat untuk panduan Recruiter. Setiap anchor menunjuk di dalam PDF
ini; setiap aset gambar di-commit di bawah
`docs/manual/src/roles/recruiter/assets/`.

## Indeks rute dan halaman {#recruiter-index-routes}

::: table {#tbl-recruiter-index-routes caption="Indeks rute dan halaman untuk Recruiter"}

| Rute                                           | Hasil akses                                                  | Anchor panduan                          |
| ---------------------------------------------- | ------------------------------------------------------------ | --------------------------------------- |
| `/dashboard`                                   | 200; dasbor layanan mandiri                                  | `#recruiter-screen-dashboard`           |
| `/notifications`                               | 200; daftar notifikasi                                       | `#recruiter-screen-notifications`       |
| `/hiring/vacancies`                            | 200; daftar lowongan dan buat                                | `#recruiter-screen-vacancies`           |
| `/hiring/vacancies/[id]`                       | 200 untuk lowongan dalam cakupan; 404 tak dikenal            | `#recruiter-screen-vacancy-detail`      |
| `/hiring/pipeline`                             | 200; papan pipeline                                          | `#recruiter-screen-pipeline`            |
| `/hiring/candidates`                           | 200; daftar kandidat                                         | `#recruiter-screen-candidates`          |
| `/hiring/candidates/[id]`                      | 200 untuk kandidat dalam cakupan; 404 tak dikenal            | `#recruiter-screen-candidate-detail`    |
| `/hiring/interviews`                           | 200; daftar wawancara                                        | `#recruiter-screen-interviews`          |
| `/hiring/offers`                               | 200; daftar penawaran dan templat                            | `#recruiter-screen-offers`              |
| `/reports`                                     | 200; empat kartu laporan                                     | `#recruiter-screen-reports`             |
| `/reports/[key]`                               | 200 untuk empat kunci; 403 ditolak; 404 tak dikenal          | `#recruiter-screen-report-detail`       |
| `/settings/profile`                            | 200; form profil                                             | `#recruiter-screen-settings-profile`    |
| `/settings/password`                           | 200; form kata sandi                                         | `#recruiter-screen-settings-password`   |
| `/settings/appearance`                         | 200; tema, bahasa, tema warna                                | `#recruiter-screen-settings-appearance` |
| `/settings/security`                           | 200; pengaturan dua faktor                                   | `#recruiter-screen-settings-security`   |
| `/settings`                                    | Dialihkan ke `/settings/profile`                             | `#recruiter-boundaries`                 |
| `/exports`                                     | Pengalihan runtime ke `/403`                                 | `#recruiter-boundaries`                 |
| `/confirm-password`                            | 200; utilitas konfirmasi kata sandi terbaru                  | `#recruiter-wf-self-service`            |
| `/careers/STC`, `/careers/TCN`, `/careers/TCL` | 200 daftar publik; kosong pada baseline hasil seed           | `#recruiter-screen-careers`             |
| `/careers/[tenant]/jobs/[id]`                  | 200 untuk lowongan OPEN; 404 selain itu                      | `#recruiter-screen-careers`             |
| `/careers/[tenant]/me/profile`                 | Area kandidat; 200 dengan pemberitahuan untuk sesi recruiter | `#recruiter-screen-careers`             |

:::

## Indeks server action {#recruiter-index-actions}

::: table {#tbl-recruiter-index-actions caption="Server action yang dapat dijangkau Recruiter dan layarnya"}

| Action                           | Layar atau permukaan                                  |
| -------------------------------- | ----------------------------------------------------- |
| `createVacancyAction`            | Lowongan — dialog Lowongan baru                       |
| `updateVacancyAction`            | Lowongan dan Detail lowongan — dialog Ubah            |
| `publishVacancyAction`           | Detail lowongan — dialog Terbitkan                    |
| `holdVacancyAction`              | Detail lowongan — dialog Tahan                        |
| `closeVacancyAction`             | Detail lowongan — dialog Tutup                        |
| `archiveVacancyAction`           | Detail lowongan — dialog Arsipkan                     |
| `moveApplicationStageAction`     | Papan pipeline dan Detail kandidat — dialog Pindahkan |
| `scheduleInterviewAction`        | Wawancara — dialog Jadwalkan wawancara                |
| `updateInterviewAction`          | Wawancara — dialog Perbarui wawancara                 |
| `cancelInterviewAction`          | Wawancara — dialog Batalkan wawancara                 |
| `submitScorecardAction`          | Wawancara — dialog Kartu penilaian                    |
| `createOfferTemplateAction`      | Penawaran — dialog Templat baru                       |
| `updateOfferTemplateAction`      | Penawaran — dialog Ubah templat                       |
| `createOfferAction`              | Penawaran — dialog Penawaran baru                     |
| `sendOfferAction`                | Penawaran — dialog Kirim penawaran                    |
| `convertApplicationAction`       | Detail kandidat — dialog Konversi menjadi karyawan    |
| `createSavedViewAction`          | Detail laporan — dialog Simpan tampilan               |
| `updateSavedViewAction`          | Detail laporan — dialog Ubah tampilan tersimpan       |
| `deleteSavedViewAction`          | Detail laporan — dialog Hapus tampilan tersimpan      |
| `updateProfileAction`            | Pengaturan Profil — Simpan profil                     |
| `markNotificationReadAction`     | Notifikasi — Tandai dibaca                            |
| `markAllNotificationsReadAction` | Notifikasi — Tandai semua dibaca                      |
| `setLocale`                      | Pemilih bahasa header dan Pengaturan Tampilan         |
| `confirmPasswordAction`          | Halaman utilitas konfirmasi kata sandi                |

:::

## Indeks izin {#recruiter-index-permissions}

::: table {#tbl-recruiter-index-permissions caption="Token izin Recruiter dan permukaan utamanya"}

| Token                            | Permukaan utama                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`       | Lowongan, Detail lowongan, Pipeline, baca konfigurasi perekrutan, laporan pipeline perekrutan |
| `hris.hiring.vacancy.edit`       | Buat dan ubah lowongan, dialog siklus hidup, opsi form lowongan                               |
| `hris.hiring.candidate.read`     | Kandidat, Detail kandidat, baca Wawancara dan Penawaran, laporan kandidat perekrutan          |
| `hris.hiring.application.manage` | Pindah tahap pipeline, penjadwalan, perubahan, dan pembatalan wawancara                       |
| `hris.hiring.scorecard.submit`   | Dialog dan action kartu penilaian (cek penugasan ditegakkan di server)                        |
| `hris.hiring.offer.manage`       | Buat dan kirim penawaran, buat dan ubah templat penawaran                                     |
| `hris.hiring.convert`            | Dialog dan action Konversi menjadi karyawan di Detail kandidat                                |
| `hris.report.view`               | Katalog laporan, empat halaman detail laporan, tampilan tersimpan pribadi                     |
| `hris.export`                    | Penanda izin ekspor sensitif; tidak ada jalur ekspor recruiter tanpa `hris.report.export`     |

:::

## Indeks gambar {#recruiter-index-figures}

::: table {#tbl-recruiter-index-figures caption="Indeks gambar dengan aset yang di-commit dan anchor panduan"}

| Gambar | Aset (lokal Indonesia)                                         | Anchor                                           |
| ------ | -------------------------------------------------------------- | ------------------------------------------------ |
| 1      | `assets/id/desktop/dashboard-annotated.annotated.webp`         | `#fig-recruiter-dashboard`                       |
| 2      | `assets/id/desktop/hiring-vacancies-annotated.annotated.webp`  | `#fig-recruiter-vacancies`                       |
| 3      | `assets/id/desktop/hiring-pipeline-annotated.annotated.webp`   | `#fig-recruiter-pipeline`                        |
| 4      | `assets/id/desktop/hiring-interviews-annotated.annotated.webp` | `#fig-recruiter-interviews`                      |
| 5      | `assets/id/desktop/hiring-offers-annotated.annotated.webp`     | `#fig-recruiter-offers`                          |
| 6      | `assets/id/desktop/reports-annotated.annotated.webp`           | `#fig-recruiter-reports`                         |
| 7      | `assets/id/desktop/dashboard.webp`                             | `#fig-recruiter-screen-dashboard`                |
| 8      | `assets/id/desktop/notifications.webp`                         | `#fig-recruiter-screen-notifications`            |
| 9      | `assets/id/desktop/hiring-vacancies.webp`                      | `#fig-recruiter-screen-vacancies`                |
| 10     | `assets/id/desktop/hiring-pipeline.webp`                       | `#fig-recruiter-screen-pipeline`                 |
| 11     | `assets/id/desktop/hiring-interviews.webp`                     | `#fig-recruiter-screen-interviews`               |
| 12     | `assets/id/desktop/hiring-offers.webp`                         | `#fig-recruiter-screen-offers`                   |
| 13     | `assets/id/desktop/reports.webp`                               | `#fig-recruiter-screen-reports`                  |
| 14     | `assets/id/desktop/report-hiring-pipeline.webp`                | `#fig-recruiter-screen-report-hiring-pipeline`   |
| 15     | `assets/id/desktop/report-hiring-candidates.webp`              | `#fig-recruiter-screen-report-hiring-candidates` |
| 16     | `assets/id/desktop/report-performance-rating.webp`             | `#fig-recruiter-screen-report-performance`       |
| 17     | `assets/id/desktop/settings-password.webp`                     | `#fig-recruiter-screen-settings-password`        |
| 18     | `assets/id/desktop/settings-security.webp`                     | `#fig-recruiter-screen-settings-security`        |

:::

Lokal Inggris memakai urutan gambar yang sama dengan aset
`assets/en/desktop/` dan `assets/en/mobile/`. Pasangan mobile tersedia untuk
semua 12 gambar biasa di bawah `assets/<locale>/mobile/`.

## Indeks lintas bab {#recruiter-index-chapters}

- Fakta dan batas peran: [Gambaran peran Recruiter](#recruiter-overview).
- Navigasi, izin, rute, aksi, dan API:
  [Halaman, aksi, dan izin Recruiter](#recruiter-pages-actions).
- Panduan tugas: [Alur kerja Recruiter](#recruiter-workflows).
- Kesalahan, validasi, FAQ, dan serah terima:
  [Pemecahan masalah Recruiter](#recruiter-troubleshooting).
- Istilah: [Glosarium Recruiter](#recruiter-glossary) dan [Glosarium](#glossary).
- Panduan bersama: [Cara menggunakan panduan ini](#how-to-use),
  [Masuk ke aplikasi](#login), [Navigasi dan model izin](#navigation-and-permissions),
  [Kesalahan umum](#common-errors), dan
  [Konvensi tangkapan layar dan anotasi](#screenshot-conventions).
