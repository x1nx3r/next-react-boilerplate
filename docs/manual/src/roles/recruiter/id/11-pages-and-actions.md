# Halaman, aksi, dan izin Recruiter {#recruiter-pages-actions}

Bab ini adalah matriks cakupan tanpa celah untuk peran Recruiter. Isinya
menggabungkan keluaran statis `node scripts/manual/coverage.mjs --role recruiter`
dengan audit rute, layar, dan API saat runtime yang dilakukan sambil masuk
sebagai `recruiter@example.com` pada basis data demo hasil seed.

## Metode dan hasil cakupan {#recruiter-coverage-method}

Jalankan matriks statis dari akar repositori:

```sh
node scripts/manual/coverage.mjs --role recruiter
```

Laporan statis mengembalikan 9 token izin, 12 item navigasi, 16 halaman yang
dapat dijangkau (12 lewat navigasi dan 4 lewat penjaga langsung), 18 server
action yang cocok token, serta nol token tak dikenal, nol kode peran hilang, dan
nol item navigasi tanpa rute.

Audit runtime mengunjungi setiap rute dalam sesi browser, mengueri keluarga API
internal dan publik, dan mengonfirmasi satu positif palsu statis:

- `/exports` dihitung statis karena penjaga halamannya membaca
  `hris.report.view`. Saat runtime halaman ini juga memerlukan
  `hris.report.export` atau `hris.audit.read`; Recruiter tidak memiliki
  keduanya, jadi `/exports` dialihkan ke `/403`.
- `/settings` adalah halaman pengalihan tanpa penjaga yang langsung
  mengalihkan ke `/settings/profile`; ini bukan halaman konten dan tidak ada di
  navigasi.
- `/confirm-password` adalah halaman utilitas grup auth yang terautentikasi dan
  dapat dijangkau lewat URL oleh Recruiter yang sudah masuk, serta mendukung
  server action `confirmPasswordAction`.
- Dua rute detail dinamis `/hiring/vacancies/[id]` dan
  `/hiring/candidates/[id]` dapat dijangkau untuk catatan apa pun yang berada
  dalam cakupan; pengenal tak dikenal menampilkan halaman tidak ditemukan.

::: callout {type="warning" title="Cakupan statis versus penjaga runtime"}
CLI cakupan mencatat token izin pertama pada sumber halaman. Halaman yang
memeriksa token tambahan tetap dapat mengalihkan ke `/403`. Karena itu matriks
di bawah mencatat hasil runtime.
:::

