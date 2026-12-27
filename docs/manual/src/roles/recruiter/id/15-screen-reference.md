# Layar dan bidang Recruiter {#recruiter-screens}

Bab ini adalah referensi bidang demi bidang untuk setiap layar yang dapat
dijangkau Recruiter pada baseline hasil seed, termasuk dua rute detail dinamis
dan tiga halaman portal karier publik. Tangkapan layar diambil dari basis data
dev hasil seed melalui harness jam beku dalam bahasa Inggris (`en`) dan Bahasa
Indonesia (`id`), desktop 1440×900 dan mobile 390×844. Label UI bahasa Inggris
dikutip dalam tanda kurung bila berbeda dari bahasa Indonesia.

## Kerangka dan header bersama {#recruiter-screen-shared}

Setiap layar terautentikasi dirender di dalam kerangka aplikasi:

- Sidebar yang dapat dibuka/tutup dengan empat grup dan delapan tautan aplikasi
  Recruiter (Beranda, Pekerjaan, Rekrutmen, Laporan) plus sub-navigasi
  pengaturan di dalam `/settings/*` dan menu akun.
- Header dengan tombol buka/tutup sidebar, breadcrumb, lonceng notifikasi,
  pemilih bahasa (`English` / `Bahasa Indonesia`), tombol tema, dan menu akun
  (Profil, Kata sandi, Tampilan, Keamanan).
- Satu `h1` per halaman yang dirender `PageHeader`; halaman `/settings/*`
  berbagi `h1` **Pengaturan** (`Settings`) dan merender kartu sub-halaman aktif
  di bawah sub-navigasi pengaturan (Profil, Kata sandi, Tampilan, Keamanan).
- Umpan balik memakai toast saat sukses dan `FormAlert` untuk kesalahan tingkat
  form. Semua dialog memiliki judul, footer Batal/konfirmasi, spinner memuat,
  dan mempertahankan status form saat kesalahan.

## Dasbor {#recruiter-screen-dashboard}

`/dashboard` merender cabang dasbor layanan mandiri karena Recruiter tidak
memiliki `hris.identity.user.read`. Halaman ini tidak pernah menampilkan
hitungan pengguna tenant, grafik, atau tabel pengguna terbaru.

