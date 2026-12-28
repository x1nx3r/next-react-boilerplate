# Sekilas peran Manajer Perekrutan {#hiring-manager-overview}

**Manajer Perekrutan** adalah peran pemilik lowongan di STC HRIS. Peran ini
memegang peran sistem `HRIS-ROLE-006` (_Hiring Manager_, dijelaskan di
registry sebagai _assigned requisitions_) dengan cakupan akses bawaan
`ASSIGNED`. Peran membaca lowongan yang ditugaskan kepadanya, mengikuti
kandidat melalui pipeline, mengirim kartu penilaian wawancara, membaca
penawaran dengan bidang gaji disamarkan, dan menjalankan laporan yang
diizinkan oleh izinnya. Panduan ini mendokumentasikan setiap layar, aksi,
izin, dan batas yang dapat dijangkau peran tersebut pada versi dasar `W9.0`.

## Siapa peran ini {#hiring-manager-who}

Manajer Perekrutan adalah pemilik bisnis dari satu atau lebih lowongan yang
sedang dibuka. Pada demo hasil seed peran ini memegang **4 token izin** dari
100 token di `src/lib/identity/permission-registry.ts`:
`hris.hiring.vacancy.read`, `hris.hiring.candidate.read`,
`hris.hiring.scorecard.submit`, dan `hris.report.view`. Ketika Recruiter atau
Admin HR mengisi bidang **Manajer perekrutan** pada lowongan dengan karyawan
yang tertaut ke akun ini, lowongan beserta pipeline, lamaran, wawancara, dan
penawarannya menjadi terlihat bagi Manajer Perekrutan. Operasi perekrutan yang
mengubah lowongan, menjadwalkan wawancara, menerbitkan penawaran, atau
mengonversi kandidat tetap berada pada peran perekrutan dan HR.
::: callout {type="note" title="Ditugaskan, bukan seluruh perusahaan"}
Cakupan data bawaan peran adalah `ASSIGNED`. Pada kueri perekrutan, tidak
adanya token pengelolaan perekrutan menempatkan aktor pada cakupan yang hanya
ditugaskan: lowongan terlihat hanya bila `hiringManagerEmployeeId`-nya sama
dengan data karyawan yang tertaut ke pengguna masuk (`STC-00006` untuk akun
demo). Memegang `hris.hiring.vacancy.read` saja tidak menampilkan apa pun
sampai sebuah lowongan ditugaskan.
:::

## Fakta peran sekilas {#hiring-manager-facts}