::: table {#tbl-recruiter-coverage caption="Ringkasan cakupan Recruiter"}

| Metrik                                        | Nilai                                                                                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Token izin yang diberikan                     | 9 dari 100                                                                                                                                                   |
| Grup dan item navigasi yang terlihat          | 4 grup (Beranda, Pekerjaan, Rekrutmen, Laporan); 12 item (8 item aplikasi plus 4 item pengaturan)                                                            |
| Halaman yang dapat dijangkau (CLI statis)     | 16: 12 lewat navigasi dan 4 lewat penjaga langsung                                                                                                           |
| Halaman aplikasi internal runtime             | 15 (16 halaman statis dikurangi `/exports`, yang dialihkan ke `/403` saat runtime)                                                                           |
| Pengalihan `/settings` (baris terpisah)       | `/settings` dialihkan ke `/settings/profile`                                                                                                                 |
| Batas runtime `/exports`                      | Penjaga statis `hris.report.view`; runtime `/403` karena `hris.report.export` dan `hris.audit.read` tidak ada                                                |
| Rute catatan dinamis                          | 2: `/hiring/vacancies/[id]`, `/hiring/candidates/[id]`                                                                                                       |
| Kunci detail laporan yang terlihat            | 4 dari 13 kunci katalog: `employee.headcount`, `hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution`                                     |
| Halaman portal karier publik                  | 3: `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`                                                                        |
| Berkas rute `/api/v1/public`                  | 7 berkas dan 8 handler metode                                                                                                                                |
| Server action terjangkau (cek token)          | 18 dari 102 server action yang diekspor                                                                                                                      |
| Server action terjangkau (cek aktor/domain)   | 6: `moveApplicationStageAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction` |
| Kode peran hilang di registri                 | 0                                                                                                                                                            |
| Akun demo hilang dari seed                    | false                                                                                                                                                        |
| Item navigasi tanpa rute halaman              | 0                                                                                                                                                            |
| Token izin tak dikenal (nav/halaman/aksi)     | 0 / 0 / 0                                                                                                                                                    |
| Halaman aplikasi tanpa token izin             | 8, semuanya di luar cakupan Recruiter kecuali `/notifications` dan empat halaman `/settings/*`                                                               |
| Server action tanpa token literal             | 16; 6 dapat dijangkau Recruiter, sisanya milik modul lain                                                                                                    |
| Halaman terjangkau yang tidak ada di navigasi | 4: `/exports`, `/hiring/candidates/[id]`, `/hiring/vacancies/[id]`, `/reports/[key]`                                                                         |

:::

## Peta navigasi perekrutan {#recruiter-nav-map}

Sidebar disaring dari `src/config/navigation.ts` memakai 9 token izin
Recruiter. Label grup dan item ditampilkan dalam bahasa Indonesia dengan label
UI bahasa Inggris dalam tanda kurung.

::: table {#tbl-recruiter-nav-app caption="Peta navigasi aplikasi Recruiter"}

| Grup (EN)          | Item (EN)                  | Href                 | Syarat izin                                                        |
| ------------------ | -------------------------- | -------------------- | ------------------------------------------------------------------ |
| Beranda (Home)     | Dasbor (Dashboard)         | `/dashboard`         | tidak ada — selalu tampil                                          |
| Pekerjaan (Work)   | Notifikasi (Notifications) | `/notifications`     | tidak ada — selalu tampil                                          |
| Rekrutmen (Hiring) | Lowongan (Vacancies)       | `/hiring/vacancies`  | `hris.hiring.vacancy.read`                                         |
| Rekrutmen (Hiring) | Pipeline (Pipeline)        | `/hiring/pipeline`   | `hris.hiring.vacancy.read`                                         |
| Rekrutmen (Hiring) | Kandidat (Candidates)      | `/hiring/candidates` | `hris.hiring.candidate.read`                                       |
| Rekrutmen (Hiring) | Wawancara (Interviews)     | `/hiring/interviews` | `hris.hiring.candidate.read` ATAU `hris.hiring.application.manage` |
| Rekrutmen (Hiring) | Penawaran (Offers)         | `/hiring/offers`     | `hris.hiring.offer.manage` ATAU `hris.hiring.candidate.read`       |
| Laporan (Reports)  | Laporan (Reports)          | `/reports`           | `hris.report.view`                                                 |

:::

::: table {#tbl-recruiter-nav-settings caption="Navigasi pengaturan Recruiter (menu akun dan sub-navigasi pengaturan)"}

| Grup (EN)             | Item (EN)             | Href                   | Syarat izin                      |
| --------------------- | --------------------- | ---------------------- | -------------------------------- |
| Pengaturan (Settings) | Profil (Profile)      | `/settings/profile`    | setiap pengguna yang sudah masuk |
| Pengaturan (Settings) | Kata sandi (Password) | `/settings/password`   | setiap pengguna yang sudah masuk |
| Pengaturan (Settings) | Tampilan (Appearance) | `/settings/appearance` | setiap pengguna yang sudah masuk |
| Pengaturan (Settings) | Keamanan (Security)   | `/settings/security`   | setiap pengguna yang sudah masuk |

:::

Header juga menampilkan tombol buka/tutup sidebar, lonceng notifikasi,
pemilih bahasa (`English` / `Bahasa Indonesia`), tombol tema, dan menu akun.
Menu akun menaut ke Profil, Kata sandi, Tampilan, dan Keamanan.

### Item navigasi tersembunyi {#recruiter-nav-hidden}

Item yang tidak dapat dipakai Recruiter disaring agar sidebar tidak pernah
menampilkan tautan mati.

::: table {#tbl-recruiter-nav-hidden-items caption="Grup dan item navigasi yang disembunyikan dari Recruiter"}

| Grup atau item                                                               | Izin yang diperlukan                                                                                                   | Alasan disembunyikan                              |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Orang (Direktori, Organisasi, Kehadiran)                                     | `hris.employee.read`, `hris.org.read`, `hris.attendance.read`                                                          | Recruiter tidak memiliki token tersebut           |
| Saya (Profil saya, Kehadiran saya, Cuti saya, Slip gaji saya)                | `hris.self.read`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read`                               | Recruiter tidak memiliki token tersebut           |
| Penggajian (Periode dan proses, Penyesuaian, Slip gaji)                      | `hris.payroll.period.read`, `hris.payroll.run.read`, `hris.payroll.adjustment.read`, `hris.payroll.payslip.read`       | Recruiter tidak memiliki token tersebut           |
| Kinerja (Siklus, Kinerja saya, Ulasan tim, Kompetensi, Pengembangan, Karier) | token kinerja                                                                                                          | Recruiter tidak memiliki token tersebut           |
| Pekerjaan → Persetujuan                                                      | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` | Recruiter tidak memiliki token tersebut           |
| Laporan → Ekspor                                                             | `hris.report.export` ATAU `hris.audit.read`, plus `hris.report.view`                                                   | Recruiter tidak memiliki izin ekspor maupun audit |
| Administrasi (Pengguna, Peran, Cakupan akses, Log audit)                     | `hris.identity.user.read`, `hris.identity.role.read`, `hris.identity.access.manage`, `hris.audit.read`                 | Recruiter tidak memiliki token tersebut           |

:::

## Matriks izin {#recruiter-permissions}

Kode peran `HRIS-ROLE-005` memberikan tepat sembilan token izin dari
`src/lib/identity/permission-registry.ts`.

::: table {#tbl-recruiter-permission-matrix caption="Matriks izin Recruiter — token, efek, dan penjaga"}

| Token                            | Yang dibuka                                                                                                                        | Lokasi pemeriksaan                                                                                                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`       | Daftar lowongan, detail lowongan, papan pipeline, baca konfigurasi perekrutan, laporan pipeline perekrutan, label                  | Halaman Lowongan, Detail lowongan, Pipeline; `listVacancies`, `getVacancy`, `getPipeline`, `getHiringConfig`, `hiringPipelineReport`; nav Lowongan dan Pipeline                     |
| `hris.hiring.vacancy.edit`       | Buat dan ubah lowongan; terbitkan, tahan, tutup, arsipkan lowongan; opsi form manajer perekrutan                                   | Dialog buat/ubah lowongan; dialog siklus hidup; enam action lowongan; cakupan Hiring memperlakukan pemegang sebagai berlingkup perusahaan                                           |
| `hris.hiring.candidate.read`     | Daftar kandidat, profil kandidat, ringkasan lamaran dan riwayat tahap, daftar wawancara dan penawaran, laporan kandidat perekrutan | Halaman Kandidat dan Detail kandidat; halaman Wawancara dan Penawaran; `listCandidates`, `getCandidate`, `getApplication`, `listInterviews`, `listOffers`, `hiringCandidatesReport` |
| `hris.hiring.application.manage` | Pindahkan tahap lamaran; jadwalkan, perbarui, dan batalkan wawancara                                                               | Dialog dan action pindah tahap; dialog dan action wawancara; item nav Wawancara; cek domain di `moveApplicationStage`                                                               |
| `hris.hiring.scorecard.submit`   | Buka dan kirim dialog kartu penilaian (tetap bergantung pemeriksaan penugasan pewawancara atau manajer perekrutan)                 | Dialog dan `submitScorecard`; nav tidak diperlukan                                                                                                                                  |
| `hris.hiring.offer.manage`       | Buat dan ubah templat penawaran; buat dan kirim penawaran                                                                          | Tombol dan dialog halaman Penawaran; action templat penawaran; action penawaran                                                                                                     |
| `hris.hiring.convert`            | Konversi lamaran `HIRED` menjadi data Employee dan Employment                                                                      | Dialog konversi di profil kandidat; `convertApplication`; opsi form jenis hubungan kerja, unit organisasi, dan posisi                                                               |
| `hris.report.view`               | Katalog laporan, empat halaman laporan yang terlihat, tampilan tersimpan pribadi, penjaga pertama `/exports`                       | Halaman Laporan dan Detail laporan; action tampilan tersimpan; penjaga `/exports` (tetap gagal di penjaga kedua)                                                                    |
| `hris.export`                    | Penanda izin ekspor sensitif yang dipakai penjaga ekspor pelaporan                                                                 | Dimiliki tetapi tidak cukup sendiri: meminta atau mendaftar ekspor juga memerlukan `hris.report.export`                                                                             |

:::

### Hasil izin untuk pelaporan {#recruiter-report-permissions}

Katalog laporan berisi 13 kunci. `canViewReport` mengevaluasi izin setiap
definisi, atau `anyPermissions` bila didefinisikan. Recruiter dapat membuka
empat laporan dan menerima `403` untuk sembilan lainnya.

::: table {#tbl-recruiter-report-access caption="Visibilitas katalog laporan untuk Recruiter"}

| Kunci laporan                     | Izin yang diperlukan                             | Hasil untuk Recruiter                                                                                    |
| --------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `hris.report.view`                               | Terlihat dan berjalan; 9 filter                                                                          |
| `hiring.pipeline`                 | `hris.hiring.vacancy.read`                       | Terlihat dan berjalan; 10 filter; cakupan perekrutan perusahaan                                          |
| `hiring.candidates`               | `hris.hiring.candidate.read`                     | Terlihat dan berjalan; 11 filter; nama, email, dan telepon terlihat karena peran memiliki candidate read |
| `performance.rating_distribution` | `hris.report.view`                               | Terlihat; 4 filter; kolom `rating` disamarkan karena `hris.performance.cycle.read` tidak ada             |
| `employee.directory`              | `hris.employee.read`                             | `/403`                                                                                                   |
| `attendance.recap`                | `hris.attendance.read`                           | `/403`                                                                                                   |
| `leave.balances`                  | `hris.leave.read`                                | `/403`                                                                                                   |
| `leave.recap`                     | `hris.leave.read`                                | `/403`                                                                                                   |
| `payroll.summary`                 | `hris.payroll.run.read`                          | `/403`                                                                                                   |
| `payroll.variance`                | `hris.payroll.run.read`                          | `/403`                                                                                                   |
| `performance.competency_gap`      | `hris.competency.gap.read`                       | `/403`                                                                                                   |
| `identity.access_review`          | `hris.identity.user.read` ATAU `hris.audit.read` | `/403`                                                                                                   |
| `audit.events`                    | `hris.audit.read`                                | `/403`                                                                                                   |

:::

Kunci laporan tak dikenal (misalnya `/reports/not-a-report`) menampilkan
halaman tidak ditemukan; kunci dikenal tanpa izin mengalihkan ke `/403`.

## Halaman yang dapat dijangkau {#recruiter-pages}

Tabel di bawah mencantumkan setiap halaman yang dihitung CLI cakupan, penjaga
halamannya, cara menjangkaunya, dan hasil runtime pada baseline hasil seed.

::: table {#tbl-recruiter-pages caption="Halaman Recruiter yang dapat dijangkau dan status runtime"}

| Rute                      | Grup | Izin penjaga                                                                      | Lewat            | Hasil runtime pada baseline hasil seed                                                       |
| ------------------------- | ---- | --------------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------- |
| `/dashboard`              | app  | `hris.identity.user.read` (token pertama; cabang layanan mandiri untuk Recruiter) | nav              | 200; menampilkan kartu profil layanan mandiri, tiga kartu statistik, dan pintasan pengaturan |
| `/exports`                | app  | `hris.report.view`                                                                | penjaga langsung | Dialihkan ke `/403` karena `hris.report.export` dan `hris.audit.read` tidak ada              |
| `/hiring/candidates`      | app  | `hris.hiring.candidate.read`                                                      | nav + penjaga    | 200; filter plus status kosong _Tidak ada kandidat_                                          |
| `/hiring/candidates/[id]` | app  | `hris.hiring.candidate.read`                                                      | penjaga langsung | 200 untuk kandidat dalam cakupan; 404 untuk id tak dikenal; 403 di luar cakupan              |
| `/hiring/interviews`      | app  | `hris.hiring.application.manage`                                                  | nav + penjaga    | 200; tombol jadwalkan nonaktif, filter, dan status kosong                                    |
| `/hiring/offers`          | app  | `hris.hiring.offer.manage`                                                        | nav + penjaga    | 200; tombol buat nonaktif, filter, status kosong, dan kartu templat penawaran                |
| `/hiring/pipeline`        | app  | `hris.hiring.vacancy.read`                                                        | nav + penjaga    | 200; status kosong _Belum ada lowongan_ dengan tautan ke lowongan                            |
| `/hiring/vacancies`       | app  | `hris.hiring.vacancy.read`                                                        | nav + penjaga    | 200; filter status, kolom pencarian, status kosong, dan tombol **Lowongan baru**             |
| `/hiring/vacancies/[id]`  | app  | `hris.hiring.vacancy.read`                                                        | penjaga langsung | 200 untuk lowongan dalam cakupan; 404 untuk id tak dikenal; 403 di luar cakupan perusahaan   |
| `/notifications`          | app  | tidak ada (bercakupan sesi)                                                       | nav              | 200; filter Semua / Belum dibaca, Tandai semua dibaca, status kosong _Tidak ada notifikasi_  |
| `/reports`                | app  | `hris.report.view`                                                                | nav + penjaga    | 200; 4 kartu laporan pada bagian Karyawan, Perekrutan, dan Kinerja                           |
| `/reports/[key]`          | app  | `hris.report.view`                                                                | penjaga langsung | 200 untuk 4 kunci terlihat; `/403` untuk 9 kunci ditolak; 404 untuk kunci tak dikenal        |
| `/settings/appearance`    | app  | tidak ada (bercakupan sesi)                                                       | nav              | 200; pemilih tema, bahasa, dan tema warna                                                    |
| `/settings/password`      | app  | tidak ada (bercakupan sesi)                                                       | nav              | 200; form kata sandi saat ini, baru, dan konfirmasi                                          |
| `/settings/profile`       | app  | tidak ada (bercakupan sesi)                                                       | nav              | 200; form nama, email, telepon, dan jabatan                                                  |
| `/settings/security`      | app  | tidak ada (bercakupan sesi)                                                       | nav              | 200; status autentikasi dua faktor Nonaktif dan **Aktifkan 2FA**                             |

:::

### Pengalihan dan batas 403 {#recruiter-boundaries}

::: table {#tbl-recruiter-boundaries caption="Pengalihan dan rute terlarang Recruiter"}

| Rute                                                                           | Hasil runtime                    | Alasan                                                                    |
| ------------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------- |
| `/settings`                                                                    | Dialihkan ke `/settings/profile` | Titik masuk pengaturan lama                                               |
| `/exports`                                                                     | Dialihkan ke `/403`              | Memerlukan `hris.report.export` atau `hris.audit.read` selain view        |
| `/approvals`                                                                   | Dialihkan ke `/403`              | Tidak memiliki token persetujuan                                          |
| `/people`, `/people/[id]`, `/people/new`                                       | Dialihkan ke `/403`              | Memerlukan `hris.employee.read` atau `hris.employee.create`               |
| `/organization`                                                                | Dialihkan ke `/403`              | Memerlukan `hris.org.read`                                                |
| `/attendance` dan sub-halaman                                                  | Dialihkan ke `/403`              | Memerlukan izin kehadiran                                                 |
| `/me/profile`, `/me/payslips`, `/me/leave`, `/me/attendance`                   | Dialihkan ke `/403`              | Memerlukan `hris.self.read` atau token modul                              |
| `/payroll`, `/payroll/payslips`, `/payroll/adjustments`                        | Dialihkan ke `/403`              | Memerlukan izin penggajian                                                |
| `/performance` dan sub-halaman                                                 | Dialihkan ke `/403`              | Memerlukan token kinerja atau kompetensi                                  |
| `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit`                | Dialihkan ke `/403`              | Memerlukan token identitas atau audit                                     |
| `/reports/employee.directory`, `/reports/audit.events`, dan kunci ditolak lain | Dialihkan ke `/403`              | Izin definisi laporan tidak dimiliki                                      |
| `/hiring/vacancies/unknown-id`, `/hiring/candidates/unknown-id`                | Halaman tidak ditemukan (404)    | Catatan tidak ada pada baseline hasil seed                                |
| `/careers/stc`, `/careers/tcn` (huruf kecil)                                   | Halaman tidak ditemukan (404)    | Kode tenant dicocokkan persis; kode hasil seed adalah `STC`, `TCN`, `TCL` |

:::

Token izin tak dikenal pada navigasi, penjaga halaman, dan action: tidak ada.
Kode peran hilang di registri: tidak ada. Item navigasi terlihat tanpa rute:
tidak ada. Akun demo hasil seed ada di `prisma/seed.ts` dan di basis data hasil
seed.

## Server action yang dapat dijangkau {#recruiter-actions}

Server action memeriksa ulang izin dekat data. Menyembunyikan tombol tidak
pernah menjadi satu-satunya perlindungan.

### Server action dengan pemeriksaan token {#recruiter-actions-token}

::: table {#tbl-recruiter-actions-token caption="Server action terjangkau dengan token izin literal"}

| Action                      | Berkas                            | Token izin                       | Dipakai dari                                      |
| --------------------------- | --------------------------------- | -------------------------------- | ------------------------------------------------- |
| `createVacancyAction`       | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Dialog Lowongan baru di Lowongan                  |
| `updateVacancyAction`       | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Dialog Ubah lowongan di Lowongan dan detail       |
| `publishVacancyAction`      | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Dialog Terbitkan di Detail lowongan               |
| `holdVacancyAction`         | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Dialog Tahan di Detail lowongan                   |
| `closeVacancyAction`        | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Dialog Tutup di Detail lowongan                   |
| `archiveVacancyAction`      | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Dialog Arsipkan di Detail lowongan                |
| `scheduleInterviewAction`   | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.application.manage` | Dialog Jadwalkan wawancara di Wawancara           |
| `updateInterviewAction`     | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.application.manage` | Dialog Perbarui wawancara di Wawancara            |
| `cancelInterviewAction`     | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.application.manage` | Dialog Batalkan wawancara di Wawancara            |
| `submitScorecardAction`     | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.scorecard.submit`   | Dialog Kartu penilaian di Wawancara               |
| `createOfferTemplateAction` | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.offer.manage`       | Dialog Templat baru di Penawaran                  |
| `updateOfferTemplateAction` | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.offer.manage`       | Dialog Ubah templat di Penawaran                  |
| `createOfferAction`         | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.offer.manage`       | Dialog Penawaran baru di Penawaran                |
| `sendOfferAction`           | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.offer.manage`       | Dialog Kirim penawaran di Penawaran               |
| `convertApplicationAction`  | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.convert`            | Dialog Konversi di Detail kandidat                |
| `createSavedViewAction`     | `src/lib/reporting/ui-actions.ts` | `hris.report.view`               | Dialog Simpan tampilan di Detail laporan          |
| `updateSavedViewAction`     | `src/lib/reporting/ui-actions.ts` | `hris.report.view`               | Dialog Ubah tampilan tersimpan di Detail laporan  |
| `deleteSavedViewAction`     | `src/lib/reporting/ui-actions.ts` | `hris.report.view`               | Dialog Hapus tampilan tersimpan di Detail laporan |

:::

### Server action dengan pemeriksaan aktor dan domain {#recruiter-actions-domain}

::: table {#tbl-recruiter-actions-domain caption="Server action terjangkau tanpa token izin literal"}

| Action                           | Berkas                                     | Penjaga dan perilaku                                                                                                                                              |
| -------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moveApplicationStageAction`     | `src/lib/hiring/ui-actions.ts`             | Action terautentikasi; perintah domain memerlukan `hris.hiring.application.manage` ATAU manajer perekrutan lowongan yang ditugaskan, lalu memvalidasi mesin tahap |
| `updateProfileAction`            | `src/lib/settings/actions.ts`              | Action terautentikasi pada pengguna sendiri; memvalidasi nama, email, telepon, jabatan                                                                            |
| `markNotificationReadAction`     | `src/app/(app)/notifications/actions.ts`   | Action terautentikasi; notifikasi harus milik aktor                                                                                                               |
| `markAllNotificationsReadAction` | `src/app/(app)/notifications/actions.ts`   | Action terautentikasi; hanya memperbarui notifikasi belum dibaca milik aktor                                                                                      |
| `setLocale`                      | `src/lib/i18n/locale-actions.ts`           | Menerima `en` atau `id`, menyetel cookie `locale`, dan me-revalidasi layout                                                                                       |
| `confirmPasswordAction`          | `src/lib/auth/confirm-password-actions.ts` | Action terautentikasi; memverifikasi kata sandi dan menandai konfirmasi kata sandi terbaru                                                                        |

:::

Perubahan kata sandi mandiri dan aktif/nonaktif dua faktor memakai endpoint
klien Better Auth (`/api/auth/*`), bukan server action Next.

## Keluarga API {#recruiter-apis}

Endpoint internal diautentikasi dengan cookie sesi Better Auth. Endpoint
mutasi memerlukan permintaan same-origin tepercaya, kunci idempotensi (header
`idempotency-key` atau bidang body `client_request_id`), dan mengembalikan
`X-Request-Id`. Kesalahan memakai amplop
`{"error":{"code":"...","message":"...","requestId":"...","fields":{...}}}`.

### API perekrutan kanonis {#recruiter-api-hiring}

Rute internal kanonis berada di bawah `/api/v1/hiring/*`: 24 berkas rute
dengan 32 handler metode.

::: table {#tbl-recruiter-api-hiring caption="Keluarga API perekrutan kanonis yang dapat dijangkau Recruiter"}

| Keluarga               | Metode dan jalur                                                                                                                                                      | Izin                                                                                                              | Catatan                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Lowongan               | `GET` dan `POST` `/api/v1/hiring/vacancies`; `GET` dan `PATCH` `/api/v1/hiring/vacancies/{vacancyId}`                                                                 | `hris.hiring.vacancy.read`; edit memerlukan `hris.hiring.vacancy.edit`                                            | Filter `companyId`, `status`, `hiringManagerEmployeeId`, `q`, `cursor`, `limit`; POST mengembalikan 201                         |
| Siklus lowongan        | `POST` `/api/v1/hiring/vacancies/{vacancyId}/publish`, `/hold`, `/close`, `/archive`; `GET` `/api/v1/hiring/vacancies/{vacancyId}/pipeline`                           | `hris.hiring.vacancy.edit`; baca pipeline                                                                         | Publish memvalidasi konfigurasi; close menerima `reason` dan `activeApplications` HOLD atau REJECT                              |
| Kandidat               | `GET` `/api/v1/hiring/candidates`; `GET` `/api/v1/hiring/candidates/{candidateId}`                                                                                    | `hris.hiring.candidate.read`                                                                                      | Filter `vacancyId`, `stage`, `source`, `from`, `to`, `cursor`, `limit`; kandidat di luar cakupan 403                            |
| Lamaran                | `GET` `/api/v1/hiring/applications`; `GET` `/api/v1/hiring/applications/{applicationId}`; `POST` `/stage`; `POST` `/convert`                                          | baca kandidat; pindah tahap dan konversi dicek domain                                                             | Payload tahap memakai tepat satu dari `stage`, `toStage`, `status`; konversi memerlukan `HIRED` dan `hris.hiring.convert`       |
| Wawancara              | `GET` dan `POST` `/api/v1/hiring/interviews`; `GET` dan `PATCH` `/api/v1/hiring/interviews/{interviewId}`; `POST` `/cancel`; `POST` `/scorecard`; `GET` `/scorecards` | manage untuk jadwal dan perubahan; baca kandidat atau manage untuk baca; token kartu penilaian plus penugasan     | `warnings[]` lunak untuk konflik pewawancara; GET daftar mendukung `upcoming=true`                                              |
| Templat penawaran      | `GET` dan `POST` `/api/v1/hiring/offer-templates`; `GET` dan `PATCH` `/api/v1/hiring/offer-templates/{templateId}`                                                    | baca memerlukan offer manage, config manage, atau vacancy read; tulis memerlukan offer manage                     | Templat aktif mengisi pemilih templat penawaran                                                                                 |
| Penawaran              | `GET` dan `POST` `/api/v1/hiring/offers`; `GET` `/api/v1/hiring/offers/{offerId}`; `POST` `/api/v1/hiring/offers/{offerId}/send`                                      | `hris.hiring.offer.manage` atau candidate read; send memerlukan offer manage                                      | `offeredSalary` disamarkan tanpa `hris.salary.view`; send menerima EMAIL atau PORTAL; WhatsApp mengembalikan `CHANNEL_DISABLED` |
| Konfigurasi perekrutan | `GET` dan `PATCH` `/api/v1/hiring/config`                                                                                                                             | GET memerlukan vacancy read, config manage, atau portal manage; PATCH memerlukan config manage atau portal manage | GET Recruiter 200; PATCH 403 `FORBIDDEN_SCOPE`                                                                                  |

:::

Rute alias kompatibilitas tersedia untuk `/api/v1/interviews/*`,
`/api/v1/offers/*`, dan `/api/v1/applications/{applicationId}/convert`: 8
berkas rute. Rute tersebut mendelegasikan ke perintah dan izin domain yang sama.
Tidak ada rute daftar akar `/api/v1/vacancies`, `/api/v1/candidates`, atau
`/api/v1/applications`.

### API pelaporan {#recruiter-api-reporting}

::: table {#tbl-recruiter-api-reporting caption="Keluarga API pelaporan yang dapat dijangkau Recruiter"}

| Endpoint                                                                  | Hasil untuk Recruiter                                                                                                                        |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/reports`                                                     | 200; mengembalikan 4 definisi laporan yang terlihat oleh peran                                                                               |
| `GET /api/v1/reports/{key}`                                               | 200 untuk `employee.headcount`, `hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution`; 403 untuk kunci ditolak           |
| `GET /api/v1/reports/{key}/export` dan `POST /api/v1/reports/{key}/views` | Ekspor memerlukan `hris.report.export` (`403`); action tampilan tersimpan memerlukan `hris.report.view` dan berfungsi untuk tampilan pribadi |
| `GET /api/v1/reports/{key}/views` dan endpoint report-views               | Tampilan tersimpan pribadi milik aktor; tampilan dibagikan memerlukan `hris.report.catalog.manage` untuk dibuat                              |
| `GET /api/v1/exports` dan endpoint pekerjaan ekspor                       | 403 `FORBIDDEN_SCOPE` (`Missing permission: hris.report.export`)                                                                             |

:::

### API portal karier publik {#recruiter-api-public}

Endpoint portal publik tidak memerlukan autentikasi untuk baca dan memerlukan
sesi `CANDIDATE` untuk endpoint milik kandidat. Endpoint menerapkan batas laju
jendela tetap yang dicakup kode tenant ternormalisasi: baca 120 permintaan per
menit, mutasi 30 permintaan per menit. Sesi HRIS Recruiter yang memanggil
endpoint milik kandidat menerima `403 FORBIDDEN_SCOPE` dengan pesan
_Candidate portal requires a candidate account._

::: table {#tbl-recruiter-api-public caption="Endpoint API portal publik dan perilaku sesi Recruiter"}

| Metode  | Jalur                                                     | Perlu auth    | Hasil sesi Recruiter dan catatan                                                            |
| ------- | --------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/public/{tenantCode}/vacancies`                   | tidak         | 200; hanya lowongan OPEN; `q`, `cursor`, `limit` (maks 50); kosong pada baseline hasil seed |
| `GET`   | `/api/v1/public/{tenantCode}/vacancies/{vacancyId}`       | tidak         | 404 untuk lowongan belum terbit atau tak dikenal; 200 bidang publik untuk OPEN              |
| `POST`  | `/api/v1/public/{tenantCode}/candidate/register`          | tidak         | Membuat User kandidat, IdentityLink, Account, dan Candidate; memerlukan idempotensi         |
| `POST`  | `/api/v1/public/{tenantCode}/vacancies/{vacancyId}/apply` | sesi kandidat | 403 `FORBIDDEN_SCOPE` untuk recruiter; kandidat melamar sekali ke lowongan OPEN             |
| `GET`   | `/api/v1/public/{tenantCode}/me/profile`                  | sesi kandidat | 403 `FORBIDDEN_SCOPE` untuk recruiter                                                       |
| `PATCH` | `/api/v1/public/{tenantCode}/me/profile`                  | sesi kandidat | 403 `FORBIDDEN_SCOPE` untuk recruiter                                                       |
| `GET`   | `/api/v1/public/{tenantCode}/me/applications`             | sesi kandidat | 403 `FORBIDDEN_SCOPE` untuk recruiter                                                       |
| `POST`  | `/api/v1/public/{tenantCode}/offers/{offerId}/respond`    | sesi kandidat | 403 `FORBIDDEN_SCOPE` untuk recruiter; kandidat menerima atau menolak penawaran SENT        |

:::

Kode tenant diresolusi dengan pencarian persis dan peka huruf besar-kecil.
Tenant hasil seed adalah `STC`, `TCN`, dan `TCL`; `/api/v1/public/TCN/vacancies`
mengembalikan 200 dan `/api/v1/public/tcn/vacancies` mengembalikan 404
`NOT_FOUND`. Jalur permintaan di luar pola publik proxy (segmen tenant
`[A-Za-z0-9][A-Za-z0-9_-]{0,31}`, segmen id
`[A-Za-z0-9][A-Za-z0-9_-]{0,63}`) dialihkan ke `/login?next=...` bila tidak ada
cookie sesi.

## Halaman portal karier publik {#recruiter-public-pages}

::: table {#tbl-recruiter-public-pages caption="Halaman portal karier publik yang dapat dijangkau tanpa token izin recruiter"}

| Halaman                        | Konten dan perilaku                                                                                                                                                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/careers/[tenant]`            | Daftar posisi terbuka dengan tombol Area kandidat; menampilkan _Belum ada posisi terbuka_ pada baseline hasil seed                                                                                                            |
| `/careers/[tenant]/jobs/[id]`  | Detail lowongan terbit dengan deskripsi, kualifikasi, perusahaan, jumlah formasi, dan jenis pekerjaan; kartu lamaran menampilkan _Masuk untuk melamar_ dan Area kandidat untuk sesi recruiter karena sesi bukan akun kandidat |
| `/careers/[tenant]/me/profile` | Area profil kandidat; memerlukan sesi, mengalihkan ke `/login?next=...` tanpanya; menampilkan _Akun kandidat diperlukan_ untuk sesi recruiter                                                                                 |

:::

Sesi Recruiter bukan akun kandidat, jadi portal menampilkan ajakan masuk alih-alih
form lamaran. Recruiter tidak dapat melamar lowongan, mengubah profil
kandidat, atau menanggapi penawaran dari halaman ini.

## Analisis celah cakupan {#recruiter-gaps}

::: table {#tbl-recruiter-gaps caption="Celah cakupan dan penjelasannya"}

| Kategori celah                      | Nilai yang dilaporkan                                                                                                                                              | Penjelasan                                                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Kode peran hilang di registri       | tidak ada                                                                                                                                                          | `HRIS-ROLE-005` ada dengan 9 izin                                                                                                    |
| Akun demo hilang dari seed          | tidak ada                                                                                                                                                          | `recruiter@example.com` tersedia hasil seed                                                                                          |
| Item navigasi tanpa rute halaman    | tidak ada                                                                                                                                                          | Setiap href nav terlihat mengarah ke halaman                                                                                         |
| Token izin tak dikenal              | tidak ada pada navigasi, penjaga halaman, atau action                                                                                                              | Semua token ada di registri izin                                                                                                     |
| Halaman aplikasi tanpa token izin   | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security` | Hanya `/notifications` dan halaman pengaturan yang dapat dijangkau Recruiter; sisanya dialihkan ke `/403`                            |
| Server action tanpa token literal   | 16 action di kehadiran, konfirmasi auth, pindah tahap perekrutan, i18n, identitas, people, kinerja, pelaporan, pengaturan, dan notifikasi                          | Subset yang dapat dijangkau Recruiter: pindah tahap, pembaruan profil, dua aksi tandai notifikasi, locale, dan konfirmasi kata sandi |
| Halaman terjangkau tidak ada di nav | `/exports`, `/hiring/candidates/[id]`, `/hiring/vacancies/[id]`, `/reports/[key]`                                                                                  | `/exports` adalah 403 runtime; tiga lainnya rute detail yang dibuka dari daftar                                                      |

:::

**Hasil: nol celah tanpa penjelasan.** Setiap rute, server action, token izin,
keluarga API, dan batas yang dapat dijangkau didokumentasikan di bab ini atau
di [Layar dan bidang Recruiter](#recruiter-screens).
