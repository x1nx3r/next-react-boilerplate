# Kemampuan platform dan batasnya {#platform-admin-platform}

Bab ini mendokumentasikan layanan platform yang dimiliki Admin Platform yang belum masing-masing memiliki layar khusus pada build ini: tenancy, mesin konfigurasi, definisi alur kerja, penomoran, dan kemampuan identitas khusus layanan lainnya.

## Model tenant dan grup {#platform-admin-tenancy}

Seed membuat satu grup, tiga tenant, dan satu perusahaan per tenant. Setiap tabel domain membawa `tenantId`; tabel entitas legal juga membawa `companyId`. Pengguna milik satu tenant asal; baris `AccessScope` eksplisit memberi perusahaan tambahan, dan cakupan `GROUP` dapat melintasi perusahaan grup sambil tetap mengikat beberapa pembacaan ke tenant asal.

::: table {#tbl-pa-tenancy caption="Hierarki tenancy hasil seed"}

| Tingkat       | Nilai hasil seed        | Catatan                                                                                |
| ------------- | ----------------------- | -------------------------------------------------------------------------------------- |
| Grup          | `STC-GROUP` — STC Group | Batas teratas; cakupan `GROUP` menyelesaikan perusahaannya                             |
| Tenant        | `STC`, `TCN`, `TCL`     | Batas isolasi komersial dan kebijakan                                                  |
| Perusahaan    | `STC`, `TCN`, `TCL`     | Pemberi kerja legal; satu per tenant pada seed, zona waktu Asia/Jakarta, mata uang IDR |
| Akun platform | `platform@example.com`  | Tenant asal `STC`; cakupan `GROUP`; tipe akun `PLATFORM_ADMIN`                         |

:::

::: callout {type="warning" title="Tidak ada layar CRUD tenant atau perusahaan"}
Build ini tidak punya layar atau rute `/api/v1` untuk membuat, mengganti nama, atau mengarsipkan tenant dan perusahaan. Keduanya berasal dari seed dan muncul di pemilih perusahaan untuk pengguna, cakupan akses, dan unit organisasi. Mengubahnya adalah operasi basis data/layanan di luar panduan peran ini.
:::

## Mesin konfigurasi {#platform-admin-config}

`ConfigEntry` menyimpan `tenantId`, `companyId` opsional, `area`, `key`, `value` JSON, `effectiveFrom`, `createdBy`, dan `reason` opsional. Pembacaan mengembalikan entri terbaru dengan `effectiveFrom <= now`, menyelesaikan penimpaan perusahaan → entri tenant → default kode. Penulisan menyisipkan baris baru (riwayat disimpan), mencatat audit `CONFIG_UPDATED`, dan menginvalidasi cache. `GET` dan `POST /api/v1/config` memerlukan `hris.config.manage`; mutasi juga memerlukan kunci idempotensi.

```json
POST /api/v1/config
Idempotency-Key: <kunci baru>
{
  "area": "PAYROLL",
  "key": "payment_enabled",
  "value": true,
  "companyId": "<opsional id perusahaan>",
  "effectiveFrom": "2026-01-01T00:00:00.000Z",
  "reason": "Aktifkan pencatatan pembayaran untuk STC"
}
```

::: table {#tbl-pa-config-1 caption="Kunci konfigurasi hasil seed (1 dari 2)"}

| Area           | Kunci                        | Default seed                                                 |
| -------------- | ---------------------------- | ------------------------------------------------------------ |
| `ORGANIZATION` | `max_org_depth`              | `5`                                                          |
| `EMPLOYMENT`   | `probation_default_days`     | `90`                                                         |
| `EMPLOYMENT`   | `contract_alert_window`      | `{ "amount": 30, "unit": "DAYS" }`                           |
| `EMPLOYMENT`   | `working_week`               | `[1,2,3,4,5]`                                                |
| `EMPLOYMENT`   | `self_service_fields`        | `["phone","address","emergencyContact","education","photo"]` |
| `EMPLOYMENT`   | `onboarding_gate_activation` | `false`                                                      |
| `ATTENDANCE`   | `late_tolerance_minutes`     | `0` (per shift if set)                                       |
| `ATTENDANCE`   | `photo_required`             | `true`                                                       |
| `ATTENDANCE`   | `geofence_radius_m`          | `150`                                                        |
| `ATTENDANCE`   | `correction_window_days`     | `7`                                                          |
| `ATTENDANCE`   | `wfh_enabled`                | `true`                                                       |
| `ATTENDANCE`   | `wfh_monthly_quota_days`     | `4`                                                          |
| `ATTENDANCE`   | `holidays`                   | `[]` (`YYYY-MM-DD` per company)                              |
| `ATTENDANCE`   | `offline_enabled`            | `false`                                                      |
| `LEAVE`        | `approval_tiers`             | `["MANAGER","HRD"]`                                          |
| `LEAVE`        | `carry_forward_default_pct`  | `50`                                                         |
| `LEAVE`        | `carry_forward_expiry`       | `03-31`                                                      |
| `LEAVE`        | `allow_backdated`            | `true`                                                       |

:::

::: table {#tbl-pa-config-2 caption="Kunci konfigurasi hasil seed (2 dari 2)"}

| Area           | Kunci                     | Default seed                                                                     |
| -------------- | ------------------------- | -------------------------------------------------------------------------------- |
| `PAYROLL`      | `proration_method`        | `WORKING_DAYS`                                                                   |
| `PAYROLL`      | `tax_method`              | `TER_MONTHLY`                                                                    |
| `PAYROLL`      | `ptkp_table`              | seeded TK/0..K/3 statuses                                                        |
| `PAYROLL`      | `ter_table`               | seeded effective-rate brackets                                                   |
| `PAYROLL`      | `bpjs_rates`              | Kesehatan 1%/4% cap 12,000,000; JHT 2%/3.7%; JP 1%/2% cap 10,000,000             |
| `PAYROLL`      | `payslip_password_policy` | `LAST4_NIK`                                                                      |
| `PAYROLL`      | `payment_enabled`         | `false` (no bank file generation in v1)                                          |
| `HIRING`       | `sources`                 | `["CAREER_PORTAL","REFERRAL","JOB_BOARD","SOCIAL","OTHER"]`                      |
| `HIRING`       | `default_pipeline`        | `["APPLIED","SCREENING","INTERVIEW","ASSESSMENT","USER_REVIEW","OFFER","HIRED"]` |
| `HIRING`       | `offer_expiry_days`       | `7`                                                                              |
| `PERFORMANCE`  | `rating_scale`            | `5`                                                                              |
| `PERFORMANCE`  | `default_weights`         | `{ "kpi": 70, "competency": 30 }`                                                |
| `PERFORMANCE`  | `calibration_enabled`     | `false`                                                                          |
| `PERFORMANCE`  | `enable_360`              | `false`                                                                          |
| `NOTIFICATION` | `email_enabled`           | `false` (email stored `SKIPPED` when false)                                      |
| `DOCUMENTS`    | `max_upload_mb`           | `10`                                                                             |
| `DOCUMENTS`    | `export_retention_hours`  | `24`                                                                             |

:::

Kesalahan konfigurasi: `area` atau `key` hilang, nama area tidak valid, atau `value` hilang mengembalikan `VALIDATION_FAILED` dengan peta field; membaca kunci tidak dikenal mengembalikan `NOT_FOUND` (`Unknown configuration key AREA.KEY.`); sesi penyamaran hanya baca tidak dapat menulis (`CONFIG_UPDATED` adalah aksi audit saat berhasil). API menerima `companyId` opsional; perusahaan tidak valid ditolak pemeriksaan cakupan.

## Definisi dan delegasi alur kerja {#platform-admin-workflow-config}

Baris `WorkflowDefinition` bercakupan tenant, dikunci oleh `type` dan `version`, dengan `config` JSON dan flag `active`. `POST /api/v1/workflow-definitions` memvalidasi konfigurasi, menonaktifkan baris aktif sebelumnya untuk tipe tersebut, menyisipkan `version + 1` sebagai aktif, dan mencatat audit `WORKFLOW_DEFINITION_UPDATED`. Endpoint memerlukan `hris.workflow.config`. Definisi aktif juga dapat dibatasi ke satu perusahaan dengan `config.scopeCompanyId`; definisi bercakupan perusahaan menang atas definisi generik untuk perusahaan itu.

```json
{
  "type": "LEAVE_REQUEST",
  "config": {
    "steps": [
      {
        "key": "manager",
        "mode": "SEQUENTIAL",
        "approverSource": "MANAGER",
        "slaHours": 48
      },
      {
        "key": "hrd",
        "mode": "SEQUENTIAL",
        "approverSource": "ROLE",
        "roleCode": "HRIS-ROLE-003",
        "slaHours": 72,
        "escalateAfterHours": 96
      }
    ],
    "allowSelfApproval": false
  }
}
```

::: table {#tbl-pa-wf-fields caption="Kolom konfigurasi definisi alur kerja"}

| Kolom                                       | Nilai yang diizinkan                   | Arti                                                                                |
| ------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------- |
| `steps`                                     | array objek langkah                    | Langkah persetujuan berurutan; array kosong tidak dapat merutekan                   |
| `step.key`                                  | string tidak kosong, unik dalam config | Pengenal langkah yang tampil di tugas dan linimasa                                  |
| `step.mode`                                 | `SEQUENTIAL` or `PARALLEL`             | Satu tugas aktif per langkah, atau satu per penerima dengan semua persetujuan wajib |
| `step.approverSource`                       | `MANAGER`, `ROLE` or `USER`            | Selesaikan manajer utama pemohon, pemegang peran, atau id pengguna tertentu         |
| `step.roleCode`                             | wajib saat sumber `ROLE`               | Kode peran yang pemegang aktifnya dalam cakupan dapat menyetujui                    |
| `step.userId`                               | wajib saat sumber `USER`               | Pengguna tertentu yang ditugaskan ke langkah                                        |
| `step.assigneeStrategy`                     | `ANY` (default)                        | Pool strategy for role steps (only `ANY` is accepted)                               |
| `step.slaHours` / `step.escalateAfterHours` | angka positif                          | Jendela jatuh tempo dan ambang eskalasi yang diproses `workflow.sla`                |
| `step.escalationRoleCode`                   | kode peran opsional                    | Peran yang menerima tugas eskalasi                                                  |
| `allowSelfApproval`                         | boolean, default `false`               | Apakah pemohon boleh memutuskan langkahnya sendiri                                  |
| `scopeCompanyId`                            | id perusahaan opsional                 | Membatasi definisi ini ke satu perusahaan di tenant                                 |

:::

::: table {#tbl-pa-wf-states caption="Status instans alur kerja"}

| Status    | Arti                                                           |
| --------- | -------------------------------------------------------------- |
| DRAFT     | Dibuat tetapi belum diajukan                                   |
| SUBMITTED | Diajukan; langkah pertama dibuat                               |
| IN_REVIEW | Menunggu tugas persetujuan aktif                               |
| APPROVED  | Semua persetujuan wajib diperoleh; penanganan selesai berjalan |
| COMPLETED | Penanganan selesai telah berjalan                              |
| REJECTED  | Ditolak penyetuju                                              |
| RETURNED  | Dikembalikan ke pengaju untuk diajukan ulang                   |
| CANCELLED | Dibatalkan pemohon atau admin berwenang                        |

:::

::: table {#tbl-pa-wf-seeded caption="Definisi alur kerja hasil seed per tenant"}

| Tipe                  | Langkah hasil seed                                         | Catatan                     |
| --------------------- | ---------------------------------------------------------- | --------------------------- |
| LEAVE_REQUEST         | `manager` (MANAGER, 48j) → `hrd` (ROLE HRIS-ROLE-003, 72j) | Satu versi aktif per tenant |
| ATTENDANCE_CORRECTION | `manager` (MANAGER, 48j) → `hrd` (ROLE HRIS-ROLE-003, 72j) | Satu versi aktif per tenant |
| EMPLOYMENT_EVENT      | `hrd` (ROLE HRIS-ROLE-003, 72j)                            | `allowSelfApproval: false`  |
| PAYROLL_ADJUSTMENT    | `payroll_owner` (ROLE HRIS-ROLE-004, 48j) → `finance`      | Perutean peran dua langkah  |
| DEVELOPMENT_PLAN      | `manager` (MANAGER, 48j) → `hrd` (ROLE HRIS-ROLE-003, 72j) | Satu versi aktif per tenant |

:::

Delegasi: `POST /api/v1/delegations` membuat delegasi untuk penerima dan jendela (`delegateUserId`, `startsAt`, `endsAt`, `reason`) dengan `hris.workflow.delegate`; `DELETE /api/v1/delegations/[id]` mengakhirinya. Tugas aktif dapat diputuskan oleh penerimanya atau delegasi aktif. Kesalahan: `DELEGATION_CONFLICT` untuk jendela tumpang tindih, `WORKFLOW_TYPE_UNDEFINED` bila tidak ada definisi aktif untuk tipe tersebut, `VALIDATION_FAILED` beserta path konfigurasi yang gagal (`steps.0.mode`, `steps.1.roleCode`, kunci `steps` duplikat, dan seterusnya), `COMMENT_REQUIRED` untuk tolak/kembalikan tanpa komentar, dan `SELF_APPROVAL_FORBIDDEN` saat persetujuan sendiri dinonaktifkan.

## Penomoran karyawan {#platform-admin-numbering}

`EmployeeCodeTemplate` aktif untuk sebuah tenant mendefinisikan `prefix`, `sequence_length`, `year_flag`, `reset_policy` (`NEVER` atau `YEARLY`), dan `next_sequence`. `nextEmployeeCode(tx, tenantId)` memilih templat aktif tertua, menghitung kunci penghitung per tahun untuk templat `YEARLY` pada zona waktu tenant, menaikkan `NumberSequence` dengan kunci baris `UPDATE … RETURNING`, lalu memformat `prefix + urutan berpadding nol + -tahun opsional`. Templat STC hasil seed memakai prefix `STC-`, panjang 5, dan urutan berikutnya 5, menghasilkan `STC-00005` untuk karyawan berikutnya. Kode tidak berubah setelah ditetapkan dan tidak pernah dipakai ulang; tabrakan dicoba ulang sekali lalu gagal `EMPLOYEE_CODE_CONFLICT`; templat aktif hilang gagal `EMPLOYEE_CODE_TEMPLATE_MISSING`. Peran memegang `hris.numbering.configure`, tetapi build ini tidak menyediakan layar atau rute HTTP konfigurasi templat.

::: table {#tbl-pa-numbering caption="Templat kode karyawan hasil seed"}

| Kolom                             | Nilai seed  |
| --------------------------------- | ----------- |
| Tenant                            | `STC`       |
| `prefix`                          | `STC-`      |
| `sequence_length`                 | `5`         |
| `year_flag`                       | `false`     |
| `reset_policy`                    | `NEVER`     |
| `next_sequence`                   | `5`         |
| `active`                          | `true`      |
| Kode berikutnya yang dialokasikan | `STC-00005` |

:::

## Kemampuan identitas khusus layanan {#platform-admin-identity-admin}

Beberapa token identitas dan platform ada pada peran untuk perintah layanan dan pemanggil API meskipun build ini tidak punya layar khusus untuknya. Token tetap bagian dari kumpulan izin peran dan ditegakkan modul pemilik saat perintah dipanggil.

::: table {#tbl-pa-service-only caption="Kemampuan khusus layanan dan permukaannya"}

| Kemampuan                                 | Token                                       | Permukaan pada build ini                                        |
| ----------------------------------------- | ------------------------------------------- | --------------------------------------------------------------- |
| Mulai/hentikan penyamaran                 | `hris.identity.impersonate`                 | Aksi baris Pengguna dan kartu sesi aktif                        |
| Reset MFA administratif                   | `hris.identity.mfa.admin`                   | Perintah layanan; tanpa layar                                   |
| Tautkan ulang IdentityLink                | `hris.identity.link.manage`                 | Perintah layanan; tanpa layar                                   |
| Ubah templat notifikasi                   | `hris.notification.template.manage`         | Layanan notifikasi; templat seed; tanpa layar                   |
| Baca/unggah/arsip dokumen                 | `hris.document.read/upload/manage`          | Layanan dokumen dipakai modul karyawan; tanpa rute khusus       |
| Impor/ekspor massal                       | `hris.bulk.import/export`                   | Layanan dan pekerjaan impor/ekspor karyawan; tanpa layar khusus |
| Konfigurasi penomoran                     | `hris.numbering.configure`                  | Layanan penomoran; templat dari seed; tanpa layar atau rute     |
| Entri konfigurasi                         | `hris.config.manage`                        | `/api/v1/config`                                                |
| Definisi alur kerja                       | `hris.workflow.config`                      | `/api/v1/workflow-definitions` dan pembacaan alur kerja         |
| Batal / tutup paksa / delegasi alur kerja | `hris.workflow.cancel/force_close/delegate` | Rute dan perintah layanan alur kerja                            |

:::

## Permukaan hanya API dan tanpa UI {#platform-admin-api-only}

Tabel di bawah adalah ringkasan resmi tentang apa yang dapat diubah Admin Platform di luar layar web. Apa pun yang tidak tercantum sebagai layar di [Halaman yang dapat dijangkau](#platform-admin-pages-table) hanya API (konfigurasi, definisi alur kerja, delegasi) atau hanya seed (tenant, perusahaan, templat penomoran).

::: table {#tbl-pa-no-ui caption="Permukaan hanya API dan hanya seed"}

| Permukaan                        | Cara mengubahnya                                         | Penjaga                             |
| -------------------------------- | -------------------------------------------------------- | ----------------------------------- |
| Entri konfigurasi                | `GET/POST /api/v1/config` + `Idempotency-Key`            | `hris.config.manage`                |
| Definisi alur kerja              | `GET/POST /api/v1/workflow-definitions`                  | `hris.workflow.config`              |
| Instans dan keputusan alur kerja | `/api/v1/workflows/**` or **Approvals** screen           | task/actor gate                     |
| Delegasi                         | `POST/DELETE /api/v1/delegations`                        | `hris.workflow.delegate`            |
| Tenant dan perusahaan            | Hanya seed; tanpa layar atau API CRUD                    | —                                   |
| Templat kode karyawan            | Hanya seed; layanan penomoran membacanya; tanpa rute API | `hris.numbering.configure`          |
| Templat notifikasi               | Dari seed dan dikelola layanan notifikasi; tanpa layar   | `hris.notification.template.manage` |

:::
