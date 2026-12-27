# Referensi layar {#hiring-manager-screens}

Bab ini mendokumentasikan setiap layar, dialog, dan status yang dapat
dijangkau Manajer Perekrutan bidang demi bidang: label yang terlihat, kontrol
yang dirender atau disembunyikan untuk `HRIS-ROLE-006`, status pada baseline
hasil seed, dan nilai yang dihasilkan ketika Recruiter atau Admin HR menugaskan
lowongan ke `STC-00006`. Gambar memakai tangkapan layar yang di-commit dari
harness jam beku; panduan bahasa Inggris memakai tangkapan `en` yang sesuai.

## Cangkang aplikasi dan status responsif {#hiring-manager-screen-shell}

Cangkang aplikasi terdiri dari sidebar kiri, bilah header atas, dan area
konten halaman. Pada desktop (1440 × 900) sidebar selebar 256 px dan konten
dimulai di x=288. Pada seluler (390 × 844) sidebar diciutkan di balik tombol
hamburger dan header mempertahankan jejak navigasi, lonceng notifikasi,
pengalih bahasa, dan tombol tema; kartu halaman disusun vertikal dan tabel
bergulir horizontal di dalam pembungkus `overflow-x-auto rounded-lg border`.
::: table {#tbl-hm-screen-shell caption="Wilayah cangkang aplikasi dan yang dilihat Manajer Perekrutan"}

| Wilayah                | Konten di desktop                                                                                       | Konten di seluler                                | Catatan                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Merek sidebar          | Logo aplikasi, nama aplikasi `Next React Boilerplate`, peran `Hiring Manager`                           | Tersembunyi di balik header hamburger            | Teks merek berasal dari konfigurasi lingkungan                                                     |
| Grup sidebar           | Beranda, Pekerjaan, Rekrutmen, Laporan                                                                  | Drawer navigasi yang diciutkan                   | Grup tersembunyi tidak dirender (lihat [Peta navigasi](#hiring-manager-navigation))                |
| Kaki sidebar           | Avatar `HM`, nama tampilan, label peran, pemicu menu akun                                               | Sama di dalam drawer                             | Menu: Profil, Kata sandi, Tampilan, Keamanan, Keluar                                               |
| Bilah header           | Jejak navigasi, lonceng, pengalih bahasa, tombol tema                                                   | Hamburger, jejak navigasi, lonceng, bahasa, tema | Lonceng menaut ke `/notifications` dengan lencana belum dibaca                                     |
| Header halaman         | Judul (`h1`), deskripsi, aksi opsional                                                                  | Judul, deskripsi, aksi membungkus di bawah       | Satu `h1` per halaman; komponen `PageHeader`                                                       |
| Subnavigasi pengaturan | Profil, Kata sandi, Tampilan, Keamanan di kiri                                                          | Daftar vertikal yang sama di atas kartu          | Hanya tampil di dalam `/settings/*`                                                                |
| Umpan balik            | Toast Sonner untuk mutasi, `FormAlert` untuk kesalahan formulir, `Alert` untuk kesalahan filter laporan | Sama                                             | Toast hilang otomatis; peringatan formulir tetap terlihat                                          |
| Loading dan error      | Blok skeleton saat rute dimuat; batas kesalahan dengan `Coba lagi`                                      | Sama                                             | Batas kesalahan ada untuk hiring, candidates/[id], vacancies/[id], reports, exports, notifications |

:::

## Dasbor {#hiring-manager-screen-dashboard}

Karena peran tidak memegang `hris.identity.user.read`, `/dashboard` merender
cadangan pribadi, bukan dasbor admin. Header halaman menampilkan judul
`Dasbor` (`Dashboard`), deskripsi `Ringkasan tim dan akses Anda.` (`A quick
view of your team and access.`), dan tombol `Profil` (`Profile`).
::: table {#tbl-hm-screen-dashboard caption="Bidang dan status Dasbor"}

| Wilayah atau bidang      | Konten yang dirender                                                                                                                                                  | Catatan status                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Kartu profil             | Inisial avatar `HM`; label kecil `Profil`; nama tampilan `Hiring Manager`; email `hiring.manager@example.com`; lencana peran `Hiring Manager`; lencana status `Aktif` | Varian lencana status default untuk ACTIVE, destruktif untuk SUSPENDED/REVOKED, sekunder untuk lainnya |
| Detail profil            | `Jabatan` `Hiring Manager`; `Telepon` `—`                                                                                                                             | Nilai berasal dari pengguna sesi Better Auth                                                           |
| Kartu statistik Peran    | Nilai `Hiring Manager`                                                                                                                                                | Label peran dari peran pengguna                                                                        |
| Kartu statistik Status   | Nilai `Aktif` (`Active`)                                                                                                                                              | `Menunggu` dan `Ditangguhkan` dipetakan ke label status terlokalisasi                                  |
| Kartu statistik Keamanan | Nilai `Nonaktif` (`Disabled`) saat dua faktor mati; `Aktif` (`Enabled`) saat hidup                                                                                    | Dibaca dari `session.user.twoFactorEnabled`                                                            |
| Tombol pintas            | `Profil`, `Kata sandi`, `Keamanan`                                                                                                                                    | Menuju `/settings/profile`, `/settings/password`, `/settings/security`                                 |
| Aksi kanan atas          | `Profil`                                                                                                                                                              | Menuju `/settings/profile`                                                                             |
| Dasbor admin             | Tidak dirender untuk peran ini                                                                                                                                        | Memerlukan `hris.identity.user.read` (statistik pengguna, grafik, pengguna terbaru)                    |

:::
::: figure {#fig-hm-screen-dashboard-annotated src="assets/id/desktop/dashboard-annotated.annotated.webp" alt="Dasbor beranotasi dengan kotak 1 di sekitar empat grup sidebar, kotak 2 di sekitar kartu profil cadangan pribadi dan kotak 3 di sekitar kartu statistik Peran, Status dan Keamanan" caption="Dasbor beranotasi: 1 grup sidebar terlihat, 2 profil cadangan pribadi, 3 kartu peran, status, dan keamanan"}
:::

## Daftar lowongan {#hiring-manager-screen-vacancies}

`/hiring/vacancies` dijaga `hris.hiring.vacancy.read` dan hanya mendaftar
lowongan yang ditugaskan ke `STC-00006` (cakupan hanya-ditugaskan).
::: table {#tbl-hm-screen-vacancies caption="Kontrol, kolom, dan status daftar Lowongan"}

| Elemen             | Label atau konten                                                                                           | Catatan                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Header halaman     | `Lowongan` / `Kelola lowongan, konfigurasi pipeline, dan publikasi.`                                        | `Lowongan baru` tersembunyi (tanpa `vacancy.edit`)                                                   |
| Grup filter status | `Semua status`, `Draf`, `Dibuka`, `Ditahan`, `Ditutup`, `Diarsipkan`                                        | Parameter kueri `status`; chip aktif bergaris tepi; URL dibangun `buildHiringHref`                   |
| Formulir pencarian | Label input `Cari lowongan` (sr-only), placeholder `Cari berdasarkan judul atau deskripsi`, tombol `Cari`   | Parameter kueri `q`; mempertahankan `status` sebagai input tersembunyi                               |
| Kursor tidak valid | `Kursor halaman tidak valid sehingga halaman pertama ditampilkan.`                                          | Ditampilkan di atas tabel saat kursor basi ditolak                                                   |
| Status kosong      | `Belum ada lowongan` / `Buat lowongan, atur pipeline dan kartu penilaian, lalu terbitkan ke portal karier.` | CTA `Lowongan baru` hanya bila `canEdit` benar                                                       |
| Kolom tabel        | `Judul`, `Perusahaan`, `Jumlah formasi`, `Status`, `Diterbitkan`, `Aksi`                                    | Judul menaut ke detail; perusahaan dirender `KODE — Nama`; diterbitkan memakai zona waktu perusahaan |
| Aksi baris         | `Lihat detail`; dialog `Ubah` hanya bila `canEdit` dan status bukan `CLOSED`/`ARCHIVED`                     | `Ubah` tidak ada untuk Manajer Perekrutan                                                            |
| Paginasi           | `Sebelumnya`, nomor halaman saat ini, `Berikutnya`                                                          | 20 baris per halaman; riwayat kursor disimpan di parameter `history`                                 |

:::
::: figure {#fig-hm-screen-vacancies-annotated src="assets/id/desktop/vacancies-annotated.annotated.webp" alt="Halaman Lowongan beranotasi dengan kotak 1 di sekitar chip status dan formulir pencarian dan kotak 2 di sekitar panel Belum ada lowongan" caption="Daftar Lowongan beranotasi: 1 filter status dan pencarian, 2 status kosong"}
:::

## Detail lowongan {#hiring-manager-screen-vacancy-detail}

`/hiring/vacancies/[id]` hanya-baca untuk peran ini dan menampilkan
konfigurasi yang dicatat Recruiter. Lowongan di luar cakupan yang ditugaskan
mengalihkan ke `/403`; ID yang tidak ada merender 404.
::: table {#tbl-hm-screen-vacancy-detail caption="Bidang dan bagian detail Lowongan"}

| Bagian atau bidang          | Konten                                                                                                                             | Catatan status                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Header halaman              | Judul lowongan sebagai `h1`; deskripsi `{company} · {status}`; `Kembali ke lowongan`                                               | `Ubah`, `Terbitkan`, `Tahan`, `Tutup`, `Arsipkan` tersembunyi tanpa `vacancy.edit`  |
| Ringkasan lowongan          | `Status`, `Perusahaan`, `Posisi`, `Unit organisasi`, `Jenis hubungan kerja`, `Jumlah formasi`, `Manajer perekrutan`, `Diterbitkan` | Nilai opsional kosong dirender `—`; perusahaan dan status terlokalisasi             |
| Kartu Deskripsi             | `Deskripsi` dengan jeda baris dipertahankan                                                                                        | Wajib saat dibuat                                                                   |
| Kartu Persyaratan           | `Persyaratan`; kosong menampilkan `Tidak ada persyaratan.`                                                                         | Bidang opsional                                                                     |
| Konfigurasi pipeline        | `Urutan`, `Kunci`, `Label`, `Izinkan lewati`, `Final`; tombol `Buka papan pipeline`                                                | Kosong menampilkan `Belum ada tahap pipeline.`; boolean dirender `Aktif`/`Nonaktif` |
| Konfigurasi kartu penilaian | `Kunci`, `Label`, `Bobot`, `Skor maksimum`                                                                                         | Kosong menampilkan `Belum ada kriteria kartu penilaian.`                            |
| Status loading              | Skeleton header, baris tabel, dan kartu                                                                                            | `loading.tsx` untuk rute                                                            |
| Status error                | Header `Terjadi kesalahan` / `Terjadi kesalahan tak terduga. Coba lagi.` dengan `Coba lagi`                                        | `error.tsx`; kesalahan cakupan mengalihkan ke `/403` alih-alih                      |

:::

## Papan pipeline {#hiring-manager-screen-pipeline}

`/hiring/pipeline` menampilkan papan tahap untuk satu lowongan yang ditugaskan
sekaligus. Pemilih hanya mencantumkan lowongan yang terlihat; kolom papan
mengikuti konfigurasi pipeline lowongan.
::: table {#tbl-hm-screen-pipeline caption="Bidang papan pipeline dan dialog pindah tahap"}

| Elemen           | Konten                                                                                                                             | Catatan status                                                                        |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Header halaman   | `Papan pipeline` / `Lacak lamaran per tahap untuk setiap lowongan dan majukan tahapnya.`; `Semua lowongan`                         | `Semua lowongan` menaut ke `/hiring/vacancies`                                        |
| Pemilih lowongan | Label `Lowongan`, placeholder `Pilih lowongan`                                                                                     | Memperbarui parameter `vacancyId`; lowongan OPEN pertama dipilih lebih dulu           |
| Status kosong    | `Belum ada lowongan` / `Buat lowongan terlebih dahulu, lalu lacak lamarannya di sini.`; `Ke halaman lowongan`                      | Ditampilkan bila tidak ada lowongan yang ditugaskan                                   |
| Kartu ringkasan  | Judul lowongan; `{status} · {total} lamaran ({inProgress} berjalan, {hired} diterima, {rejected} ditolak, {withdrawn} dibatalkan)` | Status dan jumlah terlokalisasi                                                       |
| Kolom tahap      | Label tahap, lencana jumlah, `Tidak ada lamaran pada tahap ini.` bila kosong                                                       | Papan memiliki `role="group"` dan setiap tahap `aria-label` sama dengan labelnya      |
| Kartu lamaran    | Nama kandidat (tautan bila `candidate.read`), lencana status, sumber, cap waktu melamar, tombol `Pindahkan`                        | `Pindahkan` hanya untuk manajer yang ditugaskan pada lamaran `Berjalan`               |
| Dialog pindah    | `Pindahkan lamaran` / `Pindahkan {candidate} dari {stage} ke tahap lain.`; `Tahap tujuan`; `Alasan (wajib)`; `Pindahkan lamaran`   | Tujuan: tahap setelahnya, `Ditolak`, `Dibatalkan`; alasan wajib untuk final/merugikan |
| Sukses pindah    | Toast `Tahap lamaran diperbarui.`                                                                                                  | Revalidasi pipeline, kandidat, detail kandidat, lowongan, dan penawaran               |

:::

## Daftar kandidat {#hiring-manager-screen-candidates}

`/hiring/candidates` mendaftar kandidat yang memiliki setidaknya satu lamaran
pada lowongan yang ditugaskan, dengan filter dan ukuran halaman 20 baris.
::: table {#tbl-hm-screen-candidates caption="Filter, kolom, dan status daftar Kandidat"}

| Elemen         | Label atau konten                                                                                                                    | Catatan                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Header halaman | `Kandidat` / `Telusuri profil kandidat dan lamaran dalam cakupan perekrutan Anda.`                                                   | Tidak ada aksi buat                                                                                                                        |
| Filter         | `Lowongan` (`Semua lowongan`), `Tahap` (`Semua tahap`), `Sumber` (`Semua sumber`), `Dari`, `Sampai`, `Terapkan filter`, `Atur ulang` | Opsi tahap: `APPLIED`, `SCREENING`, `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`; sumber berasal dari konfigurasi perekrutan |
| Status kosong  | `Tidak ada kandidat` / `Kandidat muncul di sini setelah melamar ke lowongan yang diterbitkan.`                                       | Ditampilkan pada baseline hasil seed                                                                                                       |
| Kolom tabel    | `Nama`, `Email`, `Telepon`, `Lamaran`, `Sumber`, `Melamar`, `Aksi`                                                                   | Telepon `—` bila null; sel lamaran mencantumkan judul lowongan, lencana tahap, dan lencana status                                          |
| Aksi baris     | Tautan `Lihat profil` ke `/hiring/candidates/[id]`                                                                                   | Nama juga menaut ke halaman detail yang sama                                                                                               |
| Paginasi       | `Sebelumnya`, nomor halaman, `Berikutnya`; pesan kursor tidak valid                                                                  | Riwayat kursor disimpan di parameter `history`                                                                                             |

:::
::: figure {#fig-hm-screen-candidates-annotated src="assets/id/desktop/candidates-annotated.annotated.webp" alt="Halaman Kandidat beranotasi dengan kotak 1 di sekitar lima bidang filter serta tombol Terapkan filter dan Atur ulang dan kotak 2 di sekitar panel Tidak ada kandidat" caption="Daftar Kandidat beranotasi: 1 filter, 2 status kosong"}
:::

## Detail kandidat {#hiring-manager-screen-candidate-detail}

`/hiring/candidates/[id]` menampilkan profil kandidat yang dapat dipakai ulang
dan setiap lamaran dalam cakupan beserta riwayat tahapnya.
::: table {#tbl-hm-screen-candidate-detail caption="Kartu, bidang, dan aksi detail Kandidat"}

| Bagian atau bidang | Konten                                                                                                                            | Catatan status                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Header halaman     | Nama lengkap kandidat sebagai `h1`; deskripsi `Profil kandidat untuk {email}.`; `Kembali ke kandidat`                             | Tautan kembali menuju `/hiring/candidates`                                                                                  |
| Profil kandidat    | `Email`, `Telepon`, lencana `Status` (`Aktif`/`Diarsipkan`), `Dibuat`                                                             | Telepon `—` bila null                                                                                                       |
| Bidang profil      | Grid kunci/nilai `Bidang profil` dari `candidate.profile`                                                                         | Tersembunyi bila profil tidak memiliki entri                                                                                |
| Lamaran            | Satu kartu per lamaran: judul lowongan (tautan bila `vacancy.read`), label tahap, waktu melamar, sumber, lencana tahap dan status | Kosong menampilkan `Tidak ada lamaran dalam cakupan` / `Kandidat ini tidak memiliki lamaran yang terlihat oleh peran Anda.` |
| Riwayat tahap      | Daftar berurutan `Dipindahkan dari {from} ke {to}` dengan lencana status, alasan bila tercatat dan waktu kejadian                 | Kosong menampilkan `Belum ada perubahan tahap.`                                                                             |
| Aksi               | `Pindahkan` bila manajer yang ditugaskan + `Berjalan`; `Konversi menjadi karyawan` hanya dengan `hiring.convert`                  | Konversi tersembunyi untuk peran ini; pindah membuka dialog yang sama dengan Pipeline                                       |
| Error dan loading  | 403 untuk kandidat di luar cakupan; 404 untuk ID tak dikenal; skeleton/batas kesalahan                                            | `error.tsx` menampilkan `Terjadi kesalahan` dengan `Coba lagi`                                                              |

:::

## Wawancara {#hiring-manager-screen-interviews}

`/hiring/interviews` dijaga `candidate.read` ATAU `application.manage`;
Manajer Perekrutan menjangkaunya lewat `candidate.read` sehingga melihat
daftar dan aksi kartu penilaian, tanpa kontrol penjadwalan atau pengelolaan.
::: table {#tbl-hm-screen-interviews caption="Bidang daftar Wawancara dan dialog kartu penilaian"}

| Elemen                 | Label atau konten                                                                                                                                                                                                                                                               | Catatan                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Header halaman         | `Wawancara` / `Jadwalkan wawancara, isi kartu penilaian, dan lacak hasilnya.`                                                                                                                                                                                                   | `Jadwalkan wawancara` tersembunyi (memerlukan `application.manage` + `candidate.read`)                               |
| Filter status          | `Semua wawancara`, `Akan datang`, `Dijadwalkan`, `Selesai`, `Tidak hadir`, `Dibatalkan`                                                                                                                                                                                         | `upcoming=true` digabung dengan `status`                                                                             |
| Kolom tabel            | `Kandidat`, `Lowongan`, `Dijadwalkan`, `Durasi`, `Mode`, `Pewawancara`, `Status`, `Aksi`                                                                                                                                                                                        | Kandidat menaut ke profil; durasi `{minutes} menit`; mode `Daring`/`Tatap muka`                                      |
| Status kosong          | `Tidak ada wawancara` / `Jadwalkan wawancara dari lamaran yang aktif.`                                                                                                                                                                                                          | `noApplicationsHint` hanya muncul untuk penjadwal                                                                    |
| Aksi baris             | `Kartu penilaian` untuk status selain `Dibatalkan`/`Tidak hadir`; `Perbarui`/`Batalkan` disembunyikan                                                                                                                                                                           | Server tetap memeriksa pewawancara yang ditugaskan atau manajer perekrutan vakansi                                   |
| Dialog kartu penilaian | `Kirim kartu penilaian` / `Nilai setiap kriteria untuk {candidate}. Skor mentah tidak pernah ditampilkan kepada kandidat.`; per kriteria `Bobot {weight} · maks {maxScore}`, `Skor`, `Komentar`; `Rekomendasi` (`Terima`, `Tolak`, `Tahan`); `Catatan`; `Kirim kartu penilaian` | Pesan tanpa kriteria `Lowongan ini belum memiliki kriteria kartu penilaian.`; kirim nonaktif bila tidak ada kriteria |
| Sukses kartu penilaian | Toast `Kartu penilaian dikirim.`                                                                                                                                                                                                                                                | Pengiriman ulang membuat versi baru dan menulis `SCORECARD_RESUBMITTED`                                              |

:::

## Penawaran {#hiring-manager-screen-offers}

`/hiring/offers` dijaga `offer.manage` ATAU `candidate.read`; Manajer
Perekrutan menjangkaunya hanya-baca dan melihat bidang gaji disamarkan.
Pengelolaan penawaran (buat/kirim/ubah templat) memerlukan
`hris.hiring.offer.manage`, yang dipegang peran Recruiter (`HRIS-ROLE-005`) dan
Platform Admin (`HRIS-ROLE-001`) pada registry hasil seed; peran ini tidak
memiliki kontrol persetujuan, pembuatan, pengiriman, atau pengelolaan (lihat
[Penawaran dan tinjauan penawaran](#hiring-manager-wf-offers)).
::: table {#tbl-hm-screen-offers caption="Daftar Penawaran, gaji tersamar, dan kartu templat"}

| Elemen            | Label atau konten                                                                                                                | Catatan                                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman    | `Penawaran` / `Buat, tinjau, dan kirim surat penawaran kepada kandidat.`                                                         | `Penawaran baru` tersembunyi (memerlukan `offer.manage`)                                                                                                |
| Filter status     | `Semua status`, `Draf`, `Siap dikirim`, `Terkirim`, `Diterima`, `Ditolak`, `Kedaluwarsa`                                         | Parameter kueri `status`                                                                                                                                |
| Petunjuk tersamar | `Gaji yang ditawarkan disamarkan karena peran Anda tidak dapat melihat bidang gaji.`                                             | Hanya tampil bila ada penawaran terlihat dengan gaji tersamar                                                                                           |
| Kolom tabel       | `Kandidat`, `Lowongan`, `Status`, `Gaji ditawarkan`, `Tanggal mulai`, `Tanggal kedaluwarsa`, `Kanal`, `Terkirim`, `Aksi`         | Kandidat menaut ke profil; gaji tersamar `••••` tooltip `Disembunyikan karena peran Anda tidak dapat melihat bidang ini`; `Kirim penawaran` tersembunyi |
| Status kosong     | `Tidak ada penawaran` / `Pindahkan lamaran ke tahap OFFER, lalu buat penawaran.`                                                 | Baseline hasil seed menampilkan panel ini                                                                                                               |
| Templat penawaran | Judul `Templat penawaran`, deskripsi `Templat yang tersedia untuk surat penawaran.`; kolom `Nama`, `Aktif`, `Diperbarui`, `Aksi` | Buat/Ubah tersembunyi; kosong `Belum ada templat penawaran.`; tidak ada `Kirim penawaran`, kontrol persetujuan, atau pengelolaan                        |

:::

## Katalog laporan {#hiring-manager-screen-reports}

`/reports` hanya merender definisi laporan yang izinnya dipegang peran. Empat
kartu dikelompokkan di Karyawan, Perekrutan, dan Kinerja.
::: table {#tbl-hm-screen-reports caption="Kartu katalog laporan yang terlihat oleh Manajer Perekrutan"}

| Modul      | Judul kartu                 | Kunci                             | Filter ditampilkan | Aksi           |
| ---------- | --------------------------- | --------------------------------- | ------------------ | -------------- |
| Karyawan   | `Jumlah karyawan`           | `employee.headcount`              | 9 filter           | `Buka laporan` |
| Perekrutan | `Pipeline rekrutmen`        | `hiring.pipeline`                 | 10 filter          | `Buka laporan` |
| Perekrutan | `Kandidat rekrutmen`        | `hiring.candidates`               | 11 filter          | `Buka laporan` |
| Kinerja    | `Distribusi rating kinerja` | `performance.rating_distribution` | 4 filter           | `Buka laporan` |

:::
::: figure {#fig-hm-screen-reports-catalog src="assets/id/desktop/reports-catalog.webp" alt="Katalog Laporan dengan kartu Karyawan Jumlah karyawan, Perekrutan Pipeline rekrutmen dan Kandidat rekrutmen, serta Kinerja Distribusi rating kinerja, masing-masing dengan jumlah filter dan tombol Buka laporan" caption="Katalog laporan menampilkan empat laporan yang terlihat oleh Manajer Perekrutan"}
:::

## Detail laporan {#hiring-manager-screen-report-detail}

Setiap laporan memakai tata letak yang sama: header dengan aksi, kartu filter,
meta hasil, peringatan tersamar bila relevan, kartu tampilan tersimpan, dan
tabel hasil atau status kosong. Bidang filter menerima nilai biasa di URL;
server menormalkan, menolak kunci tak dikenal, dan memeriksa rentang tanggal.
::: table {#tbl-hm-screen-report-matrix caption="Matriks detail laporan untuk empat laporan dalam cakupan"}

| Kunci laporan                     | Filter (label)                                                                                                                   | Kolom hasil (seperti dirender)                                                                                                                                                                         | Kolom tersamar dan catatan                                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `employee.headcount`              | `ID unit organisasi`, `Status`, `ID jenis kepegawaian`, `Tanggal`, `Per tanggal`, `Dari`, `Sampai`, `Tahun`, `Tahun periode`     | `Month`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Status`, `Employment Type Id`, `Employment Type Code`, `Headcount`                                                                          | Tidak ada; cakupan perusahaan hasil seed mengembalikan satu baris agregat; tidak ada tangkapan layar yang di-commit (lihat di bawah) |
| `hiring.pipeline`                 | `ID lowongan`, `Tahap`, `Sumber`, `Status`, `Dari`, `Sampai`, `Tanggal mulai`, `Tanggal akhir`, `Tanggal dari`, `Tanggal sampai` | `Vacancy Id`, `Vacancy Title`, `Company Id`, `Stage`, `Source`, `Count`                                                                                                                                | Tidak ada; dalam cakupan lowongan yang ditugaskan                                                                                    |
| `hiring.candidates`               | Sepuluh filter yang sama ditambah `Cari` (`q`)                                                                                   | `Candidate Id`, `Full Name`, `Email`, `Phone`, `Status`, `Latest Vacancy Id`, `Latest Vacancy Title`, `Company Id`, `Current Stage`, `Application Status`, `Source`, `Applied At`, `Application Count` | Tidak ada: `email` dan `phone` memerlukan `candidate.read` (dipegang); dalam cakupan lowongan yang ditugaskan                        |
| `performance.rating_distribution` | `ID siklus`, `Siklus`, `ID unit organisasi`, `ID perusahaan`                                                                     | `Cycle Id`, `Cycle Name`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Count`                                                                                                                     | `Rating` disamarkan (perlu `performance.cycle.read`); peringatan mencantumkan `Rating`; tidak ada tinjauan di seed sehingga 0 baris  |

:::
::: table {#tbl-hm-screen-report-detail caption="Wilayah dan aksi detail Laporan"}

| Wilayah                  | Konten                                                                                                                                                                                        | Catatan                                                                                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman           | Judul laporan sebagai `h1`; `Kembali ke laporan`, `Simpan tampilan`, `Ekspor`                                                                                                                 | `Ekspor` nonaktif; di bawah header `Anda memerlukan izin untuk meminta ekspor.`                                                                                  |
| Kartu filter             | Judul `Filter`; deskripsi `Hanya filter yang didukung laporan ini yang dikirim ke kueri.`; `Terapkan filter`, `Atur ulang`                                                                    | Input bertipe: bidang tanggal merender pemilih tanggal, `Cari` teks                                                                                              |
| Meta hasil               | `{count} baris`; `Per {time}`; lencana `Diterapkan: {name}` dan `Hapus tampilan` saat tampilan diterapkan                                                                                     | Waktu diformat dalam zona waktu pelaporan (`Asia/Jakarta` di seed)                                                                                               |
| Peringatan tersamar      | `Beberapa field disamarkan untuk peran Anda` / `Nilai yang tidak dapat dibaca peran Anda dihilangkan: {fields}`                                                                               | Tampil untuk `performance.rating_distribution` (`Rating`)                                                                                                        |
| Kartu tampilan tersimpan | Judul `Tampilan tersimpan`; deskripsi `Tampilan pribadi bersifat personal. Tampilan dibagikan mengevaluasi cakupan Anda sendiri saat diterapkan.`; daftar atau `Belum ada tampilan tersimpan` | Baris daftar memiliki nama, lencana `Pribadi`/`Dibagikan`/`Dibagikan oleh pengguna lain`, `Diperbarui {time}`, `Terapkan`, `Ubah`/`Hapus` untuk tampilan sendiri |
| Tabel hasil              | Tabel laporan dengan caption `Hasil {report}`                                                                                                                                                 | Status kosong `Tidak ada baris yang cocok` dan `Hapus filter` bila filter aktif                                                                                  |
| Kesalahan filter         | Peringatan `Filter tidak diterima` dengan teks kesalahan berkode                                                                                                                              | Dipicu `VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE`                                                                                              |

:::
::: figure {#fig-hm-screen-report-hiring-pipeline src="assets/id/desktop/report-hiring-pipeline.webp" alt="Laporan Pipeline rekrutmen dengan sepuluh bidang filter, nol baris per 1 Januari 2026, Ekspor nonaktif, status kosong tampilan tersimpan dan panel hasil kosong" caption="Laporan Pipeline rekrutmen dengan filter, tampilan tersimpan kosong, dan hasil kosong"}
:::
::: figure {#fig-hm-screen-report-candidates-annotated src="assets/id/desktop/report-candidates-annotated.annotated.webp" alt="Laporan Kandidat rekrutmen beranotasi dengan kotak 1 di sekitar tombol Ekspor nonaktif dan kotak 2 di sekitar panel filter" caption="Laporan Kandidat rekrutmen beranotasi: 1 Ekspor nonaktif, 2 panel filter"}
:::
::: figure {#fig-hm-screen-report-rating src="assets/id/desktop/report-rating-distribution.webp" alt="Laporan Distribusi rating kinerja dengan empat filter, nol baris, peringatan tersamar yang mencantumkan Rating, status kosong tampilan tersimpan dan panel hasil kosong" caption="Laporan Distribusi rating kinerja dengan kolom Rating disamarkan"}
:::

## Status Jumlah karyawan dan batasan tangkapan {#hiring-manager-screen-report-headcount-error}

Laporan `employee.headcount` memerlukan `hris.report.view` (dipegang) dan
merender normal di aplikasi: header `Jumlah karyawan`, sembilan filter,
`Per {time}`, dan satu baris agregat hasil seed (`2026-12`, `ENG`
`Engineering`, `ACTIVE`, `FULL_TIME`, jumlah formasi `12`). Tidak ada
tangkapan layar yang di-commit untuk rute ini: pada preload jam beku bersama
saat ini, chunk server terbundel memanggil `Date.UTC`, yang tidak tersedia di
runtime preload, sehingga rute melempar galat dan merender batas kesalahan
server (`Terjadi kesalahan` / `Terjadi kesalahan tak terduga. Coba lagi.`).
Mengirim halaman kesalahan itu sebagai tangkapan layar akan menyesatkan
tentang laporan tersebut, jadi rute didokumentasikan di sini dan pada [Detail
laporan](#hiring-manager-screen-report-detail) tanpa gambar. Perbaikan tooling
bersama akan memungkinkan tangkapan dipulihkan.

## Dialog tampilan tersimpan {#hiring-manager-screen-saved-views}

Tampilan tersimpan dijangkau dari tombol `Simpan tampilan` dan setiap baris
tampilan di halaman detail laporan. Manajer Perekrutan hanya dapat membuat,
mengubah, dan menghapus tampilan pribadi; berbagi disembunyikan.
::: table {#tbl-hm-screen-saved-views caption="Bidang, tombol, dan pesan dialog tampilan tersimpan"}

| Dialog atau kontrol    | Bidang atau pesan                                                                                                                                                                          | Aturan atau status                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Dialog Simpan tampilan | Judul `Simpan tampilan`; deskripsi `Beri nama kombinasi filter ini untuk akses cepat.`; `Nama tampilan` (placeholder `mis. Staf Jakarta aktif`); `Visibilitas`; `Batal`, `Simpan tampilan` | Nama wajib maks 120 karakter; Visibilitas hanya menawarkan `Pribadi`                                    |
| Petunjuk visibilitas   | `Membagikan tampilan memerlukan izin pengelola katalog laporan.`                                                                                                                           | Tampil saat `canShare` salah (`hris.report.catalog.manage` tidak ada)                                   |
| Ubah tampilan          | Judul `Ubah tampilan tersimpan`; deskripsi `Perbarui nama atau visibilitas tampilan ini.`; `Simpan perubahan`                                                                              | Hanya pemilik yang melihat `Ubah` dan `Hapus`; tampilan dibagikan orang lain hanya-baca untuk peran ini |
| Konfirmasi hapus       | `Hapus tampilan tersimpan?`; `Hapus "{name}"? Tindakan ini tidak dapat dibatalkan.`; `Batal`, `Hapus tampilan`                                                                             | AlertDialog untuk konfirmasi destruktif                                                                 |
| Toast sukses           | `Tampilan tersimpan dibuat.`, `Tampilan tersimpan diperbarui.`, `Tampilan tersimpan dihapus.`                                                                                              | Dilokalkan                                                                                              |
| Pesan kesalahan        | `validation.required`, `validation.maxLength`, `REPORT_VIEW_CONFLICT`                                                                                                                      | Nama duplikat menampilkan `Tampilan tersimpan dengan nama ini sudah ada.`                               |

:::

## Notifikasi {#hiring-manager-screen-notifications}

`/notifications` dijaga sesi dan hanya menampilkan notifikasi pengguna yang
masuk. Halaman ini tidak memiliki token izin.
::: table {#tbl-hm-screen-notifications caption="Wilayah, anatomi item, dan status halaman Notifikasi"}

| Elemen          | Label atau konten                                                                                                                                                                                                                    | Catatan status                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman  | `Notifikasi` / `Pembaruan dan peringatan untuk akun Anda.`; filter `Semua`/`Belum dibaca`; `Tandai semua dibaca`                                                                                                                     | `Tandai semua dibaca` nonaktif saat jumlah belum dibaca 0                                                                                                                          |
| Status kosong   | Semua: `Tidak ada notifikasi` / `Semua beres. Peringatan baru akan muncul di sini.` / `Kembali ke dasbor`; belum dibaca: `Tidak ada notifikasi belum dibaca` / `Anda sudah membaca semua notifikasi.` / `Tampilkan semua notifikasi` | Panel kosong memakai ikon lonceng mati                                                                                                                                             |
| Item notifikasi | Subjek atau `Notifikasi`; lencana `Belum dibaca` atau `Sudah dibaca`; isi atau `Tidak ada isi pesan.`; cap waktu                                                                                                                     | Item belum dibaca memiliki garis aksen kiri, latar redup, dan tombol `Tandai dibaca`                                                                                               |
| Aksi            | `Tandai dibaca` (`Menandai dibaca...` saat menunggu); `Tandai semua dibaca` (`Menandai semua...`)                                                                                                                                    | Toast `Notifikasi ditandai sudah dibaca.` / `Semua notifikasi ditandai sudah dibaca.`; kesalahan memetakan `conflictState` ke `Notifikasi ini sudah tidak berstatus belum dibaca.` |
| Paginasi        | `Sebelumnya`, nomor halaman, `Berikutnya`; `{count} notifikasi`                                                                                                                                                                      | Riwayat kursor disimpan di parameter `history`                                                                                                                                     |

:::

## Pengaturan — Profil {#hiring-manager-screen-settings-profile}

`/settings/profile` dibungkus tata letak pengaturan dengan header `Pengaturan`,
deskripsi `Kelola profil dan preferensi Anda.` dan subnavigasi vertikal
(Profil, Kata sandi, Tampilan, Keamanan).
::: table {#tbl-hm-screen-settings-profile caption="Bidang dan validasi pengaturan Profil"}

| Bidang atau kontrol | Label           | Aturan dan status                                                                                                                                          |
| ------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nama                | `Nama`          | Wajib; 2–120 karakter (`validation.nameLength`)                                                                                                            |
| Email               | `Email`         | Email valid (`validation.email`); mengubahnya menandai email belum terverifikasi dan mungkin mengirim verifikasi; duplikat menampilkan `errors.emailInUse` |
| Telepon             | `Telepon`       | Opsional; maks 40 karakter                                                                                                                                 |
| Jabatan             | `Jabatan`       | Opsional; maks 120 karakter                                                                                                                                |
| Simpan              | `Simpan profil` | Toast `Profil diperbarui.`; tombol nonaktif saat menunggu dengan spinner                                                                                   |

:::
::: figure {#fig-hm-screen-settings-profile src="assets/id/desktop/settings-profile.webp" alt="Formulir pengaturan Profil dengan bidang Nama, Email, Telepon, dan Jabatan serta tombol Simpan profil di dalam tata letak Pengaturan" caption="Formulir pengaturan Profil"}
:::

## Pengaturan — Kata sandi {#hiring-manager-screen-settings-password}

`/settings/password` memakai alur ubah kata sandi Better Auth dan mencabut
sesi lain setelah berhasil.
::: table {#tbl-hm-screen-settings-password caption="Bidang dan validasi pengaturan Kata sandi"}

| Bidang atau kontrol        | Label                        | Aturan dan status                                                                              |
| -------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------- |
| Kata sandi saat ini        | `Kata sandi saat ini`        | Wajib (`validation.required`)                                                                  |
| Kata sandi baru            | `Kata sandi baru`            | 8–128 karakter (`validation.passwordLength`)                                                   |
| Konfirmasi kata sandi baru | `Konfirmasi kata sandi baru` | Wajib; harus cocok dengan kata sandi baru (`validation.passwordMismatch`)                      |
| Kirim                      | `Perbarui kata sandi`        | Toast `Kata sandi diperbarui.`; kata sandi saat ini salah menampilkan `Kata sandi Anda salah.` |

:::
::: figure {#fig-hm-screen-settings-password src="assets/id/desktop/settings-password.webp" alt="Formulir pengaturan Kata sandi dengan bidang Kata sandi saat ini, Kata sandi baru, dan Konfirmasi kata sandi baru serta tombol Perbarui kata sandi" caption="Formulir pengaturan Kata sandi"}
:::

## Pengaturan — Tampilan {#hiring-manager-screen-settings-appearance}

`/settings/appearance` menerapkan preferensi tema dan tema warna segera dan
menyimpan bahasa antarmuka melalui aksi `setLocale`.
::: table {#tbl-hm-screen-settings-appearance caption="Kontrol pengaturan Tampilan"}

| Kontrol    | Opsi atau konten                                                                                      | Perilaku                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Tema       | Grup toggle `Terang`, `Gelap`, `Sistem`                                                               | Memanggil penyedia tema; berlaku segera                           |
| Bahasa     | Select yang menampilkan `English` atau `Bahasa Indonesia`                                             | Memanggil `setLocale`, mengatur cookie `locale`, dan memuat ulang |
| Tema warna | Grid kartu palet hasil generate (`Stripe` bawaan, `AMOLED`, `Aura`, dan palet hasil generate lainnya) | Memilih kartu memanggil `setColorTheme` dan berlaku segera        |
| Deskripsi  | `Pilih palet untuk mode terang dan gelap. Default-nya adalah palet bergaya Stripe.`                   | Dilokalkan                                                        |

:::
::: figure {#fig-hm-screen-settings-appearance src="assets/id/desktop/settings-appearance.webp" alt="Halaman pengaturan Tampilan dengan toggle tema Terang, Gelap dan Sistem, select bahasa English, dan grid kartu tema warna dengan Stripe terpilih" caption="Pengaturan Tampilan dengan tema, bahasa, dan tema warna"}
:::

## Pengaturan — Keamanan {#hiring-manager-screen-settings-security}

`/settings/security` merender satu kartu `Keamanan` untuk autentikasi dua
faktor. Tidak ada kartu penghapusan akun di halaman ini.
::: table {#tbl-hm-screen-settings-security caption="Pengaturan Keamanan dan dialog autentikasi dua faktor"}

| Elemen atau langkah | Label atau konten                                                                                                                                                                      | Status atau kesalahan                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Kartu               | `Keamanan` / `Lindungi akun Anda dengan autentikasi dua faktor.`; label `Autentikasi dua faktor`; lencana `Nonaktif` atau `Aktif`; tombol `Aktifkan 2FA` atau `Nonaktifkan 2FA`        | Akun demo seed mulai `Nonaktif`; membuka dan menutup mereset status                             |
| Aktifkan langkah 1  | Dialog `Aktifkan 2FA`; bidang `Konfirmasi kata sandi Anda.`; tombol `Batal`, `Aktifkan 2FA`                                                                                            | Kata sandi salah menampilkan `Kata sandi Anda salah.`                                           |
| Aktifkan langkah 2  | Kode QR; `Pindai kode QR ini dengan aplikasi autentikator Anda.`; `Simpan kode cadangan ini di tempat aman. Setiap kode hanya bisa dipakai sekali.`; `Kode 6 digit`; `Verifikasi kode` | Kode tidak valid jatuh ke `Kode itu tidak valid.`; toast sukses `Autentikasi dua faktor aktif.` |
| Nonaktifkan         | Dialog `Nonaktifkan 2FA`; bidang `Konfirmasi kata sandi Anda.`; tombol `Batal`, `Nonaktifkan 2FA`                                                                                      | Toast sukses `Autentikasi dua faktor nonaktif.`                                                 |

:::
::: figure {#fig-hm-screen-settings-security src="assets/id/desktop/settings-security.webp" alt="Halaman pengaturan Keamanan dengan kartu Autentikasi dua faktor berstatus Nonaktif dan tombol Aktifkan 2FA" caption="Pengaturan Keamanan dengan autentikasi dua faktor nonaktif"}
:::

## Kehadiran saya (khusus sesi) {#hiring-manager-screen-my-attendance}

`/me/attendance` dapat dijangkau lewat URL langsung meskipun item navigasi
`Kehadiran saya` disembunyikan (memerlukan `hris.attendance.read`). Halaman
dijaga sesi, menyelesaikan data karyawan yang tertaut ke akun yang masuk
(`STC-00006`), dan merender kartu absen. Tidak ada bidikan manifes yang
di-commit untuk rute ini karena CLI cakupan tidak mencantumkannya sebagai
terjangkau dan validator manifes hanya menerima rute terjangkau/direct CLI;
layar didokumentasikan bidang demi bidang di sini.
::: table {#tbl-hm-screen-my-attendance caption="Bidang, kontrol, dan status Kehadiran saya"}

| Elemen                | Konten                                                                                                                                                                                                   | Catatan status                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman        | `Kehadiran saya` / `Lakukan check-in dan check-out, lihat riwayat kehadiran, dan ajukan koreksi.` (`My attendance` / `Check in and out, review your attendance history and submit correction requests.`) | Satu `h1`; tidak ada entri navigasi                                                                                                |
| Tanpa karyawan        | `Belum ada data karyawan tertaut` / `Akun Anda belum tertaut ke data karyawan. Hubungi HR untuk menautkannya.`                                                                                           | Panel kosong bila sesi tidak memiliki karyawan tertaut; `STC-00006` tertaut pada seed                                              |
| Kartu Hari ini        | Judul `Hari ini`; subjudul `{today} · {timezone}`; lencana status `Belum absen`, `Menunggu`, atau status hari (`Hadir`, `Terlambat`, `Tidak hadir`, `Cuti`, `Libur`, `Pengecualian`)                     | `Belum absen` pada baseline hasil seed sebelum absen                                                                               |
| Nilai hari ini        | `Check-in`, `Check-out` (`—` sebelum absen), `Kerja`, `Terlambat` (`0 menit`)                                                                                                                            | Dirender sebagai daftar definisi empat kolom                                                                                       |
| Mode kerja            | Select `Mode kerja` dengan `Di kantor (WFO)` dan `Dari rumah (WFH)`                                                                                                                                      | Opsi WFH nonaktif bila `ATTENDANCE.wfh_enabled` salah; seed benar                                                                  |
| Foto                  | Input file `Foto absensi` dengan petunjuk `Foto diperlukan untuk absensi ini.`                                                                                                                           | Dirender bila `ATTENDANCE.photo_required` benar (seed)                                                                             |
| Koordinat             | `Lintang (opsional)`, `Bujur (opsional)`, dan petunjuk mengosongkan untuk lokasi perangkat                                                                                                               | Tampil untuk WFO; koordinat manual bila browser memblokir lokasi                                                                   |
| Tombol                | `Check-in`, `Check-out`                                                                                                                                                                                  | Check-in nonaktif saat menunggu atau ada check-in terbuka; Check-out nonaktif sampai ada check-in terbuka; memanggil API kehadiran |
| Tautan koreksi        | Tombol `Permintaan koreksi` menaut ke `/me/attendance/corrections`                                                                                                                                       | Selalu tampil; tombol `Cuti saya` tersembunyi tanpa `hris.leave.read`                                                              |
| Bagian tersembunyi    | `Riwayat kehadiran` dan `Kuota cuti`                                                                                                                                                                     | Tersembunyi untuk peran ini (memerlukan `hris.attendance.read` / `hris.leave.read`)                                                |
| Error dan umpan balik | Peringatan formulir untuk kesalahan absen; toast `Check-in berhasil.` / `Check-out berhasil.`                                                                                                            | Kode kesalahan termasuk `CAMERA_PERMISSION_REQUIRED`, `OUTSIDE_GEOFENCE`, `WFH_QUOTA_EXCEEDED`                                     |

:::

## Koreksi kehadiran (khusus sesi) {#hiring-manager-screen-attendance-corrections}

`/me/attendance/corrections` dapat dijangkau lewat URL langsung dan dari
tombol `Permintaan koreksi` di `/me/attendance`. Halaman dijaga sesi dan
mengirim koreksi untuk data karyawan pengguna yang masuk sendiri melalui
`createCorrectionAction`. Tidak ada bidikan manifes yang di-commit untuk
alasan CLI yang sama dengan `/me/attendance`.
::: table {#tbl-hm-screen-attendance-corrections caption="Bidang, daftar, dan status Koreksi kehadiran"}

| Elemen                       | Konten                                                                                                                                | Catatan status                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Header halaman               | `Koreksi kehadiran` / `Ajukan koreksi untuk absensi yang hilang atau salah dan pantau statusnya.`; tombol `Kembali ke kehadiran saya` | Menaut ke `/me/attendance`                                                                                             |
| Tanpa karyawan               | `Belum ada data karyawan tertaut` / `Akun Anda belum tertaut ke data karyawan. Hubungi HR untuk menautkannya.`                        | Menggantikan formulir bila tidak ada karyawan tertaut                                                                  |
| Kartu permintaan             | Judul `Ajukan koreksi`; deskripsi `Sebutkan absensi yang perlu diperbaiki dan waktu yang seharusnya.`                                 | Dirender bila karyawan tertaut                                                                                         |
| Tanggal kerja                | Input tanggal `Tanggal kerja`                                                                                                         | Tanggal valid; bukan masa depan; dalam `ATTENDANCE.correction_window_days` (7)                                         |
| Jenis koreksi                | Select `Jenis koreksi`: `Check-in hilang`, `Check-out hilang`, `Waktu salah`                                                          | Nilai enum `MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`                                                                   |
| Waktu absensi yang diusulkan | Input datetime-local `Waktu absensi yang diusulkan`                                                                                   | Wajib                                                                                                                  |
| Alasan                       | Textarea `Alasan`                                                                                                                     | Wajib, maks 2000 karakter                                                                                              |
| Kirim                        | `Ajukan koreksi` (`Mengirim...` saat menunggu)                                                                                        | Toast sukses `Permintaan koreksi telah diajukan.`; duplikat menunggu mengembalikan `CORRECTION_ALREADY_EXISTS`         |
| Permintaan koreksi saya      | Kartu `Permintaan koreksi saya` dengan kolom `Tanggal kerja`, `Jenis`, `Status`, `Alasan`                                             | Status kosong `Belum ada permintaan koreksi.`; status `Menunggu`, `Disetujui`, `Ditolak`, `Dikembalikan`, `Dibatalkan` |
| Efek samping                 | Membuat koreksi PENDING, memulai alur kerja `ATTENDANCE_CORRECTION`, menulis audit `ATTENDANCE_CORRECTION_REQUESTED`                  | Manajer Perekrutan tidak dapat memutusnya; `/approvals` mengalihkan ke `/403`                                          |

:::

## Tata letak seluler {#hiring-manager-screen-mobile}

Tangkapan seluler (390 × 844) menunjukkan sidebar yang diciutkan, kartu
bertumpuk, dan tabel yang bergulir horizontal. Gambar di bawah menunjukkan
dasbor, status kosong lowongan, status kosong notifikasi, dan pengaturan
tampilan di seluler; tata letak yang sama ada untuk setiap layar yang
ditangkap dan untuk kedua locale di
`docs/manual/src/roles/hiring-manager/assets/<locale>/mobile/`.
::: figure {#fig-hm-screen-mobile-dashboard src="assets/id/mobile/dashboard.webp" alt="Dasbor seluler dengan header hamburger, judul Dasbor dan tombol Profil, kartu profil bertumpuk dan kartu statistik Peran" caption="Dasbor seluler dengan navigasi diciutkan dan kartu bertumpuk"}
:::
::: figure {#fig-hm-screen-mobile-vacancies src="assets/id/mobile/vacancies.webp" alt="Halaman Lowongan seluler dengan header diciutkan, judul, chip status membungkus dan panel Belum ada lowongan" caption="Halaman Lowongan seluler dengan filter membungkus dan status kosong"}
:::
::: figure {#fig-hm-screen-mobile-notifications src="assets/id/mobile/notifications.webp" alt="Halaman Notifikasi seluler dengan header diciutkan, filter Semua dan Belum dibaca, tombol Tandai semua dibaca dan panel Tidak ada notifikasi" caption="Halaman Notifikasi seluler dengan filter dan status kosong"}
:::
::: figure {#fig-hm-screen-mobile-appearance src="assets/id/mobile/settings-appearance.webp" alt="Halaman pengaturan Tampilan seluler dengan subnavigasi Pengaturan, toggle tema, select bahasa dan kartu tema warna bertumpuk" caption="Pengaturan Tampilan seluler dengan kontrol bertumpuk"}
:::

## Halaman dan status kesalahan {#hiring-manager-screen-error-pages}

Manajer Perekrutan menemui halaman 403 dan 404 global yang sama dengan semua
peran serta batas kesalahan server tingkat rute pada segmen hiring,
candidates, vacancies, reports, exports, dan notifications.
::: table {#tbl-hm-screen-errors caption="Halaman kesalahan, batas kesalahan, dan status umpan balik"}

| Status atau halaman        | Konten yang ditampilkan                                                                                    | Pemicu                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `/403`                     | `403`, `Akses ditolak`, `Anda tidak punya izin untuk melihat halaman ini.`, `Kembali ke dasbor`            | Guard halaman atau pemeriksaan cakupan gagal, termasuk `/exports` dan data tak ditugaskan |
| Tidak ditemukan (404)      | `Halaman tidak ditemukan` / `Halaman yang Anda cari tidak ada.`                                            | Rute tak dikenal atau kunci lowongan/kandidat/laporan tak dikenal                         |
| Batas kesalahan server     | `Terjadi kesalahan` / `Terjadi kesalahan tak terduga. Coba lagi.` dengan `Coba lagi`                       | `error.tsx` di hiring, candidates/[id], vacancies/[id], reports, exports                  |
| Batas kesalahan notifikasi | `Gagal memuat notifikasi` / `Terjadi kesalahan saat memuat notifikasi Anda. Coba lagi.` dengan `Coba lagi` | `notifications/error.tsx`                                                                 |
| Skeleton loading           | Skeleton header, tab, dan baris dengan `aria-busy="true"`                                                  | `loading.tsx` untuk hiring dan rute bersarang                                             |
| Umpan balik toast          | Toast sukses dan error Sonner                                                                              | Mutasi seperti pindah tahap, kartu penilaian, tampilan tersimpan, notifikasi              |
| Peringatan formulir        | `FormAlert` di bawah judul formulir                                                                        | Kesalahan aksi dipetakan ke kunci `errors.*`                                              |
| Peringatan filter laporan  | `Alert` destruktif berjudul `Filter tidak diterima`                                                        | `VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE` di detail laporan            |

:::
