# Halaman, navigasi, dan tindakan yang dapat dijangkau {#tenant-admin-pages}

Admin Tenant melihat **13 item navigasi** — **9 item sidebar dalam 5 grup**
ditambah **4 tautan pengaturan** di area akun/pengaturan — menjangkau **15
halaman** yang dicantumkan CLI cakupan, dapat memanggil **21 dari 102 server
action**, dan juga menjangkau halaman layanan mandiri khusus sesi
`/me/attendance` dan `/me/attendance/corrections`. `/settings` mengalihkan ke
`/settings/profile` dan tidak dihitung sebagai halaman konten. `/approvals`
dicantumkan CLI statis sebagai tanpa guard tetapi secara langsung mengalihkan
ke `/403` karena halaman memanggil `hasAny(actor, APPROVAL_PERMISSIONS)` dengan
konstanta. Halaman portal karier publik dan endpoint `/api/v1/public`
didokumentasikan terpisah di [Portal karier publik](#tenant-admin-public-careers).

## Peta navigasi {#tenant-admin-navigation}

Sidebar dibangun dari `src/config/navigation.ts`. Sebuah grup muncul hanya bila
setidaknya satu itemnya terlihat, dan item muncul hanya bila predikat izinnya
lolos. Admin Tenant memegang `hris.org.read`, `hris.report.view`,
`hris.report.export`, `hris.audit.read`, dan token identitas, sehingga lima
grup tampil: Beranda, Orang, Pekerjaan, Laporan, dan Administrasi. Tautan
pengaturan berada di navigasi akun/pengaturan, bukan grup sidebar.

::: table {#tbl-ta-nav-main caption="Peta navigasi — Beranda, Orang, Pekerjaan, dan Laporan"}

| Grup      | Item        | Rute             | Terlihat bila                                                                                                                                        |
| --------- | ----------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Beranda   | Dasbor      | `/dashboard`     | —                                                                                                                                                    |
| Orang     | Organisasi  | `/organization`  | `hris.org.read`                                                                                                                                      |
| Pekerjaan | Notifikasi  | `/notifications` | —                                                                                                                                                    |
| Pekerjaan | Persetujuan | `/approvals`     | Tersembunyi: butuh salah satu `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` |
| Laporan   | Laporan     | `/reports`       | `hris.report.view`                                                                                                                                   |
| Laporan   | Ekspor      | `/exports`       | `hris.report.export`, `hris.audit.read` (disjungtif; keduanya dipegang)                                                                              |

:::

::: table {#tbl-ta-nav-admin caption="Peta navigasi — Administrasi dan Pengaturan"}

| Grup         | Item          | Rute                   | Terlihat bila                 |
| ------------ | ------------- | ---------------------- | ----------------------------- |
| Administrasi | Pengguna      | `/admin/users`         | `hris.identity.user.read`     |
| Administrasi | Peran         | `/admin/roles`         | `hris.identity.role.read`     |
| Administrasi | Cakupan akses | `/admin/access`        | `hris.identity.access.manage` |
| Administrasi | Log audit     | `/admin/audit`         | `hris.audit.read`             |
| Pengaturan   | Profil        | `/settings/profile`    | — (sesi)                      |
| Pengaturan   | Kata sandi    | `/settings/password`   | — (sesi)                      |
| Pengaturan   | Tampilan      | `/settings/appearance` | — (sesi)                      |
| Pengaturan   | Keamanan      | `/settings/security`   | — (sesi)                      |

:::

::: callout {type="note" title="Apa yang tersembunyi dari sidebar"}
Grup `Saya`, `Penggajian`, `Rekrutmen`, dan `Kinerja` hilang karena tidak ada
item yang lolos izin aktor. Di dalam `Orang` hanya Organisasi yang cocok;
Direktori butuh `hris.employee.read` dan Kehadiran butuh `hris.attendance.read`.
Di dalam `Pekerjaan` hanya Notifikasi yang cocok karena Persetujuan butuh salah
satu dari empat token persetujuan. Tautan pengaturan dan lonceng notifikasi di
bilah atas tetap tersedia. Menu akun menampilkan nama **Tenant Admin**, label
peran **Tenant Admin**, dan empat tautan pengaturan.
:::

## Matriks izin {#tenant-admin-permissions}

Registri izin memuat 100 token kanonik (`src/lib/identity/permission-registry.ts`).
`HRIS-ROLE-002` memberikan **23 dari 100**; **77** sisanya tidak diberikan dan
gagal tertutup (`FORBIDDEN_SCOPE` di `requirePermission`, UI tersembunyi, atau
halaman dialihkan). Tabel di bawah mencantumkan setiap token yang diberikan
beserta modul, aksi, dan label registrinya. Token yang terlihat administratif
tetapi sengaja **tidak** dipegang antara lain `hris.identity.impersonate`,
`hris.identity.mfa.admin`, `hris.workflow.cancel`, `hris.workflow.delegate`,
`hris.workflow.force_close`, `hris.notification.template.manage`,
`hris.employee.*`, `hris.position.*`, serta semua token penggajian, kehadiran,
cuti, operasional rekrutmen, dan kinerja.

::: table {#tbl-ta-perm-held-1 caption="Token izin yang dipegang Admin Tenant (1 dari 2)"}

| Token                           | Modul    | Aksi            | Label registri                                               |
| ------------------------------- | -------- | --------------- | ------------------------------------------------------------ |
| `hris.identity.user.read`       | identity | user.read       | list/read user accounts in scope                             |
| `hris.identity.user.manage`     | identity | user.manage     | provision, update status/account type/email of user accounts |
| `hris.identity.role.read`       | identity | role.read       | list roles and permission mappings                           |
| `hris.identity.role.manage`     | identity | role.manage     | create/update roles and assign roles to users                |
| `hris.identity.permission.read` | identity | permission.read | read the permission catalog                                  |
| `hris.identity.link.manage`     | identity | link.manage     | relink IdentityLink                                          |
| `hris.identity.access.manage`   | identity | access.manage   | grant/revoke effective-dated access scope                    |
| `hris.audit.read`               | audit    | read            | query/export audit events                                    |
| `hris.config.manage`            | config   | manage          | edit configuration entries (all areas except workflow)       |
| `hris.workflow.config`          | workflow | config          | create/update workflow definitions and routing               |
| `hris.document.read`            | document | read            | list/read documents in scope                                 |
| `hris.document.upload`          | document | upload          | register/upload document versions                            |

:::

::: table {#tbl-ta-perm-held-2 caption="Token izin yang dipegang Admin Tenant (2 dari 2)"}

| Token                        | Modul     | Aksi           | Label registri                                                        |
| ---------------------------- | --------- | -------------- | --------------------------------------------------------------------- |
| `hris.document.manage`       | document  | manage         | archive documents, manage versions and document types                 |
| `hris.report.view`           | report    | view           | view reports in scope                                                 |
| `hris.report.export`         | report    | export         | request report exports                                                |
| `hris.report.catalog.manage` | report    | catalog.manage | manage report catalog entries and shared views                        |
| `hris.export`                | platform  | export         | sensitive bulk export (employee/candidate/audit data)                 |
| `hris.org.read`              | org       | read           | read organization tree                                                |
| `hris.org.manage`            | org       | manage         | create/update/archive organization units                              |
| `hris.master.read`           | master    | read           | read master values (job family, level, grade, employment type/status) |
| `hris.master.manage`         | master    | manage         | manage master values                                                  |
| `hris.numbering.configure`   | numbering | configure      | edit employee code templates                                          |
| `hris.hiring.portal.manage`  | hiring    | portal.manage  | career portal settings                                                |

:::

::: table {#tbl-ta-perm-not-held-1 caption="Token izin yang tidak dipegang Admin Tenant (1 dari 3)"}

| Token                               | Modul        | Label registri                                                                                 |
| ----------------------------------- | ------------ | ---------------------------------------------------------------------------------------------- |
| `hris.identity.impersonate`         | identity     | start/stop impersonation (Platform/Tenant Admin only)                                          |
| `hris.identity.mfa.admin`           | identity     | reset MFA factors for a user                                                                   |
| `hris.workflow.cancel`              | workflow     | cancel workflow instances; cancel-after-approved is compensating                               |
| `hris.workflow.delegate`            | workflow     | create workflow delegations                                                                    |
| `hris.workflow.force_close`         | workflow     | force-close stale workflow instances (Platform/Tenant Admin)                                   |
| `hris.notification.template.manage` | notification | edit notification templates                                                                    |
| `hris.employee.read`                | employee     | directory, profile, timeline reads in scope                                                    |
| `hris.employee.create`              | employee     | create employee/person/employment; rehire                                                      |
| `hris.employee.update`              | employee     | update HR-owned profile and employment fields                                                  |
| `hris.employee.purge`               | employee     | controlled anonymization/purge (HRD only)                                                      |
| `hris.self.read`                    | self         | read own profile                                                                               |
| `hris.self.update`                  | self         | update whitelisted self-service fields                                                         |
| `hris.timeline.read`                | timeline     | read employee timeline in scope                                                                |
| `hris.position.read`                | position     | read positions                                                                                 |
| `hris.position.manage`              | position     | create/update/archive positions                                                                |
| `hris.assignment.manage`            | assignment   | manage ReportingAssignment (manager changes)                                                   |
| `hris.event.create`                 | event        | create employment events (promotion, transfer, status change, contract change, company change) |
| `hris.bulk.import`                  | bulk         | bulk import jobs                                                                               |
| `hris.bulk.export`                  | bulk         | bulk employee export jobs                                                                      |
| `hris.onboarding.read`              | onboarding   | read onboarding checklists                                                                     |
| `hris.onboarding.manage`            | onboarding   | generate and complete onboarding tasks                                                         |
| `hris.onboarding.waive`             | onboarding   | waive required onboarding tasks                                                                |
| `hris.attendance.read`              | attendance   | read attendance events/days/history in scope                                                   |
| `hris.attendance.schedule.manage`   | attendance   | shifts and employee schedules                                                                  |
| `hris.attendance.site.manage`       | attendance   | sites and geofences                                                                            |
| `hris.attendance.policy.manage`     | attendance   | attendance policy config (late threshold, WFH, photo, offline)                                 |

:::

::: table {#tbl-ta-perm-not-held-2 caption="Token izin yang tidak dipegang Admin Tenant (2 dari 3)"}

| Token                                | Modul      | Label registri                                          |
| ------------------------------------ | ---------- | ------------------------------------------------------- |
| `hris.attendance.correction.approve` | attendance | approve/reject attendance corrections                   |
| `hris.attendance.correction.admin`   | attendance | admin/bulk corrections                                  |
| `hris.attendance.event.ingest`       | attendance | device/agent event ingestion (service accounts)         |
| `hris.leave.read`                    | leave      | read leave requests and balances in scope               |
| `hris.leave.request`                 | leave      | submit/cancel own leave requests                        |
| `hris.leave.approve`                 | leave      | approve/reject leave (tier steps)                       |
| `hris.leave.override`                | leave      | HRD override of overlap/cancel on behalf                |
| `hris.leave.policy.manage`           | leave      | leave types and policy                                  |
| `hris.leave.balance.adjust`          | leave      | manual leave balance adjustments                        |
| `hris.payroll.period.read`           | payroll    | read payroll periods                                    |
| `hris.payroll.period.manage`         | payroll    | open/close payroll periods                              |
| `hris.payroll.component.read`        | payroll    | read salary components                                  |
| `hris.payroll.component.manage`      | payroll    | manage salary components                                |
| `hris.payroll.compensation.read`     | payroll    | read compensation records                               |
| `hris.payroll.compensation.manage`   | payroll    | manage effective-dated compensation                     |
| `hris.payroll.run.read`              | payroll    | read runs, items, variance                              |
| `hris.payroll.run.execute`           | payroll    | create run, calculate                                   |
| `hris.payroll.run.verify`            | payroll    | verify run                                              |
| `hris.payroll.run.approve`           | payroll    | approve run (Payroll Owner tier)                        |
| `hris.payroll.finance.signoff`       | payroll    | Finance sign-off on APPROVED step                       |
| `hris.payroll.finalize`              | payroll    | finalize run (Owner tier)                               |
| `hris.payroll.paid`                  | payroll    | record payout                                           |
| `hris.payroll.adjust`                | payroll    | create post-final adjustments                           |
| `hris.payroll.adjustment.read`       | payroll    | read adjustments                                        |
| `hris.payroll.payslip.read`          | payroll    | read payslips in scope (own/team/company by data scope) |
| `hris.payroll.monthlyvalue.read`     | payroll    | read monthly value / total reward                       |

:::

::: table {#tbl-ta-perm-not-held-3 caption="Token izin yang tidak dipegang Admin Tenant (3 dari 3)"}

| Token                                 | Modul           | Label registri                                 |
| ------------------------------------- | --------------- | ---------------------------------------------- |
| `hris.payroll.integration.manage`     | payroll         | payroll integration status and retry           |
| `hris.salary.view`                    | salary          | unmask salary fields                           |
| `hris.statutory.view`                 | statutory       | unmask NIK/NPWP/BPJS/bank fields               |
| `hris.hiring.vacancy.read`            | hiring          | read vacancies and pipeline                    |
| `hris.hiring.vacancy.edit`            | hiring          | create/update/publish/close vacancies          |
| `hris.hiring.config.manage`           | hiring          | pipeline config, scorecard config, source list |
| `hris.hiring.candidate.read`          | hiring          | read candidates and applications               |
| `hris.hiring.application.manage`      | hiring          | move application stages, schedule interviews   |
| `hris.hiring.scorecard.submit`        | hiring          | submit interview scorecards                    |
| `hris.hiring.offer.manage`            | hiring          | create, preview and send offers                |
| `hris.hiring.convert`                 | hiring          | candidate-to-employee conversion               |
| `hris.performance.cycle.read`         | performance     | read cycles                                    |
| `hris.performance.cycle.manage`       | performance     | configure, publish and close cycles            |
| `hris.performance.goal.manage`        | performance     | set goals and weights for employees            |
| `hris.performance.assessment.self`    | performance     | submit own self assessment                     |
| `hris.performance.assessment.manager` | performance     | submit manager assessments for direct reports  |
| `hris.performance.assessment.peer`    | performance     | submit 360 peer assessments                    |
| `hris.performance.calibrate`          | performance     | apply calibration results                      |
| `hris.competency.framework.manage`    | competency      | competency frameworks and levels               |
| `hris.competency.mapping.manage`      | competency      | position competency mapping                    |
| `hris.competency.gap.read`            | competency      | read competency gaps                           |
| `hris.developmentplan.manage`         | developmentplan | create and update development plans            |
| `hris.developmentplan.approve`        | developmentplan | approve development plans                      |
| `hris.careerpath.manage`              | careerpath      | career paths and readiness criteria            |
| `hris.talent.review`                  | talent          | talent review sessions (extra, deferred UI)    |

:::

::: callout {type="warning" title="Tipe akun bukan izin"}
Akun demo memiliki `accountType = TENANT_ADMIN`, tetapi setiap kemampuan tetap
digerbangi oleh kumpulan izin yang diselesaikan dari `HRIS-ROLE-002`. Misalnya,
akun bertipe admin tetapi tidak memegang token `hris.identity.impersonate`,
sehingga aksi Samar dan kartu sesi penyamaran aktif tidak ada dan server
menolak aksinya. Sebaliknya, akun target `PLATFORM_ADMIN` tidak dapat diubah,
ditangguhkan, atau dicabut oleh aktor ini meskipun Admin Tenant memegang
`hris.identity.user.manage`.
:::

## Halaman yang dapat dijangkau {#tenant-admin-pages-table}

CLI cakupan melaporkan **15 halaman terjangkau**: lima halaman Administrasi,
dasbor, Organisasi, dua halaman laporan, Ekspor, Notifikasi, dan empat halaman
pengaturan. Dua di antaranya dicapai langsung lewat guard, bukan tautan
sidebar (`/admin/roles/[id]` dan `/reports/[key]`). Izin guard diperiksa ulang
pada setiap permintaan dekat data; tabel mencantumkan token halaman pertama dan
gerbang tambahannya.

::: table {#tbl-ta-pages-cli caption="Halaman terjangkau yang dilaporkan coverage.mjs"}

| Rute                   | Izin guard / gerbang efektif                                       | Lewat          | Catatan                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `/admin/access`        | `hris.identity.access.manage`                                      | nav + guard    | 12 cakupan; Hibah akses baru; Ubah per baris                                                                                               |
| `/admin/audit`         | `hris.audit.read`                                                  | nav + guard    | Hanya baca; 12 opsi pelaku; kosong pada seed bersih                                                                                        |
| `/admin/roles`         | `hris.identity.role.read`                                          | nav + guard    | Buat peran butuh `hris.identity.role.manage` + `hris.identity.permission.read`                                                             |
| `/admin/roles/[id]`    | `hris.identity.role.read`                                          | guard (tautan) | Peran sistem baca-saja; `LEAVE_HR_HEAD` dapat diubah dan dihapus selama tidak dipakai                                                      |
| `/admin/users`         | `hris.identity.user.read`                                          | nav + guard    | Filter, Buat pengguna, Muat ulang, menu baris; tanpa Samar; kode karyawan sendiri tampil                                                   |
| `/dashboard`           | `hris.identity.user.read`                                          | nav + guard    | Kartu dasbor 12 / 12 / 0 / 12; 5 pengguna terbaru; grafik                                                                                  |
| `/exports`             | `hris.report.view` + (`hris.report.export` ATAU `hris.audit.read`) | nav + guard    | Minta ekspor aktif; 4 laporan dapat diekspor; tabel pekerjaan kosong pada seed bersih                                                      |
| `/notifications`       | Hanya sesi aktif                                                   | nav            | Semua / Belum dibaca; Tandai semua dibaca nonaktif saat belum dibaca nol                                                                   |
| `/organization`        | `hris.org.read`; tab data master juga `hris.master.read`           | nav + guard    | Tab struktur butuh `hris.org.manage` untuk menulis; tab Jabatan tidak terdaftar dan 403                                                    |
| `/reports`             | `hris.report.view`                                                 | nav + guard    | Empat bagian: Karyawan, Kinerja, Identitas, Audit (4 definisi terlihat)                                                                    |
| `/reports/[key]`       | `hris.report.view` + izin definisi                                 | guard (tautan) | Kunci terlihat: `employee.headcount`, `performance.rating_distribution`, `identity.access_review`, `audit.events`; lainnya `/403` atau 404 |
| `/settings/appearance` | Hanya sesi aktif                                                   | nav            | Tema, bahasa, dan 38 tema warna; berbasis cookie                                                                                           |
| `/settings/password`   | Hanya sesi aktif                                                   | nav            | Kata sandi saat ini, baru, dan konfirmasi                                                                                                  |
| `/settings/profile`    | Hanya sesi aktif                                                   | nav            | Nama, email, telepon, jabatan                                                                                                              |
| `/settings/security`   | Hanya sesi aktif                                                   | nav            | Status dan dialog aktif/nonaktif autentikasi dua faktor                                                                                    |

:::

Pemeriksaan peramban langsung dengan akun seed memastikan dua halaman internal
tambahan dapat dijangkau **lewat URL langsung** meskipun CLI cakupan tidak
mencantumkannya sebagai terjangkau: `/me/attendance` dan
`/me/attendance/corrections`. `/me/attendance` tidak memiliki pengalihan izin;
halaman menyelesaikan karyawan tertaut `STC-00002` dan menampilkan kartu Today
sambil menyembunyikan riwayat kehadiran (butuh `hris.attendance.read`) dan
kuota cuti (butuh `hris.leave.read`). `/me/attendance/corrections` tidak punya
gerbang izin; halaman menampilkan formulir **Ajukan koreksi** dan daftar
**Permintaan koreksi saya** untuk karyawan tertaut. Keduanya ditautkan dari
tombol **Permintaan koreksi** hanya saat `hris.leave.read` dipegang, sehingga
untuk peran ini keduanya adalah permukaan URL langsung.

::: table {#tbl-ta-pages-direct caption="Halaman langsung, khusus sesi, pengalihan, dan publik"}

| Rute                                                                            | Akses / gerbang                                                 | Yang dilihat Admin Tenant                                                                                                       |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `/me/attendance`                                                                | Sesi; tanpa pengalihan; karyawan sendiri `STC-00002`            | Kartu Hari ini (Belum absen), mode WFO/WFH, foto, lintang/bujur opsional, Check-in / Check-out; tanpa bagian riwayat atau kuota |
| `/me/attendance/corrections`                                                    | Sesi; tanpa pengalihan; karyawan sendiri `STC-00002`            | Formulir Ajukan koreksi dan tabel Permintaan koreksi saya                                                                       |
| `/settings`                                                                     | Sesi; mengalihkan ke `/settings/profile`                        | Pengaturan profil dengan navigasi pengaturan                                                                                    |
| `/403`                                                                          | Rute publik di `proxy.ts`                                       | 403, Akses ditolak, Anda tidak punya izin untuk melihat halaman ini, Kembali ke dasbor                                          |
| Rute tak dikenal / id peran / kunci laporan tak dikenal                         | Tidak ditemukan                                                 | Halaman 404 dengan Kembali ke beranda                                                                                           |
| `/careers/[tenant]`                                                             | Publik; tidak perlu sesi                                        | Daftar posisi terbuka; keadaan kosong pada DB seed                                                                              |
| `/careers/[tenant]/jobs/[id]`                                                   | Publik; sesi kandidat tenant sama mengaktifkan formulir lamaran | Deskripsi pekerjaan dan kartu lamaran; lowongan tak dikenal/non-OPEN menghasilkan 404                                           |
| `/careers/[tenant]/me/profile`                                                  | Sesi; hanya CANDIDATE tenant itu melihat profil                 | Admin Tenant yang masuk melihat **Akun kandidat diperlukan**; anonim dialihkan ke `/login?next=…`                               |
| `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/two-factor` | Rute autentikasi publik                                         | Layar autentikasi bersama dari [Masuk ke aplikasi](#login)                                                                      |

:::

::: table {#tbl-ta-pages-forbidden caption="Rute yang mengalihkan ke /403 atau gagal untuk Admin Tenant"}

| Kelompok rute                                                                                                                                                    | Gerbang yang hilang / perilaku                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `/approvals`, `/approvals/[id]`                                                                                                                                  | Salah satu `APPROVAL_PERMISSIONS` (`hris.leave.approve` dll.); halaman mengalihkan `/403` langsung        |
| `/organization?tab=positions`                                                                                                                                    | `hris.position.read`; tab tersembunyi dan URL langsung mengalihkan `/403`                                 |
| `/reports/employee.directory`, `/reports/attendance.recap`, `/reports/leave.*`, `/reports/payroll.*`, `/reports/hiring.*`, `/reports/performance.competency_gap` | Izin definisi tidak dipegang (misalnya `hris.employee.read`, `hris.payroll.run.read`); mengalihkan `/403` |
| `/people`, `/people/new`, `/people/[id]`                                                                                                                         | `hris.employee.read` / `hris.employee.create`; mengalihkan `/403`                                         |
| `/attendance`, `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`, `/corrections/**`                                                        | Token kehadiran; mengalihkan `/403`                                                                       |
| `/me/profile`, `/me/leave`, `/me/leave/new`, `/me/payslips`                                                                                                      | `hris.self.read` / `hris.leave.read` / `hris.leave.request` / token slip + self; mengalihkan `/403`       |
| `/payroll`, `/payroll/adjustments`, `/payroll/payslips`, `/payslips/[id]`                                                                                        | Token penggajian; mengalihkan `/403`                                                                      |
| `/hiring/vacancies`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/interviews`, `/hiring/offers`                                                            | Token rekrutmen; mengalihkan `/403`                                                                       |
| `/performance`, `/performance/cycles/[id]`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career` | Token kinerja dan kompetensi; mengalihkan `/403`                                                          |

:::

## Server action yang dapat dijangkau {#tenant-admin-actions}

CLI cakupan mencocokkan **21 dari 102** server action yang diekspor dengan token
izin yang dipegang Admin Tenant. Action dikelompokkan berdasarkan modul
pemiliknya. Action yang cocok tetap dapat menegakkan kepemilikan tenant,
eskalasi diri, atau aturan cakupan di dalam perintah domain.

::: table {#tbl-ta-actions-identity caption="Server action identitas, peran, dan akses"}

| Action                        | Berkas                        | Izin yang dipegang            |
| ----------------------------- | ----------------------------- | ----------------------------- |
| `refreshIdentityUsersAction`  | `src/lib/identity/actions.ts` | `hris.identity.user.read`     |
| `createIdentityUserAction`    | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `updateIdentityUserAction`    | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `setIdentityUserStatusAction` | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `assignUserRoleAction`        | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `revokeUserRoleAction`        | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `createTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `updateTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `deleteTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `createAccessScopeAction`     | `src/lib/identity/actions.ts` | `hris.identity.access.manage` |
| `updateAccessScopeAction`     | `src/lib/identity/actions.ts` | `hris.identity.access.manage` |

:::

::: table {#tbl-ta-actions-org caption="Server action organisasi dan data master"}

| Action                     | Berkas                             | Izin yang dipegang   |
| -------------------------- | ---------------------------------- | -------------------- |
| `createOrgUnitAction`      | `src/lib/people/ui-org-actions.ts` | `hris.org.manage`    |
| `updateOrgUnitAction`      | `src/lib/people/ui-org-actions.ts` | `hris.org.manage`    |
| `archiveOrgUnitAction`     | `src/lib/people/ui-org-actions.ts` | `hris.org.manage`    |
| `createMasterValueAction`  | `src/lib/people/ui-org-actions.ts` | `hris.master.manage` |
| `updateMasterValueAction`  | `src/lib/people/ui-org-actions.ts` | `hris.master.manage` |
| `archiveMasterValueAction` | `src/lib/people/ui-org-actions.ts` | `hris.master.manage` |

:::

::: table {#tbl-ta-actions-reporting caption="Server action pelaporan dan tampilan tersimpan"}

| Action                  | Berkas                            | Izin yang dipegang   |
| ----------------------- | --------------------------------- | -------------------- |
| `requestExportAction`   | `src/lib/reporting/ui-actions.ts` | `hris.report.export` |
| `createSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |
| `updateSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |
| `deleteSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |

:::

::: table {#tbl-ta-actions-session caption="Action khusus sesi dari layar Admin Tenant"}

| Action                            | Berkas                                     | Dicapai dari dan guard                                                           |
| --------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------- |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | `/settings/profile`; pembaruan profil milik aktor                                |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | Konfirmasi kata sandi untuk alur Better Auth sensitif                            |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | `/notifications`; layanan notifikasi memeriksa penerima adalah aktor             |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | `/notifications`; menandai hanya notifikasi belum dibaca milik aktor             |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | `/me/attendance/corrections`; perintah domain menyelesaikan karyawan aktor       |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | `/exports`; layanan ekspor memeriksa kepemilikan dan izin sebelum menandatangani |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | Pengalih bahasa bilah atas; hanya menulis cookie `locale` setelah validasi       |

:::

Action penyamaran (`startImpersonationAction`, `stopImpersonationAction`,
`endMyImpersonationAction`) tidak dapat dijangkau melalui UI untuk peran ini
karena `hris.identity.impersonate` tidak diberikan. Action jabatan
(`createPositionAction`, `updatePositionAction`, `archivePositionAction`,
`createJobDefinitionAction`) membutuhkan `hris.position.manage` dan tidak dapat
dijangkau. Semua action lain milik modul di luar cakupan.

## Permukaan API {#tenant-admin-api-surface}

Mutasi UI memakai server action. Layanan berlingkup tenant tanpa layar
(konfigurasi, definisi alur kerja, konfigurasi portal karier, unit organisasi,
nilai master, dokumen) dan pipeline pelaporan juga mengekspos rute `/api/v1`.
Permintaan memakai cookie sesi, pemeriksaan izin, serta cakupan tenant/perusahaan.
Rute mutasi membutuhkan header `Idempotency-Key` atau bidang `client_request_id`,
menolak permintaan lintas origin dengan `403 FORBIDDEN_SCOPE`, dan mengembalikan
`{ data, nextCursor? }` atau `{ error: { code, message, requestId, fields? } }`
dengan header `X-Request-Id`. Tabel mencantumkan keluarga API yang terverifikasi
langsung untuk peran ini.

::: table {#tbl-ta-api-admin caption="API administrasi tenant yang dapat dijangkau"}

| Keluarga endpoint                            | Izin yang dipegang                                 | Perilaku terverifikasi                                                                                                    |
| -------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/config`                         | `hris.config.manage`                               | 200; 35 kunci aktif pada 9 area untuk tenant `STC`; filter `area`, `key`, `companyId`, `limit`, `cursor`                  |
| `GET /api/v1/config?area=…&key=…`            | `hris.config.manage`                               | 200 `{ area, key, companyId, value }`; area tak dikenal mengembalikan 422 `VALIDATION_FAILED`                             |
| `POST /api/v1/config`                        | `hris.config.manage`                               | Menyisipkan entri berlaku tanggal; mengaudit `CONFIG_UPDATED`; wajib kunci idempotensi                                    |
| `GET /api/v1/workflow-definitions`           | `hris.workflow.config`                             | 200; lima definisi aktif untuk `STC` (satu per jenis)                                                                     |
| `POST /api/v1/workflow-definitions`          | `hris.workflow.config`                             | Upsert definisi menurut `type` dan JSON `config` tervalidasi; mengaudit `WORKFLOW_DEFINITION_UPDATED`                     |
| `GET /api/v1/workflows/[instanceId]`         | `hris.workflow.config` atau `hris.audit.read`      | 404 untuk id tak dikenal; instans terlihat mengembalikan tugas dan aksi                                                   |
| `GET /api/v1/hiring/config`                  | `hris.hiring.portal.manage`                        | 200 `{ sources, defaultPipeline, publicStageLabels }`                                                                     |
| `PATCH /api/v1/hiring/config`                | `hris.config.manage` + `hris.hiring.portal.manage` | Memperbarui sumber, pipeline, atau label tahap publik; mengaudit `CONFIG_UPDATED`                                         |
| `GET /api/v1/organization/tree`              | `hris.org.read`                                    | 200; satu akar (`Engineering`) dengan unit bertingkat untuk `STC`                                                         |
| `POST /api/v1/organization/units`            | `hris.org.manage`                                  | Membuat unit; validasi sama dengan dialog; wajib kunci idempotensi                                                        |
| `PATCH /api/v1/organization/units/[unitId]`  | `hris.org.manage`                                  | Memperbarui atau mengarsipkan unit                                                                                        |
| `GET /api/v1/job-definitions?type=…`         | `hris.master.read`                                 | 200 nilai master; 2 `JOB_FAMILY`, 4 `GRADE`, 4 `LEVEL`, 2 `EMPLOYMENT_TYPE`, 6 `EMPLOYMENT_STATUS`; jenis tak dikenal 422 |
| `POST /api/v1/job-definitions`               | `hris.master.manage`                               | Membuat nilai master                                                                                                      |
| `PATCH /api/v1/job-definitions/[id]`         | `hris.master.manage`                               | Memperbarui atau mengarsipkan (`action: "archive"` atau `active: false`) nilai master                                     |
| `GET/POST /api/v1/documents`                 | `hris.document.read` / `hris.document.upload`      | Daftar (0 pada seed) dan unggah metadata dokumen plus berkas                                                              |
| `GET /api/v1/documents/[id]`                 | `hris.document.read`                               | Membaca satu dokumen dan versinya                                                                                         |
| `POST /api/v1/documents/[id]/versions`       | `hris.document.upload`                             | Menambah versi berkas baru                                                                                                |
| `POST /api/v1/documents/[id]/archive`        | `hris.document.manage`                             | Mengarsipkan dokumen (cek legal hold dan versi saat ini)                                                                  |
| `POST /api/v1/documents/[id]/download-token` | `hris.document.read`                               | Menerbitkan token unduhan HMAC untuk `/api/v1/files/[token]`                                                              |

:::

::: table {#tbl-ta-api-reporting caption="API pelaporan, ekspor, dan sesi yang dapat dijangkau"}

| Keluarga endpoint                            | Izin / gerbang                                                | Perilaku terverifikasi                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/reports`                        | `hris.report.view`                                            | 200; tepat 4 definisi untuk peran ini                                                                               |
| `GET /api/v1/reports/[key]`                  | `hris.report.view` + izin definisi                            | 200 untuk 4 kunci; 403 `FORBIDDEN_SCOPE` untuk `employee.directory`; 404 `REPORT_NOT_FOUND` untuk kunci tak dikenal |
| `POST /api/v1/reports/[key]/export`          | `hris.report.export` (+ `hris.export` jika sensitif)          | Antrean ekspor CSV/HTML; `performance.rating_distribution` dan `audit.events` sensitif dan diizinkan                |
| `GET/POST /api/v1/reports/[key]/views`       | `hris.report.view`; SHARED butuh `hris.report.catalog.manage` | Daftar/buat tampilan tersimpan                                                                                      |
| `GET /api/v1/report-views`                   | `hris.report.view`                                            | 200 daftar (kosong pada seed); aturan kepemilikan dan visibilitas                                                   |
| `PATCH/DELETE /api/v1/report-views/[viewId]` | pemilik atau `hris.report.catalog.manage`                     | Memperbarui atau menghapus tampilan tersimpan                                                                       |
| `GET /api/v1/exports`                        | `hris.report.export` atau `hris.audit.read`                   | 200 halaman kosong (`{ data: [], nextCursor: null }` pada seed)                                                     |
| `POST /api/v1/exports`                       | `hris.report.export`                                          | Meminta pekerjaan ekspor (`reportKey`, `format`, `filters`)                                                         |
| `GET /api/v1/exports/[id]`                   | Peminta atau `hris.audit.read`                                | Membaca status pekerjaan; cek tenant `TENANT_SCOPE_VIOLATION`                                                       |
| `GET /api/v1/exports/[id]/download`          | Peminta atau `hris.audit.read`                                | Mengunduh artefak/token siap; `EXPORT_EXPIRED` / `EXPORT_NOT_READY`                                                 |
| `POST /api/v1/exports/[id]/download-token`   | Izin ekspor                                                   | Menerbitkan token unduhan bertanda tangan                                                                           |
| `GET /api/v1/files/[token]`                  | Token bertanda tangan (pola proxy publik)                     | Mengunduh ekspor/dokumen; token tidak valid 401 `UNAUTHORIZED`                                                      |
| `GET /api/v1/notifications`                  | Sesi; penerima sendiri                                        | 200 notifikasi sendiri (kosong pada seed)                                                                           |
| `POST /api/v1/notifications/[id]/read`       | Sesi; penerima sendiri + idempotensi                          | Menandai satu notifikasi dibaca                                                                                     |
| `POST /api/v1/notifications/read-all`        | Sesi; penerima sendiri + idempotensi                          | Menandai semua notifikasi belum dibaca milik sendiri                                                                |
| `GET /api/v1/approvals`                      | Sesi; tugas sendiri yang ditugaskan                           | 200 `{ data: [], nextCursor: null }` untuk peran ini; status tidak valid 422                                        |
| `GET /api/health`                            | Publik                                                        | 200 `{ "status": "ok" }`                                                                                            |

:::

::: table {#tbl-ta-api-forbidden caption="Keluarga API yang ditolak untuk Admin Tenant"}

| Keluarga endpoint                                                                                                                   | Respons terverifikasi                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `GET /api/v1/positions`, `GET/POST/PATCH /api/v1/positions/**`                                                                      | 403 `FORBIDDEN_SCOPE` (`Missing permission: hris.position.read`)                                |
| `GET/POST/PATCH /api/v1/employees/**`, `/api/v1/reporting-assignments`, `/api/v1/employees/import`, `/api/v1/employees/exports`     | 403 `FORBIDDEN_SCOPE` (`hris.employee.read` atau token bulk/assignment)                         |
| `GET/POST /api/v1/attendance/**`, `/api/v1/leave/**`                                                                                | 403 `FORBIDDEN_SCOPE` (token kehadiran atau cuti)                                               |
| `GET/POST /api/v1/payroll/**`                                                                                                       | 403 `FORBIDDEN_SCOPE` (token penggajian)                                                        |
| `GET/POST /api/v1/performance/**`, `/api/v1/talent/**`                                                                              | 403 `FORBIDDEN_SCOPE` (token kinerja)                                                           |
| `GET/POST /api/v1/hiring/vacancies/**`, `/candidates/**`, `/applications/**`, `/interviews/**`, `/offers/**`, `/offer-templates/**` | 403 `FORBIDDEN_SCOPE` (token operasional rekrutmen)                                             |
| `GET/POST /api/v1/notification-templates`, `POST /api/v1/notifications`                                                             | 403 `FORBIDDEN_SCOPE` (`hris.notification.template.manage`)                                     |
| `GET/POST /api/v1/onboarding-templates/**`, `/api/v1/employees/[id]/onboarding-tasks/**`                                            | 403 `FORBIDDEN_SCOPE` (token onboarding)                                                        |
| `POST/DELETE /api/v1/delegations/**`                                                                                                | 403 `FORBIDDEN_SCOPE` (`hris.workflow.delegate`)                                                |
| `POST /api/v1/workflows/[instanceId]/cancel`, `/tasks/[taskId]/decision`                                                            | Tidak terjangkau: tidak ada token override cuti/kehadiran, persetujuan, atau workflow.cancel    |
| `POST /api/v1/workflows`                                                                                                            | Memulai alur domain; jenis alur kerjanya membutuhkan token permintaan yang tidak dipegang peran |

:::

## Permukaan portal karier publik {#tenant-admin-public-portal}

Portal karier publik dipasang di luar cangkang aplikasi terautentikasi.
`proxy.ts` mengizinkan pola publik tertentu tanpa cookie sesi; permukaan ini
**bukan** bagian dari matriks izin Admin Tenant. Sesi Admin Tenant dapat
melihat daftar karier publik (`/careers/STC`) dan ditolak pada endpoint khusus
kandidat dengan `403 FORBIDDEN_SCOPE`. Token `hris.hiring.portal.manage` milik
peran mengendalikan label tahap publik melalui `PATCH /api/v1/hiring/config`.
Dokumentasi bidang/keadaan/endpoint lengkap ada di
[Portal karier publik](#tenant-admin-public-careers).

::: table {#tbl-ta-public-pages caption="Halaman portal karier publik (tanpa gerbang izin internal)"}

| Rute                           | Sesi / akses                                                               | Tujuan                                                                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `/careers/[tenant]`            | Publik; tanpa sesi; slug tenant aktif valid diperlukan                     | Mendaftar lowongan OPEN; `STC` seed menampilkan **Belum ada posisi terbuka**; tenant tak dikenal 404; slug salah 307 ke `/login?next=…` |
| `/careers/[tenant]/jobs/[id]`  | Publik; CANDIDATE tenant sama mengaktifkan formulir lamaran                | Deskripsi, kualifikasi, perusahaan/formasi/jenis pekerjaan, kartu lamaran; non-OPEN/tak dikenal 404                                     |
| `/careers/[tenant]/me/profile` | Sesi; hanya CANDIDATE tenant itu melihat profil; anonim dialihkan ke login | Admin Tenant yang masuk melihat **Akun kandidat diperlukan** — area ini hanya untuk akun kandidat                                       |

:::

## Ringkasan cakupan {#tenant-admin-coverage}

CLI adalah pemindaian statis navigasi, guard halaman, dan ekspor
`"use server"`. CLI melaporkan nol token tak dikenal, nol rute navigasi hilang,
nol kode peran hilang, dan akun demo ada di seed. Temuan pada halaman dan
action internal dijelaskan di tabel bawah; `/approvals` adalah 403 langsung dan
`/me/attendance` / `/me/attendance/corrections` adalah halaman khusus sesi
langsung. Halaman karier publik dan endpoint `/api/v1/public` memang tidak
digerbangi token izin.

::: table {#tbl-ta-coverage-summary caption="Ringkasan CLI cakupan untuk tenant-admin"}

| Metrik                                       | Nilai                                                                                                                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token izin yang diberikan                    | 23 dari 100                                                                                                                                                                                  |
| Item navigasi terlihat                       | 13 (9 item sidebar dalam 5 grup + 4 tautan pengaturan)                                                                                                                                       |
| Halaman terjangkau (CLI)                     | 15                                                                                                                                                                                           |
| Halaman khusus sesi langsung yang terjangkau | 2 (`/me/attendance`, `/me/attendance/corrections`)                                                                                                                                           |
| Pengalihan `/settings`                       | terpisah (`/settings` → `/settings/profile`)                                                                                                                                                 |
| Halaman portal karier publik (tanpa gerbang) | 3 (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`)                                                                                                       |
| Endpoint publik `/api/v1/public`             | 7 didokumentasikan di [Portal karier publik](#tenant-admin-public-careers)                                                                                                                   |
| Server action terjangkau                     | 21 / 102                                                                                                                                                                                     |
| Action khusus sesi di layar terjangkau       | 7 (`updateProfileAction`, `confirmPasswordAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `createCorrectionAction`, `createExportDownloadTokenAction`, `setLocale`) |
| Definisi laporan terlihat                    | 4 dari 13 (`employee.headcount`, `performance.rating_distribution`, `identity.access_review`, `audit.events`)                                                                                |
| Peran terlihat                               | 12 (11 sistem + `LEAVE_HR_HEAD`)                                                                                                                                                             |
| Pengguna tenant terlihat                     | 12                                                                                                                                                                                           |
| Kode peran hilang                            | 0                                                                                                                                                                                            |
| Akun demo hilang dari seed                   | false                                                                                                                                                                                        |
| Item navigasi tanpa rute halaman             | 0                                                                                                                                                                                            |
| Token tak dikenal (nav / halaman / action)   | 0 / 0 / 0                                                                                                                                                                                    |
| Halaman aplikasi tanpa token izin            | 8 (tercantum di bawah)                                                                                                                                                                       |
| Action tanpa pemeriksaan izin literal        | 16 (tercantum di bawah)                                                                                                                                                                      |
| Halaman terjangkau tidak di navigasi         | 2 (`/admin/roles/[id]`, `/reports/[key]`)                                                                                                                                                    |

:::

::: table {#tbl-ta-gaps-pages caption="Halaman aplikasi tanpa token dijelaskan"}

| Rute                         | Guard dan hasil Admin Tenant                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/approvals`                 | Halaman memanggil `hasAny(actor, APPROVAL_PERMISSIONS)` dengan konstanta, sehingga CLI tidak melihat token literal; langsung mengalihkan ke `/403` untuk peran ini |
| `/me/attendance/corrections` | Halaman layanan mandiri khusus sesi; karyawan tertaut `STC-00002`; action koreksi menyelesaikan karyawan aktor                                                     |
| `/notifications`             | Daftar notifikasi milik aktor khusus sesi; action tandai dibaca memeriksa kepemilikan penerima                                                                     |
| `/settings`                  | Mengalihkan ke `/settings/profile`; tanpa konten atau token                                                                                                        |
| `/settings/appearance`       | Tampilan dan locale mandiri; penulisan preferensi cookie                                                                                                           |
| `/settings/password`         | Perubahan kata sandi mandiri dijaga kata sandi saat ini dan Better Auth                                                                                            |
| `/settings/profile`          | Formulir profil mandiri divalidasi Zod; pembaruan berlingkup aktor                                                                                                 |
| `/settings/security`         | Pendaftaran/nonaktif dua faktor lewat Better Auth dengan konfirmasi kata sandi                                                                                     |

:::

::: callout {type="note" title="Halaman khusus sesi yang tidak terdaftar tanpa guard"}
`/me/attendance` memuat `can(actor, "hris.attendance.read")` untuk bagian
riwayat, sehingga CLI mengklasifikasikannya sebagai ber-guard token tersebut.
Verifikasi langsung menunjukkan halaman tidak mengalihkan saat token tidak ada:
halaman merender kartu Today dan menyembunyikan riwayat serta kuota cuti.
Perlakukan `/me/attendance` sebagai permukaan layanan mandiri langsung peran
ini.
:::

::: table {#tbl-ta-gaps-actions caption="Server action tanpa pemeriksaan izin literal"}

| Action                            | Berkas                                     | Guard dan keterjangkauan Admin Tenant                                      |
| --------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------- |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | Terjangkau dari `/me/attendance/corrections`; menyelesaikan karyawan aktor |
| `cancelLeaveAction`               | `src/lib/attendance/me-actions.ts`         | Layar cuti `/403`; domain memeriksa kepemilikan peminta                    |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | Konfirmasi kata sandi terikat sesi untuk alur pengaturan sensitif          |
| `moveApplicationStageAction`      | `src/lib/hiring/ui-actions.ts`             | Domain rekrutmen menegakkan `hris.hiring.application.manage` atau cakupan  |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | Pengalih bahasa terjangkau; memvalidasi `en`/`id` dan menulis cookie       |
| `endMyImpersonationAction`        | `src/lib/identity/actions.ts`              | Tidak dipakai: tanpa token penyamaran, tidak ada sesi yang bisa dimulai    |
| `updateSelfProfileAction`         | `src/lib/people/ui-actions.ts`             | `/me/profile` mengalihkan `/403`; hanya bidang self yang diizinkan         |
| `completeOnboardingTaskAction`    | `src/lib/people/ui-record-actions.ts`      | Layar di luar cakupan; domain menegakkan `hris.onboarding.manage`          |
| `waiveOnboardingTaskAction`       | `src/lib/people/ui-record-actions.ts`      | Layar di luar cakupan; domain menegakkan `hris.onboarding.waive`           |
| `generateOnboardingTasksAction`   | `src/lib/people/ui-record-actions.ts`      | Layar di luar cakupan; domain menegakkan `hris.onboarding.manage`          |
| `assignPeerReviewersAction`       | `src/lib/performance/ui-actions.ts`        | Layar di luar cakupan; layanan kinerja menegakkan token siklus/penilaian   |
| `computeGapsAction`               | `src/lib/performance/ui-actions.ts`        | Layar di luar cakupan; layanan kompetensi menegakkan izin gap              |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | Terjangkau dari `/exports`; layanan ekspor memeriksa kepemilikan dan izin  |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | Terjangkau dari `/settings/profile`; pembaruan profil berlingkup aktor     |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | Terjangkau dari `/notifications`; kepemilikan penerima diperiksa           |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | Terjangkau dari `/notifications`; hanya menandai notifikasi aktor          |

:::

## Batas di luar cakupan dan 403 {#tenant-admin-boundaries}

::: table {#tbl-ta-boundaries caption="Titik batas Admin Tenant"}

| Situasi                                                        | Hasil                                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Tidak ada cookie sesi atau sesi kedaluwarsa                    | Dialihkan ke `/login?next=…` oleh `proxy.ts` dan `requireActor`                      |
| Token izin halaman tidak ada                                   | Guard halaman memanggil `redirect("/403")`                                           |
| `/approvals` atau `/organization?tab=positions` langsung       | Dialihkan ke `/403` (token persetujuan / jabatan tidak ada)                          |
| Catatan milik tenant lain (misalnya `TCN` atau `TCL`)          | `TENANT_SCOPE_VIOLATION` atau daftar kosong yang gagal tertutup                      |
| Catatan di perusahaan di luar cakupan terselesaikan            | `FORBIDDEN_SCOPE`; daftar hanya mengembalikan baris dalam cakupan                    |
| Memberikan cakupan `GROUP` dari dialog akses                   | `errors.forbidden` (aktor tidak memiliki cakupan `GROUP`)                            |
| Mengubah peran sistem                                          | Kontrol Ubah/Hapus tersembunyi; server mengembalikan `immutableRole`                 |
| Menghapus `LEAVE_HR_HEAD` saat ditetapkan ke pengguna          | Tombol Hapus nonaktif (`deleteInUse`); server mengembalikan `roleInUse`              |
| Menetapkan peran ke akun sendiri                               | `SELF_ESCALATION_FORBIDDEN`                                                          |
| Mengubah, menangguhkan, atau mencabut target `PLATFORM_ADMIN`  | `errors.forbidden` (aksi ditolak di server)                                          |
| Menetapkan peran `HRIS-ROLE-001`                               | `errors.forbidden`                                                                   |
| Akun portal kandidat memanggil halaman internal                | `FORBIDDEN_SCOPE` (`Candidate accounts cannot access internal endpoints`)            |
| Sesi Admin Tenant memanggil endpoint khusus kandidat           | `403 FORBIDDEN_SCOPE` (`Candidate portal requires a candidate account`)              |
| Sesi Admin Tenant memanggil endpoint baca publik               | `200` (misalnya `GET /api/v1/public/STC/vacancies` mengembalikan daftar OPEN kosong) |
| Id peran atau kunci laporan tak dikenal                        | `notFound()` merender halaman 404                                                    |
| Rute karier publik dengan tenant tak dikenal/lowongan non-OPEN | 404 (`NOT_FOUND`) atau halaman `notFound()`                                          |
| Slug publik salah seperti `/careers/foo.bar`                   | Proxy mengalihkan **307** ke `/login?next=…` saat tidak ada cookie sesi              |
| Area konfigurasi atau jenis master tak dikenal                 | 422 `VALIDATION_FAILED` (bidang menandai parameter tidak valid)                      |
| Izin hilang pada rute API                                      | JSON `403` dengan `FORBIDDEN_SCOPE` dan `X-Request-Id`                               |

:::