::: table {#tbl-hm-facts caption="Fakta peran Manajer Perekrutan"}

| Fakta                      | Nilai                                                                |
| -------------------------- | -------------------------------------------------------------------- |
| ID peran                   | `hiring-manager` (slice panduan W9.6)                                |
| Kode peran                 | `HRIS-ROLE-006` — Hiring Manager                                     |
| Deskripsi peran            | assigned requisitions                                                |
| Tipe akun                  | `HIRING_MANAGER`                                                     |
| Akun demo                  | `hiring.manager@example.com` / kata sandi `password`                 |
| Nama tampilan demo         | Hiring Manager                                                       |
| Jabatan demo               | Hiring Manager                                                       |
| Karyawan tertaut           | `STC-00006` (Hiring Manager, tertaut lewat email pribadi)            |
| Cakupan akses bawaan peran | `ASSIGNED`                                                           |
| Baris cakupan akses seed   | `COMPANY` pada perusahaan `STC`, berlaku 1 Januari 2024, tanpa akhir |
| Token izin                 | 4 dari 100 token terdaftar                                           |
| Versi dasar                | `W9.0`                                                               |

:::

## Akun demo dan cakupan {#hiring-manager-demo}

Masuk dengan `hiring.manager@example.com` dan kata sandi `password`. Setelah
berhasil, aplikasi membuka `/dashboard`. Karena peran tidak memegang
`hris.identity.user.read`, dasbor menampilkan tampilan cadangan pribadi: kartu
profil dengan nama tampilan, email, lencana peran `Hiring Manager`, dan
lencana status `Aktif`, jabatan `Hiring Manager`, nilai telepon kosong (`—`),
tiga kartu statistik (Peran `Hiring Manager`, Status `Aktif`, Keamanan
`Nonaktif`), serta tombol pintas ke Profil, Kata sandi, dan Keamanan. Sidebar
hanya menampilkan grup yang dapat dijangkau peran (Beranda, Pekerjaan,
Rekrutmen, Laporan) dan menu akun menautkan ke empat halaman pengaturan.
Registry peran menyatakan `ASSIGNED` sebagai cakupan bawaan, sementara seed
juga menulis baris cakupan akses `COMPANY` yang berlaku untuk akun demo.
Kedua fakta tersebut diselaraskan oleh resolver cakupan perekrutan, yang
memperlakukan peran ini sebagai hanya-ditugaskan untuk data perekrutan karena
tidak ada token pengelolaan perekrutan yang dipegang. Kueri laporan yang
mengandalkan baris cakupan akses (seperti jumlah karyawan dan distribusi
rating kinerja) tetap menyelesaikan cakupan perusahaan hasil seed. Tabel di
bawah mencatat bagaimana setiap permukaan menyelesaikan cakupan untuk
`hiring.manager@example.com`.
::: table {#tbl-hm-scope caption="Cara cakupan perekrutan dan laporan diselesaikan untuk hiring.manager@example.com"}

| Dimensi                   | Penyelesaian                                                                                                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant asal               | `STC` (perusahaan `STC`)                                                                                                                                              |
| Karyawan tertaut          | `STC-00006` — dicocokkan melalui `persons.personal_email = hiring.manager@example.com`                                                                                |
| Cakupan daftar rekrutmen  | Hanya ditugaskan: lowongan dengan `hiringManagerEmployeeId = STC-00006`; tanpa token pengelolaan perekrutan, baris cakupan perusahaan tidak memperluas daftar         |
| Detail lowongan           | Membuka ID lowongan lain atau lowongan di luar kumpulan yang ditugaskan mengalihkan ke `/403` (`FORBIDDEN_SCOPE`)                                                     |
| Kandidat dan lamaran      | Terlihat hanya melalui lamaran pada lowongan yang terlihat; ID kandidat lain mengalihkan ke `/403`                                                                    |
| Perpindahan tahap         | Diizinkan pada lamaran berstatus berjalan bila aktor adalah manajer perekrutan vakansi tersebut, meski tanpa `hris.hiring.application.manage`                         |
| Kartu penilaian wawancara | Diizinkan dengan `hris.hiring.scorecard.submit` bila aktor adalah pewawancara yang ditugaskan pada wawancara atau manajer perekrutan vakansi                          |
| Penawaran                 | Daftar dan detail hanya-baca yang disaring ke lowongan yang terlihat; `offeredSalary` dan bidang `salary` penawaran disamarkan tanpa `hris.salary.view`               |
| Laporan                   | Katalog dan detail memerlukan `hris.report.view` serta izin laporan; laporan rekrutmen disaring ke lowongan yang ditugaskan, laporan karyawan/kinerja memakai cakupan |
| Notifikasi dan pengaturan | Pribadi untuk sesi yang masuk; tidak ada token izin tambahan                                                                                                          |
| Layanan mandiri kehadiran | Dijaga sesi; aksi absen dan koreksi menyelesaikan data karyawan tertaut (`STC-00006`) dan tidak memerlukan token izin                                                 |

:::
::: callout {type="warning" title="Baseline hasil seed tidak memiliki data perekrutan"}
`prisma/seed.ts` membuat izin, peran, pengguna demo, karyawan, data
organisasi, kehadiran, cuti, penggajian, konfigurasi, definisi alur kerja,
dokumen, dan templat notifikasi, tetapi tidak membuat lowongan, kandidat,
lamaran, wawancara, penawaran, atau templat penawaran. Pada baseline hasil
seed, Manajer Perekrutan melihat status kosong yang terdokumentasi di setiap
daftar perekrutan, `0 baris` pada laporan perekrutan, dan tidak ada notifikasi.
Recruiter atau Admin HR membuat lowongan dari `/hiring/vacancies` dan
menugaskan `STC-00006` sebagai manajer perekrutannya untuk mengisi layar ini.
:::

## Yang dapat dilakukan Manajer Perekrutan {#hiring-manager-can}

Peran ini menggabungkan akses baca ke lowongan yang ditugaskan dengan dua
partisipasi operasional: memindahkan tahap pada lowongan yang ditugaskan dan
mengirim kartu penilaian wawancara. Tabel ini mengelompokkan kemampuannya;
bab [Halaman, navigasi, dan aksi yang dapat dijangkau](#hiring-manager-pages)
mencantumkan setiap rute, aksi, dan token izin, sedangkan bab
[Referensi layar](#hiring-manager-screens) mendokumentasikan setiap bidang dan
status.
::: table {#tbl-hm-capabilities caption="Area kemampuan Manajer Perekrutan"}

| Area                      | Yang dilakukan peran                                                                                                                                                       | Permukaan utama                                 |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Lowongan yang ditugaskan  | Membaca lowongan yang ditugaskan, bidang ringkasan, deskripsi, persyaratan, tahap pipeline, dan aturan kartu penilaian                                                     | `/hiring/vacancies`, `/hiring/vacancies/[id]`   |
| Pelacakan pipeline        | Melihat papan tahap untuk lowongan yang ditugaskan dan memajukan lamaran berjalan atau memindahkannya ke status final                                                      | `/hiring/pipeline`                              |
| Peninjauan kandidat       | Menelusuri kandidat dan lamaran lowongan yang ditugaskan; membuka profil kandidat dan riwayat tahap                                                                        | `/hiring/candidates`, `/hiring/candidates/[id]` |
| Umpan balik wawancara     | Mengirim satu kartu penilaian per wawancara sebagai pewawancara atau manajer perekrutan; mengirim ulang sebagai versi baru                                                 | `/hiring/interviews`, dialog Kartu penilaian    |
| Visibilitas penawaran     | Membaca penawaran lowongan yang ditugaskan, status dan tanggal penawaran; gaji disamarkan; membaca templat penawaran                                                       | `/hiring/offers`                                |
| Laporan dan tampilan      | Membuka empat laporan dalam cakupan, menerapkan filter yang didukung, menyimpan, mengubah, dan menghapus tampilan pribadi                                                  | `/reports`, `/reports/[key]`                    |
| Notifikasi                | Membaca notifikasi sendiri, menyaring belum dibaca, menandai satu atau semua notifikasi sudah dibaca                                                                       | `/notifications`                                |
| Layanan mandiri           | Memperbarui profil sendiri, mengubah kata sandi, memilih tampilan dan bahasa, mengaktifkan atau menonaktifkan 2FA                                                          | `/settings/*`                                   |
| Layanan mandiri kehadiran | Melakukan check-in dan check-out dari kartu absen serta mengajukan koreksi kehadiran sendiri; riwayat kehadiran dan kuota cuti tetap tersembunyi tanpa izin kehadiran/cuti | `/me/attendance`, `/me/attendance/corrections`  |
| Dasbor                    | Melihat kartu profil pribadi, status akun, status keamanan, dan pintasan pengaturan                                                                                        | `/dashboard`                                    |

:::

## Yang tidak dapat dilakukan Manajer Perekrutan {#hiring-manager-cannot}

Izin tetap menegakkan setiap invariant untuk peran ini. Aksi berikut
disembunyikan atau ditolak meskipun layar dapat dijangkau; server memeriksa
ulang setiap aturan di dekat data.
::: table {#tbl-hm-cannot caption="Aksi yang tidak dapat dilakukan Manajer Perekrutan"}

| Tidak dapat melakukan                                                                                            | Alasan atau kode kesalahan                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Membuat, mengubah, menerbitkan, menahan, menutup, atau mengarsipkan lowongan                                     | Memerlukan `hris.hiring.vacancy.edit`; kontrol Lowongan baru dan Ubah tidak dirender                                                                                                             |
| Mengatur pipeline, kartu penilaian, sumber, atau portal karier                                                   | Memerlukan `hris.hiring.config.manage` atau `hris.hiring.vacancy.edit`                                                                                                                           |
| Menjadwalkan, memperbarui, atau membatalkan wawancara                                                            | Memerlukan `hris.hiring.application.manage`; tidak ada tombol Jadwalkan wawancara atau kelola baris                                                                                              |
| Memindahkan lamaran di luar lowongan yang ditugaskan                                                             | `FORBIDDEN_SCOPE` dari `moveApplicationStage`                                                                                                                                                    |
| Membuat, mengirim, menyetujui, atau mengedaluwarsakan penawaran; membuat atau mengubah templat                   | Memerlukan `hris.hiring.offer.manage` (dipegang Recruiter `HRIS-ROLE-005` dan Platform Admin `HRIS-ROLE-001`); hanya daftar hanya-baca dan kartu templat yang tampil; tidak ada aksi persetujuan |
| Mengonversi kandidat yang diterima menjadi karyawan                                                              | Memerlukan `hris.hiring.convert`; kontrol Konversi tidak dirender                                                                                                                                |
| Meminta ekspor atau mengunduh artefak ekspor                                                                     | Memerlukan `hris.report.export`; tombol Ekspor dinonaktifkan dan `/exports` mengalihkan ke `/403`                                                                                                |
| Membuka `/exports` untuk tujuan apa pun                                                                          | Halaman memerlukan `hris.report.export` atau `hris.audit.read` selain `hris.report.view`                                                                                                         |
| Membaca gaji yang ditawarkan atau bidang gaji penawaran                                                          | `hris.salary.view` tidak dipegang; gaji ditawarkan tampil `••••` (`Disembunyikan karena peran Anda tidak dapat melihat bidang ini`)                                                              |
| Membaca nilai Rating pada distribusi rating                                                                      | `hris.performance.cycle.read` tidak dipegang; kolom `rating` disamarkan (`Rating`)                                                                                                               |
| Membuka layar admin, karyawan, penggajian, kinerja, persetujuan, atau `/me/profile`, `/me/leave`, `/me/payslips` | Token izin halaman tidak ada; guard mengalihkan ke `/403` (halaman kehadiran sendiri tetap dapat dijangkau lewat sesi)                                                                           |
| Mengelola pengguna, peran, cakupan akses, atau menyamar                                                          | Token identitas dan audit tidak dipegang                                                                                                                                                         |
| Memakai portal karier kandidat sebagai kandidat                                                                  | Endpoint lamaran/profil portal memerlukan sesi kandidat, bukan pengguna HRIS internal                                                                                                            |
| Menyetujui cuti, koreksi kehadiran, rencana, atau proses penggajian                                              | Tidak ada token izin persetujuan; item navigasi Persetujuan disembunyikan                                                                                                                        |

:::

## Token izin {#hiring-manager-tokens}

Peran memegang tepat empat token. Bab
[Matriks izin](#hiring-manager-permissions) memetakan setiap token ke layar
dan aksi yang dijaganya, dan bab
[Indeks izin dan aksi](#hiring-manager-permission-index) menyediakan pencarian
balik.
::: table {#tbl-hm-tokens caption="Token izin yang diberikan kepada Manajer Perekrutan"}

| Token                          | Label registry                   | Yang dijaga                                                                             |
| ------------------------------ | -------------------------------- | --------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`     | read vacancies and pipeline      | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, daftar templat       |
| `hris.hiring.candidate.read`   | read candidates and applications | `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers` |
| `hris.hiring.scorecard.submit` | submit interview scorecards      | Tombol Kartu penilaian dan `submitScorecardAction` (dengan cek pewawancara/manajer)     |
| `hris.report.view`             | view reports in scope            | `/reports`, `/reports/[key]`, tampilan tersimpan, dan guard halaman `/exports`          |

:::

## Cakupan, tenant, dan batas {#hiring-manager-scope}

Setiap perintah perekrutan terikat tenant dan gagal tertutup. Akun demo berada
di tenant `STC`; lowongan, kandidat, lamaran, wawancara, atau penawaran milik
tenant lain ditolak dengan `TENANT_SCOPE_VIOLATION` (dirender sebagai
pengalihan `/403` oleh pembantu halaman). Data di tenant yang sama tetapi di
luar lowongan yang ditugaskan ditolak dengan `FORBIDDEN_SCOPE`. Guard halaman
mengalihkan ke `/403`; server action dan penangan API mengembalikan kesalahan
berkode seperti `FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`, atau
`UNAUTHORIZED`.
[Daftar terlarang dan di luar cakupan](#hiring-manager-boundaries) menjabarkan
rute dan area yang tidak boleh dijangkau peran ini, sedangkan bab
[Penanganan masalah Manajer Perekrutan](#hiring-manager-troubleshooting)
menjelaskan pesan yang akan Anda temui.
::: callout {type="tip" title="Menyembunyikan tombol bukan guard"}
Tombol yang tidak ada hanya mencerminkan pemeriksaan izin di UI. Setiap
halaman, server action, dan rute API memeriksa ulang token dan cakupan data di
server, jadi URL yang diketik atau permintaan yang dibuat tetap gagal dengan
`/403` atau kesalahan berkode.
:::

## Sebelum memulai {#hiring-manager-before-start}

1. Baca [Cara menggunakan panduan ini](#how-to-use), [Masuk ke aplikasi](#login),
   dan [Navigasi dan model izin](#navigation-and-permissions).
2. Masuk sebagai `hiring.manager@example.com` dengan kata sandi `password` dan
   pastikan sidebar hanya menampilkan Beranda, Pekerjaan, Rekrutmen, dan
   Laporan.
3. Baca [Alur kerja harian](#hiring-manager-workflows) untuk tugas yang
   dilakukan peran ini, dan buka
   [Penanganan masalah Manajer Perekrutan](#hiring-manager-troubleshooting)
   selama mempelajari layar.
4. Gunakan [Referensi layar](#hiring-manager-screens) untuk deskripsi bidang
   demi bidang dan [Glosarium Manajer Perekrutan](#hiring-manager-glossary)
   untuk istilah domain. [Glosarium](#glossary) bersama mencakup kosakata umum
   semua peran.
