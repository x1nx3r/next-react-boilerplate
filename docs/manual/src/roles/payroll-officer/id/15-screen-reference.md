# Referensi layar {#payroll-officer-screens}

Bab ini adalah tur layar per kolom untuk setiap layar yang dapat dijangkau
Petugas Payroll, beserta rute yang tidak dapat dibukanya. Setiap bagian
mencantumkan rute, penjaga, kolom dalam urutan baca, aksi beserta token
izinnya, serta status memuat, kosong, galat, nonaktif, dan 403. Aturan navigasi
bersama ada di [Navigasi dan model izin](#navigation-and-permissions).

## Dasbor {#payroll-officer-screen-dashboard}

**Rute** `/dashboard` · **Penjaga** fallback pribadi saat `hris.identity.user.read` tidak ada (Petugas Payroll tidak memilikinya) · **Navigasi** Beranda → Dasbor.
**Kolom.** Header **Dasbor** dengan deskripsi **Ringkasan tim dan akses Anda.** dan aksi **Profil**. Kartu profil: inisial avatar, label **Profil**, nama tampilan **Payroll Officer**, email `payroll@example.com`, lencana peran **Payroll**, lencana status **Aktif**. Baris detail: **Jabatan** (`Payroll Specialist`) dan **Telepon** (`—`). Tiga kartu statistik: **Peran** (`Payroll`), **Status** (`Aktif`), **Keamanan** (`Nonaktif`). Tombol **Profil**, **Kata sandi**, **Keamanan**. Kartu/grafik admin dan pengguna terbaru tidak dirender untuk peran ini.
**Status.** Memuat: kerangka rute aplikasi dari `src/app/(app)/loading.tsx`. Kosong: tidak berlaku (pengguna sesi selalu ada). Galat: batas galat segmen aplikasi. Nonaktif: tidak ada kontrol mutasi. 403: `/dashboard` tidak pernah mengalihkan; tanpa `hris.identity.user.read` ia merender tampilan pribadi ini.

## Periode dan proses penggajian {#payroll-officer-screen-payroll}

**Rute** `/payroll` · **Penjaga** `hris.payroll.period.read` ATAU `hris.payroll.run.read` · **Navigasi** Penggajian → Periode & proses.
**Kolom.** Header **Penggajian** dengan deskripsi **Kelola periode, proses, tinjauan, persetujuan, slip gaji, dan penyesuaian pasca-final penggajian.** Kartu **Periode penggajian** memiliki **Buka periode** (`hris.payroll.period.manage`, tersembunyi tanpa token atau saat tidak ada perusahaan dalam cakupan) dan tabel saat ada baris: **Perusahaan**, **Periode**, **Tanggal cut-off**, **Status**, **Ditutup pada**, **Aksi** (**Tutup periode** untuk baris TERBUKA saat `period.manage`, selain itu `—`). Kartu **Proses penggajian** memiliki **Buat proses** (`hris.payroll.run.execute`; nonaktif saat belum ada periode) dan tabel saat ada baris: **Periode**, **Perusahaan**, **Jenis**, **Status**, **Versi**, **Karyawan**, **Bruto**, **Bersih**, **Aksi** (**Lihat proses**). Nominal dirender dalam mata uang perusahaan `IDR` karena `hris.salary.view` dipegang.
**Dialog.** **Buka periode**: **Perusahaan** (`STC — STC`), **Bulan periode** (tipe month, default `2026-01`), **Tanggal cut-off** (opsional, petunjuk **Opsional. Default ke hari terakhir bulan.**), **Zona waktu** (opsional, placeholder `Asia/Jakarta`, petunjuk **Opsional. Default ke zona waktu perusahaan.**), **Batal**, **Buka periode**. **Tutup periode**: alert **Tutup periode penggajian ini?** dengan deskripsi **Menutup {periodMonth} akan mengambil snapshot populasi dan mengunci periode.** serta **Batal** / **Tutup periode**. **Buat proses**: **Periode** (label opsi `{Bulan Tahun} · {Perusahaan} · {Status}` dengan petunjuk **Proses reguler memerlukan periode yang ditutup.**), **Jenis proses** (`Reguler` / `Khusus`), **Alasan** (hanya untuk Khusus, petunjuk **Wajib untuk proses khusus.**), **Batal**, **Buat proses**.
**Status.** Memuat: `src/app/(app)/payroll/loading.tsx`. Kosong: **Belum ada periode penggajian** / **Buka periode untuk mulai menyiapkan proses penggajian.** dan **Belum ada proses penggajian** / **Tutup periode, lalu buat proses untuk menghitung penggajian.** Galat: batas `payroll/error.tsx` atau toast (`CONFLICT_STATE`, `VALIDATION_FAILED`, `NOT_FOUND`, `FORBIDDEN_SCOPE`). Nonaktif: **Buka periode** tersembunyi tanpa `period.manage`; **Buat proses** nonaktif tanpa periode; **Tutup periode** hanya tampil untuk baris TERBUKA dan `period.manage`. 403: tanpa kedua token baca mengalihkan ke `/403`.

## Detail proses penggajian {#payroll-officer-screen-run-detail}

**Rute** `/payroll/runs/[id]` · **Penjaga** `hris.payroll.run.read` · **Dijangkau dari** **Lihat proses** di `/payroll`.
**Kolom.** Header **Proses penggajian · {period}** dengan deskripsi `{company} · {type}` dan **Kembali ke periode & proses**. Lima kartu statistik: **Status** (dengan petunjuk **Versi: N**), **Karyawan**, **Bruto**, **Bersih**, **Persetujuan keuangan** (waktu atau `—`). Kartu **Kontrol alur kerja**: tombol **Hitung**, **Verifikasi**, **Setujui**, **Persetujuan keuangan**, **Finalkan**, **Catat pembayaran** dikondisikan oleh token, status, dan pemisahan tugas; kontrol terblokir dirender nonaktif dengan baris alasan. Kartu **Snapshot populasi**: **Karyawan** (`STC-000NN — Name`), **Kelayakan** (`Memenuhi syarat`, `Dikecualikan`, `Karyawan baru`, `Mengundurkan diri`), **Waktu snapshot**. Kartu **Tinjauan karyawan**: **Karyawan**, **Kelayakan**, **Komponen** (kode dan nominal, sufiks `(prorata)`), **Bruto**, **Potongan**, **Biaya pemberi kerja**, **Bersih**; nominal tanpa samaran karena `hris.salary.view`. Kartu **Varians**: **Karyawan**, **Komponen**, **Saat ini**, **Sebelumnya**, **Selisih**, **Selisih %**, **Tanda**; deskripsi **Dibandingkan dengan proses final sebelumnya untuk perusahaan ini.** dengan **Ambang: 10%.** dan tautan **Buka proses sebelumnya** bila ada. Kartu **Nilai bulanan** (`hris.payroll.monthlyvalue.read`): **Karyawan**, **Tanggal berlaku**, **Metode**, **Komponen**, **Total**. Kartu **Penyesuaian**: **Karyawan**, **Jenis**, **Nominal**, **Alasan**, **Status**, **Dibuat pada**, plus **Buat penyesuaian** saat `hris.payroll.adjust` dan proses FINAL atau DIBAYAR.
**Dialog.** **Verifikasi**: **Catatan** (opsional) dan **Verifikasi**. **Setujui / Persetujuan keuangan / Finalkan / Hitung**: dialog konfirmasi dengan judul dan deskripsi terkait; finalkan menampilkan versi yang diharapkan. **Catat pembayaran**: **Nominal dibayar** (default ke total bersih), **Referensi pembayaran** (placeholder **Referensi transfer bank**), **Status percobaan** (`Berhasil` / `Gagal` / `Dikembalikan`), **Batal** / **Catat pembayaran**.
**Status.** Memuat: `payroll/runs/[id]/loading.tsx`. Kosong: **Tidak ada snapshot populasi** / **Snapshot ditulis saat proses dibuat.**, **Tidak ada karyawan dalam proses ini** / **Snapshot populasi proses kosong.**, **Tidak ada baris varians** / **Varians muncul setelah ada proses final sebelumnya untuk dibandingkan.**, **Tidak ada baris nilai bulanan** / **Nilai bulanan memerlukan kompensasi berlaku di periode tersebut.**, **Tidak ada penyesuaian untuk proses ini** / **Buat penyesuaian setelah proses difinalkan atau dibayar.**; `Tidak ada aksi alur kerja yang tersedia untuk peran Anda pada tahap ini.` bila tidak ada langkah yang berlaku. Galat: `payroll/runs/[id]/error.tsx` atau toast; id tidak dikenal merender 404; proses di luar cakupan mengalihkan `/403`; versi basi menampilkan `CONFLICT_STATE`. Nonaktif: langkah tersembunyi bila token/status tidak ada dan nonaktif dengan alasan bila diblokir pemisahan tugas; semua tombol nonaktif saat aksi siklus tertunda. 403: tanpa `run.read` atau proses di luar cakupan mengalihkan `/403`.

## Penyesuaian {#payroll-officer-screen-adjustments}

**Rute** `/payroll/adjustments` · **Penjaga** `hris.payroll.adjustment.read` ATAU `hris.payroll.adjust` · **Navigasi** Penggajian → Penyesuaian.
**Kolom.** Header **Penyesuaian penggajian** dengan deskripsi **Buat dan lacak penyesuaian penggajian pasca-final.** Kartu **Riwayat penyesuaian** dengan deskripsi **Penyesuaian tetap menunggu sampai alur kerjanya disetujui dan diterapkan.** Tabel: **Proses** (tautan ke proses saat `run.read`), **Karyawan**, **Jenis** (`Pendapatan` / `Potongan`), **Nominal** (tanpa samaran dengan `salary.view`), **Alasan**, **Status** (`Menunggu persetujuan`, `Disetujui`, `Ditolak`, `Diterapkan`), **Dibuat pada**, **Diterapkan pada**. Tombol **Buat penyesuaian** membuka dialog: **Proses** (opsi `{periode} · {perusahaan} · {jenis} · {status}`), **Karyawan** (karyawan snapshot; teks bantu kosong **Proses ini tidak memiliki karyawan snapshot.**), **Jenis penyesuaian**, **Nominal** (placeholder `500000`), **Alasan**, **Batal**, **Buat penyesuaian**.
**Status.** Memuat: `payroll/loading.tsx`. Kosong: **Belum ada penyesuaian** / **Buat penyesuaian dari proses yang sudah final atau dibayar.**; tombol nonaktif dengan teks bantu **Finalkan atau bayar proses sebelum membuat penyesuaian pasca-final.** saat belum ada proses FINAL/DIBAYAR. Galat: `payroll/error.tsx` atau `FormAlert` di dialog (`ADJUSTMENT_ALREADY_EXISTS`, `VALIDATION_FAILED`, `CONFLICT_STATE`, `FORBIDDEN_SCOPE`). Nonaktif: kirim dialog nonaktif saat proses terpilih tidak memiliki karyawan; **Buat penyesuaian** tersembunyi tanpa `hris.payroll.adjust`. 403: tanpa kedua token mengalihkan `/403`.

## Slip gaji {#payroll-officer-screen-payslips}

**Rute** `/payroll/payslips` · **Penjaga** `hris.payroll.payslip.read` · **Navigasi** Penggajian → Slip gaji.
**Kolom.** Header **Slip gaji** dengan deskripsi **Slip gaji dalam cakupan Anda. Nominal disembunyikan bila peran Anda tidak dapat melihat gaji.** Tabel saat ada baris: **Slip** (nomor atau `—`), **Karyawan**, **Periode**, **Perusahaan**, **Status** (`Dibuat`, `Diterbitkan`, `Dibayar`, `Gagal`, `Dicabut`), **Bruto**, **Bersih**, **Aksi** (**Lihat**, **Cetak**). Baris pemberitahuan samaran muncul saat ada baris dengan field disamarkan; untuk peran ini nominal tanpa samaran.
**Status.** Memuat: `payroll/loading.tsx`. Kosong: **Belum ada slip gaji** / **Slip gaji dibuat saat proses penggajian difinalkan.** Galat: batas `payroll/error.tsx`. Nonaktif: tidak berlaku. 403: tanpa `payslip.read` mengalihkan `/403`.

## Detail slip gaji {#payroll-officer-screen-payslip-detail}

**Rute** `/payroll/payslips/[id]` · **Penjaga** `hris.payroll.payslip.read` · **Dijangkau dari** **Lihat**.
**Kolom.** Header **Slip gaji {number}** dengan deskripsi `{employee} · {period}`; aksi **Kembali ke slip gaji**, **Tampilan cetak** dan, hanya saat tanpa samaran + `documentId` + `hris.document.read`, **Unduh dokumen** (tersembunyi untuk peran ini). Kartu **Ringkasan slip gaji**: **Karyawan**, **Periode**, **Nomor slip gaji**, **Status**, **Bruto**, **Bersih**, **Diterbitkan pada**, **Dibayar pada**. Kartu **Potongan**: **Komponen**, **Nominal** atau **Tidak ada potongan tercatat.**
**Status.** Memuat: `payroll/loading.tsx`. Kosong: **Tidak ada potongan tercatat.** Galat: `payroll/error.tsx`; id tidak dikenal 404; perusahaan lain `FORBIDDEN_SCOPE` → `/403`. Nonaktif: Unduh tersembunyi tanpa token dokumen; peran tersamar melihat `••••` dan **Nominal slip gaji disembunyikan untuk peran Anda.** 403: tanpa `payslip.read` atau slip gaji di luar cakupan mengalihkan `/403`.

## Slip gaji cetak {#payroll-officer-screen-printable-payslip}

**Rute** `/payslips/[id]` · **Penjaga** `hris.payroll.payslip.read` · **Dijangkau dari** **Tampilan cetak** atau **Cetak**.
**Kolom.** Header **Slip gaji cetak** dengan deskripsi nama perusahaan; aksi **Kembali ke slip gaji** dan **Cetak** (cetak peramban). Judul kartu **Perusahaan: {name}** dengan deskripsi `{periode} · {nomorSlip}`. Ringkasan: **Karyawan**, **Periode**, **Status**, **Nomor slip gaji**. Tabel **Keterangan** / **Nominal**: **Bruto**, setiap baris komponen potongan (atau samaran), **Bersih**. Catatan kaki **Dihasilkan dari proses penggajian final. Nominal ditampilkan dalam mata uang perusahaan.**
**Status.** Memuat: `payslips/[id]/loading.tsx`. Kosong: tanpa potongan tetap merender baris Bruto dan Bersih. Galat: `payslips/[id]/error.tsx`; id tidak dikenal 404; di luar cakupan `/403`. Nonaktif: kontrol cetak tersembunyi di media cetak (`print:hidden`). 403: tanpa `payslip.read` mengalihkan `/403`.

## Katalog laporan {#payroll-officer-screen-reports}

**Rute** `/reports` · **Penjaga** `hris.report.view` · **Navigasi** Laporan → Laporan.
**Kolom.** Header **Laporan** dengan deskripsi **Jelajahi katalog laporan berdasarkan modul. Hanya laporan dalam cakupan izin Anda yang ditampilkan.** Grup dengan kartu: **Karyawan → Jumlah karyawan** (`employee.headcount`, 9 filter), **Penggajian → Ringkasan gaji** (`payroll.summary`, 7 filter) dan **Varians gaji** (`payroll.variance`, 3 filter), **Kinerja → Distribusi rating kinerja** (`performance.rating_distribution`, 4 filter). Setiap kartu memiliki **Buka laporan**.
**Status.** Memuat: `reports/loading.tsx`. Kosong: **Tidak ada laporan tersedia** / **Peran Anda saat ini tidak memiliki laporan yang dapat dilihat.** (tidak diharapkan untuk peran ini). Galat: `reports/error.tsx`. Nonaktif: tidak berlaku. 403: tanpa `report.view` mengalihkan `/403`.

## Detail laporan {#payroll-officer-screen-report-detail}

**Rute** `/reports/[key]` · **Penjaga** `hris.report.view` plus izin definisi · **Dijangkau dari** **Buka laporan**.
**Kolom.** Header judul laporan; aksi **Kembali ke laporan**, **Simpan tampilan** (saat hasil dimuat) dan **Ekspor** (`hris.report.export`; nonaktif dengan alasan untuk laporan sensitif). Baris alasan di bawah header saat ekspor tidak tersedia. Kartu **Filter** dengan hanya filter yang didukung, **Terapkan filter**, **Atur ulang**. Baris hasil: `N baris` dan **Per {time}**. Peringatan samaran **Beberapa field disamarkan untuk peran Anda** dengan `Nilai yang tidak dapat dibaca peran Anda dihilangkan: {fields}`. Kartu **Tampilan tersimpan**: nama tampilan, lencana **Pribadi** / **Dibagikan** / **Dibagikan oleh pengguna lain**, lencana **Diterapkan** saat dipilih, **Diperbarui {time}**, **Terapkan**, **Ubah**, **Hapus** untuk tampilan milik sendiri; dialog **Simpan tampilan** **Nama tampilan** (maks 120, placeholder **mis. Staf Jakarta aktif**) dan **Visibilitas** (`Pribadi`, dengan catatan berbagi karena `hris.report.catalog.manage` tidak ada). Keterangan tabel **Hasil {report}** dengan kolom per laporan. Dialog ekspor: **Laporan** (judul tetap saat dibuka dari laporan), **Format** `CSV` / `HTML`, **Minta ekspor**.
**Kolom per laporan.** **Jumlah karyawan** (filter: **ID unit organisasi**, **Status**, **ID jenis kepegawaian**, **Tanggal**, **Per tanggal**, **Dari**, **Sampai**, **Tahun**, **Tahun periode**; kolom: **Month**, **Org Unit Id**, **Org Unit Code**, **Org Unit Name**, **Status**, **Employment Type Id**, **Employment Type Code**, **Headcount**; ekspor aktif). **Ringkasan gaji** (filter: **ID perusahaan**, **ID periode**, **ID run**, **Tahun**, **Bulan**, **Bulan periode**, **Status**; kolom: **Run Id**, **Company Id**, **Company Name**, **Company Code**, **Period Id**, **Period Month**, **Status**, **Finalized At**, **Employee Count**, **Gross**, **Deductions**, **Net**; ekspor nonaktif). **Varians gaji** (filter: **ID run**, **ID run saat ini**, **ID perusahaan**; kolom: **Run Id**, **Previous Run Id**, **Employee Id**, **Component Code**, **Current**, **Previous**, **Delta**, **Delta Pct**, **Flagged**; ekspor nonaktif). **Distribusi rating kinerja** (filter: **ID siklus**, **Siklus**, **ID unit organisasi**, **ID perusahaan**; kolom: **Cycle Id**, **Cycle Name**, **Org Unit Id**, **Org Unit Code**, **Org Unit Name**, **Rating** disamarkan, **Count**; ekspor nonaktif).
**Status.** Memuat: `reports/[key]/loading.tsx`. Kosong: **Tidak ada baris yang cocok** / **Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.** dengan **Hapus filter** saat filter aktif; **Belum ada tampilan tersimpan** / **Simpan filter saat ini untuk digunakan kembali nanti.** Galat: kunci tidak dikenal merender 404; galat filter menampilkan **Filter tidak diterima** dan kesalahan yang diselesaikan; batas galat untuk galat lain. Nonaktif: **Ekspor** nonaktif dengan **Laporan sensitif ini juga memerlukan izin ekspor sensitif.** pada tiga laporan sensitif; opsi **Dibagikan** tidak ada di visibilitas; **Hapus** hanya untuk tampilan sendiri. 403: tanpa `report.view` atau izin definisi mengalihkan `/403`.

::: figure {#fig-po-report-mobile src="assets/screenshots/id/mobile/report-payroll-summary.webp" alt="Tampilan seluler laporan Ringkasan gaji yang menampilkan aksi header, kolom filter, dan status hasil kosong bertumpuk dalam satu kolom" caption="Laporan Ringkasan gaji pada viewport seluler (390 × 844)"}

:::

## Ekspor {#payroll-officer-screen-exports}

**Rute** `/exports` · **Penjaga** `hris.report.view` DAN (`hris.report.export` ATAU `hris.audit.read`) · **Navigasi** Laporan → Ekspor.
**Kolom.** Header **Ekspor** dengan deskripsi **Pantau pekerjaan ekspor, unduh artefak yang siap, dan lihat waktu kedaluwarsanya.** Aksi **Kembali ke laporan** dan **Minta ekspor** (aktif; pemilih laporan hanya menawarkan **Jumlah karyawan**). Tabel: **Laporan** (judul dan kunci bertitik), **Format** (`CSV` / `HTML`), **Status** (`Dalam antrean`, `Berjalan`, `Siap`, `Gagal`, `Kedaluwarsa`), **Baris** (`—` atau jumlah), **Diminta**, **Kedaluwarsa**, **Aksi** (**Unduh**). Footer **Menampilkan {count} pekerjaan** dan paginasi **Pekerjaan lebih baru** / **Pekerjaan lebih lama** / nomor halaman. Dialog permintaan: **Laporan**, **Format**, **Minta ekspor**.
**Status.** Memuat: `exports/loading.tsx`. Kosong: **Belum ada pekerjaan ekspor** / **Minta ekspor dari laporan atau dari halaman ini.** dengan **Jelajahi laporan**. Galat: `exports/error.tsx`; kegagalan unduh toast **Artefak ekspor ini sudah kedaluwarsa.** atau **Artefak ekspor belum siap.**; permintaan tidak tersedia menampilkan **Anda memerlukan izin untuk meminta ekspor.** atau **Tidak ada laporan yang tersedia untuk diekspor.** Nonaktif: **Unduh** hanya aktif untuk pekerjaan `DONE` yang siap dan belum kedaluwarsa; **Minta ekspor** nonaktif tanpa `report.export` atau opsi yang dapat diekspor. 403: tanpa `report.view` atau kedua token ekspor/audit mengalihkan `/403`.

## Persetujuan {#payroll-officer-screen-approvals}

**Rute** `/approvals` · **Penjaga** sesi aktif dan salah satu `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` (dipegang: `hris.payroll.run.approve`); tanpa itu mengalihkan `/403` · **Navigasi** Pekerjaan → Persetujuan.
**Kolom.** Header **Persetujuan** dengan deskripsi **Tinjau tugas cuti dan kehadiran yang ditugaskan kepada Anda.** Toggle filter **Menunggu** / **Selesai** (`?status=PENDING|COMPLETED`). Kartu menampilkan jenis permintaan (**Permintaan cuti** atau **Koreksi kehadiran**), jatuh tempo, lencana status alur kerja, kolom permintaan (**Jenis cuti**, **Tanggal**, **Hari**, **Status**, **Alasan** atau **Tanggal kerja**, **Jenis koreksi**, **Waktu yang diusulkan**, **Status**, **Alasan**), **Dibuat** dan tautan **Tinjau** ke `/approvals/[id]`. Hanya tugas cuti dan koreksi kehadiran yang didaftar.
**Status.** Memuat: `approvals/loading.tsx`. Kosong: **Tidak ada persetujuan untuk ditinjau** / **Tugas yang ditugaskan kepada Anda tampil di sini saat permintaan membutuhkan keputusan.** Galat: `approvals/error.tsx`; kueri status tidak valid menampilkan alert formulir `VALIDATION_FAILED`. Nonaktif: tidak ada tugas proses penggajian yang didaftar di layar ini. 403: tanpa sesi mengalihkan `/login`; `/approvals/[id]` mengalihkan `/403` untuk peran ini karena penjaga detail/token keputusan memerlukan `hris.leave.approve` atau persetujuan koreksi kehadiran.

## Notifikasi {#payroll-officer-screen-notifications}

**Rute** `/notifications` · **Penjaga** sesi aktif (tanpa token izin) · **Navigasi** Pekerjaan → Notifikasi dan lonceng bilah atas.
**Kolom.** Header **Notifikasi** dengan deskripsi **Pembaruan dan peringatan untuk akun Anda.** Toggle filter **Semua** / **Belum dibaca** dan **Tandai semua dibaca** (nonaktif saat belum dibaca nol). Setiap baris: bilah aksen belum dibaca atau status, subjek atau **Notifikasi**, isi atau **Tidak ada isi pesan.**, waktu, lencana **Belum dibaca** / **Sudah dibaca**, **Tandai dibaca** untuk baris belum dibaca. Footer **{count} notifikasi** dan paginasi.
**Status.** Memuat: `notifications/loading.tsx`. Kosong: **Tidak ada notifikasi** / **Semua beres. Peringatan baru akan muncul di sini.** dengan **Kembali ke dasbor**; mode belum dibaca menampilkan **Tidak ada notifikasi belum dibaca** / **Anda sudah membaca semua notifikasi.** dan **Tampilkan semua notifikasi**. Galat: `notifications/error.tsx` menampilkan **Gagal memuat notifikasi** / **Terjadi kesalahan saat memuat notifikasi Anda. Coba lagi.** dan **Coba lagi**; tandai baca basi mengembalikan **Notifikasi ini sudah tidak berstatus belum dibaca.** Nonaktif: **Tandai semua dibaca** nonaktif saat belum dibaca nol. 403: tanpa sesi mengalihkan `/login`; pengguna hanya melihat notifikasi miliknya sendiri.

## Pengalihan pengaturan {#payroll-officer-screen-settings-root}

**Rute** `/settings` · **Penjaga** sesi · **Perilaku** mengalihkan ke `/settings/profile`; tidak ada konten atau token izin.

## Pengaturan profil {#payroll-officer-screen-settings-profile}

**Rute** `/settings/profile` · **Penjaga** sesi aktif · **Navigasi** menu akun → Profil dan navigasi samping Pengaturan.
**Kolom.** Header bersama **Pengaturan** / **Kelola profil dan preferensi Anda.** dengan navigasi samping **Profil**, **Kata sandi**, **Tampilan**, **Keamanan**. Kartu **Profil** / **Perbarui informasi pribadi Anda.** dengan **Nama** (2–120), **Email** (valid; petunjuk **Mengubah email mungkin memerlukan verifikasi.**), **Telepon** (maks 40), **Jabatan** (maks 120) dan **Simpan profil**. Mengubah email menghapus verifikasi dan mengirim email verifikasi; email duplikat mengembalikan **Email itu sudah dipakai.**
**Status.** Memuat: kerangka rute aplikasi. Kosong: kolom terisi dari sesi; kolom opsional dapat kosong. Galat: `FormAlert` di kartu (`errors.emailInUse`, `validation.nameLength`, `validation.email`, `errors.unexpected`). Nonaktif: **Simpan profil** nonaktif saat tertunda. 403: tanpa sesi mengalihkan `/login`; tidak ada token izin selain sesi.

::: figure {#fig-po-settings-profile src="assets/screenshots/id/desktop/settings-profile.webp" alt="Layar pengaturan Profil yang menampilkan kolom Nama, Email, Telepon, dan Jabatan dengan tombol Simpan profil" caption="Formulir pengaturan profil untuk payroll@example.com"}

:::

## Pengaturan kata sandi {#payroll-officer-screen-settings-password}

**Rute** `/settings/password` · **Penjaga** sesi aktif · **Navigasi** menu akun → Kata sandi dan navigasi samping Pengaturan.
**Kolom.** Kartu **Kata sandi** / **Gunakan kata sandi yang kuat dan tidak dipakai ulang.** dengan **Kata sandi saat ini**, **Kata sandi baru** (8–128), **Konfirmasi kata sandi baru**, dan **Perbarui kata sandi**. Perubahan berhasil mencabut sesi lain dan toast **Kata sandi diperbarui.**
**Status.** Memuat: kerangka rute aplikasi. Kosong: input kosong. Galat: `FormAlert` **Kata sandi Anda salah.** atau pesan kolom terjemahan (`validation.required`, `validation.passwordLength`, `validation.passwordMismatch`, `errors.tooManyRequests`). Nonaktif: kirim nonaktif saat mengirim. 403: tanpa sesi mengalihkan `/login`.

::: figure {#fig-po-settings-password src="assets/screenshots/id/desktop/settings-password.webp" alt="Layar pengaturan Kata sandi dengan input kata sandi saat ini, kata sandi baru, dan konfirmasi kata sandi baru serta tombol Perbarui kata sandi" caption="Formulir pengaturan kata sandi"}

:::

## Pengaturan tampilan {#payroll-officer-screen-settings-appearance}

**Rute** `/settings/appearance` · **Penjaga** sesi aktif · **Navigasi** menu akun → Tampilan dan navigasi samping Pengaturan.
**Kolom.** Kartu **Tampilan** / **Pilih tampilan aplikasi.** dengan toggle **Tema** (`Terang`, `Gelap`, `Sistem`), pilih **Bahasa** (`English`, `Bahasa Indonesia`; menulis cookie `locale` dan memuat ulang), dan kisi **Tema warna** berisi kartu palet yang dihasilkan (default **Stripe**; deskripsi **Pilih palet untuk mode terang dan gelap. Default-nya adalah palet bergaya Stripe.**).
**Status.** Memuat: kerangka rute aplikasi. Kosong: tidak berlaku; preferensi disimpan di cookie (`theme`, `color-theme`, `locale`). Galat: tidak ada permukaan galat formulir; penulisan bahasa gagal membiarkan locale saat ini. Nonaktif: pilih bahasa nonaktif saat tertunda. 403: tanpa sesi mengalihkan `/login`.

::: figure {#fig-po-settings-appearance src="assets/screenshots/id/desktop/settings-appearance.webp" alt="Layar pengaturan Tampilan dengan toggle tema, pilih bahasa, dan kisi kartu tema warna yang dimulai dengan Stripe" caption="Pengaturan tampilan dengan pemilih tema, bahasa, dan tema warna"}

:::

## Pengaturan keamanan {#payroll-officer-screen-settings-security}

**Rute** `/settings/security` · **Penjaga** sesi aktif · **Navigasi** menu akun → Keamanan dan navigasi samping Pengaturan.
**Kolom.** Kartu **Keamanan** / **Lindungi akun Anda dengan autentikasi dua faktor.** dengan lencana keadaan **Autentikasi dua faktor** (**Aktif** / **Nonaktif**; Nonaktif pada seed) serta **Aktifkan 2FA** / **Nonaktifkan 2FA**. Dialog aktifkan: **Konfirmasi kata sandi Anda.**, **Aktifkan 2FA**; lalu kode QR dengan **Pindai kode QR ini dengan aplikasi autentikator Anda.**, **Atau masukkan rahasia ini secara manual.**, **Simpan kode cadangan ini di tempat aman. Setiap kode hanya bisa dipakai sekali.**, **Kode 6 digit**, **Verifikasi kode**. Dialog nonaktifkan: **Konfirmasi kata sandi Anda.**, **Nonaktifkan 2FA**.
**Status.** Memuat: kerangka rute aplikasi. Kosong: status nonaktif pada seed bersih. Galat: **Kata sandi Anda salah.** atau **Kode itu tidak valid.**; dialog tidak tertutup saat galat. Nonaktif: verifikasi nonaktif sampai 6 digit; kirim nonaktif saat kata sandi kosong atau tertunda. 403: tanpa sesi mengalihkan `/login`.

::: figure {#fig-po-settings-security src="assets/screenshots/id/desktop/settings-security-annotated.annotated.webp" alt="Layar pengaturan Keamanan dengan kartu autentikasi dua faktor dibingkai 1 dan tombol Aktifkan 2FA" caption="Pengaturan keamanan dengan autentikasi dua faktor nonaktif (1)"}

:::

## Rute di luar cakupan dan tidak terjangkau {#payroll-officer-unreachable}

CLI cakupan mengklasifikasikan 36 rute sebagai tidak terjangkau untuk peran ini.
Rute tersebut dicantumkan di sini dengan token penjaganya agar pembaca dapat
memastikan batasnya; tidak ada yang merupakan layar pembayaran atau penggajian
yang seharusnya dijangkau peran ini.

::: table {#tbl-po-unreachable caption="Rute yang tidak dapat dijangkau Petugas Payroll"}

| Rute                                   | Token penjaga atau catatan             | Hasil untuk peran ini                                        |
| -------------------------------------- | -------------------------------------- | ------------------------------------------------------------ |
| `/admin/access`                        | `hris.identity.access.manage`          | `/403`                                                       |
| `/admin/audit`                         | `hris.audit.read`                      | `/403`                                                       |
| `/admin/roles`                         | `hris.identity.role.read`              | `/403`                                                       |
| `/admin/roles/[id]`                    | `hris.identity.role.read`              | `/403`                                                       |
| `/admin/users`                         | `hris.identity.user.read`              | `/403`                                                       |
| `/approvals/[id]`                      | `hris.leave.approve` (penjaga cakupan) | `/403` kecuali pemohon/penerima tugas; tanpa token keputusan |
| `/attendance`                          | `hris.attendance.read`                 | `/403`                                                       |
| `/attendance/corrections`              | `hris.attendance.read`                 | `/403`                                                       |
| `/attendance/days`                     | `hris.attendance.read`                 | `/403`                                                       |
| `/attendance/exceptions`               | `hris.attendance.read`                 | `/403`                                                       |
| `/corrections/[correctionId]/decision` | `hris.attendance.correction.approve`   | `/403`                                                       |
| `/corrections/bulk`                    | `hris.attendance.correction.admin`     | `/403`                                                       |
| `/hiring/candidates`                   | `hris.hiring.candidate.read`           | `/403`                                                       |
| `/hiring/candidates/[id]`              | `hris.hiring.candidate.read`           | `/403`                                                       |
| `/hiring/interviews`                   | `hris.hiring.application.manage`       | `/403`                                                       |
| `/hiring/offers`                       | `hris.hiring.offer.manage`             | `/403`                                                       |
| `/hiring/pipeline`                     | `hris.hiring.vacancy.read`             | `/403`                                                       |
| `/hiring/vacancies`                    | `hris.hiring.vacancy.read`             | `/403`                                                       |
| `/hiring/vacancies/[id]`               | `hris.hiring.vacancy.read`             | `/403`                                                       |
| `/me/attendance`                       | `hris.attendance.read`                 | `/403`; nav tersembunyi                                      |
| `/me/attendance/corrections`           | tanpa token (khusus sesi)              | tidak tertaut; grup Saya tersembunyi                         |
| `/me/leave`                            | `hris.leave.read`                      | `/403`; nav tersembunyi                                      |
| `/me/leave/new`                        | `hris.leave.request`                   | `/403`; nav tersembunyi                                      |
| `/me/profile`                          | `hris.self.read`                       | `/403`; nav tersembunyi                                      |
| `/organization`                        | `hris.org.read`                        | `/403`                                                       |
| `/people`                              | `hris.employee.read`                   | `/403`                                                       |
| `/people/[id]`                         | `hris.employee.read`                   | `/403`                                                       |
| `/people/new`                          | `hris.employee.create`                 | `/403`                                                       |
| `/performance`                         | `hris.performance.cycle.manage`        | `/403`                                                       |
| `/performance/career`                  | `hris.careerpath.manage`               | `/403`                                                       |
| `/performance/competency`              | `hris.competency.gap.read`             | `/403`                                                       |
| `/performance/cycles/[id]`             | `hris.performance.cycle.manage`        | `/403`                                                       |
| `/performance/development`             | `hris.developmentplan.manage`          | `/403`                                                       |
| `/performance/my`                      | `hris.performance.cycle.read`          | `/403`                                                       |
| `/performance/team`                    | `hris.performance.cycle.read`          | `/403`                                                       |
| `/settings`                            | tanpa token (pengalihan)               | mengalihkan ke `/settings/profile` (dapat dipakai)           |

:::
