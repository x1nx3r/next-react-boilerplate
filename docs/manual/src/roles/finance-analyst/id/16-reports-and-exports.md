# Laporan, tampilan tersimpan, dan ekspor {#finance-analyst-reporting}

Analis Keuangan memegang `hris.report.view` dan `hris.report.export`, plus
`hris.payroll.run.read`, `hris.identity.user.read`, `hris.audit.read`,
`hris.salary.view`, dan `hris.identity.permission.read`. Token-token itu
membentuk katalog laporan, kolom yang tetap terlihat, penyamaran yang dijumpai,
dan ekspor yang boleh diminta. Bab ini adalah referensi lengkap permukaan
pelaporan.

## Katalog laporan untuk peran ini {#finance-analyst-report-catalog}

`listReportCatalog(actor)` memfilter 13 definisi laporan terdaftar dengan
`canViewReport`. Enam definisi lolos untuk peran ini. `employee.directory`
memerlukan `hris.employee.read` (tidak dipegang), laporan kehadiran dan cuti
memerlukan `hris.attendance.read` atau `hris.leave.read`, laporan rekrutmen
memerlukan token rekrutmen, dan laporan kesenjangan kompetensi memerlukan
`hris.competency.gap.read`.

::: table {#tbl-fin-report-catalog caption="Enam laporan yang terlihat oleh Analis Keuangan"}

| Kunci                             | Judul (EN / ID)                                             | Izin yang diperlukan                                                      | Sensitif | Ekspor                         | Baris seed |
| --------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------- | -------- | ------------------------------ | ---------- |
| `employee.headcount`              | Employee headcount / Jumlah karyawan                        | `hris.report.view`                                                        | tidak    | Aktif (CSV/HTML)               | 1 baris    |
| `payroll.summary`                 | Payroll summary / Ringkasan gaji                            | `hris.payroll.run.read`                                                   | ya       | Nonaktif (perlu `hris.export`) | 0 baris    |
| `payroll.variance`                | Payroll variance / Varians gaji                             | `hris.payroll.run.read`                                                   | ya       | Nonaktif (perlu `hris.export`) | 0 baris    |
| `performance.rating_distribution` | Performance rating distribution / Distribusi rating kinerja | `hris.report.view`                                                        | ya       | Nonaktif (perlu `hris.export`) | 0 baris    |
| `identity.access_review`          | Identity access review / Tinjauan akses identitas           | `hris.identity.user.read` (salah satu `identity.user.read`, `audit.read`) | tidak    | Aktif (CSV/HTML)               | 9 baris    |
| `audit.events`                    | Audit events / Peristiwa audit                              | `hris.audit.read`                                                         | ya       | Nonaktif (perlu `hris.export`) | 0 baris    |

:::

Laporan yang tersembunyi dari peran ini ditolak meski URL diketik:
`/reports/employee.directory` (memerlukan `hris.employee.read`),
`/reports/attendance.recap`, `/reports/leave.balances`, `/reports/leave.recap`
(`hris.attendance.read` / `hris.leave.read`), `/reports/hiring.pipeline`
(`hris.hiring.vacancy.read`), `/reports/hiring.candidates`
(`hris.hiring.candidate.read`), dan `/reports/performance.competency_gap`
(`hris.competency.gap.read`) semuanya dialihkan ke `/403`. Kunci laporan tak
dikenal merender 404.

## Filter laporan {#finance-analyst-report-filters}

Setiap halaman laporan merender satu input untuk setiap kunci di array
`filters` definisi. Label berasal dari `reports.filters.*` (dipakai bersama
antar laporan); input `text`, `date` (untuk `from`, `to`, `startDate`,
`endDate`, `dateFrom`, `dateTo`, `date`, `asOfDate`) atau `number` langkah 1
(untuk `year`, `periodYear`, `expiringWithinDays`, `withinDays`, `limit`).

::: table {#tbl-fin-report-filters caption="Filter yang diizinkan per laporan terlihat"}

| Laporan                           | Input filter (urutan formulir)                                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `ID unit organisasi`, `Status`, `ID jenis kepegawaian`, `Tanggal`, `Per tanggal`, `Dari`, `Sampai`, `Tahun`, `Tahun periode`                |
| `payroll.summary`                 | `ID perusahaan`, `ID periode`, `ID run`, `Tahun`, `Bulan`, `Bulan periode`, `Status`                                                        |
| `payroll.variance`                | `ID run`, `ID run saat ini`, `ID perusahaan`                                                                                                |
| `performance.rating_distribution` | `ID siklus`, `Siklus`, `ID unit organisasi`, `ID perusahaan`                                                                                |
| `identity.access_review`          | `Tampilan`, `Tipe`, `Jenis`, `ID perusahaan`, `Kedaluwarsa dalam hari`, `Dalam hari`                                                        |
| `audit.events`                    | `ID pengguna aktor`, `Aktor`, `Aksi`, `Jenis entitas`, `Entitas`, `ID entitas`, `Dari`, `Sampai`, `Tanggal dari`, `Tanggal sampai`, `Batas` |

:::

Nilai filter dikirim sebagai parameter query string saat **Terapkan filter**
ditekan; input kosong dihilangkan. Halaman juga menerima parameter query JSON
`filters` dan parameter `view` untuk tampilan tersimpan. Validasi server
(`normalizeReportFilters`) bekerja sebagai berikut:

- kunci prototipe (`__proto__`, `constructor`, `prototype`) dan nilai non-skalar
  ditolak dengan `VALIDATION_FAILED`;
- kunci di luar daftar izin definisi ditolak dengan `FILTER_NOT_ALLOWED`;
- kunci numerik (`year`, `periodYear`, `expiringWithinDays`, `withinDays`,
  `limit`) harus bilangan bulat aman (`VALIDATION_FAILED` selain itu);
- pasangan tanggal (`from`/`to`, `startDate`/`endDate`, `dateFrom`/`dateTo`)
  harus terurai sebagai tanggal, `from` tidak boleh setelah `to`
  (`VALIDATION_FAILED`, `must_be_on_or_after_from`), dan rentangnya tidak boleh
  melebihi 366 hari (`RANGE_TOO_LARGE`, `range_exceeds_366_days`);
- string kosong dihilangkan sebelum kueri berjalan.

Catatan khusus laporan:

- **Ringkasan gaji:** `status` harus salah satu dari `DRAFT`, `CALCULATING`,
  `REVIEW`, `VERIFIED`, `APPROVED`, `FINALIZED`, `PAID`; nilai tak dikenal
  mengembalikan `VALIDATION_FAILED` (`invalid_status`). `periodId` atau `runId`
  dari perusahaan lain mengembalikan `FORBIDDEN_SCOPE`; yang tidak dikenal
  mengembalikan `NOT_FOUND`.
- **Varians gaji:** `runId` jatuh ke `currentRunId`; tanpa keduanya kueri
  memilih proses `FINALIZED` atau `PAID` terbaru untuk perusahaan dan
  mengembalikan tanpa baris bila tidak ada.
- **Tinjauan akses identitas:** filter `view` diterima sebagai kunci filter
  biasa; laporan mengembalikan baris `USER_WITH_ROLES` pada baseline.

## Kolom laporan dan penyamaran {#finance-analyst-report-columns}

Label kolom berasal dari `reports.columns.*`. Locale Indonesia mempertahankan
label kolom bahasa Inggris yang sama karena katalog terjemahan memetakan kunci
itu ke string yang sama; judul laporan, judul modul, dan label filter
diterjemahkan. Setiap definisi mendeklarasikan setiap kolom;
`visibleReportColumns` menghapus kolom saat kolom membawa izin yang tidak
dipegang aktor dan menambahkan kuncinya ke `maskedFields`. Kolom yang
disamarkan oleh izin dikeluarkan dari `result.columns` dan tidak pernah
dirender (tanpa sel `••••`); sel tersamarkan kueri pada kolom yang tetap
terlihat dirender sebagai `••••`. `ReportTable` hanya dirender bila hasil memiliki minimal satu baris, sehingga
hasil nol baris menampilkan keadaan kosong dan alert penyamaran tanpa header
tabel di DOM. Halaman menampilkan alert **Beberapa field disamarkan untuk peran
Anda** setiap kali `maskedFields` tidak kosong.

::: table {#tbl-fin-report-columns caption="Kolom terlihat dan penyamaran per laporan"}

| Laporan                           | Kolom yang terlihat bagi Analis Keuangan                                                                                                                      | Kolom disamarkan (dihapus dari result.columns)                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `Month`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Status`, `Employment Type Id`, `Employment Type Code`, `Headcount`                                 | tidak ada                                                                                                   |
| `payroll.summary`                 | `Run Id`, `Company Id`, `Company Name`, `Company Code`, `Period Id`, `Period Month`, `Status`, `Finalized At`, `Employee Count`, `Gross`, `Deductions`, `Net` | tidak ada (`Gross`/`Deductions`/`Net` memerlukan `hris.salary.view`, yang dipegang)                         |
| `payroll.variance`                | `Run Id`, `Previous Run Id`, `Employee Id`, `Component Code`, `Current`, `Previous`, `Delta`, `Delta Pct`, `Flagged`                                          | tidak ada (`Current` sampai `Flagged` memerlukan `hris.salary.view`, yang dipegang)                         |
| `performance.rating_distribution` | `Cycle Id`, `Cycle Name`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Count`                                                                            | `Rating` (memerlukan `hris.performance.cycle.read`; dihapus dari kolom yang dirender, dicantumkan di alert) |
| `identity.access_review`          | `Record Type`, `User Id`, `Name`, `Email`, `Status`, `Account Type`, `Roles`, `Role codes`, `Scopes`, `Scope Types`, `Company Ids`, `Expiring`, `Expires At`  | tidak ada                                                                                                   |
| `audit.events`                    | `Audit Event Id`, `Occurred At`, `Action`, `Entity Type`, `Entity Id`, `Actor User Id`, `Company Id`, `Request Id`, `Sensitive`, `Before`, `After`            | tidak ada                                                                                                   |

:::

## Tampilan tersimpan {#finance-analyst-saved-views}

Tampilan tersimpan menyimpan kombinasi filter bernama per pengguna dan laporan.
Analis Keuangan dapat membuat, mengubah, menerapkan, dan menghapus tampilan
miliknya karena memegang `hris.report.view`; tidak dapat membagikan karena
membagikan memerlukan `hris.report.catalog.manage`.

::: table {#tbl-fin-saved-views caption="Field, aksi, dan aturan tampilan tersimpan"}

| Item / aksi             | Perilaku                                                                                                                                                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nama tampilan           | Wajib, dipangkas, 1–120 karakter; placeholder `mis. Staf Jakarta aktif`                                                                                                                              |
| Visibilitas             | Select hanya menawarkan `Pribadi`; petunjuk berbunyi `Membagikan tampilan memerlukan izin pengelola katalog laporan.`; nilai `SHARED` yang dikirim langsung ditolak dengan `Pilih nilai yang valid.` |
| Filter tersimpan        | Filter yang sedang diterapkan (nilai skalar yang disanitasi); tampilan yang diterapkan menggabungkan filter tersimpan dengan filter URL, filter URL menang pada kunci yang sama                      |
| Terapkan                | Tautan **Terapkan** membuka `/reports/{key}?view={id}`; baris status menampilkan lencana `Diterapkan: {name}` dan tautan **Hapus tampilan**                                                          |
| Ubah                    | **Ubah** milik pemilik membuka `Ubah tampilan tersimpan` (nama dan visibilitas) dan menyimpan lewat `updateSavedViewAction`; toast `Tampilan tersimpan diperbarui.`                                  |
| Hapus                   | **Hapus** milik pemilik membuka AlertDialog `Hapus tampilan tersimpan?` dengan `Hapus "{name}"? Tindakan ini tidak dapat dibatalkan.` dan **Hapus tampilan**; toast `Tampilan tersimpan dihapus.`    |
| Dibagikan ke orang lain | Tampilan dibagikan yang dibuat pengguna lain akan merender lencana `Dibagikan oleh pengguna lain` dan hanya **Terapkan**; peran ini hanya membuat tampilan pribadi                                   |
| Nama duplikat           | Mengembalikan `REPORT_VIEW_CONFLICT` (`Tampilan tersimpan dengan nama ini sudah ada.`)                                                                                                               |
| Basis hasil seed        | 0 tampilan tersimpan; kartu Tampilan tersimpan menampilkan `Belum ada tampilan tersimpan` / `Simpan filter saat ini untuk digunakan kembali nanti.`                                                  |

:::

## Izin dan kelayakan ekspor {#finance-analyst-export-eligibility}

`requireExportPermissions(actor, reportKey)` menegakkan tiga pemeriksaan
berurutan: `hris.report.export`, `canViewReport` untuk definisi, dan
`hris.export` bila definisi sensitif atau menetapkan `exportPermission:
"hris.export"`. Analis Keuangan memegang dua yang pertama dan bukan
`hris.export`, sehingga kelayakannya:

::: table {#tbl-fin-export-eligibility caption="Kelayakan ekspor per laporan terlihat"}

| Laporan                           | Sensitif | Ekspor dari halaman laporan                                                        | Ditawarkan di select Minta ekspor `/exports` |
| --------------------------------- | -------- | ---------------------------------------------------------------------------------- | -------------------------------------------- |
| `employee.headcount`              | tidak    | **Ekspor** aktif (CSV atau HTML)                                                   | Ya                                           |
| `identity.access_review`          | tidak    | **Ekspor** aktif (CSV atau HTML)                                                   | Ya                                           |
| `payroll.summary`                 | ya       | **Ekspor** nonaktif — `Laporan sensitif ini juga memerlukan izin ekspor sensitif.` | Tidak                                        |
| `payroll.variance`                | ya       | **Ekspor** nonaktif — alasan sama                                                  | Tidak                                        |
| `performance.rating_distribution` | ya       | **Ekspor** nonaktif — alasan sama                                                  | Tidak                                        |
| `audit.events`                    | ya       | **Ekspor** nonaktif — alasan sama                                                  | Tidak                                        |

:::

## Meminta ekspor {#finance-analyst-export-request}

1. Gunakan **Ekspor** pada halaman laporan yang eligible (laporan tetap, filter
   saat ini diteruskan) atau **Minta ekspor** di `/exports` (select laporan
   berisi `Jumlah karyawan` dan `Tinjauan akses identitas`).
2. Pilih **Format** `CSV` atau `HTML` (default `CSV`) dan kirim **Minta
   ekspor**.
3. Validasi klien: laporan wajib, enum format, filter objek skalar.
4. Server `requestExport` memvalidasi laporan, format
   (`EXPORT_FORMAT_UNSUPPORTED`), filter (`normalizeReportFilters`), kunci
   idempotensi (`client_request_id`), cakupan perusahaan lewat
   `assertExportJobCompanyScope`, menyisipkan `ReportExportJob` berstatus
   `QUEUED` (origin default), dan menulis audit `EXPORT_REQUESTED` dengan filter
   `q` disunting menjadi `[REDACTED]`. Karena `requestExport` tidak mengirim id
   perusahaan, baris itu disimpan dengan `company_id = NULL` dan tidak terlihat
   di `/admin/audit` maupun laporan Peristiwa audit bercakupan perusahaan milik
   Analis Keuangan (layar tetap 0 peristiwa / 0 baris setelah ekspor diantrekan).
5. Toast berhasil: `Ekspor diminta. Pantau kemajuan di Ekspor.`

## Melacak dan mengunduh ekspor {#finance-analyst-export-track}

- `/exports` mencantumkan pekerjaan milik aktor dan (karena aktor memegang
  `hris.audit.read`) pekerjaan yang diminta pengguna yang ikatan perusahaannya
  masuk cakupan perusahaan aktor; urutan terbaru lebih dulu (`createdAt desc`,
  `id desc`).
- Kolom: `Laporan` (judul + kunci), `Format`, `Status`, `Baris`, `Diminta`,
  `Kedaluwarsa`, `Aksi`.
- Pemetaan status: `QUEUED` → `Dalam antrean`, `RUNNING` → `Berjalan`, `DONE` →
  `Siap` (atau `Kedaluwarsa` bila `artifactExpiresAt` sudah lewat), `FAILED` →
  `Gagal`, `EXPIRED` → `Kedaluwarsa`. Pekerjaan gagal mencetak galat yang
  dipetakan di bawah lencana.
- **Unduh** aktif hanya bila pekerjaan `DONE`, memiliki kunci penyimpanan
  artefak, dan belum kedaluwarsa. Mengkliknya memanggil
  `createExportDownloadTokenAction`, yang memeriksa ulang kepemilikan/cakupan
  pekerjaan dan izin ekspor saat ini, menerbitkan URL bertanda tangan HMAC
  berlaku `300` detik, dan mengunduh artefak via `/api/v1/files/<token>` dengan
  `credentials: "omit"`; toast berhasil `Unduhan dimulai.`
- Retensi artefak default 24 jam lewat konfigurasi tenant/perusahaan
  `DOCUMENTS.export_retention_hours`; artefak kedaluwarsa mengembalikan
  `EXPORT_EXPIRED` / `URL_EXPIRED` (`Tautan unduhan sudah kedaluwarsa. Siapkan
tautan baru.`).
- Paginasi menyimpan riwayat halaman di URL (`cursor`, `history`) dengan
  **Pekerjaan lebih baru** (sebelumnya) dan **Pekerjaan lebih lama**
  (berikutnya), `50` pekerjaan per halaman.

## Cakupan data penggajian dan keuangan {#finance-analyst-data-scope}

::: table {#tbl-fin-data-scope caption="Filter cakupan data dan aturan penyamaran untuk data penggajian dan keuangan"}

| Permukaan                                  | Filter cakupan                                                                                                   | Penyamaran untuk Analis Keuangan                                                                                 |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Daftar periode penggajian                  | perusahaan di id perusahaan aktor (`STC`); batas 100                                                             | tidak ada; status dan tanggal periode terlihat                                                                   |
| Daftar proses dan detail proses            | perusahaan di id perusahaan aktor; `FORBIDDEN_SCOPE` atau `/403` di luar cakupan                                 | tidak ada; total bruto/bersih terlihat via `hris.salary.view`; blok nilai bulanan tersembunyi oleh izin          |
| Daftar, detail, dan cetak slip gaji        | slip yang perusahaan prosesnya ada di id perusahaan aktor; slip perusahaan lain → `FORBIDDEN_SCOPE`              | tidak ada; `maskPayslip` membuka samaran saat `canViewSalary`; setiap tampilan detail menulis `PAYSLIP_ACCESSED` |
| Laporan Ringkasan gaji                     | perusahaan proses di id perusahaan aktor (`companyId` diperiksa dengan `assertCompanyAccess`)                    | tidak ada; kolom `Gross`/`Deductions`/`Net` memerlukan `hris.salary.view` (dipegang)                             |
| Laporan Varians gaji                       | proses dalam cakupan perusahaan, proses final sebelumnya untuk perusahaan yang sama                              | tidak ada; nominal varians memerlukan `hris.salary.view` (dipegang)                                              |
| Distribusi rating kinerja                  | filter perusahaan/unit diterima; kolom `rating` memerlukan `hris.performance.cycle.read`                         | `Rating` dihapus dari `result.columns` dan dicantumkan di alert penyamaran                                       |
| Laporan Tinjauan akses identitas           | pengguna dan cakupan tenant yang dikembalikan kueri laporan identitas                                            | tidak ada kolom terdeklarasi yang memerlukan token tambahan; kode karyawan bukan kolom                           |
| Laporan Peristiwa audit dan `/admin/audit` | `companyId` di id perusahaan yang terselesaikan (`STC`)                                                          | tidak ada; rekaman audit dikembalikan dengan snapshot sebelum/sesudah                                            |
| Daftar, permintaan, dan unduhan ekspor     | pekerjaan yang diminta pengguna dalam cakupan perusahaan ditambah aktor; akses pekerjaan perusahaan lain ditolak | hanya definisi laporan non-sensitif yang dapat diminta; artefak membawa penyamaran laporan yang sama             |

:::

## Aturan penyamaran {#finance-analyst-masking}

::: table {#tbl-fin-masking caption="Tempat field disamarkan atau disembunyikan untuk Analis Keuangan"}

| Field atau wilayah                           | Perilaku                                                                                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nominal gaji dan penggajian                  | Terlihat di semua tempat (`hris.salary.view`): total proses, nominal tinjauan karyawan, bruto/bersih/potongan slip, kolom ringkasan dan varians penggajian, blok varians proses |
| Kolom rating kinerja                         | Dihilangkan dari `result.columns` dan tidak dirender (tanpa sel `••••`); alert penyamaran mencantumkan `Rating`                                                                 |
| Kode karyawan pengguna di `/admin/users`     | Disamarkan `••••` dengan judul `Disembunyikan oleh aturan akses field.` kecuali baris milik aktor `STC-00009`                                                                   |
| Field NIK, NPWP, BPJS, dan bank              | Tidak diekspos pada laporan apa pun yang dapat dilihat peran ini (Direktori karyawan terlarang; tanpa `hris.statutory.view`)                                                    |
| Unduh dokumen slip gaji                      | Tombol tersembunyi tanpa `hris.document.read`                                                                                                                                   |
| Blok nilai bulanan                           | Tersembunyi tanpa `hris.payroll.monthlyvalue.read`                                                                                                                              |
| Kartu penyesuaian dan `/payroll/adjustments` | Tersembunyi tanpa `hris.payroll.adjustment.read` / `hris.payroll.adjust`                                                                                                        |
| Payload ekspor sensitif                      | Ekspor nonaktif tanpa `hris.export`; dialog ekspor tidak pernah menawarkan laporan sensitif                                                                                     |
| Membagikan tampilan tersimpan                | Hanya `Pribadi` yang ditawarkan tanpa `hris.report.catalog.manage`                                                                                                              |

:::

::: callout {type="note" title="Nilai tersamarkan bukan sekadar disembunyikan"}
Server menghapus kolom tersamarkan dari baris hasil yang diproyeksikan sebelum
halaman dirender (`visibleReportColumns`), sehingga nilai tersamarkan tidak
pernah dikirim ke browser. Penyembunyian adalah hasil izin, bukan trik CSS.
:::
