# Halaman, navigasi, dan aksi yang dapat dijangkau {#hiring-manager-pages}

Manajer Perekrutan melihat **4 grup sidebar**, **12 item navigasi terlihat**
(8 item sidebar dan 4 item pengaturan), menjangkau **16 halaman** yang
tercantum pada CLI cakupan (12 item navigasi ditambah 4 rute khusus guard atau
dinamis) serta **2 halaman layanan mandiri khusus sesi** (`/me/attendance` dan
`/me/attendance/corrections`) yang tidak dicantumkan CLI statis sebagai
terjangkau. Peran dapat memanggil **4 dari 102 server action** melalui
pencocokan izin statis; **tujuh aksi ter-ekspor lain** tanpa token izin statis
dapat dijangkau melalui aturan domain, layanan mandiri karyawan sendiri, atau
sesi masuk: `moveApplicationStageAction`, `createCorrectionAction`,
`updateProfileAction`, `markNotificationReadAction`,
`markAllNotificationsReadAction`, `setLocale`, dan `confirmPasswordAction` —
**11 aksi ter-ekspor terjangkau yang terdokumentasi** secara total. `/exports` tercantum pada CLI cakupan
statis karena token guard pertamanya `hris.report.view`, tetapi halaman itu
kemudian memerlukan `hris.report.export` atau `hris.audit.read` dan mengalihkan
Manajer Perekrutan ke `/403`. `/settings` adalah pengalihan ke
`/settings/profile` dan tidak dihitung sebagai halaman konten.

## Metode dan hasil cakupan {#hiring-manager-coverage-method}

