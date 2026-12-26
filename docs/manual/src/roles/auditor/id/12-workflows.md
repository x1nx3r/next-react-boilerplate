# Alur kerja Auditor {#auditor-workflows}

Setiap tugas di bab ini dimulai dan berakhir dalam izin read-only Auditor. Bila
tugas membutuhkan aksi tulis, alur berakhir dengan serah terima ke peran
pemiliknya. Semua tangkapan layar memakai data demo hasil seed untuk
`auditor@example.com`.

## Masuk dan mengenali tampilan {#auditor-wf-start}

1. Buka `/login` dan masuk dengan `auditor@example.com` / `password` (lihat
   [Masuk ke aplikasi](#login)).
2. Aplikasi mengalihkan ke `/dashboard`. Pastikan menu akun menampilkan
   **Auditor** dan sidebar memuat sembilan grup pada [peta navigasi](#auditor-nav-map).
3. Ganti bahasa melalui pemilih bahasa sidebar atau **Pengaturan → Tampilan**;
   pilihan disimpan di cookie `locale` (`en` atau `id`).
4. Gunakan sidebar untuk membuka semua layar; item yang tidak boleh dipakai
   disembunyikan sehingga tidak ada tautan mati.

::: figure {#fig-auditor-dashboard src="shot:auditor/id/desktop/dashboard" alt="Dasbor Auditor dengan empat kartu statistik, grafik pengguna per peran, grafik pertumbuhan pengguna dan tabel pengguna terbaru" caption="Dasbor Auditor dengan total tenant hasil seed dan pengguna terbaru"}
:::

::: callout {type="tip" title="Gunakan pemilih bahasa untuk tinjauan dua bahasa"}
Panduan terbit dalam bahasa Inggris dan Indonesia. Mengganti bahasa aplikasi
mengubah label, tanggal dan pesan tanpa mengubah izin atau field bermasker.
:::

## Meninjau log audit {#auditor-wf-audit-log}

Log audit adalah jejak tenant append-only. Buka **Administrasi → Log audit**
(`/admin/audit`).

1. Baca pemberitahuan: _Catatan audit bersifat append-only dan tidak dapat
   diubah atau dihapus._
2. Persempit jejak dengan bilah filter: **Aktor** (pilih pengguna seed atau
   semua aktor), **Aksi** (kode aksi persis, misalnya `EXPORT_REQUESTED`),
   **Tipe entitas** (misalnya `User` atau `ReportExportJob`), **ID entitas**,
   **Dari** dan **Ke** (batas tanggal inklusif).
3. Pilih **Terapkan filter**. URL membawa filter sehingga halaman dapat
   ditandai atau dibagikan di dalam tenant. Pilih **Hapus** untuk mereset.
4. Di basis data seed belum ada audit event, sehingga tampil _Tidak ada audit
   event yang cocok dengan filter ini_ dan bantuan _Sesuaikan atau hapus filter_.
5. Bila event ada, tabel menampilkan **Terjadi**, **Aktor**, **Aksi**,
   **Entitas** dan kolom **Detail** dengan **Tampilkan detail**. Membuka baris
   menampilkan **Alasan**, **ID permintaan**, **Alamat IP**, **Sensitif**
   (Ya/Tidak), **Sebelum** dan **Sesudah**. Snapshot kosong menampilkan _Tanpa
   snapshot_. Kunci sensitif di dalam snapshot diganti `[REDACTED]`.
6. Gunakan paginasi bila lebih dari 50 event. Kursor kedaluwarsa atau tidak
   valid menampilkan _Kursor halaman kedaluwarsa; menampilkan halaman pertama_
   dan kembali ke halaman satu.

::: figure {#fig-auditor-audit-log src="shot:auditor/id/desktop/admin-audit" alt="Halaman log audit dengan filter aktor, aksi, tipe entitas, ID entitas, dari dan ke di atas tabel audit kosong" caption="Log audit dengan state kosong hasil seed dan pemberitahuan read-only"}
:::

::: figure {#fig-auditor-audit-filtered src="shot:auditor/id/desktop/admin-audit-filtered" alt="Log audit yang difilter dengan aksi EXPORT_REQUESTED dan tipe entitas ReportExportJob menampilkan hasil kosong" caption="Log audit setelah menerapkan filter aksi dan tipe entitas"}
:::

::: callout {type="warning" title="Tidak ada kontrol ubah atau hapus"}
Layar audit sengaja tidak menyediakan aksi buat, ubah atau hapus. Jangan
mencoba mengubah catatan audit lewat modul lain; semua mutasi bisnis diaudit di
sisi server.
:::

## Mengekspor audit event dari laporan {#auditor-wf-audit-export}

Layar log audit tidak memiliki tombol ekspor langsung. Ekspor audit memakai
pipeline laporan agar filter, masking, pelacakan job dan token unduhan sama
dengan laporan lain.

1. Buka **Laporan → Audit events** (`/reports/audit.events`) atau pilih
   **Laporan**, lalu kartu grup **Audit**.
2. Atur filter: **ID pengguna aktor**, **Aktor**, **Aksi**, **Tipe entitas**,
   **Entitas**, **ID entitas**, **Dari**, **Ke**, **Tanggal dari**, **Tanggal
   ke**, **Batas** (1–200, bawaan 200). Pilih **Terapkan filter**.
3. Laporan mengembalikan `auditEventId`, `occurredAt`, `action`, `entityType`,
   `entityId`, `actorUserId`, `companyId`, `requestId`, `sensitive`, `before`
   dan `after`. Kunci sensitif di `before`/`after` diredaksi.
4. Pilih **Ekspor**. Pilih CSV atau HTML lalu **Minta ekspor**. Aplikasi
   mengantrekan `ReportExportJob` dan mencatat `EXPORT_REQUESTED` di log audit.
5. Pantau job di **Ekspor**, lalu unduh artefak sebelum jendela retensi 24 jam
   berakhir. Alur yang sama dijelaskan di
   [Pantau ekspor dan unduh artefak](#auditor-wf-exports).

::: figure {#fig-auditor-report-audit-events src="shot:auditor/id/desktop/report-audit-events" alt="Laporan audit events dengan form filter, nol baris dan pesan state kosong" caption="Laporan audit events dengan filter dan hasil seed kosong"}
:::

::: callout {type="note" title="Ekspor audit adalah laporan sensitif"}
`audit.events` bertanda sensitif, sehingga pemeriksaan ekspor membutuhkan
`hris.report.export` dan `hris.export`. Auditor memiliki keduanya, jadi Ekspor
aktif; peran tanpa `hris.export` melihat alasan nonaktif _Laporan sensitif ini
juga memerlukan izin ekspor sensitif_.
:::

## Menjelajahi dan menjalankan laporan {#auditor-wf-reports}

1. Buka **Laporan** (`/reports`). Katalog mengelompokkan kartu per modul:
   Orang, Kehadiran & cuti, Penggajian, Rekrutmen, Kinerja, Identitas dan
   Audit. Semua 13 laporan seed terlihat karena Auditor memegang token baca
   setiap laporan.
2. Setiap kartu menampilkan judul, key laporan monospace, jumlah filter dan
   tombol **Buka laporan**.
3. Buka laporan. Aksi halaman: **Kembali ke laporan**, **Simpan tampilan** dan
   **Ekspor**.
4. Isi form filter. Hanya filter yang diizinkan definisi yang diterima; tanggal
   memakai pemilih tanggal, filter angka harus integer, rentang tanggal tidak
   boleh terbalik atau melebihi 366 hari.
5. Pilih **Terapkan filter** untuk memuat ulang hasil. Ringkasan menampilkan
   jumlah baris dan waktu **Per**. **Reset** mengosongkan form.
6. Filter tak dikenal menampilkan _Satu atau lebih filter laporan tidak
   diizinkan_ (`FILTER_NOT_ALLOWED`). Nilai tidak valid menampilkan _Beberapa
   isian tidak valid_ (`VALIDATION_FAILED`). Lihat
   [Pemecahan masalah Auditor](#auditor-troubleshooting).
7. Bila tidak ada baris, tabel diganti _Tidak ada baris yang cocok dengan
   filter ini_ dengan aksi **Hapus filter**.
8. Bila ada field bermasker, alert informasi menyebut field yang dihilangkan
   atau disamarkan. Sel bermasker tampil `••••`; kolom yang tidak boleh dibaca
   dihapus dari tabel dan disebut di alert.

::: figure {#fig-auditor-reports src="shot:auditor/id/desktop/reports" alt="Katalog laporan dengan 13 kartu dalam tujuh bagian modul" caption="Katalog laporan menampilkan 13 laporan seed per modul"}
:::

::: figure {#fig-auditor-report-directory src="shot:auditor/id/desktop/report-employee-directory" alt="Laporan direktori karyawan menampilkan alert field bermasker dan sel bermasker untuk baris selain diri" caption="Laporan direktori karyawan dengan masking dan alert field"}
:::

::: figure {#fig-auditor-report-leave-balances src="shot:auditor/id/desktop/report-leave-balances" alt="Laporan saldo cuti menampilkan baris saldo cuti seed untuk 12 karyawan demo" caption="Laporan saldo cuti dengan baris seed tanpa kolom bermasker"}
:::

### Referensi laporan dan matriks masking {#auditor-wf-report-reference}

Auditor dapat melihat dan mengekspor semua 13 laporan. Izin kolom dievaluasi
sebelum hasil query dikembalikan; kolom yang dihilangkan tidak ada di tabel dan
disebut di alert masking. Masking tingkat baris dapat mengganti sel dengan
`••••`.

::: table {#tbl-report-ref-1 caption="Referensi laporan — orang, kehadiran dan cuti"}

| Key laporan          | Token                  | Filter                                                                                                                        | Masking untuk Auditor                                                                                                                                                                                                                       | Baris seed |
| -------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `employee.directory` | `hris.employee.read`   | `q`, `orgUnitId`, `status`, `employmentTypeId`                                                                                | Kolom dihilangkan: `nik`, `npwp`, `bpjsKesehatanNo`, `bpjsTkNo`, `bankName`, `bankAccountNumber`, `bankAccountHolder`, `baseSalary`. Masking baris menyembunyikan sel identitas/kontak/administratif karyawan lain; baris sendiri terlihat. | 12         |
| `employee.headcount` | `hris.report.view`     | `orgUnitId`, `status`, `employmentTypeId`, `date`, `asOfDate`, `from`, `to`, `year`, `periodYear`                             | Tanpa kolom bermasker                                                                                                                                                                                                                       | 1          |
| `attendance.recap`   | `hris.attendance.read` | `employeeId`, `employee`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`, `status`                                | Tanpa kolom bermasker                                                                                                                                                                                                                       | 0          |
| `leave.balances`     | `hris.leave.read`      | `employeeId`, `employee`, `leaveTypeId`, `type`, `year`, `periodYear`                                                         | Tanpa kolom bermasker                                                                                                                                                                                                                       | 36         |
| `leave.recap`        | `hris.leave.read`      | `employeeId`, `employee`, `leaveTypeId`, `type`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`, `year` | Tanpa kolom bermasker                                                                                                                                                                                                                       | 0          |

:::

::: table {#tbl-report-ref-2 caption="Referensi laporan — penggajian, rekrutmen dan kinerja"}

| Key laporan                       | Token                        | Filter                                                                                                    | Masking untuk Auditor                                                          | Baris seed |
| --------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------- |
| `payroll.summary`                 | `hris.payroll.run.read`      | `companyId`, `periodId`, `runId`, `year`, `month`, `periodMonth`, `status`                                | Kolom dihilangkan: `gross`, `deductions`, `net`                                | 0          |
| `payroll.variance`                | `hris.payroll.run.read`      | `runId`, `currentRunId`, `companyId`                                                                      | Kolom dihilangkan: `current`, `previous`, `delta`, `deltaPct`, `flagged`       | 0          |
| `hiring.pipeline`                 | `hris.hiring.vacancy.read`   | `vacancyId`, `stage`, `source`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`      | Tanpa kolom bermasker                                                          | 0          |
| `hiring.candidates`               | `hris.hiring.candidate.read` | `vacancyId`, `stage`, `source`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`, `q` | `email` dan `phone` terlihat karena Auditor punya `hris.hiring.candidate.read` | 0          |
| `performance.rating_distribution` | `hris.report.view`           | `cycleId`, `cycle`, `orgUnitId`, `companyId`                                                              | `rating` terlihat karena Auditor punya `hris.performance.cycle.read`           | 0          |

:::

::: table {#tbl-report-ref-3 caption="Referensi laporan — kompetensi, identitas dan audit"}

| Key laporan                  | Token                                            | Filter                                                                                                            | Masking untuk Auditor                                | Baris seed |
| ---------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------- |
| `performance.competency_gap` | `hris.competency.gap.read`                       | `cycleId`, `cycle`, `orgUnitId`, `employeeId`, `employee`, `competencyId`, `status`                               | Tanpa kolom bermasker                                | 0          |
| `identity.access_review`     | `hris.identity.user.read` atau `hris.audit.read` | `view`, `type`, `kind`, `companyId`, `expiringWithinDays`, `withinDays`                                           | Tanpa kolom bermasker                                | 12         |
| `audit.events`               | `hris.audit.read`                                | `actorUserId`, `actor`, `action`, `entityType`, `entity`, `entityId`, `from`, `to`, `dateFrom`, `dateTo`, `limit` | Laporan sensitif; payload `before`/`after` diredaksi | 0          |

:::

::: figure {#fig-auditor-report-identity src="shot:auditor/id/desktop/report-identity-access-review" alt="Laporan tinjauan akses identitas menampilkan 12 pengguna demo dengan kode peran, cakupan dan tipe akun" caption="Tinjauan akses identitas dengan pengguna, peran dan tipe cakupan seed"}
:::

### Simpan dan terapkan tampilan {#auditor-wf-views}

- Pilih **Simpan tampilan**, isi nama dan visibilitas. Auditor tidak punya
  `hris.report.catalog.manage`, jadi dialog menampilkan _Berbagi tampilan
  memerlukan izin manajer katalog laporan_ dan tampilan disimpan Privat.
- Tampilan muncul di **Tampilan tersimpan** dengan **Terapkan**, **Ubah** dan
  **Hapus** untuk pemiliknya. **Terapkan** memuat ulang laporan dengan
  `?view=<id>` dan menampilkan lencana **Diterapkan** serta **Hapus tampilan**.
- Tampilan bersama pengguna lain muncul dengan _Dibagikan pengguna lain_ dan
  mengevaluasi cakupan serta masking Auditor saat diterapkan.
- Hapus membuka konfirmasi `AlertDialog`; tindakan ini tidak dapat dibatalkan.

## Pantau ekspor dan unduh artefak {#auditor-wf-exports}

1. Buka **Laporan → Ekspor** (`/exports`) atau pilih **Ekspor** di grup
   Laporan. Halaman mendaftar semua job ekspor tenant karena Auditor punya
   `hris.audit.read`.
2. Di seed tampil _Belum ada job ekspor_ dengan aksi **Minta ekspor** dan
   **Jelajahi laporan**.
3. Pilih **Minta ekspor** untuk membuka dialog. Pilih salah satu dari 13
   laporan dan format CSV atau HTML lalu **Minta ekspor**. Dari halaman laporan,
   laporan sudah tetap dan filter saat ini ikut ke job.
4. Job antre tampil dengan status **Antre**, **Berjalan**, **Siap**, **Gagal**
   atau **Kedaluwarsa**. Kolom tabel: **Laporan** (judul + key), **Format**,
   **Status**, **Baris**, **Diminta**, **Kedaluwarsa** dan **Aksi**. Job gagal
   menampilkan pesan error di bawah lencana.
5. Saat artefak siap, pilih **Unduh**. Aplikasi membuat token bertanda tangan
   berlaku 5 menit dan mengunduh `/api/v1/files/<token>`; jejak audit mencatat
   `EXPORT_DOWNLOADED`. Sebelum siap tombol nonaktif dengan _Artefak ekspor
   belum siap_; setelah retensi habis tampil _Artefak ekspor ini telah
   kedaluwarsa_.
6. Gunakan **Job lebih baru** dan **Job lebih lama** untuk paginasi 20 job per
   halaman; footer menampilkan _Menampilkan {count} job_.
7. Artefak kedaluwarsa setelah retensi ekspor (bawaan 24 jam);
   `EXPORT_EXPIRED` (410) dan `URL_EXPIRED` dijelaskan di
   [Pemecahan masalah Auditor](#auditor-troubleshooting).

::: figure {#fig-auditor-exports src="shot:auditor/id/desktop/exports" alt="Pusat job ekspor menampilkan aksi Minta ekspor dan Jelajahi laporan dengan state job kosong" caption="Pusat job ekspor dengan state kosong hasil seed"}
:::

::: callout {type="warning" title="Unduhan berumur pendek"}
URL bertanda tangan kedaluwarsa setelah 5 menit dan artefak setelah jendela
retensi. Jangan menempelkan URL bertanda tangan ke tiket atau chat; minta token
baru dari halaman Ekspor.
:::

## Membaca akun identitas, peran dan tinjauan akses {#auditor-wf-identity}

1. Buka **Administrasi → Pengguna** (`/admin/users`). Tabel menampilkan email,
   nama, tipe akun, status, lencana peran, kode karyawan dan aksi. Untuk
   Auditor kolom karyawan menampilkan `••••` bagi akun lain dan kode sendiri
   `STC-00011`; sel Aksi kosong karena manajemen pengguna butuh
   `hris.identity.user.manage`.
2. Filter **Cari pengguna**, **Status** (menunggu aktivasi, aktif, ditangguhkan,
   dicabut) dan **Tipe akun**, lalu **Terapkan filter** atau **Hapus**. Pilih
   **Refresh** untuk menjalankan `refreshIdentityUsersAction`. Filter
   `SUSPENDED` hasil seed menampilkan _Tidak ada pengguna yang cocok_.
3. Buka **Administrasi → Peran** (`/admin/roles`). Tabel menampilkan 12 peran
   sistem/tenant dengan kode, jenis, deskripsi, jumlah izin, jumlah pengguna dan
   aksi **Lihat peran**.
4. Pilih **Lihat peran** untuk `HRIS-ROLE-011` membuka detail read-only: kode,
   jenis, 28 izin, 1 pengguna, catatan peran sistem dan izin per modul. Tidak
   ada kontrol ubah atau hapus.
5. Untuk populasi tinjauan akses, buka **Laporan → Tinjauan akses identitas**
   (`/reports/identity.access_review`). Laporan menampilkan pengguna dengan
   peran, tipe cakupan, ID perusahaan, tanda kedaluwarsa dan tanggal
   kedaluwarsa, serta dapat diekspor CSV/HTML.
6. **Cakupan akses** (`/admin/access`) tidak tersedia; butuh
   `hris.identity.access.manage` dan mengalihkan ke `/403`.

::: figure {#fig-auditor-users src="shot:auditor/id/desktop/admin-users" alt="Halaman Pengguna dengan filter cari, status dan tipe akun serta tabel pengguna dengan kode karyawan bermasker" caption="Daftar pengguna identitas dengan kode karyawan bermasker dan aksi read-only"}
:::

::: figure {#fig-auditor-roles src="shot:auditor/id/desktop/admin-roles" alt="Daftar peran menampilkan peran sistem dan tenant dengan jumlah izin, pengguna dan aksi Lihat peran" caption="Katalog peran dengan 12 peran seed"}
:::

## Memeriksa direktori karyawan bermasker {#auditor-wf-directory}

1. Buka **Orang → Direktori** (`/people`). Bilah filter menyediakan **Cari**,
   **Unit organisasi** dan **Status** dengan **Terapkan** dan **Hapus**.
2. Karena Auditor bukan HR, bukan manajer dan hanya subjek data karyawannya
   sendiri, setiap baris lain menampilkan `••••` di semua kolom. Baris sendiri
   menampilkan `STC-00011`, `Auditor`, `Engineering` dan `Active`. Pemberitahuan
   berbunyi _Beberapa kolom disamarkan untuk peran Anda_.
3. Pilih **Auditor** untuk membuka `/people/<id-sendiri>`. Halaman profil
   menampilkan tab **Profil**, **Timeline**, **Dokumen** dan **Onboarding**.
   Semua dapat dibaca karena Auditor punya `hris.timeline.read`,
   `hris.document.read` dan `hris.onboarding.read`; tidak ada kontrol unggah,
   ubah atau selesai tugas. Alert menyebut field statutori dan bank yang
   bermasker: NIK, NPWP, nomor BPJS Kesehatan, nomor BPJS Ketenagakerjaan, nama
   bank, nomor rekening dan pemilik rekening.
4. Membuka karyawan lain menampilkan daftar field bermasker lengkap dan nilai
   `••••`. Tautan direktori tetap dapat dipakai, tetapi tidak ada nilai asli
   yang dirender.
5. Gunakan filter unit organisasi dan status untuk memastikan cakupan;
   direktori seed berisi 12 karyawan. Paginasi memakai **Sebelumnya** dan
   **Berikutnya** 20 baris per halaman.

::: figure {#fig-auditor-people src="shot:auditor/id/desktop/people" alt="Direktori karyawan dengan kolom bermasker, pemberitahuan masking dan baris Auditor sendiri terlihat" caption="Direktori karyawan bermasker dengan baris sendiri terlihat dan rekan bermasker"}
:::

::: figure {#fig-auditor-me-profile src="shot:auditor/id/desktop/me-profile" alt="Halaman Profil saya dengan ringkasan karyawan read-only, field statutori dan bank bermasker serta pemberitahuan read-only" caption="Profil saya menampilkan ringkasan karyawan Auditor sendiri secara read-only"}
:::

## Meninjau struktur organisasi {#auditor-wf-org}

1. Buka **Orang → Organisasi** (`/organization`). Tiga tab tersedia: **Pohon
   organisasi**, **Posisi** dan **Master data** (`hris.org.read`,
   `hris.position.read`, `hris.master.read`).
2. Pohon menampilkan unit seed: Engineering (12 karyawan), Platform, Platform
   Team, Product dan Product Team.
3. **Posisi** menampilkan judul, unit organisasi, job family, level, grade,
   status dan okupansi untuk 5 posisi seed. **Master data** memilih Job family
   dan menampilkan kode, nama, peringkat, induk, deskripsi dan status.
4. Tidak ada tombol buat, ubah atau arsip karena Auditor tidak punya
   `hris.org.manage`, `hris.position.manage` dan `hris.master.manage`.

::: figure {#fig-auditor-organization src="shot:auditor/id/desktop/organization" alt="Tab pohon organisasi dengan unit seed Engineering, Platform, Platform Team, Product dan Product Team" caption="Pohon organisasi dengan unit seed dan jumlah karyawan"}
:::

## Membaca penggajian, slip gaji dan penyesuaian {#auditor-wf-payroll}

1. Buka **Penggajian → Periode & proses** (`/payroll`). Di seed kedua kartu
   menampilkan _Belum ada periode penggajian_ dan _Belum ada proses penggajian_.
   Bila data ada, tabel periode menampilkan perusahaan, periode, tanggal
   cut-off, status dan tanggal ditutup; tabel proses menampilkan periode,
   perusahaan, tipe, status, versi, karyawan, bruto dan neto.
2. Buka **Penggajian → Penyesuaian** (`/payroll/adjustments`). Riwayat
   menampilkan proses, karyawan, tipe, nominal, alasan, status, tanggal dibuat
   dan diterapkan. Tidak ada tombol **Buat penyesuaian**.
3. Buka **Penggajian → Slip gaji** (`/payroll/payslips`) atau **Saya → Slip
   gaji saya**. Deskripsi menyatakan _Nominal disamarkan bila peran Anda tidak
   dapat melihat gaji_. Auditor tidak punya `hris.salary.view`, sehingga bruto
   dan neto bermasker (`••••`) di daftar dan detail slip menampilkan _Nominal
   slip gaji disamarkan untuk peran Anda._ Detail potongan disembunyikan.
4. Detail slip (`/payroll/payslips/[id]`) menampilkan karyawan, periode, nomor
   slip, status, bruto, neto, tanggal terbit/bayar dan tabel potongan; tampilan
   cetak (`/payslips/[id]`) menampilkan total bermasker yang sama dengan
   kontrol **Cetak**. Keduanya butuh `hris.payroll.payslip.read`.
5. Detail proses (`/payroll/runs/[id]`) berisi ringkasan proses, varians dan
   nilai bulanan. Nominal nilai bulanan bermasker tanpa `hris.salary.view`;
   tidak ada kontrol hitung, verifikasi, setujui, tanda tangan, finalisasi,
   bayar atau penyesuaian.
6. Serahkan pertanyaan penggajian ke Petugas Penggajian; Auditor hanya dapat
   mengutip agregat laporan bermasker.

::: figure {#fig-auditor-payroll src="shot:auditor/id/desktop/payroll" alt="Halaman Penggajian dengan kartu periode dan proses kosong serta tanpa tombol manajemen" caption="Periode dan proses penggajian dengan state kosong hasil seed"}
:::

::: figure {#fig-auditor-payroll-payslips src="shot:auditor/id/desktop/payroll-payslips" alt="Halaman Slip gaji menjelaskan masking nominal dan menampilkan state kosong hasil seed" caption="Daftar slip gaji dengan pemberitahuan masking dan state kosong"}
:::

## Meninjau konteks kehadiran dan kehadiran pribadi {#auditor-wf-attendance}

1. Buka **Orang → Kehadiran** (`/attendance`). Tab **Situs**, **Shift** dan
   **Jadwal** bersifat read-only. Baris seed menampilkan situs STC HQ, shift
   Day dan Night, serta satu jadwal untuk `STC-00008 — Software Engineer`.
   Tidak ada dialog buat atau arsip.
2. Subhalaman kehadiran tersedia di header: **Hari kehadiran**
   (`/attendance/days`), **Koreksi kehadiran** (`/attendance/corrections`) dan
   **Pengecualian kehadiran** (`/attendance/exceptions`). Semua punya filter dan
   daftar seed kosong.
3. **Kehadiran saya** (`/me/attendance`) menampilkan kartu punch hari ini,
   kontrol check-in/check-out, pemilih mode kerja, syarat foto kehadiran,
   lintang/bujur opsional, riwayat kehadiran dan kartu kuota cuti (Cuti Tahunan
   12 tersedia, Cuti Sakit 0, Cuti Tanpa Bayar 0).
4. **Cuti saya** (`/me/leave`) menampilkan tiga saldo cuti yang sama dan daftar
   permintaan kosong. Aksi **Ajukan permintaan cuti** tidak ada karena Auditor
   tidak punya `hris.leave.request`; `/me/leave/new` mengalihkan ke `/403`.
5. Form koreksi di `/me/attendance/corrections` dan `/attendance/corrections`
   adalah swalayan. Mengirim koreksi mencatat permintaan koreksi kehadiran
   sendiri; ini bukan aksi approval.

::: figure {#fig-auditor-attendance src="shot:auditor/id/desktop/attendance" alt="Halaman administrasi kehadiran dengan tab Situs, Shift dan Jadwal menampilkan baris situs seed" caption="Administrasi kehadiran dengan tab situs, shift dan jadwal seed"}
:::

::: figure {#fig-auditor-attendance-corrections src="shot:auditor/id/desktop/attendance-corrections" alt="Halaman koreksi kehadiran dengan form permintaan koreksi dan daftar permintaan kosong" caption="Halaman koreksi kehadiran dengan form swalayan"}
:::

::: figure {#fig-auditor-me-attendance src="shot:auditor/id/desktop/me-attendance" alt="Halaman Kehadiran saya dengan kartu punch hari ini, riwayat kehadiran dan tiga kartu kuota cuti" caption="Kehadiran saya dengan kartu punch dan saldo cuti seed"}
:::

::: figure {#fig-auditor-me-leave src="shot:auditor/id/desktop/me-leave" alt="Halaman Cuti saya dengan kartu saldo cuti dan daftar permintaan kosong" caption="Cuti saya dengan saldo seed dan tanpa aksi buat permintaan"}
:::

## Membaca data rekrutmen {#auditor-wf-hiring}

1. **Rekrutmen → Lowongan** (`/hiring/vacancies`) memfilter status (Draft, Open,
   On hold, Closed, Archived) dan pencarian. Seed tidak membuat lowongan;
   state kosong mengundang HR/Rekrutmen membuatnya. Auditor tidak melihat
   tombol buat.
2. **Pipeline** (`/hiring/pipeline`) menampilkan pemilih lowongan dan papan
   kosong saat tidak ada lowongan. **Kandidat** (`/hiring/candidates`) memfilter
   lowongan, tahap, sumber dan rentang tanggal. **Wawancara**
   (`/hiring/interviews`) memfilter status dan flag upcoming.
3. **Penawaran** (`/hiring/offers`) mendaftar penawaran dan bagian **Template
   penawaran**; keduanya kosong di seed. Bila penawaran ada, gaji yang
   ditawarkan bermasker karena Auditor tidak punya `hris.salary.view`.
4. Detail kandidat menampilkan profil, lamaran dan tahap; tidak ada aksi pindah,
   jadwal, scorecard, penawaran atau konversi.

::: figure {#fig-auditor-hiring-vacancies src="shot:auditor/id/desktop/hiring-vacancies" alt="Halaman Lowongan dengan filter status, kolom cari dan state lowongan kosong seed" caption="Daftar lowongan dengan filter read-only dan state kosong seed"}
:::

::: figure {#fig-auditor-hiring-offers src="shot:auditor/id/desktop/hiring-offers" alt="Halaman Penawaran dengan filter status, tabel penawaran kosong dan bagian template penawaran kosong" caption="Halaman penawaran dengan filter status dan state kosong seed"}
:::

## Membaca data kinerja dan karier {#auditor-wf-performance}

1. **Kinerja saya** (`/performance/my`) terbuka di tab **Tujuan**. Auditor juga
   dapat membuka tab **Hasil**. Tab **Penilaian diri** dan **Rekan** mengalihkan
   ke `/403` karena tidak ada `hris.performance.assessment.self` dan `peer`.
   Seed tidak punya siklus terbit sehingga tampil _Belum ada siklus yang
   diterbitkan_.
2. **Kompetensi** (`/performance/competency`) membuka tab **Hasil gap**
   (`hris.competency.gap.read`). Tab **Framework** dan **Pemetaan** mengalihkan
   ke `/403`. State seed menampilkan belum ada gap.
3. **Karier** (`/performance/career`) mendaftar 12 karyawan di pemilih dan
   menampilkan kesiapan promosi deskriptif untuk karyawan terpilih (bawaan
   `STC-00011 — Auditor`): data tidak cukup, posisi, rating kinerja, masa kerja,
   rencana pengembangan terbuka dan gap kompetensi. Jalur karier kosong di
   seed. Tidak ada yang memicu promosi.
4. Administrasi siklus (`/performance`), detail siklus
   (`/performance/cycles/[id]`), tinjauan tim (`/performance/team`) dan rencana
   pengembangan (`/performance/development`) mengalihkan ke `/403`.

::: figure {#fig-auditor-performance-my src="shot:auditor/id/desktop/performance-my" alt="Halaman Kinerja saya dengan state kosong belum ada siklus terbit dan aksi kembali ke dasbor" caption="Kinerja saya dengan state kosong siklus seed"}
:::

::: figure {#fig-auditor-performance-career src="shot:auditor/id/desktop/performance-career" alt="Halaman Karier dengan pemilih karyawan menampilkan Auditor dan kesiapan promosi deskriptif" caption="Kesiapan karier untuk data karyawan Auditor"}
:::

## Memakai notifikasi {#auditor-wf-notifications}

1. Buka **Pekerjaan → Notifikasi** (`/notifications`). Filter **Semua** atau
   **Hanya belum dibaca**.
2. Akun seed tidak punya notifikasi sehingga state kosong berbunyi _Tidak ada
   notifikasi_ dan menawarkan **Kembali ke dasbor**.
3. Bila notifikasi ada, setiap baris menampilkan judul, isi, status baca dan
   **Tandai dibaca** (`markNotificationReadAction`). **Tandai semua dibaca**
   memanggil `markAllNotificationsReadAction` dan melaporkan jumlah di toast.
4. Gagal memuat menampilkan _Tidak dapat memuat notifikasi_ dengan **Coba lagi**.

::: figure {#fig-auditor-notifications src="shot:auditor/id/desktop/notifications" alt="Halaman Notifikasi dengan filter Semua dan Hanya belum dibaca, tombol Tandai semua dibaca dan state kosong" caption="Notifikasi dengan filter dan state kosong seed"}
:::

## Memperbarui pengaturan akun dan keamanan {#auditor-wf-settings}

1. **Pengaturan → Profil** (`/settings/profile`) mengubah nama, email, telepon
   dan jabatan akun sendiri. Nama 2–120 karakter, email harus valid, telepon
   maksimal 40 dan jabatan maksimal 120. Mengubah email mereset verifikasi dan
   mengirim email verifikasi; email duplikat menghasilkan _Email itu sudah
   dipakai_. Pilih **Simpan profil** dan lihat toast _Profil diperbarui._
2. **Pengaturan → Kata sandi** (`/settings/password`) memerlukan kata sandi
   saat ini, baru dan konfirmasi; konfirmasi harus sama dan kata sandi baru
   memenuhi aturan panjang. Mengirim mencabut sesi lain dan menampilkan _Kata
   sandi diperbarui._; kata sandi saat ini salah menampilkan _Kata sandi Anda
   salah._
3. **Pengaturan → Tampilan** (`/settings/appearance`) mengatur Tema (Terang,
   Gelap, Sistem), Bahasa (English / Bahasa Indonesia) dan tema warna. Palet
   bawaan dipakai untuk tangkapan layar panduan.
4. **Pengaturan → Keamanan** (`/settings/security`) mengelola autentikasi dua
   faktor. **Aktifkan 2FA** meminta kata sandi, menampilkan QR dan secret
   manual, lalu memverifikasi kode 6 digit dan menampilkan kode cadangan.
   **Nonaktifkan 2FA** meminta konfirmasi kata sandi. Error: _Kata sandi Anda
   salah_ atau _Kode itu tidak valid_.
5. Ini pengaturan akun sendiri; mengubahnya tidak memberi izin bisnis baru.

::: figure {#fig-auditor-settings-profile src="shot:auditor/id/desktop/settings-profile" alt="Form profil Pengaturan dengan field nama, email, telepon dan jabatan serta tombol Simpan profil" caption="Form pengaturan profil untuk akun Auditor"}
:::

::: figure {#fig-auditor-settings-appearance src="shot:auditor/id/desktop/settings-appearance" alt="Pengaturan tampilan dengan toggle tema, pilihan bahasa dan kartu tema warna" caption="Pengaturan tampilan dengan kontrol tema, bahasa dan tema warna"}
:::

::: figure {#fig-auditor-settings-security src="shot:auditor/id/desktop/settings-security" alt="Halaman pengaturan keamanan menampilkan autentikasi dua faktor nonaktif dan tombol Aktifkan 2FA" caption="Pengaturan keamanan dengan kontrol autentikasi dua faktor"}
:::

## Tinjauan dasbor {#auditor-wf-dashboard}

Dasbor adalah titik awal Auditor. Empat kartu statistik menampilkan total
pengguna, pengguna aktif, menunggu persetujuan dan peran (nilai seed 12, 12, 0
dan 12), grafik **Pengguna per peran**, grafik **Pertumbuhan pengguna (30
hari)** dan tabel **Pengguna terbaru** dengan nama, peran, status dan tanggal
dibuat. **Lihat semua pengguna** membuka `/admin/users`. Dasbor tidak
menyediakan aksi tulis.

## Serah terima lintas modul {#auditor-wf-handoffs}

Auditor mengamati dan mengekspor bukti; peran lain bertindak atasnya.

::: table {#tbl-auditor-handoffs caption="Serah terima lintas modul dari Auditor"}

| Situasi                                     | Auditor melakukan                                                                 | Serah terima                                            | Peran pemilik                   |
| ------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------- |
| Event identitas mencurigakan di log audit   | Filter, buka detail, ekspor audit.events                                          | Buat/ubah pengguna atau peran atau selidiki akses       | Admin Tenant                    |
| Masalah pengecualian atau koreksi kehadiran | Baca `/attendance/exceptions`, `/attendance/corrections`, ekspor attendance.recap | Setujui atau putuskan koreksi                           | Admin Kehadiran / manajer       |
| Pertanyaan saldo atau permintaan cuti       | Baca `/me/leave`, `leave.balances`, `leave.recap`                                 | Ajukan, batalkan atau setujui cuti                      | Karyawan, manajer, HR Head      |
| Data karyawan tampak kurang/keliru          | Baca profil bermasker dan direktori                                               | Perbaiki karyawan, event, dokumen atau tugas onboarding | HR Admin                        |
| Pertanyaan varians gaji atau nominal slip   | Baca laporan bermasker, detail proses, metadata slip                              | Jalankan siklus penggajian atau sesuaikan bayaran       | Petugas Penggajian / Keuangan   |
| Pertanyaan kandidat atau penawaran          | Baca lowongan, kandidat, wawancara, penawaran                                     | Pindah tahap, jadwalkan wawancara, buat/kirim penawaran | Recruiter / Hiring Manager      |
| Data gap kompetensi atau karier             | Baca gap kompetensi dan kesiapan karier                                           | Buat rencana, pemetaan, framework atau siklus           | HR Admin / manajer              |
| Job ekspor gagal atau kedaluwarsa           | Baca status dan error di Ekspor; minta ekspor baru                                | Perbaiki penyimpanan/job runner atau izin               | Admin Tenant / operasi platform |
| Temuan tinjauan akses                       | Jalankan `identity.access_review` dan ekspor                                      | Sesuaikan peran, cakupan atau status pengguna           | Admin Tenant                    |
| Notifikasi butuh tindakan                   | Buka notifikasi dan tandai dibaca                                                 | Selesaikan tugas terkait                                | Peran pemilik tugas             |

:::

## Daftar periksa penutupan harian {#auditor-wf-checklist}

1. Pastikan sesi berperan Auditor dan cakupan TENANT.
2. Tinjau `/admin/audit` dengan filter aksi/entitas yang relevan dan ekspor
   `audit.events` bila perlu bukti.
3. Periksa `/exports` untuk job antre, gagal atau hampir kedaluwarsa dan unduh
   artefak siap sebelum retensi 24 jam.
4. Tinjau `identity.access_review` untuk penetapan yang akan kedaluwarsa.
5. Periksa ringkasan penggajian, daftar slip dan pengecualian kehadiran untuk
   anomali; ingat nominal sensitif bermasker.
6. Pastikan ekspektasi `/403` untuk tautan dari peran lain sebelum melaporkan
   cacat.
