# Halaman, navigasi, dan aksi yang dapat dijangkau {#platform-admin-pages}

Admin Platform melihat **34 item sidebar di 9 grup**, menjangkau **51 halaman** yang tercantum di CLI cakupan, dapat memanggil **86 dari 102 aksi server**, dan juga menjangkau halaman khusus sesi `/me/attendance/corrections` — **52 baris halaman internal terdokumentasi** pada tabel di bawah (51 CLI + 1 khusus sesi). `/settings` adalah pengalihan ke `/settings/profile` dan dicantumkan terpisah, tidak dihitung sebagai halaman konten. Halaman portal karier publik dan endpoint `/api/v1/public` bukan layar internal yang dijaga izin dan didokumentasikan terpisah di [Permukaan portal karier publik](#platform-admin-public-portal) dan [Portal karier publik](#platform-admin-public-careers).

## Peta navigasi {#platform-admin-navigation}

Sidebar dibangun dari `src/config/navigation.ts`. Grup hanya muncul jika setidaknya satu itemnya terlihat, dan item hanya muncul jika predikat izinnya lolos. Admin Platform memegang semua token, sehingga semua grup tampil. Item Pengaturan berada di area akun/pengaturan, bukan grup sidebar.

::: table {#tbl-pa-nav-1 caption="Peta navigasi — Beranda, Orang, Saya, Pekerjaan, Penggajian, Rekrutmen"}

| Grup       | Item             | Rute                   | Terlihat saat                                                                                                          |
| ---------- | ---------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Beranda    | Dasbor           | `/dashboard`           | —                                                                                                                      |
| Orang      | Direktori        | `/people`              | `hris.employee.read`                                                                                                   |
| Orang      | Organisasi       | `/organization`        | `hris.org.read`                                                                                                        |
| Orang      | Kehadiran        | `/attendance`          | `hris.attendance.read`                                                                                                 |
| Saya       | Profil saya      | `/me/profile`          | `hris.self.read`                                                                                                       |
| Saya       | Kehadiran saya   | `/me/attendance`       | `hris.attendance.read`, `hris.self.read`                                                                               |
| Saya       | Cuti saya        | `/me/leave`            | `hris.leave.read`                                                                                                      |
| Saya       | Slip gaji saya   | `/me/payslips`         | (`hris.self.read`) AND (`hris.payroll.payslip.read`)                                                                   |
| Pekerjaan  | Persetujuan      | `/approvals`           | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` |
| Pekerjaan  | Notifikasi       | `/notifications`       | —                                                                                                                      |
| Penggajian | Periode & proses | `/payroll`             | `hris.payroll.period.read`, `hris.payroll.run.read`                                                                    |
| Penggajian | Penyesuaian      | `/payroll/adjustments` | `hris.payroll.adjustment.read`, `hris.payroll.adjust`                                                                  |
| Penggajian | Slip gaji        | `/payroll/payslips`    | `hris.payroll.payslip.read`                                                                                            |
| Rekrutmen  | Lowongan         | `/hiring/vacancies`    | `hris.hiring.vacancy.read`                                                                                             |
| Rekrutmen  | Pipeline         | `/hiring/pipeline`     | `hris.hiring.vacancy.read`                                                                                             |
| Rekrutmen  | Kandidat         | `/hiring/candidates`   | `hris.hiring.candidate.read`                                                                                           |
| Rekrutmen  | Wawancara        | `/hiring/interviews`   | `hris.hiring.candidate.read`, `hris.hiring.application.manage`                                                         |
| Rekrutmen  | Penawaran        | `/hiring/offers`       | `hris.hiring.offer.manage`, `hris.hiring.candidate.read`                                                               |

:::

::: table {#tbl-pa-nav-2 caption="Peta navigasi — Kinerja, Laporan, Administrasi, Pengaturan"}

| Grup       | Item         | Rute                       | Terlihat saat                                                                                    |
| ---------- | ------------ | -------------------------- | ------------------------------------------------------------------------------------------------ |
| Kinerja    | Siklus       | `/performance`             | `hris.performance.cycle.manage`, `hris.performance.calibrate`                                    |
| Kinerja    | Kinerja saya | `/performance/my`          | `hris.performance.cycle.read`                                                                    |
| Kinerja    | Tinjauan tim | `/performance/team`        | `hris.performance.assessment.manager`, `hris.performance.goal.manage`                            |
| Kinerja    | Kompetensi   | `/performance/competency`  | `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage` |
| Kinerja    | Pengembangan | `/performance/development` | `hris.developmentplan.manage`                                                                    |
| Kinerja    | Karier       | `/performance/career`      | `hris.performance.cycle.read`, `hris.careerpath.manage`                                          |
| Laporan    | Laporan      | `/reports`                 | `hris.report.view`                                                                               |
| Laporan    | Ekspor       | `/exports`                 | `hris.report.export`, `hris.audit.read`                                                          |
| Pengaturan | Profil       | `/settings/profile`        | —                                                                                                |
| Pengaturan | Kata sandi   | `/settings/password`       | —                                                                                                |
| Pengaturan | Tampilan     | `/settings/appearance`     | —                                                                                                |
| Pengaturan | Keamanan     | `/settings/security`       | —                                                                                                |

:::

::: callout {type="note" title="Rute pengaturan"}
Keempat item pengaturan (`/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`) tersedia untuk setiap akun yang masuk dan tidak punya token izin; `/settings` sendiri mengalihkan ke `/settings/profile`. Penjaga sebenarnya untuk penulisan itu adalah sesi aktif dan, untuk kata sandi serta 2FA, pemeriksaan Better Auth sendiri.
:::

## Matriks izin {#platform-admin-permissions}

Izin memegang seluruh 100 token izin terdaftar. Token dikelompokkan di bawah berdasarkan keluarga kemampuan; dua tabel berikut menyoroti token yang memegang permukaan platform.

::: table {#tbl-pa-perm-groups caption="Keluarga izin yang dipegang Admin Platform"}

| Keluarga                | Token | Token perwakilan                                                                                                                                                                                                                                                                                                                                                                                                    | Permukaan utama                                                                                                 |
| ----------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Identitas dan platform  | 24    | `hris.identity.user.read/manage`, `hris.identity.role.read/manage`, `hris.identity.permission.read`, `hris.identity.link.manage`, `hris.identity.access.manage`, `hris.identity.impersonate`, `hris.identity.mfa.admin`, `hris.audit.read`, `hris.config.manage`, `hris.workflow.*` (4), `hris.document.*` (3), `hris.notification.template.manage`, `hris.numbering.configure`, `hris.export`, `hris.report.*` (3) | /admin/users, /admin/roles, /admin/access, /admin/audit, /api/v1/config, /api/v1/workflow-*, /reports, /exports |
| Karyawan dan organisasi | 20    | `hris.employee.read/create/update/purge`, `hris.self.read/update`, `hris.timeline.read`, `hris.org.read/manage`, `hris.position.read/manage`, `hris.master.read/manage`, `hris.assignment.manage`, `hris.event.create`, `hris.bulk.import/export`, `hris.onboarding.read/manage/waive`                                                                                                                              | /people, /people/new, /people/[id], /organization, /me/profile                                                  |
| Kehadiran dan cuti      | 13    | `hris.attendance.*` (7), `hris.leave.*` (6)                                                                                                                                                                                                                                                                                                                                                                         | /attendance/** , /corrections/**, /approvals, /me/attendance, /me/leave                                         |
| Penggajian              | 20    | `hris.payroll.*` (18), `hris.salary.view`, `hris.statutory.view`                                                                                                                                                                                                                                                                                                                                                    | /payroll/** , /payslips/[id], /me/payslips                                                                      |
| Perekrutan              | 9     | `hris.hiring.vacancy.read/edit`, `hris.hiring.config.manage`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.hiring.scorecard.submit`, `hris.hiring.offer.manage`, `hris.hiring.convert`, `hris.hiring.portal.manage`                                                                                                                                                                        | /hiring/**                                                                                                      |
| Kinerja                 | 14    | `hris.performance.*` (7), `hris.competency.*` (3), `hris.developmentplan.*` (2), `hris.careerpath.manage`, `hris.talent.review`                                                                                                                                                                                                                                                                                     | /performance/**                                                                                                 |

:::

::: table {#tbl-pa-tokens-1 caption="Token administrasi platform (1 dari 2)"}

| Token                           | Yang dijaga                                                         |
| ------------------------------- | ------------------------------------------------------------------- |
| `hris.identity.user.read`       | daftar /admin/users, tombol muat ulang, pemilih pelaku audit        |
| `hris.identity.user.manage`     | Buat pengguna, ubah pengguna, aksi status aktifkan/tangguhkan/cabut |
| `hris.identity.role.read`       | /admin/roles dan /admin/roles/[id]                                  |
| `hris.identity.role.manage`     | Buat/ubah/hapus peran tenant, tetapkan dan cabut peran pengguna     |
| `hris.identity.permission.read` | Menampilkan pemilih izin untuk peran tenant                         |
| `hris.identity.access.manage`   | /admin/access, buat dan ubah cakupan akses                          |
| `hris.identity.impersonate`     | Mulai dan hentikan sesi penyamaran (tipe akun admin)                |
| `hris.identity.mfa.admin`       | Reset faktor MFA administratif (kemampuan layanan)                  |
| `hris.identity.link.manage`     | Tautkan ulang tautan penyedia identitas (kemampuan layanan)         |
| `hris.audit.read`               | /admin/audit dan daftar Ekspor bagi pengguna audit                  |
| `hris.config.manage`            | GET/POST /api/v1/config; entri konfigurasi                          |

:::

::: table {#tbl-pa-tokens-2 caption="Token administrasi platform (2 dari 2)"}

| Token                               | Yang dijaga                                                            |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `hris.workflow.config`              | API definisi alur kerja dan akses baca alur kerja                      |
| `hris.workflow.cancel`              | Batalkan instans alur kerja (kompensasi setelah disetujui)             |
| `hris.workflow.delegate`            | Buat dan akhiri delegasi alur kerja                                    |
| `hris.workflow.force_close`         | Tutup paksa instans alur kerja yang macet                              |
| `hris.numbering.configure`          | Konfigurasi templat kode karyawan (kemampuan layanan)                  |
| `hris.report.view`                  | /reports, /reports/[key], /exports, buat/ubah/hapus tampilan tersimpan |
| `hris.report.export`                | Minta pekerjaan ekspor dari laporan atau /exports                      |
| `hris.report.catalog.manage`        | Bagikan tampilan tersimpan ke pengguna lain                            |
| `hris.export`                       | Ekspor sensitif (kolom PII direktori karyawan, peristiwa audit)        |
| `hris.notification.template.manage` | Ubah templat notifikasi (kemampuan layanan)                            |
| `hris.document.read/upload/manage`  | Baca, unggah, arsip, dan tipe layanan dokumen (kemampuan layanan)      |

:::

::: callout {type="warning" title="Otorisasi gagal-tertutup"}
Otorisasi bersifat gagal-tertutup: token tidak dikenal, izin hilang, sesi tidak aktif, rekaman di tenant lain, atau perusahaan di luar cakupan akan ditolak. Penjaga halaman mengalihkan ke `/403`; API dan aksi server mengembalikan kesalahan berkode (`FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`).
:::

## Halaman yang dapat dijangkau {#platform-admin-pages-table}

51 halaman memiliki token penjaga yang dipegang peran atau ditautkan dari navigasi, ditambah baris khusus sesi `/me/attendance/corrections`, sehingga menjadi **52 baris halaman internal terdokumentasi**. Empat tabel memisahkannya per area: Administrasi dan Pengaturan (9), Beranda/Pekerjaan/Laporan (7), Orang/Saya/Organisasi/Kehadiran (16, termasuk `/me/attendance/corrections`), dan Penggajian/Perekrutan/Kinerja (20). `/settings` adalah baris pengalihan yang dicatat di callout di bawah dan tidak dihitung. Baris `ID dinamis` memerlukan ID rekaman yang dibuka dari daftar; baris `tautan dalam halaman` adalah halaman detail atau pembuatan dari layar induk.

::: table {#tbl-pa-pages-admin caption="Halaman Administrasi dan Pengaturan"}

| Rute                   | Izin penjaga                  | Jalur                | Catatan    |
| ---------------------- | ----------------------------- | -------------------- | ---------- |
| `/admin/access`        | `hris.identity.access.manage` | nav                  | —          |
| `/admin/audit`         | `hris.audit.read`             | nav                  | —          |
| `/admin/roles/[id]`    | `hris.identity.role.read`     | tautan dalam halaman | ID dinamis |
| `/admin/roles`         | `hris.identity.role.read`     | nav                  | —          |
| `/admin/users`         | `hris.identity.user.read`     | nav                  | —          |
| `/settings/appearance` | — (hanya sesi)                | nav                  | —          |
| `/settings/password`   | — (hanya sesi)                | nav                  | —          |
| `/settings/profile`    | — (hanya sesi)                | nav                  | —          |
| `/settings/security`   | — (hanya sesi)                | nav                  | —          |

:::

::: table {#tbl-pa-pages-work caption="Halaman Beranda, Pekerjaan, Laporan, dan Ekspor"}

| Rute              | Izin penjaga              | Jalur                | Catatan    |
| ----------------- | ------------------------- | -------------------- | ---------- |
| `/approvals/[id]` | `hris.leave.approve`      | tautan dalam halaman | ID dinamis |
| `/approvals`      | — (hanya sesi)            | nav                  | —          |
| `/dashboard`      | `hris.identity.user.read` | nav                  | —          |
| `/exports`        | `hris.report.view`        | nav                  | —          |
| `/notifications`  | — (hanya sesi)            | nav                  | —          |
| `/reports/[key]`  | `hris.report.view`        | tautan dalam halaman | ID dinamis |
| `/reports`        | `hris.report.view`        | nav                  | —          |

:::

::: table {#tbl-pa-pages-people caption="Halaman Orang, Saya, Organisasi, dan Kehadiran"}

| Rute                                   | Izin penjaga                         | Jalur                        | Catatan    |
| -------------------------------------- | ------------------------------------ | ---------------------------- | ---------- |
| `/attendance/corrections`              | `hris.attendance.read`               | tautan dalam halaman         | —          |
| `/attendance/days`                     | `hris.attendance.read`               | tautan dalam halaman         | —          |
| `/attendance/exceptions`               | `hris.attendance.read`               | tautan dalam halaman         | —          |
| `/attendance`                          | `hris.attendance.read`               | nav                          | —          |
| `/corrections/[correctionId]/decision` | `hris.attendance.correction.approve` | tautan dalam halaman         | ID dinamis |
| `/corrections/bulk`                    | `hris.attendance.correction.admin`   | tautan dalam halaman         | —          |
| `/me/attendance/corrections`           | — (hanya sesi)                       | tautan dari `/me/attendance` | —          |
| `/me/attendance`                       | `hris.attendance.read`               | nav                          | —          |
| `/me/leave/new`                        | `hris.leave.request`                 | tautan dalam halaman         | —          |
| `/me/leave`                            | `hris.leave.read`                    | nav                          | —          |
| `/me/payslips`                         | `hris.payroll.payslip.read`          | nav                          | —          |
| `/me/profile`                          | `hris.self.read`                     | nav                          | —          |
| `/organization`                        | `hris.org.read`                      | nav                          | —          |
| `/people/[id]`                         | `hris.employee.read`                 | tautan dalam halaman         | ID dinamis |
| `/people/new`                          | `hris.employee.create`               | tautan dalam halaman         | —          |
| `/people`                              | `hris.employee.read`                 | nav                          | —          |

:::

::: table {#tbl-pa-pages-modules caption="Halaman Penggajian, Perekrutan, dan Kinerja"}

| Rute                       | Izin penjaga                     | Jalur                | Catatan    |
| -------------------------- | -------------------------------- | -------------------- | ---------- |
| `/hiring/candidates/[id]`  | `hris.hiring.candidate.read`     | tautan dalam halaman | ID dinamis |
| `/hiring/candidates`       | `hris.hiring.candidate.read`     | nav                  | —          |
| `/hiring/interviews`       | `hris.hiring.application.manage` | nav                  | —          |
| `/hiring/offers`           | `hris.hiring.offer.manage`       | nav                  | —          |
| `/hiring/pipeline`         | `hris.hiring.vacancy.read`       | nav                  | —          |
| `/hiring/vacancies/[id]`   | `hris.hiring.vacancy.read`       | tautan dalam halaman | ID dinamis |
| `/hiring/vacancies`        | `hris.hiring.vacancy.read`       | nav                  | —          |
| `/payroll/adjustments`     | `hris.payroll.adjustment.read`   | nav                  | —          |
| `/payroll/payslips/[id]`   | `hris.payroll.payslip.read`      | tautan dalam halaman | ID dinamis |
| `/payroll/payslips`        | `hris.payroll.payslip.read`      | nav                  | —          |
| `/payroll/runs/[id]`       | `hris.payroll.run.read`          | tautan dalam halaman | ID dinamis |
| `/payroll`                 | `hris.payroll.period.read`       | nav                  | —          |
| `/payslips/[id]`           | `hris.payroll.payslip.read`      | tautan dalam halaman | ID dinamis |
| `/performance/career`      | `hris.careerpath.manage`         | nav                  | —          |
| `/performance/competency`  | `hris.competency.gap.read`       | nav                  | —          |
| `/performance/cycles/[id]` | `hris.performance.cycle.manage`  | tautan dalam halaman | ID dinamis |
| `/performance/development` | `hris.developmentplan.manage`    | nav                  | —          |
| `/performance/my`          | `hris.performance.cycle.read`    | nav                  | —          |
| `/performance/team`        | `hris.performance.cycle.read`    | nav                  | —          |
| `/performance`             | `hris.performance.cycle.manage`  | nav                  | —          |

:::

::: callout {type="note" title="Rute khusus sesi"}
`/me/attendance/corrections` adalah halaman layanan mandiri yang ditautkan dari `/me/attendance`; halaman ini tidak punya token izin dan mengandalkan sesi aktif serta tautan karyawan milik aktor. `/settings` mengalihkan ke `/settings/profile`. CLI cakupan menandai keduanya tidak terjangkau karena hanya menghitung navigasi dan token penjaga pertama.
:::

## Aksi server yang dapat dijangkau {#platform-admin-actions}

86 dari 102 aksi server yang diekspor cocok dengan token izin yang dipegang Admin Platform. Tabel di bawah mengelompokkannya per modul pemilik. `Izin yang dipegang` mencantumkan setiap token yang cocok untuk aksi tersebut; aksi juga dapat memeriksa kepemilikan atau cakupan tenant/perusahaan di dalam perintah domainnya.

::: table {#tbl-pa-actions-identity-1 caption="Aksi server Identitas, peran, dan akses (1)"}

| Aksi                          | Berkas                        | Izin yang dipegang            |
| ----------------------------- | ----------------------------- | ----------------------------- |
| `assignUserRoleAction`        | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `createAccessScopeAction`     | `src/lib/identity/actions.ts` | `hris.identity.access.manage` |
| `createIdentityUserAction`    | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `createTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `deleteTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `refreshIdentityUsersAction`  | `src/lib/identity/actions.ts` | `hris.identity.user.read`     |
| `revokeUserRoleAction`        | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `setIdentityUserStatusAction` | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `startImpersonationAction`    | `src/lib/identity/actions.ts` | `hris.identity.impersonate`   |
| `stopImpersonationAction`     | `src/lib/identity/actions.ts` | `hris.identity.impersonate`   |
| `updateAccessScopeAction`     | `src/lib/identity/actions.ts` | `hris.identity.access.manage` |
| `updateIdentityUserAction`    | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `updateTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |

:::

::: table {#tbl-pa-actions-people-1 caption="Aksi server Karyawan, organisasi, dan rekaman (1)"}

| Aksi                          | Berkas                                | Izin yang dipegang     |
| ----------------------------- | ------------------------------------- | ---------------------- |
| `createEmployeeAction`        | `src/lib/people/ui-actions.ts`        | `hris.employee.create` |
| `updateEmployeeProfileAction` | `src/lib/people/ui-actions.ts`        | `hris.employee.update` |
| `archiveMasterValueAction`    | `src/lib/people/ui-org-actions.ts`    | `hris.master.manage`   |
| `archiveOrgUnitAction`        | `src/lib/people/ui-org-actions.ts`    | `hris.org.manage`      |
| `archivePositionAction`       | `src/lib/people/ui-org-actions.ts`    | `hris.position.manage` |
| `createMasterValueAction`     | `src/lib/people/ui-org-actions.ts`    | `hris.master.manage`   |
| `createOrgUnitAction`         | `src/lib/people/ui-org-actions.ts`    | `hris.org.manage`      |
| `createPositionAction`        | `src/lib/people/ui-org-actions.ts`    | `hris.position.manage` |
| `updateMasterValueAction`     | `src/lib/people/ui-org-actions.ts`    | `hris.master.manage`   |
| `updateOrgUnitAction`         | `src/lib/people/ui-org-actions.ts`    | `hris.org.manage`      |
| `updatePositionAction`        | `src/lib/people/ui-org-actions.ts`    | `hris.position.manage` |
| `cancelEmploymentEventAction` | `src/lib/people/ui-record-actions.ts` | `hris.event.create`    |
| `createEmploymentEventAction` | `src/lib/people/ui-record-actions.ts` | `hris.event.create`    |

:::

::: table {#tbl-pa-actions-attendance-1 caption="Aksi server Kehadiran dan cuti (1)"}

| Aksi                     | Berkas                             | Izin yang dipegang                   |
| ------------------------ | ---------------------------------- | ------------------------------------ |
| `decideCorrectionAction` | `src/lib/attendance/me-actions.ts` | `hris.attendance.correction.approve` |
| `decideLeaveAction`      | `src/lib/attendance/me-actions.ts` | `hris.leave.approve`                 |
| `submitLeaveAction`      | `src/lib/attendance/me-actions.ts` | `hris.leave.request`                 |
| `archiveScheduleAction`  | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `archiveShiftAction`     | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `archiveSiteAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`        |
| `createScheduleAction`   | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `createShiftAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `createSiteAction`       | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`        |
| `updateScheduleAction`   | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `updateShiftAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `updateSiteAction`       | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`        |

:::

::: table {#tbl-pa-actions-payroll-1 caption="Aksi server Penggajian (1)"}

| Aksi                     | Berkas                          | Izin yang dipegang             |
| ------------------------ | ------------------------------- | ------------------------------ |
| `approveRunAction`       | `src/lib/payroll/ui-actions.ts` | `hris.payroll.run.approve`     |
| `calculateRunAction`     | `src/lib/payroll/ui-actions.ts` | `hris.payroll.run.execute`     |
| `closePeriodAction`      | `src/lib/payroll/ui-actions.ts` | `hris.payroll.period.manage`   |
| `createAdjustmentAction` | `src/lib/payroll/ui-actions.ts` | `hris.payroll.adjust`          |
| `createRunAction`        | `src/lib/payroll/ui-actions.ts` | `hris.payroll.run.execute`     |
| `finalizeRunAction`      | `src/lib/payroll/ui-actions.ts` | `hris.payroll.finalize`        |
| `financeSignOffAction`   | `src/lib/payroll/ui-actions.ts` | `hris.payroll.finance.signoff` |
| `openPeriodAction`       | `src/lib/payroll/ui-actions.ts` | `hris.payroll.period.manage`   |
| `recordPayoutAction`     | `src/lib/payroll/ui-actions.ts` | `hris.payroll.paid`            |
| `verifyRunAction`        | `src/lib/payroll/ui-actions.ts` | `hris.payroll.run.verify`      |

:::

::: table {#tbl-pa-actions-hiring-1 caption="Aksi server Perekrutan (1)"}

| Aksi                        | Berkas                         | Izin yang dipegang               |
| --------------------------- | ------------------------------ | -------------------------------- |
| `archiveVacancyAction`      | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `cancelInterviewAction`     | `src/lib/hiring/ui-actions.ts` | `hris.hiring.application.manage` |
| `closeVacancyAction`        | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `convertApplicationAction`  | `src/lib/hiring/ui-actions.ts` | `hris.hiring.convert`            |
| `createOfferAction`         | `src/lib/hiring/ui-actions.ts` | `hris.hiring.offer.manage`       |
| `createOfferTemplateAction` | `src/lib/hiring/ui-actions.ts` | `hris.hiring.offer.manage`       |
| `createVacancyAction`       | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `holdVacancyAction`         | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `publishVacancyAction`      | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `scheduleInterviewAction`   | `src/lib/hiring/ui-actions.ts` | `hris.hiring.application.manage` |
| `sendOfferAction`           | `src/lib/hiring/ui-actions.ts` | `hris.hiring.offer.manage`       |
| `submitScorecardAction`     | `src/lib/hiring/ui-actions.ts` | `hris.hiring.scorecard.submit`   |
| `updateInterviewAction`     | `src/lib/hiring/ui-actions.ts` | `hris.hiring.application.manage` |
| `updateOfferTemplateAction` | `src/lib/hiring/ui-actions.ts` | `hris.hiring.offer.manage`       |
| `updateVacancyAction`       | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |

:::

::: table {#tbl-pa-actions-performance-1 caption="Aksi server Kinerja (1)"}

| Aksi                            | Berkas                              | Izin yang dipegang                    |
| ------------------------------- | ----------------------------------- | ------------------------------------- |
| `aggregateReviewAction`         | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `calibrateReviewAction`         | `src/lib/performance/ui-actions.ts` | `hris.performance.calibrate`          |
| `changeGoalTargetAction`        | `src/lib/performance/ui-actions.ts` | `hris.performance.goal.manage`        |
| `closeCycleAction`              | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `closeDevelopmentPlanAction`    | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         |
| `createCycleAction`             | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `createDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         |
| `publishCycleAction`            | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `setGoalsAction`                | `src/lib/performance/ui-actions.ts` | `hris.performance.goal.manage`        |
| `submitDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         |
| `submitManagerAssessmentAction` | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.manager` |
| `submitPeerAssessmentAction`    | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.peer`    |
| `submitSelfAssessmentAction`    | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.self`    |
| `updateCycleAction`             | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `updateDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         |
| `upsertCareerPathAction`        | `src/lib/performance/ui-actions.ts` | `hris.careerpath.manage`              |

:::

::: table {#tbl-pa-actions-performance-2 caption="Aksi server Kinerja (2)"}

| Aksi                     | Berkas                              | Izin yang dipegang                 |
| ------------------------ | ----------------------------------- | ---------------------------------- |
| `upsertCompetencyAction` | `src/lib/performance/ui-actions.ts` | `hris.competency.framework.manage` |
| `upsertFrameworkAction`  | `src/lib/performance/ui-actions.ts` | `hris.competency.framework.manage` |
| `upsertMappingAction`    | `src/lib/performance/ui-actions.ts` | `hris.competency.mapping.manage`   |

:::

::: table {#tbl-pa-actions-reporting-1 caption="Aksi server Pelaporan dan ekspor (1)"}

| Aksi                    | Berkas                            | Izin yang dipegang   |
| ----------------------- | --------------------------------- | -------------------- |
| `createSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |
| `deleteSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |
| `requestExportAction`   | `src/lib/reporting/ui-actions.ts` | `hris.report.export` |
| `updateSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |

:::

## Permukaan API {#platform-admin-api-surface}

Mutasi UI web memakai aksi server. Kemampuan platform tanpa layar khusus (konfigurasi, definisi alur kerja, dan delegasi) serta pipeline pelaporan juga menyediakan rute `/api/v1`. Rute mutasi mewajibkan header `Idempotency-Key` atau field body `client_request_id` dan mengembalikan `{ data, requestId }` atau `{ error: { code, message } }`.

::: table {#tbl-pa-api-1 caption="Rute API konfigurasi, alur kerja, dan delegasi"}

| Endpoint                                                    | Izin                                | Tujuan                                                                                                               |
| ----------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GET /api/v1/config                                          | `hris.config.manage`                | Cantumkan entri atau baca satu berdasarkan `area`, `key`, `companyId`                                                |
| POST /api/v1/config                                         | `hris.config.manage`                | Sisipkan entri konfigurasi berlaku tanggal (`area`, `key`, `value`, opsional `companyId`, `effectiveFrom`, `reason`) |
| GET /api/v1/workflow-definitions                            | `hris.workflow.config`              | Cantumkan definisi alur kerja untuk tenant                                                                           |
| POST /api/v1/workflow-definitions                           | `hris.workflow.config`              | Upsert definisi berdasarkan `type` dan JSON `config` tervalidasi                                                     |
| POST /api/v1/workflows                                      | workflow start gate                 | Mulai instans alur kerja (`type`, `entityType`, `entityId`, `payload`, `companyId`)                                  |
| GET /api/v1/workflows/[instanceId]                          | actor or `hris.workflow.config`     | Baca satu instans alur kerja beserta tugasnya                                                                        |
| POST /api/v1/workflows/[instanceId]/cancel                  | `hris.workflow.cancel` or requester | Batalkan instans                                                                                                     |
| POST /api/v1/workflows/[instanceId]/resubmit                | requester                           | Ajukan ulang instans yang dikembalikan                                                                               |
| POST /api/v1/workflows/[instanceId]/tasks/[taskId]/decision | assignee or active delegate         | Setujui, tolak, atau kembalikan tugas                                                                                |
| POST /api/v1/delegations                                    | `hris.workflow.delegate`            | Buat delegasi (`delegateUserId`, `startsAt`, `endsAt`, `reason`)                                                     |
| DELETE /api/v1/delegations/[id]                             | `hris.workflow.delegate`            | Akhiri delegasi                                                                                                      |

:::

::: table {#tbl-pa-api-2 caption="Rute API pelaporan, ekspor, dan berkas"}

| Endpoint                                   | Izin                                                           | Tujuan                                                                         |
| ------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| GET /api/v1/reports                        | `hris.report.view`                                             | Katalog laporan sesuai cakupan aktor                                           |
| GET /api/v1/reports/[key]                  | `hris.report.view` + report permission                         | Jalankan laporan dengan filter yang didukung                                   |
| POST /api/v1/reports/[key]/export          | `hris.report.export` (+ `hris.export` if sensitive)            | Antrekan ekspor CSV atau HTML laporan                                          |
| GET/POST /api/v1/reports/[key]/views       | `hris.report.view`; sharing needs `hris.report.catalog.manage` | Cantumkan atau buat tampilan tersimpan laporan                                 |
| PATCH/DELETE /api/v1/report-views/[viewId] | owner or `hris.report.catalog.manage`                          | Perbarui atau hapus tampilan tersimpan                                         |
| GET /api/v1/exports                        | `hris.report.export` or `hris.audit.read`                      | Cantumkan pekerjaan ekspor dengan paging kursor                                |
| POST /api/v1/exports                       | `hris.report.export`                                           | Minta pekerjaan ekspor (`reportKey`, `format`, `filters`)                      |
| GET /api/v1/exports/[id]                   | export owner permission                                        | Baca satu pekerjaan ekspor dan status unduhannya                               |
| GET /api/v1/files/[token]                  | signed download token                                          | Unduh artefak ekspor atau dokumen                                              |
| POST /api/internal/jobs/run                | `x-internal-job-token` header                                  | Jalankan pekerjaan latar belakang yang jatuh tempo (cron, bukan sesi pengguna) |

:::

## Permukaan portal karier publik {#platform-admin-public-portal}

Portal karier publik dipasang di luar shell aplikasi terautentikasi. `proxy.ts` mengizinkan pola publik tertentu tanpa cookie sesi; permukaan ini **bukan** bagian dari matriks izin Admin Platform. Akun HRIS tidak dapat memakai endpoint khusus kandidat, dan akun `CANDIDATE` tidak dapat memanggil endpoint internal. Dokumentasi kolom/status/endpoint lengkap ada di [Portal karier publik](#platform-admin-public-careers).

::: table {#tbl-pa-public-pages caption="Halaman portal karier publik (tanpa penjaga izin internal)"}

| Rute                           | Sesi / akses                                                                            | Tujuan                                                                                                                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/careers/[tenant]`            | Publik; tanpa sesi; kode tenant aktif wajib                                             | Menampilkan lowongan OPEN yang diterbitkan sebagai kartu dengan tautan Lihat detail; tenant tidak dikenal/nonaktif menghasilkan 404; status kosong Belum ada posisi terbuka                    |
| `/careers/[tenant]/jobs/[id]`  | Publik; sesi CANDIDATE pada tenant sama mengaktifkan formulir lamaran                   | Menampilkan deskripsi dan kualifikasi lowongan; non-kandidat melihat Masuk untuk melamar dan Area kandidat; lowongan tidak dikenal atau bukan OPEN menghasilkan 404                            |
| `/careers/[tenant]/me/profile` | Sesi wajib (anonim dialihkan ke `/login?next=…`); akun CANDIDATE pada tenant sama wajib | Ringkasan profil kandidat (nama lengkap, email, telepon), formulir ubah, dan daftar Lamaran saya; akun HRIS melihat Akun kandidat diperlukan; kandidat tenant lain melihat Portal karier salah |

:::

::: table {#tbl-pa-public-api-1 caption="Endpoint API publik untuk penemuan dan pendaftaran"}

| Endpoint                                                | Sesi / aturan                                                                                                                                                                                           | Sukses                                          | Kesalahan                                                                                                                                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/public/[tenantCode]/vacancies`             | Publik; batas laju 120/menit per tenant+scope; query `q` (≤100), `cursor`, `limit` (default 20, maks 50)                                                                                                | `200 { data: PublicVacancyView[], nextCursor }` | `404 NOT_FOUND` (tenant tidak dikenal/nonaktif), `422 VALIDATION_FAILED` (`q` too_long, invalid_cursor, limit), `429 RATE_LIMITED`                                         |
| `GET /api/v1/public/[tenantCode]/vacancies/[vacancyId]` | Publik; batas laju 120/menit; hanya lowongan OPEN                                                                                                                                                       | `200 { data: PublicVacancyView }`               | jalan valid-format tenant tidak dikenal/lowongan bukan OPEN → `404 NOT_FOUND`; slug tidak valid → proxy 307 ke `/login?next=…` (bukan JSON); `429 RATE_LIMITED`            |
| `POST /api/v1/public/[tenantCode]/candidate/register`   | Publik; same-origin; `Idempotency-Key` atau body `client_request_id`; batas laju 30/menit; body `email`, `password` (8–128), `fullName` (1–200), opsional `phone`, `profile` JSON (≤16 KB, kedalaman 8) | `201 { data: RegisteredCandidate }`             | `404 NOT_FOUND` tenant, `422 VALIDATION_FAILED` (invalid_email, already_registered, password too_short, profile too_large), `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED` |

:::

::: table {#tbl-pa-public-api-2 caption="Endpoint API publik untuk kandidat dan lamaran"}

| Endpoint                                                       | Sesi / aturan                                                                                                                                                                          | Sukses                                          | Kesalahan                                                                                                                                                                                                                   |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply` | Sesi CANDIDATE pada tenant sama; same-origin; kunci idempotensi; batas laju 30/menit; body opsional `source` (default `CAREER_PORTAL`), `sourceDetail`                                 | `201 { data: ApplicationView }`                 | `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE` (non-kandidat atau tenant lain), `404 NOT_FOUND`, `409 VACANCY_CLOSED`, `409 DUPLICATE_APPLICATION`, `422 VALIDATION_FAILED`, `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`      |
| `GET` / `PATCH /api/v1/public/[tenantCode]/me/profile`         | Sesi CANDIDATE pada tenant sama; PATCH butuh same-origin + kunci idempotensi; body `fullName` (1–200), `phone` (≤32), `profile` JSON                                                   | `200 { data: CandidateView }`                   | `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND` (tanpa profil kandidat), `422 VALIDATION_FAILED`, `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`                                                                 |
| `GET /api/v1/public/[tenantCode]/me/applications`              | Sesi CANDIDATE pada tenant sama; query `cursor`, `limit`; batas laju 120/menit                                                                                                         | `200 { data: MyApplicationView[], nextCursor }` | `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `422 VALIDATION_FAILED` (cursor/limit), `429 RATE_LIMITED`                                                                                                                       |
| `POST /api/v1/public/[tenantCode]/offers/[offerId]/respond`    | Sesi CANDIDATE pada tenant sama; same-origin; kunci idempotensi; body menyediakan tepat satu dari `response`/`decision`/`status` = `ACCEPTED` atau `DECLINED`, opsional `note` (≤1000) | `200 { data: OfferView }`                       | `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `409 CONFLICT_STATE` (penawaran bukan SENT), `422 VALIDATION_FAILED` (response required / provide_one_response), `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED` |

:::

::: callout {type="note" title="Aturan respons dan keamanan API publik"}
Pola publik `proxy.ts` mewajibkan segmen tenant cocok `[A-Za-z0-9][A-Za-z0-9_-]{0,31}` dan id lowongan/penawaran cocok `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`. Path yang tidak cocok (misalnya `/careers/foo.bar` atau `/api/v1/public/foo.bar/vacancies`) tidak dianggap publik sehingga tanpa cookie sesi dialihkan **307** ke `/login?next=…` (termasuk rute API, bukan `404 NOT_FOUND`). Slug valid-format yang menunjuk tenant tidak dikenal/nonaktif baru menghasilkan `404 NOT_FOUND`/halaman 404.
Semua respons `/api/v1/public` membawa `X-Request-Id`; kesalahan memakai amplop `{ "error": { "code", "message", "requestId", "fields"? } }`. Mutasi mewajibkan permintaan same-origin dan kunci idempotensi (`Idempotency-Key` header atau field body `client_request_id`). `requirePortalCandidateSession` mengembalikan `401 UNAUTHORIZED` tanpa sesi dan `403 FORBIDDEN_SCOPE` untuk akun non-kandidat; `assertPortalTenant` mengembalikan `403 FORBIDDEN_SCOPE` saat tenant kandidat berbeda dari kode tenant path. Akun kandidat ditolak pada endpoint internal dengan `FORBIDDEN_SCOPE`.
:::

## Ringkasan cakupan {#platform-admin-coverage}

CLI cakupan adalah pemindaian statis atas navigasi, penjaga halaman, dan ekspor `"use server"`. Hasilnya nol token tidak dikenal, nol rute navigasi hilang, nol kode peran hilang, dan akun demo ada di seed. Satu-satunya temuan di antara halaman/aksi aplikasi internal adalah halaman dan aksi yang sengaja tanpa token seperti di tabel berikut; semuanya dijelaskan. Halaman portal karier publik dan endpoint `/api/v1/public` memang tidak dijaga token izin (permukaan publik atau sesi kandidat) dan didokumentasikan di [Permukaan portal karier publik](#platform-admin-public-portal); tidak ada celah yang belum terjelaskan.

::: table {#tbl-pa-coverage-summary caption="Ringkasan CLI cakupan untuk platform-admin"}

| Metrik                                     | Nilai                                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Token izin diberikan                       | 100                                                                                                                      |
| Item navigasi terlihat                     | 34 (9 grup)                                                                                                              |
| Halaman terjangkau (CLI)                   | 51                                                                                                                       |
| Baris halaman internal terdokumentasi      | 52 (51 CLI + `/me/attendance/corrections`)                                                                               |
| Pengalihan `/settings` (bukan halaman)     | terpisah (`/settings` → `/settings/profile`)                                                                             |
| Rincian baris halaman internal             | 9 Admin/Pengaturan + 7 Beranda/Pekerjaan/Laporan + 16 Orang/Saya/Organisasi/Kehadiran + 20 Penggajian/Perekrutan/Kinerja |
| Halaman portal karier publik (tanpa izin)  | 3 (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`)                                   |
| Endpoint `/api/v1/public` publik           | 7 (lihat `tbl-pa-public-api-1` / `tbl-pa-public-api-2`)                                                                  |
| Aksi server terjangkau                     | 86 / 102                                                                                                                 |
| Kode peran hilang                          | 0                                                                                                                        |
| Akun demo hilang dari seed                 | false                                                                                                                    |
| Item navigasi tanpa rute halaman           | 0                                                                                                                        |
| Token tidak dikenal (nav / halaman / aksi) | 0 / 0 / 0                                                                                                                |
| Halaman app tanpa token izin               | 8 (semua dijaga sesi)                                                                                                    |
| Aksi tanpa pemeriksaan izin literal        | 16 (dijaga di perintah domain atau kepemilikan)                                                                          |
| Halaman terjangkau di luar navigasi        | 17 (halaman detail dan pembuatan)                                                                                        |

:::

::: table {#tbl-pa-gaps-pages caption="Halaman app tanpa token dijelaskan"}

| Rute                         | Penjaga dan penjelasan                                                                                                      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `/approvals`                 | Ada di navigasi; mencantumkan tugas aktor. Aksi keputusan per tipe memeriksa ulang token persetujuan dan kepemilikan tugas. |
| `/me/attendance/corrections` | Halaman mandiri dari Kehadiran saya; hanya koreksi sendiri; aksi menyelesaikan tautan karyawan aktor.                       |
| `/notifications`             | Daftar notifikasi milik aktor; aksi tandai dibaca memeriksa kepemilikan.                                                    |
| `/settings`                  | Mengalihkan ke /settings/profile; tanpa konten atau token.                                                                  |
| `/settings/appearance`       | Tampilan dan bahasa mandiri; menulis preferensi cookie.                                                                     |
| `/settings/password`         | Ubah kata sandi mandiri dijaga kata sandi saat ini dan Better Auth.                                                         |
| `/settings/profile`          | Formulir profil mandiri divalidasi Zod; pembaruan milik aktor.                                                              |
| `/settings/security`         | Pendaftaran/nonaktif 2FA lewat Better Auth dengan konfirmasi kata sandi.                                                    |

:::

::: table {#tbl-pa-gaps-actions caption="Aksi server tanpa pemeriksaan token literal"}

| Aksi                              | Berkas                                     | Penjaga dan penjelasan                                                                         |
| --------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | Mandiri; perintah domain menyelesaikan rekaman karyawan aktor.                                 |
| `cancelLeaveAction`               | `src/lib/attendance/me-actions.ts`         | Mandiri; kepemilikan pemohon diperiksa di perintah cuti.                                       |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | Konfirmasi kata sandi Better Auth untuk aktor yang masuk; terikat sesi.                        |
| `moveApplicationStageAction`      | `src/lib/hiring/ui-actions.ts`             | Perintah domain perekrutan menegakkan application.manage atau cakupan manajer yang ditugaskan. |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | Hanya menulis cookie locale setelah memvalidasi en/id.                                         |
| `endMyImpersonationAction`        | `src/lib/identity/actions.ts`              | Mengakhiri hanya sesi penyamaran yang aktornya pengguna yang masuk.                            |
| `updateSelfProfileAction`         | `src/lib/people/ui-actions.ts`             | Hanya kolom mandiri yang diizinkan; milik aktor.                                               |
| `completeOnboardingTaskAction`    | `src/lib/people/ui-record-actions.ts`      | Perintah domain menegakkan hris.onboarding.manage pada karyawan tugas.                         |
| `waiveOnboardingTaskAction`       | `src/lib/people/ui-record-actions.ts`      | Perintah domain menegakkan hris.onboarding.waive dan mencatat alasan.                          |
| `generateOnboardingTasksAction`   | `src/lib/people/ui-record-actions.ts`      | Perintah domain menegakkan hris.onboarding.manage.                                             |
| `assignPeerReviewersAction`       | `src/lib/performance/ui-actions.ts`        | Layanan kinerja menegakkan izin siklus/penilaian.                                              |
| `computeGapsAction`               | `src/lib/performance/ui-actions.ts`        | Layanan kinerja menegakkan izin celah kompetensi.                                              |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | Layanan ekspor memeriksa kepemilikan dan izin ekspor sebelum menandatangani token.             |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | Pembaruan profil mandiri untuk aktor yang masuk.                                               |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | Layanan notifikasi memeriksa penerima adalah aktor.                                            |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | Menandai hanya notifikasi belum dibaca milik aktor.                                            |

:::

## Batas di luar cakupan dan 403 {#platform-admin-boundaries}

::: table {#tbl-pa-boundaries caption="Saat Admin Platform menemui batas"}

| Situasi                                                                 | Hasil                                                                |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Tidak ada cookie sesi atau sesi kedaluwarsa                             | Dialihkan ke `/login?next=…` oleh `proxy.ts` dan `requireActor`      |
| Akun portal kandidat memanggil halaman internal                         | `FORBIDDEN_SCOPE`; dialihkan ke `/403`                               |
| Token izin halaman hilang                                               | Penjaga halaman memanggil `redirect("/403")`                         |
| Rekaman di tenant lain (misalnya peristiwa audit TCN)                   | `TENANT_SCOPE_VIOLATION`; pembacaan audit tetap di tenant asal STC   |
| Rekaman di perusahaan di luar cakupan terselesaikan                     | `FORBIDDEN_SCOPE`; daftar hanya mengembalikan baris sesuai cakupan   |
| Token izin tidak dikenal di kode atau data                              | Tolak gagal-tertutup; cakupan menandai token                         |
| Bertindak atas tugas persetujuan pengguna lain                          | Kesalahan kepemilikan tugas; keputusan ditolak                       |
| Menulis saat penyamaran hanya baca                                      | Server menolak mutasi; penyamaran berbatas waktu                     |
| ID peran atau kunci laporan tidak dikenal                               | `notFound()` menampilkan kartu 404                                   |
| Mengubah peran sistem dari UI                                           | Kontrol ubah disembunyikan; server mengembalikan `immutableRole`     |
| Admin Platform memanggil endpoint publik khusus kandidat                | `FORBIDDEN_SCOPE` (akun kandidat diperlukan); gunakan sesi CANDIDATE |
| Rute karier publik dengan tenant tidak dikenal atau lowongan bukan OPEN | 404 (`NOT_FOUND`) atau halaman `notFound()`                          |

:::
