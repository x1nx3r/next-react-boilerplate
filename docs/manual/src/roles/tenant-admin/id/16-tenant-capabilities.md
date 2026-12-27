# Kemampuan dan batas tenant {#tenant-admin-capabilities}

Bab ini mendokumentasikan layanan berlingkup tenant yang dimiliki Admin Tenant
yang tidak masing-masing memiliki layar khusus pada build ini: tenancy dan
penyelesaian cakupan, mesin konfigurasi, definisi alur kerja, konfigurasi
portal karier, API organisasi/master/dokumen, perilaku layanan pelaporan dan
ekspor, efek samping notifikasi dan audit, serta token khusus layanan pada
peran.

## Model tenancy dan cakupan {#tenant-admin-tenancy}

Seed membuat satu grup, tiga tenant, dan satu perusahaan per tenant. Setiap
tabel domain membawa `tenantId`; tabel entitas legal juga membawa `companyId`.
Pengguna bernaung di satu tenant asal; baris `AccessScope` eksplisit memberikan
perusahaan tambahan. Cakupan `TENANT` Admin Tenant menyelesaikan perusahaan
tenant asal (`STC`) dan tidak pernah melintasi `TCN` atau `TCL`. Cakupan
`GROUP` ditolak karena aktor tidak memegang cakupan `GROUP`.

