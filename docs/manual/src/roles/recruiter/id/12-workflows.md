# Alur kerja Recruiter {#recruiter-workflows}

Setiap tugas dalam bab ini berjalan di dalam sembilan token izin Recruiter dan
cakupan perusahaan STC. Baseline hasil seed berisi nol lowongan, kandidat,
lamaran, wawancara, penawaran, templat penawaran, notifikasi, peristiwa audit,
pekerjaan ekspor, dan tampilan tersimpan, sehingga layar daftar menampilkan
status kosong yang terdokumentasi sampai catatan dibuat. Semua tangkapan layar
memakai akun Recruiter hasil seed `recruiter@example.com` dengan harness
tangkapan jam beku.

## Masuk dan orientasi {#recruiter-wf-start}

1. Buka `/login` dan masuk dengan `recruiter@example.com` / `password` (lihat
   [Masuk ke aplikasi](#login)).
2. Aplikasi mengalihkan ke `/dashboard`. Menu akun menampilkan **Recruiter** dan
   sidebar berisi empat grup: **Beranda** (Dasbor), **Pekerjaan** (Notifikasi),
   **Rekrutmen** (Lowongan, Pipeline, Kandidat, Wawancara, Penawaran), dan
   **Laporan** (Laporan).
3. Dasbor menampilkan varian layanan mandiri karena Recruiter tidak memiliki
   `hris.identity.user.read`. Isinya kartu profil, tiga kartu statistik, dan
   tombol pintasan ke Profil, Kata sandi, dan Keamanan.
4. Ganti bahasa dari pemilih bahasa header (`English` atau `Bahasa Indonesia`)
   atau dari **Pengaturan → Tampilan**; pilihan disimpan pada cookie `locale`.
5. Gunakan sidebar untuk mencapai setiap layar; item tersembunyi tidak pernah
   dirender sebagai tautan mati.

::: figure {#fig-recruiter-dashboard src="assets/id/desktop/dashboard-annotated.annotated.webp" alt="Dasbor Recruiter yang menampilkan kartu profil, kartu statistik peran, status, dan keamanan, serta tombol pintasan profil" caption="Dasbor Recruiter dengan area bernomor: 1 kartu profil, 2 kartu statistik, 3 pintasan pengaturan"}
:::

1. **Kartu profil** — inisial avatar `R`, **Profil**, nama **Recruiter**,
   email `recruiter@example.com`, lencana **Recruiter** dan **Aktif**,
   **Jabatan** Recruiter, dan **Telepon** tanda pisah.
2. **Kartu statistik** — **Peran** Recruiter, **Status** Aktif, **Keamanan**
   Nonaktif (autentikasi dua faktor mati pada baseline hasil seed).
3. **Pintasan pengaturan** — tombol **Profil**, **Kata sandi**, dan
   **Keamanan**.

::: callout {type="tip" title="Dasbor berbeda dari peran admin"}
Karena Recruiter tidak memiliki `hris.identity.user.read`, dasbor tidak
merender statistik pengguna seluruh tenant, grafik peran, atau tabel pengguna
terbaru. Gunakan **Laporan** untuk laporan yang boleh dilihat peran ini.
:::

## Siklus hidup lowongan {#recruiter-wf-vacancy-lifecycle}

Buka **Rekrutmen → Lowongan** (`/hiring/vacancies`). Daftar dibatasi ke
perusahaan STC dan diurutkan dari yang terbaru, 20 baris per halaman dengan
paginasi kursor.

::: figure {#fig-recruiter-vacancies src="assets/id/desktop/hiring-vacancies-annotated.annotated.webp" alt="Halaman Lowongan dengan tombol Lowongan baru, filter status dan bilah pencarian di atas status kosong" caption="Halaman Lowongan dengan area bernomor: 1 Lowongan baru, 2 filter status dan pencarian, 3 status kosong"}
:::

### Membuat lowongan {#recruiter-wf-vacancy-create}

1. Pilih **Lowongan baru** (area 1) atau tombol **Lowongan baru** pada status
   kosong (area 3).
2. Lengkapi setiap bidang dialog. Bidang wajib adalah **Judul**, **Perusahaan**,
   **Jumlah formasi**, dan **Deskripsi**; bidang opsional adalah **Posisi**,
   **Unit organisasi**, **Jenis hubungan kerja**, **Manajer perekrutan**, dan
   **Persyaratan**.
3. Atur **Tahap pipeline**. Form dimulai dari `HIRING.default_pipeline` tenant
   (bawaan hasil seed: `APPLIED`, `SCREENING`, `INTERVIEW`, `ASSESSMENT`,
   `USER_REVIEW`, `OFFER`, `HIRED`). Tambah baris dengan **Tambah** dan hapus
   dengan tombol tempat sampah; minimal satu baris wajib dan baris terakhir
   tidak dapat dihapus. Tahap `HIRED` harus ditandai **Tahap final**.
4. Atur **Kriteria kartu penilaian**: kunci, label, bobot, dan skor maksimum.
   Kriteria boleh kosong saat draf, tetapi minimal satu kriteria diperlukan
   sebelum menerbitkan.
5. Pilih **Buat lowongan**. Lowongan dibuat dengan status `DRAFT`, audit server
   `VACANCY_CREATED` ditulis, dan dialog ditutup dengan toast _Lowongan
   dibuat._ / _Vacancy created._

::: table {#tbl-recruiter-vacancy-form caption="Bidang form buat dan ubah lowongan"}

| Bidang                   | Kontrol         | Wajib | Validasi dan perilaku                                                                                                                                                 |
| ------------------------ | --------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Judul                    | Input teks      | ya    | Di-trim; 1–200 karakter                                                                                                                                               |
| Perusahaan               | Select          | ya    | Perusahaan aktif di tenant dan cakupan perusahaan aktor; nonaktif saat mengubah                                                                                       |
| Jumlah formasi           | Number          | ya    | Bilangan bulat 1–10000; bawaan 1                                                                                                                                      |
| Posisi                   | Select opsional | tidak | Posisi tanpa perusahaan atau perusahaan terpilih; tenant sama                                                                                                         |
| Unit organisasi          | Select opsional | tidak | Unit organisasi aktif di perusahaan terpilih                                                                                                                          |
| Jenis hubungan kerja     | Select opsional | tidak | Nilai master aktif bertipe `EMPLOYMENT_TYPE`                                                                                                                          |
| Manajer perekrutan       | Select opsional | tidak | Karyawan aktif ditampilkan sebagai `employeeCode — legalName`                                                                                                         |
| Deskripsi                | Textarea        | ya    | Di-trim; 1–20000 karakter                                                                                                                                             |
| Persyaratan              | Textarea        | tidak | Di-trim; hingga 20000 karakter; kosong menjadi null                                                                                                                   |
| Tahap pipeline           | Baris berulang  | ya    | 1–50 baris; kunci `[A-Z][A-Z0-9_]{0,63}` dinormalisasi huruf besar; label 1–100; kunci unik; sakelar `allowSkip` dan `terminal`; `HIRED` harus final                  |
| Kriteria kartu penilaian | Baris berulang  | tidak | Hingga 50 baris; kunci `[A-Za-z][A-Za-z0-9_.-]{0,63}`; label 1–100; bobot 0,01–1000 (harus positif); skor maksimum 0,01–1000; kunci unik tanpa peka huruf besar-kecil |

:::

### Mengubah lowongan {#recruiter-wf-vacancy-edit}

- Pilih **Lihat detail** pada baris atau buka `/hiring/vacancies/{id}`, lalu
  **Ubah**. Dialog ubah tersedia saat status `DRAFT`, `OPEN`, atau `ON_HOLD`;
  dialog disembunyikan untuk `CLOSED` dan `ARCHIVED` dan perintahnya
  mengembalikan `CONFLICT_STATE` (`status: vacancy_not_editable`) bila tetap
  dipanggil.
- Perusahaan tidak dapat diubah saat mengubah. Bidang lain, tahap pipeline, dan
  kriteria kartu penilaian dapat diubah; audit `VACANCY_UPDATED` mencatat
  snapshot sebelum dan sesudah.
- Menyimpan menampilkan _Lowongan diperbarui._ / _Vacancy updated._

### Menerbitkan, menahan, menutup, dan mengarsipkan {#recruiter-wf-vacancy-transitions}

Halaman detail lowongan hanya menampilkan aksi siklus hidup yang valid untuk
status saat ini. Penerbitan memerlukan pipeline berisi `APPLIED` dan `HIRED`
dalam urutan tersebut serta minimal satu kriteria kartu penilaian; jika tidak,
server mengembalikan `PIPELINE_CONFIG_INVALID` dengan kunci bidang spesifik.

::: table {#tbl-recruiter-vacancy-transitions caption="Transisi siklus hidup lowongan dan aturannya"}

| Status saat ini | Aksi      | Status tujuan | Prasyarat dan efek samping                                                                                                                       |
| --------------- | --------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DRAFT`         | PUBLISH   | `OPEN`        | Pipeline memiliki `APPLIED` sebelum `HIRED`; minimal satu kriteria kartu penilaian; mengisi `publishedAt` bila kosong; audit `VACANCY_PUBLISHED` |
| `DRAFT`         | ARCHIVE   | `ARCHIVED`    | Terminal; audit `VACANCY_ARCHIVED`                                                                                                               |
| `OPEN`          | HOLD      | `ON_HOLD`     | Menjeda lamaran; audit `VACANCY_HELD`                                                                                                            |
| `OPEN`          | CLOSE     | `CLOSED`      | Memerlukan alasan tidak kosong 1–1000 karakter dan mode `activeApplications` HOLD atau REJECT; audit `VACANCY_CLOSED`                            |
| `ON_HOLD`       | PUBLISH   | `OPEN`        | Validasi terbit yang sama; memakai ulang `publishedAt`; audit `VACANCY_PUBLISHED`                                                                |
| `ON_HOLD`       | CLOSE     | `CLOSED`      | Persyaratan tutup yang sama; audit `VACANCY_CLOSED`                                                                                              |
| `CLOSED`        | ARCHIVE   | `ARCHIVED`    | Terminal; audit `VACANCY_ARCHIVED`                                                                                                               |
| `ARCHIVED`      | tidak ada | —             | Tidak dapat dibuka, diubah, diterbitkan, ditahan, ditutup, atau diarsipkan lagi                                                                  |

:::

::: table {#tbl-recruiter-close-modes caption="Mode penutupan lowongan untuk lamaran aktif"}

| Mode     | Label (ID / EN)                                  | Efek pada lamaran aktif                                                                                                                                                                                    |
| -------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOLD`   | Tetap ditahan / Keep on hold                     | Lamaran aktif tetap `IN_PROGRESS` dan dapat ditinjau kemudian                                                                                                                                              |
| `REJECT` | Tolak lamaran aktif / Reject active applications | Setiap lamaran `IN_PROGRESS` menjadi `REJECTED`; baris audit `APPLICATION_STAGE_CHANGED` ditulis per lamaran dan notifikasi portal kandidat `application.stage_changed` dikirim bila pengguna kandidat ada |

:::

Konfirmasi dialog tutup adalah **Tutup lowongan** / _Close vacancy_, dan toast
sukses adalah _Lowongan ditutup._ / _Vacancy closed._ Arsip tidak dapat
dibatalkan: _Lowongan yang diarsipkan tidak dapat dibuka kembali_ / _Archived
vacancies cannot be reopened._ Dari halaman detail lowongan, **Buka papan
pipeline** membuka `/hiring/pipeline?vacancyId={id}`.

## Pipeline kandidat dan tahap {#recruiter-wf-pipeline}

Buka **Rekrutmen → Pipeline** (`/hiring/pipeline`). Halaman memilih parameter
query `vacancyId` yang diminta, bila tidak ada memilih lowongan `OPEN` pertama,
lalu lowongan pertama. Bila perusahaan tidak memiliki lowongan, halaman
menampilkan _Belum ada lowongan_ / _No vacancies to show_ dan tombol **Ke
halaman lowongan**.

::: figure {#fig-recruiter-pipeline src="assets/id/desktop/hiring-pipeline-annotated.annotated.webp" alt="Papan pipeline dengan status kosong dan tombol Ke halaman lowongan" caption="Papan pipeline dengan area bernomor: 1 status papan kosong, 2 Ke halaman lowongan"}
:::

1. Pilih lowongan dari pemilih **Lowongan** / _Vacancy_. URL membawa
   `?vacancyId=...` sehingga papan dapat ditandai.
2. Header kartu menampilkan judul lowongan dan kalimat ringkasan: status, total
   lamaran, berjalan, diterima, ditolak, dan dibatalkan. Pada baseline hasil
   seed semua hitungan nol.
3. Setiap tahap terkonfigurasi dirender sebagai kolom dengan label, lencana
   jumlah lamaran, dan kartu untuk lamaran pada tahap tersebut. Kartu
   menampilkan nama kandidat (tautan ke `/hiring/candidates/{id}` bila peran
   memiliki `hris.hiring.candidate.read`), lencana status, sumber, tanggal
   melamar, dan tombol **Pindahkan** untuk lamaran `IN_PROGRESS` bila aktor
   memiliki `hris.hiring.application.manage` atau merupakan manajer perekrutan
   yang ditugaskan.
4. **Pindahkan** membuka dialog pindah. Pemilih **Tahap tujuan** mencantumkan
   tahap setelah tahap saat ini pada pipeline lowongan plus **Ditolak** dan
   **Dibatalkan**. Bidang **Alasan** diberi label **Alasan (wajib)** bila tujuan
   `REJECTED`, `WITHDRAWN`, atau tahap final; selain itu opsional.
5. Konfirmasi dengan **Pindahkan lamaran** / _Move application_. Toast sukses
   adalah _Tahap lamaran diperbarui._ / _Application stage updated._

::: table {#tbl-recruiter-stage-rules caption="Aturan pindah tahap lamaran yang ditegakkan perintah domain"}

| Tujuan                                              | Hasil                                                           | Persyaratan                                                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Tahap terkonfigurasi berikutnya, bersebelahan       | `currentStage` menjadi tujuan, status tetap `IN_PROGRESS`       | Tujuan ada di pipeline lowongan; lamaran tidak terminal                                                         |
| Tahap terkonfigurasi berikutnya, melewati tahap     | Sama seperti di atas                                            | Tahap tujuan memiliki `allowSkip: true`; selain itu `STAGE_TRANSITION_INVALID` dengan `stage: skip_not_allowed` |
| Tahap sebelumnya atau sama                          | Ditolak                                                         | `STAGE_TRANSITION_INVALID` dengan `stage: backward_transition`                                                  |
| Tahap tak dikenal                                   | Ditolak                                                         | `STAGE_TRANSITION_INVALID` dengan `stage: unknown_stage`                                                        |
| Tahap akhir pipeline (misalnya `HIRED`)             | Status `HIRED`, tahap menjadi tujuan                            | Alasan tidak kosong; harus ada penawaran `ACCEPTED` untuk lamaran; memasukkan `candidate.hired` ke antrean      |
| `REJECTED` atau `WITHDRAWN`                         | Status menjadi `REJECTED` atau `WITHDRAWN`, tahap dipertahankan | Alasan tidak kosong wajib; jika tidak `STAGE_TRANSITION_INVALID` dengan `reason: required`                      |
| Lamaran sudah `HIRED`, `REJECTED`, atau `WITHDRAWN` | Ditolak                                                         | `STAGE_TRANSITION_INVALID` dengan `status: application_terminal`                                                |

:::

Setiap pindah yang berhasil menulis audit `APPLICATION_STAGE_CHANGED` dengan
tahap/status sebelum dan sesudah serta alasan yang nama, email, dan telepon
kandidatnya diganti `[REDACTED]`, memberi tahu kandidat lewat
`application.stage_changed` bila pengguna kandidat tertaut ada, dan
me-revalidasi jalur pipeline, kandidat, detail kandidat, detail lowongan, dan
penawaran. Pindah bersamaan yang kalah pemeriksaan optimistik mengembalikan
`CONFLICT_STATE` dengan `applicationId: stale_stage`.

## Kandidat dan konversi {#recruiter-wf-candidates}

Buka **Rekrutmen → Kandidat** (`/hiring/candidates`). Bilah filter menerima
**Lowongan**, **Tahap** (APPLIED, SCREENING, INTERVIEW, ASSESSMENT, USER_REVIEW,
OFFER, HIRED), **Sumber** (sumber terkonfigurasi; hasil seed CAREER_PORTAL,
REFERRAL, JOB_BOARD, SOCIAL, OTHER), **Dari**, dan **Sampai** tanggal. Pilih
**Terapkan filter** untuk memperbarui query URL atau **Atur ulang** untuk
menghapusnya.

- Tabel menampilkan satu baris per kandidat dengan **Nama**, **Email**,
  **Telepon**, **Lamaran** (judul lowongan, lencana tahap, dan lencana status
  untuk setiap lamaran yang cocok), **Sumber**, **Melamar**, dan **Lihat
  profil**.
- Pilih nama atau **Lihat profil** untuk membuka
  `/hiring/candidates/{candidateId}`. Kartu profil menampilkan email, telepon,
  status kandidat, dan tanggal dibuat, plus entri JSON profil sebagai pasangan
  kunci/nilai (dipotong setelah 400 karakter).
- Bagian lamaran mencantumkan setiap lamaran dalam cakupan sebagai kartu dengan
  tautan lowongan, tahap saat ini, tanggal melamar, sumber, lencana tahap dan
  status, dialog **Pindahkan** saat `IN_PROGRESS`, serta garis waktu riwayat
  tahap dari baris audit `APPLICATION_STAGE_CHANGED` (tahap asal, tahap tujuan,
  lencana status, alasan, dan waktu).
- Bila status lamaran `HIRED` dan aktor memiliki `hris.hiring.convert`, tombol
  **Konversi** membuka dialog konversi.
- Id kandidat tak dikenal menampilkan halaman tidak ditemukan; kandidat di luar
  cakupan mengembalikan `403` lewat kebijakan kesalahan halaman.

### Mengonversi kandidat yang diterima menjadi karyawan {#recruiter-wf-convert}

1. Pastikan status lamaran `HIRED` (memerlukan penawaran yang diterima dan
   pindah ke tahap final).
2. Pilih **Konversi** pada kartu lamaran. Judul dialog adalah **Konversi
   menjadi karyawan** / _Convert to employee_ dan menjelaskan kandidat serta
   lowongan.
3. Opsional pilih **Tanggal mulai**, **Jenis hubungan kerja**, **Unit
   organisasi**, dan **Posisi**. Bidang kosong jatuh ke konfigurasi lowongan dan
   tanggal mulai penawaran yang diterima, atau tanggal hari ini di zona waktu
   perusahaan.
4. Pilih **Konversi menjadi karyawan**. Server membuat atau menautkan Person,
   membuat data Employee dan Employment (`PREBOARDING`), memberi kode karyawan
   berikutnya, menautkan dokumen kandidat yang dapat digunakan ulang (CV,
   CERTIFICATE, OFFER_LETTER secara bawaan), mengisi
   `Application.convertedEmployeeId` dan `Candidate.linkedPersonId`, menulis
   audit `CANDIDATE_CONVERTED`, dan memberi tahu pengguna Admin HR serta
   Recruiter di aplikasi dengan `application.converted`.
5. Toast melaporkan _Kandidat dikonversi menjadi karyawan {code}._ atau
   _Kandidat sudah dikonversi menjadi karyawan {code}._ bila perintah
   idempoten.

::: table {#tbl-recruiter-convert-fields caption="Bidang dialog konversi dan nilai cadangannya"}

| Bidang               | Wajib di UI     | Perilaku server                                                                                                                |
| -------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Tanggal mulai        | tidak           | Memakai `proposedStartDate` penawaran yang diterima bila kosong; selain itu hari ini di zona waktu perusahaan                  |
| Jenis hubungan kerja | tidak           | Jatuh ke `vacancy.employmentTypeId`; bila tetap kosong mengembalikan `VALIDATION_FAILED` bidang `employmentTypeId: required`   |
| Unit organisasi      | tidak           | Jatuh ke `vacancy.orgUnitId`; bila tetap kosong mengembalikan `VALIDATION_FAILED` bidang `orgUnitId: required`                 |
| Posisi               | tidak           | Jatuh ke `vacancy.positionId`; bila tetap kosong mengembalikan `VALIDATION_FAILED` bidang `positionId: required`               |
| Bidang profil        | tidak di dialog | Nama Lengkap, email pribadi, telepon, NIK, NPWP, BPJS, bank, dan pendidikan berasal dari profil kandidat atau payload konversi |

:::

Pencocokan identitas memeriksa baris Person aktif berdasarkan email pribadi dan
NIK serta kandidat tertaut berdasarkan email atau external subject. Banyak
kecocokan atau hubungan kerja aktif yang sudah ada mengembalikan
`IDENTITY_AMBIGUOUS` (409); dialog menampilkan kesalahan terlarang/konflik dan
tidak ada karyawan yang dibuat.

## Wawancara dan kartu penilaian {#recruiter-wf-interviews}

Buka **Rekrutmen → Wawancara** (`/hiring/interviews`). Filter adalah **Semua
wawancara**, **Akan datang** (`upcoming=true`, dijadwalkan di masa depan), dan
status **Dijadwalkan**, **Selesai**, **Tidak hadir**, serta **Dibatalkan**.
Kolom tabel adalah **Kandidat**, **Lowongan**, **Dijadwalkan**, **Durasi**,
**Mode**, **Pewawancara**, dan **Status**.

::: figure {#fig-recruiter-interviews src="assets/id/desktop/hiring-interviews-annotated.annotated.webp" alt="Halaman Wawancara dengan tombol Jadwalkan wawancara nonaktif, filter status, dan status kosong" caption="Halaman Wawancara dengan area bernomor: 1 Jadwalkan wawancara, 2 filter status, 3 status kosong"}
:::

1. **Jadwalkan wawancara** aktif hanya bila aktor memiliki
   `hris.hiring.application.manage` dan `hris.hiring.candidate.read` serta ada
   minimal satu lamaran `IN_PROGRESS`. Pada baseline hasil seed tombol
   nonaktif dan petunjuk _Tidak ada lamaran aktif yang dapat dijadwalkan._
   tampil.
2. Pilih **Lamaran**, tanggal dan waktu **Dijadwalkan pada** di masa depan,
   **Durasi (menit)** antara 1 dan 1440 (bawaan 60), **Mode** (`ONLINE` atau
   `OFFLINE`), **Lokasi atau URL** opsional hingga 500 karakter, dan satu atau
   lebih karyawan aktif sebagai **Pewawancara**.
3. Pilih **Jadwalkan**. Tumpang tindih pewawancara dengan wawancara terjadwal
   lain mengembalikan jumlah peringatan lunak pada toast _Wawancara dijadwalkan
   dengan {count} peringatan konflik pewawancara._ dan tetap membuat wawancara.
4. Baris terjadwal menampilkan **Ubah** dan **Batalkan** bila aktor memiliki
   `hris.hiring.application.manage`. **Ubah** memperbarui waktu, durasi, mode,
   lokasi, dan pewawancara lalu mengirim `interview.rescheduled`. **Batalkan**
   menerima alasan opsional hingga 1000 karakter, menyetel status `CANCELLED`,
   dan mengirim `interview.cancelled`.
5. Baris yang bukan `CANCELLED` atau `NO_SHOW` menampilkan **Kartu penilaian**
   bila aktor memiliki `hris.hiring.scorecard.submit` dan lowongan memiliki
   kriteria kartu penilaian. Form kartu penilaian mencantumkan setiap kriteria
   dengan label, bobot, dan skor maksimum, bidang **Skor** dari 0 hingga
   maksimum, **Komentar** opsional hingga 2000 karakter, **Rekomendasi**
   (`HIRE`, `NO_HIRE`, atau `HOLD`, bawaan `HOLD`), dan **Catatan** hingga 5000
   karakter. Pilih **Kirim kartu penilaian**.
6. Server juga memerlukan aktor terpetakan ke karyawan yang ditugaskan sebagai
   pewawancara wawancara tersebut atau manajer perekrutan lowongan. Recruiter
   yang tidak memenuhi syarat melihat kesalahan terlarang umum meskipun dialog
   terbuka.

::: table {#tbl-recruiter-interview-fields caption="Bidang jadwal, ubah, dan kartu penilaian wawancara"}

| Bidang            | Berlaku untuk      | Validasi dan catatan                                                                                                                                      |
| ----------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lamaran           | Jadwalkan          | Wajib; harus lamaran `IN_PROGRESS` dalam cakupan; lamaran terminal mengembalikan `CONFLICT_STATE` dengan `status: application_terminal`                   |
| Dijadwalkan pada  | Jadwalkan dan ubah | Wajib saat menjadwalkan; harus tanggal-waktu valid di masa depan; jika tidak `scheduledAt: must_be_in_future`                                             |
| Durasi (menit)    | Jadwalkan dan ubah | Bilangan bulat 1–1440; bawaan 60                                                                                                                          |
| Mode              | Jadwalkan dan ubah | `ONLINE` (bawaan) atau `OFFLINE`; ditampilkan sebagai Daring/Tatap muka atau Online/Offline                                                               |
| Lokasi atau URL   | Jadwalkan dan ubah | Opsional; hingga 500 karakter; kosong menjadi null                                                                                                        |
| Pewawancara       | Jadwalkan dan ubah | Minimal satu karyawan aktif atau probation di tenant; id tidak valid atau nonaktif mengembalikan `VALIDATION_FAILED` dengan `interviewerEmployeeIds.{id}` |
| Skor kriteria     | Kartu penilaian    | Setiap kriteria wajib; numerik 0–maxScore; `out_of_range`, `invalid_score`, atau `SCORECARD_INCOMPLETE` dengan `scores.{key}`                             |
| Komentar kriteria | Kartu penilaian    | Opsional; hingga 2000 karakter per kriteria                                                                                                               |
| Rekomendasi       | Kartu penilaian    | `HIRE`, `NO_HIRE`, atau `HOLD`; wajib                                                                                                                     |
| Catatan           | Kartu penilaian    | Opsional; hingga 5000 karakter                                                                                                                            |

:::

Kartu penilaian disimpan sekali per wawancara dan pewawancara. Mengirim ulang
menaikkan `version` dan menulis audit `SCORECARD_RESUBMITTED` alih-alih
`SCORECARD_SUBMITTED`. Ringkasan skor berbobot adalah
`sum(score / maxScore * weight) / sum(weight)` dibulatkan ke empat angka
desimal; skor mentah tidak pernah diekspos ke kandidat. Wawancara mendukung satu
notifikasi pengingat dalam 24 jam sebelum `scheduledAt`; pekerjaan pengingat
idempoten per wawancara.

## Penawaran dan persetujuan {#recruiter-wf-offers}

Buka **Rekrutmen → Penawaran** (`/hiring/offers`). Header halaman memiliki
**Penawaran baru**, filter status (Semua status, Draf, Siap dikirim, Terkirim,
Diterima, Ditolak, Kedaluwarsa), tabel penawaran, dan kartu **Templat
penawaran**.

::: figure {#fig-recruiter-offers src="assets/id/desktop/hiring-offers-annotated.annotated.webp" alt="Halaman Penawaran dengan tombol Penawaran baru, filter status, status penawaran kosong, dan kartu templat penawaran" caption="Halaman Penawaran dengan area bernomor: 1 Penawaran baru, 2 filter status, 3 penawaran kosong dan templat penawaran"}
:::

### Membuat penawaran {#recruiter-wf-offer-create}

1. Pindahkan lamaran ke tahap `OFFER` di papan pipeline; dialog **Penawaran
   baru** aktif hanya bila ada lamaran di tahap `OFFER` dan aktor memiliki
   `hris.hiring.offer.manage` serta `hris.hiring.candidate.read`. Petunjuk
   _Tidak ada lamaran pada tahap OFFER untuk dibuatkan penawaran._ tampil bila
   tidak ada.
2. Pilih **Lamaran**, **Templat** opsional (hanya templat aktif; bawaan adalah
   templat aktif terbaru saat dibiarkan **Bawaan (aktif terbaru)**), **Gaji
   ditawarkan (IDR)** opsional dengan maksimal dua desimal, **Usulan tanggal
   mulai** wajib, tanggal kedaluwarsa opsional, dan **Status** (`DRAFT` bawaan
   atau `READY_TO_SEND`).
3. Pilih **Buat penawaran**. Server merender templat dengan variabel
   `candidate_name`, `position`, `start_date`, `salary` plus bidang kustom
   skalar, menyimpan dokumen `OFFER_LETTER` text/plain yang dihasilkan, dan
   menulis audit `OFFER_CREATED`. Tanpa templat aktif perintah mengembalikan
   `TEMPLATE_NOT_FOUND`; tanpa id templat ia jatuh ke templat aktif yang paling
   baru diperbarui.
4. Kedaluwarsa bawaan adalah hari ini di zona waktu perusahaan ditambah
   konfigurasi `HIRING` `offer_expiry_days` (hasil seed 7 hari) bila tidak ada
   tanggal kedaluwarsa yang diisi.

::: table {#tbl-recruiter-offer-fields caption="Bidang dialog penawaran dan templat penawaran"}

| Bidang                | Dialog            | Validasi dan catatan                                                                                                                                                                                                   |
| --------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lamaran               | Buat penawaran    | Wajib; lamaran harus `IN_PROGRESS` dan berada di tahap `OFFER`; jika tidak `CONFLICT_STATE` dengan `stage: application_not_in_offer_stage`                                                                             |
| Templat               | Buat penawaran    | Opsional; templat aktif di tenant; id tidak valid mengembalikan `TEMPLATE_NOT_FOUND` dengan `templateId: not_found`                                                                                                    |
| Gaji ditawarkan (IDR) | Buat penawaran    | Opsional; `^\d+(\.\d{1,2})?$`; maksimal 16 digit bulat; `validation.number` di form dan `VALIDATION_FAILED` `offeredSalary: invalid_money` dari API                                                                    |
| Usulan tanggal mulai  | Buat penawaran    | Tanggal-saja `YYYY-MM-DD` wajib; tanggal tidak valid mengembalikan `proposedStartDate: invalid_date`                                                                                                                   |
| Tanggal kedaluwarsa   | Buat penawaran    | Tanggal-saja opsional; kosong berarti bawaan dari `offer_expiry_days`; tanggal tidak valid mengembalikan `expiryDate: invalid_date`                                                                                    |
| Status                | Buat penawaran    | `DRAFT` (bawaan) atau `READY_TO_SEND`                                                                                                                                                                                  |
| Kanal pengiriman      | Kirim penawaran   | `EMAIL` (bawaan) atau `PORTAL`; WhatsApp ditolak dengan `CHANNEL_DISABLED`                                                                                                                                             |
| Nama templat          | Templat penawaran | Wajib; 1–200 karakter                                                                                                                                                                                                  |
| Isi templat           | Templat penawaran | Wajib; 1–20000 karakter; placeholder `&#123;&#123;candidate_name&#125;&#125;`, `&#123;&#123;position&#125;&#125;`, `&#123;&#123;start_date&#125;&#125;`, `&#123;&#123;salary&#125;&#125;` plus bidang penawaran kustom |
| Aktif                 | Templat penawaran | Sakelar boolean; bawaan true; templat nonaktif disembunyikan dari pemilih penawaran                                                                                                                                    |

:::

### Kirim, tanggapi, kedaluwarsa, dan persetujuan {#recruiter-wf-offer-lifecycle}

1. Penawaran berstatus `READY_TO_SEND` menampilkan **Kirim penawaran**. Dialog
   meminta **Kanal pengiriman** dan menjelaskan _Portal selalu membuat pesan
   kandidat di aplikasi; email juga memerlukan SMTP._
2. Konfirmasi dengan **Kirim penawaran**. Status menjadi `SENT`, `sentAt`
   dicatat, audit `OFFER_SENT` ditulis, dan `offer.sent` dikirim ke pengguna
   kandidat tertaut (`EMAIL` dan `IN_APP` untuk kanal Email; hanya `IN_APP`
   untuk Portal). Bila kandidat tidak memiliki pengguna aktif tertaut,
   notifikasi dilewati.
3. **Persetujuan adalah respons kandidat.** Tidak ada langkah persetujuan
   penawaran di sisi recruiter pada build ini. Kandidat menerima atau menolak
   penawaran `SENT` melalui `POST /api/v1/public/{tenantCode}/offers/{offerId}/respond`.
   Penerimaan menyetel status `ACCEPTED`, mencatat `respondedAt`, mengaudit
   `OFFER_RESPONDED`, dan memasukkan peristiwa outbox `candidate.hired`;
   penolakan menyetel `DECLINED`. Respons untuk penawaran yang bukan `SENT`
   mengembalikan `CONFLICT_STATE` (`status: offer_not_pending_response`).
4. Penawaran yang diterima adalah prasyarat untuk memindahkan lamaran ke tahap
   `HIRED` final lowongan. Pindah tahap kemudian diaudit dan kembali
   memasukkan `candidate.hired` untuk lamaran.
5. Pekerjaan `expireOffers` memindahkan penawaran `SENT` yang tanggal
   kedaluwarsanya sebelum hari ini di zona waktu perusahaan ke `EXPIRED`,
   menulis `OFFER_EXPIRED`, dan memberi tahu pengguna `HRIS-ROLE-005`,
   `HRIS-ROLE-003` serta pembuat lowongan di aplikasi dengan `offer.expired`.
6. Recruiter tidak dapat menyetujui cuti, koreksi kehadiran, rencana
   pengembangan, atau proses penggajian; persetujuan tersebut milik peran lain.
   Handler penyelesaian alur kerja `VACANCY_PUBLISH` juga ada di sisi server
   untuk penerbitan berbasis alur kerja, tetapi UI Recruiter menerbitkan
   langsung dari dialog detail lowongan.

::: table {#tbl-recruiter-offer-statuses caption="Status penawaran dan aksi recruiter yang tersedia"}

| Status          | Arti lencana (ID / EN)       | Status berikutnya yang diizinkan                   | Aksi UI recruiter                                     |
| --------------- | ---------------------------- | -------------------------------------------------- | ----------------------------------------------------- |
| `DRAFT`         | Draf / Draft                 | `READY_TO_SEND` lewat ubah atau API                | Tidak ada di daftar; buat dengan status READY_TO_SEND |
| `READY_TO_SEND` | Siap dikirim / Ready to send | `SENT`                                             | Dialog **Kirim penawaran**                            |
| `SENT`          | Terkirim / Sent              | `ACCEPTED`, `DECLINED` (kandidat), `EXPIRED` (job) | Tidak ada di daftar; tunggu kandidat                  |
| `ACCEPTED`      | Diterima / Accepted          | Terminal                                           | Membuka pindah tahap `HIRED` final                    |
| `DECLINED`      | Ditolak / Declined           | Terminal                                           | Tidak ada                                             |
| `EXPIRED`       | Kedaluwarsa / Expired        | Terminal                                           | Tidak ada                                             |

:::

Karena Recruiter tidak memiliki `hris.salary.view`, `offeredSalary` (dan
`fields.salary`) dikembalikan disamarkan sebagai `••••` dengan tooltip
_Disembunyikan karena peran Anda tidak dapat melihat bidang ini_ / _Hidden
because your role cannot view this field_, dan halaman Penawaran menampilkan
petunjuk gaji disamarkan bila ada penawaran dengan gaji tersamarkan.

### Templat penawaran {#recruiter-wf-offer-templates}

- Kartu **Templat penawaran** mencantumkan **Nama**, **Aktif**
  (Aktif/Nonaktif atau Enabled/Disabled), dan **Diperbarui**, dengan **Ubah**
  pada setiap baris dan **Templat baru** di header kartu.
- **Templat baru** dan **Ubah** membuka dialog templat dengan **Nama**, **Isi
  templat** (dengan petunjuk placeholder), dan sakelar **Aktif**. Buat dan ubah
  diaudit sebagai `OFFER_TEMPLATE_CREATED` dan `OFFER_TEMPLATE_UPDATED`.
- Membaca templat memerlukan `hris.hiring.offer.manage`,
  `hris.hiring.config.manage`, atau `hris.hiring.vacancy.read`; Recruiter
  memenuhi token pertama dan ketiga.

## Laporan dan tampilan tersimpan {#recruiter-wf-reports}

Buka **Laporan** (`/reports`). Katalog hanya mencantumkan empat laporan yang
dapat dilihat Recruiter, dikelompokkan menjadi tiga bagian: **Karyawan**
(Jumlah karyawan), **Perekrutan** (Pipeline rekrutmen, Kandidat rekrutmen), dan
**Kinerja** (Distribusi rating kinerja).

::: figure {#fig-recruiter-reports src="assets/id/desktop/reports-annotated.annotated.webp" alt="Katalog laporan dengan bagian Karyawan, Perekrutan, dan Kinerja yang menampilkan empat kartu laporan" caption="Katalog laporan dengan bagian bernomor: 1 Karyawan, 2 Perekrutan, 3 Kinerja"}
:::

1. Buka kartu laporan dengan **Buka laporan**. Header halaman detail memiliki
   **Kembali ke laporan**, **Simpan tampilan**, dan **Ekspor**. **Ekspor**
   dinonaktifkan dengan petunjuk _Anda memerlukan izin untuk meminta ekspor._
   karena peran tidak memiliki `hris.report.export`.
2. Isi form filter laporan. Hanya filter yang dideklarasikan definisi laporan
   yang diterima; filter tak dikenal mengembalikan `FILTER_NOT_ALLOWED`, tanggal
   atau integer tidak valid mengembalikan `VALIDATION_FAILED`, rentang terbalik
   mengembalikan `VALIDATION_FAILED` dengan `must_be_on_or_after_from`, dan
   rentang lebih dari 366 hari mengembalikan `RANGE_TOO_LARGE`.
3. Pilih **Terapkan filter** untuk memuat ulang hasil dengan parameter query
   URL, atau **Atur ulang** untuk menghapusnya. Baris ringkasan menampilkan
   jumlah baris dan waktu **Per** yang dibekukan.
4. Gunakan **Simpan tampilan** untuk menyimpan kombinasi filter bernama.
   Recruiter tidak dapat membagikan tampilan karena tidak memiliki
   `hris.report.catalog.manage`; pemilih visibilitas hanya menawarkan
   **Pribadi** dan petunjuk menjelaskan bahwa berbagi memerlukan izin pengelola
   katalog laporan. Tampilan dimiliki per pengguna; nama duplikat mengembalikan
   `REPORT_VIEW_CONFLICT`.
5. Pada detail laporan, pemilik dapat **Ubah** atau **Hapus** tampilannya;
   **Terapkan** memasukkan filter tersimpan ke URL. Recruiter dapat menerapkan
   tampilan dibagikan untuk laporan yang boleh dilihat, dievaluasi terhadap
   cakupannya sendiri.
6. Bila kolom terlihat memerlukan izin yang tidak dimiliki Recruiter, kolom
   dihilangkan dan dicantumkan pada peringatan penyamaran. Untuk
   `performance.rating_distribution`, kolom **Rating** disamarkan; kolom email
   dan telepon `hiring.candidates` tetap terlihat karena peran memiliki
   `hris.hiring.candidate.read`.
7. `/exports` tidak dapat dijangkau: halaman dialihkan ke `/403`, dan item
   navigasi Ekspor disembunyikan.

## Notifikasi dan audit {#recruiter-wf-notifications-audit}

Buka **Pekerjaan → Notifikasi** (`/notifications`). Halaman mencantumkan pesan
notifikasi pengguna yang masuk, terbaru lebih dulu, 50 per halaman dengan
paginasi kursor. Gunakan **Semua** atau **Belum dibaca** untuk menyaring; pesan
belum dibaca memiliki garis kiri disorot, lencana **Belum dibaca**, dan tombol
**Tandai dibaca**. **Tandai semua dibaca** nonaktif bila jumlah belum dibaca
nol. Pada baseline hasil seed halaman menampilkan _Tidak ada notifikasi_ /
_No notifications_ dengan tombol **Kembali ke dasbor**.

::: table {#tbl-recruiter-notifications caption="Templat notifikasi perekrutan dan penerimanya"}

| Kode templat                | Pemicu                                                        | Penerima dan kanal                                                                             | Variabel                                                              |
| --------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `application.stage_changed` | Pindah tahap, tutup lowongan dengan REJECT                    | Pengguna kandidat aktif tertaut: `IN_APP`                                                      | `application_id`, `vacancy_title`, `stage_label` publik               |
| `interview.scheduled`       | Wawancara dijadwalkan                                         | Kandidat: `EMAIL`; pengguna pewawancara ditugaskan: `IN_APP`                                   | `interview_id`, `application_id`, `vacancy_title`, `scheduled_at` ISO |
| `interview.rescheduled`     | Wawancara diperbarui                                          | Kandidat: `EMAIL`; pengguna pewawancara ditugaskan: `IN_APP`                                   | Sama seperti dijadwalkan                                              |
| `interview.cancelled`       | Wawancara dibatalkan                                          | Kandidat: `EMAIL`; pengguna pewawancara ditugaskan: `IN_APP`                                   | Sama seperti dijadwalkan                                              |
| `interview.reminder`        | Pekerjaan pengingat untuk wawancara terjadwal dalam 24 jam    | Kandidat: `EMAIL`; pengguna pewawancara: `IN_APP`                                              | Sama seperti dijadwalkan; idempoten per id wawancara                  |
| `offer.sent`                | Penawaran dikirim                                             | Pengguna kandidat aktif tertaut: `EMAIL` dan `IN_APP` untuk kanal Email, `IN_APP` untuk Portal | `offer_id`, `application_id`, `vacancy_title`                         |
| `offer.expired`             | Pekerjaan kedaluwarsa menandai penawaran terkirim kedaluwarsa | Di aplikasi ke pengguna `HRIS-ROLE-005`, `HRIS-ROLE-003` di perusahaan plus pembuat lowongan   | `offer_id`, `application_id`, `vacancy_title`                         |
| `application.converted`     | Lamaran dikonversi menjadi karyawan                           | Di aplikasi ke pengguna `HRIS-ROLE-003` dan `HRIS-ROLE-005` di perusahaan                      | `application_id`, `employee_id`, `employee_code`, `vacancy_title`     |

:::

Label tahap publik memetakan kunci tahap dan status internal ke teks untuk
kandidat melalui `HIRING.public_stage_labels`. Label hasil seed: applied
`Diterima`, screening `Sedang ditinjau`, interview `Wawancara`, offer
`Penawaran`, hired `Diterima kerja`, rejected `Belum sesuai`, withdrawn
`Dibatalkan`. Catatan internal, skor kartu penilaian, dan alasan tidak pernah
dikirim ke kandidat.

::: table {#tbl-recruiter-audit-actions caption="Aksi audit yang ditulis perintah yang dapat dijangkau Recruiter"}

| Aksi audit                  | Entitas         | Ditulis oleh                                                                  |
| --------------------------- | --------------- | ----------------------------------------------------------------------------- |
| `VACANCY_CREATED`           | Vacancy         | Buat lowongan                                                                 |
| `VACANCY_UPDATED`           | Vacancy         | Ubah lowongan dengan snapshot sebelum/sesudah                                 |
| `VACANCY_PUBLISHED`         | Vacancy         | Terbitkan lowongan atau penyelesaian alur kerja                               |
| `VACANCY_HELD`              | Vacancy         | Tahan lowongan                                                                |
| `VACANCY_CLOSED`            | Vacancy         | Tutup lowongan dengan mode activeApplications dan jumlah rejectedApplications |
| `VACANCY_ARCHIVED`          | Vacancy         | Arsipkan lowongan                                                             |
| `APPLICATION_STAGE_CHANGED` | Application     | Pindah tahap, tutup dengan mode REJECT; mengisi riwayat tahap kandidat        |
| `INTERVIEW_SCHEDULED`       | Interview       | Jadwalkan wawancara                                                           |
| `INTERVIEW_UPDATED`         | Interview       | Ubah wawancara dengan snapshot sebelum/sesudah                                |
| `INTERVIEW_CANCELLED`       | Interview       | Batalkan wawancara                                                            |
| `SCORECARD_SUBMITTED`       | Scorecard       | Pengiriman kartu penilaian pertama                                            |
| `SCORECARD_RESUBMITTED`     | Scorecard       | Pengiriman ulang kartu penilaian dengan versi bertambah                       |
| `OFFER_TEMPLATE_CREATED`    | OfferTemplate   | Buat templat penawaran                                                        |
| `OFFER_TEMPLATE_UPDATED`    | OfferTemplate   | Ubah templat penawaran                                                        |
| `OFFER_CREATED`             | Offer           | Buat penawaran dan dokumen OFFER_LETTER yang dihasilkan                       |
| `OFFER_SENT`                | Offer           | Kirim penawaran                                                               |
| `OFFER_RESPONDED`           | Offer           | Kandidat menerima atau menolak                                                |
| `OFFER_EXPIRED`             | Offer           | Pekerjaan kedaluwarsa                                                         |
| `CANDIDATE_CONVERTED`       | Application     | Konversi lamaran yang diterima                                                |
| `REPORT_VIEW_CREATED`       | SavedReportView | Buat tampilan tersimpan pribadi                                               |
| `REPORT_VIEW_UPDATED`       | SavedReportView | Ubah tampilan tersimpan sendiri                                               |
| `REPORT_VIEW_DELETED`       | SavedReportView | Hapus tampilan tersimpan sendiri                                              |

:::

Recruiter tidak dapat membuka `/admin/audit` atau menjalankan laporan
`audit.events` karena `hris.audit.read` tidak diberikan. Peristiwa audit tetap
ditulis dan garis waktu lamaran pada profil kandidat menampilkan riwayat tahap
dari baris `APPLICATION_STAGE_CHANGED`. Teks alasan diredaksi untuk nama,
email, dan telepon kandidat sebelum disimpan.

## Permukaan layanan mandiri {#recruiter-wf-self-service}

- **Profil** (`/settings/profile`): ubah **Nama**, **Email**, **Telepon**, dan
  **Jabatan**, lalu **Simpan profil**. Mengubah email memeriksa keunikan
  (`errors.emailInUse`), menandai email belum terverifikasi, dan meminta email
  verifikasi; petunjuk _Mengubah email mungkin memerlukan verifikasi._
  ditampilkan.
- **Kata sandi** (`/settings/password`): masukkan **Kata sandi saat ini**,
  **Kata sandi baru** (8–128 karakter), dan **Konfirmasi kata sandi baru**,
  lalu **Perbarui kata sandi**. Ketidakcocokan menampilkan _Kata sandi tidak
  cocok._; kata sandi saat ini salah menampilkan _Kata sandi Anda salah._
  Perubahan berhasil mencabut sesi lain.
- **Tampilan** (`/settings/appearance`): pilih **Terang**, **Gelap**, atau
  **Sistem**; pilih bahasa antarmuka (`English` atau `Bahasa Indonesia`,
  disimpan pada cookie `locale`); pilih salah satu tema warna yang dihasilkan
  dengan palet bawaan **Stripe**.
- **Keamanan** (`/settings/security`): menampilkan **Autentikasi dua faktor**
  sebagai **Nonaktif** pada baseline hasil seed dan tombol **Aktifkan 2FA**.
  Mengaktifkan meminta konfirmasi kata sandi, menampilkan QR code dan kode
  cadangan, lalu memverifikasi kode 6 digit. Menonaktifkan meminta konfirmasi
  kata sandi.
- **Konfirmasi kata sandi** (`/confirm-password?next=...`): halaman utilitas
  terautentikasi yang memverifikasi ulang kata sandi saat ini (dibatasi 5
  percobaan per menit) dan menandai konfirmasi kata sandi terbaru untuk aksi
  sensitif.
- **Notifikasi** (`/notifications`): dijelaskan di atas; menandai dibaca
  bercakupan aktor dan `CONFLICT_STATE` dikembalikan bila notifikasi tidak
  dalam status `SENT` saat ditandai dibaca.

## Alur portal karier publik {#recruiter-wf-careers}

Recruiter dapat memeriksa portal publik untuk memastikan lowongan terbit
terlihat. Baseline hasil seed memiliki nol lowongan terbit, sehingga portal
menampilkan status kosong.

1. Buka `/careers/TCN` (atau `/careers/STC` / `/careers/TCL`). Kode tenant
   persis dan peka huruf besar-kecil; jalur huruf kecil seperti `/careers/tcn`
   merender halaman tidak ditemukan.
2. Daftar hanya menampilkan lowongan `OPEN` yang diurutkan berdasarkan tanggal
   terbit, dengan tautan **Lihat detail**. Sesi recruiter tetap melihat tata
   letak publik dengan tombol **Area kandidat**.
3. Membuka `/careers/TCN/jobs/{vacancyId}` menampilkan bidang yang diterbitkan.
   Dengan sesi recruiter kartu lamaran menampilkan **Masuk untuk melamar** dan
   **Area kandidat** alih-alih form lamaran, karena tipe akun sesi adalah
   `RECRUITER`, bukan `CANDIDATE`.
4. Membuka `/careers/TCN/me/profile` menampilkan pemberitahuan khusus kandidat
   _Akun kandidat diperlukan_ / _Candidate account required_ untuk sesi
   recruiter.
5. Untuk menguji alur kandidat, gunakan akun `CANDIDATE` yang dibuat melalui
   `POST /api/v1/public/{tenantCode}/candidate/register`; Recruiter tidak dapat
   melamar, menanggapi penawaran, atau mengubah profil kandidat.
