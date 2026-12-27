# Siklus dan layanan penggajian {#payroll-officer-lifecycle}

Bab ini adalah referensi siklus proses penggajian, pemisahan tugas, aturan
populasi periode, input perhitungan, pembuatan slip gaji, penyesuaian
pasca-final, notifikasi, peristiwa audit, pekerjaan ekspor, dan konvensi API.
Setiap aturan di bawah ditegakkan di server selain kontrol UI yang dijelaskan
di [Referensi layar](#payroll-officer-screens).

## Mesin status proses {#payroll-officer-state-machine}

Proses penggajian bergerak melalui satu rantai tetap. Transisi lain ditolak
dengan `CONFLICT_STATE` (`invalid_transition`) atau konflik khusus status yang
tercantum di bawah. Setiap langkah mutasi memeriksa versi yang diharapkan dan
menaikkan versi saat berhasil.

::: table {#tbl-po-transitions caption="Transisi proses penggajian dan penjaganya"}

| Dari        | Ke                       | Pemicu dan token                                         | Prasyarat dan kesalahan                                                                                                                                                    | Peristiwa audit          |
| ----------- | ------------------------ | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| —           | `DRAFT`                  | `createRunAction`, `hris.payroll.run.execute`            | Satu proses terbuka per periode (`open_run_exists`); REGULAR butuh periode DITUTUP (`period_not_closed`), KHUSUS butuh alasan (`required_for_special`); snapshot ditulis   | `PAYROLL_RUN_CREATED`    |
| `DRAFT`     | `CALCULATING` → `REVIEW` | `calculateRunAction`, `hris.payroll.run.execute`         | Hanya DRAF (`run_not_draft`); butuh kepegawaian + kompensasi efektif untuk setiap karyawan snapshot (`INPUT_DATA_MISSING`); item ditulis dengan trace                      | `PAYROLL_RUN_CALCULATED` |
| `REVIEW`    | `VERIFIED`               | `verifyRunAction`, `hris.payroll.run.verify`             | Hanya TINJAUAN; catatan opsional maks 500; bertentangan dengan aktor penyetuju/keuangan/final (`SEPARATION_OF_DUTIES_VIOLATION`)                                           | `PAYROLL_RUN_VERIFIED`   |
| `VERIFIED`  | `APPROVED`               | `approveRunAction`, `hris.payroll.run.approve`           | Hanya TERVERIFIKASI; pembuat tidak dapat menyetujui (`SELF_APPROVAL_FORBIDDEN`); bertentangan dengan aktor pemverifikasi/keuangan/final (`SEPARATION_OF_DUTIES_VIOLATION`) | `PAYROLL_RUN_APPROVED`   |
| `APPROVED`  | `APPROVED`               | `financeSignOffAction`, `hris.payroll.finance.signoff`   | Tidak dipegang peran ini; hanya DISETUJUI (`run_not_approved`); sekali saja (`already_signed_off`); aktor berbeda; menetapkan `financeSignOffAt/By`                        | `FINANCE_SIGN_OFF`       |
| `APPROVED`  | `FINALIZED`              | `finalizeRunAction`, `hris.payroll.finalize`             | Memerlukan `financeSignOffAt` (`FINANCE_APPROVAL_REQUIRED`); aktor berbeda dari pembuat/pemverifikasi/penyetuju/keuangan; item FROZEN; slip gaji dibuat dan diterbitkan    | `PAYROLL_RUN_FINALIZED`  |
| `FINALIZED` | `PAID`                   | `recordPayoutAction`, `hris.payroll.paid`                | Hanya FINAL (`run_not_finalized`); nominal dibayar sama dengan `totalNet` (`AMOUNT_MISMATCH`); percobaan BERHASIL menandai proses DIBAYAR dan slip gaji DIBAYAR            | `PAYROLL_RUN_PAID`       |
| `FINALIZED` | `FINALIZED`              | `recordPayoutAction` dengan percobaan GAGAL/DIKEMBALIKAN | Mencatat PaymentAttempt gagal/dikembalikan tanpa mengubah status proses                                                                                                    | `PAYROLL_PAYMENT_FAILED` |
| `PAID`      | —                        | terminal                                                 | Tidak ada transisi proses berikutnya; koreksi berikutnya berupa penyesuaian                                                                                                | —                        |

:::

::: table {#tbl-po-payout-attempts caption="Hasil percobaan pembayaran"}

| Status percobaan | Status proses setelahnya | Status slip gaji          | PaymentAttempt | Audit dan peristiwa                              |
| ---------------- | ------------------------ | ------------------------- | -------------- | ------------------------------------------------ |
| `SUCCEEDED`      | `PAID`                   | `PAID` dengan waktu bayar | `SUCCEEDED`    | `PAYROLL_RUN_PAID`; `payroll.payment.recorded`   |
| `FAILED`         | tetap `FINALIZED`        | tidak berubah             | `FAILED`       | `PAYROLL_PAYMENT_FAILED`; tanpa peristiwa outbox |
| `RETURNED`       | tetap `FINALIZED`        | tidak berubah             | `RETURNED`     | `PAYROLL_PAYMENT_FAILED`; tanpa peristiwa outbox |

:::

## Pemisahan tugas {#payroll-officer-sod}

Siklus mencatat `createdBy`, `verifiedBy`, `approvedBy`, `financeSignOffBy`,
dan `finalizedBy`. UI menyelesaikan setiap langkah dari izin peran, status
proses, dan identitas aktor sebelum merender tombol; server mengulang
pemeriksaan yang sama di dalam transaksi.

::: table {#tbl-po-sod caption="Aturan pemisahan tugas per langkah proses"}

| Aksi               | Pemeriksaan konflik (aktor sama dengan yang tercatat) | Pemeriksaan pemohon                     | Kode kesalahan                                               |
| ------------------ | ----------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------ |
| `VERIFY`           | `approvedBy`, `financeSignOffBy`, `finalizedBy`       | tidak diperiksa                         | `SEPARATION_OF_DUTIES_VIOLATION`                             |
| `APPROVE`          | `verifiedBy`, `financeSignOffBy`, `finalizedBy`       | `createdBy` → `SELF_APPROVAL_FORBIDDEN` | `SEPARATION_OF_DUTIES_VIOLATION` / `SELF_APPROVAL_FORBIDDEN` |
| `FINANCE_SIGN_OFF` | `verifiedBy`, `approvedBy`, `finalizedBy`             | `createdBy` → `SELF_APPROVAL_FORBIDDEN` | `SEPARATION_OF_DUTIES_VIOLATION` / `SELF_APPROVAL_FORBIDDEN` |
| `FINALIZE`         | `verifiedBy`, `approvedBy`, `financeSignOffBy`        | `createdBy` → `SELF_APPROVAL_FORBIDDEN` | `SEPARATION_OF_DUTIES_VIOLATION` / `SELF_APPROVAL_FORBIDDEN` |

:::

::: callout {type="warning" title="Demo hasil seed hanya punya satu akun per peran"}
Petugas Payroll yang membuat dan menghitung proses dapat memverifikasinya
(pemeriksaan pemohon hanya berlaku untuk setujui, persetujuan keuangan, dan
finalkan) tetapi tidak dapat menyetujui atau memfinalkannya. Gunakan aktor
kedua dengan token yang sesuai — Admin Platform memegang semua token, Analis
Keuangan memegang `hris.payroll.finance.signoff` serta token baca/penggajian —
untuk menyelesaikan langkah berbeda.

:::

## Siklus periode dan populasi {#payroll-officer-period-lifecycle}

::: table {#tbl-po-period-lifecycle caption="Siklus periode penggajian"}

| Langkah         | Aturan                                                                                                                                                                   | Status atau kesalahan                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buka            | `periodMonth` `YYYY-MM` unik per perusahaan; cut-off opsional dan di dalam bulan; zona waktu opsional default zona waktu perusahaan; status TERBUKA                      | Duplikat atau jendela tidak valid: `CONFLICT_STATE` (`period_already_exists`) atau `VALIDATION_FAILED` (`must_be_inside_period`); audit `PAYROLL_PERIOD_OPENED` |
| Tutup           | Menolak bila ada proses di periode yang bukan FINAL/DIBAYAR; menulis baris `PopulationSnapshot` imutabel dengan `runId = null`; menetapkan status DITUTUP dan `closedAt` | Proses aktif: `CONFLICT_STATE` (`active_run_exists`); sudah ditutup: `CONFLICT_STATE` (`already_closed`); audit `PAYROLL_PERIOD_CLOSED`                         |
| Pakai di proses | Periode DITUTUP menyuplai snapshot periodenya ke proses baru; periode TERBUKA menghitung populasi segar saat pembuatan proses                                            | Snapshot populasi ditulis per proses saat pembuatan                                                                                                             |

:::

::: table {#tbl-po-eligibility caption="Klasifikasi kelayakan populasi"}

| Kelayakan  | Kondisi terhadap awal periode, akhir periode, dan tanggal cut-off                                                   | Catatan                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| excluded   | Status kepegawaian `PREBOARDING` atau `ARCHIVED`, tanggal mulai setelah cut-off, atau berakhir sebelum awal periode | Tidak ditulis ke snapshot (dibuang) |
| `ELIGIBLE` | Aktif di dalam jendela dan bukan karyawan baru maupun yang mengundurkan diri                                        | Karyawan normal                     |
| `JOINER`   | Tanggal mulai setelah awal periode dan pada atau sebelum akhir periode                                              | Karyawan baru bulan berjalan        |
| `RESIGNER` | Tanggal berakhir (eksplisit `endDate`, atau `statusEffectiveAt` saat `TERMINATED`) antara awal dan akhir periode    | Karyawan keluar bulan berjalan      |

:::

## Input perhitungan dan konfigurasi hasil seed {#payroll-officer-calculation}

Perhitungan berjalan sinkron dalam satu transaksi untuk populasi sampai 300
karyawan dan menulis satu `PayrollItem` per komponen per karyawan dengan trace
JSON berisi input, formula, dan hasil. Kepegawaian atau kompensasi efektif yang
hilang untuk karyawan snapshot mana pun mengembalikan `INPUT_DATA_MISSING`
(422) berkunci id karyawan; payload tunjangan tidak valid mengembalikan
`VALIDATION_FAILED`.

::: table {#tbl-po-config caption="Konfigurasi penggajian hasil seed yang dibaca perhitungan"}

| Area dan kunci                    | Nilai hasil seed                                                                                                                                    | Digunakan untuk                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `PAYROLL.proration_method`        | `WORKING_DAYS`                                                                                                                                      | Metode prorata; `CALENDAR_DAYS` juga didukung                          |
| `PAYROLL.tax_method`              | `TER_MONTHLY`                                                                                                                                       | Metode pajak; `ANNUALIZED` juga didukung                               |
| `PAYROLL.ptkp_table`              | `TK/0` 54.000.000; `TK/1` 58.500.000; `TK/2` 63.000.000; `TK/3` 67.500.000; `K/0` 58.500.000; `K/1` 63.000.000; `K/2` 67.500.000; `K/3` 72.000.000  | Pencarian PTKP PPh 21 berdasarkan status kawin/tanggungan              |
| `PAYROLL.ter_table`               | Bracket: 0–5.400.000 (0%); 5.400.001–5.650.000 (0,25%); 5.650.001–15.000.000 (2%); 15.000.001–50.000.000 (5%); 50.000.001+ (7%)                     | Bracket pajak TER bulanan                                              |
| `PAYROLL.bpjs_rates`              | Kesehatan karyawan 1% / pemberi kerja 4% batas 12.000.000; JHT karyawan 2% / pemberi kerja 3,7%; JP karyawan 1% / pemberi kerja 2% batas 10.000.000 | Potongan BPJS dan biaya pemberi kerja                                  |
| `PAYROLL.payslip_password_policy` | `LAST4_NIK`                                                                                                                                         | Metadata kebijakan dokumen slip gaji                                   |
| `PAYROLL.payment_enabled`         | `false`                                                                                                                                             | Bendera penyedia pembayaran; pencatatan pembayaran manual di build ini |
| `PAYROLL.variance_threshold`      | tidak di-seed; default 10% (rasio `0.1`)                                                                                                            | Ambang tanda varians yang ditampilkan di kartu detail proses           |
| `ATTENDANCE.holidays`             | `[]`                                                                                                                                                | Kalender hari libur untuk prorata hari kerja                           |
| `EMPLOYMENT.working_week`         | pekan kerja default yang dinormalisasi                                                                                                              | Prorata hari kerja                                                     |

:::

::: table {#tbl-po-components caption="Komponen gaji hasil seed"}

| Kode                  | Nama                      | Jenis           | Kena pajak | Nominal default | Kategori BPJS / PPh 21 |
| --------------------- | ------------------------- | --------------- | ---------- | --------------- | ---------------------- |
| `BASIC`               | Basic Salary              | `EARNING`       | ya         | —               | —                      |
| `ALLOWANCE_TRANSPORT` | Transport Allowance       | `EARNING`       | ya         | `500000`        | —                      |
| `DEDUCTION_PPH21`     | PPh 21                    | `DEDUCTION`     | tidak      | —               | `pph21Flag: true`      |
| `DEDUCTION_BPJS_KES`  | BPJS Kesehatan (Employee) | `DEDUCTION`     | tidak      | —               | `KESEHATAN`            |
| `DEDUCTION_BPJS_JHT`  | BPJS JHT (Employee)       | `DEDUCTION`     | tidak      | —               | `JHT`                  |
| `DEDUCTION_BPJS_JP`   | BPJS JP (Employee)        | `DEDUCTION`     | tidak      | —               | `JP`                   |
| `EMPLOYER_BPJS_KES`   | BPJS Kesehatan (Employer) | `EMPLOYER_COST` | tidak      | —               | `KESEHATAN`            |
| `EMPLOYER_BPJS_JHT`   | BPJS JHT (Employer)       | `EMPLOYER_COST` | tidak      | —               | `JHT`                  |
| `EMPLOYER_BPJS_JP`    | BPJS JP (Employer)        | `EMPLOYER_COST` | tidak      | —               | `JP`                   |

:::

## Pembuatan slip gaji dan penyamaran {#payroll-officer-payslip-lifecycle}

Saat finalisasi, untuk setiap karyawan snapshot layanan menjumlah item EARNING
menjadi bruto, membangun baris potongan dari item DEDUCTION, menghitung bersih,
mengalokasikan nomor berikutnya dari urutan tenant, dan menyimpan dokumen HTML
bertipe `PAYSLIP`. Slip gaji dimulai `GENERATED`, langsung diperbarui menjadi
`ISSUED` dengan `issuedAt`, dan menjadi `PAID` dengan `paidAt` saat pembayaran
BERHASIL dicatat.

::: table {#tbl-po-payslip-rules caption="Kolom slip gaji, penyamaran, dan akses"}

| Aspek              | Aturan                                                                                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format nomor       | `PS-{periodMonth tanpa pemisah}-{urutan 5 digit}`, misalnya `PS-202601-00001`                                                                                                                       |
| Status             | `GENERATED`, `ISSUED`, `PAID`, `FAILED`, `REVOKED` (dua terakhir nilai enum yang tidak dihasilkan alur ini)                                                                                         |
| Dokumen            | HTML yang dihasilkan disimpan sebagai Dokumen `PAYSLIP`; API unduh memerlukan `hris.document.read` (tidak dipegang)                                                                                 |
| Penyamaran         | Peran tanpa `hris.salary.view` mendapat `gross = null`, `deductions = null`, `net = null`, samaran `••••`, dan teks pemberitahuan; Petugas Payroll memegang `hris.salary.view`, jadi nilai terlihat |
| Cakupan perusahaan | `listPayslips` memfilter ke id perusahaan proses dalam cakupan; `getPayslip` menolak perusahaan/tenant lain dengan `FORBIDDEN_SCOPE` / `TENANT_SCOPE_VIOLATION`                                     |
| Audit              | `getPayslip` menulis `PAYSLIP_ACCESSED` dengan `runId`, `employeeId`, `own`, `masked`                                                                                                               |
| Cakupan pribadi    | `/me/payslips` tambahan memerlukan `hris.self.read`; aktor cakupan pribadi melihat slip gajinya sendiri tanpa samaran melalui `hasPersonalPayslipScope`                                             |

:::

## Penyesuaian pasca-final {#payroll-officer-adjustment-lifecycle}

::: table {#tbl-po-adjustment-lifecycle caption="Siklus penyesuaian pasca-final"}

| Tahap              | Aturan dan efek                                                                                                                                                                                                                                                                                                    | Status                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Buat               | `hris.payroll.adjust`; proses harus FINAL atau DIBAYAR (`run_not_finalized`); karyawan harus ada di snapshot proses (`not_in_run`); nominal positif; alasan wajib maks 500; satu penyesuaian terbuka per proses+karyawan (`ADJUSTMENT_ALREADY_EXISTS`); versi proses naik; memulai alur kerja `PAYROLL_ADJUSTMENT` | `PENDING_APPROVAL`             |
| Setujui alur kerja | Langkah seed: `payroll_owner` (`HRIS-ROLE-004`, SLA 48 jam) lalu `finance` (`HRIS-ROLE-009`, SLA 48 jam); `allowSelfApproval: false`; keputusan UI untuk peran ini dibatasi batas Persetujuan                                                                                                                      | `APPROVED` di balik alur kerja |
| Terapkan           | Handler penyelesaian menaikkan versi proses, menulis dokumen slip gaji selisih HTML (`{payslipNumber}-ADJ`), menambah item `ADJUSTMENT_EARNING` atau `ADJUSTMENT_DEDUCTION` beku, membiarkan slip gaji asli tidak berubah, menetapkan `appliedAt`, dan memancarkan `payroll.adjustment.applied`                    | `APPLIED`                      |
| Tolak / batal      | Hasil alur kerja terminal menetapkan status DITOLAK dan mengaudit `ADJUSTMENT_REJECTED`, membebaskan slot terbuka                                                                                                                                                                                                  | `REJECTED`                     |

:::

## Notifikasi dan peristiwa outbox {#payroll-officer-notifications-audit}

::: table {#tbl-po-events caption="Peristiwa yang ditulis alur kerja penggajian"}

| Peristiwa                    | Jenis                     | Kapan                                                                                              | Payload atau templat                                                                     |
| ---------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `payroll.payslip_available`  | notifikasi dalam aplikasi | Finalisasi; dikirim ke pengguna AKTIF yang emailnya cocok dengan `personalEmail` karyawan snapshot | Subjek **Slip gaji tersedia**; isi **Slip gaji Anda untuk {period} sudah tersedia.**     |
| `payroll.finalized`          | peristiwa outbox          | Finalisasi                                                                                         | `runId`, `periodId`, `periodMonth`, `companyId`, `employeeCount`, `payslipCount`         |
| `payroll.payment.recorded`   | peristiwa outbox          | Pembayaran BERHASIL                                                                                | `runId`, `companyId`, `paymentAttemptId`, `amount`, `paidAt`                             |
| `payroll.adjustment.applied` | peristiwa outbox          | Penyelesaian alur kerja penyesuaian                                                                | `adjustmentId`, `runId`, `companyId`, `employeeId`, `adjustmentType`, `amount`, `status` |

:::

::: table {#tbl-po-audit caption="Peristiwa audit penggajian dan pelaporan"}

| Aksi audit                             | Entitas           | Pemicu                                                             | Sensitif   |
| -------------------------------------- | ----------------- | ------------------------------------------------------------------ | ---------- |
| `PAYROLL_PERIOD_OPENED`                | PayrollPeriod     | Buka periode                                                       | tidak      |
| `PAYROLL_PERIOD_CLOSED`                | PayrollPeriod     | Tutup periode (termasuk jumlah populasi)                           | tidak      |
| `PAYROLL_RUN_CREATED`                  | PayrollRun        | Buat proses (termasuk jenis, alasan, jumlah karyawan)              | ya         |
| `PAYROLL_RUN_CALCULATED`               | PayrollRun        | Hitung proses (termasuk jumlah karyawan, jumlah item)              | ya         |
| `PAYROLL_RUN_VERIFIED`                 | PayrollRun        | Verifikasi proses (termasuk catatan sebagai alasan)                | ya         |
| `PAYROLL_RUN_APPROVED`                 | PayrollRun        | Setujui proses                                                     | ya         |
| `FINANCE_SIGN_OFF`                     | PayrollRun        | Persetujuan keuangan oleh aktor keuangan                           | ya         |
| `PAYROLL_RUN_FINALIZED`                | PayrollRun        | Finalisasi (termasuk jumlah slip gaji dan total)                   | ya         |
| `PAYROLL_RUN_PAID`                     | PayrollRun        | Pembayaran BERHASIL (termasuk referensi, nominal, slip diperbarui) | ya         |
| `PAYROLL_PAYMENT_FAILED`               | PayrollRun        | Percobaan pembayaran GAGAL/DIKEMBALIKAN                            | ya         |
| `PAYSLIP_ACCESSED`                     | Payslip           | Membuka detail slip gaji (flag own/masked)                         | ya         |
| `ADJUSTMENT_CREATED`                   | PayrollAdjustment | Buat penyesuaian (termasuk id instans alur kerja)                  | ya         |
| `ADJUSTMENT_APPLIED`                   | PayrollAdjustment | Penyelesaian alur kerja penyesuaian (termasuk id dokumen selisih)  | ya         |
| `ADJUSTMENT_REJECTED`                  | PayrollAdjustment | Alur kerja penyesuaian ditolak/dibatalkan                          | ya         |
| `EXPORT_REQUESTED`                     | ReportExportJob   | Minta ekspor (ringkasan filter diredaksi)                          | tergantung |
| `EXPORT_COMPLETED` / `EXPORT_FAILED`   | ReportExportJob   | Hasil worker                                                       | tergantung |
| `EXPORT_DOWNLOADED` / `EXPORT_EXPIRED` | ReportExportJob   | Unduhan atau pembersihan kedaluwarsa                               | tergantung |

:::

Petugas Payroll tidak dapat membuka `/admin/audit` (tanpa `hris.audit.read`),
tetapi setiap peristiwa di atas tetap dicatat dan dapat dibaca Auditor atau
Admin Platform.

## Siklus pekerjaan ekspor dan perilaku unduhan {#payroll-officer-export-lifecycle}

::: table {#tbl-po-export-lifecycle caption="Status pekerjaan ekspor dan aturan unduhan"}

| Status ditampilkan | Status tersimpan                            | Arti                                          | Perilaku unduhan                                             |
| ------------------ | ------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------ |
| Dalam antrean      | `QUEUED`                                    | Pekerjaan diterima; worker belum mengambilnya | **Unduh** nonaktif (`notReadyTitle`); API token menolak      |
| Berjalan           | `RUNNING`                                   | Worker mengambil pekerjaan                    | **Unduh** nonaktif                                           |
| Siap               | `DONE`                                      | Artefak disimpan dan jendela retensi terbuka  | **Unduh** aktif; URL token berlaku 300 detik                 |
| Gagal              | `FAILED`                                    | Worker gagal setelah retry otomatis           | Teks kesalahan ditampilkan; **Unduh** nonaktif               |
| Kedaluwarsa        | `EXPIRED` atau melewati `artifactExpiresAt` | Artefak dibersihkan atau retensi lewat        | **Unduh** nonaktif; API token mengembalikan `EXPORT_EXPIRED` |

:::

::: table {#tbl-po-export-rules caption="Izin ekspor dan aturan artefak"}

| Aturan                  | Perilaku                                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Izin permintaan         | `hris.report.export` plus izin lihat laporan; definisi laporan sensitif juga memerlukan `hris.export`                                                    |
| Cakupan Petugas Payroll | Pemilih ekspor hanya mencantumkan **Jumlah karyawan**; tiga laporan lain yang terlihat sensitif dan nonaktif                                             |
| Format                  | Hanya `CSV` dan `HTML` (`EXPORT_FORMAT_UNSUPPORTED` selain itu)                                                                                          |
| Filter                  | Dinormalisasi terhadap definisi laporan; filter tidak dikenal `FILTER_NOT_ALLOWED`; rentang tanggal lebih dari 366 hari `RANGE_TOO_LARGE`                |
| Idempotensi             | Wajib `Idempotency-Key` atau `client_request_id`; kunci sama dengan payload berbeda mengembalikan `IDEMPOTENCY_CONFLICT`                                 |
| Retensi                 | Default 24 jam dari konfigurasi `DOCUMENTS.export_retention_hours`; pembersihan kedaluwarsa menetapkan kunci artefak null dan mengaudit `EXPORT_EXPIRED` |
| TTL token               | `EXPORT_DOWNLOAD_TOKEN_TTL_SECONDS = 300`; token kedaluwarsa mengembalikan `URL_EXPIRED`                                                                 |
| Kepemilikan             | Pemohon melihat pekerjaan sendiri; pembaca audit melihat pekerjaan pengguna dalam cakupan; izin pemohon diperiksa ulang saat token dan unduhan           |
| Audit                   | `EXPORT_REQUESTED`, `EXPORT_COMPLETED`/`EXPORT_FAILED`, `EXPORT_DOWNLOADED`, `EXPORT_EXPIRED`                                                            |

:::

## Pemberian versi, idempotensi, dan amplop kesalahan {#payroll-officer-versioning}

::: table {#tbl-po-versioning caption="Aturan pemberian versi optimistis dan idempotensi"}

| Mekanisme          | Perilaku                                                                                                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Versi proses       | Mulai `0`; naik saat hitung, verifikasi, setujui, persetujuan keuangan, finalkan, pembayaran berhasil, pembuatan/penerapan penyesuaian; `expectedVersion` basi mengembalikan `CONFLICT_STATE` (`stale_version`)                         |
| Kunci idempotensi  | UI menghasilkan `clientRequestId` per aksi dialog dan mengirimnya bersama aksi; API mewajibkan header `Idempotency-Key` atau badan `client_request_id`; kunci dipakai ulang dengan payload berbeda mengembalikan `IDEMPOTENCY_CONFLICT` |
| Kunci konkurensi   | Pembuatan proses mengambil kunci transaksi advisory PostgreSQL per tenant+periode; mutasi proses diserialkan dalam satu transaksi dan memperbarui `where version = expectedVersion`                                                     |
| Respons API        | `{ data, requestId }` saat sukses; `{ error: { code, message, requestId, fields? } }` saat gagal; header `X-Request-Id` di setiap respons                                                                                               |
| Kegagalan validasi | `VALIDATION_FAILED` dengan kunci tingkat kolom (misalnya `periodMonth`, `cutOffDate`, `reason`, `expectedVersion`)                                                                                                                      |

:::