`node scripts/manual/coverage.mjs --role hiring-manager` membaca konfigurasi
navigasi (`src/config/navigation.ts`), registry izin
(`src/lib/identity/permission-registry.ts`), setiap guard `page.tsx`, dan file
aksi `"use server"`. Perintah tersebut menghasilkan matriks di bawah; bagian
selanjutnya bab ini menjabarkan setiap baris dan menyelaraskan keluaran statis
dengan aplikasi hasil seed secara langsung.
::: table {#tbl-hm-coverage caption="Hasil CLI cakupan untuk hiring-manager"}

| Metrik                                               | Nilai                                                                                                                                                                                                     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kode peran                                           | `HRIS-ROLE-006`                                                                                                                                                                                           |
| Akun demo                                            | `hiring.manager@example.com` (ada di `prisma/seed.ts`)                                                                                                                                                    |
| Token izin yang diberikan                            | 4 dari 100                                                                                                                                                                                                |
| Grup sidebar terlihat                                | 4: Beranda, Pekerjaan, Rekrutmen, Laporan                                                                                                                                                                 |
| Item navigasi terlihat                               | 12: 8 item sidebar + 4 item pengaturan                                                                                                                                                                    |
| Halaman terjangkau (CLI)                             | 16: 12 item navigasi + 4 rute khusus guard/dinamis                                                                                                                                                        |
| Layar konten efektif                                 | 17: 15 halaman efektif CLI ditambah 2 halaman layanan mandiri khusus sesi (`/me/attendance`, `/me/attendance/corrections`); baris `/exports` dari CLI mengalihkan ke `/403`; 3 halaman memerlukan ID data |
| Halaman khusus sesi di luar daftar CLI               | 2: `/me/attendance`, `/me/attendance/corrections`                                                                                                                                                         |
| Server action terjangkau (cocok izin statis)         | 4 dari 102 (`submitScorecardAction` dan tiga aksi tampilan tersimpan)                                                                                                                                     |
| Aksi ter-ekspor terjangkau tambahan (domain/sesi)    | 7: `moveApplicationStageAction`, `createCorrectionAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction`                    |
| Total aksi ter-ekspor terjangkau yang terdokumentasi | 11: 4 cocok izin statis + 7 aksi domain/sesi                                                                                                                                                              |
| Kode peran hilang di registry                        | tidak ada                                                                                                                                                                                                 |
| Akun demo hilang dari seed                           | tidak                                                                                                                                                                                                     |
| Item navigasi tanpa rute halaman                     | tidak ada                                                                                                                                                                                                 |
| Token navigasi, guard halaman, atau aksi tak dikenal | tidak ada                                                                                                                                                                                                 |

:::

## Peta navigasi {#hiring-manager-navigation}

Sidebar dibangun dari `src/config/navigation.ts`. Sebuah grup muncul hanya
bila setidaknya satu itemnya lolos predikat izin, dan sebuah item muncul hanya
bila predikatnya sendiri lolos. Sidebar Manajer Perekrutan dirender dengan
urutan Beranda, Pekerjaan, Rekrutmen, Laporan; menu akun di kiri bawah membuka
empat halaman pengaturan. Empat entri pengaturan yang terlihat dicantumkan
pada tabel kedua untuk kelengkapan.
::: table {#tbl-hm-nav caption="Peta navigasi — grup dan item yang terlihat"}

| Grup       | Item       | Rute                   | Terlihat bila                                                      |
| ---------- | ---------- | ---------------------- | ------------------------------------------------------------------ |
| Beranda    | Dasbor     | `/dashboard`           | tanpa token izin                                                   |
| Pekerjaan  | Notifikasi | `/notifications`       | tanpa token izin                                                   |
| Rekrutmen  | Lowongan   | `/hiring/vacancies`    | `hris.hiring.vacancy.read`                                         |
| Rekrutmen  | Pipeline   | `/hiring/pipeline`     | `hris.hiring.vacancy.read`                                         |
| Rekrutmen  | Kandidat   | `/hiring/candidates`   | `hris.hiring.candidate.read`                                       |
| Rekrutmen  | Wawancara  | `/hiring/interviews`   | `hris.hiring.candidate.read` ATAU `hris.hiring.application.manage` |
| Rekrutmen  | Penawaran  | `/hiring/offers`       | `hris.hiring.offer.manage` ATAU `hris.hiring.candidate.read`       |
| Laporan    | Laporan    | `/reports`             | grup `hris.report.view`; item `hris.report.view`                   |
| Pengaturan | Profil     | `/settings/profile`    | sesi masuk (daftar pengaturan, tanpa token)                        |
| Pengaturan | Kata sandi | `/settings/password`   | sesi masuk (daftar pengaturan, tanpa token)                        |
| Pengaturan | Tampilan   | `/settings/appearance` | sesi masuk (daftar pengaturan, tanpa token)                        |
| Pengaturan | Keamanan   | `/settings/security`   | sesi masuk (daftar pengaturan, tanpa token)                        |

:::
Grup dan item berikut disaring keluar untuk peran ini karena predikatnya
tidak dapat dipenuhi. Daftar ini dicantumkan agar pembaca yang membandingkan
panduan ini dengan panduan peran lain mengetahui apa yang sengaja tidak ada.
::: table {#tbl-hm-nav-hidden caption="Grup dan item navigasi yang disembunyikan dari Manajer Perekrutan"}

| Grup         | Item tersembunyi                                                     | Predikat yang tidak terpenuhi                                                                                                                        |
| ------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Orang        | Direktori, Organisasi, Kehadiran                                     | `hris.employee.read`, `hris.org.read`, `hris.attendance.read` tidak ada                                                                              |
| Saya         | Profil saya, Kehadiran saya, Cuti saya, Slip gaji saya               | `hris.self.read`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read` tidak ada                                                   |
| Pekerjaan    | Persetujuan                                                          | tidak ada satu pun dari empat token persetujuan (`leave.approve`, `attendance.correction.approve`, `developmentplan.approve`, `payroll.run.approve`) |
| Penggajian   | Periode & proses, Penyesuaian, Slip gaji                             | token penggajian tidak ada                                                                                                                           |
| Kinerja      | Siklus, Kinerja saya, Tinjauan tim, Kompetensi, Pengembangan, Karier | token kinerja, kompetensi, dan karier tidak ada                                                                                                      |
| Laporan      | Ekspor                                                               | memerlukan `hris.report.export` atau `hris.audit.read` (grup `hris.report.view` dipegang)                                                            |
| Administrasi | Pengguna, Peran, Cakupan akses, Log audit                            | token identitas dan audit tidak ada                                                                                                                  |

:::

## Matriks izin {#hiring-manager-permissions}

Peran memegang tepat `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`,
`hris.hiring.scorecard.submit`, dan `hris.report.view`. Tabel pertama mencakup
token domain perekrutan, tabel kedua empat laporan yang terlihat di katalog,
dan tabel ketiga token yang menjaga permukaan yang tidak boleh dijangkau
peran ini.
::: table {#tbl-hm-perm-hiring caption="Matriks izin perekrutan untuk HRIS-ROLE-006"}

| Token                            | Dipegang | Efek bagi Manajer Perekrutan                                                                                                    |
| -------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`       | ya       | Mendaftar dan membaca lowongan yang ditugaskan, papan pipeline, templat penawaran; diperlukan untuk layar lowongan              |
| `hris.hiring.vacancy.edit`       | tidak    | Tidak ada kontrol buat/ubah/terbitkan/tahan/tutup/arsipkan; perintah mutasi mengembalikan `FORBIDDEN_SCOPE`                     |
| `hris.hiring.config.manage`      | tidak    | Tidak dapat mengubah konfigurasi perekrutan; tetap dapat membaca `/api/v1/hiring/config` lewat `vacancy.read`                   |
| `hris.hiring.candidate.read`     | ya       | Mendaftar dan membaca kandidat, lamaran, riwayat tahap; membuka daftar wawancara dan penawaran hanya-baca                       |
| `hris.hiring.application.manage` | tidak    | Tidak dapat menjadwalkan, memperbarui, atau membatalkan wawancara; perpindahan tahap hanya lewat aturan manajer yang ditugaskan |
| `hris.hiring.scorecard.submit`   | ya       | Dialog dan aksi kartu penilaian; server juga memerlukan pewawancara yang ditugaskan atau manajer perekrutan vakansi             |
| `hris.hiring.offer.manage`       | tidak    | Tidak dapat membuat, mengirim, atau mengubah templat penawaran; halaman penawaran hanya-baca                                    |
| `hris.hiring.convert`            | tidak    | Tidak ada kontrol konversi kandidat menjadi karyawan                                                                            |
| `hris.hiring.portal.manage`      | tidak    | Tidak ada konfigurasi portal karier                                                                                             |
| `hris.salary.view`               | tidak    | Gaji ditawarkan dan bidang `salary` penawaran disamarkan; tidak ada laporan dalam cakupan yang memuat gaji                      |

:::
::: table {#tbl-hm-perm-reports caption="Matriks izin laporan untuk empat laporan yang terlihat"}

| Kunci laporan                     | Judul katalog             | Izin yang diperlukan         | Dapat dilihat | Kolom disamarkan                                         | Ekspor                                |
| --------------------------------- | ------------------------- | ---------------------------- | ------------- | -------------------------------------------------------- | ------------------------------------- |
| `employee.headcount`              | Jumlah karyawan           | `hris.report.view`           | ya            | tidak ada                                                | nonaktif (tanpa `hris.report.export`) |
| `hiring.pipeline`                 | Pipeline rekrutmen        | `hris.hiring.vacancy.read`   | ya            | tidak ada                                                | nonaktif                              |
| `hiring.candidates`               | Kandidat rekrutmen        | `hris.hiring.candidate.read` | ya            | tidak ada (email dan telepon diizinkan `candidate.read`) | nonaktif                              |
| `performance.rating_distribution` | Distribusi rating kinerja | `hris.report.view`           | ya            | `rating` (perlu `hris.performance.cycle.read`)           | nonaktif                              |

:::
Sembilan laporan katalog lainnya disembunyikan karena peran tidak memiliki
izin definisinya: `employee.directory` (`hris.employee.read`),
`attendance.recap` (`hris.attendance.read`), `leave.balances` dan `leave.recap`
(`hris.leave.read`), `payroll.summary` dan `payroll.variance`
(`hris.payroll.run.read`), `performance.competency_gap`
(`hris.competency.gap.read`), `identity.access_review`
(`hris.identity.user.read`), dan `audit.events` (`hris.audit.read`).
::: table {#tbl-hm-perm-unheld caption="Keluarga token lain yang tidak dipegang Manajer Perekrutan"}

| Keluarga token                                                      | Efek bila tidak dipegang                                                                                                                                                                                                                           |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hris.identity.*`                                                   | Tidak ada administrasi pengguna, peran, cakupan akses, tautan, atau penyamaran; dasbor menampilkan cadangan pribadi                                                                                                                                |
| `hris.employee.*`                                                   | Tidak ada layar direktori, profil, pembuatan, pembaruan, atau pembersihan karyawan                                                                                                                                                                 |
| `hris.self.read`, `hris.self.update`                                | Tidak diperlukan untuk `/settings/*` (dijaga sesi); `/me/profile`, `/me/leave`, dan `/me/payslips` mengalihkan ke `/403`, sedangkan `/me/attendance` dan `/me/attendance/corrections` tetap terjangkau sebagai halaman layanan mandiri khusus sesi |
| `hris.attendance.*`, `hris.leave.*`                                 | Tidak ada layar administrasi kehadiran, cuti, keputusan koreksi, atau persetujuan; halaman kehadiran dan permintaan koreksi sendiri tetap dapat dijangkau lewat sesi                                                                               |
| `hris.payroll.*`                                                    | Tidak ada layar periode, proses, penyesuaian, atau slip gaji penggajian                                                                                                                                                                            |
| `hris.performance.*`, `hris.competency.*`, `hris.careerpath.manage` | Tidak ada layar siklus kinerja, tinjauan, kompetensi, atau pengembangan                                                                                                                                                                            |
| `hris.report.export`, `hris.export`                                 | Tombol Ekspor nonaktif, `/exports` mengalihkan ke `/403`, tidak ada artefak ekspor                                                                                                                                                                 |
| `hris.audit.read`                                                   | Tidak ada layar log audit, tidak ada daftar ekspor audit, tidak ada akses langsung ke `/exports`                                                                                                                                                   |

:::

## Halaman yang dapat dijangkau {#hiring-manager-pages-table}

CLI cakupan melaporkan **16 halaman terjangkau**. Dua belas terlihat di
navigasi dan empat hanya guard atau dinamis (`/hiring/vacancies/[id]`,
`/hiring/candidates/[id]`, `/reports/[key]`, dan `/exports` yang hanya statis).
Tabel di bawah membaginya menjadi layar perekrutan, laporan dan ekspor, serta
pengaturan. Token guard yang ditulis `— (sesi)` ditegakkan oleh sesi masuk,
bukan token izin.
::: table {#tbl-hm-pages-hiring caption="Halaman perekrutan yang dapat dijangkau Manajer Perekrutan"}

| Rute                      | Izin guard                                                         | Dijangkau lewat   | Hasil efektif untuk peran ini                                                                                                         |
| ------------------------- | ------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `/hiring/vacancies`       | `hris.hiring.vacancy.read`                                         | navigasi + guard  | Daftar lowongan yang ditugaskan; filter status dan judul; hanya-baca; kosong di seed                                                  |
| `/hiring/vacancies/[id]`  | `hris.hiring.vacancy.read`                                         | guard, ID dinamis | Ringkasan, deskripsi, persyaratan, pipeline, dan konfigurasi kartu penilaian; 403 di luar cakupan yang ditugaskan, 404 bila tidak ada |
| `/hiring/pipeline`        | `hris.hiring.vacancy.read`                                         | navigasi + guard  | Pemilih lowongan dan papan tahap; status kosong dengan tombol Ke halaman lowongan bila tidak ada                                      |
| `/hiring/candidates`      | `hris.hiring.candidate.read`                                       | navigasi + guard  | Daftar kandidat dengan filter; dalam cakupan lowongan yang terlihat; kosong di seed                                                   |
| `/hiring/candidates/[id]` | `hris.hiring.candidate.read`                                       | guard, ID dinamis | Profil, lamaran, dan riwayat tahap; 403 di luar cakupan, 404 bila tidak ada                                                           |
| `/hiring/interviews`      | `hris.hiring.candidate.read` ATAU `hris.hiring.application.manage` | navigasi + guard  | Daftar wawancara dan filter status; hanya aksi Kartu penilaian, tanpa kontrol jadwal/kelola                                           |
| `/hiring/offers`          | `hris.hiring.offer.manage` ATAU `hris.hiring.candidate.read`       | navigasi + guard  | Daftar penawaran hanya-baca (gaji disamarkan) dan kartu templat penawaran                                                             |

:::
::: table {#tbl-hm-pages-reports caption="Halaman Dasbor, Pekerjaan, Laporan, dan Ekspor yang dapat dijangkau Manajer Perekrutan"}

| Rute             | Izin guard                                                | Dijangkau lewat      | Hasil efektif untuk peran ini                                                               |
| ---------------- | --------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------- |
| `/dashboard`     | `hris.identity.user.read` (tidak dipegang)                | navigasi + guard     | Kartu cadangan pribadi, kartu statistik, dan pintasan pengaturan                            |
| `/notifications` | — (sesi)                                                  | navigasi             | Daftar notifikasi sendiri, filter Semua/Belum dibaca, Tandai dibaca dan Tandai semua dibaca |
| `/reports`       | `hris.report.view`                                        | navigasi + guard     | Katalog dikelompokkan per modul dengan 4 kartu laporan                                      |
| `/reports/[key]` | `hris.report.view` + izin definisi laporan                | guard, kunci dinamis | Empat kunci laporan dirender; kunci tak dikenal 404; kunci lain mengalihkan `/403`          |
| `/exports`       | `hris.report.view` lalu `report.export` ATAU `audit.read` | URL langsung         | Mengalihkan ke `/403` untuk peran ini (tercantum di CLI hanya karena token guard pertama)   |

:::
::: table {#tbl-hm-pages-settings caption="Halaman pengaturan yang dapat dijangkau Manajer Perekrutan"}

| Rute                   | Izin guard | Dijangkau lewat                   | Hasil efektif untuk peran ini                                   |
| ---------------------- | ---------- | --------------------------------- | --------------------------------------------------------------- |
| `/settings/profile`    | — (sesi)   | navigasi pengaturan dan menu akun | Formulir profil untuk nama, email, telepon, dan jabatan sendiri |
| `/settings/password`   | — (sesi)   | navigasi pengaturan dan menu akun | Formulir ubah kata sandi; mencabut sesi lain                    |
| `/settings/appearance` | — (sesi)   | navigasi pengaturan dan menu akun | Kontrol tema, bahasa, dan tema warna                            |
| `/settings/security`   | — (sesi)   | navigasi pengaturan dan menu akun | Pengaktifan/penonaktifan autentikasi dua faktor                 |

:::
::: table {#tbl-hm-pages-selfservice caption="Halaman layanan mandiri khusus sesi yang dapat dijangkau Manajer Perekrutan (tidak ada di daftar terjangkau CLI)"}

| Rute                         | Izin guard | Dijangkau lewat                                                   | Hasil efektif untuk peran ini                                                                                                                                                                                                                         |
| ---------------------------- | ---------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/me/attendance`             | — (sesi)   | URL langsung                                                      | Kartu absen dengan status hari ini, kontrol check-in/out, mode kerja, foto, dan koordinat opsional; tautan permintaan koreksi; riwayat kehadiran dan kuota cuti tersembunyi (tanpa `hris.attendance.read` / `hris.leave.read`), Cuti saya tersembunyi |
| `/me/attendance/corrections` | — (sesi)   | URL langsung atau tautan Permintaan koreksi dari `/me/attendance` | Formulir Ajukan koreksi (Tanggal kerja, Jenis koreksi, Waktu absensi yang diusulkan, Alasan) plus daftar Permintaan koreksi saya                                                                                                                      |

:::
`/settings` sendiri tidak memiliki konten: halaman itu mengalihkan ke `/settings/profile`. Halaman `/403` adalah tujuan guard dan didokumentasikan pada [Daftar terlarang dan di luar cakupan](#hiring-manager-boundaries); `/login` dan rute autentikasi lain dibahas pada bab [Masuk ke aplikasi](#login) bersama. Dua halaman layanan mandiri khusus sesi melengkapi **17 halaman efektif** (15 efektif CLI + 2). CLI statis tidak mencantumkannya sebagai terjangkau karena `/me/attendance` memanggil `can(...)` hanya untuk bagian riwayat/kuota bersyarat tanpa mengalihkan, dan `/me/attendance/corrections` hanya muncul di catatan halaman tanpa guard. Probing langsung memastikan keduanya mengembalikan HTTP 200 untuk `hiring.manager@example.com` (judul halaman `Kehadiran saya` dan `Koreksi kehadiran`).

## Server action yang dapat dijangkau {#hiring-manager-actions}

CLI cakupan mencocokkan **4 dari 102 server action** dengan token yang
dipegang. `submitScorecardAction` dijaga `hris.hiring.scorecard.submit`; tiga
aksi tampilan tersimpan dijaga `hris.report.view`. Tujuh aksi ter-ekspor lain
tanpa token izin statis dapat dijangkau: `moveApplicationStageAction` (aturan
domain manajer perekrutan yang ditugaskan), `createCorrectionAction` (permintaan
koreksi karyawan sendiri), `updateProfileAction`, `markNotificationReadAction`,
`markAllNotificationsReadAction`, `setLocale`, dan `confirmPasswordAction`.
Tabel mencatat setiap gate; tabel terakhir mencantumkan aksi ter-ekspor yang
tidak dapat dijangkau dari layar Manajer Perekrutan.
::: table {#tbl-hm-actions-static caption="Server action yang cocok dengan token izin yang dipegang"}

| Aksi                    | File                              | Izin                           | Titik masuk layar                                      |
| ----------------------- | --------------------------------- | ------------------------------ | ------------------------------------------------------ |
| `submitScorecardAction` | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.scorecard.submit` | Dialog Kartu penilaian pada `/hiring/interviews`       |
| `createSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | Dialog Simpan tampilan pada `/reports/[key]`           |
| `updateSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | Ubah tampilan tersimpan sendiri pada `/reports/[key]`  |
| `deleteSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | Hapus tampilan tersimpan sendiri pada `/reports/[key]` |

:::
::: table {#tbl-hm-actions-domain caption="Server action yang dapat dijangkau lewat aturan domain atau sesi masuk"}

| Aksi                             | File                                       | Gate                                                                                                                                                                                                                            |
| -------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moveApplicationStageAction`     | `src/lib/hiring/ui-actions.ts`             | Klien terautentikasi; `moveApplicationStage` mengizinkan `hris.hiring.application.manage` ATAU manajer perekrutan vakansi yang ditugaskan                                                                                       |
| `createCorrectionAction`         | `src/lib/attendance/me-actions.ts`         | Klien terautentikasi; `createCorrection` menyelesaikan data karyawan aktor sendiri (`resolveOwnEmployee`), memerlukan kepegawaian aktif dan cakupan tenant; dapat dijangkau dari CorrectionForm di `/me/attendance/corrections` |
| `updateProfileAction`            | `src/lib/settings/actions.ts`              | Klien terautentikasi; hanya memperbarui profil pengguna yang masuk sendiri                                                                                                                                                      |
| `markNotificationReadAction`     | `src/app/(app)/notifications/actions.ts`   | Klien terautentikasi; hanya baris notifikasi milik aktor                                                                                                                                                                        |
| `markAllNotificationsReadAction` | `src/app/(app)/notifications/actions.ts`   | Klien terautentikasi; hanya notifikasi belum dibaca milik aktor                                                                                                                                                                 |
| `setLocale`                      | `src/lib/i18n/locale-actions.ts`           | Memvalidasi locale dan mengatur cookie `locale`; dapat dijangkau dari pengalih bahasa dan Tampilan                                                                                                                              |
| `confirmPasswordAction`          | `src/lib/auth/confirm-password-actions.ts` | Sesi masuk, batas laju 5 per menit, memverifikasi kata sandi saat ini; dipakai `/confirm-password`                                                                                                                              |

:::
::: table {#tbl-hm-actions-unreachable caption="Server action ter-ekspor yang tidak dapat dijangkau dari layar peran ini"}

| Aksi                                                                                                                                    | File                                  | Mengapa tidak dapat dijangkau                                              |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------- |
| `createVacancyAction`, `updateVacancyAction`, `publishVacancyAction`, `holdVacancyAction`, `closeVacancyAction`, `archiveVacancyAction` | `src/lib/hiring/ui-actions.ts`        | Memerlukan `hris.hiring.vacancy.edit`                                      |
| `scheduleInterviewAction`, `updateInterviewAction`, `cancelInterviewAction`                                                             | `src/lib/hiring/ui-actions.ts`        | Memerlukan `hris.hiring.application.manage`                                |
| `createOfferTemplateAction`, `updateOfferTemplateAction`, `createOfferAction`, `sendOfferAction`                                        | `src/lib/hiring/ui-actions.ts`        | Memerlukan `hris.hiring.offer.manage`                                      |
| `convertApplicationAction`                                                                                                              | `src/lib/hiring/ui-actions.ts`        | Memerlukan `hris.hiring.convert`                                           |
| `requestExportAction`, `createExportDownloadTokenAction`                                                                                | `src/lib/reporting/ui-actions.ts`     | Memerlukan `hris.report.export`; tombol Ekspor nonaktif dan `/exports` 403 |
| `cancelLeaveAction`                                                                                                                     | `src/lib/attendance/me-actions.ts`    | `/me/leave` mengalihkan ke `/403` untuk peran ini                          |
| `updateSelfProfileAction`                                                                                                               | `src/lib/people/ui-actions.ts`        | Layar layanan mandiri karyawan (`/me/profile`) tidak dapat dijangkau       |
| `completeOnboardingTaskAction`, `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`                                            | `src/lib/people/ui-record-actions.ts` | Layar onboarding HR memerlukan `hris.employee.update` / izin HRD           |
| `assignPeerReviewersAction`, `computeGapsAction`                                                                                        | `src/lib/performance/ui-actions.ts`   | Layar pengelolaan kinerja memerlukan izin kinerja                          |
| `endMyImpersonationAction`                                                                                                              | `src/lib/identity/actions.ts`         | Tidak ada sesi atau izin penyamaran yang tersedia untuk peran ini          |

:::

## Permukaan API {#hiring-manager-api-surface}

Rute API internal di bawah `/api/v1/hiring` memeriksa token dan cakupan yang
sama dengan layar. Manajer Perekrutan dapat memanggil endpoint baca di bawah;
hasilnya dibatasi pada lowongan yang ditugaskan. Mutasi ditolak kecuali token
yang dipegang atau aturan domain manajer yang ditugaskan mengizinkannya.
::: table {#tbl-hm-api-read caption="Endpoint baca yang dapat dipanggil Manajer Perekrutan"}

| Metode dan rute                                          | Gate izin                                              | Catatan                                                                           |
| -------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `GET /api/v1/hiring/vacancies`                           | `hris.hiring.vacancy.read`                             | Filter `companyId`, `status`, `hiringManagerEmployeeId`, `q`, kursor, limit       |
| `GET /api/v1/hiring/vacancies/{vacancyId}`               | `hris.hiring.vacancy.read`                             | Cakupan yang ditugaskan ditegakkan; lowongan lain mengembalikan `FORBIDDEN_SCOPE` |
| `GET /api/v1/hiring/vacancies/{vacancyId}/pipeline`      | `hris.hiring.vacancy.read`                             | Data papan tahap untuk lowongan yang ditugaskan                                   |
| `GET /api/v1/hiring/candidates`                          | `hris.hiring.candidate.read`                           | Filter lowongan, tahap, sumber, tanggal, kursor, limit                            |
| `GET /api/v1/hiring/candidates/{candidateId}`            | `hris.hiring.candidate.read`                           | Kandidat dalam cakupan lowongan yang ditugaskan                                   |
| `GET /api/v1/hiring/applications`                        | `hris.hiring.candidate.read`                           | Ringkasan lamaran dalam cakupan yang ditugaskan                                   |
| `GET /api/v1/hiring/applications/{applicationId}`        | `hris.hiring.candidate.read`                           | Detail lamaran dengan riwayat tahap                                               |
| `GET /api/v1/hiring/interviews`                          | `hris.hiring.candidate.read` ATAU `application.manage` | Filter akan datang/status/tanggal                                                 |
| `GET /api/v1/hiring/interviews/{interviewId}`            | `hris.hiring.candidate.read` ATAU `application.manage` | Detail wawancara dan kartu penilaian                                              |
| `GET /api/v1/hiring/interviews/{interviewId}/scorecards` | `hris.hiring.candidate.read` ATAU `application.manage` | Kartu penilaian untuk wawancara                                                   |
| `GET /api/v1/hiring/offers`                              | `hris.hiring.offer.manage` ATAU `candidate.read`       | Bidang gaji disamarkan untuk peran ini                                            |
| `GET /api/v1/hiring/offers/{offerId}`                    | `hris.hiring.offer.manage` ATAU `candidate.read`       | Detail penawaran tersamar dalam cakupan yang ditugaskan                           |
| `GET /api/v1/hiring/offer-templates`                     | `offer.manage`, `config.manage` ATAU `vacancy.read`    | Daftar templat dapat dibaca karena `vacancy.read` dipegang                        |
| `GET /api/v1/hiring/config`                              | `vacancy.read`, `config.manage` ATAU `portal.manage`   | Mengembalikan sumber perekrutan, pipeline bawaan, dan label tahap publik          |

:::
::: table {#tbl-hm-api-mutations caption="Endpoint mutasi dan hasilnya untuk Manajer Perekrutan"}

| Metode dan rute                                                                                                                    | Gate yang diperlukan                                                                            | Hasil untuk peran ini                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/hiring/interviews/{interviewId}/scorecard`                                                                           | `hris.hiring.scorecard.submit` plus pewawancara yang ditugaskan atau manajer perekrutan vakansi | Diizinkan hanya bila ditugaskan; `SCORECARD_INCOMPLETE` bila kriteria belum lengkap                                          |
| `POST /api/v1/hiring/applications/{applicationId}/stage`                                                                           | `hris.hiring.application.manage` ATAU manajer perekrutan yang ditugaskan                        | Diizinkan pada lamaran berjalan dari lowongan yang ditugaskan; `STAGE_TRANSITION_INVALID` bila pipeline melarang perpindahan |
| `POST /api/v1/hiring/vacancies`, `PATCH /api/v1/hiring/vacancies/{id}`, `POST .../publish`, `.../hold`, `.../close`, `.../archive` | `hris.hiring.vacancy.edit`                                                                      | `FORBIDDEN_SCOPE`                                                                                                            |
| `POST /api/v1/hiring/interviews`, `PATCH /api/v1/hiring/interviews/{id}`, `POST .../cancel`                                        | `hris.hiring.application.manage`                                                                | `FORBIDDEN_SCOPE`                                                                                                            |
| `POST /api/v1/hiring/offer-templates`, `PATCH /api/v1/hiring/offer-templates/{id}`, `POST /api/v1/hiring/offers`, `POST .../send`  | `hris.hiring.offer.manage`                                                                      | `FORBIDDEN_SCOPE`                                                                                                            |
| `POST /api/v1/hiring/applications/{applicationId}/convert`                                                                         | `hris.hiring.convert`                                                                           | `FORBIDDEN_SCOPE`                                                                                                            |
| `PATCH /api/v1/hiring/config`                                                                                                      | `hris.hiring.config.manage`                                                                     | `FORBIDDEN_SCOPE`                                                                                                            |

:::
Rute mutasi perekrutan memerlukan kunci idempotensi pada header atau body;
kunci yang tidak ada ditolak. Endpoint portal karier publik di bawah
`/api/v1/public/{tenantCode}/*` adalah permukaan terpisah untuk kandidat:
daftar dan detail lowongan bersifat publik, sedangkan pendaftaran, lamaran,
profil, lamaran saya, dan respons penawaran memerlukan sesi kandidat. Sesi
Manajer Perekrutan internal bukan sesi kandidat dan tidak dapat memakai
endpoint area kandidat.
::: table {#tbl-hm-api-selfservice caption="Endpoint layanan mandiri kehadiran yang dapat dipanggil Manajer Perekrutan"}

| Metode dan rute                       | Gate                                                                                     | Perilaku untuk peran ini                                                                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/attendance/check-in`    | Sesi masuk + karyawan aktif sendiri (`resolveOwnEmployee`); tanpa token izin             | Mencatat event CLOCK_IN untuk `STC-00006`; memerlukan kunci idempotensi; menegakkan aturan foto, geofence, kuota WFH, dan shift                  |
| `POST /api/v1/attendance/check-out`   | Sesi masuk + karyawan aktif sendiri                                                      | Mencatat CLOCK_OUT; memerlukan check-in terbuka (`NO_OPEN_CHECK_IN`) dan kunci idempotensi                                                       |
| `POST /api/v1/attendance/corrections` | Sesi masuk + karyawan sendiri (orang lain memerlukan `hris.attendance.correction.admin`) | Membuat koreksi PENDING, memulai alur kerja `ATTENDANCE_CORRECTION`, dan menulis `ATTENDANCE_CORRECTION_REQUESTED`; memerlukan kunci idempotensi |
| `GET /api/v1/attendance/corrections`  | `hris.attendance.read`                                                                   | Tidak dapat dipanggil peran ini (`FORBIDDEN_SCOPE`)                                                                                              |

:::

## Ringkasan cakupan {#hiring-manager-coverage}

Tabel di bawah mencatat metrik yang dicetak CLI cakupan, hasil audit statis,
dan pengamatan aplikasi hasil seed secara langsung. CLI statis menandai
"celah" yang merupakan catatan wiring produk yang sama untuk semua peran
(halaman aplikasi tanpa guard dan aksi tanpa token statis); tidak satu pun
membuat rute atau aksi dalam panduan ini tidak terjelaskan.
::: table {#tbl-hm-coverage-summary caption="Ringkasan cakupan dan rekonsiliasi untuk hiring-manager"}

| Metrik                                                | Nilai                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token izin yang diberikan                             | 4                                                                                                                                                                                                                                                                                                                                                                                        |
| Item navigasi terlihat                                | 12 (8 sidebar + 4 pengaturan)                                                                                                                                                                                                                                                                                                                                                            |
| Halaman terjangkau CLI cakupan                        | 16                                                                                                                                                                                                                                                                                                                                                                                       |
| Halaman terjangkau pada baseline hasil seed           | 17 efektif: 15 halaman efektif CLI (termasuk `/reports/[key]` untuk 4 kunci) ditambah 2 halaman layanan mandiri khusus sesi (`/me/attendance`, `/me/attendance/corrections`); `/exports` mengalihkan ke `/403`                                                                                                                                                                           |
| Aksi terjangkau CLI cakupan                           | 4 dari 102 (cocok izin statis)                                                                                                                                                                                                                                                                                                                                                           |
| Aksi ter-ekspor terjangkau yang terdokumentasi        | 11 (4 statis + 7 aksi domain/sesi)                                                                                                                                                                                                                                                                                                                                                       |
| Token tak dikenal di navigasi, guard, atau aksi       | tidak ada                                                                                                                                                                                                                                                                                                                                                                                |
| Kode peran atau akun demo hilang di seed              | tidak ada                                                                                                                                                                                                                                                                                                                                                                                |
| Item navigasi tanpa rute halaman                      | tidak ada                                                                                                                                                                                                                                                                                                                                                                                |
| Halaman aplikasi tanpa guard (seluruh produk)         | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security`; `/approvals` dan `/settings` mengalihkan untuk peran ini, sedangkan `/notifications`, empat halaman pengaturan, dan `/me/attendance/corrections` (serta `/me/attendance`) adalah halaman terjangkau yang dijaga sesi |
| Aksi tanpa pemeriksaan izin statis (seluruh produk)   | 16 aksi ter-ekspor; 7 terjangkau untuk peran ini lewat pemeriksaan domain atau sesi (`moveApplicationStageAction`, `createCorrectionAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction`)                                                                                                                |
| Halaman terjangkau yang tidak ditautkan dari navigasi | `/exports` (efektif 403), `/hiring/vacancies/[id]`, `/hiring/candidates/[id]`, `/reports/[key]`                                                                                                                                                                                                                                                                                          |

:::
::: callout {type="note" title="Mengapa /exports tetap didokumentasikan"}
Alat cakupan statis membaca token izin pertama pada file halaman dan mencatat
`/exports` karena halaman memanggil `can(actor, "hris.report.view")`. Halaman
juga segera memeriksa `hris.report.export` dan `hris.audit.read`:
`if (!canView || (!canExport && !canAudit)) redirect("/403")`. Untuk peran ini
`canView` benar dan `canExport` serta `canAudit` keduanya salah, sehingga
kunjungan langsung berakhir di `/403`. Harness tangkapan layar juga menolak
rute ini sebagai tidak terjangkau untuk peran ini, sehingga tidak ada tangkapan
layarnya.
:::

## Daftar terlarang dan di luar cakupan {#hiring-manager-boundaries}

Rute dan aksi berikut berada di luar cakupan Manajer Perekrutan. Guard rute
mengalihkan ke `/403`; API atau server action mengembalikan kesalahan berkode
yang ditunjukkan pada
[Penanganan masalah Manajer Perekrutan](#hiring-manager-troubleshooting).
`/me/attendance` dan `/me/attendance/corrections` **bukan** terlarang: keduanya
halaman layanan mandiri khusus sesi yang tercantum pada
[Halaman layanan mandiri khusus sesi](#tbl-hm-pages-selfservice).
::: table {#tbl-hm-boundaries-routes caption="Area rute terlarang dan batas yang teramati"}

| Area rute                                                                            | Guard atau aturan                                               | Hasil untuk Manajer Perekrutan                                  |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------- | --------------------------------------------------------------- |
| `/exports`                                                                           | `report.view` lalu memerlukan `report.export` atau `audit.read` | Pengalihan ke `/403`                                            |
| `/people`, `/people/new`, `/people/[id]`                                             | `hris.employee.read` / `hris.employee.create`                   | Pengalihan ke `/403`                                            |
| `/organization`                                                                      | `hris.org.read`                                                 | Pengalihan ke `/403`                                            |
| `/attendance`, `/attendance/*`, `/corrections/*`                                     | token izin kehadiran                                            | Pengalihan ke `/403`                                            |
| `/me/profile`, `/me/leave`, `/me/payslips`                                           | token mandiri, cuti, dan slip gaji                              | Pengalihan ke `/403`                                            |
| `/approvals`, `/approvals/[id]`                                                      | token persetujuan                                               | Pengalihan ke `/403` (item navigasi disembunyikan)              |
| `/payroll`, `/payroll/*`, `/payslips/[id]`                                           | token penggajian                                                | Pengalihan ke `/403`                                            |
| `/performance`, `/performance/*`                                                     | token kinerja, kompetensi, dan karier                           | Pengalihan ke `/403`                                            |
| `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/audit` | token identitas dan audit                                       | Pengalihan ke `/403`                                            |
| `/hiring/vacancies/[id]` di luar cakupan yang ditugaskan                             | cakupan lowongan yang ditugaskan                                | Pengalihan ke `/403`; ID yang tidak ada merender 404            |
| `/hiring/candidates/[id]` di luar cakupan yang ditugaskan                            | cakupan kandidat melalui lowongan yang terlihat                 | Pengalihan ke `/403`; ID yang tidak ada merender 404            |
| `/reports/[key]` untuk laporan tanpa izin definisinya                                | `canViewReport(actor, definition)`                              | Pengalihan ke `/403`; kunci tak dikenal merender 404            |
| Mutasi `/api/v1/hiring/*` tanpa token yang diperlukan                                | pemeriksaan izin dan cakupan                                    | Kesalahan berkode (`FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`) |
| `/api/v1/public/{tenantCode}/me/*`, lamaran, dan respons penawaran                   | sesi kandidat                                                   | Tidak dapat dipakai sesi HRIS internal                          |
| `/api/internal/jobs/run`                                                             | token job internal                                              | Bukan permukaan pengguna; nonaktif tanpa token                  |

:::
::: table {#tbl-hm-boundaries-actions caption="Aksi di luar cakupan dan penolakannya"}

| Upaya                                                                                                      | Hasil                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Membuka lowongan yang tidak ditugaskan ke `STC-00006`                                                      | `/403` dari `assertVacancyInScope` (`FORBIDDEN_SCOPE`)                                                                                       |
| Memindahkan lamaran lowongan yang tidak ditugaskan                                                         | `FORBIDDEN_SCOPE` dari `moveApplicationStage`                                                                                                |
| Mengirim kartu penilaian untuk wawancara di mana aktor bukan pewawancara maupun manajer perekrutan vakansi | `FORBIDDEN_SCOPE` dari `submitScorecard`                                                                                                     |
| Membuat atau mengubah lowongan                                                                             | `FORBIDDEN_SCOPE` (token tidak ada)                                                                                                          |
| Menjadwalkan, memperbarui, atau membatalkan wawancara                                                      | `FORBIDDEN_SCOPE` (token tidak ada)                                                                                                          |
| Membuat atau mengirim penawaran, atau mengubah templat penawaran                                           | `FORBIDDEN_SCOPE` (token tidak ada)                                                                                                          |
| Mengonversi kandidat yang diterima                                                                         | `FORBIDDEN_SCOPE` (token tidak ada)                                                                                                          |
| Membaca data tenant lain                                                                                   | `TENANT_SCOPE_VIOLATION` (dirender sebagai `/403` di halaman)                                                                                |
| Meminta ekspor atau mengunduh artefak ekspor                                                               | `FORBIDDEN_SCOPE` (token tidak ada); tombol nonaktif                                                                                         |
| Membagikan tampilan tersimpan kepada pengguna lain                                                         | Opsi visibilitas Dibagikan memerlukan `hris.report.catalog.manage`; hanya Pribadi yang ditawarkan                                            |
| Melihat gaji tersamar dari penawaran                                                                       | Gaji null dan ditandai di `maskedFields`; UI merender `••••` dengan tooltip `Disembunyikan karena peran Anda tidak dapat melihat bidang ini` |
| Melihat nilai `rating` tinjauan kinerja                                                                    | Kolom dihilangkan dari `visibleReportColumns`; peringatan mencantumkan `Rating` sebagai disamarkan                                           |

:::
