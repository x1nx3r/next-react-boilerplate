# Halaman, navigasi, dan tindakan {#manager-pages-and-actions}

Bab ini adalah matriks cakupan untuk `HRIS-ROLE-007`. Isinya dihasilkan dari `node scripts/manual/coverage.mjs --role manager` (15 token izin yang diberikan, 20 entri navigasi yang dihitung coverage — 16 item sidebar utama langsung ditambah 4 tautan halaman pengaturan —, 30 halaman yang dapat dijangkau dengan 10 halaman guard langsung yang tidak tertaut di sidebar, dan 12 server action ber-guard token yang dapat dijangkau) dan diverifikasi terhadap aplikasi hasil seed langsung pada 1 Januari 2026 (Asia/Jakarta).

## Peta sidebar {#manager-sidebar-map}

Sidebar utama dirender oleh `src/components/app-shell/app-sidebar.tsx` memakai `filterNavGroups(navGroups)` dari `src/config/navigation.ts`. Manajer melihat **tujuh grup sidebar dan 16 item**; grup Rekrutmen dan Administrasi tidak ada karena tidak ada itemnya yang cocok dengan token yang diberikan. Empat tautan pengaturan **bukan** bagian dari sidebar utama: `src/components/settings/settings-nav.tsx` merendernya sebagai `SettingsNav` di dalam tata letak `/settings`, dan dasbor menyediakan pintasan **Profil**, **Kata sandi**, dan **Keamanan**. `coverage.mjs` melaporkan 20 entri navigasi karena juga menghitung `settingsNavItems`.

