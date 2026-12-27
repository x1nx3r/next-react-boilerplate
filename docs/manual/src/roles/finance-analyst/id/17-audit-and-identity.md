# Audit, identitas, dan pembacaan akses {#finance-analyst-audit}

Analis Keuangan adalah pengamat hanya baca atas data identitas dan audit. Peran
memegang `hris.audit.read`, `hris.identity.user.read`,
`hris.identity.role.read`, dan `hris.identity.permission.read`, yang membuka log
audit, direktori pengguna, daftar peran, pemetaan izin detail peran, laporan
Tinjauan akses identitas, dan laporan Peristiwa audit. Tidak ada token kelola
atau penyamaran yang dipegang.

## Layar log audit {#finance-analyst-audit-screen}

Layar dijelaskan field demi field di [Log audit](#finance-analyst-screen-audit).
Poin penting untuk peran ini:

- `listAuditEvents` memerlukan `hris.audit.read` dan menyelesaikan filter
  perusahaan dari cakupan aktor. `finance@example.com` memiliki cakupan
  `COMPANY` untuk `STC`, sehingga baris audit difilter ke `companyId in [id
perusahaan STC]` (gagal tertutup bila tidak ada id perusahaan).
- Filter yang diterima halaman: `actorUserId`, `action`, `entityType`,
  `entityId`, `from`, `to`, plus `cursor` dan `history` untuk paginasi. Select
  aktor terisi hanya karena peran juga memegang `hris.identity.user.read`;
  tanpa itu ia turun menjadi input teks bebas.
- Tabel mengembalikan hingga `50` peristiwa per halaman berurutan `occurredAt
desc, id desc`, dengan kursor keyset. Kursor yang tidak lagi cocok
  menghasilkan alert `Kursor halaman kedaluwarsa; menampilkan halaman pertama.`
  dan halaman pertama diambil ulang.
- Baris terbuka di tempat untuk menampilkan `Alasan`, `ID permintaan`, `Alamat
IP`, `Sensitif`, dan snapshot JSON `Sebelum` / `Sesudah`. Halaman bersifat
  append-only; peran tidak memiliki tombol ubah, hapus, atau ekspor di sini.

## Laporan Peristiwa audit {#finance-analyst-audit-report}

Laporan `audit.events` adalah padanan tabel dari log audit. Memerlukan
`hris.audit.read`, ditandai sensitif (sehingga ekspornya nonaktif untuk peran
ini), dan menerima sebelas filter (ID pengguna aktor, aktor, aksi, tipe entitas,
entitas, ID entitas, dari, sampai, tanggal dari, tanggal sampai, batas).
Kolom: `Audit Event Id`, `Occurred At`, `Action`, `Entity Type`, `Entity Id`,
`Actor User Id`, `Company Id`, `Request Id`, `Sensitive`, `Before`, `After`.
Kueri `auditEventsReport` mendasarinya menerapkan filter audit dalam cakupan
perusahaan yang sama dan menerima `limit` (numerik) untuk membatasi baris. Hasil
seed: 0 baris.

## Katalog peristiwa audit relevan untuk keuangan {#finance-analyst-audit-events}

Basis hasil seed memiliki nol peristiwa audit; aksi di bawah ditulis oleh layar
Analis Keuangan sendiri dan alur penggajian terkait. Semua baris pada tabel
kecuali `EXPORT_REQUESTED` membawa id perusahaan proses atau slip gaji sehingga
muncul di `/admin/audit` dan laporan Peristiwa audit dalam cakupan perusahaan;
`EXPORT_REQUESTED` ditulis dengan `company_id = NULL` dan tersaring dari layar
tersebut (lihat di bawah).

::: table {#tbl-fin-audit-events caption="Peristiwa audit relevan untuk Analis Keuangan"}

| Aksi                     | Tipe entitas             | Ditulis oleh                                     | Sensitif | Ringkasan snapshot                                                                                                                                                                                                                                                                                                |
| ------------------------ | ------------------------ | ------------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FINANCE_SIGN_OFF`       | `PayrollRun`             | `financeSignOff` / `financeSignOffAction`        | ya       | Sebelum status `APPROVED`; sesudah penanda tangan, stempel waktu, dan `totalNet`                                                                                                                                                                                                                                  |
| `PAYROLL_RUN_PAID`       | `PayrollRun`             | `recordPayout` dengan `SUCCEEDED`                | ya       | ID percobaan pembayaran, referensi, nominal, total bersih, slip diperbarui                                                                                                                                                                                                                                        |
| `PAYROLL_PAYMENT_FAILED` | `PayrollRun`             | `recordPayout` dengan `FAILED` atau `RETURNED`   | ya       | ID percobaan pembayaran, status, referensi, nominal, alasan opsional                                                                                                                                                                                                                                              |
| `PAYSLIP_ACCESSED`       | `Payslip`                | `getPayslip` pada detail atau tampilan cetak     | ya       | ID proses, ID karyawan, penanda milik sendiri, penanda disamarkan                                                                                                                                                                                                                                                 |
| `EXPORT_REQUESTED`       | pekerjaan ekspor laporan | `requestExport` / `requestExportAction`          | tidak    | Kunci laporan, format, ringkasan filter disunting (nilai `q` menjadi `[REDACTED]`); ditulis dengan `sensitive: definition.sensitive ?? false`, false untuk dua laporan yang dapat diekspor peran ini; `company_id` NULL untuk panggilan ini, sehingga kueri audit dalam cakupan perusahaan tidak mengembalikannya |
| `PAYROLL_RUN_FINALIZED`  | `PayrollRun`             | Petugas Penggajian memfinalkan (bukan peran ini) | ya       | Pemfinal, jumlah slip, total bruto/bersih — terlihat oleh keuangan di log audit                                                                                                                                                                                                                                   |

:::

Log audit juga menampilkan peristiwa tenant lain dalam cakupan perusahaan
(aksi identitas, peran, karyawan, dan siklus hidup ekspor yang membawa id
perusahaan non-null) saat terjadi. Baris audit permintaan ekspor yang ditulis
sebagai `finance@example.com` memiliki `company_id = NULL`, sehingga tidak
muncul di `/admin/audit` maupun `/reports/audit.events` untuk peran bercakupan
perusahaan ini meski ekspor sudah diantrekan; probe langsung ke `POST
/api/v1/exports` mengembalikan 201 dan menulis baris `EXPORT_REQUESTED` dengan
`sensitive=false` dan `company_id = NULL`, sementara kedua layar audit
merender 0 peristiwa / 0 baris.

## Direktori pengguna {#finance-analyst-users}

`/admin/users` membaca `listIdentityUsers(actor, filters)`:

- Pemeriksaan izin adalah `hris.identity.user.read`. Kueri menyelesaikan id
  tenant yang diizinkan dari cakupan aktor, memfilter pengguna di tenant yang
  diizinkan yang cakupannya cocok, dan mengembalikan hingga `100` pengguna
  berurutan `createdAt desc`.
- Pencarian mencocokkan email atau nama tanpa peka huruf besar/kecil setelah
  dipangkas; filter status dan tipe akun memakai enum helper normalisasi (status
  `PENDING_ACTIVATION`, `ACTIVE`, `SUSPENDED`, `REVOKED`; 12 tipe akun termasuk
  `FINANCE`).
- Karena `listIdentityRoles` juga diizinkan oleh `hris.identity.role.read`,
  setiap baris pengguna menampilkan penetapan peran aktifnya sebagai lencana kode
  peran (misalnya `HRIS-ROLE-009`, dan `HRIS-ROLE-003` + `LEAVE_HR_HEAD` untuk
  HR Head). Tooltip mencantumkan nama peran, tanggal mulai, dan tanggal akhir
  opsional.
- Kode karyawan disamarkan `maskPersonFields`: baris aktor sendiri menampilkan
  `STC-00009`, baris lain menampilkan `••••` dengan tooltip `Disembunyikan oleh
aturan akses field.` karena peran bukan HR (`hris.employee.update`), bukan
  subjek baris, dan bukan manajer subjek.
- Tidak ada menu baris yang dirender (`UserRowActions` tidak mengembalikan apa
  pun tanpa izin kelola atau penyamaran); satu-satunya aksi header adalah **Muat
  ulang**. Tidak ada dialog buat, ubah, status, penetapan peran, atau penyamaran
  yang dapat dijangkau.

## Peran dan katalog izin {#finance-analyst-roles}

`/admin/roles` dan `/admin/roles/[id]` membaca `listIdentityRoles` dan
`getIdentityRole`. Peran memegang `hris.identity.role.read` dan
`hris.identity.permission.read` tetapi bukan `hris.identity.role.manage`,
sehingga:

- daftar menampilkan semua 12 peran dengan kode, jenis, deskripsi, jumlah izin,
  dan jumlah pengguna; tombol **Buat peran** tidak ada dan baris hanya
  menawarkan **Lihat peran**;
- halaman detail menampilkan kartu ringkasan peran dan izin yang dikelompokkan
  per modul dengan setiap kunci dan label registri; peran sistem membawa footer
  `Peran sistem dibagikan ke semua tenant dan tidak dapat diubah atau dihapus.`;
- detail peran Finance (`HRIS-ROLE-009`) mencantumkan 12 izin di `AUDIT`,
  `IDENTITY`, `PAYROLL`, `REPORT`, dan `SALARY` serta `1 pengguna`;
- id peran tak dikenal merender 404; aktor tanpa `hris.identity.role.read`
  dialihkan ke `/403`.

Pembacaan katalog izin juga memungkinkan detail peran menyelesaikan label izin;
katalog berisi 100 token dan tidak dapat diubah dari layar mana pun.

## Laporan Tinjauan akses identitas {#finance-analyst-access-review}

Laporan `identity.access_review` memerlukan `hris.identity.user.read` (dan
menerima `hris.identity.user.read` atau `hris.audit.read` lewat
`anyPermissions`), sehingga Analis Keuangan dapat melihat dan mengekspornya.
Laporan mengembalikan satu baris per tipe rekaman identitas dengan kolom:
`Record Type`, `User Id`, `Name`, `Email`, `Status`, `Account Type`, `Roles`,
`Role codes`, `Scopes`, `Scope Types`, `Company Ids`, `Expiring`, `Expires At`.
Filter: `view`, `type`, `kind`, `ID perusahaan`, `kedaluwarsa dalam hari`, `dalam
hari`. Pada basis hasil seed laporan mengembalikan **9 baris** catatan
`USER_WITH_ROLES` untuk pengguna perusahaan. Laporan tidak ditandai sensitif,
sehingga muncul di select laporan `/exports` bersama Jumlah karyawan.

## Alur kerja dan batas notifikasi {#finance-analyst-workflows-boundary}

::: table {#tbl-fin-workflows caption="Definisi alur kerja hasil seed dan jangkauan Analis Keuangan"}

| Tipe alur kerja         | Langkah hasil seed                                                                                                       | Jangkauan Analis Keuangan                                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LEAVE_REQUEST`         | Manajer, lalu HRD (`HRIS-ROLE-003`)                                                                                      | Tidak ada; `/approvals` dialihkan ke `/403`                                                                                                                                                                       |
| `ATTENDANCE_CORRECTION` | Manajer, lalu HRD (`HRIS-ROLE-003`)                                                                                      | Tidak ada; tanpa token kehadiran                                                                                                                                                                                  |
| `EMPLOYMENT_EVENT`      | HRD (`HRIS-ROLE-003`)                                                                                                    | Tidak ada; tanpa token karyawan                                                                                                                                                                                   |
| `PAYROLL_ADJUSTMENT`    | Pemilik penggajian (`HRIS-ROLE-004`, SLA 48 jam), lalu keuangan (`HRIS-ROLE-009`, SLA 48 jam), persetujuan diri dilarang | Peran disebut sebagai penyetuju langkah di definisi hasil seed, tetapi tidak memegang token `APPROVAL_PERMISSIONS`, sehingga tidak ada UI tugas persetujuan yang terjangkau dan `/approvals` mengembalikan `/403` |
| `DEVELOPMENT_PLAN`      | Manajer, lalu HRD (`HRIS-ROLE-003`)                                                                                      | Tidak ada; tanpa token kinerja atau pengembangan                                                                                                                                                                  |

:::

- **Notifikasi:** peran dapat membaca dan menandai notifikasi dalam aplikasi
  miliknya (`markNotificationReadAction`, `markAllNotificationsReadAction`).
  Basis hasil seed: 0 pesan notifikasi. Template `payroll.payslip_available`
  hasil seed dikirim ke pengguna aktif yang emailnya cocok dengan karyawan
  snapshot saat proses difinalkan, bukan ke akun Analis Keuangan.
- **Event:** persetujuan keuangan hanya menulis peristiwa audit; pembayaran
  berhasil mengantrekan `payroll.payment.recorded`, dan permintaan ekspor
  menulis `EXPORT_REQUESTED`. Peran tidak dapat membaca endpoint internal job
  runner (tanpa token admin) dan tidak memicu pemrosesan pekerjaan dari UI.
- **Katalog event domain yang dikonsumsi aplikasi:** `payroll.payment.recorded`
  terdaftar di katalog event (agregat `payroll`); pada build ini registri
  konsumen bawaan hanya mendaftarkan konsumen onboarding, sehingga event
  pembayaran dicatat untuk pengiriman tanpa membuat notifikasi untuk Analis
  Keuangan.
