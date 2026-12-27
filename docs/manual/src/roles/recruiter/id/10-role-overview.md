# Gambaran peran Recruiter {#recruiter-overview}

Recruiter adalah peran operasi perekrutan di STC HRIS. Peran ini menjalankan
pipeline rekrutmen sehari-hari dalam satu perusahaan: membuat dan menerbitkan
lowongan, mengatur pipeline dan kartu penilaian, memindahkan kandidat antar
tahap, menjadwalkan wawancara, mengumpulkan kartu penilaian, membuat dan
mengirim penawaran, serta mengonversi kandidat yang diterima menjadi karyawan.
Panduan ini mendokumentasikan setiap rute, layar, bidang, token izin, keluarga
API, aturan validasi, dan status kesalahan yang dapat dijangkau dengan akun
Recruiter hasil seed.

::: callout {type="note" title="Akun demo hasil seed"}
Semua contoh dalam panduan ini memakai akun demo `recruiter@example.com`
dengan kata sandi `password` dari `prisma/seed.ts`. Setiap nama, email, dan
pengenal dalam teks serta gambar adalah data demo hasil seed dan aman untuk
dipublikasikan.
:::

## Cakupan panduan ini {#recruiter-what-covers}

- Fakta peran untuk `HRIS-ROLE-005`: tipe akun `RECRUITER`, cakupan bawaan
  `COMPANY`, perusahaan dan tenant STC, serta sembilan token izin yang
  diberikan.
- Peta navigasi perekrutan, matriks izin, dan laporan cakupan lengkap untuk
  peran Recruiter.
- Referensi bidang demi bidang untuk 15 layar aplikasi yang dapat dijangkau
  saat runtime, dua rute detail dinamis, pengalihan `/settings`, dan batas
  `/exports` 403.
- Siklus hidup lowongan, mesin tahap lamaran, aturan wawancara dan kartu
  penilaian, alur penawaran dan persetujuan, aturan konversi, pelaporan,
  notifikasi, aksi audit, dan layanan mandiri.
- Halaman portal karier publik dan keluarga API publik yang diekspos oleh
  baseline hasil seed, beserta aturan sesi Recruiter.
- Aturan validasi, kunci kesalahan tingkat bidang, kode kesalahan modul,
  penyebab 403, status kosong, FAQ, daftar tidak bisa dilakukan, dan indeks.