::: table {#tbl-ta-tenancy caption="Tenancy dan data berlingkup tenant hasil seed"}

| Tingkat / dataset        | Nilai seed                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Grup                     | `STC-GROUP` — STC Group                                                                                    |
| Tenant                   | `STC`, `TCN`, `TCL`                                                                                        |
| Perusahaan               | `STC`, `TCN`, `TCL` (satu per tenant, zona Asia/Jakarta, mata uang IDR)                                    |
| Akun Admin Tenant        | `tenant.admin@example.com`, tenant asal `STC`, cakupan `TENANT`, tipe akun `TENANT_ADMIN`                  |
| Pengguna di tenant `STC` | 12 akun demo, semuanya `ACTIVE`                                                                            |
| Peran terlihat           | 11 peran sistem (`tenantId` null) + 1 peran tenant `STC` `LEAVE_HR_HEAD`                                   |
| Cakupan akses            | 12 (satu per pengguna: 7 perusahaan, 2 tenant/auditor+admin tenant, 1 sendiri, 1 bawahan langsung, 1 grup) |
| Organisasi               | 5 unit (ENG → PLATFORM/PRODUCT → PLATFORM_TEAM/PRODUCT_TEAM); 5 jabatan ada tetapi di luar cakupan         |
| Nilai master             | 18 pada 5 tipe terisi; `ROLE_CATEGORY` memiliki 0                                                          |
| Karyawan / orang         | 12 karyawan (`STC-00001` … `STC-00012`), Admin Tenant tertaut ke `STC-00002`                               |
| Entri konfigurasi        | 105 baris riwayat; 35 kunci aktif pada 9 area                                                              |
| Definisi alur kerja      | 15 baris (5 jenis × 3 tenant); `STC` mengembalikan 5                                                       |
| Templat kode karyawan    | Prefix `STC-`, panjang 5, reset `NEVER`, urutan berikutnya 13 → `STC-00013`                                |
| Tabel operasional kosong | 0 peristiwa audit, 0 notifikasi, 0 ekspor, 0 tampilan tersimpan, 0 lowongan, 0 kandidat                    |

:::

::: callout {type="warning" title="Batas tenant untuk setiap API"}
Setiap pembacaan dan penulisan milik tenant dibatasi ke `STC`. `tenantId` atau
perusahaan di luar batas terselesaikan gagal dengan `TENANT_SCOPE_VIOLATION`
atau `FORBIDDEN_SCOPE`. Peran ini tidak dapat membuat, mengganti nama, atau
menghapus tenant atau perusahaan; tidak ada layar atau rute `/api/v1` semacam
itu pada build ini.
:::

## Mesin konfigurasi {#tenant-admin-config}

`ConfigEntry` menyimpan `tenantId`, `companyId` opsional, `area`, `key`, JSON
`value`, `effectiveFrom`, `createdBy`, dan `reason` opsional. Pembacaan
mengembalikan entri terbaru dengan `effectiveFrom <= now`, menyelesaikan override
perusahaan → entri tenant → default kode. Penulisan menyisipkan baris baru
(riwayat disimpan), mengaudit `CONFIG_UPDATED`, dan menginvalidasi cache. Baik
`GET` maupun `POST /api/v1/config` membutuhkan `hris.config.manage`; mutasi juga
membutuhkan kunci idempotensi.

```json
POST /api/v1/config
Idempotency-Key: <fresh key>
{
  "area": "PAYROLL",
  "key": "payment_enabled",
  "value": true,
  "companyId": "<optional company id>",
  "effectiveFrom": "2026-01-01T00:00:00.000Z",
  "reason": "Enable payout recording for STC"
}
```

`GET /api/v1/config` mengembalikan 35 kunci aktif untuk tenant `STC`; `GET
/api/v1/config?area=…&key=…` membaca satu nilai; area tak dikenal
mengembalikan 422 `VALIDATION_FAILED` (`area: invalid_config_area`). Kunci dan
nilai seed adalah:

::: table {#tbl-ta-config-1 caption="Kunci konfigurasi hasil seed (1 dari 2)"}

| Area           | Kunci                        | Nilai seed                                                   |
| -------------- | ---------------------------- | ------------------------------------------------------------ |
| `ORGANIZATION` | `max_org_depth`              | `5`                                                          |
| `EMPLOYMENT`   | `contract_alert_window`      | `{ "amount": 30, "unit": "DAYS" }`                           |
| `EMPLOYMENT`   | `onboarding_gate_activation` | `false`                                                      |
| `EMPLOYMENT`   | `probation_default_days`     | `90`                                                         |
| `EMPLOYMENT`   | `self_service_fields`        | `["phone","address","emergencyContact","education","photo"]` |
| `EMPLOYMENT`   | `working_week`               | `[1,2,3,4,5]`                                                |
| `ATTENDANCE`   | `correction_window_days`     | `7`                                                          |
| `ATTENDANCE`   | `geofence_radius_m`          | `150`                                                        |
| `ATTENDANCE`   | `holidays`                   | `[]`                                                         |
| `ATTENDANCE`   | `late_tolerance_minutes`     | `0`                                                          |
| `ATTENDANCE`   | `offline_enabled`            | `false`                                                      |
| `ATTENDANCE`   | `photo_required`             | `true`                                                       |
| `ATTENDANCE`   | `wfh_enabled`                | `true`                                                       |
| `ATTENDANCE`   | `wfh_monthly_quota_days`     | `4`                                                          |
| `LEAVE`        | `allow_backdated`            | `true`                                                       |
| `LEAVE`        | `approval_tiers`             | `["MANAGER","HRD"]`                                          |
| `LEAVE`        | `carry_forward_default_pct`  | `50`                                                         |
| `LEAVE`        | `carry_forward_expiry`       | `"03-31"`                                                    |

:::

::: table {#tbl-ta-config-2 caption="Kunci konfigurasi hasil seed (2 dari 2)"}

| Area           | Kunci                     | Nilai seed                                                                       |
| -------------- | ------------------------- | -------------------------------------------------------------------------------- |
| `PAYROLL`      | `bpjs_rates`              | Kesehatan 1%/4% cap 12.000.000; JHT 2%/3,7%; JP 1%/2% cap 10.000.000             |
| `PAYROLL`      | `payment_enabled`         | `false`                                                                          |
| `PAYROLL`      | `payslip_password_policy` | `"LAST4_NIK"`                                                                    |
| `PAYROLL`      | `proration_method`        | `"WORKING_DAYS"`                                                                 |
| `PAYROLL`      | `ptkp_table`              | TK/0 54.000.000 … K/3 72.000.000 (8 status)                                      |
| `PAYROLL`      | `tax_method`              | `"TER_MONTHLY"`                                                                  |
| `PAYROLL`      | `ter_table`               | 5 bracket tarif efektif dari 0% sampai 7%                                        |
| `HIRING`       | `default_pipeline`        | `["APPLIED","SCREENING","INTERVIEW","ASSESSMENT","USER_REVIEW","OFFER","HIRED"]` |
| `HIRING`       | `offer_expiry_days`       | `7`                                                                              |
| `HIRING`       | `sources`                 | `["CAREER_PORTAL","REFERRAL","JOB_BOARD","SOCIAL","OTHER"]`                      |
| `PERFORMANCE`  | `calibration_enabled`     | `false`                                                                          |
| `PERFORMANCE`  | `default_weights`         | `{ "kpi": 70, "competency": 30 }`                                                |
| `PERFORMANCE`  | `enable_360`              | `false`                                                                          |
| `PERFORMANCE`  | `rating_scale`            | `5`                                                                              |
| `NOTIFICATION` | `email_enabled`           | `false` (email disimpan `SKIPPED` saat false)                                    |
| `DOCUMENTS`    | `export_retention_hours`  | `24`                                                                             |
| `DOCUMENTS`    | `max_upload_mb`           | `10`                                                                             |

:::

## Definisi alur kerja {#tenant-admin-workflow-config}

`WorkflowDefinition` berlingkup tenant dan berversi menurut `type` dan
`version`. `GET /api/v1/workflow-definitions` membutuhkan `hris.workflow.config`
dan mengembalikan lima baris untuk tenant `STC`. `POST
/api/v1/workflow-definitions` melakukan upsert definisi menurut `type` dan JSON
`config` tervalidasi. Seed mendefinisikan lima jenis per tenant, semuanya versi
1 dengan `allowSelfApproval: false`:

::: table {#tbl-ta-wf-seeded caption="Definisi alur kerja hasil seed untuk tenant STC"}

| Jenis                   | Langkah seed                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `LEAVE_REQUEST`         | `manager` (MANAGER, 48j) → `hrd` (ROLE `HRIS-ROLE-003`, 72j, eskalasi setelah 96j)  |
| `ATTENDANCE_CORRECTION` | `manager` (MANAGER, 48j) → `hrd` (ROLE `HRIS-ROLE-003`, 72j)                        |
| `EMPLOYMENT_EVENT`      | `hrd` (ROLE `HRIS-ROLE-003`, 72j)                                                   |
| `PAYROLL_ADJUSTMENT`    | `payroll_owner` (ROLE `HRIS-ROLE-004`, 48j) → `finance` (ROLE `HRIS-ROLE-009`, 48j) |
| `DEVELOPMENT_PLAN`      | `manager` (MANAGER, 48j) → `hrd` (ROLE `HRIS-ROLE-003`, 72j)                        |

:::

Bidang `config` definisi: array `steps` di mana setiap langkah punya `key`,
`mode` (`SEQUENTIAL`), `approverSource` (`MANAGER`, `ROLE`, atau `USER`), dan
`roleCode`, `userId`, `slaHours`, `escalateAfterHours` opsional, plus
`allowSelfApproval`. Langkah tidak valid mengembalikan `VALIDATION_FAILED`
dengan path yang gagal (misalnya `steps.0.mode`, `steps.1.roleCode`, kunci
langkah duplikat); penulisan valid mengaudit `WORKFLOW_DEFINITION_UPDATED`.
`GET /api/v1/workflows/[instanceId]` dapat dibaca peran ini melalui
`hris.workflow.config` atau `hris.audit.read` (404 untuk id tak dikenal). Peran
tidak dapat memulai, membatalkan, mendelegasikan, menutup paksa, atau
memutuskan tugas alur kerja karena tidak memiliki `hris.workflow.cancel`,
`hris.workflow.delegate`, `hris.workflow.force_close`, dan token
persetujuan/permintaan domain.

## Konfigurasi portal karier {#tenant-admin-hiring-portal}

`hris.hiring.portal.manage` menamai pengaturan portal karier. Pada build ini
permukaan layanannya adalah `GET/PATCH /api/v1/hiring/config`. `GET` butuh salah
satu dari `hris.hiring.vacancy.read`, `hris.hiring.config.manage`, atau
`hris.hiring.portal.manage` (dipegang). `PATCH` menerima `sources` dan
`defaultPipeline` opsional (butuh `hris.config.manage` atau
`hris.hiring.config.manage`, dipegang) serta `publicStageLabels` (butuh
`hris.hiring.portal.manage` atau `hris.config.manage`, dipegang), mengaudit
`CONFIG_UPDATED` pada area `HIRING`, dan menginvalidasi cache konfigurasi.

::: table {#tbl-ta-hiring-config caption="Default konfigurasi portal karier"}

| Bidang              | Nilai seed                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sources`           | `CAREER_PORTAL`, `REFERRAL`, `JOB_BOARD`, `SOCIAL`, `OTHER`                                                                                                               |
| `defaultPipeline`   | `APPLIED`, `SCREENING`, `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`                                                                                        |
| `publicStageLabels` | `applied: Diterima`, `screening: Sedang ditinjau`, `interview: Wawancara`, `offer: Penawaran`, `hired: Diterima kerja`, `rejected: Belum sesuai`, `withdrawn: Dibatalkan` |

:::

Validasi PATCH: `sources` kosong atau bukan array mengembalikan
`VALIDATION_FAILED` (`sources: must_not_be_empty`); pipeline yang kehilangan
`APPLIED` atau `HIRED`, kunci tahap duplikat, atau struktur tidak valid
mengembalikan `PIPELINE_CONFIG_INVALID` (`defaultPipeline:
requires_applied_and_hired`); objek kosong mengembalikan `VALIDATION_FAILED`
(`input: must_change_a_field`). Mutasi membutuhkan kunci idempotensi baru dan
menolak permintaan lintas origin.

## API organisasi, master, dan dokumen {#tenant-admin-org-apis}

::: table {#tbl-ta-org-apis caption="Aturan API organisasi, master, dan dokumen"}

| Permukaan                                    | Izin yang dipegang                            | Perilaku                                                                                                                                             |
| -------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/organization/tree`              | `hris.org.read`                               | Mengembalikan unit bertingkat untuk tenant `STC`; satu akar `Engineering` dengan anak                                                                |
| `POST /api/v1/organization/units`            | `hris.org.manage`                             | Membuat unit (`companyId`, `type`, `code`, `name`, `parentId` opsional); validasi kedalaman/siklus; audit `ORG_UNIT_CREATED`                         |
| `PATCH /api/v1/organization/units/[unitId]`  | `hris.org.manage`                             | Memperbarui atau mengarsipkan unit (`status: ARCHIVED`); audit `ORG_UNIT_UPDATED`                                                                    |
| `GET /api/v1/job-definitions?type=…`         | `hris.master.read`                            | Mendaftar nilai master per tipe; tipe: `JOB_FAMILY`, `ROLE_CATEGORY`, `LEVEL`, `GRADE`, `EMPLOYMENT_TYPE`, `EMPLOYMENT_STATUS`; tipe tak dikenal 422 |
| `POST /api/v1/job-definitions`               | `hris.master.manage`                          | Membuat nilai master (`type`, `code`, `name`, peringkat, induk, deskripsi, aktif)                                                                    |
| `PATCH /api/v1/job-definitions/[id]`         | `hris.master.manage`                          | Memperbarui bidang atau mengarsipkan lewat `action: "archive"` / `active: false`; `MASTER_IN_USE` memblokir arsip nilai yang dirujuk                 |
| `GET/POST /api/v1/documents`                 | `hris.document.read` / `hris.document.upload` | Mendaftar dokumen (0 pada seed) dan mendaftarkan dokumen plus berkas awal                                                                            |
| `GET /api/v1/documents/[id]`                 | `hris.document.read`                          | Membaca metadata dan versi dokumen                                                                                                                   |
| `POST /api/v1/documents/[id]/versions`       | `hris.document.upload`                        | Menambah versi; versi saat ini sebelumnya menjadi `SUPERSEDED`                                                                                       |
| `POST /api/v1/documents/[id]/archive`        | `hris.document.manage`                        | Mengarsipkan; menolak sudah terarsip, legal hold, atau rujukan berjalan (`CONFLICT_STATE`)                                                           |
| `POST /api/v1/documents/[id]/download-token` | `hris.document.read`                          | Menerbitkan token HMAC; `/api/v1/files/[token]` mengunduh tanpa sesi saat token valid                                                                |

:::

Unggahan menerima PDF, PNG, JPEG, DOCX, dan XLSX, membutuhkan kode jenis
dokumen, `entityType`, dan `entityId`, serta dibatasi `DOCUMENTS.max_upload_mb`
(10 MB pada seed). Dokumen terikat karyawan dipersempit ke karyawan di dalam
cakupan aktor; entitas non-karyawan tetap terikat tenant. Mutasi membutuhkan
kunci idempotensi; ketidakcocokan entitas dan tenant gagal tertutup.

## Pelaporan, notifikasi, dan efek samping audit {#tenant-admin-reporting-side}

API pelaporan mencerminkan empat definisi laporan yang terlihat. `GET
/api/v1/reports` mendaftarnya; `GET /api/v1/reports/[key]` menjalankan satu
laporan dengan filter yang didukung; `POST /api/v1/reports/[key]/export`
mengantrekan CSV/HTML dan mengaudit `EXPORT_REQUESTED`; format yang diizinkan
`CSV` dan `HTML` (`EXPORT_FORMAT_UNSUPPORTED` selain itu); definisi sensitif
(`performance.rating_distribution`, `audit.events`) juga membutuhkan
`hris.export`, yang dipegang peran. Penulisan tampilan tersimpan mengaudit
`REPORT_VIEW_CREATED`, `REPORT_VIEW_UPDATED`, dan `REPORT_VIEW_DELETED`.
Pekerjaan ekspor kedaluwarsa setelah jendela retensi
(`DOCUMENTS.export_retention_hours` = 24) dan unduhan gagal dengan
`EXPORT_EXPIRED` atau `EXPORT_NOT_READY`.
Notifikasi: peran dapat mendaftar pesan notifikasi sendiri (`GET
/api/v1/notifications`), menandai satu dibaca (`POST
/api/v1/notifications/[id]/read`), dan menandai semua dibaca (`POST
/api/v1/notifications/read-all`); ketiganya terikat sesi dan mutasi membutuhkan
kunci idempotensi. Peran tidak dapat mengubah templat atau mengirim notifikasi
(`hris.notification.template.manage` tidak dipegang). Seed bersih memiliki 0
pesan notifikasi tetapi 264 templat notifikasi seed (66 kode × 2 saluran × 2
locale); halaman notifikasi menampilkan keadaan kosong.
Audit: setiap penulisan administratif yang terjangkau diaudit. Kode yang dapat
Anda sebabkan dari layar dan API terjangkau:

::: table {#tbl-ta-audit-actions caption="Aksi audit yang dapat dijangkau Admin Tenant"}

| Area               | Aksi audit                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pengguna identitas | `IDENTITY_USER_CREATED`, `IDENTITY_USER_UPDATED`, `IDENTITY_USER_STATUS_CHANGED`                                                                                                   |
| Peran dan akses    | `IDENTITY_ROLE_ASSIGNED`, `IDENTITY_ROLE_REVOKED`, `IDENTITY_ROLE_CREATED`, `IDENTITY_ROLE_UPDATED`, `IDENTITY_ROLE_DELETED`, `IDENTITY_ACCESS_GRANTED`, `IDENTITY_ACCESS_UPDATED` |
| Organisasi/master  | `ORG_UNIT_CREATED`, `ORG_UNIT_UPDATED`, `MASTER_VALUE_UPDATED`                                                                                                                     |
| Konfigurasi        | `CONFIG_UPDATED` (konfigurasi dan pengaturan portal karier)                                                                                                                        |
| Konfigurasi alur   | `WORKFLOW_DEFINITION_UPDATED`                                                                                                                                                      |
| Pelaporan/ekspor   | `REPORT_VIEW_CREATED`, `REPORT_VIEW_UPDATED`, `REPORT_VIEW_DELETED`, `EXPORT_REQUESTED`, `EXPORT_COMPLETED`, `EXPORT_FAILED`, `EXPORT_EXPIRED`, `EXPORT_DOWNLOADED`                |
| Layanan mandiri    | `ATTENDANCE_CORRECTION_REQUESTED` (kirim koreksi); perubahan profil/kata sandi/2FA dikelola Better Auth                                                                            |

:::

## Kemampuan khusus layanan dan tanpa UI {#tenant-admin-service-only}

Beberapa token pada peran adalah perintah layanan atau pemanggil API meskipun
tidak ada layar admin khusus. Token ditegakkan oleh modul pemilik saat perintah
dipanggil.

::: table {#tbl-ta-service-only caption="Kemampuan khusus layanan dan permukaannya"}

| Kemampuan                         | Token                                    | Permukaan pada build ini                                                          |
| --------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------- |
| Entri konfigurasi                 | `hris.config.manage`                     | `GET/POST /api/v1/config`; tanpa layar                                            |
| Definisi dan pembacaan alur kerja | `hris.workflow.config`                   | `GET/POST /api/v1/workflow-definitions`, `GET /api/v1/workflows/[id]`             |
| Pengaturan portal karier          | `hris.hiring.portal.manage`              | `GET/PATCH /api/v1/hiring/config` (`publicStageLabels`)                           |
| Baca/unggah/kelola dokumen        | `hris.document.read/upload/manage`       | `/api/v1/documents/**`, `/api/v1/files/[token]`; tanpa layar khusus               |
| Relink IdentityLink               | `hris.identity.link.manage`              | Perintah layanan; baris IdentityLink dibuat bersama pengguna; tanpa layar/rute    |
| Pengelolaan katalog laporan       | `hris.report.catalog.manage`             | Tampilan tersimpan dibagikan dan visibilitas tampilan dibagikan                   |
| Ekspor sensitif                   | `hris.export`                            | Dialog ekspor untuk definisi laporan sensitif                                     |
| Penomoran kode karyawan           | `hris.numbering.configure`               | Layanan penomoran membaca templat seed (`STC-00013` berikutnya); tanpa layar/rute |
| API organisasi/master             | `hris.org.*`, `hris.master.*`            | Tab UI dan `/api/v1/organization/**`, `/api/v1/job-definitions`                   |
| Pembacaan audit                   | `hris.audit.read`                        | `/admin/audit`, laporan `audit.events`, visibilitas pekerjaan ekspor              |
| Lihat/ekspor laporan              | `hris.report.view`, `hris.report.export` | `/reports`, `/reports/[key]`, `/exports`, API pelaporan                           |

:::

::: table {#tbl-ta-no-ui caption="Permukaan khusus API dan khusus seed"}

| Permukaan                       | Cara mengubahnya                                              | Guard                                                        |
| ------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| Entri konfigurasi               | `GET/POST /api/v1/config` + `Idempotency-Key`                 | `hris.config.manage`                                         |
| Definisi alur kerja             | `GET/POST /api/v1/workflow-definitions`                       | `hris.workflow.config`                                       |
| Konfigurasi portal karier       | `GET/PATCH /api/v1/hiring/config`                             | `hris.hiring.portal.manage` + `hris.config.manage`           |
| Unit organisasi                 | UI `/organization` atau `/api/v1/organization/units`          | `hris.org.manage`                                            |
| Nilai master                    | UI `/organization?tab=masters` atau `/api/v1/job-definitions` | `hris.master.manage`                                         |
| Dokumen                         | `/api/v1/documents/**` dan `/api/v1/files/[token]`            | `hris.document.read/upload/manage`                           |
| Tenant dan perusahaan           | Hanya seed; tanpa layar atau API CRUD                         | —                                                            |
| Templat kode karyawan           | Hanya seed; layanan penomoran membacanya; tanpa rute API      | `hris.numbering.configure`                                   |
| Templat notifikasi              | Tidak dapat dikelola peran ini; milik layanan                 | `hris.notification.template.manage` (tidak dipegang)         |
| Delegasi/batal/tutup paksa alur | Tidak terjangkau; token tidak dipegang                        | `hris.workflow.delegate/cancel/force_close` (tidak dipegang) |

:::