::: figure {#fig-recruiter-screen-dashboard src="assets/id/desktop/dashboard.webp" alt="Dasbor Recruiter dengan kartu profil, kartu statistik Peran, Status dan Keamanan, serta pintasan Profil, Kata sandi dan Keamanan" caption="Tampilan layanan mandiri dasbor Recruiter"}
:::

::: table {#tbl-recruiter-screen-dashboard caption="Area dan bidang dasbor"}

| Area            | Bidang atau kontrol          | Nilai dan perilaku                                                                         |
| --------------- | ---------------------------- | ------------------------------------------------------------------------------------------ |
| Header halaman  | Judul dan deskripsi          | Dasbor (Dashboard) — Ringkasan tim dan akses Anda. (A quick view of your team and access.) |
| Aksi header     | Tombol Profil                | Menaut ke `/settings/profile` (Profil)                                                     |
| Kartu profil    | Inisial avatar               | Huruf awal nama tampilan, tampil sebagai `R` untuk Recruiter                               |
| Kartu profil    | Label Profil, nama, email    | Profil (Profile); Recruiter; `recruiter@example.com`                                       |
| Kartu profil    | Lencana peran dan status     | Recruiter (label peran) dan Aktif (Active)                                                 |
| Kartu profil    | Jabatan, Telepon             | Jabatan (Job title) Recruiter; Telepon (Phone) tanda pisah karena telepon hasil seed null  |
| Kartu statistik | Peran, Status, Keamanan      | Recruiter; Aktif; Nonaktif (Keamanan Nonaktif) — dua faktor tidak aktif                    |
| Tombol pintasan | Profil, Kata sandi, Keamanan | Menaut ke `/settings/profile`, `/settings/password`, `/settings/security`                  |

:::

## Notifikasi {#recruiter-screen-notifications}

`/notifications` mencantumkan pesan notifikasi pengguna yang masuk (pesan di
aplikasi dari peristiwa perekrutan dan modul lain). Baseline hasil seed memiliki
nol notifikasi.

::: figure {#fig-recruiter-screen-notifications src="assets/id/desktop/notifications.webp" alt="Halaman Notifikasi dengan filter Semua dan Belum dibaca, tombol Tandai semua dibaca, dan status kosong Tidak ada notifikasi" caption="Halaman Notifikasi dengan filter dan status kosong hasil seed"}
:::

::: table {#tbl-recruiter-screen-notifications caption="Kontrol dan bidang halaman Notifikasi"}

| Bidang atau kontrol | Perilaku                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Judul dan deskripsi | Notifikasi (Notifications) — Pembaruan dan peringatan untuk akun Anda. (Updates and alerts for your account.)                                                                                                                  |
| Grup filter         | Semua (All) dan Belum dibaca (Unread only); filter aktif menampilkan `aria-current=page`                                                                                                                                       |
| Tandai semua dibaca | Nonaktif bila jumlah belum dibaca nol; menandai semua notifikasi `SENT` milik aktor menjadi `READ`                                                                                                                             |
| Baris notifikasi    | Baris belum dibaca memiliki garis kiri disorot, judul (cadangan Notifikasi), lencana Belum dibaca, isi (cadangan Tidak ada isi pesan.), tanggal/waktu terformat, dan tombol **Tandai dibaca** (tersembunyi untuk baris dibaca) |
| Baris dibaca        | Lencana Sudah dibaca bergaya sekunder, tanpa tombol Tandai dibaca                                                                                                                                                              |
| Status kosong       | Tidak ada notifikasi (No notifications) dengan teks pembantu, tombol **Kembali ke dasbor** (atau **Tampilkan semua notifikasi** saat difilter belum dibaca)                                                                    |
| Paginasi            | 50 notifikasi per halaman; Sebelumnya, nomor halaman saat ini, dan Berikutnya; teks jumlah yang ditampilkan                                                                                                                    |
| Kesalahan           | Gagal memuat notifikasi dengan aksi Coba lagi saat query gagal                                                                                                                                                                 |

:::

## Lowongan {#recruiter-screen-vacancies}

`/hiring/vacancies` adalah daftar lowongan dan titik masuk pembuatan. Halaman
memerlukan `hris.hiring.vacancy.read`; kontrol ubah juga memerlukan
`hris.hiring.vacancy.edit`.

::: figure {#fig-recruiter-screen-vacancies src="assets/id/desktop/hiring-vacancies.webp" alt="Halaman Lowongan dengan tombol filter status, form pencarian, tombol Lowongan baru, dan status kosong Belum ada lowongan" caption="Halaman Lowongan dengan filter status, pencarian, dan status kosong hasil seed"}
:::

::: table {#tbl-recruiter-screen-vacancies caption="Kolom, filter, dan status daftar Lowongan"}

| Elemen             | Detail                                                                                                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman     | Lowongan (Vacancies) — Kelola lowongan, konfigurasi pipeline, dan publikasi.; aksi **Lowongan baru** (New vacancy) bila token edit dimiliki                                         |
| Grup filter status | Semua status, Draf, Dibuka, Ditahan, Ditutup, Diarsipkan; tautan menambah `?status=` dan mempertahankan `q`                                                                         |
| Form pencarian     | Label Cari lowongan; placeholder input Cari berdasarkan judul atau deskripsi; form GET ke `/hiring/vacancies`; tombol **Cari**; mempertahankan filter status                        |
| Kursor tidak valid | Pesan Kursor halaman tidak valid sehingga halaman pertama ditampilkan. bila kursor tidak valid                                                                                      |
| Kolom tabel        | Judul (menaut ke detail), Perusahaan (`CODE — Name`), Jumlah formasi, lencana Status, Diterbitkan (tanggal-waktu di zona waktu perusahaan), Aksi                                    |
| Aksi baris         | **Lihat detail**; dialog **Ubah** bila token edit dimiliki dan status bukan `CLOSED` atau `ARCHIVED`                                                                                |
| Paginasi           | 20 baris per halaman; tautan Sebelumnya, nomor halaman, dan Berikutnya memakai parameter query kursor dan riwayat                                                                   |
| Status kosong      | Belum ada lowongan (No vacancies yet) dengan teks pembantu dan tombol **Lowongan baru** bila token edit dimiliki                                                                    |
| Dialog buat/ubah   | Judul Buat lowongan / Ubah lowongan; bidang dijelaskan di [Bidang form buat dan ubah lowongan](#tbl-recruiter-vacancy-form); toast sukses Lowongan dibuat. dan Lowongan diperbarui. |

:::

## Detail lowongan {#recruiter-screen-vacancy-detail}

`/hiring/vacancies/{id}` memerlukan `hris.hiring.vacancy.read`. Baseline hasil
seed tidak memiliki lowongan, sehingga layar ini didokumentasikan dari sumber
dan perilaku penjaga; id tak dikenal merender tidak ditemukan dan lowongan di
luar cakupan mengalihkan ke `/403`.

::: table {#tbl-recruiter-screen-vacancy-detail caption="Kartu, bidang, dan aksi siklus hidup detail lowongan"}

| Kartu atau area       | Bidang dan aksi                                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman        | Judul adalah judul lowongan; deskripsi `{company} · {status}`; aksi **Kembali ke lowongan**, **Ubah**, **Terbitkan**, **Tahan**, **Tutup**, **Arsipkan** bila diizinkan dan valid untuk status |
| Ringkasan lowongan    | Lencana status; Perusahaan; Posisi; Unit organisasi; Jenis hubungan kerja; Jumlah formasi; Manajer perekrutan (label karyawan atau tanda pisah); tanggal Diterbitkan di zona waktu perusahaan  |
| Kartu deskripsi       | Teks deskripsi penuh dengan pemisah baris dipertahankan                                                                                                                                        |
| Kartu persyaratan     | Teks persyaratan atau Tidak ada persyaratan.                                                                                                                                                   |
| Kartu pipeline        | Tabel berurutan: Urutan, Kunci, Label, Izinkan lewati, Final (Aktif/Nonaktif); teks kosong Belum ada tahap pipeline.; tautan **Buka papan pipeline** ke `/hiring/pipeline?vacancyId={id}`      |
| Kartu kartu penilaian | Tabel: Kunci, Label, Bobot, Skor maksimum; teks kosong Belum ada kriteria kartu penilaian.                                                                                                     |
| Dialog siklus hidup   | Dialog Terbitkan, Tahan, dan Arsipkan memerlukan konfirmasi saja; dialog Tutup memerlukan Alasan penutupan 1–1000 karakter dan mode Lamaran aktif HOLD atau REJECT dengan teks pembantu        |

:::

## Papan pipeline {#recruiter-screen-pipeline}

`/hiring/pipeline` memerlukan `hris.hiring.vacancy.read`; kontrol pindah juga
memerlukan `hris.hiring.application.manage` atau cakupan manajer perekrutan yang
ditugaskan.

::: figure {#fig-recruiter-screen-pipeline src="assets/id/desktop/hiring-pipeline.webp" alt="Halaman papan pipeline dengan tautan Semua lowongan, pemilih lowongan, dan status kosong Belum ada lowongan dengan tombol Ke halaman lowongan" caption="Papan pipeline dengan status kosong hasil seed"}
:::

::: table {#tbl-recruiter-screen-pipeline caption="Area dan bidang papan pipeline"}

| Area                  | Bidang dan perilaku                                                                                                                                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman        | Papan pipeline (Pipeline board) — Lacak lamaran per tahap untuk setiap lowongan dan majukan tahapnya.; aksi **Semua lowongan**                                                                                                                     |
| Pemilih lowongan      | Label Lowongan; placeholder select Pilih lowongan; mengubah pilihan menavigasi ke `?vacancyId=`                                                                                                                                                    |
| Status kosong         | Belum ada lowongan (No vacancies to show), teks pembantu, dan tombol **Ke halaman lowongan** ke `/hiring/vacancies`                                                                                                                                |
| Kartu ringkasan papan | Judul kartu adalah judul lowongan; deskripsi menampilkan status, total, berjalan, diterima, ditolak, dan dibatalkan                                                                                                                                |
| Kolom tahap           | Satu kolom per tahap terkonfigurasi dengan label tahap, lencana jumlah lamaran, dan teks Tidak ada lamaran pada tahap ini. atau kartu lamaran                                                                                                      |
| Kartu lamaran         | Tautan nama kandidat bila token baca kandidat dimiliki; lencana status; sumber; tanggal-waktu melamar; tombol **Pindahkan** untuk lamaran `IN_PROGRESS` bila aktor dapat mengelola                                                                 |
| Dialog pindah         | Judul Pindahkan lamaran; deskripsi menyebut kandidat dan tahap saat ini; select Tahap tujuan berisi tahap berikutnya plus Ditolak dan Dibatalkan; textarea Alasan berlabel Alasan (wajib) untuk tujuan merugikan atau final; **Pindahkan lamaran** |

:::

## Kandidat {#recruiter-screen-candidates}

`/hiring/candidates` memerlukan `hris.hiring.candidate.read`.

::: table {#tbl-recruiter-screen-candidates caption="Filter, kolom, dan status halaman Kandidat"}

| Elemen             | Detail                                                                                                                                                                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman     | Kandidat (Candidates) — Telusuri profil kandidat dan lamaran dalam cakupan perekrutan Anda.                                                                                                                                                   |
| Filter             | Lowongan (Semua lowongan), Tahap (Semua tahap; APPLIED hingga HIRED), Sumber (Semua sumber; sumber terkonfigurasi), Dari tanggal, Sampai tanggal; **Terapkan filter** dan **Atur ulang**                                                      |
| Kolom tabel        | Nama (menaut ke detail kandidat), Email, Telepon (atau tanda pisah), Lamaran (setiap lamaran: judul lowongan, lencana tahap dengan kunci tahap dihumanisasi, lencana status), Sumber (lamaran terbaru), Melamar (tanggal-waktu terbaru), Aksi |
| Aksi baris         | Tautan **Lihat profil** ke `/hiring/candidates/{id}`                                                                                                                                                                                          |
| Kursor tidak valid | Kursor halaman tidak valid sehingga halaman pertama ditampilkan.                                                                                                                                                                              |
| Paginasi           | 20 baris per halaman dengan kontrol riwayat kursor dan nomor halaman                                                                                                                                                                          |
| Status kosong      | Tidak ada kandidat (No candidates found) dengan teks pembantu Kandidat muncul di sini setelah melamar ke lowongan yang diterbitkan.                                                                                                           |

:::

## Detail kandidat {#recruiter-screen-candidate-detail}

`/hiring/candidates/{id}` memerlukan `hris.hiring.candidate.read`; kandidat
harus memiliki minimal satu lamaran dalam cakupan lowongan aktor atau halaman
mengembalikan `403`. Baseline hasil seed tidak memiliki kandidat, sehingga layar
ini didokumentasikan dari sumber.

::: table {#tbl-recruiter-screen-candidate-detail caption="Kartu, lencana, dan aksi detail kandidat"}

| Area            | Bidang dan aksi                                                                                                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman  | Nama lengkap kandidat; deskripsi Profil kandidat untuk `{email}.`; aksi **Kembali ke kandidat**                                                                                                                                   |
| Kartu profil    | Email; Telepon (atau tanda pisah); lencana Status (Aktif/Diarsipkan); tanggal Dibuat; bagian Bidang profil mencantumkan pasangan kunci/nilai JSON profil dipotong pada 400 karakter                                               |
| Kartu lamaran   | Status kosong Tidak ada lamaran dalam cakupan bila tidak ada yang terlihat; setiap kartu lamaran menampilkan tautan lowongan bila vacancy read dimiliki, teks tahap, tanggal-waktu melamar, sumber, lencana tahap, lencana status |
| Aksi lamaran    | **Pindahkan** bila aktor memiliki `hris.hiring.application.manage` atau manajer yang ditugaskan, lamaran `IN_PROGRESS`, dan tahap lowongan ada; **Konversi** bila aktor memiliki `hris.hiring.convert` dan status `HIRED`         |
| Riwayat tahap   | Judul Riwayat tahap; entri daftar Dipindahkan dari `{from}` ke `{to}`, lencana status opsional, alasan, waktu kejadian; teks kosong Belum ada perubahan tahap.                                                                    |
| Dialog konversi | Judul Konversi menjadi karyawan; deskripsi menyebut kandidat dan lowongan; bidang Tanggal mulai, Jenis hubungan kerja, Unit organisasi, Posisi; **Konversi menjadi karyawan**; toast sukses dengan kode karyawan                  |

:::

## Wawancara {#recruiter-screen-interviews}

`/hiring/interviews` memerlukan `hris.hiring.candidate.read` ATAU
`hris.hiring.application.manage`. Penjadwalan memerlukan baca kandidat dan
manage lamaran sekaligus.

::: figure {#fig-recruiter-screen-interviews src="assets/id/desktop/hiring-interviews.webp" alt="Halaman Wawancara dengan tombol Jadwalkan wawancara nonaktif, filter Semua wawancara dan Akan datang, filter status, dan status kosong Tidak ada wawancara" caption="Halaman Wawancara dengan kontrol jadwal, filter, dan status kosong hasil seed"}
:::

::: table {#tbl-recruiter-screen-interviews caption="Kontrol, kolom, dan dialog halaman Wawancara"}

| Elemen                 | Detail                                                                                                                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman         | Wawancara (Interviews) — Jadwalkan wawancara, isi kartu penilaian, dan lacak hasilnya.; aksi **Jadwalkan wawancara** bila penjadwalan diizinkan                                                                            |
| Petunjuk jadwal        | Tidak ada lamaran aktif yang dapat dijadwalkan. bila penjadwalan diizinkan dan tidak ada lamaran `IN_PROGRESS`                                                                                                             |
| Grup filter            | Semua wawancara, Akan datang, Dijadwalkan, Selesai, Tidak hadir, Dibatalkan; tautan menambah parameter `status` dan `upcoming`                                                                                             |
| Kolom tabel            | Kandidat (tautan bila baca kandidat dimiliki), Lowongan, Dijadwalkan tanggal-waktu, Durasi (`{minutes} menit`), Mode (Daring/Tatap muka), Pewawancara (label karyawan digabung atau tanda pisah), lencana Status, Aksi     |
| Aksi baris             | **Ubah** dan **Batalkan** untuk baris `SCHEDULED` bila aktor memiliki manage lamaran; **Kartu penilaian** untuk baris bukan `CANCELLED` atau `NO_SHOW` bila aktor memiliki token kartu penilaian dan kriteria lowongan ada |
| Status kosong          | Tidak ada wawancara (No interviews found) dengan teks pembantu Jadwalkan wawancara dari lamaran yang aktif.                                                                                                                |
| Dialog jadwalkan       | Bidang Lamaran, Dijadwalkan pada, Durasi (menit), Mode, Lokasi atau URL, daftar centang Pewawancara; **Jadwalkan**; peringatan konflik tercermin di toast                                                                  |
| Dialog ubah            | Bidang sama tanpa Lamaran; **Simpan perubahan**; mengirim `interview.rescheduled`                                                                                                                                          |
| Dialog batal           | Textarea alasan opsional; **Batalkan wawancara**; mengirim `interview.cancelled`                                                                                                                                           |
| Dialog kartu penilaian | Skor dan Komentar per kriteria, select Rekomendasi, Catatan; **Kirim kartu penilaian**; nonaktif bila tidak ada kriteria                                                                                                   |
| Teks tanpa karyawan    | Tidak ada karyawan aktif yang dapat menjadi pewawancara. bila tidak ada karyawan aktif                                                                                                                                     |

:::

## Penawaran {#recruiter-screen-offers}

`/hiring/offers` memerlukan `hris.hiring.offer.manage` ATAU
`hris.hiring.candidate.read`. Membuat dan mengirim penawaran memerlukan offer
manage dan baca kandidat.

::: figure {#fig-recruiter-screen-offers src="assets/id/desktop/hiring-offers.webp" alt="Halaman Penawaran dengan tombol Penawaran baru, filter status, status kosong Tidak ada penawaran, dan kartu Templat penawaran dengan tombol Templat baru" caption="Halaman Penawaran dengan filter, status penawaran kosong, dan kartu templat penawaran"}
:::

::: table {#tbl-recruiter-screen-offers caption="Kontrol, kolom, dialog, dan templat halaman Penawaran"}

| Elemen                   | Detail                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman           | Penawaran (Offers) — Buat, tinjau, dan kirim surat penawaran kepada kandidat.; **Penawaran baru** bila offer manage dimiliki                                                                                                                                  |
| Petunjuk penawaran       | Tidak ada lamaran pada tahap OFFER untuk dibuatkan penawaran. bila offer manage dimiliki dan tidak ada lamaran `OFFER`                                                                                                                                        |
| Grup filter status       | Semua status, Draf, Siap dikirim, Terkirim, Diterima, Ditolak, Kedaluwarsa                                                                                                                                                                                    |
| Petunjuk gaji disamarkan | Gaji yang ditawarkan disamarkan karena peran Anda tidak dapat melihat bidang gaji. bila ada penawaran dengan gaji tersamarkan                                                                                                                                 |
| Kolom tabel penawaran    | Kandidat (tautan bila baca kandidat dimiliki), Lowongan, lencana Status, Gaji ditawarkan (formatMoney atau `••••`), Tanggal mulai, Tanggal kedaluwarsa, Kanal (EMAIL/PORTAL/WhatsApp atau tanda pisah), Terkirim tanggal-waktu di zona waktu perusahaan, Aksi |
| Aksi baris               | **Kirim penawaran** untuk penawaran `READY_TO_SEND` bila offer manage dimiliki                                                                                                                                                                                |
| Status kosong            | Tidak ada penawaran (No offers found) dengan teks pembantu Pindahkan lamaran ke tahap OFFER, lalu buat penawaran.                                                                                                                                             |
| Dialog buat penawaran    | Bidang Lamaran, Templat, Gaji ditawarkan (IDR), Status, Usulan tanggal mulai, Tanggal kedaluwarsa; **Buat penawaran**                                                                                                                                         |
| Dialog kirim penawaran   | Select Kanal pengiriman (Email/Portal) dengan teks pembantu Portal selalu membuat pesan kandidat di aplikasi; email juga memerlukan SMTP.; **Kirim penawaran**                                                                                                |
| Kartu templat penawaran  | Judul Templat penawaran; deskripsi Templat yang tersedia untuk surat penawaran.; **Templat baru** bila offer manage dimiliki; tabel Nama, Aktif, Diperbarui, Aksi (**Ubah**); teks kosong Belum ada templat penawaran.                                        |
| Dialog templat           | Bidang Nama, Isi templat dengan petunjuk placeholder, sakelar Aktif; **Buat templat** atau **Simpan perubahan**                                                                                                                                               |

:::

### Placeholder templat penawaran {#recruiter-screen-offer-placeholders}

Isi templat mendukung `&#123;&#123;candidate_name&#125;&#125;`, `&#123;&#123;position&#125;&#125;`, `&#123;&#123;start_date&#125;&#125;`,
`&#123;&#123;salary&#125;&#125;`, dan kunci skalar apa pun yang ada pada bidang kustom penawaran.
Isi yang dirender disimpan sebagai dokumen text/plain yang dihasilkan bertipe
`OFFER_LETTER` dengan nama berkas `offer-{offerId}.txt`.

## Katalog laporan {#recruiter-screen-reports}

`/reports` memerlukan `hris.report.view` dan hanya mencantumkan laporan yang
dapat dilihat.

::: figure {#fig-recruiter-screen-reports src="assets/id/desktop/reports.webp" alt="Katalog laporan dengan bagian Karyawan berisi Jumlah karyawan, bagian Perekrutan berisi Pipeline rekrutmen dan Kandidat rekrutmen, serta bagian Kinerja berisi Distribusi rating kinerja" caption="Katalog laporan dengan empat laporan yang terlihat oleh Recruiter"}
:::

::: table {#tbl-recruiter-screen-reports caption="Bagian dan kartu katalog laporan"}

| Bagian (ID / EN)      | Kartu laporan (ID / EN)                                     | Kunci                             | Filter tampil | Catatan                                                     |
| --------------------- | ----------------------------------------------------------- | --------------------------------- | ------------- | ----------------------------------------------------------- |
| Karyawan / People     | Jumlah karyawan / Employee headcount                        | `employee.headcount`              | 9             | Memerlukan `hris.report.view`                               |
| Perekrutan / Hiring   | Pipeline rekrutmen / Hiring pipeline                        | `hiring.pipeline`                 | 10            | Memerlukan `hris.hiring.vacancy.read`                       |
| Perekrutan / Hiring   | Kandidat rekrutmen / Hiring candidates                      | `hiring.candidates`               | 11            | Memerlukan `hris.hiring.candidate.read`                     |
| Kinerja / Performance | Distribusi rating kinerja / Performance rating distribution | `performance.rating_distribution` | 4             | Kolom Rating disamarkan tanpa `hris.performance.cycle.read` |

:::

Setiap kartu menampilkan judul terlokalisasi, kunci monospace,
`{count} filter`, dan **Buka laporan** (`Open report`). Status katalog kosong:
Tidak ada laporan tersedia / No reports available.

## Detail laporan {#recruiter-screen-report-detail}

`/reports/{key}` memerlukan `hris.report.view` dan izin definisi laporan.
Recruiter dapat membuka empat kunci; kunci lain mengalihkan ke `/403` dan kunci
tak dikenal merender tidak ditemukan.

::: figure {#fig-recruiter-screen-report-hiring-pipeline src="assets/id/desktop/report-hiring-pipeline.webp" alt="Halaman laporan Pipeline rekrutmen dengan Kembali ke laporan, Simpan tampilan, Ekspor nonaktif, sepuluh input filter, nol baris, dan status kosong Tidak ada baris yang cocok" caption="Detail laporan Pipeline rekrutmen dengan ekspor nonaktif, filter, dan hasil kosong hasil seed"}
:::

::: table {#tbl-recruiter-screen-report-detail caption="Elemen dan status halaman detail laporan"}

| Elemen                      | Detail                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header halaman              | Judul laporan; aksi **Kembali ke laporan**, **Simpan tampilan**, **Ekspor** (nonaktif dengan teks alasan di bawah header)                                                                                                                                                                                                                         |
| Catatan ekspor nonaktif     | Anda memerlukan izin untuk meminta ekspor. (requiresExportPermission); alasan lain termasuk izin sensitif dan tidak tersedia                                                                                                                                                                                                                      |
| Kartu filter                | Judul Filter; deskripsi Hanya filter yang didukung laporan ini yang dikirim ke kueri.; input berlabel kunci filter laporan; **Terapkan filter** dan **Atur ulang**                                                                                                                                                                                |
| Ringkasan hasil             | `{count} baris`; Per `{time}` di zona waktu pelaporan; lencana tampilan diterapkan dan tautan **Hapus tampilan** bila tampilan tersimpan diterapkan                                                                                                                                                                                               |
| Peringatan penyamaran       | Beberapa field disamarkan untuk peran Anda dengan Nilai yang tidak dapat dibaca peran Anda dihilangkan: `{fields}`                                                                                                                                                                                                                                |
| Kartu tampilan tersimpan    | Judul Tampilan tersimpan; deskripsi Tampilan pribadi bersifat personal. Tampilan dibagikan mengevaluasi cakupan Anda sendiri saat diterapkan.; teks kosong Belum ada tampilan tersimpan; item menampilkan nama, lencana visibilitas, waktu diperbarui, **Terapkan**, **Ubah** pemilik, dan **Hapus**; dialog konfirmasi Hapus tampilan tersimpan? |
| Tabel hasil                 | Caption Hasil `{report}`; satu kolom per kolom terlihat dengan label kolom terlokalisasi; sel disamarkan merender `••••`                                                                                                                                                                                                                          |
| Hasil kosong                | Tidak ada baris yang cocok dengan teks pembantu dan tombol **Hapus filter** bila filter aktif                                                                                                                                                                                                                                                     |
| Peringatan kesalahan filter | Judul Filter tidak diterima dengan pesan kesalahan terjemahan (`FILTER_NOT_ALLOWED`, `VALIDATION_FAILED`, `RANGE_TOO_LARGE`)                                                                                                                                                                                                                      |
| Dialog simpan tampilan      | Bidang Nama tampilan (maks 120, placeholder mis. Staf Jakarta aktif), Visibilitas (hanya Pribadi; Dibagikan tersembunyi tanpa `hris.report.catalog.manage`), petunjuk Membagikan tampilan memerlukan izin pengelola katalog laporan.; **Simpan tampilan** atau **Simpan perubahan**                                                               |

:::

### Filter laporan yang terlihat {#recruiter-report-filter-list}

::: table {#tbl-recruiter-report-filters caption="Filter yang diekspos oleh empat laporan yang terlihat"}

| Kunci laporan                     | Filter                                                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `orgUnitId`, `status`, `employmentTypeId`, `date`, `asOfDate`, `from`, `to`, `year`, `periodYear`         |
| `hiring.pipeline`                 | `vacancyId`, `stage`, `source`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`      |
| `hiring.candidates`               | `vacancyId`, `stage`, `source`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`, `q` |
| `performance.rating_distribution` | `cycleId`, `cycle`, `orgUnitId`, `companyId`                                                              |

:::

## Laporan Kandidat rekrutmen {#recruiter-screen-report-hiring-candidates}

`/reports/hiring.candidates` menambahkan filter pencarian `q` pada filter
laporan perekrutan dan mengembalikan baris kandidat dengan nama, email, dan
telepon terlihat karena peran memiliki `hris.hiring.candidate.read`. Kolom
`hiringCandidatesReport` adalah candidateId, fullName, email, phone, status,
latestVacancyId, latestVacancyTitle, companyId, currentStage,
applicationStatus, source, appliedAt, dan applicationCount.

::: figure {#fig-recruiter-screen-report-hiring-candidates src="assets/id/desktop/report-hiring-candidates.webp" alt="Halaman laporan Kandidat rekrutmen dengan sebelas input filter termasuk Cari, Ekspor nonaktif, dan status kosong Tidak ada baris yang cocok" caption="Detail laporan Kandidat rekrutmen dengan filter pencarian dan hasil kosong hasil seed"}
:::

::: table {#tbl-recruiter-screen-report-hiring-candidates caption="Filter dan kolom laporan Kandidat rekrutmen"}

| Kategori    | Nilai                                                                                                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filter (11) | ID lowongan, Tahap, Sumber, Status, Dari, Sampai, Tanggal mulai, Tanggal akhir, Tanggal dari, Tanggal sampai, Cari (`q`)                                                     |
| Kolom (13)  | Candidate Id, Full Name, Email, Phone, Status, Latest Vacancy Id, Latest Vacancy Title, Company Id, Current Stage, Application Status, Source, Applied At, Application Count |
| Penyamaran  | Tidak ada untuk Recruiter: email dan telepon memerlukan `hris.hiring.candidate.read`, yang dimiliki                                                                          |
| Cakupan     | Cakupan perekrutan perusahaan; filter `vacancyId` harus dalam cakupan                                                                                                        |

:::

## Laporan Distribusi rating kinerja {#recruiter-screen-report-performance}

`/reports/performance.rating_distribution` terlihat dengan `hris.report.view`.
Kolom `rating` memerlukan `hris.performance.cycle.read`, sehingga disamarkan dan
dicantumkan di peringatan penyamaran; kolom lain terlihat.

::: figure {#fig-recruiter-screen-report-performance src="assets/id/desktop/report-performance-rating.webp" alt="Halaman laporan Distribusi rating kinerja dengan empat filter, peringatan bidang disamarkan yang mencantumkan Rating, dan status kosong nol baris" caption="Laporan Distribusi rating kinerja dengan kolom Rating disamarkan"}
:::

::: table {#tbl-recruiter-screen-report-performance caption="Filter, kolom, dan penyamaran Distribusi rating kinerja"}

| Kategori      | Nilai                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Filter (4)    | ID siklus (`cycleId`), Siklus (`cycle`), ID unit organisasi (`orgUnitId`), ID perusahaan (`companyId`)                        |
| Kolom         | Cycle Id, Cycle Name, Org Unit Id, Org Unit Code, Org Unit Name, Rating (disamarkan), Count                                   |
| Penyamaran    | Rating memerlukan `hris.performance.cycle.read`; halaman menampilkan Beberapa field disamarkan untuk peran Anda dengan Rating |
| Cakupan query | Cakupan perusahaan Recruiter; query laporan menegakkan cakupan pelaporan                                                      |

:::

## Pengaturan: Profil {#recruiter-screen-settings-profile}

`/settings/profile` tersedia untuk setiap pengguna yang sudah masuk.

::: table {#tbl-recruiter-screen-settings-profile caption="Bidang Pengaturan Profil"}

| Bidang  | Kontrol              | Aturan dan catatan                                                                                                          |
| ------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Nama    | Input teks           | Wajib; batasan skema profil; terisi Recruiter                                                                               |
| Email   | Input email          | Email valid; cek keunikan; petunjuk Mengubah email mungkin memerlukan verifikasi.; perubahan email meminta email verifikasi |
| Telepon | Input teks           | Opsional; kosong menjadi null; nilai hasil seed kosong                                                                      |
| Jabatan | Input teks           | Opsional; kosong menjadi null; nilai hasil seed Recruiter                                                                   |
| Simpan  | Tombol Simpan profil | Toast Profil diperbarui. / Profile updated.; header menampilkan nilai pengguna saat ini                                     |

:::

## Pengaturan: Kata sandi {#recruiter-screen-settings-password}

`/settings/password` tersedia untuk setiap pengguna yang sudah masuk dan
mengubah kata sandi kredensial Better Auth.

::: figure {#fig-recruiter-screen-settings-password src="assets/id/desktop/settings-password.webp" alt="Halaman Pengaturan Kata sandi dengan input Kata sandi saat ini, Kata sandi baru, dan Konfirmasi kata sandi baru serta tombol Perbarui kata sandi" caption="Form Pengaturan Kata sandi"}
:::

::: table {#tbl-recruiter-screen-settings-password caption="Bidang dan kesalahan Pengaturan Kata sandi"}

| Bidang                     | Aturan dan catatan                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| Kata sandi saat ini        | Wajib; diverifikasi server auth; nilai salah menampilkan Kata sandi Anda salah.               |
| Kata sandi baru            | Wajib; 8–128 karakter; `validation.passwordLength`                                            |
| Konfirmasi kata sandi baru | Wajib; harus cocok dengan Kata sandi baru; ketidakcocokan menampilkan Kata sandi tidak cocok. |
| Perbarui kata sandi        | Sukses mencabut sesi lain dan menampilkan toast Kata sandi diperbarui. / Password updated.    |

:::

## Pengaturan: Tampilan {#recruiter-screen-settings-appearance}

`/settings/appearance` tersedia untuk setiap pengguna yang sudah masuk.

::: table {#tbl-recruiter-screen-settings-appearance caption="Kontrol Pengaturan Tampilan"}

| Kontrol     | Opsi dan perilaku                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| Tema        | Grup tombol Terang (Light), Gelap (Dark), Sistem (System); preferensi tema disimpan di sisi klien             |
| Bahasa      | Select English dan Bahasa Indonesia; memanggil `setLocale`, menyimpan cookie `locale`, dan menyegarkan layout |
| Tema warna  | Kisi kartu palet yang dihasilkan dengan nama dan id, bawaan Stripe (`default`); memilih mengganti palet aktif |
| Deskripsi   | Pilih palet untuk mode terang dan gelap. Default-nya adalah palet bergaya Stripe.                             |
| Umpan balik | Perubahan tampilan berlaku langsung; tidak ada tombol simpan terpisah                                         |

:::

## Pengaturan: Keamanan {#recruiter-screen-settings-security}

`/settings/security` tersedia untuk setiap pengguna yang sudah masuk.

::: figure {#fig-recruiter-screen-settings-security src="assets/id/desktop/settings-security.webp" alt="Halaman Pengaturan Keamanan yang menampilkan lencana Autentikasi dua faktor Nonaktif dan tombol Aktifkan 2FA" caption="Halaman Pengaturan Keamanan dengan dua faktor nonaktif pada baseline hasil seed"}
:::

::: table {#tbl-recruiter-screen-settings-security caption="Kontrol dan dialog Pengaturan Keamanan"}

| Kontrol               | Perilaku                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Kartu status          | Label Autentikasi dua faktor dengan lencana Aktif (Enabled) atau Nonaktif (Disabled) dan ikon perisai                              |
| Aktifkan 2FA          | Membuka dialog aktifkan: konfirmasi kata sandi, lalu pindai QR code, simpan kode cadangan, dan masukkan kode 6 digit; toast sukses |
| Nonaktifkan 2FA       | Tampil saat aktif; dialog meminta konfirmasi kata sandi; toast sukses                                                              |
| Konfirmasi kata sandi | Label bidang dialog Konfirmasi kata sandi Anda.; kata sandi salah menampilkan Kata sandi Anda salah.                               |
| Verifikasi kode       | Input kode 6 digit; kode tidak valid menampilkan Kode itu tidak valid. atau pesan kesalahan auth                                   |

:::

## Halaman portal karier publik {#recruiter-screen-careers}

Portal publik dapat dijangkau tanpa token izin recruiter. Baseline hasil seed
memiliki nol lowongan terbit, dan sesi recruiter bukan akun kandidat.

::: table {#tbl-recruiter-screen-careers caption="Halaman, bidang, dan status sesi recruiter portal karier publik"}

| Halaman                        | Bidang dan status hasil seed                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/careers/{TENANT}`            | Judul Posisi terbuka (Open positions); deskripsi Jelajahi lowongan kerja yang tersedia dan lamar sebagai kandidat.; aksi **Area kandidat**; kartu kosong Belum ada posisi terbuka dengan teks pembantu; kode tenant `STC`, `TCN`, `TCL` persis                                                                                                                                |
| `/careers/{TENANT}/jobs/{id}`  | Judul judul lowongan; deskripsi nama perusahaan; aksi **Kembali ke lowongan**; kartu Deskripsi pekerjaan dengan deskripsi dan kualifikasi; footer Perusahaan, Jumlah formasi, dan Jenis pekerjaan; kartu lamaran Judul Lamar posisi ini dengan deskripsi masuk **Masuk untuk melamar** dan **Area kandidat** bila sesi bukan kandidat; 404 untuk non-OPEN atau id tak dikenal |
| `/careers/{TENANT}/me/profile` | Memerlukan sesi; mengalihkan ke `/login?next=...` tanpa sesi; untuk recruiter menampilkan judul Profil kandidat dan kartu Akun kandidat diperlukan / Area ini hanya tersedia untuk akun kandidat pada portal karier ini.; kandidat melihat bidang profil, form Perbarui profil (Nama lengkap, Telepon, Simpan), daftar Lamaran saya, dan aksi Jelajahi lowongan               |

:::

Aturan akses langsung: kode tenant dicocokkan persis dan peka huruf
besar-kecil; `/careers/stc` dan `/careers/tcn` merender tidak ditemukan. Jalur
di luar pola publik proxy dialihkan ke `/login?next=...` saat tidak
terautentikasi.

## Referensi cepat dialog {#recruiter-screen-dialogs}

::: table {#tbl-recruiter-dialog-summary caption="Dialog Recruiter, pemicu, dan toast sukses"}

| Dialog                         | Pemicu                                    | Bidang utama                                                                                                   | Toast sukses (ID / EN)                                                                             |
| ------------------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Buat lowongan                  | **Lowongan baru**                         | Judul, Perusahaan, Jumlah formasi, referensi, deskripsi, persyaratan, tahap pipeline, kriteria kartu penilaian | Lowongan dibuat. / Vacancy created.                                                                |
| Ubah lowongan                  | **Ubah** di daftar atau detail            | Sama tanpa Perusahaan                                                                                          | Lowongan diperbarui. / Vacancy updated.                                                            |
| Terbitkan lowongan             | **Terbitkan** di detail                   | Konfirmasi saja                                                                                                | Lowongan diterbitkan. / Vacancy published.                                                         |
| Tahan lowongan                 | **Tahan** di detail                       | Konfirmasi saja                                                                                                | Lowongan ditahan. / Vacancy placed on hold.                                                        |
| Tutup lowongan                 | **Tutup** di detail                       | Alasan penutupan, mode Lamaran aktif                                                                           | Lowongan ditutup. / Vacancy closed.                                                                |
| Arsipkan lowongan              | **Arsipkan** di detail                    | Konfirmasi saja                                                                                                | Lowongan diarsipkan. / Vacancy archived.                                                           |
| Pindahkan lamaran              | **Pindahkan** di pipeline atau kandidat   | Tahap tujuan, alasan                                                                                           | Tahap lamaran diperbarui. / Application stage updated.                                             |
| Konversi menjadi karyawan      | **Konversi** di kartu kandidat diterima   | Tanggal mulai, Jenis hubungan kerja, Unit organisasi, Posisi                                                   | Kandidat dikonversi menjadi karyawan `{code}`. / Candidate converted to employee `{code}`.         |
| Jadwalkan wawancara            | **Jadwalkan wawancara**                   | Lamaran, Dijadwalkan pada, Durasi, Mode, Lokasi, Pewawancara                                                   | Wawancara dijadwalkan. atau Wawancara dijadwalkan dengan `{count}` peringatan konflik pewawancara. |
| Perbarui wawancara             | **Ubah** di baris terjadwal               | Dijadwalkan pada, Durasi, Mode, Lokasi, Pewawancara                                                            | Wawancara diperbarui. / Interview updated.                                                         |
| Batalkan wawancara             | **Batalkan** di baris terjadwal           | Alasan opsional                                                                                                | Wawancara dibatalkan. / Interview cancelled.                                                       |
| Kirim kartu penilaian          | **Kartu penilaian** di baris wawancara    | Skor dan komentar per kriteria, Rekomendasi, Catatan                                                           | Kartu penilaian dikirim. / Scorecard submitted.                                                    |
| Buat penawaran                 | **Penawaran baru** di halaman Penawaran   | Lamaran, Templat, Gaji ditawarkan, Status, Tanggal mulai, Tanggal kedaluwarsa                                  | Penawaran dibuat. / Offer created.                                                                 |
| Kirim penawaran                | **Kirim penawaran** di baris siap dikirim | Kanal pengiriman                                                                                               | Penawaran dikirim. / Offer sent.                                                                   |
| Buat/Ubah templat              | **Templat baru** / **Ubah**               | Nama, Isi templat, Aktif                                                                                       | Templat penawaran dibuat. / Templat penawaran diperbarui.                                          |
| Simpan/Ubah tampilan tersimpan | **Simpan tampilan** / **Ubah** di laporan | Nama tampilan, Visibilitas                                                                                     | Tampilan tersimpan dibuat. / Tampilan tersimpan diperbarui.                                        |
| Hapus tampilan tersimpan       | **Hapus** di tampilan tersimpan sendiri   | Konfirmasi saja                                                                                                | Tampilan tersimpan dihapus. / Saved view deleted.                                                  |
| Aktifkan/Nonaktifkan 2FA       | **Aktifkan 2FA** / **Nonaktifkan 2FA**    | Kata sandi, kode 6 digit                                                                                       | Autentikasi dua faktor aktif. / nonaktif.                                                          |

:::