Bab bersama berlaku untuk semua peran dan sebaiknya dibaca terlebih dahulu:
[Cara menggunakan panduan ini](#how-to-use), [Masuk ke aplikasi](#login),
[Navigasi dan model izin](#navigation-and-permissions),
[Kesalahan umum](#common-errors), [Glosarium](#glossary), dan
[Konvensi tangkapan layar dan anotasi](#screenshot-conventions).

## Fakta peran {#recruiter-facts}

::: table {#tbl-recruiter-facts caption="Fakta dan nilai bawaan peran Recruiter"}

| Atribut                             | Nilai                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| Panduan peran                       | `recruiter` (slice W9.5)                                                     |
| Kode peran                          | `HRIS-ROLE-005`                                                              |
| Nama / ringkasan peran registri     | Recruiter — operasi perekrutan                                               |
| Tipe akun                           | `RECRUITER`                                                                  |
| Akun demo                           | `recruiter@example.com`                                                      |
| Kata sandi demo                     | `password`                                                                   |
| Cakupan bawaan                      | `COMPANY` (ditugaskan ke perusahaan STC di tenant STC)                       |
| Tautan karyawan hasil seed          | `STC-00005` — Recruiter (`ACTIVE`)                                           |
| Zona waktu perusahaan               | `Asia/Jakarta` (dipakai untuk perhitungan tanggal dan kedaluwarsa penawaran) |
| Token izin yang diberikan           | 9                                                                            |
| Item navigasi (termasuk pengaturan) | 12                                                                           |
| Halaman cakupan statis              | 16 (12 lewat navigasi, 4 lewat penjaga langsung)                             |
| Halaman aplikasi runtime            | 15, ditambah pengalihan `/settings` dan batas `/exports` 403 runtime         |
| Server action yang dapat dijangkau  | 18 action dengan token plus 6 action berbasis aktor/domain                   |
| Versi dasar                         | `W9.0`                                                                       |

:::

Cakupan `COMPANY` membatasi setiap query dan perintah perekrutan ke perusahaan
STC di dalam tenant STC. Recruiter tidak pernah melihat data TCN, TCL, atau
tenant lain. Cakupan perusahaan tidak menembus penyamaran bidang: peran ini
tidak memiliki `hris.salary.view`, sehingga nilai gaji yang ditawarkan
disamarkan pada respons dan layar penawaran.

## Yang dapat dilakukan Recruiter {#recruiter-can}

- Membuka tampilan layanan mandiri dasbor dengan kartu profil sendiri, peran,
  status akun, status dua faktor, dan pintasan ke **Profil**, **Kata sandi**,
  dan **Keamanan**.
- Mendaftar, menyaring, mencari, dan menelusuri halaman lowongan dalam cakupan
  perusahaan; membuat lowongan `DRAFT`; mengubah isi lowongan, tahap pipeline,
  dan kriteria kartu penilaian; menerbitkan, menahan, menutup, dan
  mengarsipkan lowongan.
- Membaca konfigurasi pipeline dan kartu penilaian setiap lowongan, termasuk
  urutan tahap, `allowSkip`, `terminal`, bobot kriteria, dan skor maksimum.
- Membuka papan pipeline untuk sebuah lowongan, meninjau kolom tahap dan
  jumlah lamaran, serta memajukan lamaran berjalan ke tahap berikutnya atau
  ke `REJECTED`/`WITHDRAWN`.
- Menelusuri profil kandidat dan lamarannya dalam cakupan perekrutan;
  menyaring berdasarkan lowongan, tahap, sumber, dan tanggal melamar; membuka
  profil kandidat dengan bidang profil, lamaran, dan riwayat tahap; serta
  mengonversi lamaran `HIRED` menjadi karyawan.
- Menjadwalkan, memperbarui, dan membatalkan wawancara untuk lamaran
  berjalan, memilih karyawan aktif sebagai pewawancara, dan menerima
  peringatan lunak konflik pewawancara.
- Mengirim atau mengirim ulang kartu penilaian untuk wawancara bila Recruiter
  ditugaskan sebagai pewawancara atau manajer perekrutan lowongan (token saja
  tidak cukup).
- Membuat dan mengubah templat penawaran, membuat penawaran untuk lamaran pada
  tahap `OFFER`, serta mengirim penawaran `READY_TO_SEND` melalui `EMAIL` atau
  `PORTAL`.
- Melihat entri katalog laporan yang diizinkan peran, menjalankannya,
  menyaringnya, dan menyimpan tampilan tersimpan pribadi.
- Membaca dan mengelola notifikasi sendiri; memperbarui profil, kata sandi,
  autentikasi dua faktor, tampilan, tema warna, dan bahasa sendiri.
- Mengamati halaman portal karier publik dan endpoint lowongan publik pada
  baseline hasil seed.

## Yang tidak dapat dilakukan Recruiter {#recruiter-cannot}

- **Tidak ada konfigurasi perekrutan atau portal.** Peran tidak memiliki
  `hris.hiring.config.manage` maupun `hris.hiring.portal.manage`. Peran dapat
  membaca `GET /api/v1/hiring/config`, tetapi `PATCH /api/v1/hiring/config`
  ditolak dengan `FORBIDDEN_SCOPE`; sumber perekrutan, pipeline bawaan, dan
  label tahap publik tidak dapat diubah.
- **Tidak ada visibilitas gaji.** Peran tidak memiliki `hris.salary.view`,
  sehingga gaji yang ditawarkan dan `fields.salary` disamarkan pada layar dan
  respons API penawaran.
- **Tidak ada ekspor laporan atau pusat pekerjaan ekspor.** Peran memiliki
  `hris.export` tetapi tidak memiliki `hris.report.export` atau
  `hris.audit.read`. Tombol **Ekspor** pada detail laporan dinonaktifkan
  dengan pesan _Anda memerlukan izin untuk meminta ekspor._ dan `/exports`
  dialihkan ke `/403`; item navigasi Ekspor disembunyikan.
- **Tidak ada layar identitas, audit, organisasi, orang, kehadiran, cuti,
  penggajian, kinerja, persetujuan, atau `/me/*`.** Penjaga halaman tersebut
  gagal dan mengalihkan ke `/403` (lihat
  [Halaman, aksi, dan izin Recruiter](#recruiter-pages-actions)).
- **Tidak ada akses log audit mentah.** Peran tidak memiliki `hris.audit.read`;
  peristiwa audit ditulis di sisi server tetapi Recruiter tidak dapat membuka
  `/admin/audit` atau laporan `audit.events`. Riwayat tahap sebuah lamaran
  terlihat di profil kandidat melalui peristiwa `APPLICATION_STAGE_CHANGED`.
- **Tidak ada aksi akun kandidat langsung.** Recruiter tidak dapat mendaftar
  sebagai kandidat, melamar lowongan, menanggapi penawaran, atau mengubah
  profil portal kandidat; endpoint tersebut memerlukan akun `CANDIDATE` dan
  mengembalikan `FORBIDDEN_SCOPE` untuk sesi HRIS.
- **Tidak ada administrasi data karyawan.** Konversi membuat data karyawan dan
  hubungan kerja melalui perintah modul People, tetapi Recruiter tidak
  memiliki `hris.employee.read` atau layar manajemen karyawan; setelah
  konversi, data dimiliki Admin HR atau tim People.
- **Tidak ada administrasi kata sandi atau tipe akun pengguna lain.** Hanya
  profil, kata sandi, dan 2FA sendiri yang tersedia.

## Siapa yang memakai panduan ini {#recruiter-who-uses}

Recruiter akuisisi talenta, koordinator rekrutmen, spesialis operasi
perekrutan, konsultan implementasi, dan engineer dukungan yang mereproduksi
sesi Recruiter di lingkungan demo hasil seed. Setiap bagian layar menyebutkan
token izin atau aturan cakupan yang menjelaskan apa yang terlihat, sehingga
peninjau dapat memprediksi dampak perubahan peran atau bidang.

## Urutan membaca {#recruiter-reading-order}

1. [Halaman, aksi, dan izin Recruiter](#recruiter-pages-actions) — matriks
   lengkap navigasi, izin, halaman, aksi, API, dan cakupan.
2. [Alur kerja Recruiter](#recruiter-workflows) — panduan tugas untuk lowongan,
   pipeline, wawancara, penawaran, pelaporan, notifikasi, dan layanan mandiri.
3. [Pemecahan masalah Recruiter](#recruiter-troubleshooting) — aturan validasi,
   kode kesalahan, batas 403, status kosong, daftar tidak bisa dilakukan, dan
   FAQ.
4. [Glosarium Recruiter](#recruiter-glossary) — istilah khusus peran.
5. [Layar dan bidang Recruiter](#recruiter-screens) — referensi bidang demi
   bidang untuk setiap layar dan dialog yang dapat dijangkau.
6. [Indeks Recruiter](#recruiter-index) — indeks rute, aksi, izin, dan gambar.
