# Halaman, tindakan, dan matriks izin {#hr-admin-pages-and-actions}

Bab ini merupakan matriks kelengkapan untuk `hrd@example.com` (`HRIS-ROLE-003`, cakupan `COMPANY`). Data dibuat dengan `node scripts/manual/coverage.mjs --role hr-admin` lalu direkonsiliasi dengan audit rute/tindakan manual pada setiap `page.tsx`, action `"use server"`, dan route handler API. Ringkasan cakupan statis:

- Token izin diberikan: **55**
- Item navigasi yang dapat dijangkau: **24**
- Halaman yang dapat dijangkau: **36** (24 lewat navigasi, 12 halaman direct-guard)
- Server action terjangkau: **48 dari 102** menurut aturan izin statis, ditambah **11** action terautentikasi/scoped dari audit sumber
- Token izin tidak dikenal di navigasi, penjaga halaman, atau action: **tidak ada**
- Kode peran hilang di registry: **tidak ada**
- Akun demo hilang dari `prisma/seed.ts`: **tidak ada**
- Item navigasi tanpa rute halaman: **tidak ada**

## Peta navigasi {#hr-admin-navigation-map}

::: table {#hr-admin-navigation-map-table caption="Item navigasi terlihat, href, dan izin untuk Admin HR"}

| Grup           | Item                                                | Href                                            | Aturan izin                                                                                                                       | Terlihat |
| -------------- | --------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Home           | Dashboard                                           | `/dashboard`                                    | tidak ada (fallback pribadi bila `hris.identity.user.read` tidak ada)                                                             | Ya       |
| People         | Directory                                           | `/people`                                       | `hris.employee.read`                                                                                                              | Ya       |
| People         | Organization                                        | `/organization`                                 | `hris.org.read`                                                                                                                   | Ya       |
| People         | Attendance                                          | `/attendance`                                   | `hris.attendance.read`                                                                                                            | Ya       |
| Me             | My profile                                          | `/me/profile`                                   | `hris.self.read`                                                                                                                  | Ya       |
| Me             | My attendance                                       | `/me/attendance`                                | `hris.attendance.read` ATAU `hris.self.read`                                                                                      | Ya       |
| Me             | My leave                                            | `/me/leave`                                     | `hris.leave.read`                                                                                                                 | Ya       |
| Me             | My payslips                                         | `/me/payslips`                                  | `hris.self.read` DAN `hris.payroll.payslip.read`                                                                                  | Ya       |
| Work           | Approvals                                           | `/approvals`                                    | salah satu `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` | Ya       |
| Work           | Notifications                                       | `/notifications`                                | tidak ada (terautentikasi)                                                                                                        | Ya       |
| Payroll        | Payslips                                            | `/payroll/payslips`                             | `hris.payroll.payslip.read`                                                                                                       | Ya       |
| Performance    | Cycles                                              | `/performance`                                  | (`hris.performance.cycle.manage` ATAU `hris.performance.calibrate`) DAN `hris.performance.cycle.read`                             | Ya       |
| Performance    | My performance                                      | `/performance/my`                               | `hris.performance.cycle.read`                                                                                                     | Ya       |
| Performance    | Team reviews                                        | `/performance/team`                             | (`hris.performance.assessment.manager` ATAU `hris.performance.goal.manage`) DAN `hris.performance.cycle.read`                     | Ya       |
| Performance    | Competency                                          | `/performance/competency`                       | salah satu `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage`                       | Ya       |
| Performance    | Development                                         | `/performance/development`                      | `hris.developmentplan.manage`                                                                                                     | Ya       |
| Performance    | Career                                              | `/performance/career`                           | `hris.performance.cycle.read` ATAU `hris.careerpath.manage`                                                                       | Ya       |
| Reports        | Reports                                             | `/reports`                                      | `hris.report.view`                                                                                                                | Ya       |
| Reports        | Exports                                             | `/exports`                                      | (`hris.report.export` ATAU `hris.audit.read`) DAN `hris.report.view`                                                              | Ya       |
| Administration | Audit log                                           | `/admin/audit`                                  | `hris.audit.read`                                                                                                                 | Ya       |
| Payroll        | Periods & runs                                      | `/payroll`                                      | `hris.payroll.period.read` / `hris.payroll.run.read`                                                                              | Tidak    |
| Payroll        | Adjustments                                         | `/payroll/adjustments`                          | `hris.payroll.adjustment.read` / `hris.payroll.adjust`                                                                            | Tidak    |
| Hiring         | Vacancies, Pipeline, Candidates, Interviews, Offers | `/hiring/*`                                     | token baca/kelola `hris.hiring.*`                                                                                                 | Tidak    |
| Administration | Users, Roles, Access scopes                         | `/admin/users`, `/admin/roles`, `/admin/access` | `hris.identity.user.read`, `hris.identity.role.read`, `hris.identity.access.manage`                                               | Tidak    |

:::

Halaman pengaturan (`/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`) tidak berada di sidebar; diakses dari menu akun dan nav Settings.

## Matriks izin {#hr-admin-permission-matrix}

`HRIS-ROLE-003` memberikan 55 token berikut. Kolom "Dipakai di" menyebut layar, action, atau batas yang memakai token. Token tanpa konsumen UI disebut eksplisit.

### Izin people, layanan mandiri, dan organisasi {#hr-admin-permission-matrix-people}

::: table {#hr-admin-permission-matrix-people-table caption="Token izin untuk people, layanan mandiri, dan organisasi"}

| Token                    | Kemampuan                                                          | Dipakai di / batas                                                        |
| ------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `hris.employee.read`     | Baca direktori dan profil karyawan                                 | `/people`, `/people/[id]`, laporan `employee.directory`                   |
| `hris.employee.create`   | Buat karyawan                                                      | `/people/new`, `createEmployeeAction`                                     |
| `hris.employee.update`   | Perbarui profil karyawan                                           | Dialog Edit `/people/[id]`, `updateEmployeeProfileAction`                 |
| `hris.employee.purge`    | Hapus permanen karyawan                                            | Diberikan tetapi tidak ada halaman/action di build ini                    |
| `hris.self.read`         | Baca profil dan slip gaji sendiri                                  | `/me/profile`, `/me/payslips`, aturan navigasi                            |
| `hris.self.update`       | Perbarui field mandiri yang diizinkan dan tugas onboarding sendiri | `/me/profile`, `updateSelfProfileAction`, penyelesaian onboarding mandiri |
| `hris.timeline.read`     | Baca timeline employment                                           | `/people/[id]?tab=timeline`                                               |
| `hris.org.read`          | Baca pohon organisasi                                              | `/organization`                                                           |
| `hris.org.manage`        | Buat/ubah/arsip unit organisasi                                    | `/organization`, action unit                                              |
| `hris.position.read`     | Baca posisi                                                        | `/organization?tab=positions`, `/people/new`                              |
| `hris.position.manage`   | Buat/ubah/arsip posisi                                             | `/organization?tab=positions`, action posisi                              |
| `hris.master.read`       | Baca nilai master                                                  | `/organization?tab=masters`, `/people/new`                                |
| `hris.master.manage`     | Buat/ubah/arsip nilai master                                       | `/organization?tab=masters`, action master                                |
| `hris.assignment.manage` | Kelola penugasan pelaporan                                         | API-only `/api/v1/reporting-assignments*`; tanpa layar UI                 |
| `hris.event.create`      | Buat/batalkan peristiwa employment                                 | `/people/[id]?tab=timeline`, action event                                 |
| `hris.document.read`     | Baca/unduh dokumen karyawan                                        | Tab Documents, unduh dokumen slip gaji                                    |
| `hris.document.upload`   | Unggah dokumen karyawan                                            | Dialog unggah tab Documents                                               |
| `hris.document.manage`   | Kelola/arsip dokumen                                               | Tersedia untuk jalur API/arsip; tanpa action UI terpisah                  |
| `hris.onboarding.read`   | Baca checklist onboarding                                          | Tab Onboarding                                                            |
| `hris.onboarding.manage` | Buat dan selesaikan tugas onboarding                               | Tab Onboarding, action onboarding                                         |
| `hris.onboarding.waive`  | Waiver tugas onboarding                                            | Tab Onboarding, action waive                                              |

:::

### Izin kehadiran, cuti, payroll, dan persetujuan {#hr-admin-permission-matrix-attendance}

::: table {#hr-admin-permission-matrix-attendance-table caption="Token izin untuk kehadiran, cuti, payroll, dan persetujuan"}

| Token                                | Kemampuan                                                         | Dipakai di / batas                                                   |
| ------------------------------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| `hris.attendance.read`               | Baca hari kehadiran, pengecualian, koreksi, dan kehadiran sendiri | `/attendance*`, `/me/attendance`, laporan dan API kehadiran          |
| `hris.attendance.schedule.manage`    | Kelola shift dan jadwal                                           | `/attendance?tab=shifts/schedules`, action UI dan API                |
| `hris.attendance.site.manage`        | Kelola situs dan geofence                                         | `/attendance`, action situs dan API                                  |
| `hris.attendance.policy.manage`      | Administrasi kebijakan kehadiran                                  | Diberikan tetapi tidak ada halaman/handler di build ini              |
| `hris.attendance.correction.admin`   | Koreksi massal                                                    | `/corrections/bulk`, API massal                                      |
| `hris.attendance.correction.approve` | Putuskan pengajuan koreksi                                        | `/attendance/corrections`, `/corrections/[id]/decision`, persetujuan |
| `hris.leave.read`                    | Baca saldo dan pengajuan cuti                                     | `/me/leave`, laporan dan API cuti                                    |
| `hris.leave.approve`                 | Setujui/kembalikan/tolak pengajuan cuti                           | `/approvals`, `/approvals/[id]`, `decideLeaveAction`                 |
| `hris.leave.override`                | Batalkan/override cuti dengan alasan                              | Tombol batal `/me/leave`; API cuti/workflow engine                   |
| `hris.leave.policy.manage`           | Kelola jenis cuti dan kebijakan                                   | API-only `/api/v1/leave/types*`; tanpa layar UI                      |
| `hris.leave.balance.adjust`          | Sesuaikan saldo cuti                                              | API-only `/api/v1/leave/adjustments`; tanpa layar UI                 |
| `hris.payroll.payslip.read`          | Baca slip gaji                                                    | `/payroll/payslips`, `/me/payslips`, detail/cetak, API slip          |
| `hris.salary.view`                   | Lihat nominal gaji                                                | Kolom gaji pada slip/laporan bila tidak tersamar                     |
| `hris.statutory.view`                | Lihat field statutori                                             | Kolom statutori pada laporan `employee.directory`                    |
| `hris.developmentplan.approve`       | Setujui rencana pengembangan                                      | Set izin persetujuan; tanpa layar keputusan UI khusus                |
| `hris.workflow.config`               | Konfigurasi definisi workflow                                     | API-only `/api/v1/workflow-definitions`; tanpa layar UI              |

:::

### Izin kinerja, laporan, dan administrasi {#hr-admin-permission-matrix-other}

::: table {#hr-admin-permission-matrix-other-table caption="Token izin untuk kinerja, laporan, dan administrasi"}

| Token                                 | Kemampuan                                                         | Dipakai di / batas                                                             |
| ------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `hris.performance.cycle.read`         | Baca siklus, review, dan hasil                                    | `/performance*`, `/performance/my`, `/performance/team`, `/performance/career` |
| `hris.performance.cycle.manage`       | Buat, edit, publish, tutup siklus; agregasi review; tugaskan peer | `/performance`, detail siklus, action kinerja                                  |
| `hris.performance.goal.manage`        | Atur dan ubah sasaran                                             | `/performance/team`, `setGoalsAction`, `changeGoalTargetAction`                |
| `hris.performance.assessment.self`    | Kirim penilaian diri                                              | Tab Self `/performance/my`, `submitSelfAssessmentAction`                       |
| `hris.performance.assessment.manager` | Kirim penilaian manajer dan hitung celah                          | `/performance/team`, perhitungan celah                                         |
| `hris.performance.assessment.peer`    | Kirim penilaian peer                                              | Tab Peer reviews `/performance/my`                                             |
| `hris.performance.calibrate`          | Kalibrasi rating                                                  | Detail `/performance`, `calibrateReviewAction`                                 |
| `hris.competency.framework.manage`    | Kelola kerangka dan kompetensi                                    | `/performance/competency?tab=frameworks`                                       |
| `hris.competency.mapping.manage`      | Kelola pemetaan kompetensi posisi                                 | `/performance/competency?tab=mappings`                                         |
| `hris.competency.gap.read`            | Baca celah kompetensi                                             | `/performance/competency`, kesiapan karier, laporan celah                      |
| `hris.developmentplan.manage`         | Kelola rencana pengembangan                                       | `/performance/development`                                                     |
| `hris.careerpath.manage`              | Kelola jalur karier                                               | `/performance/career`                                                          |
| `hris.talent.review`                  | Data talent review                                                | Diberikan untuk akses API/data; tanpa rute UI khusus di build ini              |
| `hris.report.view`                    | Lihat katalog dan jalankan laporan                                | `/reports`, `/reports/[key]`, tampilan tersimpan, `/exports`                   |
| `hris.report.export`                  | Minta ekspor laporan                                              | `/reports/[key]`, `/exports`, `requestExportAction`                            |
| `hris.export`                         | Izin ekspor sensitif                                              | Mengaktifkan laporan sensitif di dialog ekspor dan unduhan                     |
| `hris.audit.read`                     | Baca log audit dan laporan audit                                  | `/admin/audit`, `/exports`, `audit.events`, `identity.access_review`           |
| `hris.hiring.convert`                 | Konversi lamaran hiring                                           | Endpoint konversi API-only; UI hiring 403                                      |
| `hris.report.catalog.manage`          | Bagikan tampilan tersimpan                                        | **Tidak diberikan** — toggle shared disembunyikan/nonaktif                     |

:::

::: callout {type="note" title="Tidak diberikan tetapi mudah tertukar"}
`hris.report.catalog.manage`, token run/period/adjustment `hris.payroll.*`, `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.identity.*`, `hris.notification.template.manage`, `hris.bulk.export`, dan `hris.bulk.import` **tidak** ada di `HRIS-ROLE-003`. Tombol yang hilang atau `/403` untuk fitur tersebut adalah perilaku yang diharapkan.
:::

## Halaman yang dapat dijangkau (36) {#hr-admin-reachable-pages}

::: table {#hr-admin-reachable-pages-table caption="Semua halaman yang dapat dijangkau Admin HR beserta penjaga/jalur"}

| Rute                                   | Izin penjaga                                             | Jalur                         | Catatan                                |
| -------------------------------------- | -------------------------------------------------------- | ----------------------------- | -------------------------------------- |
| `/admin/audit`                         | `hris.audit.read`                                        | nav + guard                   | Log audit hanya baca                   |
| `/approvals`                           | salah satu `APPROVAL_PERMISSIONS`                        | nav                           | Feed tugas cuti/koreksi                |
| `/approvals/[id]`                      | akses workflow + `hris.leave.approve`                    | direct guard                  | Detail/keputusan bila tugas ditugaskan |
| `/attendance`                          | `hris.attendance.read`                                   | nav + guard                   | Tab situs/shift/jadwal                 |
| `/attendance/corrections`              | `hris.attendance.read`                                   | direct guard (tombol header)  | Formulir inline + daftar               |
| `/attendance/days`                     | `hris.attendance.read`                                   | direct guard (tombol header)  | Hari terhitung                         |
| `/attendance/exceptions`               | `hris.attendance.read`                                   | direct guard (tombol header)  | Pengecualian absen                     |
| `/corrections/[correctionId]/decision` | `hris.attendance.correction.approve`                     | direct guard (tautan Review)  | Halaman keputusan                      |
| `/corrections/bulk`                    | `hris.attendance.correction.admin`                       | direct guard (tautan Bulk)    | Koreksi batch                          |
| `/dashboard`                           | fallback pribadi (`hris.identity.user.read` tidak ada)   | nav                           | Ringkasan profil/peran/status/keamanan |
| `/exports`                             | `hris.report.view` + export/audit                        | nav + guard                   | Job ekspor dan unduhan                 |
| `/me/attendance`                       | `hris.attendance.read`                                   | nav + guard                   | Kartu absen, riwayat, kuota cuti       |
| `/me/attendance/corrections`           | terautentikasi + konteks karyawan                        | tautan langsung               | Koreksi saya                           |
| `/me/leave`                            | `hris.leave.read`                                        | nav + guard                   | Saldo dan pengajuan sendiri            |
| `/me/payslips`                         | `hris.payroll.payslip.read` + `hris.self.read`           | nav + guard                   | Slip gaji sendiri                      |
| `/me/profile`                          | `hris.self.read`                                         | nav + guard                   | Profil layanan mandiri                 |
| `/notifications`                       | terautentikasi                                           | nav                           | Kotak masuk notifikasi                 |
| `/organization`                        | `hris.org.read` (tab: position/master read)              | nav + guard                   | Pohon/posisi/master                    |
| `/payroll/payslips`                    | `hris.payroll.payslip.read`                              | nav + guard                   | Daftar slip gaji                       |
| `/payroll/payslips/[id]`               | `hris.payroll.payslip.read`                              | direct guard (View)           | Detail slip gaji                       |
| `/payslips/[id]`                       | `hris.payroll.payslip.read`                              | direct guard (Printable view) | Slip cetak mandiri                     |
| `/people`                              | `hris.employee.read`                                     | nav + guard                   | Direktori                              |
| `/people/[id]`                         | `hris.employee.read` (tab: timeline/document/onboarding) | direct guard (tautan nama)    | Profil/timeline/dokumen/onboarding     |
| `/people/new`                          | `hris.employee.create`                                   | direct guard (New employee)   | Buat karyawan                          |
| `/performance`                         | `hris.performance.cycle.read` + manage/calibrate         | nav + guard                   | Daftar siklus                          |
| `/performance/career`                  | `hris.performance.cycle.read` / `hris.careerpath.manage` | nav + guard                   | Jalur karier dan kesiapan              |
| `/performance/competency`              | kompetensi gap/framework/mapping                         | nav + guard                   | Tab gap/framework/mapping              |
| `/performance/cycles/[id]`             | cycle read + manage/calibrate                            | direct guard (nama siklus)    | Detail siklus                          |
| `/performance/development`             | `hris.developmentplan.manage`                            | nav + guard                   | Rencana pengembangan                   |
| `/performance/my`                      | `hris.performance.cycle.read`                            | nav + guard                   | Sasaran/penilaian/hasil sendiri        |
| `/performance/team`                    | cycle read + manager/goal manage                         | nav + guard                   | Tinjauan tim                           |
| `/reports`                             | `hris.report.view`                                       | nav + guard                   | Katalog laporan                        |
| `/reports/[key]`                       | `hris.report.view` + report view                         | direct guard (Open report)    | Detail laporan                         |
| `/settings/appearance`                 | sesi terautentikasi                                      | nav (menu akun)               | Tema/bahasa/warna                      |
| `/settings/password`                   | sesi terautentikasi                                      | nav (menu akun)               | Ganti kata sandi                       |
| `/settings/profile`                    | sesi terautentikasi                                      | nav (menu akun)               | Profil akun                            |
| `/settings/security`                   | sesi terautentikasi                                      | nav (menu akun)               | Autentikasi dua faktor                 |

:::

Dua belas halaman direct-guard yang tidak ditautkan dari navigasi adalah `/approvals/[id]`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/corrections/[correctionId]/decision`, `/corrections/bulk`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/people/[id]`, `/people/new`, `/performance/cycles/[id]`, dan `/reports/[key]`. Semuanya memiliki titik masuk di halaman di kolom Catatan; bukan rute mati.

## Server action yang dapat dijangkau {#hr-admin-reachable-actions}

### Action cakupan statis (48) {#hr-admin-static-actions}

::: table {#hr-admin-static-actions-table caption="Server action yang terjangkau menurut aturan izin cakupan"}

| Action                                                                                                                    | File                                  | Izin yang diberikan                            |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------- |
| `decideLeaveAction`                                                                                                       | `src/lib/attendance/me-actions.ts`    | `hris.leave.approve`                           |
| `decideCorrectionAction`                                                                                                  | `src/lib/attendance/me-actions.ts`    | `hris.attendance.correction.approve`           |
| `createSiteAction`, `updateSiteAction`, `archiveSiteAction`                                                               | `src/lib/attendance/ui-actions.ts`    | `hris.attendance.site.manage`                  |
| `createShiftAction`, `updateShiftAction`, `archiveShiftAction`                                                            | `src/lib/attendance/ui-actions.ts`    | `hris.attendance.schedule.manage`              |
| `createScheduleAction`, `updateScheduleAction`, `archiveScheduleAction`                                                   | `src/lib/attendance/ui-actions.ts`    | `hris.attendance.schedule.manage`              |
| `convertApplicationAction`                                                                                                | `src/lib/hiring/ui-actions.ts`        | `hris.hiring.convert` (batas UI API-only)      |
| `createEmployeeAction`, `updateEmployeeProfileAction`                                                                     | `src/lib/people/ui-actions.ts`        | `hris.employee.create`, `hris.employee.update` |
| `createOrgUnitAction`, `updateOrgUnitAction`, `archiveOrgUnitAction`                                                      | `src/lib/people/ui-org-actions.ts`    | `hris.org.manage`                              |
| `createPositionAction`, `updatePositionAction`, `archivePositionAction`                                                   | `src/lib/people/ui-org-actions.ts`    | `hris.position.manage`                         |
| `createMasterValueAction`, `updateMasterValueAction`, `archiveMasterValueAction`                                          | `src/lib/people/ui-org-actions.ts`    | `hris.master.manage`                           |
| `createEmploymentEventAction`, `cancelEmploymentEventAction`                                                              | `src/lib/people/ui-record-actions.ts` | `hris.event.create`                            |
| `createCycleAction`, `updateCycleAction`, `publishCycleAction`, `closeCycleAction`                                        | `src/lib/performance/ui-actions.ts`   | `hris.performance.cycle.manage`                |
| `aggregateReviewAction`                                                                                                   | `src/lib/performance/ui-actions.ts`   | `hris.performance.cycle.manage`                |
| `calibrateReviewAction`                                                                                                   | `src/lib/performance/ui-actions.ts`   | `hris.performance.calibrate`                   |
| `submitSelfAssessmentAction`                                                                                              | `src/lib/performance/ui-actions.ts`   | `hris.performance.assessment.self`             |
| `submitManagerAssessmentAction`                                                                                           | `src/lib/performance/ui-actions.ts`   | `hris.performance.assessment.manager`          |
| `submitPeerAssessmentAction`                                                                                              | `src/lib/performance/ui-actions.ts`   | `hris.performance.assessment.peer`             |
| `setGoalsAction`, `changeGoalTargetAction`                                                                                | `src/lib/performance/ui-actions.ts`   | `hris.performance.goal.manage`                 |
| `upsertFrameworkAction`, `upsertCompetencyAction`                                                                         | `src/lib/performance/ui-actions.ts`   | `hris.competency.framework.manage`             |
| `upsertMappingAction`                                                                                                     | `src/lib/performance/ui-actions.ts`   | `hris.competency.mapping.manage`               |
| `createDevelopmentPlanAction`, `updateDevelopmentPlanAction`, `submitDevelopmentPlanAction`, `closeDevelopmentPlanAction` | `src/lib/performance/ui-actions.ts`   | `hris.developmentplan.manage`                  |
| `upsertCareerPathAction`                                                                                                  | `src/lib/performance/ui-actions.ts`   | `hris.careerpath.manage`                       |
| `requestExportAction`                                                                                                     | `src/lib/reporting/ui-actions.ts`     | `hris.report.export`                           |
| `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`                                                 | `src/lib/reporting/ui-actions.ts`     | `hris.report.view`                             |

:::

### Action tambahan dari audit rute/action {#hr-admin-audit-actions}

Action berikut memakai `authActionClient` atau action form `"use server"` inline sehingga tidak muncul di tabel action statis; semuanya tetap dijaga aktor terautentikasi ditambah pemeriksaan izin atau kepemilikan layanan.

::: table {#hr-admin-audit-actions-table caption="Action tambahan yang terjangkau dan gerbang nyatanya"}

| Action / inline action                                         | File                                                         | Gerbang                                                                     | Layar                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `createCorrectionAction`                                       | `src/lib/attendance/me-actions.ts`                           | aktor terautentikasi + cakupan karyawan sendiri                             | `/me/attendance/corrections`                                  |
| `cancelLeaveAction`                                            | `src/lib/attendance/me-actions.ts`                           | aktor terautentikasi + `hris.leave.override` atau kepemilikan pengajuan     | `/me/leave` Cancel request                                    |
| inline `submitCorrection`                                      | `src/app/(app)/attendance/corrections/page.tsx`              | aktor terautentikasi + izin layanan `createCorrection`                      | `/attendance/corrections`                                     |
| inline `submitBulk`                                            | `src/app/(app)/corrections/bulk/page.tsx`                    | penjaga halaman `hris.attendance.correction.admin` + `bulkAdminCorrection`  | `/corrections/bulk`                                           |
| inline `decide`                                                | `src/app/(app)/corrections/[correctionId]/decision/page.tsx` | penjaga halaman `hris.attendance.correction.approve` + `decideCorrection`   | `/corrections/[correctionId]/decision`                        |
| `updateSelfProfileAction`                                      | `src/lib/people/ui-actions.ts`                               | aktor terautentikasi + `hris.self.update` dan field mandiri terkonfigurasi  | `/me/profile`                                                 |
| `completeOnboardingTaskAction`                                 | `src/lib/people/ui-record-actions.ts`                        | aktor terautentikasi + aturan `hris.onboarding.manage` / self update        | Tab Onboarding profil                                         |
| `waiveOnboardingTaskAction`                                    | `src/lib/people/ui-record-actions.ts`                        | aktor terautentikasi + `hris.onboarding.waive`                              | Tab Onboarding profil                                         |
| `generateOnboardingTasksAction`                                | `src/lib/people/ui-record-actions.ts`                        | aktor terautentikasi + `hris.onboarding.manage`                             | Tab Onboarding profil                                         |
| `assignPeerReviewersAction`                                    | `src/lib/performance/ui-actions.ts`                          | aktor terautentikasi + `hris.performance.cycle.manage` / manager assessment | `/performance/team`                                           |
| `computeGapsAction`                                            | `src/lib/performance/ui-actions.ts`                          | aktor terautentikasi + mapping manage / manager assessment                  | `/performance/competency`                                     |
| `createExportDownloadTokenAction`                              | `src/lib/reporting/ui-actions.ts`                            | aktor terautentikasi + kepemilikan/cakupan ekspor                           | `/exports` Download                                           |
| `markNotificationReadAction`, `markAllNotificationsReadAction` | `src/app/(app)/notifications/actions.ts`                     | aktor terautentikasi + ID notifikasi sendiri                                | `/notifications`                                              |
| `updateProfileAction`                                          | `src/lib/settings/actions.ts`                                | aktor terautentikasi + akun sendiri                                         | `/settings/profile`                                           |
| `setLocale`                                                    | `src/lib/i18n/locale-actions.ts`                             | sesi terautentikasi + preferensi cookie                                     | Pengalih bahasa / tampilan                                    |
| `confirmPasswordAction`                                        | `src/lib/auth/confirm-password-actions.ts`                   | aktor terautentikasi + konfirmasi kata sandi                                | `/confirm-password` (ditautkan saat alur sensitif memerlukan) |
| `endMyImpersonationAction`                                     | `src/lib/identity/actions.ts`                                | hanya sesi impersonasi terautentikasi                                       | Tidak tampil untuk Admin HR kecuali diimpersonasi admin lain  |

:::

`submitLeaveAction` **tidak terjangkau** untuk Admin HR (memerlukan `hris.leave.request`). `moveApplicationStageAction` memerlukan manajemen lamaran hiring dan tidak terjangkau via UI; `convertApplicationAction` tercantum statis karena `hris.hiring.convert` ada, tetapi dialog UI-nya berada di halaman detail kandidat yang 403 bagi Admin HR. API konversi tetap dapat dijangkau bila ID lamaran valid diberikan integrasi lain.

### Celah cakupan dan alasan bukan kelalaian {#hr-admin-coverage-gaps}

`coverage.mjs` melaporkan celah statis berikut. Setiap celah dijelaskan dan diterima dengan sengaja:

::: table {#hr-admin-coverage-gaps-table caption="Celah cakupan statis dan disposisinya"}

| Celah statis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Disposisi                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Halaman app tanpa token izin: `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security`                                                                                                                                                                                                                                                                                                   | `/approvals` memanggil `hasAny(actor, APPROVAL_PERMISSIONS)` dengan array konstanta yang tidak dikenali regex; halaman mengalihkan ke `/403` tanpa izin persetujuan. `/me/attendance/corrections` dan `/notifications` terautentikasi dan dibatasi akun. Halaman pengaturan berada dalam layout `/settings` terautentikasi (dan `/settings` mengalihkan ke `/settings/profile`). |
| 16 server action tanpa pemeriksaan izin statis: `createCorrectionAction`, `cancelLeaveAction`, `confirmPasswordAction`, `moveApplicationStageAction`, `setLocale`, `endMyImpersonationAction`, `updateSelfProfileAction`, `completeOnboardingTaskAction`, `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`, `assignPeerReviewersAction`, `computeGapsAction`, `createExportDownloadTokenAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction` | Setiap action terautentikasi (`authActionClient` atau pemeriksaan sesi/`getActor`) dan mendelegasikan ke layanan yang memeriksa ulang kepemilikan, izin, dan cakupan dekat data. Lihat [action tambahan](#hr-admin-audit-actions).                                                                                                                                               |
| Halaman terjangkau tidak ditautkan navigasi: `/approvals/[id]`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/corrections/[correctionId]/decision`, `/corrections/bulk`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/people/[id]`, `/people/new`, `/performance/cycles/[id]`, `/reports/[key]`                                                                                                                                                                      | Setiap halaman direct-guard dicapai lewat tautan/aksi baris: kartu persetujuan, tombol header kehadiran, tautan Review/Bulk, baris/cetak slip, baris direktori/New employee, nama siklus, kartu laporan Open report.                                                                                                                                                             |
| Token izin tidak dikenal / kode peran hilang / akun demo hilang / rute nav hilang                                                                                                                                                                                                                                                                                                                                                                                                                  | Tidak ada.                                                                                                                                                                                                                                                                                                                                                                       |

:::

## Audit rute dan API {#hr-admin-route-api-audit}

### Layar yang dapat dijangkau Admin HR {#hr-admin-route-audit-pages}

Semua 36 rute halaman tercantum di [halaman yang dapat dijangkau](#hr-admin-reachable-pages). Rute publik/auth tambahan yang dapat dijangkau tanpa izin Admin HR (atau saat masuk) adalah `/login`, `/forgot-password`, `/reset-password`, `/two-factor`, `/verify-email`, `/confirm-password`, `/403`, dan penanda `/`. Root `/` adalah halaman landing publik; setelah masuk dialihkan ke `/dashboard`. Rute slip cetak `/payslips/[id]` sengaja di luar layout `(app)` agar gaya cetak bekerja.

### Jenis cuti, kebijakan, saldo, dan pengajuan — permukaan API-only {#hr-admin-leave-api}

Admin HR memiliki `hris.leave.policy.manage`, `hris.leave.balance.adjust`, `hris.leave.read`, `hris.leave.approve`, dan `hris.leave.override`, tetapi build ini tidak memiliki layar kebijakan cuti khusus. Kemampuan tersebut dapat dijangkau sebagai route handler JSON terautentikasi di `/api/v1`:

::: table {#hr-admin-leave-api-table caption="Permukaan API cuti dan kehadiran khusus Admin HR"}

| Keluarga endpoint                                                                                                                                                                             | Metode                   | Izin / perilaku                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1/leave/types`, `/api/v1/leave/types/[typeId]`                                                                                                                                         | GET, POST, PATCH, DELETE | `hris.leave.read` untuk daftar; `hris.leave.policy.manage` untuk buat/ubah/hapus; kode duplikat `DUPLICATE_LEAVE_TYPE`                                        |
| `/api/v1/leave/balances`, `/api/v1/leave-balances`                                                                                                                                            | GET                      | `hris.leave.read` dengan kemampuan `hris.leave.balance.adjust`; filter employeeId, leaveTypeId, periodYear                                                    |
| `/api/v1/leave/requests/quota`                                                                                                                                                                | GET                      | Kuota cuti karyawan aktor dengan `hris.leave.read`                                                                                                            |
| `/api/v1/leave/adjustments`                                                                                                                                                                   | GET, POST                | `hris.leave.read` untuk daftar; `hris.leave.balance.adjust` untuk penyesuaian                                                                                 |
| `/api/v1/leave/requests`, `/api/v1/leaves`                                                                                                                                                    | GET, POST                | Baca/setujui/override dengan izin yang ada; POST pembuatan juga butuh `hris.leave.request` yang tidak dimiliki Admin HR (jalur override butuh alasan)         |
| `/api/v1/leave/requests/[requestId]`                                                                                                                                                          | GET                      | `hris.leave.read` / approve / override scope                                                                                                                  |
| `/api/v1/leave/requests/[requestId]/decision`                                                                                                                                                 | PATCH                    | `hris.leave.approve`; aksi APPROVE/REJECT/RETURN, komentar wajib untuk reject/return; self-approval dilarang                                                  |
| `/api/v1/leave/requests/[requestId]/cancel`                                                                                                                                                   | POST                     | `hris.leave.override` atau pemohon; alasan wajib untuk approved/completed                                                                                     |
| `/api/v1/leave/attachments`                                                                                                                                                                   | POST                     | `hris.leave.request` (tidak tersedia bagi Admin HR; unggah dokumen karyawan lewat UI dokumen)                                                                 |
| `/api/v1/attendance/geofences*`, `/api/v1/attendance/shifts*`, `/api/v1/attendance/schedules*`                                                                                                | GET/POST/PATCH/DELETE    | `hris.attendance.read` + izin site/schedule manage; padanan UI tersedia                                                                                       |
| `/api/v1/attendance/days`, `/api/v1/attendance/exceptions`, `/api/v1/attendance/corrections*`                                                                                                 | GET/POST/PATCH           | `hris.attendance.read`, izin koreksi admin/approve; padanan UI tersedia                                                                                       |
| `/api/v1/attendance/check-in`, `/api/v1/attendance/check-out`, `/api/v1/attendance/events*`                                                                                                   | POST/GET                 | Endpoint ingestion/absen sendiri; kartu absen UI memakai check-in/check-out                                                                                   |
| `/api/v1/workflow-definitions`                                                                                                                                                                | GET, POST                | `hris.workflow.config` (UI tidak ada)                                                                                                                         |
| `/api/v1/reporting-assignments*`                                                                                                                                                              | GET/POST/PATCH           | `hris.assignment.manage` (UI tidak ada)                                                                                                                       |
| `/api/v1/employees`, `/api/v1/employees/[employeeId]`, `/api/v1/employees/[employeeId]/timeline`, `/api/v1/employees/[employeeId]/events`, `/api/v1/employees/[employeeId]/onboarding-tasks*` | GET/POST/PATCH           | Baca/buat/ubah karyawan, timeline read, event create, izin onboarding; padanan UI tersedia                                                                    |
| `/api/v1/employees/import*`, `/api/v1/employees/exports*`                                                                                                                                     | GET/POST                 | Butuh izin bulk import/export yang tidak dimiliki Admin HR                                                                                                    |
| `/api/v1/documents*`, `/api/v1/files/[token]`                                                                                                                                                 | GET/POST                 | Izin document read/upload/manage; tab dokumen UI tersedia                                                                                                     |
| `/api/v1/payroll/payslips*`                                                                                                                                                                   | GET                      | `hris.payroll.payslip.read` (daftar/detail/cetak UI ada); API payroll lain butuh token tidak dimiliki                                                         |
| `/api/v1/reports`, `/api/v1/reports/[key]`, `/api/v1/reports/[key]/export`, `/api/v1/reports/[key]/views*`, `/api/v1/export*`, `/api/v1/report-views*`                                        | GET/POST/PATCH/DELETE    | `hris.report.view`, `hris.report.export`, `hris.export`, `hris.audit.read`; penulisan berbagi tampilan butuh `hris.report.catalog.manage` yang tidak dimiliki |
| `/api/v1/performance/*` (siklus, review, goals, framework, competency, mapping, gaps, development plans, career paths, readiness, talent review)                                              | GET/POST/PATCH           | Token kinerja/kompetensi/pengembangan/karier diberikan; padanan UI tersedia; data API `hris.talent.review` dapat diakses dengan token                         |
| `/api/v1/notifications`, `/api/v1/notifications/[id]/read`, `/api/v1/notifications/read-all`                                                                                                  | GET/POST                 | Notifikasi sendiri terautentikasi; action UI tersedia                                                                                                         |
| `/api/v1/approvals`, `/api/v1/workflows*`                                                                                                                                                     | GET/POST/PATCH           | Tugas persetujuan dan aksi workflow terautentikasi; UI persetujuan tersedia untuk cuti/koreksi                                                                |

:::

### Batas ringkasan rekrutmen {#hr-admin-hiring-boundary}

Tidak ada halaman indeks `/hiring` dan semua halaman `/hiring/*` dijaga izin baca/kelola hiring yang tidak dimiliki Admin HR. Satu-satunya token hiring adalah `hris.hiring.convert`. Akibatnya:

- `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, dan `/hiring/offers` mengalihkan ke `/403`.
- UI konversi (`ConvertApplicationDialog`) berada di `/hiring/candidates/[id]` dan tidak terjangkau Admin HR.
- `convertApplicationAction` dan `POST /api/v1/hiring/applications/[applicationId]/convert` tetap valid izinnya: integrasi dengan ID lamaran dapat memanggil konversi dengan sesi Admin HR, tergantung pemeriksaan cakupan layanan konversi. Tidak ada baca atau aksi siklus hiring lain yang diizinkan.

### Token khusus API atau izin saja lainnya {#hr-admin-other-boundaries}

- `hris.attendance.policy.manage` tidak memiliki rute/action pengguna di build ini (hanya registry).
- `hris.employee.purge` tidak memiliki rute/action pengguna di build ini.
- `hris.workflow.config` hanya dipakai `/api/v1/workflow-definitions` (GET/POST); tanpa layar UI.
- `hris.assignment.manage` dipakai `/api/v1/reporting-assignments*`; tabel Reporting lines profil hanya baca.
- `hris.document.manage` tersedia untuk jalur arsip dokumen API; tab Documents menampilkan unggah/unduh saja.
- `hris.payroll.run.approve` tidak diberikan; halaman persetujuan hanya memakai daftar izin persetujuan untuk gerbang navigasi.

## Daftar yang tidak dapat dilakukan {#hr-admin-cannot-do-list}

1. Tidak dapat membuka pengguna, peran, atau cakupan akses identitas (`hris.identity.*` tidak ada).
2. Tidak dapat membuka lowongan, pipeline, kandidat, wawancara, atau penawaran hiring (`hris.hiring.*` baca/kelola tidak ada).
3. Tidak dapat membuka periode, run, detail run, atau penyesuaian pasca-final payroll (`hris.payroll.period/run/adjustment` tidak ada).
4. Tidak dapat mengirim pengajuan cuti baru (`hris.leave.request` tidak ada); `/me/leave/new` mengalihkan ke `/403`.
5. Tidak dapat mengonfigurasi kebijakan kehadiran atau menghapus permanen karyawan lewat UI (`hris.attendance.policy.manage`, `hris.employee.purge` tanpa konsumen).
6. Tidak dapat mengonfigurasi workflow atau reporting assignment lewat UI (hanya API).
7. Tidak dapat mengedit field karyawan yang dikendalikan employment dari dialog profil; gunakan peristiwa timeline bertanggal efektif.
8. Tidak dapat melintasi cakupan `COMPANY` atau tenant lain; data di luar cakupan mengalihkan ke `/403` atau tidak ditemukan.
9. Tidak dapat membagikan tampilan laporan (`hris.report.catalog.manage` tidak ada); dapat membuat tampilan pribadi dan melihat tampilan bersama.
10. Tidak dapat menyetujui tugas rencana pengembangan atau payroll dari daftar persetujuan cuti/koreksi; `/approvals` hanya merender workflow cuti dan koreksi kehadiran.
11. Tidak dapat mengakses rute admin tenant/platform, melakukan impersonasi, atau menghapus akun dari aplikasi; menu akun hanya menawarkan sign out.
12. Tidak dapat menangkap `/403` dengan harness tangkapan layar; harness menolak pengalihan ke `/403` secara desain.

Setiap butir di atas adalah perilaku yang diharapkan untuk `HRIS-ROLE-003`. Bila pengguna membutuhkan salah satu kemampuan, diperlukan peran lain atau perluasan peran eksplisit; jangan mengakali penjaga halaman.
