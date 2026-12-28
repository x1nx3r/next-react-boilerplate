# Referensi layar {#finance-analyst-screens}

Bab ini mendokumentasikan setiap layar yang dapat dijangkau Analis Keuangan,
field demi field dan keadaan demi keadaan. Label dikutip dalam bahasa Indonesia
seperti yang dirender locale `id`; edisi bahasa Inggris mengutip padanan locale
`en`. Setiap layar memakai tata letak bersama: sidebar dengan grup dan item
terlihat, bilah atas dengan jejak navigasi, lonceng notifikasi, dan pengalih
bahasa, serta area konten dengan satu `h1` dari header halaman.

## Dasbor {#finance-analyst-screen-dashboard}

`/dashboard` terbuka setelah masuk. Karena Analis Keuangan memegang
`hris.identity.user.read`, cabang dasbor penuh yang dirender, bukan fallback
profil saja.

::: table {#tbl-fin-screen-dashboard caption="Wilayah dan field dasbor"}

| Wilayah / field           | Nilai dan perilaku yang dirender                                                                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman            | Judul `Dasbor`, deskripsi `Ringkasan tim dan akses Anda.`, aksi **Lihat semua pengguna** menuju `/admin/users`                                                                                                            |
| Kartu statistik           | `Total pengguna` 12, `Pengguna aktif` 12, `Menunggu persetujuan` 0, `Peran` 12 pada basis hasil seed; angka memakai pemformat locale                                                                                      |
| Grafik pengguna per peran | Judul `Pengguna per peran`, subjudul `Akun dikelompokkan berdasarkan peran.`; batang per peran dengan jumlah pengguna (satu batang bernilai 2 untuk HRD / Admin SDM karena HR Admin dan HR Head berbagi peran, lainnya 1) |
| Grafik pertumbuhan        | Judul `Pertumbuhan pengguna (30 hari)`, subjudul `Akun yang dibuat dalam 30 hari terakhir.`; garis pendaftaran harian 30 hari terakhir                                                                                    |
| Tabel pengguna terbaru    | Judul `Pengguna terbaru`, aksi `Lihat semua pengguna`; kolom `Nama` (inisial avatar, nama, email), `Peran`, `Status`, `Dibuat`; lima akun terakhir; teks kosong `Belum ada pengguna.`                                     |
| Bilah atas                | Lonceng notifikasi, pengalih bahasa menampilkan `Bahasa Indonesia`, tombol tema; footer sidebar menampilkan `Finance Analyst` / `Finance`                                                                                 |

:::

Grafik adalah visual hanya baca; hover menampilkan nilai dan halaman responsif
(kartu bertumpuk di ponsel). Statistik adalah hitungan seluruh tenant dari kueri
dasbor, bukan filter perusahaan.

## Notifikasi {#finance-analyst-screen-notifications}

`/notifications` mencantumkan notifikasi dalam aplikasi yang dialamatkan ke
pengguna yang masuk. Analis Keuangan tidak memiliki notifikasi hasil seed,
sehingga keadaan kosong dirender saat masuk pertama kali.

::: table {#tbl-fin-screen-notifications caption="Kontrol dan field layar Notifikasi"}

| Wilayah / field             | Nilai dan perilaku yang dirender                                                                                                                                                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman              | Judul `Notifikasi`, deskripsi `Pembaruan dan peringatan untuk akun Anda.`                                                                                                                                                                                   |
| Kontrol filter              | Grup berlabel `Filter notifikasi` dengan tautan **Semua** dan **Belum dibaca** (`?unreadOnly=1`); yang aktif memakai gaya tombol sekunder                                                                                                                   |
| Tandai semua dibaca         | Tombol `Tandai semua dibaca`; nonaktif saat jumlah belum dibaca 0; memanggil `markAllNotificationsReadAction` dan toast `Semua notifikasi ditandai sudah dibaca.`                                                                                           |
| Item notifikasi             | Judul (`subject`, cadangan `Notifikasi`), isi (`body`, cadangan `Tidak ada isi pesan.`), stempel waktu format tanggal-waktu locale, lencana `Belum dibaca` (status `SENT`) atau `Sudah dibaca` (status `READ`), tepi kiri dan latar redup saat belum dibaca |
| Tandai dibaca               | Tombol per item `Tandai dibaca` pada item belum dibaca; toast `Notifikasi ditandai sudah dibaca.`; konflik memunculkan `Notifikasi ini sudah tidak berstatus belum dibaca.`                                                                                 |
| Keadaan kosong (semua)      | Ikon lonceng mati, `Tidak ada notifikasi`, `Semua beres. Peringatan baru akan muncul di sini.`, tombol **Kembali ke dasbor**                                                                                                                                |
| Keadaan kosong belum dibaca | `Tidak ada notifikasi belum dibaca`, `Anda sudah membaca semua notifikasi.`, tombol **Tampilkan semua notifikasi**                                                                                                                                          |
| Paginasi                    | `{count} notifikasi`, tautan nomor halaman dengan aria-label `Halaman {page}`, **Sebelumnya** dan **Berikutnya**; ukuran halaman `50` (`NOTIFICATIONS_PAGE_SIZE`)                                                                                           |

:::

::: figure {#fig-fin-notifications-annotated src="assets/screenshots/id/desktop/notifications-annotated.annotated.webp" alt="Halaman Notifikasi beranotasi dengan kotak bernomor di sekitar filter Semua dan Belum dibaca, tombol Tandai semua dibaca yang nonaktif, dan keadaan kosong dengan Kembali ke dasbor" caption="Filter notifikasi, kontrol tandai semua, dan keadaan kosong hasil seed" width="100%"}
:::

::: figure {#fig-fin-notifications-mobile src="assets/screenshots/id/mobile/notifications.webp" alt="Tampilan ponsel halaman Notifikasi dengan bilah atas ringkas dan kartu keadaan kosong" caption="Notifikasi pada viewport ponsel" width="100%"}
:::

## Periode dan proses penggajian {#finance-analyst-screen-payroll}

`/payroll` merender kartu **Periode penggajian** dan **Proses penggajian**
karena Analis Keuangan memegang `hris.payroll.period.read` dan
`hris.payroll.run.read`. Kontrol **Buka periode**, **Tutup periode**, **Buat
proses**, dan **Hitung** tidak ada karena peran tidak memegang token kelola/eksekusi
terkait.

::: table {#tbl-fin-screen-payroll caption="Bagian, kolom, dan keadaan halaman Penggajian"}

| Wilayah / field        | Nilai dan perilaku yang dirender                                                                                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman         | Judul `Penggajian`, deskripsi `Kelola periode, proses, tinjauan, persetujuan, slip gaji, dan penyesuaian pasca-final penggajian.`                                                                          |
| Kartu periode          | Judul `Periode penggajian`, deskripsi `Buka periode bulanan, lalu tutup untuk mengambil snapshot populasi yang memenuhi syarat.`; tanpa tombol **Buka periode**                                            |
| Kolom tabel periode    | `Perusahaan`, `Periode` (label bulan), `Tanggal cut-off`, lencana `Status` (`Terbuka`/`Ditutup`), `Ditutup pada` (zona waktu perusahaan), `Aksi` (`—` pada baris karena peran tidak dapat menutup periode) |
| Keadaan kosong periode | `Belum ada periode penggajian` / `Buka periode untuk mulai menyiapkan proses penggajian.`                                                                                                                  |
| Kartu proses           | Judul `Proses penggajian`, deskripsi `Siklus perhitungan, verifikasi, persetujuan, dan pembayaran setiap proses.`; tanpa tombol **Buat proses**                                                            |
| Kolom tabel proses     | `Periode`, `Perusahaan`, `Jenis` (`Reguler`/`Khusus`), lencana `Status`, `Versi`, `Karyawan`, `Bruto`, `Bersih`, `Aksi` dengan **Lihat proses** menuju `/payroll/runs/[id]`                                |
| Label status proses    | `Draf`, `Menghitung`, `Tinjauan`, `Terverifikasi`, `Disetujui`, `Final`, `Dibayar`                                                                                                                         |
| Format uang            | Bruto dan bersih memakai mata uang perusahaan (`IDR`) dan format locale; nominal ditampilkan, tidak disamarkan, karena peran memegang `hris.salary.view`                                                   |
| Keadaan kosong proses  | `Belum ada proses penggajian` / `Tutup periode, lalu buat proses untuk menghitung penggajian.`                                                                                                             |

:::

Kedua kueri meminta hingga `100` baris dengan urutan default kueri daftar dan
dibatasi ke perusahaan aktor (`STC`). Di ponsel kedua kartu bertumpuk dan tabel
menggulir horizontal di dalam bingkainya.

::: figure {#fig-fin-payroll src="assets/screenshots/id/desktop/payroll.webp" alt="Halaman Penggajian menampilkan kartu Periode penggajian dan Proses penggajian dalam keadaan kosong tanpa tombol Buka periode atau Buat proses" caption="Periode dan proses penggajian pada basis hasil seed" width="100%"}
:::

::: figure {#fig-fin-payroll-annotated src="assets/screenshots/id/desktop/payroll-annotated.annotated.webp" alt="Halaman Penggajian beranotasi dengan kotak bernomor di sekitar sidebar, kartu Periode penggajian dan kartu Proses penggajian" caption="Wilayah halaman Penggajian untuk tinjauan keuangan hanya baca" width="100%"}
:::

## Detail proses penggajian {#finance-analyst-screen-run-detail}

`/payroll/runs/[id]` adalah rute hanya penjaga (tidak di navigasi) yang dicapai
lewat **Lihat proses**. Tidak ada proses penggajian hasil seed, sehingga basis
langsung merender halaman 404 untuk ID tak dikenal; layar di bawah adalah
keadaan render lengkap setelah proses ada di perusahaan `STC`.

::: table {#tbl-fin-screen-run caption="Wilayah dan field detail proses penggajian"}

| Wilayah / field             | Nilai dan perilaku yang dirender                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman              | Judul `Proses penggajian · {period}`, deskripsi `{company} · {type}`, aksi **Kembali ke periode & proses** menuju `/payroll`                                                                                                                                                                                                                                                                                                                                                                                      |
| Kartu ringkasan             | `Status` dengan petunjuk `Versi: {n}`, `Karyawan`, `Bruto`, `Bersih`, `Persetujuan keuangan` (stempel waktu terformat atau `—`)                                                                                                                                                                                                                                                                                                                                                                                   |
| Kartu kontrol alur kerja    | Judul `Kontrol alur kerja`, deskripsi `Aksi dibatasi oleh izin, status proses, dan pemisahan tugas.`; hanya **Persetujuan keuangan** dan **Catat pembayaran** yang dapat muncul untuk peran ini                                                                                                                                                                                                                                                                                                                   |
| Tombol persetujuan keuangan | Tampil bila status `APPROVED` dan `financeSignOffAt` kosong; membuka AlertDialog `Catat persetujuan keuangan?` dengan deskripsi `Persetujuan keuangan diperlukan sebelum finalisasi dan harus dilakukan aktor berbeda.`, tombol **Batal** dan **Persetujuan keuangan**                                                                                                                                                                                                                                            |
| Alasan terblokir            | Saat dinonaktifkan pemisahan tugas, baris merah di bawah tombol berbunyi `Anda sudah melakukan langkah lain pada proses ini; pemisahan tugas memblokir aksi ini.` atau `Aktor yang membuat proses ini tidak dapat menyetujui atau memfinalkannya.`                                                                                                                                                                                                                                                                |
| Tombol catat pembayaran     | Tampil bila status `FINALIZED`; membuka dialog `Catat pembayaran` dengan deskripsi `Catat referensi pembayaran. Nominal dibayar harus sama dengan total bersih proses.`                                                                                                                                                                                                                                                                                                                                           |
| Field pembayaran            | `Nominal dibayar` (default total bersih proses), `Referensi pembayaran` (placeholder `Referensi transfer bank`), `Status percobaan` (`Berhasil`/`Gagal`/`Dikembalikan`), nilai tersembunyi `expectedVersion` dan `clientRequestId`; tombol **Batal**, **Catat pembayaran**                                                                                                                                                                                                                                        |
| Kartu snapshot populasi     | Judul `Snapshot populasi`, deskripsi `Snapshot karyawan yang tidak dapat diubah untuk proses ini.`; kolom `Karyawan` (`STC-000xx — Nama`), lencana `Kelayakan` (`Memenuhi syarat`/`Dikecualikan`/`Karyawan baru`/`Mengundurkan diri`), `Waktu snapshot`; kosong `Tidak ada snapshot populasi` / `Snapshot ditulis saat proses dibuat.`                                                                                                                                                                            |
| Kartu tinjauan karyawan     | Judul `Tinjauan karyawan`, deskripsi `Item terhitung yang diagregasi per karyawan.`; kolom `Karyawan`, `Kelayakan`, `Komponen` (setiap `CODE: nominal` dengan `(prorata)` bila ditandai), `Bruto`, `Potongan`, `Biaya pemberi kerja`, `Bersih`; kosong `Tidak ada karyawan dalam proses ini` / `Snapshot populasi proses kosong.`                                                                                                                                                                                 |
| Kartu varians               | Judul `Varians`, deskripsi `Dibandingkan dengan proses final sebelumnya untuk perusahaan ini.`; baris ambang `Ambang: {threshold}.`, tombol opsional **Buka proses sebelumnya**, kolom `Karyawan`, `Komponen`, `Saat ini`, `Sebelumnya`, `Selisih`, `Selisih %`, `Tanda` (`Ditandai`/`Dalam ambang`); kosong `Tidak ada baris varians` / `Varians muncul setelah ada proses final sebelumnya untuk dibandingkan.`; tanpa proses sebelumnya menampilkan `Tidak ada proses final sebelumnya; baris varians kosong.` |
| Blok tersembunyi            | Nilai bulanan tidak dirender (tanpa `hris.payroll.monthlyvalue.read`); kartu Penyesuaian tidak dirender (tanpa `hris.payroll.adjustment.read` dan `hris.payroll.adjust`); tombol hitung/verifikasi/setujui/finalkan tersembunyi (token tidak dipegang)                                                                                                                                                                                                                                                            |
| Keadaan galat               | ID tak dikenal merender 404; proses perusahaan lain dialihkan ke `/403`; galat mutasi muncul sebagai toast atau alert formulir pembayaran (lihat [Galat alur penggajian](#finance-analyst-payroll-errors))                                                                                                                                                                                                                                                                                                        |

:::

## Slip gaji {#finance-analyst-screen-payslips}

`/payroll/payslips` mencantumkan slip gaji dalam cakupan perusahaan aktor.

::: table {#tbl-fin-screen-payslips caption="Kolom dan keadaan daftar slip gaji"}

| Wilayah / field          | Nilai dan perilaku yang dirender                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Header halaman           | Judul `Slip gaji`, deskripsi `Slip gaji dalam cakupan Anda. Nominal disembunyikan bila peran Anda tidak dapat melihat gaji.`   |
| Pemberitahuan penyamaran | Tampil hanya bila baris membawa `maskedFields`; tidak tampil untuk Analis Keuangan karena `hris.salary.view` dipegang          |
| Kolom tabel              | `Slip` (nomor atau `—`), `Karyawan` (`STC-000xx — Nama`), `Periode`, `Perusahaan`, lencana `Status`, `Bruto`, `Bersih`, `Aksi` |
| Aksi baris               | **Lihat** menuju `/payroll/payslips/[id]`; **Cetak** menuju `/payslips/[id]`                                                   |
| Label status             | `Dibuat`, `Diterbitkan`, `Dibayar`, `Gagal`, `Dicabut`                                                                         |
| Keadaan kosong           | `Belum ada slip gaji` / `Slip gaji dibuat saat proses penggajian difinalkan.`                                                  |
| Cakupan dan urutan       | Terbaru lebih dulu, hingga `100` baris, difilter ke proses yang perusahaannya ada di id perusahaan aktor                       |

:::

::: figure {#fig-fin-payslips src="assets/screenshots/id/desktop/payroll-payslips.webp" alt="Halaman Slip gaji menampilkan keadaan kosong Belum ada slip gaji dan penjelasan bahwa slip gaji dibuat saat proses penggajian difinalkan" caption="Halaman slip gaji perusahaan pada basis hasil seed" width="100%"}
:::

::: figure {#fig-fin-payslips-annotated src="assets/screenshots/id/desktop/payroll-payslips-annotated.annotated.webp" alt="Halaman Slip gaji beranotasi dengan kotak bernomor di sekitar item sidebar Slip gaji yang aktif dan keadaan slip gaji kosong" caption="Entri navigasi Slip gaji dan daftar kosong" width="100%"}
:::

## Detail slip gaji {#finance-analyst-screen-payslip-detail}

`/payroll/payslips/[id]` adalah rute hanya penjaga yang dicapai lewat
**Lihat**. Memerlukan `hris.payroll.payslip.read`; ID tak dikenal merender 404
dan slip perusahaan lain dialihkan ke `/403`.

::: table {#tbl-fin-screen-payslip-detail caption="Field dan bagian detail slip gaji"}

| Wilayah / field          | Nilai dan perilaku yang dirender                                                                                                                                                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman           | Judul `Slip gaji {number}` (cadangan ID), deskripsi `{employee} · {period}`; aksi **Kembali ke slip gaji**, **Tampilan cetak**; **Unduh dokumen** tersembunyi tanpa `hris.document.read` atau ID dokumen                   |
| Pemberitahuan penyamaran | `Nominal slip gaji disembunyikan untuk peran Anda.` hanya bila nominal disamarkan; tidak tampil untuk Analis Keuangan                                                                                                      |
| Kartu ringkasan          | Judul `Ringkasan slip gaji`, deskripsi `Metadata dan total slip gaji.`; field `Karyawan`, `Periode`, `Nomor slip gaji`, lencana `Status`, `Bruto`, `Bersih`, `Diterbitkan pada`, `Dibayar pada`                            |
| Kartu potongan           | Judul `Potongan`, deskripsi `Komponen potongan yang tercatat pada slip gaji ini.`; tabel `Komponen`, `Nominal`; kosong `Tidak ada potongan tercatat.`; teks tersamarkan `Rincian potongan disembunyikan untuk peran Anda.` |
| Efek samping             | Setiap pemuatan detail yang berhasil menulis peristiwa audit sensitif `PAYSLIP_ACCESSED` dengan proses, karyawan, penanda milik sendiri dan disamarkan                                                                     |
| Hanya baca               | Tidak ada kontrol ubah pada layar ini                                                                                                                                                                                      |

:::

## Slip gaji cetak {#finance-analyst-screen-payslip-print}

`/payslips/[id]` adalah tata letak cetak mandiri yang dicapai lewat **Cetak**
atau **Tampilan cetak**. Stylesheet cetak menyembunyikan tombol aksi.

::: table {#tbl-fin-screen-payslip-print caption="Field slip gaji cetak"}

| Wilayah / field          | Nilai dan perilaku yang dirender                                                                                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman           | Judul `Slip gaji cetak`, deskripsi nama perusahaan; aksi **Kembali ke slip gaji** dan **Cetak** (tersembunyi saat dicetak)                                                    |
| Judul kartu              | `Perusahaan: {company}` dan subjudul `{period} · {payslip number}`                                                                                                            |
| Field metadata           | `Karyawan`, `Periode`, lencana `Status`, `Nomor slip gaji`                                                                                                                    |
| Tabel nominal            | Kolom `Keterangan` dan `Nominal`; baris `Bruto`, satu baris per komponen potongan (`componentCode`, nominal; atau baris `Potongan` tersamarkan saat disamarkan), dan `Bersih` |
| Catatan footer           | `Dihasilkan dari proses penggajian final. Nominal ditampilkan dalam mata uang perusahaan.`                                                                                    |
| Pemberitahuan penyamaran | `Nominal slip gaji disembunyikan untuk peran Anda.` saat nominal disamarkan; tidak tampil untuk Analis Keuangan                                                               |

:::

## Katalog laporan {#finance-analyst-screen-reports}

`/reports` mengelompokkan definisi laporan yang dapat dilihat peran menurut
modul pemilik. Enam kartu terlihat dan jumlah filternya tercantum di
[Katalog laporan untuk peran ini](#finance-analyst-report-catalog).

::: table {#tbl-fin-screen-reports caption="Tata letak katalog Laporan"}

| Wilayah / field | Nilai dan perilaku yang dirender                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman  | Judul `Laporan`, deskripsi `Jelajahi katalog laporan berdasarkan modul. Hanya laporan dalam cakupan izin Anda yang ditampilkan.`       |
| Judul modul     | `Karyawan`, `Penggajian`, `Kinerja`, `Identitas`, `Audit` dalam urutan katalog                                                         |
| Kartu laporan   | Judul (judul laporan terlokalisasi), kunci laporan monospace, `{count} filter`, tombol footer **Buka laporan** menuju `/reports/{key}` |
| Keadaan kosong  | `Tidak ada laporan tersedia` / `Peran Anda saat ini tidak memiliki laporan yang dapat dilihat.`                                        |
| Grid responsif  | Satu kolom di ponsel, dua di sedang, tiga di layar lebar                                                                               |

:::

::: figure {#fig-fin-reports src="assets/screenshots/id/desktop/reports.webp" alt="Katalog Laporan menampilkan Jumlah karyawan di bawah Karyawan, Ringkasan gaji dan Varians gaji di bawah Penggajian, serta Distribusi rating kinerja di bawah Kinerja" caption="Katalog laporan dikelompokkan per modul" width="100%"}
:::

## Detail laporan {#finance-analyst-screen-report-detail}

`/reports/[key]` adalah layar detail laporan bersama. Layar selalu merender
kartu Filter, baris status, kartu Tampilan tersimpan, dan tabel hasil atau
keadaan kosong.

::: table {#tbl-fin-screen-report-detail caption="Kontrol detail laporan bersama"}

| Wilayah / field          | Nilai dan perilaku yang dirender                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman           | Judul laporan terlokalisasi; aksi **Kembali ke laporan**, **Simpan tampilan** (bila hasil ada), dan **Ekspor**                                                                                                                                                                                                                                                                                                                                                             |
| Tombol Ekspor            | Nonaktif saat laporan sensitif (izin ekspor sensitif) atau ekspor tidak tersedia; alasan tampil di bawah header dalam teks kecil redup dan sebagai judul tombol                                                                                                                                                                                                                                                                                                            |
| Alert galat              | Alert destruktif berjudul `Filter tidak diterima` di atas kartu Filter saat ada kode galat filter                                                                                                                                                                                                                                                                                                                                                                          |
| Kartu Filter             | Judul `Filter`, deskripsi `Hanya filter yang didukung laporan ini yang dikirim ke kueri.`; satu input per kunci filter yang diizinkan dengan label terlokalisasi (`filters.*`); input tanggal memakai `type="date"`, input numerik `type="number"` langkah 1                                                                                                                                                                                                               |
| Aksi filter              | **Terapkan filter** (mengirim query string), **Atur ulang** (tautan ke `/reports/{key}`)                                                                                                                                                                                                                                                                                                                                                                                   |
| Baris status             | `{count} baris`, `Per {time}` dalam zona waktu pelaporan (`Asia/Jakarta`), lencana opsional `Diterapkan: {nama tampilan}` dan tautan **Hapus tampilan**                                                                                                                                                                                                                                                                                                                    |
| Alert penyamaran         | `Beberapa field disamarkan untuk peran Anda` dengan `Nilai yang tidak dapat dibaca peran Anda dihilangkan: {label}` saat hasil memiliki field tersamarkan                                                                                                                                                                                                                                                                                                                  |
| Kartu tampilan tersimpan | Judul `Tampilan tersimpan`, deskripsi `Tampilan pribadi bersifat personal. Tampilan dibagikan mengevaluasi cakupan Anda sendiri saat diterapkan.`; kosong `Belum ada tampilan tersimpan` / `Simpan filter saat ini untuk digunakan kembali nanti.`; tiap baris menampilkan nama, lencana visibilitas (`Pribadi`, `Dibagikan`, `Dibagikan oleh pengguna lain`), lencana opsional `Diterapkan`, `Diperbarui {time}`, **Terapkan**, dan bagi pemilik **Ubah** serta **Hapus** |
| Tabel hasil              | Di dalam bingkai `overflow-x-auto` berbingkai dengan caption tersembunyi `Hasil {report}`; satu kolom per kolom terlihat; sel kosong merender `—`; sel pada kolom terlihat yang disamarkan kueri merender `••••` dengan tooltip `Disembunyikan untuk peran Anda`, sedangkan kolom yang disamarkan oleh izin tidak ada dalam tabel; `ReportTable` hanya dirender bila hasil memiliki minimal satu baris, selain itu keadaan hasil kosong yang ditampilkan                   |
| Hasil kosong             | `Tidak ada baris yang cocok` / `Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.`; tombol **Hapus filter** saat ada filter aktif                                                                                                                                                                                                                                                                                                                        |
| Tabel lebar              | Tabel laporan lebih lebar dari viewport menggulir horizontal di dalam bingkainya; header dan aksi halaman dapat melampaui viewport yang lebih sempit                                                                                                                                                                                                                                                                                                                       |

:::

### Laporan Jumlah karyawan {#finance-analyst-screen-report-headcount}

Kunci `employee.headcount`, izin `hris.report.view`, non-sensitif, ekspor aktif.
Label filter: `ID unit organisasi`, `Status`, `ID jenis kepegawaian`,
`Tanggal`, `Per tanggal`, `Dari`, `Sampai`, `Tahun`, `Tahun periode`
(`Tanggal`/`Per tanggal`/`Dari`/`Sampai` adalah input tanggal; `Tahun`/`Tahun
periode` numerik). Kolom: `Month`, `Org Unit Id`, `Org Unit Code`, `Org Unit
Name`, `Status`, `Employment Type Id`, `Employment Type Code`, `Headcount`
(label kolom tetap Inggris di UI Indonesia). Hasil seed: **1 baris** — bulan
`2026-01`, unit organisasi `ENG` / `Engineering`, status `ACTIVE`, jenis
kepegawaian `FULL_TIME`, jumlah karyawan `12`.

::: figure {#fig-fin-report-headcount src="assets/screenshots/id/desktop/report-employee-headcount-annotated.annotated.webp" alt="Laporan Jumlah karyawan beranotasi dengan kotak bernomor di sekitar sembilan input filter, kartu tampilan tersimpan kosong dan satu baris jumlah karyawan Januari 2026" caption="Laporan Jumlah karyawan dengan satu baris hasil seed" width="100%"}
:::

### Laporan Ringkasan gaji {#finance-analyst-screen-report-summary}

Kunci `payroll.summary`, izin `hris.payroll.run.read`, **sensitif** (ekspor
nonaktif untuk peran ini). Label filter: `ID perusahaan`, `ID periode`, `ID
run`, `Tahun` (numerik), `Bulan`, `Bulan periode`, `Status`. Kolom: `Run Id`,
`Company Id`, `Company Name`, `Company Code`, `Period Id`, `Period Month`,
`Status`, `Finalized At`, `Employee Count`, `Gross`, `Deductions`, `Net`.
Kolom bruto, potongan, dan bersih terlihat karena peran memegang
`hris.salary.view`. Hasil seed: **0 baris**.

::: figure {#fig-fin-report-summary src="assets/screenshots/id/desktop/report-payroll-summary.webp" alt="Laporan Ringkasan gaji menampilkan tujuh input filter, nol baris, kartu tampilan tersimpan kosong dan tombol Ekspor nonaktif dengan alasan ekspor sensitif" caption="Laporan Ringkasan gaji dalam keadaan kosong hasil seed" width="100%"}
:::

### Laporan Varians gaji {#finance-analyst-screen-report-variance}

Kunci `payroll.variance`, izin `hris.payroll.run.read`, **sensitif**. Label
filter: `ID run`, `ID run saat ini`, `ID perusahaan` (semua teks). Kolom: `Run
Id`, `Previous Run Id`, `Employee Id`, `Component Code`, `Current`, `Previous`,
`Delta`, `Delta Pct`, `Flagged`. Tanpa filter run kueri memilih proses
`FINALIZED` atau `PAID` terbaru untuk perusahaan; tanpa proses tersebut tidak
ada baris. Hasil seed: **0 baris**.

::: figure {#fig-fin-report-variance src="assets/screenshots/id/desktop/report-payroll-variance.webp" alt="Laporan Varians gaji menampilkan tiga input filter, nol baris, keadaan tampilan tersimpan kosong dan tombol Ekspor nonaktif" caption="Laporan Varians gaji dalam keadaan kosong hasil seed" width="100%"}
:::

### Laporan Distribusi rating kinerja {#finance-analyst-screen-report-performance}

Kunci `performance.rating_distribution`, izin `hris.report.view`,
**sensitif**. Label filter: `ID siklus`, `Siklus`, `ID unit organisasi`, `ID
perusahaan`. Kolom: `Cycle Id`, `Cycle Name`, `Org Unit Id`, `Org Unit Code`,
`Org Unit Name`, `Count` (enam kolom yang dirender). Kolom `Rating` memerlukan
`hris.performance.cycle.read`, yang tidak dipegang peran, sehingga
`visibleReportColumns` menghapusnya dari `result.columns` dan
menambahkannya ke `maskedFields`: hasil `runReport` server memiliki enam kolom
dengan `maskedFields: ["rating"]`, alert penyamaran mencantumkan `Rating`, dan
tidak ada sel `Rating` atau sel `••••` yang dihasilkan. Hasil seed: **0 baris**;
karena halaman merender `ReportTable` hanya bila ada baris, DOM langsung pada
basis hasil seed menampilkan 0 header tabel, keadaan hasil kosong dan alert
penyamaran (enam kolom akan dirender hanya bila baris ada).

::: figure {#fig-fin-report-performance src="assets/screenshots/id/desktop/report-performance-rating.webp" alt="Laporan Distribusi rating kinerja menampilkan alert penyamaran bahwa field Rating dihilangkan, empat input filter, nol baris dan tombol Ekspor nonaktif" caption="Distribusi rating kinerja dengan kolom Rating dihilangkan dari kolom yang dirender" width="100%"}
:::

### Laporan Tinjauan akses identitas {#finance-analyst-screen-report-identity}

Kunci `identity.access_review`, izin `hris.identity.user.read` dengan
`anyPermissions` (`hris.identity.user.read` atau `hris.audit.read`),
non-sensitif, ekspor aktif. Label filter: `Tampilan`, `Tipe`, `Jenis`, `ID
perusahaan`, `Kedaluwarsa dalam hari` (numerik), `Dalam hari` (numerik).
Kolom: `Record Type`, `User Id`, `Name`, `Email`, `Status`, `Account Type`,
`Roles`, `Role codes`, `Scopes`, `Scope Types`, `Company Ids`, `Expiring`,
`Expires At`. Hasil seed: **9 baris** catatan `USER_WITH_ROLES` untuk pengguna
perusahaan (misalnya HR Admin, Payroll Officer, Recruiter, Hiring Manager).
Tabel sangat lebar; menggulir horizontal dan mendorong aksi header keluar layar
pada viewport 1440 px.

::: figure {#fig-fin-report-identity src="assets/screenshots/id/desktop/report-identity-access-review.webp" alt="Laporan Tinjauan akses identitas menampilkan enam input filter, sembilan baris peran pengguna hasil seed dengan kolom Record Type sampai Roles terlihat, dan tanpa alert penyamaran" caption="Laporan Tinjauan akses identitas dengan baris identitas hasil seed" width="100%"}
:::

::: figure {#fig-fin-report-identity-annotated src="assets/screenshots/id/desktop/report-identity-access-annotated.annotated.webp" alt="Laporan Tinjauan akses identitas beranotasi dengan kotak bernomor di sekitar filter, kartu tampilan tersimpan kosong dan tabel hasil lebar" caption="Wilayah Tinjauan akses identitas, termasuk tabel hasil lebar" width="100%"}
:::

### Laporan Peristiwa audit {#finance-analyst-screen-report-audit}

Kunci `audit.events`, izin `hris.audit.read`, **sensitif**. Label filter: `ID
pengguna aktor`, `Aktor`, `Aksi`, `Jenis entitas`, `Entitas`, `ID entitas`,
`Dari`, `Sampai`, `Tanggal dari`, `Tanggal sampai`, `Batas` (numerik;
`Dari`/`Sampai`/`Tanggal dari`/`Tanggal sampai` adalah input tanggal). Kolom:
`Audit Event Id`, `Occurred At`, `Action`, `Entity Type`, `Entity Id`, `Actor
User Id`, `Company Id`, `Request Id`, `Sensitive`, `Before`, `After`. Hasil
seed: **0 baris**.

::: figure {#fig-fin-report-audit src="assets/screenshots/id/desktop/report-audit-events.webp" alt="Laporan Peristiwa audit menampilkan sebelas input filter termasuk pemilih tanggal, nol baris, kartu tampilan tersimpan kosong dan tombol Ekspor nonaktif" caption="Laporan Peristiwa audit dalam keadaan kosong hasil seed" width="100%"}
:::

## Ekspor {#finance-analyst-screen-exports}

`/exports` melacak pekerjaan ekspor dan mengunduh artefak siap. Karena peran
memegang `hris.audit.read`, daftar mencakup pekerjaan yang diminta pengguna
dalam cakupan perusahaannya ditambah miliknya sendiri.

::: table {#tbl-fin-screen-exports caption="Kontrol, kolom, dan keadaan halaman Ekspor"}

| Wilayah / field     | Nilai dan perilaku yang dirender                                                                                                                                                                                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman      | Judul `Ekspor`, deskripsi `Pantau pekerjaan ekspor, unduh artefak yang siap, dan lihat waktu kedaluwarsanya.`; aksi **Kembali ke laporan** dan **Minta ekspor**                                                                                                                         |
| Minta ekspor        | Membuka dialog `Minta ekspor`; dari `/exports` menampilkan select Laporan berisi `Jumlah karyawan` dan `Tinjauan akses identitas`, select Format (`CSV`, `HTML`, default `CSV`), serta tombol **Batal** / **Minta ekspor**; toast berhasil `Ekspor diminta. Pantau kemajuan di Ekspor.` |
| Permintaan nonaktif | Bila tidak ada laporan yang dapat diekspor tombol Minta ekspor nonaktif dengan `Tidak ada laporan yang tersedia untuk diekspor.`; bila peran tanpa `hris.report.export` akan tampil `Anda memerlukan izin untuk meminta ekspor.`                                                        |
| Keadaan kosong      | `Belum ada pekerjaan ekspor` / `Minta ekspor dari laporan atau dari halaman ini.` dengan tombol **Jelajahi laporan**                                                                                                                                                                    |
| Kolom tabel         | `Laporan` (judul terlokalisasi plus kunci laporan), `Format`, lencana `Status`, `Baris` (angka atau `—`), `Diminta`, `Kedaluwarsa` (atau `—`), `Aksi` dengan **Unduh**                                                                                                                  |
| Lencana status      | `Dalam antrean` (outline), `Berjalan` (sekunder), `Siap` (default), `Gagal` (destruktif), `Kedaluwarsa` (destruktif bila waktu kedaluwarsa artefak lewat)                                                                                                                               |
| Pekerjaan gagal     | Galat dipetakan lewat katalog galat pelaporan dicetak di bawah lencana status dengan teks destruktif                                                                                                                                                                                    |
| Tombol Unduh        | Nonaktif sampai pekerjaan `Siap` dan belum kedaluwarsa; judul `Artefak ekspor belum siap.` atau `Artefak ekspor ini sudah kedaluwarsa.`; saat diklik menerbitkan token bertanda tangan dan memulai unduhan browser (`Unduhan dimulai.`)                                                 |
| Paginasi            | `Menampilkan {count} pekerjaan`, nomor halaman, **Pekerjaan lebih baru** (sebelumnya) dan **Pekerjaan lebih lama** (berikutnya); `50` pekerjaan per halaman                                                                                                                             |

:::

::: figure {#fig-fin-exports src="assets/screenshots/id/desktop/exports.webp" alt="Halaman Ekspor dengan Kembali ke laporan dan Minta ekspor di header, serta kartu pekerjaan ekspor kosong dengan tombol Jelajahi laporan" caption="Halaman Ekspor pada basis hasil seed" width="100%"}
:::

## Pengguna {#finance-analyst-screen-users}

`/admin/users` hanya baca bagi Analis Keuangan. Peran memegang
`hris.identity.user.read` dan `hris.identity.role.read`, sehingga tabel memuat
pengguna tenant dan lencana perannya, sementara aksi manajemen pengguna tidak
ada.

::: table {#tbl-fin-screen-users caption="Field, filter, dan kolom layar Pengguna"}

| Wilayah / field  | Nilai dan perilaku yang dirender                                                                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman   | Judul `Pengguna`, deskripsi `Kelola akun, peran, akses, dan penyamaran.`; aksi **Muat ulang** (memanggil `refreshIdentityUsersAction`); tanpa tombol **Buat pengguna**                                                                                  |
| Filter pencarian | Label `Cari pengguna`, placeholder input `Cari`, panjang maksimal 120; mencocokkan email atau nama tanpa peka huruf besar/kecil                                                                                                                         |
| Filter status    | Label `Status`, select dengan `Semua status`, `Menunggu aktivasi`, `Aktif`, `Ditangguhkan`, `Dicabut`                                                                                                                                                   |
| Filter tipe akun | Label `Tipe akun`, select dengan `Semua tipe akun` plus 12 tipe akun (`Admin Platform`, `Admin Tenant`, `HRD / Admin SDM`, `Penggajian`, `Perekrut`, `Manajer Perekrutan`, `Manajer`, `Karyawan`, `Keuangan`, `Admin Kehadiran`, `Auditor`, `Kandidat`) |
| Tombol filter    | **Terapkan filter** (mendorong query string) dan **Hapus** (mengatur ulang formulir dan URL)                                                                                                                                                            |
| Penyamaran aktif | Kartu `Sesi penyamaran aktif` hanya dirender bila aktor dapat menyamar; tidak dirender untuk peran ini                                                                                                                                                  |
| Kolom tabel      | `Email`, `Nama` (nama + baris jabatan), lencana `Tipe akun`, lencana `Status`, lencana `Peran`, `Karyawan`, `Aksi`                                                                                                                                      |
| Lencana peran    | Penetapan peran aktif (`effectiveFrom <= now` dan tanpa akhir atau `effectiveTo > now`) dirender sebagai lencana kode peran dengan tooltip berisi nama peran, `Mulai {date}` dan `Berakhir {date}` opsional; `—` bila tidak ada                         |
| Kolom Karyawan   | `••••` tersamarkan dengan judul `Disembunyikan oleh aturan akses field.` pada baris selain milik aktor; baris keuangan menampilkan `STC-00009`                                                                                                          |
| Kolom Aksi       | Kosong untuk peran ini karena tidak memegang `hris.identity.user.manage`, `hris.identity.role.manage`, maupun `hris.identity.impersonate`                                                                                                               |
| Keadaan kosong   | `Tidak ada pengguna yang cocok dengan filter.` / `Tidak ada hasil.`; bila belum ada pengguna dan aktor tidak dapat mengelola, bantuan juga `Tidak ada hasil.`                                                                                           |
| Baris hasil seed | 12 pengguna demo, terbaru lebih dulu                                                                                                                                                                                                                    |

:::

::: figure {#fig-fin-users src="assets/screenshots/id/desktop/admin-users.webp" alt="Halaman Pengguna menampilkan filter pencarian, status, dan tipe akun, tombol Muat ulang, serta dua belas baris pengguna di mana semua kode karyawan kecuali STC-00009 disamarkan dan kolom Aksi kosong" caption="Direktori pengguna dengan kode karyawan disamarkan dan tanpa aksi baris" width="100%"}
:::

::: figure {#fig-fin-users-annotated src="assets/screenshots/id/desktop/admin-users-annotated.annotated.webp" alt="Halaman Pengguna beranotasi dengan kotak bernomor di sekitar tombol Muat ulang, bilah filter, tabel hasil dan kolom kode karyawan tersamarkan" caption="Kontrol, filter, tabel, dan kolom karyawan tersamarkan pada halaman Pengguna" width="100%"}
:::

## Peran dan detail peran {#finance-analyst-screen-roles}

`/admin/roles` mencantumkan peran sistem dan tenant; `/admin/roles/[id]`
menampilkan pemetaan izin per modul. Keduanya hanya baca bagi Analis Keuangan
karena `hris.identity.role.manage` tidak dipegang. Peran memegang
`hris.identity.permission.read`, sehingga katalog izin dapat dibaca.

::: table {#tbl-fin-screen-roles caption="Daftar peran, kolom, dan baris hasil seed"}

| Wilayah / field  | Nilai dan perilaku yang dirender                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman   | Judul `Peran`, deskripsi `Peran sistem dan tenant beserta pemetaan izinnya.`; tanpa tombol **Buat peran**                                                                                                                                                                                                                                                                                                                                                                                       |
| Kolom tabel      | `Nama` (tautan ke `/admin/roles/[id]`), `Kode`, lencana `Jenis` (`Sistem`/`Tenant`), `Deskripsi`, jumlah `Izin`, jumlah `Pengguna`, `Aksi` dengan **Lihat peran**                                                                                                                                                                                                                                                                                                                               |
| Kolom Aksi       | Hanya **Lihat peran** yang tampil; **Ubah peran** dan **Hapus peran** hanya muncul untuk peran tenant yang dapat diubah dengan token kelola + baca izin                                                                                                                                                                                                                                                                                                                                         |
| Peran hasil seed | 12 baris: `HRIS-ROLE-001` Platform / Super Admin (100/1), `HRIS-ROLE-002` Tenant Admin (23/1), `HRIS-ROLE-003` HRD / HR Admin (55/2), `HRIS-ROLE-004` Payroll (21/1), `HRIS-ROLE-005` Recruiter (9/1), `HRIS-ROLE-006` Hiring Manager (4/1), `HRIS-ROLE-007` Manager (15/1), `HRIS-ROLE-008` Employee (12/1), `HRIS-ROLE-009` Finance (12/1), `HRIS-ROLE-010` Attendance Admin (10/1), `HRIS-ROLE-011` Auditor (28/1), `LEAVE_HR_HEAD` Leave HR Head (1/1, tenant) — angka adalah izin/pengguna |
| Keadaan kosong   | `Belum ada peran.` / `Peran sistem dan tenant beserta pemetaan izinnya.`                                                                                                                                                                                                                                                                                                                                                                                                                        |

:::

::: table {#tbl-fin-screen-role-detail caption="Field dan bagian detail peran"}

| Wilayah / field      | Nilai dan perilaku yang dirender                                                                                                                                                                                                                                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman       | Nama peran, deskripsi (atau kode bila kosong), aksi **Kembali ke peran**; tanpa ubah/hapus untuk peran ini                                                                                                                                                                                                             |
| Kartu ringkasan      | `Kode`, lencana `Jenis`, `Izin` (`{count} izin`), `Penetapan` (`{count} pengguna`); footer `Peran sistem dibagikan ke semua tenant dan tidak dapat diubah atau dihapus.` untuk peran sistem                                                                                                                            |
| Bagian izin          | Judul `Izin per modul`; satu kartu per modul dengan kode modul huruf besar (`AUDIT`, `IDENTITY`, `PAYROLL`, `REPORT`, `SALARY` untuk Finance) dan setiap kunci izin beserta label registrinya; kosong `Peran ini tidak memiliki izin.`                                                                                 |
| Contoh peran Finance | 12 izin: `hris.audit.read`; `hris.identity.permission.read`, `hris.identity.role.read`, `hris.identity.user.read`; `hris.payroll.finance.signoff`, `hris.payroll.paid`, `hris.payroll.payslip.read`, `hris.payroll.period.read`, `hris.payroll.run.read`; `hris.report.export`, `hris.report.view`; `hris.salary.view` |
| ID peran tak dikenal | Merender halaman 404                                                                                                                                                                                                                                                                                                   |

:::

::: figure {#fig-fin-roles src="assets/screenshots/id/desktop/admin-roles.webp" alt="Halaman Peran mencantumkan dua belas peran sistem dan tenant dengan kode, jenis, deskripsi, jumlah izin, jumlah pengguna dan satu aksi Lihat peran" caption="Daftar peran dengan aksi Lihat peran hanya baca" width="100%"}
:::

::: figure {#fig-fin-roles-annotated src="assets/screenshots/id/desktop/admin-roles-annotated.annotated.webp" alt="Halaman Peran beranotasi dengan kotak bernomor di sekitar baris peran Finance dan kolom Aksi di sisi kanan yang hanya berisi Lihat peran" caption="Baris peran Finance dan kolom Aksi hanya baca" width="100%"}
:::

## Log audit {#finance-analyst-screen-audit}

`/admin/audit` adalah jejak audit hanya baca dalam cakupan perusahaan. Halaman
tidak memiliki kontrol tulis; rekaman bersifat append-only.

::: table {#tbl-fin-screen-audit caption="Kontrol, kolom, dan keadaan log audit"}

| Wilayah / field    | Nilai dan perilaku yang dirender                                                                                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Header halaman     | Judul `Log audit`, deskripsi `Jejak audit aktivitas tenant yang hanya bisa dibaca.`                                                                                                                                                                                                              |
| Catatan hanya baca | `Rekaman audit bersifat append-only dan tidak dapat diubah atau dihapus.`                                                                                                                                                                                                                        |
| Field filter       | `Pelaku` (select pengguna bila `hris.identity.user.read` dipegang, selain itu input teks; placeholder `Semua pelaku`), `Aksi` (placeholder `mis. IDENTITY_USER_CREATED`), `Tipe entitas` (placeholder `mis. User`), `ID entitas` (placeholder `ID rekaman`), pemilih tanggal `Dari` dan `Sampai` |
| Tombol filter      | **Terapkan filter** dan **Hapus**                                                                                                                                                                                                                                                                |
| Kolom tabel        | `Waktu` (tanggal-waktu locale), `Pelaku` (`Nama · email` atau ID pengguna atau `—`), `Aksi` (monospace), `Entitas` (tipe entitas plus ID entitas monospace), `Detail` dengan **Tampilkan detail** / **Sembunyikan detail**                                                                       |
| Baris terbuka      | `Alasan`, `ID permintaan`, `Alamat IP`, `Sensitif` (`Ya`/`Tidak`), dan snapshot JSON `Sebelum` / `Sesudah` atau `Tidak ada snapshot`                                                                                                                                                             |
| Paginasi           | `{count} peristiwa`, nomor halaman, **Sebelumnya** dan **Berikutnya**; `50` peristiwa per halaman, terbaru lebih dulu                                                                                                                                                                            |
| Keadaan kosong     | `Tidak ada peristiwa audit yang cocok dengan filter.` / `Sesuaikan atau hapus filter.`                                                                                                                                                                                                           |
| Alert kursor       | `Kursor halaman kedaluwarsa; menampilkan halaman pertama.`                                                                                                                                                                                                                                       |
| Cakupan            | `companyId` dibatasi ke id perusahaan yang terselesaikan (`STC`); seluruh tenant hanya untuk cakupan TENANT/GROUP                                                                                                                                                                                |

:::

::: figure {#fig-fin-audit src="assets/screenshots/id/desktop/admin-audit.webp" alt="Halaman Log audit menampilkan catatan hanya baca, filter pelaku, aksi, tipe entitas, ID entitas dan tanggal, serta keadaan kosong Tidak ada peristiwa audit yang cocok dengan filter" caption="Halaman Log audit pada basis hasil seed" width="100%"}
:::

::: figure {#fig-fin-audit-annotated src="assets/screenshots/id/desktop/admin-audit-annotated.annotated.webp" alt="Halaman Log audit beranotasi dengan kotak bernomor di sekitar bilah filter dan keadaan peristiwa kosong" caption="Filter log audit dan daftar peristiwa kosong" width="100%"}
:::

::: figure {#fig-fin-audit-mobile src="assets/screenshots/id/mobile/admin-audit.webp" alt="Tampilan ponsel halaman Log audit dengan bilah atas ringkas, filter bertumpuk dan kartu peristiwa kosong" caption="Log audit pada viewport ponsel" width="100%"}
:::

## Pengaturan: profil {#finance-analyst-screen-profile}

`/settings/profile` dirender di dalam tata letak Pengaturan: header halaman
`Pengaturan` / `Kelola profil dan preferensi Anda.` dan navigasi pengaturan
(`Profil`, `Kata sandi`, `Tampilan`, `Keamanan`).

::: table {#tbl-fin-screen-profile caption="Field formulir profil"}

| Field / kontrol   | Tipe dan default                                                                                     | Validasi dan perilaku                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `Nama`            | Teks, default `Finance Analyst`                                                                      | Wajib; dipangkas 2–120 karakter (`Nama harus antara 2 dan 120 karakter.`)                                                            |
| `Email`           | Input email, default `finance@example.com`; petunjuk `Mengubah email mungkin memerlukan verifikasi.` | Email valid; unik di antara pengguna (`Email itu sudah dipakai.`); perubahan menghapus `emailVerified` dan mengirim email verifikasi |
| `Telepon`         | Teks, kosong saat seed                                                                               | Opsional, maksimal 40 karakter; kosong disimpan null                                                                                 |
| `Jabatan`         | Teks, default `Finance Analyst`                                                                      | Opsional, maksimal 120 karakter; kosong disimpan null                                                                                |
| **Simpan profil** | Tombol kirim                                                                                         | Memanggil `updateProfileAction`; toast berhasil `Profil diperbarui.`; gagal menampilkan alert formulir                               |

:::

::: figure {#fig-fin-profile src="assets/screenshots/id/desktop/settings-profile.webp" alt="Halaman Pengaturan Profil dengan Nama Finance Analyst, Email finance@example.com, Telepon kosong, Jabatan Finance Analyst dan tombol Simpan profil" caption="Pengaturan profil terisi akun hasil seed" width="100%"}
:::

## Pengaturan: kata sandi {#finance-analyst-screen-password}

`/settings/password` mengubah kata sandi akun yang masuk melalui Better Auth.

::: table {#tbl-fin-screen-password caption="Field formulir kata sandi"}

| Field / kontrol              | Tipe             | Validasi dan perilaku                                                                                                                                                                                       |
| ---------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Kata sandi saat ini`        | Input kata sandi | Wajib (`Kolom ini wajib diisi.`)                                                                                                                                                                            |
| `Kata sandi baru`            | Input kata sandi | Wajib; 8–128 karakter (`Kata sandi harus antara 8 dan 128 karakter.`)                                                                                                                                       |
| `Konfirmasi kata sandi baru` | Input kata sandi | Wajib; harus sama dengan kata sandi baru (`Kata sandi tidak cocok.`)                                                                                                                                        |
| **Perbarui kata sandi**      | Tombol kirim     | Memanggil `authClient.changePassword` dengan `revokeOtherSessions: true`; toast berhasil `Kata sandi diperbarui.` dan formulir diatur ulang; kata sandi saat ini salah menampilkan `Kata sandi Anda salah.` |

:::

::: figure {#fig-fin-password src="assets/screenshots/id/desktop/settings-password.webp" alt="Halaman Pengaturan Kata sandi dengan field kata sandi saat ini, kata sandi baru dan konfirmasi kata sandi baru serta tombol Perbarui kata sandi" caption="Formulir pengaturan kata sandi" width="100%"}
:::

## Pengaturan: tampilan {#finance-analyst-screen-appearance}

`/settings/appearance` mengatur tema, bahasa antarmuka, dan tema warna.

::: table {#tbl-fin-screen-appearance caption="Kontrol tampilan"}

| Kontrol      | Opsi dan perilaku                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Tema`       | Toggle grup `Terang`, `Gelap`, `Sistem`; disimpan di cookie/keadaan lokal browser dan langsung diterapkan                                                                                                                                                                                                                                                                                                  |
| `Bahasa`     | Select dengan `Bahasa Indonesia` dan `English`; memanggil `setLocale` untuk menulis cookie `locale` dan menyegarkan halaman                                                                                                                                                                                                                                                                                |
| `Tema warna` | Deskripsi `Pilih palet untuk mode terang dan gelap. Default-nya adalah palet bergaya Stripe.`; grid 38 kartu tema (`default` Stripe terpilih saat seed, plus AMOLED, Aura, Ayu, Carbonfox, varian Catppuccin, Cobalt2, Cursor, Dracula, Everforest, Flexoki, GitHub, Gruvbox, Kanagawa, Lucent Orng, Material, Matrix, Mercury, Monokai dan lainnya); memilih kartu menerapkannya ke mode terang dan gelap |
| Persistensi  | Pilihan tema dan tema warna adalah preferensi klien; bahasa ditangani server lewat cookie                                                                                                                                                                                                                                                                                                                  |

:::

::: figure {#fig-fin-appearance src="assets/screenshots/id/desktop/settings-appearance.webp" alt="Halaman Pengaturan Tampilan dengan tombol tema Terang, Gelap dan Sistem, select bahasa Bahasa Indonesia, serta grid kartu tema warna dengan Stripe terpilih" caption="Pengaturan tampilan dengan tema, bahasa dan kartu tema warna" width="100%"}
:::

## Pengaturan: keamanan {#finance-analyst-screen-security}

`/settings/security` mengelola autentikasi dua faktor. Akun hasil seed memiliki
2FA nonaktif.

::: table {#tbl-fin-screen-security caption="Keadaan dan dialog layar Keamanan"}

| Wilayah / field             | Nilai dan perilaku yang dirender                                                                                                                                                                                                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header / kartu halaman      | Judul kartu `Keamanan`, deskripsi `Lindungi akun Anda dengan autentikasi dua faktor.`                                                                                                                                                                                                                                                             |
| Baris status                | `Autentikasi dua faktor` dengan lencana `Aktif` atau `Nonaktif` (seed `Nonaktif`) dan ikon                                                                                                                                                                                                                                                        |
| Tombol utama                | **Aktifkan 2FA** saat nonaktif; **Nonaktifkan 2FA** saat aktif                                                                                                                                                                                                                                                                                    |
| Dialog aktifkan — langkah 1 | Judul `Aktifkan 2FA`, deskripsi `Lindungi akun Anda dengan autentikasi dua faktor.`, field `Konfirmasi kata sandi Anda.`, tombol **Batal** dan **Aktifkan 2FA**; kata sandi salah menampilkan `Kata sandi Anda salah.`                                                                                                                            |
| Dialog aktifkan — langkah 2 | Kode QR dari TOTP URI, teks `Pindai kode QR ini dengan aplikasi autentikator Anda.`, blok kode cadangan `Simpan kode cadangan ini di tempat aman. Setiap kode hanya bisa dipakai sekali.`, field `Kode 6 digit`, tombol **Verifikasi kode**; kode tidak valid menampilkan `Kode itu tidak valid.`; toast berhasil `Autentikasi dua faktor aktif.` |
| Dialog nonaktifkan          | Judul `Nonaktifkan 2FA`, deskripsi `Lindungi akun Anda dengan autentikasi dua faktor.`, field `Konfirmasi kata sandi Anda.`, tombol aksi; toast berhasil `Autentikasi dua faktor nonaktif.`                                                                                                                                                       |
| Masuk berikutnya            | Setelah aktif, masuk mengalihkan ke `/two-factor` untuk kode sekali pakai                                                                                                                                                                                                                                                                         |

:::

::: figure {#fig-fin-security src="assets/screenshots/id/desktop/settings-security.webp" alt="Halaman Pengaturan Keamanan menampilkan Autentikasi dua faktor dengan lencana Nonaktif dan tombol Aktifkan 2FA" caption="Pengaturan keamanan dengan autentikasi dua faktor nonaktif" width="100%"}
:::

::: figure {#fig-fin-security-annotated src="assets/screenshots/id/desktop/settings-security-annotated.annotated.webp" alt="Halaman Pengaturan Keamanan beranotasi dengan kotak bernomor di sekitar navigasi pengaturan, kartu status dua faktor dan tombol Aktifkan 2FA" caption="Navigasi, kartu status dan aksi 2FA pada halaman Keamanan" width="100%"}
:::

## Halaman dinamis tanpa data hasil seed {#finance-analyst-screen-dynamic}

Tiga rute dinamis dapat dijangkau lewat penjaga tetapi tidak memiliki data
hasil seed yang cocok, sehingga didokumentasikan penuh di sini alih-alih
diambil tangkapan layarnya. Basis hasil seed tidak memiliki periode, proses,
slip gaji, atau artefak ekspor, dan tidak ada tangkapan layar yang menampilkan
batas galat. Rute dinamis keempat, `/admin/roles/[id]`, memiliki data peran
hasil seed dan dapat dijangkau dari tautan `/admin/roles`, tetapi
didokumentasikan secara tekstual alih-alih diambil tangkapan layarnya: seed
basis data baru memberikan ULID acak baru untuk setiap peran
(`Role.id @default(ulid())`), sehingga ID peran hasil seed tidak dapat dipatok
dalam manifes yang portabel (seed berikutnya pada basis data yang sama
mempertahankan id lewat `findFirst`/`update`).

::: table {#tbl-fin-screen-dynamic caption="Rute dinamis Analis Keuangan dan perilaku langsungnya pada basis hasil seed"}

| Rute                     | Perilaku hasil seed                                                                                                                                   | Didokumentasikan di                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `/payroll/runs/[id]`     | ID tak dikenal merender halaman 404                                                                                                                   | [Detail proses penggajian](#finance-analyst-screen-run-detail) |
| `/payroll/payslips/[id]` | ID tak dikenal merender halaman 404                                                                                                                   | [Detail slip gaji](#finance-analyst-screen-payslip-detail)     |
| `/payslips/[id]`         | ID tak dikenal merender halaman 404                                                                                                                   | [Slip gaji cetak](#finance-analyst-screen-payslip-print)       |
| `/admin/roles/[id]`      | Data peran hasil seed ada dan rute terjangkau dengan ID saat ini; mematok id itu di manifes tidak portabel karena seed baru memberikan ULID acak baru | [Peran dan detail peran](#finance-analyst-screen-roles)        |

:::

Viewport ponsel memakai rute yang sama dengan sidebar diciutkan di balik
tombol menu, kartu bertumpuk, dan tabel menggulir horizontal. Tangkapan ponsel
dasbor di bawah menunjukkan tata letak tersebut.

::: figure {#fig-fin-dashboard-mobile src="assets/screenshots/id/mobile/dashboard.webp" alt="Tampilan ponsel dasbor dengan bilah atas ringkas, kartu statistik bertumpuk dan grafik" caption="Dasbor pada viewport ponsel" width="100%"}
:::
