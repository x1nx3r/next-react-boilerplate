# Sekilas peran Kepala HR {#hr-head-overview}

Akun **Kepala HR** di STC HRIS adalah akun operasional SDM bercakupan perusahaan yang menggabungkan peran sistem **Admin HR** penuh (`HRIS-ROLE-003`, nama hasil seed `HRD / HR Admin`) dengan peran khusus tenant **Leave HR Head** (`LEAVE_HR_HEAD`). Akun ini menjalankan seluruh cakupan Admin HR di cakupan `COMPANY` hasil seed dan sekaligus dapat dituju oleh tingkat persetujuan cuti `HR_HEAD` pada mesin alur kerja. Karena peran sistem utamanya adalah `HRIS-ROLE-003`, lencana peran pada kerangka aplikasi dan dasbor bertuliskan **`HRD / HR Admin`** meskipun pengguna yang masuk adalah **Kepala HR** (`hr.head@example.com`).

## Fakta peran dan akun demo {#hr-head-facts}

::: table {#hr-head-role-facts caption="Identitas Kepala HR, akun demo, dan cakupan bawaan"}

| Fakta                     | Nilai                                                               |
| ------------------------- | ------------------------------------------------------------------- |
| Kode peran sistem         | `HRIS-ROLE-003` (`HRD / HR Admin`, peran sistem, cakupan `COMPANY`) |
| Kode peran tenant         | `LEAVE_HR_HEAD` (`Leave HR Head`, peran khusus bercakupan tenant)   |
| Gabungan penugasan peran  | `HRIS-ROLE-003` + `LEAVE_HR_HEAD`                                   |
| Akun demo                 | `hr.head@example.com`                                               |
| Kata sandi demo           | `password`                                                          |
| Tipe akun                 | `HRD`                                                               |
| Cakupan akses bawaan      | `COMPANY`                                                           |
| Kode karyawan hasil seed  | `STC-00012`                                                         |
| Jabatan hasil seed        | `HR Head`                                                           |
| Lencana peran di UI       | `HRD / HR Admin` (label peran sistem utama)                         |
| Token izin yang diberikan | 55 token unik (lihat [matriks izin](#hr-head-permission-matrix))    |

:::

Masuk dengan `hr.head@example.com` dan kata sandi demo bersama `password`. Akun tertaut ke data karyawan hasil seed untuk **HR Head** (`Employee code STC-00012`; jabatan `HR Head`), sehingga layanan mandiri seperti **Profil saya**, **Kehadiran saya**, dan **Cuti saya** menampilkan data karyawan nyata. Cakupan aksesnya `COMPANY`: catatan di perusahaan STC terlihat; catatan dari perusahaan atau tenant lain menghasilkan `/403` atau tidak ditemukan.

::: callout {type="note" title="Dua penugasan peran, satu himpunan izin efektif"}

`LEAVE_HR_HEAD` hanya berisi satu izin, `hris.leave.approve`. Peran sistem `HRIS-ROLE-003` sudah berisi `hris.leave.approve` ditambah 54 token lain (total 55 token unik). Sesi menyelesaikan izin sebagai gabungan semua penugasan peran yang efektif, sehingga himpunan izin efektif Kepala HR persis sama dengan himpunan 55 token Admin HR — peran tenant menambah kelayakan pada pencarian penyetuju alur kerja `LEAVE_HR_HEAD`, bukan token tambahan.

:::

## Cakupan panduan ini {#hr-head-what-it-covers}

Panduan ini disusun di sekitar layar dan tindakan yang dapat dijangkau dengan `HRIS-ROLE-003` + `LEAVE_HR_HEAD` pada versi dasar `W9.0`:

- [Sekilas peran](#hr-head-overview) — tanggung jawab, gabungan penugasan peran, cakupan, dan batasan.
- [Referensi layar dan field](#hr-head-screens) — perilaku field demi field setiap layar dan dialog yang dapat dijangkau.
- [Halaman, tindakan, dan matriks izin](#hr-head-pages-and-actions) — peta navigasi, matriks cakupan, server action, kemampuan khusus API, dan celah.
- [Alur kerja dan serah terima lintas modul](#hr-head-workflows) — tugas harian langkah demi langkah, cakupan persetujuan cuti, delegasi, notifikasi, dan audit.
- [Pemecahan masalah, validasi, dan galat](#hr-head-troubleshooting) — kode galat, remediasi, keadaan kosong, 403, dan FAQ.
- [Glosarium peran](#hr-head-glossary) dan [indeks](#hr-head-index).

Bab bersama membahas hal umum: [Cara menggunakan panduan ini](#how-to-use), [Masuk ke aplikasi](#login), [Navigasi dan model izin](#navigation-and-permissions), [Kesalahan umum](#common-errors), [Konvensi tangkapan layar dan anotasi](#screenshot-conventions), dan [glosarium bersama](#glossary).

## Kepala HR versus Admin HR {#hr-head-vs-hr-admin}

::: table {#hr-head-vs-hr-admin-table caption="Perbandingan akun Kepala HR dan Admin HR hasil seed"}

| Aspek                         | Kepala HR (`hr.head@example.com`)                                     | Admin HR (`hrd@example.com`)               |
| ----------------------------- | --------------------------------------------------------------------- | ------------------------------------------ |
| Peran sistem                  | `HRIS-ROLE-003` (`HRD / HR Admin`)                                    | `HRIS-ROLE-003` (`HRD / HR Admin`)         |
| Peran tenant tambahan         | `LEAVE_HR_HEAD` (`Leave HR Head`, tenant STC)                         | Tidak ada                                  |
| Token izin efektif            | 55 unik (`hris.leave.approve` ada di kedua peran)                     | 55 unik                                    |
| Lencana peran dan dasbor      | `HRD / HR Admin` (label utama); nama pengguna `HR Head`               | `HRD / HR Admin`; nama pengguna `HR Admin` |
| Karyawan / jabatan hasil seed | `STC-00012` / `HR Head`                                               | `STC-00003` / `HR Generalist`              |
| Halaman / action terjangkau   | 36 halaman cakupan, 48 action cakupan (sama dengan Admin HR)          | 36 halaman cakupan, 48 action cakupan      |
| Tingkat persetujuan cuti      | Menyelesaikan `hrd` (`HRIS-ROLE-003`) dan `hr_head` (`LEAVE_HR_HEAD`) | Hanya `hrd` (`HRIS-ROLE-003`)              |
| Keputusan koreksi kehadiran   | Diizinkan (`hris.attendance.correction.approve` + `.admin`)           | Diizinkan (dua token yang sama)            |

:::

::: callout {type="warning" title="Kepala HR hasil seed bukan akun khusus persetujuan"}

Peran tenant `LEAVE_HR_HEAD` dideskripsikan di registri sebagai peran penyetuju cuti, tetapi akun `hr.head@example.com` hasil seed juga memegang peran sistem `HRIS-ROLE-003` penuh. Pada basis data hasil seed yang segar, Kepala HR karena itu **dapat** memutuskan koreksi kehadiran (`hris.attendance.correction.approve`, `/corrections/[correctionId]/decision`, persetujuan), membuat dan menerapkan koreksi massal (`hris.attendance.correction.admin`, `/corrections/bulk`), serta mengelola people, organisasi, kehadiran, kebijakan cuti, kinerja, dan laporan persis seperti Admin HR. Hanya pengguna yang disiapkan terpisah dengan satu-satunya peran `LEAVE_HR_HEAD` yang akan memegang `hris.leave.approve` saja (1 token) dan tidak memiliki token koreksi kehadiran, baca cuti, dan HR lainnya; itu **bukan** akun demo Kepala HR hasil seed. Lihat [LEAVE_HR_HEAD dan cakupan persetujuan cuti](#hr-head-leave-scope) untuk cara tingkat tersebut diselesaikan.

:::

## Peran Leave HR Head dan cakupan persetujuan cuti {#hr-head-leave-scope}

Rantai persetujuan cuti dibangun dari konfigurasi tenant `LEAVE.approval_tiers` (`src/lib/attendance/leave-request-policy.ts`). Nilai tingkat yang diizinkan adalah `MANAGER`, `HRD`, dan `HR_HEAD`; bawaan hasil seed adalah `["MANAGER", "HRD"]` (juga ditanam ke definisi alur kerja `LEAVE_REQUEST` aktif sebagai langkah berurutan `manager` dan `hrd` dengan `allowSelfApproval: false`).

::: table {#hr-head-leave-tiers-table caption="Pemetaan tingkat persetujuan cuti dan kelayakan Kepala HR"}

| Nilai konfigurasi | Kunci langkah | Sumber penyetuju                                                                                | SLA / eskalasi          | Kelayakan Kepala HR                                       |
| ----------------- | ------------- | ----------------------------------------------------------------------------------------------- | ----------------------- | --------------------------------------------------------- |
| `MANAGER`         | `manager`     | Atasan langsung utama pemohon (penugasan pelaporan, diselesaikan ke pengguna tenant aktif)      | 48 jam                  | Hanya jika Kepala HR adalah atasan utama pemohon          |
| `HRD`             | `hrd`         | `ROLE` → `HRIS-ROLE-003` (pengguna tenant aktif dengan penugasan efektif di perusahaan instans) | 72 jam, eskalasi 96 jam | Ya — Kepala HR memegang `HRIS-ROLE-003` di perusahaan STC |
| `HR_HEAD`         | `hr_head`     | `ROLE` → `LEAVE_HR_HEAD` (pengguna tenant aktif dengan penugasan peran tenant efektif)          | 72 jam                  | Ya — Kepala HR adalah pemegang `LEAVE_HR_HEAD` hasil seed |

:::

- Langkah berjalan berurutan sesuai urutan konfigurasi. Daftar `approval_tiers` kosong menghasilkan nol langkah dan mesin alur kerja menyetujui otomatis seketika; nilai tingkat yang tidak dikenal menggagalkan penyiapan pengajuan/penelusuran cuti dengan `approval_tiers_invalid`.
- Mengubah `LEAVE.approval_tiers` memerlukan `hris.config.manage` (`POST /api/v1/config`, area `LEAVE`, kunci `approval_tiers`). Kepala HR tidak memegang `hris.config.manage`; Admin Tenant (`HRIS-ROLE-002`) atau Admin Platform (`HRIS-ROLE-001`) yang mengonfigurasinya. Pada pengajuan cuti berikutnya definisi `LEAVE_REQUEST` aktif disinkronkan dan diaudit sebagai `WORKFLOW_DEFINITION_UPDATED` dengan alasan `leave_approval_tiers_sync`.
- Pengajuan cuti dibuat oleh pemohon (bukan oleh Kepala HR: `hris.leave.request` **tidak** dipegang). Kepala HR dapat membaca saldo dan pengajuan (`hris.leave.read`), memutuskan tugas cuti yang ditugaskan (`hris.leave.approve`), menimpa/membatalkan dengan alasan (`hris.leave.override`), dan mengelola jenis cuti serta penyesuaian saldo melalui API (`hris.leave.policy.manage`, `hris.leave.balance.adjust`).
- Pencarian penyetuju mengecualikan pemohon saat `allowSelfApproval` false; mesin alur kerja menolak upaya persetujuan diri dengan `SELF_APPROVAL_FORBIDDEN`. Kepala HR hasil seed karena itu dapat menyetujui cuti rekan kerja tetapi tidak cutinya sendiri.
- Di `/approvals` dan `/approvals/[id]` langkah saat ini berlabel **Manager**, **HRD**, atau **HR Head**; Kepala HR melihat tugas cuti yang ditugaskan langsung ke ID pengguna mereka atau melalui delegasi aktif, dan tugas koreksi dengan cara yang sama. Daftar `/approvals` hanya merender tipe alur kerja `LEAVE_REQUEST` dan `ATTENDANCE_CORRECTION` meskipun daftar izin navigasi persetujuan juga memuat token persetujuan rencana pengembangan dan run payroll.

## Delegasi persetujuan dan cakupannya {#hr-head-approval-delegation}

- **Bertindak sebagai delegasi (diizinkan).** Kepala HR tidak memegang `hris.workflow.delegate`, sehingga tidak dapat membuat atau mengakhiri delegasi (`POST/DELETE /api/v1/delegations*` menghasilkan `FORBIDDEN_SCOPE`/`/403`). Penyetuju lain yang memegang izin delegasi dapat membuat delegasi aktif kepada pengguna Kepala HR. Selama jendela delegasi aktif (`startsAt <= now < endsAt`) dan `active = true`, tugas milik pemberi delegasi muncul di daftar tertunda `/approvals` Kepala HR, halaman detail terlihat melalui `getWorkflowInstance`, dan keputusan dicatat dengan `delegatedFromUserId` pada metadata action persetujuan. Jika lebih dari satu tugas tertunda terdelegasi cocok tanpa penugasan tugas langsung, keputusan cuti gagal dengan `CONFLICT_STATE` (`taskId: "ambiguous"`); penugasan tugas langsung diutamakan.
- **Visibilitas alur kerja.** `getWorkflowInstance` mengizinkan pemohon, pemegang tugas yang ditugaskan atau delegasi aktif, serta aktor yang memegang `hris.workflow.config` atau `hris.audit.read`. Kepala HR memegang keduanya, sehingga Kepala HR yang mengetahui ID instans alur kerja dapat membaca detailnya di tenant yang sama; formulir keputusan tetap memerlukan tugas tertunda yang ditugaskan kepada Kepala HR (langsung atau lewat delegasi) ditambah token persetujuan yang sesuai.
- **Audit delegasi.** Membuat dan mengakhiri delegasi menulis event audit `WORKFLOW_DELEGATION_CREATED` dan `WORKFLOW_DELEGATION_ENDED`; panggilan itu dibuat oleh pemberi delegasi (atau aktor dengan `hris.workflow.delegate`), bukan oleh Kepala HR. `findActiveDelegation` memerlukan tenant, pemberi delegasi, delegasi, dan jendela waktu aktif yang tepat.
- **Batas cakupan.** Basis data hasil seed tidak memiliki instans alur kerja, pengajuan cuti, atau koreksi kehadiran, sehingga `/approvals` kosong sampai pemohon mengajukan permintaan atau manajer/HRD memutuskannya. Kepala HR tidak dapat membuat pengajuan cuti untuk mengisi data (`hris.leave.request` tidak ada); gunakan pengguna dengan `hris.leave.request` (misalnya `employee@example.com`) atau API cuti, atau ajukan koreksi kehadiran dari `/me/attendance/corrections` atau `/attendance/corrections`.

## Yang dapat dilakukan Kepala HR {#hr-head-can-do}

::: table {#hr-head-capabilities caption="Kemampuan Kepala HR per modul"}

| Modul        | Kemampuan yang dapat dijangkau                                                                                      | Izin utama                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Beranda      | Fallback dasbor pribadi dengan profil, peran, status, dan ringkasan keamanan                                        | pengguna terautentikasi                                                                                                                                            |
| People       | Pencarian direktori, profil karyawan, edit, peristiwa linimasa, dokumen, dan onboarding                             | `hris.employee.read`, `hris.employee.create`, `hris.employee.update`, `hris.timeline.read`, `hris.document.*`, `hris.onboarding.*`, `hris.event.create`            |
| Organisasi   | Pohon organisasi, posisi, dan data master dengan buat/edit/arsip                                                    | `hris.org.*`, `hris.position.*`, `hris.master.*`, `hris.assignment.manage`                                                                                         |
| Kehadiran    | Situs, shift, jadwal, hari terhitung, pengecualian, koreksi, koreksi massal, dan keputusan                          | `hris.attendance.read`, `hris.attendance.site.manage`, `hris.attendance.schedule.manage`, `hris.attendance.correction.admin`, `hris.attendance.correction.approve` |
| Cuti         | Baca saldo dan pengajuan; setujui, kembalikan, tolak, timpa, dan batalkan; administrasi kebijakan dan saldo via API | `hris.leave.read`, `hris.leave.approve`, `hris.leave.override`, `hris.leave.policy.manage`, `hris.leave.balance.adjust`                                            |
| Saya         | Edit layanan mandiri profil saya; absen, riwayat, pengajuan koreksi, baca/batal cuti sendiri, slip gaji sendiri     | `hris.self.read`, `hris.self.update`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read`                                                       |
| Pekerjaan    | Pusat persetujuan tugas cuti dan kehadiran; notifikasi                                                              | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`                                                                         |
| Penggajian   | Daftar slip gaji, detail, dan tampilan cetak saja                                                                   | `hris.payroll.payslip.read`, `hris.salary.view`, `hris.statutory.view`                                                                                             |
| Kinerja      | Siklus, tujuan, penilaian, kalibrasi, kerangka/pemetaan/celah kompetensi, rencana pengembangan, dan jalur karier    | `hris.performance.*`, `hris.competency.*`, `hris.developmentplan.*`, `hris.careerpath.manage`, `hris.talent.review`                                                |
| Laporan      | Katalog laporan, run laporan, tampilan tersimpan, ekspor, dan unduhan ekspor                                        | `hris.report.view`, `hris.report.export`, `hris.export`, `hris.audit.read`                                                                                         |
| Administrasi | Log audit hanya-baca                                                                                                | `hris.audit.read`                                                                                                                                                  |
| Pengaturan   | Profil akun, kata sandi, tampilan, dan keamanan autentikasi dua faktor sendiri                                      | pengguna terautentikasi                                                                                                                                            |

:::

## Yang tidak dapat dilakukan Kepala HR {#hr-head-cannot-do}

Batasan berikut ditegakkan oleh penjaga halaman, server action, dan pemeriksaan izin. Masing-masing tertaut ke penjelasan di [halaman dan tindakan](#hr-head-pages-and-actions) serta [pemecahan masalah](#hr-head-troubleshooting).

- **Tidak ada administrasi identitas.** Peran tidak memegang `hris.identity.user.read`, `hris.identity.role.read`, atau `hris.identity.access.manage`. `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, dan `/admin/access` mengalihkan ke `/403`. Dasbor karena itu merender fallback pribadi, bukan statistik pengguna, dan peran tenant `LEAVE_HR_HEAD` tidak dapat diedit dari sesi Kepala HR.
- **Tidak ada layar rekrutmen.** Peran hanya memegang `hris.hiring.convert`; tidak memegang `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, dan `hris.hiring.application.manage`. Setiap halaman `/hiring/*` mengalihkan ke `/403`. Konversi hanya tersedia melalui endpoint API berizin `POST /api/v1/hiring/applications/[applicationId]/convert` (dan UI detail kandidat yang tidak terjangkau). Portal karier publik didokumentasikan di [audit rute dan API](#hr-head-route-api-audit).
- **Tidak ada periode, run, atau penyesuaian penggajian.** Peran dapat membaca slip gaji tetapi tidak memegang `hris.payroll.period.read`, `hris.payroll.run.read`, `hris.payroll.run.execute`, `hris.payroll.run.approve`, `hris.payroll.adjustment.read`, dan `hris.payroll.adjust`. `/payroll`, `/payroll/adjustments`, dan `/payroll/runs/[id]` mengalihkan ke `/403`, dan persetujuan run payroll tidak dapat diputuskan dari `/approvals`.
- **Tidak ada pengajuan cuti mandiri.** Peran tidak memegang `hris.leave.request`, sehingga tombol **Request leave** disembunyikan dan `/me/leave/new` mengalihkan ke `/403`. Pengajuan sendiri yang sudah ada tetap terdaftar di `/me/leave`; pembatalan tersedia melalui `hris.leave.override` dengan alasan bila diperlukan.
- **Tidak ada token delegasi atau pembatalan alur kerja.** `hris.workflow.delegate`, `hris.workflow.cancel`, dan `hris.workflow.force_close` tidak dipegang. Kepala HR tidak dapat membuat atau mengakhiri delegasi lewat API dan tidak dapat membatalkan atau menutup paksa alur kerja non-cuti kecuali sebagai pemohon; alur kerja cuti tetap dapat dibatalkan dengan `hris.leave.override` (atau sebagai pemohon). `hris.workflow.config` **dipegang**, sehingga definisi alur kerja dapat dikonfigurasi melalui `GET/POST /api/v1/workflow-definitions` saja (tanpa UI).
- **Tidak ada layar kebijakan kehadiran atau pembersihan karyawan.** `hris.attendance.policy.manage` dan `hris.employee.purge` diberikan di registri tetapi tidak ada halaman atau server action di build ini yang mengeksposnya.
- **Tidak ada impersonasi, administrasi platform, atau tenant.** Izin tersebut milik peran lain; tidak ada banner impersonasi atau layar platform yang ditampilkan ke akun ini.
- **Tidak ada tangkapan layar 403 melalui harness.** Harness sengaja gagal saat halaman mengalihkan ke `/403`; halaman 403 didokumentasikan dalam teks dan tabel batas.

::: callout {type="note" title="Cakupan bukan sama dengan izin"}

Memegang token izin tidak mengesampingkan cakupan akses `COMPANY`. Catatan di luar perusahaan atau tenant yang dicakup menghasilkan `/403` atau tidak ditemukan meskipun penjaga halaman lolos. Lihat [cakupan dan 403](#navigation-and-permissions).

:::
