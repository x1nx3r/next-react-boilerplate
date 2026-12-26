# Layar dan field Auditor {#auditor-screens}

Bab ini adalah referensi field-by-field untuk setiap layar Auditor yang dapat
dijangkau. Setiap tabel menyebut field yang terlihat, fungsinya dan aturan
validasi/state. Semua layar memakai shell aplikasi: sidebar yang dapat
diciutkan, `PageHeader` dengan satu `h1`, pemilih bahasa di menu akun, toast
untuk sukses dan alert inline untuk error form. Di seluler sidebar diciutkan di
belakang tombol dan tabel bergulir horizontal.

## Shell aplikasi dan state responsif {#auditor-screen-shell}

- **Sidebar** — grup dan item pada [peta navigasi](#auditor-nav-map); grup
  kosong disembunyikan.
- **Menu akun** — nama dan tipe akun yang masuk, pemilih bahasa, **Keluar**.
- **Header halaman** — satu `h1`, deskripsi opsional dan aksi halaman seperti
  **Kembali ke laporan**, **Refresh** atau **Ekspor**.
- **Loading dan kosong** — tombol menampilkan spinner saat pending; daftar
  menampilkan blok `Empty` dengan judul dan bantuan.
- **Penanganan error** — error halaman mengalihkan ke `/403` atau halaman 404;
  error aksi tampil di `FormAlert` atau toast dengan key terlokalisasi.

::: figure {#fig-auditor-mobile-dashboard src="shot:auditor/id/mobile/dashboard" alt="Dasbor seluler 390 kali 844 piksel menampilkan tombol sidebar, kartu statistik dan pengguna terbaru" caption="Tata letak dasbor seluler dengan navigasi yang dapat diciutkan"}
:::

## Dasbor {#auditor-screen-dashboard}

::: table {#tbl-screen-dashboard caption="Field dan state dasbor"}

| Field                     | Arti dan perilaku                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Header                    | `h1` Dasbor, deskripsi _Tampilan cepat tim dan akses Anda_, tautan **Lihat semua pengguna** ke `/admin/users` |
| Kartu statistik           | **Total pengguna**, **Pengguna aktif**, **Menunggu persetujuan**, **Peran**; nilai seed 12, 12, 0, 12         |
| Grafik pengguna per peran | Grafik batang akun per peran dengan petunjuk _Akun dikelompokkan per peran_                                   |
| Grafik pertumbuhan        | Grafik pendaftaran 30 hari dengan petunjuk _Akun dibuat dalam 30 hari terakhir_; _Belum ada data_ bila kosong |
| Pengguna terbaru          | Tabel **Nama**, **Peran**, **Status**, **Dibuat**; bantuan kosong _Belum ada pengguna_                        |
| State                     | Tanpa aksi tulis; angka mengikuti locale aktif                                                                |

:::

## Layar log audit {#auditor-screen-audit}

::: table {#tbl-screen-audit-filters caption="Field filter log audit"}

| Field        | Kontrol                                                                                     | Validasi dan perilaku                                           |
| ------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Aktor        | Select pengguna tenant (`Nama · Email`) atau input teks bila daftar pengguna tidak tersedia | Bawaan **Semua aktor**; mengirim `actorUserId`                  |
| Aksi         | Input teks, placeholder `mis. IDENTITY_USER_CREATED`                                        | Di-trim, maks 120 karakter, cocok persis                        |
| Tipe entitas | Input teks, placeholder `mis. User`                                                         | Di-trim, maks 120 karakter                                      |
| ID entitas   | Input teks, placeholder `ID catatan`                                                        | Di-trim, maks 120 karakter                                      |
| Dari         | Input tanggal                                                                               | Batas bawah inklusif; tanggal tidak valid → `VALIDATION_FAILED` |
| Ke           | Input tanggal                                                                               | Batas atas inklusif; tanggal tidak valid → `VALIDATION_FAILED`  |
| Aksi         | **Terapkan filter**, **Hapus**                                                              | Terapkan mendorong query string; Hapus mereset filter dan URL   |

:::

::: table {#tbl-screen-audit-table caption="Kolom, detail dan state log audit"}

| Elemen             | Arti dan perilaku                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Pemberitahuan      | _Catatan audit bersifat append-only dan tidak dapat diubah atau dihapus._                                                         |
| Kolom              | **Terjadi** (tanggal/waktu lokal), **Aktor** (nama · email atau id), **Aksi** (monospace), **Entitas** (tipe dan id), **Detail**  |
| Toggle baris       | **Tampilkan detail** / **Sembunyikan detail** membuka baris inline                                                                |
| Field detail       | **Alasan**, **ID permintaan**, **Alamat IP**, **Sensitif** (Ya/Tidak), **Sebelum**, **Sesudah**; snapshot kosong _Tanpa snapshot_ |
| Paginasi           | 50 event per halaman; **Sebelumnya** / **Berikutnya** dan tautan halaman; footer _{count} event_                                  |
| State kosong       | _Tidak ada audit event yang cocok dengan filter ini_ dan bantuan _Sesuaikan atau hapus filter_                                    |
| Kursor tidak valid | Alert info _Kursor halaman kedaluwarsa; menampilkan halaman pertama_ dan muat halaman pertama                                     |

:::

::: figure {#fig-auditor-mobile-audit src="shot:auditor/id/mobile/admin-audit" alt="Layar log audit seluler menampilkan form filter dan hasil audit kosong" caption="Tata letak log audit seluler dengan filter dan state kosong"}
:::

## Katalog laporan {#auditor-screen-reports}

::: table {#tbl-screen-reports-catalog caption="Field katalog laporan"}

| Field         | Arti dan perilaku                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| Header        | `h1` Laporan, deskripsi _Jelajahi katalog laporan per modul_                                                  |
| Grup modul    | Orang, Kehadiran & cuti, Penggajian, Rekrutmen, Kinerja, Identitas, Audit; grup kosong tidak dirender         |
| Kartu laporan | Judul terlokalisasi, key laporan monospace, jumlah filter _{count} filter_, tombol **Buka laporan**           |
| State kosong  | _Tidak ada laporan tersedia_ dengan deskripsi _Peran Anda saat ini tidak mencakup laporan yang boleh dilihat_ |
| Jumlah        | 13 kartu terlihat untuk Auditor; semua izin terpenuhi                                                         |

:::

::: figure {#fig-auditor-mobile-reports src="shot:auditor/id/mobile/reports" alt="Katalog laporan seluler menampilkan kartu laporan dalam satu kolom" caption="Tata letak katalog laporan seluler"}
:::

## Detail laporan dan masking {#auditor-screen-report-detail}

::: table {#tbl-screen-report-detail caption="Field detail laporan"}

| Area                     | Field dan perilaku                                                                                                                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aksi header              | **Kembali ke laporan**, **Simpan tampilan**, **Ekspor**                                                                                                                                        |
| Kartu filter             | Judul _Filter_, deskripsi _Hanya filter yang didukung laporan ini yang dikirim ke query_, satu field per filter yang diizinkan (tanggal, angka atau teks), **Terapkan filter**, **Reset**      |
| Ringkasan hasil          | _{count} baris_, _Per {time}_, lencana tampilan diterapkan dan tautan **Hapus tampilan**                                                                                                       |
| Alert masking            | _Beberapa field disamarkan untuk peran Anda_ — _Nilai yang tidak dapat dibaca peran Anda dihilangkan: {fields}_                                                                                |
| Kartu tampilan tersimpan | Dialog **Simpan tampilan**, daftar dengan lencana visibilitas (**Privat**, **Bersama**, **Dibagikan pengguna lain**), **Terapkan**, **Ubah**, **Hapus**; kosong _Belum ada tampilan tersimpan_ |
| Tabel hasil              | Header kolom diterjemahkan; sel dipotong 320 px dengan tooltip; sel bermasker `••••`; sel kosong `—`                                                                                           |
| State kosong             | _Tidak ada baris yang cocok dengan filter ini_ dengan **Hapus filter**                                                                                                                         |
| Alert error              | _Filter tidak diterima_ dengan detail error terlokalisasi                                                                                                                                      |

:::

::: table {#tbl-screen-report-columns-1 caption="Kolom laporan terlihat untuk Auditor — orang, kehadiran, cuti dan penggajian"}

| Key laporan          | Kolom terlihat                                                                                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `employee.directory` | `employeeId`, `employeeCode`, `legalName`, `preferredName`, `personalEmail`, `phone`, `status`, `orgUnitId`, `orgUnitCode`, `orgUnitName`, `positionTitle`, `employmentTypeId`, `employmentTypeCode`, `startDate` |
| `employee.headcount` | `month`, `orgUnitId`, `orgUnitCode`, `orgUnitName`, `status`, `employmentTypeId`, `employmentTypeCode`, `headcount`                                                                                               |
| `attendance.recap`   | `recordType`, `employeeId`, `employeeCode`, `employeeName`, `workDate`, `dayStatus`, `clockInAt`, `clockOutAt`, `workedMinutes`, `lateMinutes`, `workMode`, `geofenceResult`, `days`                              |
| `leave.balances`     | `employeeId`, `leaveTypeId`, `leaveTypeCode`, `leaveTypeName`, `periodYear`, `opening`, `granted`, `carriedForward`, `used`, `pending`, `expired`, `available`                                                    |
| `leave.recap`        | `requestId`, `employeeId`, `employeeCode`, `employeeName`, `leaveTypeId`, `leaveTypeCode`, `leaveTypeName`, `startDate`, `endDate`, `daysRequested`, `status`, `decidedAt`, `createdAt`                           |
| `payroll.summary`    | `runId`, `companyId`, `companyName`, `companyCode`, `periodId`, `periodMonth`, `status`, `finalizedAt`, `employeeCount` (`gross`, `deductions`, `net` dihilangkan)                                                |
| `payroll.variance`   | `runId`, `previousRunId`, `employeeId`, `componentCode` (`current`, `previous`, `delta`, `deltaPct`, `flagged` dihilangkan)                                                                                       |

:::

::: table {#tbl-screen-report-columns-2 caption="Kolom laporan terlihat untuk Auditor — rekrutmen, kinerja, identitas dan audit"}

| Key laporan                       | Kolom terlihat                                                                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hiring.pipeline`                 | `vacancyId`, `vacancyTitle`, `companyId`, `stage`, `source`, `count`                                                                                                                                                            |
| `hiring.candidates`               | `candidateId`, `fullName`, `email`, `phone`, `status`, `latestVacancyId`, `latestVacancyTitle`, `companyId`, `currentStage`, `applicationStatus`, `source`, `appliedAt`, `applicationCount`                                     |
| `performance.rating_distribution` | `cycleId`, `cycleName`, `orgUnitId`, `orgUnitCode`, `orgUnitName`, `rating`, `count`                                                                                                                                            |
| `performance.competency_gap`      | `gapId`, `employeeId`, `employeeCode`, `employeeName`, `orgUnitId`, `orgUnitCode`, `orgUnitName`, `cycleId`, `competencyId`, `competencyCode`, `competencyName`, `expectedLevel`, `currentLevel`, `gap`, `status`, `computedAt` |
| `identity.access_review`          | `recordType`, `userId`, `name`, `email`, `status`, `accountType`, `roles`, `roleCodes`, `scopes`, `scopeTypes`, `companyIds`, `expiring`, `expiresAt`                                                                           |
| `audit.events`                    | `auditEventId`, `occurredAt`, `action`, `entityType`, `entityId`, `actorUserId`, `companyId`, `requestId`, `sensitive`, `before`, `after`                                                                                       |

:::

::: figure {#fig-auditor-report-headcount src="shot:auditor/id/desktop/report-employee-headcount" alt="Laporan headcount karyawan menampilkan satu baris seed Engineering dengan headcount 12" caption="Laporan headcount karyawan dengan satu baris agregat seed"}
:::

::: figure {#fig-auditor-report-payroll-summary src="shot:auditor/id/desktop/report-payroll-summary" alt="Laporan ringkasan penggajian dengan alert field bermasker dan hasil laporan kosong" caption="Laporan ringkasan penggajian dengan kolom gaji bermasker dihilangkan"}
:::

## Pusat job ekspor dan dialog {#auditor-screen-exports}

::: table {#tbl-screen-exports caption="Field pusat job ekspor"}

| Field             | Arti dan perilaku                                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Aksi header       | **Kembali ke laporan**, **Minta ekspor**                                                                                     |
| Dialog permintaan | Select **Laporan** (di `/exports`) atau laporan tetap (di halaman laporan), **Format** CSV/HTML, **Minta ekspor**, **Batal** |
| State kosong      | _Belum ada job ekspor_ dengan bantuan _Minta ekspor dari laporan atau halaman ini_ dan **Jelajahi laporan**                  |
| Kolom tabel       | **Laporan** (judul + key), **Format**, **Status**, **Baris**, **Diminta**, **Kedaluwarsa**, **Aksi**                         |
| Lencana status    | **Antre**, **Berjalan**, **Siap** (DONE), **Gagal**, **Kedaluwarsa**; baris gagal menampilkan error di bawah lencana         |
| Aksi unduh        | Tombol **Unduh** nonaktif dengan _Artefak ekspor belum siap_ atau _Artefak ekspor ini telah kedaluwarsa_                     |
| Paginasi          | 20 job per halaman; **Job lebih baru** / **Job lebih lama**; footer _Menampilkan {count} job_                                |
| Umpan balik       | Toast _Ekspor diminta. Pantau di Ekspor._; _Unduhan dimulai._ setelah token dibuat                                           |

:::

## Pengguna dan peran identitas {#auditor-screen-users}

::: table {#tbl-screen-users caption="Field halaman Pengguna"}

| Field        | Arti dan perilaku                                                                                                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header       | `h1` Pengguna, tombol **Refresh**; tanpa tombol **Buat pengguna**                                                                                                                                                                 |
| Filter       | **Cari pengguna** (maks 120), **Status** (menunggu aktivasi, aktif, ditangguhkan, dicabut), **Tipe akun** (12 tipe), **Terapkan filter**, **Hapus**                                                                               |
| Kolom        | **Email**, **Nama** (dengan jabatan), **Tipe akun**, **Status**, **Peran** (penugasan aktif dengan tanggal efektif di tooltip), **Karyawan** (`••••` untuk orang lain, kode sendiri `STC-00011`), **Aksi** (kosong untuk Auditor) |
| State kosong | _Tidak ada pengguna yang cocok_ dengan _Tidak ada hasil_                                                                                                                                                                          |
| Seluler      | Tabel bergulir horizontal; filter bertumpuk vertikal                                                                                                                                                                              |

:::

::: table {#tbl-screen-roles caption="Field daftar dan detail peran"}

| Layar / field       | Arti dan perilaku                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kolom daftar peran  | **Nama**, **Kode**, **Jenis** (Sistem/Tenant), **Deskripsi**, jumlah **Izin**, jumlah **Pengguna**, **Aksi** (**Lihat peran**)                             |
| Header detail peran | Nama peran, deskripsi, **Kembali ke peran**                                                                                                                |
| Kartu detail        | **Kode**, **Jenis**, jumlah **Izin**, jumlah **Penetapan**; footer peran sistem _Peran sistem dibagikan lintas tenant dan tidak dapat diubah atau dihapus_ |
| Izin per modul      | Kartu per grup berisi key dan label izin; `HRIS-ROLE-011` menampilkan 28 izin dalam 13 modul                                                               |
| Kontrol tulis       | Tidak ada; tanpa tombol buat, ubah atau hapus                                                                                                              |

:::

## Direktori dan profil karyawan {#auditor-screen-people}

::: table {#tbl-screen-people-dir caption="Field direktori karyawan"}

| Field                 | Arti dan perilaku                                                                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                | `h1` Direktori karyawan, deskripsi _Cari dan jelajahi karyawan dalam cakupan akses Anda_; tanpa aksi **Karyawan baru**                                                                                   |
| Filter                | **Cari** (nama, kode, email; maks 120), select **Unit organisasi** (`kode · nama`), select **Status** (preboarding, probation, aktif, masa pemberitahuan, berakhir, diarsipkan), **Terapkan**, **Hapus** |
| Kolom                 | **Kode karyawan**, **Nama legal** (tautan), **Unit organisasi**, **Posisi**, **Status**                                                                                                                  |
| Pemberitahuan masking | _Beberapa kolom disamarkan untuk peran Anda_                                                                                                                                                             |
| Sel bermasker         | `••••` dengan tooltip _Disembunyikan untuk peran Anda_ pada baris selain diri                                                                                                                            |
| Paginasi              | 20 baris per halaman; **Sebelumnya**, nomor halaman, **Berikutnya**; _Menampilkan {count} baris_                                                                                                         |
| Kursor tidak valid    | Alert info dan kembali ke halaman pertama                                                                                                                                                                |

:::

::: table {#tbl-screen-people-profile caption="Tab dan field profil karyawan"}

| Tab / bagian                            | Field dan perilaku read-only                                                                                                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Header                                  | Nama karyawan (atau `••••` bila bermasker), deskripsi kode · status, **Kembali ke direktori**; **Ubah** tidak ada tanpa `hris.employee.update`                                             |
| Profil — Identitas                      | Nama legal, nama panggilan, tanggal lahir, gender, status foto                                                                                                                             |
| Profil — Kontak dan keluarga            | Email pribadi, telepon, alamat, status pernikahan, tanggungan, kontak darurat, pendidikan                                                                                                  |
| Profil — Statutori / Bank / Kepegawaian | NIK, NPWP, BPJS Kesehatan, BPJS Ketenagakerjaan, nama bank, nomor rekening, pemilik rekening; kode karyawan, status, unit, posisi, tipe kepegawaian, tanggal mulai/akhir/kontrak/probation |
| Jalur pelaporan                         | Manajer, tipe (Primary/Secondary), dari, ke, catatan                                                                                                                                       |
| Tab Timeline                            | Daftar event kepegawaian; **Tambah event** tidak ada tanpa `hris.event.create`                                                                                                             |
| Tab Dokumen                             | Daftar dokumen karyawan; unggah/kelola tidak ada tanpa token tulis dokumen                                                                                                                 |
| Tab Onboarding                          | Daftar tugas onboarding; selesai/waive/generate tidak ada tanpa token tulis onboarding                                                                                                     |
| Alert masking                           | Menyebut field bermasker; profil sendiri hanya statutori/bank bermasker                                                                                                                    |

:::

::: figure {#fig-auditor-mobile-people src="shot:auditor/id/mobile/people" alt="Direktori karyawan seluler menampilkan form filter dan baris rekan bermasker" caption="Tata letak direktori karyawan bermasker seluler"}
:::

## Layar organisasi {#auditor-screen-org}

::: table {#tbl-screen-org caption="Tab dan field organisasi"}

| Tab              | Field dan perilaku read-only                                                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pohon organisasi | Label perusahaan, hierarki unit (Engineering, Platform, Platform Team, Product, Product Team), kode unit, jumlah karyawan; tanpa tombol tambah/ubah/arsip  |
| Posisi           | **Judul**, **Unit organisasi**, **Job family**, **Level**, **Grade**, **Status**, **Okupansi**; 5 posisi seed                                              |
| Master data      | Selector **Tipe** (Job family, Level, Grade, tipe/status kepegawaian, dll.); tabel **Kode**, **Nama**, **Peringkat**, **Induk**, **Deskripsi**, **Status** |
| Akses            | Ketiga tab terlihat via `hris.org.read`, `hris.position.read`, `hris.master.read`; token manage tidak ada                                                  |

:::

::: figure {#fig-auditor-organization-positions src="shot:auditor/id/desktop/organization-positions" alt="Tab Posisi organisasi dengan lima posisi seed, level, grade dan jumlah okupansi" caption="Tab Posisi organisasi dengan posisi seed"}
:::

## Layar kehadiran dan cuti {#auditor-screen-attendance}

::: table {#tbl-screen-attendance-admin caption="Field administrasi kehadiran"}

| Layar / tab              | Field dan perilaku                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Header kehadiran         | Tautan **Hari kehadiran**, **Koreksi kehadiran**, **Pengecualian kehadiran**                                                  |
| Tab Situs                | **Nama**, **Perusahaan**, **Alamat**, **Zona waktu**, **Geofence**, **Status**; seed STC HQ                                   |
| Tab Shift                | **Kode**, **Nama**, **Perusahaan**, **Waktu**, **Istirahat**, **Toleransi terlambat**, **Status**; seed Day dan Night         |
| Tab Jadwal               | **Karyawan**, **Shift**, **Dari**, **Ke**, **Hari kerja**, **Status**; seed jadwal `STC-00008`                                |
| Hari kehadiran           | Filter **ID karyawan**, **Dari**, **Ke**, **Status**; **Filter**; daftar kosong seed                                          |
| Pengecualian kehadiran   | Filter **ID karyawan**, **Tanggal kerja**, **Status**; **Filter**; daftar kosong seed                                         |
| Koreksi (tampilan admin) | Daftar koreksi tenant dengan **Tanggal kerja**, **Tipe koreksi**, **Status**, **Alasan** plus form permintaan koreksi sendiri |

:::

::: table {#tbl-screen-correction-form caption="Field form permintaan koreksi (swalayan)"}

| Field                      | Validasi dan perilaku                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| Tanggal kerja              | Tanggal wajib; tidak boleh masa depan; harus dalam jendela koreksi (bawaan 7 hari)                   |
| Tipe koreksi               | Missing check-in, Missing check-out atau Wrong time                                                  |
| Waktu punch yang diusulkan | Datetime wajib; nilai tidak valid mengalihkan dengan `VALIDATION_FAILED`                             |
| Alasan                     | Teks alasan wajib                                                                                    |
| Kirim                      | Membuat permintaan koreksi sendiri; duplikat pending tanggal/tipe sama → `CORRECTION_ALREADY_EXISTS` |
| Daftar                     | **Tanggal kerja**, **Tipe koreksi**, **Status**, **Alasan**; kosong _Belum ada permintaan koreksi_   |

:::

::: figure {#fig-auditor-attendance-shifts src="shot:auditor/id/desktop/attendance-shifts" alt="Tab Shift kehadiran menampilkan shift Day dan Night seed dengan waktu, istirahat dan toleransi terlambat" caption="Tab Shift kehadiran dengan definisi shift seed"}
:::

::: table {#tbl-screen-me-attendance caption="Field Kehadiran saya dan Cuti saya"}

| Layar / field     | Arti dan perilaku                                                                                                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kartu hari ini    | Tanggal dan zona waktu, state punch, **Check-in**, **Check-out**, **Bekerja**, **Terlambat**; seed _Belum punch_                                                                        |
| Form punch        | Selector **Mode kerja** (mis. Di kantor WFO), input **Foto kehadiran** (foto wajib), **Lintang**/**Bujur** opsional dengan catatan fallback manual, tombol **Check-in** / **Check-out** |
| Tautan            | **Permintaan koreksi**, **Cuti saya**                                                                                                                                                   |
| Riwayat kehadiran | Hari terhitung terbaru; kosong _Belum ada catatan kehadiran_                                                                                                                            |
| Kuota cuti        | Kartu Cuti Tahunan (12 tersedia), Cuti Sakit (0), Cuti Tanpa Bayar (0) dengan Periode 2026, Hak, Terpakai, Pending                                                                      |
| Cuti saya         | Kartu saldo cuti plus tabel **Permintaan cuti saya**; kosong _Belum ada permintaan cuti_; tanpa tombol ajukan karena `hris.leave.request` tidak ada                                     |

:::

## Layar penggajian dan slip gaji {#auditor-screen-payroll}

::: table {#tbl-screen-payroll caption="Halaman dan field penggajian"}

| Layar           | Field dan perilaku                                                                                                                                                                                                                                                                        |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Penggajian      | Kartu **Periode penggajian** (perusahaan, periode, cut-off, status, ditutup) dan **Proses penggajian** (periode, perusahaan, tipe, status, versi, karyawan, bruto, neto); state seed kosong; tanpa tombol buka/tutup/buat                                                                 |
| Detail proses   | Header _Proses penggajian · {periode}_ / _{perusahaan} · {tipe}_; versi, status, total, tabel varians, kartu nilai bulanan dengan pemberitahuan masker, kartu penyesuaian; tanpa tombol siklus                                                                                            |
| Penyesuaian     | **Proses**, **Karyawan**, **Tipe**, **Nominal**, **Alasan**, **Status**, **Dibuat**, **Diterapkan**; kosong _Belum ada penyesuaian_; tanpa tombol buat                                                                                                                                    |
| Slip gaji       | **Slip**, **Karyawan**, **Periode**, **Perusahaan**, **Status**, **Bruto**, **Neto**, **Aksi**; bruto/neto `••••`; kosong _Belum ada slip gaji_                                                                                                                                           |
| Detail slip     | **Karyawan**, **Periode**, **Nomor slip**, **Status**, **Bruto**, **Neto**, **Tanggal terbit**, **Tanggal bayar**, tabel potongan (**Komponen**, **Nominal**); pemberitahuan masker; **Kembali ke slip gaji**, **Tampilan cetak**; **Unduh dokumen** hanya bila akses dokumen mengizinkan |
| Slip gaji cetak | Perusahaan, periode, nomor slip, karyawan, status, bruto, baris potongan dan neto; pemberitahuan masker; **Kembali ke slip**, **Cetak**                                                                                                                                                   |
| Slip gaji saya  | Tabel sama tanpa kolom perusahaan; bantuan kosong _Slip gaji Anda akan muncul setelah penggajian difinalisasi_                                                                                                                                                                            |

:::

## Layar rekrutmen {#auditor-screen-hiring}

::: table {#tbl-screen-hiring caption="Halaman dan field rekrutmen"}

| Layar           | Field dan state seed                                                                                                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lowongan        | Filter status (semua, Draft, Open, On hold, Closed, Archived), **Cari lowongan**, kolom saat ada baris; kosong _Belum ada lowongan_; tanpa buat                                                                                                      |
| Detail lowongan | Judul, deskripsi, status, perusahaan, hiring manager, headcount, bagian pipeline dan scorecard; tanpa kontrol ubah/terbit/tutup                                                                                                                      |
| Pipeline        | Selector lowongan, kolom tahap dan kartu lamaran; kosong _Tidak ada lowongan untuk ditampilkan_ dengan **Ke lowongan**                                                                                                                               |
| Kandidat        | Filter **Lowongan**, **Tahap** (APPLIED, SCREENING, INTERVIEW, ASSESSMENT, USER_REVIEW, OFFER, HIRED), **Sumber** (CAREER_PORTAL, REFERRAL, JOB_BOARD, SOCIAL, OTHER), **Dari**, **Ke**, **Terapkan filter**, **Reset**; kosong _Tidak ada kandidat_ |
| Detail kandidat | Nama kandidat, kontak, lamaran dan tahap; tanpa kontrol pindah/konversi                                                                                                                                                                              |
| Wawancara       | Filter status (semua, Upcoming, Scheduled, Completed, No show, Cancelled); kosong _Tidak ada wawancara_; tanpa dialog jadwal                                                                                                                         |
| Penawaran       | Filter status (semua, Draft, Ready to send, Sent, Accepted, Declined, Expired), tabel penawaran, bagian **Template penawaran**; gaji ditawarkan bermasker saat ada baris; kosong _Tidak ada penawaran_ dan _Belum ada template penawaran_            |

:::

## Layar kinerja {#auditor-screen-performance}

::: table {#tbl-screen-performance caption="Halaman dan field kinerja"}

| Layar        | Field dan state seed                                                                                                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kinerja saya | Tab **Tujuan** (bawaan) dan **Hasil** terlihat; **Penilaian diri** dan **Rekan** mengalihkan ke 403; selector siklus; kosong _Belum ada siklus yang diterbitkan_ dengan **Kembali ke dasbor**                        |
| Kompetensi   | Tab **Hasil gap** / **Gap kompetensi**; kosong _Belum ada gap kompetensi_; tab frameworks dan mappings 403                                                                                                           |
| Karier       | Selector karyawan 12 label seed; panel **Kesiapan promosi** berisi karyawan, posisi, rating kinerja, masa kerja (tahun), rencana pengembangan terbuka, data hilang; **Jalur karier** kosong _Belum ada jalur karier_ |

:::

## Layar notifikasi {#auditor-screen-notifications}

::: table {#tbl-screen-notifications caption="Field dan state notifikasi"}

| Field        | Arti dan perilaku                                                                             |
| ------------ | --------------------------------------------------------------------------------------------- |
| Header       | `h1` Notifikasi, deskripsi _Pembaruan dan peringatan untuk akun Anda_                         |
| Filter       | **Semua** dan **Hanya belum dibaca**; tombol **Tandai semua dibaca**                          |
| Baris daftar | Judul, isi (atau _Tidak ada isi pesan_), lencana belum/sudah dibaca, tombol **Tandai dibaca** |
| State kosong | _Tidak ada notifikasi_ atau _Tidak ada notifikasi belum dibaca_; **Kembali ke dasbor**        |
| State error  | _Tidak dapat memuat notifikasi_ dengan **Coba lagi**                                          |
| Umpan balik  | Toast _Notifikasi ditandai dibaca._ dan _Semua notifikasi ditandai dibaca._                   |

:::

## Layar pengaturan {#auditor-screen-settings}

::: table {#tbl-screen-settings-cross caption="Halaman pengaturan — profil, kata sandi dan tampilan"}

| Halaman / field | Validasi dan perilaku                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profil          | **Nama** (2–120), **Email** (valid, unik), **Telepon** (maks 40), **Jabatan** (maks 120), **Simpan profil**; petunjuk email _Mengubah email mungkin memerlukan verifikasi_; toast _Profil diperbarui._        |
| Kata sandi      | **Kata sandi saat ini**, **Kata sandi baru**, **Konfirmasi kata sandi baru**, **Perbarui kata sandi**; konfirmasi harus sama; salah kata sandi saat ini → _Kata sandi Anda salah._; sukses mencabut sesi lain |
| Tampilan        | **Tema** (Terang/Gelap/Sistem), **Bahasa** (English/Bahasa Indonesia), grid kartu **Tema warna** dengan palet bawaan; perubahan disimpan di cookie                                                            |
| State tampilan  | Tanpa tombol simpan; kontrol berlaku langsung                                                                                                                                                                 |

:::

::: table {#tbl-screen-settings-security caption="Pengaturan keamanan — autentikasi dua faktor"}

| Elemen           | Perilaku                                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Status           | Lencana **Aktif** atau **Nonaktif**; state seed Nonaktif                                                                                      |
| Aksi aktifkan    | **Aktifkan 2FA** membuka dialog kata sandi; lalu QR dan secret manual; **Verifikasi kode** menerima 6 digit; sukses menampilkan kode cadangan |
| Aksi nonaktifkan | **Nonaktifkan 2FA** membuka dialog konfirmasi kata sandi lalu menonaktifkan                                                                   |
| Error            | _Kata sandi Anda salah_, _Kode itu tidak valid_, generik _Terjadi kesalahan. Coba lagi._                                                      |

:::

::: figure {#fig-auditor-settings-password src="shot:auditor/id/desktop/settings-password" alt="Form kata sandi pengaturan dengan field kata sandi saat ini, baru dan konfirmasi serta tombol Perbarui kata sandi" caption="Form pengaturan kata sandi"}
:::

## Halaman error {#auditor-screen-error-pages}

- **403 Akses ditolak** (`/403`) — judul _Akses ditolak_, teks _Anda tidak memiliki izin untuk melihat halaman ini_, tombol **Kembali ke dasbor**.
- **404 Halaman tidak ditemukan** — untuk key laporan tak dikenal, id record tak dikenal dan rute tak dikenal.
- **Sesi hilang** — proxy mengalihkan ke `/login?next=<path>`; setelah masuk path asli dipulihkan.