::: table {#tbl-manager-sidebar caption="Grup dan item sidebar utama yang terlihat oleh Manajer"}

| Grup       | Item           | Href                       | Aturan izin                                                                                                                       |
| ---------- | -------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Beranda    | Dasbor         | `/dashboard`               | hanya sesi                                                                                                                        |
| Orang      | Direktori      | `/people`                  | `hris.employee.read`                                                                                                              |
| Orang      | Kehadiran      | `/attendance`              | `hris.attendance.read`                                                                                                            |
| Saya       | Profil saya    | `/me/profile`              | `hris.self.read`                                                                                                                  |
| Saya       | Kehadiran saya | `/me/attendance`           | `hris.attendance.read` ATAU `hris.self.read` (guard halaman `hris.attendance.read`)                                               |
| Saya       | Cuti saya      | `/me/leave`                | `hris.leave.read`                                                                                                                 |
| Saya       | Slip gaji saya | `/me/payslips`             | `hris.self.read` DAN `hris.payroll.payslip.read`                                                                                  |
| Pekerjaan  | Persetujuan    | `/approvals`               | salah satu `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` |
| Pekerjaan  | Notifikasi     | `/notifications`           | hanya sesi                                                                                                                        |
| Penggajian | Slip gaji      | `/payroll/payslips`        | `hris.payroll.payslip.read`                                                                                                       |
| Kinerja    | Kinerja saya   | `/performance/my`          | `hris.performance.cycle.read`                                                                                                     |
| Kinerja    | Tinjauan tim   | `/performance/team`        | (`hris.performance.assessment.manager` ATAU `hris.performance.goal.manage`) DAN `hris.performance.cycle.read`                     |
| Kinerja    | Kompetensi     | `/performance/competency`  | salah satu `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage`                       |
| Kinerja    | Pengembangan   | `/performance/development` | `hris.developmentplan.manage`                                                                                                     |
| Kinerja    | Karier         | `/performance/career`      | `hris.performance.cycle.read` ATAU `hris.careerpath.manage`                                                                       |
| Laporan    | Laporan        | `/reports`                 | `hris.report.view`                                                                                                                |

:::

Bilah atas juga menampilkan tombol buka/tutup sidebar, lonceng notifikasi, dan pengalih bahasa. Empat tautan pengaturan (`/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`) dicapai dari `SettingsNav` di dalam `/settings/*` dan dari pintasan dasbor, bukan dari sidebar utama. Header sidebar menampilkan nama aplikasi dan label peran pengguna yang masuk, sedangkan footer sidebar berisi menu akun.

## Matriks izin {#manager-permission-matrix}

`HRIS-ROLE-007` memberikan 15 token. Kolom label menyalin teks registri kanonis dari `src/lib/identity/permission-registry.ts`.

::: table {#tbl-manager-permissions caption="Token izin yang diberikan, label registri, dan titik penegakan"}

| Token                                 | Label registri                                          | Ditegakkan pada                                                                                                                           |
| ------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `hris.employee.read`                  | directory, profile, timeline reads in scope             | `/people`, `/people/[id]`, laporan employee directory                                                                                     |
| `hris.self.read`                      | read own profile                                        | `/me/profile`, `/me/payslips`, tautan Kehadiran saya                                                                                      |
| `hris.self.update`                    | update whitelisted self-service fields                  | kolom ubah `/me/profile` dan `updateSelfProfileAction`                                                                                    |
| `hris.timeline.read`                  | read employee timeline in scope                         | tab Linimasa di detail karyawan                                                                                                           |
| `hris.attendance.read`                | read attendance events/days/history in scope            | `/attendance`, `/attendance/days`, `/attendance/exceptions`, `/attendance/corrections`, `/me/attendance`; laporan kehadiran               |
| `hris.attendance.correction.approve`  | approve/reject attendance corrections                   | formulir keputusan koreksi di detail persetujuan, `/corrections/[correctionId]/decision`, Persetujuan, `decideCorrectionAction`           |
| `hris.leave.read`                     | read leave requests and balances in scope               | `/me/leave`, laporan saldo cuti dan rekap cuti                                                                                            |
| `hris.leave.approve`                  | approve/reject leave (tier steps)                       | formulir keputusan cuti di detail persetujuan, tautan Persetujuan, `decideLeaveAction`                                                    |
| `hris.performance.cycle.read`         | read cycles                                             | `/performance/my`, `/performance/team`, `/performance/career`, laporan kinerja                                                            |
| `hris.performance.goal.manage`        | set goals and weights for employees                     | kontrol sasaran Tinjauan tim, `setGoalsAction`, `changeGoalTargetAction`                                                                  |
| `hris.performance.assessment.manager` | submit manager assessments for direct reports           | kontrol Nilai dan penetapan tinjauan sejawat Tinjauan tim, `submitManagerAssessmentAction`, `assignPeerReviewersAction`                   |
| `hris.competency.gap.read`            | read competency gaps                                    | tab Hasil kesenjangan `/performance/competency`, laporan kesenjangan kompetensi, guard `computeGapsAction` (mapping manage ATAU gap read) |
| `hris.developmentplan.manage`         | create and update development plans                     | `/performance/development`, aksi buat/ubah/ajukan/tutup rencana                                                                           |
| `hris.report.view`                    | view reports in scope                                   | `/reports`, `/reports/[key]`, pemeriksaan pertama `/exports`, aksi tampilan tersimpan                                                     |
| `hris.payroll.payslip.read`           | read payslips in scope (own/team/company by data scope) | `/me/payslips`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                                           |

:::

Token yang **tidak** dipegang peran sama pentingnya: tidak ada `hris.identity.*`, `hris.audit.read`, `hris.org.read`, `hris.employee.create/update`, `hris.document.*`, `hris.onboarding.*`, `hris.attendance.site.manage`, `hris.attendance.schedule.manage`, `hris.attendance.correction.admin`, `hris.leave.request`, `hris.leave.override`, `hris.salary.view`, `hris.statutory.view`, `hris.payroll.run.*`, `hris.performance.cycle.manage`, `hris.performance.assessment.self`, `hris.performance.assessment.peer`, `hris.performance.calibrate`, `hris.competency.framework.manage`, `hris.competency.mapping.manage`, `hris.careerpath.manage`, `hris.report.export`, `hris.export`, `hris.hiring.*`, atau `hris.identity.impersonate`.

## Halaman yang dapat dijangkau {#manager-reachable-pages}

Coverage melaporkan 30 rute yang dapat dijangkau. Kolom **Hasil langsung** mencatat perilaku yang diverifikasi pada aplikasi hasil seed.

::: table {#tbl-manager-reachable-pages caption="Halaman yang dapat dijangkau Manajer dengan guard dan perilaku langsung"}

| Rute                                   | Grup   | Guard                                          | Lewat       | Hasil langsung                                                                                            |
| -------------------------------------- | ------ | ---------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| `/approvals`                           | app    | —                                              | nav         | 200; daftar tugas kosong                                                                                  |
| `/approvals/[id]`                      | app    | `hris.leave.approve` (coverage; lihat catatan) | guard       | id tidak dikenal 404; pemeriksaan visibilitas alur kerja; formulir keputusan cuti/koreksi saat ditugaskan |
| `/attendance`                          | app    | `hris.attendance.read`                         | nav + guard | 200; Lokasi, Shift, dan Jadwal baca-saja                                                                  |
| `/attendance/corrections`              | app    | `hris.attendance.read`                         | guard       | 200; formulir pengajuan dan daftar permintaan kosong                                                      |
| `/attendance/days`                     | app    | `hris.attendance.read`                         | guard       | 200; filter dan daftar hari kosong                                                                        |
| `/attendance/exceptions`               | app    | `hris.attendance.read`                         | guard       | 200; filter dan daftar pengecualian kosong                                                                |
| `/corrections/[correctionId]/decision` | app    | `hris.attendance.correction.approve`           | guard       | id tidak dikenal 404; koreksi tertunda dalam cakupan menampilkan formulir keputusan                       |
| `/dashboard`                           | app    | `hris.identity.user.read`                      | nav         | 200; fallback pribadi karena token tidak diberikan                                                        |
| `/exports`                             | app    | `hris.report.view`                             | guard       | dialihkan `/403`; halaman juga memerlukan report.export ATAU audit.read                                   |
| `/me/attendance`                       | app    | `hris.attendance.read`                         | nav + guard | 200; absensi sendiri, riwayat kosong, kuota cuti sendiri                                                  |
| `/me/leave`                            | app    | `hris.leave.read`                              | nav + guard | 200; saldo sendiri dan permintaan kosong                                                                  |
| `/me/payslips`                         | app    | `hris.payroll.payslip.read`                    | nav + guard | 200; slip gaji sendiri kosong                                                                             |
| `/me/profile`                          | app    | `hris.self.read`                               | nav + guard | 200; ringkasan sendiri dan kolom layanan mandiri yang dapat diubah                                        |
| `/notifications`                       | app    | —                                              | nav         | 200; kotak masuk kosong                                                                                   |
| `/payroll/payslips`                    | app    | `hris.payroll.payslip.read`                    | nav + guard | 200; slip gaji cakupan sendiri kosong                                                                     |
| `/payroll/payslips/[id]`               | app    | `hris.payroll.payslip.read`                    | guard       | id tidak dikenal 404; id bukan milik sendiri 403                                                          |
| `/payslips/[id]`                       | public | `hris.payroll.payslip.read`                    | guard       | id tidak dikenal 404; slip gaji cetak hanya untuk id sendiri                                              |
| `/people`                              | app    | `hris.employee.read`                           | nav + guard | 200; satu bawahan langsung (`STC-00008`)                                                                  |
| `/people/[id]`                         | app    | `hris.employee.read`                           | guard       | bawahan langsung 200; karyawan lain atau id sendiri 403                                                   |
| `/performance/career`                  | app    | `hris.careerpath.manage`                       | nav         | 200 melalui `hris.performance.cycle.read`; kesiapan dan jalur kosong                                      |
| `/performance/competency`              | app    | `hris.competency.gap.read`                     | nav + guard | 200; hanya Hasil kesenjangan                                                                              |
| `/performance/development`             | app    | `hris.developmentplan.manage`                  | nav + guard | 200; rencana kosong dan dialog Rencana baru                                                               |
| `/performance/my`                      | app    | `hris.performance.cycle.read`                  | nav + guard | 200; belum ada siklus yang diterbitkan                                                                    |
| `/performance/team`                    | app    | `hris.performance.cycle.read`                  | nav + guard | 200; belum ada siklus; juga perlu goal.manage ATAU assessment.manager                                     |
| `/reports`                             | app    | `hris.report.view`                             | nav + guard | 200; tujuh kartu laporan                                                                                  |
| `/reports/[key]`                       | app    | `hris.report.view`                             | guard       | tujuh kunci dalam cakupan 200; definisi lain 403; kunci tidak dikenal 404                                 |
| `/settings/appearance`                 | app    | —                                              | nav         | 200; kontrol tema, bahasa, dan tema warna                                                                 |
| `/settings/password`                   | app    | —                                              | nav         | 200; formulir kata sandi                                                                                  |
| `/settings/profile`                    | app    | —                                              | nav         | 200; formulir profil akun                                                                                 |
| `/settings/security`                   | app    | —                                              | nav         | 200; kartu autentikasi dua faktor                                                                         |

:::

::: callout {type="note" title="Cara guard /approvals/[id] dilaporkan"}
`coverage.mjs` melaporkan token izin pertama yang ditemukan di sumber halaman sebagai guard, yaitu `hris.leave.approve` untuk `/approvals/[id]`. Halaman langsung memakai `requireActor()` ditambah visibilitas `getWorkflowInstance` (pemohon, penerima tugas atau delegator aktif, `hris.workflow.config`, atau `hris.audit.read`); `hris.leave.approve` hanya membatasi kontrol keputusan cuti dan `hris.attendance.correction.approve` membatasi kontrol keputusan koreksi.
:::

## Halaman yang dapat dijangkau tetapi tidak tertaut di navigasi {#manager-direct-pages}

Sepuluh rute coverage dapat dijangkau lewat guard atau tautan tetapi bukan item sidebar. Sembilan dibuka dari tautan dalam halaman; `/exports` tercakup oleh token guard pertama tetapi ditolak oleh guard halaman langsung.

::: table {#tbl-manager-direct-pages caption="Rute coverage di luar sidebar dan cara Manajer menjangkaunya"}

| Rute                                   | Dibuka dari                                                                | Perilaku langsung                                                     |
| -------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `/approvals/[id]`                      | tombol Tinjau di `/approvals`                                              | 404 untuk id tidak dikenal; detail saat ada tugas yang ditugaskan     |
| `/attendance/corrections`              | pintasan Administrasi kehadiran dan tautan `/attendance/days`              | 200; formulir koreksi sendiri dan daftar permintaan sesuai cakupan    |
| `/attendance/days`                     | pintasan Administrasi kehadiran                                            | 200; filter dan daftar kosong                                         |
| `/attendance/exceptions`               | pintasan Administrasi kehadiran dan tautan Kembali di halaman pengecualian | 200; filter dan daftar kosong                                         |
| `/corrections/[correctionId]/decision` | tautan Tinjau di daftar koreksi saat baris tertunda                        | 404 untuk id tidak dikenal; formulir keputusan untuk koreksi tertunda |
| `/exports`                             | tidak ada; guard langsung coverage                                         | dialihkan `/403`; perlu report.export atau audit.read                 |
| `/payroll/payslips/[id]`               | aksi Lihat di tabel slip gaji saat baris ada                               | 404 untuk id tidak dikenal; hanya id sendiri; bukan milik sendiri 403 |
| `/payslips/[id]`                       | aksi Cetak dan tautan Tampilan cetak di detail slip gaji                   | 404 untuk id tidak dikenal; slip gaji cetak sendiri                   |
| `/people/[id]`                         | tautan nama legal di Direktori karyawan                                    | bawahan langsung 200; karyawan lain 403                               |
| `/reports/[key]`                       | tombol Buka laporan di katalog Laporan                                     | tujuh laporan 200; kunci laporan lain 403; kunci tidak dikenal 404    |

:::

## Halaman yang dilewatkan coverage {#manager-coverage-omitted-pages}

Halaman yang tidak dicantumkan laporan coverage statis sebagai dapat dijangkau Manajer didokumentasikan secara tekstual dan sengaja **tidak** memiliki tangkapan layar manifes.

::: table {#tbl-manager-coverage-omitted caption="Halaman yang dilewatkan atau dihalangi guard yang relevan untuk Manajer"}

| Rute                         | Hasil langsung                                           | Mengapa di luar daftar coverage                                                      |
| ---------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `/me/attendance/corrections` | 200; formulir koreksi sendiri dan daftar koreksi sendiri | Coverage mencantumkan halaman ini sebagai halaman tanpa guard, bukan rute terjangkau |
| `/me/leave/new`              | dialihkan `/403`                                         | Memerlukan `hris.leave.request`, yang tidak dipegang Manajer                         |
| `/settings`                  | dialihkan `/settings/profile`                            | Hanya pengalihan; coverage mencantumkannya sebagai halaman tanpa token izin          |
| `/403`                       | 200; halaman Akses ditolak                               | Halaman kesalahan publik, bukan rute aplikasi dalam daftar coverage                  |
| `/login` dan halaman auth    | terjangkau saat keluar; alur masuk                       | Halaman autentikasi bersama yang dibahas di [Masuk ke aplikasi](#login)              |

:::

## Server action yang dapat dijangkau {#manager-server-actions}

Coverage mencantumkan 12 server action yang pemeriksaan izinnya cocok dengan token yang diberikan.

::: table {#tbl-manager-actions caption="Server action ber-guard token yang dapat dijangkau Manajer"}

| Aksi                            | Berkas                              | Izin yang dipegang                    | Yang dilakukan                                                                         |
| ------------------------------- | ----------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------- |
| `decideLeaveAction`             | `src/lib/attendance/me-actions.ts`  | `hris.leave.approve`                  | Menyetujui, menolak, atau mengembalikan tugas permintaan cuti yang ditugaskan ke aktor |
| `decideCorrectionAction`        | `src/lib/attendance/me-actions.ts`  | `hris.attendance.correction.approve`  | Menyetujui, menolak, atau mengembalikan tugas koreksi kehadiran                        |
| `submitManagerAssessmentAction` | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.manager` | Menyimpan draf atau mengirim penilaian atasan untuk bawahan langsung                   |
| `setGoalsAction`                | `src/lib/performance/ui-actions.ts` | `hris.performance.goal.manage`        | Menetapkan sasaran dan bobot untuk karyawan di siklus terpilih                         |
| `changeGoalTargetAction`        | `src/lib/performance/ui-actions.ts` | `hris.performance.goal.manage`        | Mengubah target sasaran dengan tanggal efektif dan alasan                              |
| `createDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         | Membuat draf rencana pengembangan, opsional langsung mengajukan                        |
| `updateDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         | Memperbarui item pada draf rencana pengembangan                                        |
| `submitDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         | Mengajukan draf rencana pengembangan ke alur persetujuan                               |
| `closeDevelopmentPlanAction`    | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         | Menutup rencana aktif atau selesai dengan catatan evaluasi                             |
| `createSavedViewAction`         | `src/lib/reporting/ui-actions.ts`   | `hris.report.view`                    | Menyimpan filter laporan saat ini sebagai tampilan pribadi                             |
| `updateSavedViewAction`         | `src/lib/reporting/ui-actions.ts`   | `hris.report.view`                    | Mengganti nama atau visibilitas tampilan tersimpan milik sendiri                       |
| `deleteSavedViewAction`         | `src/lib/reporting/ui-actions.ts`   | `hris.report.view`                    | Menghapus tampilan tersimpan milik sendiri                                             |

:::

### Aksi tanpa pembungkus izin dan aksi tingkat halaman yang dapat dijangkau {#manager-unguarded-actions}

Coverage melaporkan 16 aksi ekspor tanpa pembungkus permission-client. Sembilan dapat dijangkau dari layar Manajer karena layanan tetap menegakkan sesi, kepemilikan, cakupan, atau pemeriksaan izin di dalam layanan, satu (`confirmPasswordAction`) hanya dapat dijangkau melalui rute auth bersama `/confirm-password`, dan enam tidak dapat dijangkau untuk peran ini. Dua aksi inline halaman tambahan (`submitCorrection` dan `decideCorrection`) dapat dijangkau di halaman Manajer tetapi tidak dihitung analisis statis.

::: table {#tbl-manager-unguarded-actions caption="Aksi tanpa guard izin dan aksi tingkat halaman yang dapat dijangkau Manajer"}

| Aksi                              | Layar pemicu                                    | Ditegakkan oleh                                                                                     | Hasil untuk Manajer                                             |
| --------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `submitCorrection` (inline)       | formulir `/attendance/corrections`              | Sesi; karyawan sendiri; jendela 7 hari; cek duplikat; alur kerja                                    | Mengajukan koreksi sendiri; daftar seed kosong                  |
| `decideCorrection` (inline)       | `/corrections/[correctionId]/decision`          | `hris.attendance.correction.approve`; kepemilikan tugas tertunda; bukan diri sendiri                | Keputusan tercatat untuk koreksi dalam cakupan yang ditugaskan  |
| `createCorrectionAction`          | formulir `/me/attendance/corrections`           | Sesi; karyawan sendiri; jendela; cek duplikat                                                       | Mengajukan koreksi sendiri                                      |
| `cancelLeaveAction`               | dialog batal `/me/leave`                        | Sesi; permintaan sendiri; alasan wajib bila sudah disetujui                                         | Hanya tersedia bila ada permintaan sendiri; seed tidak memiliki |
| `updateSelfProfileAction`         | tombol Simpan perubahan `/me/profile`           | Sesi; `hris.self.update`; daftar putih `self_service_fields`                                        | Memperbarui telepon, alamat, kontak darurat, dan pendidikan     |
| `updateProfileAction`             | tombol Simpan profil `/settings/profile`        | Sesi; memvalidasi nama, email, telepon, dan jabatan                                                 | Memperbarui profil akun sendiri                                 |
| `setLocale`                       | pilihan bahasa Tampilan dan bilah atas          | Sesi; menulis cookie `locale`                                                                       | Beralih EN dan ID                                               |
| `markNotificationReadAction`      | Tandai dibaca di `/notifications`               | Sesi; kepemilikan notifikasi; keadaan belum dibaca                                                  | Menandai notifikasi belum dibaca milik sendiri sebagai dibaca   |
| `markAllNotificationsReadAction`  | Tandai semua dibaca di `/notifications`         | Sesi; notifikasi belum dibaca milik sendiri                                                         | Menandai semua notifikasi sendiri sebagai dibaca                |
| `computeGapsAction`               | Hitung kesenjangan di `/performance/competency` | Sesi; salah satu `hris.competency.mapping.manage`, `hris.competency.gap.read`                       | Diizinkan; menghitung kesenjangan untuk cakupan terpilih        |
| `assignPeerReviewersAction`       | penetapan sejawat di `/performance/team`        | Sesi; salah satu `hris.performance.cycle.manage`, `hris.performance.assessment.manager`; siklus 360 | Bersyarat pada siklus 360 yang diterbitkan; seed tidak memiliki |
| `confirmPasswordAction`           | halaman auth `/confirm-password`                | Sesi; batas laju                                                                                    | Pembantu auth bersama; tidak tertaut dari layar Manajer         |
| `createExportDownloadTokenAction` | Unduh di `/exports`                             | Mutasi reporting + izin ekspor di layanan                                                           | Tidak dapat dijangkau; `/exports` dialihkan 403                 |
| Aksi tugas onboarding (3)         | `/people/[id]?tab=onboarding`                   | Izin onboarding di layanan                                                                          | Tidak dapat dijangkau; tab dialihkan 403                        |
| `moveApplicationStageAction`      | pipeline rekrutmen                              | Izin rekrutmen di layanan                                                                           | Tidak dapat dijangkau; tidak ada navigasi Rekrutmen             |
| `endMyImpersonationAction`        | banner penyamaran                               | Sesi; catatan penyamaran                                                                            | Tidak dapat dijangkau; Manajer tidak dapat menyamar             |

:::

Pukulan di **Kehadiran saya** bukan server action: peramban mengirim permintaan multipart ke `/api/v1/attendance/check-in` dan `/api/v1/attendance/check-out`, yang menegakkan sesi, karyawan sendiri, geofence, foto, dan aturan WFH. Ubah kata sandi dan aktifkan/verifikasi/nonaktifkan dua faktor memanggil endpoint Better Auth langsung dari formulir pengaturan.

## Laporan yang dapat diakses Manajer {#manager-reports-matrix}

Tujuh definisi laporan lolos pemeriksaan izin untuk Manajer. Semuanya memakai `formats: CSV, HTML` di katalog, tetapi tombol Ekspor nonaktif karena peran tidak memegang `hris.report.export`; pesannya adalah **Anda memerlukan izin untuk meminta ekspor.**

::: table {#tbl-manager-reports caption="Laporan yang terlihat oleh Manajer, filter, dan hasil seed"}

| Laporan                   | Kunci                             | Izin definisi              | Filter                                                                                                                                | Baris seed | Catatan                                                                                                                                                              |
| ------------------------- | --------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direktori karyawan        | `employee.directory`              | `hris.employee.read`       | Cari, ID unit organisasi, Status, ID jenis kepegawaian                                                                                | 1          | Peringatan penyamaran mencantumkan Bank Account Holder, Bank Account Number, Bank Name, Base Salary, Bpjs Kesehatan No, Bpjs Tk No, Nik, Npwp, Personal Email, Phone |
| Jumlah karyawan           | `employee.headcount`              | `hris.report.view`         | ID unit organisasi, Status, ID jenis kepegawaian, Tanggal, Per tanggal, Dari, Sampai, Tahun, Tahun periode                            | 1          | Baris: 2026-01, ENG, Engineering, ACTIVE, FULL_TIME, Headcount 1                                                                                                     |
| Rekap kehadiran           | `attendance.recap`                | `hris.attendance.read`     | ID karyawan, Karyawan, Dari, Sampai, Tanggal mulai, Tanggal selesai, Tanggal dari, Tanggal sampai, Status                             | 0          | Keadaan kosong; tidak ada hari kehadiran hasil seed                                                                                                                  |
| Saldo cuti                | `leave.balances`                  | `hris.leave.read`          | ID karyawan, Karyawan, ID jenis cuti, Tipe, Tahun, Tahun periode                                                                      | 3          | Bawahan langsung `STC-00008`: Annual 12, Sick 0, Unpaid 0                                                                                                            |
| Rekap cuti                | `leave.recap`                     | `hris.leave.read`          | ID karyawan, Karyawan, ID jenis cuti, Tipe, Status, Dari, Sampai, Tanggal mulai, Tanggal selesai, Tanggal dari, Tanggal sampai, Tahun | 0          | Keadaan kosong; tidak ada permintaan cuti hasil seed                                                                                                                 |
| Distribusi rating kinerja | `performance.rating_distribution` | `hris.report.view`         | ID siklus, Siklus, ID unit organisasi, ID perusahaan                                                                                  | 0          | Kolom Rating sensitif dan dibatasi `hris.performance.cycle.read` (dipegang)                                                                                          |
| Kesenjangan kompetensi    | `performance.competency_gap`      | `hris.competency.gap.read` | ID siklus, Siklus, ID unit organisasi, ID karyawan, Karyawan, ID kompetensi, Status                                                   | 0          | Keadaan kosong; tidak ada kesenjangan hasil seed                                                                                                                     |

:::

Himpunan kolom detail laporan mengikuti definisi katalog. Pada aplikasi hasil seed hanya `employee.directory`, `employee.headcount`, dan `leave.balances` yang mengembalikan baris; empat sisanya menampilkan **Tidak ada baris yang cocok** dengan **Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.** Kunci laporan lain (`payroll.summary`, `payroll.variance`, `hiring.pipeline`, `hiring.candidates`, `identity.access_review`, `audit.events`) dialihkan ke `/403`; kunci tidak dikenal menampilkan halaman 404.

## Celah coverage dan cara membacanya {#manager-coverage-gaps}

::: table {#tbl-manager-coverage-gaps caption="Celah coverage yang dilaporkan untuk Manajer dan maknanya"}

| Kategori celah                 | Keluaran coverage                                                                                                                                                  | Makna untuk panduan ini                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Kode peran / seed hilang       | tidak ada                                                                                                                                                          | `HRIS-ROLE-007` ada di registri dan `manager@example.com` ada di seed                                                                            |
| Token / nav tidak dikenal      | tidak ada                                                                                                                                                          | Setiap token navigasi, guard halaman, dan aksi ada di registri dan setiap item nav yang terlihat punya rute                                      |
| Halaman app tanpa token        | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security` | Layar hanya sesi; mutasi memeriksa ulang aktor, cakupan, dan kepemilikan. Dibahas di [Referensi layar dan kolom](#manager-screens)               |
| Aksi tanpa izin                | 16 aksi di atas ditambah dua aksi inline halaman                                                                                                                   | 9 aksi coverage dan 2 aksi inline dapat dijangkau lewat layar Manajer; `confirmPasswordAction` hanya auth; 6 aksi coverage tidak dapat dijangkau |
| Halaman terjangkau di luar nav | 10 rute di [Halaman langsung](#manager-direct-pages)                                                                                                               | Dibuka lewat tautan dalam halaman, kecuali `/exports` yang dialihkan 403                                                                         |

:::

## Permukaan terlarang dan di luar cakupan {#manager-forbidden-list}

::: table {#tbl-manager-forbidden caption="Permukaan dan tindakan di luar cakupan Manajer"}

| Permukaan atau tindakan                                         | Hasil                                                                                                                  |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `/organization`                                                 | Tidak ada di navigasi; guard memerlukan `hris.org.read`; kunjungan langsung dialihkan `/403`                           |
| `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit` | Tidak ada di navigasi; token identitas/audit tidak ada                                                                 |
| `/hiring/*`                                                     | Tidak ada di navigasi; tidak ada token lowongan, pipeline, kandidat, wawancara, atau penawaran                         |
| `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`        | Tidak dapat dijangkau; token periode, proses, dan penyesuaian penggajian tidak ada                                     |
| `/people/new`                                                   | Guard `hris.employee.create` tidak ada; kunjungan langsung dialihkan `/403`                                            |
| `/people/[id]?tab=documents` dan `?tab=onboarding`              | Tab tampil untuk bawahan langsung tetapi URL tab dialihkan `/403` (baca dokumen/onboarding tidak ada)                  |
| `/me/leave/new`                                                 | Guard `hris.leave.request` tidak ada; dialihkan `/403`                                                                 |
| Daftar siklus `/performance` dan `/performance/cycles/[id]`     | Token manajemen siklus tidak ada; dialihkan `/403`                                                                     |
| `/performance/my?tab=self` dan `?tab=peers`                     | Token penilaian diri/sejawat tidak ada; tab dialihkan `/403`                                                           |
| `/performance/competency?tab=frameworks` atau `?tab=mappings`   | Token kelola kerangka/pemetaan tidak ada; tab dialihkan `/403`                                                         |
| Jalur karier baru di `/performance/career`                      | Memerlukan `hris.careerpath.manage`; aksi header disembunyikan                                                         |
| `/exports` dan Ekspor laporan                                   | `/exports` dialihkan `/403`; Ekspor nonaktif dengan pesan izin                                                         |
| `/payroll/payslips/[id-lain]` dan `/payslips/[id-lain]`         | Slip gaji bawahan langsung memberi `FORBIDDEN_SCOPE` karena slip gaji hanya untuk diri sendiri atau cakupan perusahaan |
| Profil karyawan lain lewat `/people/[id]`                       | `FORBIDDEN_SCOPE` dialihkan ke `/403`                                                                                  |
| Tugas alur kerja pemberi persetujuan lain atau data tenant lain | `FORBIDDEN_SCOPE` atau `TENANT_SCOPE_VIOLATION` (403) pada detail dan aksi keputusan                                   |

:::

Batas ini ditegakkan di sisi server oleh `requirePermission`, `assertEmployeeInScope`, `employeeScopeWhere`, kepemilikan tugas alur kerja, dan pemeriksaan cakupan slip gaji; menyembunyikan tautan tidak pernah menjadi satu-satunya kontrol.
