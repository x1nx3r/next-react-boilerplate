# Alur kerja harian {#hiring-manager-workflows}

Manajer Perekrutan bekerja dengan lowongan yang ditugaskan pada data karyawan
`STC-00006`. Tugas hariannya banyak membaca: berorientasi dari dasbor,
meninjau lowongan yang ditugaskan, mengikuti kandidat, memindahkan lamaran
sepanjang pipeline yang disetujui, mengirim kartu penilaian wawancara,
memantau penawaran, menjalankan laporan, serta menjaga pengaturan pribadi dan
notifikasi tetap rapi. Bab ini menelusuri setiap tugas dengan label, aturan,
dan kode kesalahan yang tepat. Semua gambar memakai harness tangkapan layar
jam beku pada basis data demo hasil seed; bila seed tidak memiliki data
perekrutan, layar menampilkan status kosong yang terdokumentasi.

## Masuk dan berorientasi {#hiring-manager-wf-start}

1. Buka `/login` dan masuk dengan `hiring.manager@example.com` serta kata
   sandi `password`. Bab bersama [Masuk ke aplikasi](#login) membahas prompt
   dua faktor, keamanan sesi, dan reset kata sandi.
2. Setelah berhasil, aplikasi membuka `/dashboard`. Karena peran tidak
   memegang `hris.identity.user.read`, halaman merender tampilan cadangan
   pribadi, bukan dasbor pengelolaan pengguna.
3. Baca header halaman `Dasbor` dan deskripsi `Ringkasan tim dan akses Anda.`
   Tombol Profil di kanan atas membuka `/settings/profile`.
4. Gunakan grup sidebar Beranda (`Dasbor`), Pekerjaan (`Notifikasi`),
   Rekrutmen (`Lowongan`, `Pipeline`, `Kandidat`, `Wawancara`, `Penawaran`),
   dan Laporan (`Laporan`). Menu akun di kiri bawah menampilkan inisial avatar
   `HM`, nama tampilan `Hiring Manager`, label peran `Hiring Manager`, serta
   tautan Profil, Kata sandi, Tampilan, Keamanan, dan Keluar.
5. Bilah atas memuat jejak navigasi, lonceng notifikasi (menaut ke
   `/notifications` dengan lencana jumlah belum dibaca), pengalih bahasa
   (`English` / `Bahasa Indonesia`), dan tombol tema terang/gelap. Mengganti
   bahasa menyimpan cookie `locale` dan merender ulang halaman.

::: figure {#fig-hm-wf-dashboard src="assets/id/desktop/dashboard.webp" alt="Dasbor Manajer Perekrutan menampilkan grup sidebar Beranda, Pekerjaan, Rekrutmen dan Laporan, kartu profil cadangan pribadi serta kartu statistik Peran, Status, dan Keamanan" caption="Dasbor dengan profil cadangan pribadi, kartu statistik, dan pintasan pengaturan"}

:::

::: callout {type="note" title="Dasbor adalah tampilan cadangan pribadi"}
Tiga kartu statistik menampilkan Peran `Hiring Manager`, Status `Aktif`, dan
Keamanan `Nonaktif` (dari status autentikasi dua faktor akun). Kartu profil
menampilkan jabatan `Hiring Manager` dan nilai telepon kosong `—`. Tombol
pintasnya adalah Profil, Kata sandi, dan Keamanan. Tidak ada total pengguna,
grafik, atau tabel pengguna terbaru yang dirender untuk peran ini.

:::

## Meninjau lowongan yang ditugaskan {#hiring-manager-wf-vacancies}

1. Buka **Rekrutmen → Lowongan** (`/hiring/vacancies`). Header halaman
   berbunyi `Lowongan` dengan deskripsi `Kelola lowongan, konfigurasi
pipeline, dan publikasi.`
2. Gunakan chip status untuk menyaring: `Semua status`, `Draf`, `Dibuka`,
   `Ditahan`, `Ditutup`, `Diarsipkan`. Chip aktif bergaris tepi dan pilihan
   dibawa pada parameter kueri `status`. Gunakan kotak pencarian `Cari
berdasarkan judul atau deskripsi` (`q`) dan tombol `Cari` untuk menyaring
   judul atau deskripsi. Kursor halaman yang tidak valid menampilkan `Kursor
halaman tidak valid sehingga halaman pertama ditampilkan.`
3. Pada baseline hasil seed daftar menampilkan status kosong `Belum ada
lowongan` / `Buat lowongan, atur pipeline dan kartu penilaian, lalu
terbitkan ke portal karier.` Tombol `Lowongan baru` tidak dirender karena
   peran tidak memegang `hris.hiring.vacancy.edit`.
4. Ketika Recruiter atau Admin HR menugaskan `STC-00006` sebagai manajer
   perekrutan, baris lowongan muncul dengan kolom `Judul`, `Perusahaan`,
   `Jumlah formasi`, `Status`, `Diterbitkan`, dan `Aksi`. Setiap baris
   menautkan judul ke `/hiring/vacancies/[id]` dan menyediakan `Lihat detail`;
   dialog `Ubah` disembunyikan untuk peran ini. Paginasi memakai `Sebelumnya`,
   nomor halaman saat ini, dan `Berikutnya` dengan ukuran halaman 20 baris.
5. Buka lowongan untuk melihat halaman detail. Judulnya adalah judul lowongan
   dan deskripsinya `{company} · {status}`. Tombol `Kembali ke lowongan`
   kembali ke daftar. Kartu ringkasan menampilkan Status, Perusahaan, Posisi,
   Unit organisasi, Jenis hubungan kerja, Jumlah formasi, Manajer perekrutan,
   dan Diterbitkan. Dua kartu menampilkan Deskripsi dan Persyaratan (atau
   `Tidak ada persyaratan.`). Kartu Konfigurasi pipeline mencantumkan Urutan,
   Kunci, Label, Izinkan lewati, dan Final (`Aktif`/`Nonaktif`) serta
   menyediakan `Buka papan pipeline` yang membuka
   `/hiring/pipeline?vacancyId=...`. Kartu Konfigurasi kartu penilaian
   mencantumkan Kunci, Label, Bobot, dan Skor maksimum, atau `Belum ada
kriteria kartu penilaian.`
6. Halaman detail hanya-baca untuk peran ini: kontrol `Ubah`, `Terbitkan`,
   `Tahan`, `Tutup`, dan `Arsipkan` tidak dirender. Meminta lowongan di luar
   cakupan yang ditugaskan mengalihkan ke `/403`; ID yang tidak dikenal
   merender halaman tidak ditemukan.

::: figure {#fig-hm-wf-vacancies src="assets/id/desktop/vacancies.webp" alt="Halaman Lowongan dengan chip filter status Semua status sampai Diarsipkan, kolom pencarian, dan panel Belum ada lowongan tanpa tombol Lowongan baru" caption="Daftar lowongan pada baseline hasil seed dengan filter status dan status kosong"}

:::

## Meninjau kandidat dan lamaran {#hiring-manager-wf-candidates}

1. Buka **Rekrutmen → Kandidat** (`/hiring/candidates`). Header berbunyi
   `Kandidat` dengan deskripsi `Telusuri profil kandidat dan lamaran dalam
cakupan perekrutan Anda.`
2. Saring daftar dengan lima kontrol: `Lowongan` (`Semua lowongan` atau judul
   lowongan yang ditugaskan), `Tahap` (`Semua tahap`, `APPLIED`, `SCREENING`,
   `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`), `Sumber`
   (`Semua sumber` atau sumber yang dikonfigurasi), serta bidang tanggal
   `Dari` dan `Sampai`. Tekan `Terapkan filter` untuk memuat ulang halaman
   dengan parameter kueri atau `Atur ulang` untuk menghapusnya. Kursor tidak
   valid menampilkan pesan kursor yang sama seperti daftar lowongan.
3. Pada baseline hasil seed tabel diganti status kosong `Tidak ada kandidat` /
   `Kandidat muncul di sini setelah melamar ke lowongan yang diterbitkan.`
4. Bila ada data, setiap baris menampilkan `Nama` (tautan ke profil kandidat),
   `Email`, `Telepon` (`—` bila kosong), `Lamaran` (judul lowongan, lencana
   tahap, dan lencana status setiap lamaran), `Sumber`, `Melamar`, dan `Aksi`
   (`Lihat profil`). Setiap halaman memuat hingga 20 kandidat dan memakai
   `Sebelumnya`/`Berikutnya`.
5. Buka profil kandidat di `/hiring/candidates/[id]`. Header menampilkan nama
   kandidat dan `Profil kandidat untuk {email}.` dengan tombol `Kembali ke
kandidat`.
6. Kartu `Profil kandidat` menampilkan Email, Telepon, Status (`Aktif` atau
   `Diarsipkan`), dan Dibuat, dilanjutkan `Bidang profil` (entri kunci/nilai
   dari profil kandidat yang dipakai ulang) bila ada. Kartu `Lamaran`
   mencantumkan setiap lamaran dalam cakupan: judul lowongan menaut ke detail
   lowongan, diikuti label tahap, cap waktu melamar, sumber, serta lencana
   tahap/status. `Riwayat tahap` mencantumkan setiap perpindahan sebagai
   `Dipindahkan dari {from} ke {to}` dengan lencana status hasil, alasan bila
   ada, dan cap waktu; tanpa riwayat ditampilkan `Belum ada perubahan tahap.`
   Tanpa lamaran yang terlihat ditampilkan `Tidak ada lamaran dalam cakupan` /
   `Kandidat ini tidak memiliki lamaran yang terlihat oleh peran Anda.`
7. Tombol `Pindahkan` membuka dialog pindah tahap hanya bila pengguna yang
   masuk adalah manajer perekrutan vakansi tersebut, lamaran berstatus
   `Berjalan`, dan lowongan memiliki tahap pipeline. Tombol `Konversi menjadi
karyawan` tidak pernah dirender karena `hris.hiring.convert` tidak
   dipegang. ID kandidat lain di luar cakupan yang ditugaskan mengalihkan ke
   `/403`; ID yang tidak dikenal merender halaman tidak ditemukan.

::: figure {#fig-hm-wf-candidates src="assets/id/desktop/candidates.webp" alt="Halaman Kandidat dengan filter Lowongan, Tahap, Sumber, Dari dan Sampai, tombol Terapkan filter dan Atur ulang, serta panel Tidak ada kandidat" caption="Daftar kandidat dengan filter lowongan, tahap, sumber, dan tanggal"}

:::

## Memindahkan lamaran melalui pipeline {#hiring-manager-wf-pipeline}

1. Buka **Rekrutmen → Pipeline** (`/hiring/pipeline`). Header berbunyi `Papan
pipeline` dengan deskripsi `Lacak lamaran per tahap untuk setiap lowongan
dan majukan tahapnya.` serta tombol `Semua lowongan`. Bila tidak ada
   lowongan yang terlihat, halaman menampilkan `Belum ada lowongan` / `Buat
lowongan terlebih dahulu, lalu lacak lamarannya di sini.` dengan tombol
   `Ke halaman lowongan`.
2. Bila ada lowongan yang ditugaskan, pilih di pemilih `Lowongan` (label
   `Lowongan`, placeholder `Pilih lowongan`). Kartu di bawahnya menampilkan
   judul lowongan dan ringkasan `{status} · {total} lamaran ({inProgress}
berjalan, {hired} diterima, {rejected} ditolak, {withdrawn} dibatalkan)`.
3. Papan merender satu kolom per tahap pipeline dengan label tahap dan lencana
   jumlah. Tahap kosong menampilkan `Tidak ada lamaran pada tahap ini.`
   Setiap kartu lamaran menampilkan nama kandidat (menaut ke profil bila
   `hris.hiring.candidate.read` dipegang), lencana status lamaran, sumber, cap
   waktu melamar, dan bila aktor adalah manajer perekrutan yang ditugaskan
   serta lamaran berstatus `Berjalan`, tombol `Pindahkan`.
4. Pada dialog `Pindahkan lamaran`, deskripsinya `Pindahkan {candidate} dari
{stage} ke tahap lain.` Pemilih `Tahap tujuan` hanya menawarkan tahap
   setelah tahap saat ini, ditambah `Ditolak` dan `Dibatalkan`. Bidang
   `Alasan (wajib)` diperlukan bila tujuan bersifat final (`HIRED` atau tahap
   bertanda final) atau bila tujuan `Ditolak` atau `Dibatalkan`. Tekan
   `Pindahkan lamaran` untuk mengirim. Setelah berhasil, toast menampilkan
   `Tahap lamaran diperbarui.`
5. Perpindahan divalidasi oleh `evaluateStageMove` di server sebelum lamaran
   diperbarui. Aturannya dicatat di bawah.

::: table {#tbl-hm-wf-stage-rules caption="Aturan perpindahan tahap yang ditegakkan untuk Manajer Perekrutan yang ditugaskan"}

| Aturan                | Perilaku                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Otorisasi aktor       | `hris.hiring.application.manage` ATAU manajer perekrutan vakansi yang ditugaskan; `resolveHiringScope` tidak boleh seluruh perusahaan                |
| Lamaran final         | Lamaran yang sudah `HIRED`, `REJECTED`, atau `WITHDRAWN` tidak dapat berpindah (`STAGE_TRANSITION_INVALID`, `application_terminal`)                  |
| Status tujuan         | `REJECTED` atau `WITHDRAWN` mempertahankan tahap saat ini dan menetapkan status final; alasan wajib (`STAGE_TRANSITION_INVALID`, `reason: required`) |
| Target tahap pipeline | Target harus ada di pipeline lowongan; perpindahan harus maju (`backward_transition` ditolak)                                                        |
| Melewati tahap        | Diizinkan hanya bila tahap tujuan mengaktifkan `allowSkip`; selain itu `STAGE_TRANSITION_INVALID` (`skip_not_allowed`)                               |
| Mencapai tahap final  | Memerlukan alasan dan penawaran `ACCEPTED`; selain itu `STAGE_TRANSITION_INVALID` (`accepted_offer_required`)                                        |
| Efek samping diterima | Menetapkan status `HIRED`, memasukkan event `candidate.hired`, dan memberi tahu pengguna portal kandidat dengan label tahap publik                   |
| Konkurensi            | Pembaruan dijaga oleh tahap dan status saat ini; penulisan basi mengembalikan `CONFLICT_STATE` (`stale_stage`)                                       |
| Audit                 | Menulis `APPLICATION_STAGE_CHANGED` dengan tahap/status sebelum-sesudah dan alasan yang disunting                                                    |
| Notifikasi kandidat   | Mengirim `application.stage_changed` di aplikasi ke pengguna kandidat aktif yang tertaut, memakai label tahap publik                                 |

:::

::: callout {type="warning" title="Jangan melewati penawaran yang diterima"}
Bahkan manajer perekrutan yang ditugaskan tidak dapat memindahkan lamaran ke
`HIRED` tanpa penawaran `ACCEPTED` pada lamaran itu. Server memeriksa status
penawaran di dalam transaksi (`accepted_offer_required`). Bila perpindahan
gagal, dialog menampilkan kode kesalahan terjemahan dan lamaran tetap di tahap
saat ini.

:::

::: figure {#fig-hm-wf-pipeline src="assets/id/desktop/pipeline.webp" alt="Halaman Papan pipeline pada baseline hasil seed menampilkan panel Belum ada lowongan dan tombol Ke halaman lowongan" caption="Status kosong papan pipeline dengan aksi Ke halaman lowongan"}

:::

## Berpartisipasi dalam wawancara dan mengirim kartu penilaian {#hiring-manager-wf-interviews}

1. Buka **Rekrutmen → Wawancara** (`/hiring/interviews`). Halaman berbunyi
   `Wawancara` dengan deskripsi `Jadwalkan wawancara, isi kartu penilaian,
dan lacak hasilnya.` Tombol `Jadwalkan wawancara` tidak dirender karena
   penjadwalan memerlukan `hris.hiring.application.manage`. Saring dengan
   `Semua wawancara`, `Akan datang`, `Dijadwalkan`, `Selesai`, `Tidak hadir`,
   `Dibatalkan`.
2. Kolom tabel adalah `Kandidat`, `Lowongan`, `Dijadwalkan`, `Durasi`, `Mode`
   (`Daring`/`Tatap muka`), `Pewawancara`, `Status`, dan `Aksi`. Tanpa data
   halaman menampilkan `Tidak ada wawancara` / `Jadwalkan wawancara dari
lamaran yang aktif.` Baris wawancara `Dijadwalkan` tidak menampilkan
   tombol `Perbarui` atau `Batalkan` untuk peran ini.
3. Penjadwalan, penjadwalan ulang, dan pembatalan berada pada pengguna
   Recruiter/Admin HR dengan `hris.hiring.application.manage`. Server
   memerlukan `scheduledAt` di masa depan, pewawancara karyawan aktif, dan
   mengembalikan peringatan lunak konflik pewawancara; server mengaudit
   `INTERVIEW_SCHEDULED`, `INTERVIEW_UPDATED`, atau `INTERVIEW_CANCELLED` dan
   memberi tahu kandidat lewat email serta pewawancara di aplikasi memakai
   templat `interview.scheduled`, `interview.rescheduled`, dan
   `interview.cancelled`. Pekerjaan pengingat memberi tahu wawancara yang
   dimulai dalam 24 jam.
4. Tombol `Kartu penilaian` muncul pada setiap baris yang statusnya bukan
   `Dibatalkan` atau `Tidak hadir`, karena peran memegang
   `hris.hiring.scorecard.submit`. Backend tetap memverifikasi bahwa pengguna
   yang masuk adalah pewawancara yang ditugaskan pada wawancara atau manajer
   perekrutan vakansi, dan bahwa aktor memiliki data karyawan tertaut.
5. Deskripsi dialog `Kirim kartu penilaian` berbunyi `Nilai setiap kriteria
untuk {candidate}. Skor mentah tidak pernah ditampilkan kepada kandidat.`
   Setiap kriteria dari konfigurasi kartu penilaian lowongan menampilkan
   labelnya dan petunjuk `Bobot {weight} · maks {maxScore}`, bidang angka
   `Skor` (0 sampai skor maksimum), dan textarea `Komentar`. Pilih
   `Rekomendasi` (`Terima`, `Tolak`, `Tahan`) dan tambahkan `Catatan` bila
   perlu. Tekan `Kirim kartu penilaian`. Bila lowongan tidak memiliki
   kriteria, dialog menampilkan `Lowongan ini belum memiliki kriteria kartu
penilaian.` dan pengiriman dinonaktifkan.
6. Validasi kartu penilaian: setiap kriteria harus ada dengan skor terhingga
   antara `0` dan `maxScore` (`validation.scoreRange`, server
   `SCORECARD_INCOMPLETE`); rekomendasi wajib; komentar dibatasi 2000 karakter
   dan catatan 5000. Satu kartu penilaian ada per wawancara dan pewawancara;
   mengirim ulang menggantinya sebagai versi baru. Aksi auditnya
   `SCORECARD_SUBMITTED` atau `SCORECARD_RESUBMITTED`. Keberhasilan
   menampilkan toast `Kartu penilaian dikirim.` Wawancara dibatalkan atau
   tidak hadir mengembalikan `CONFLICT_STATE` (`interview_not_evaluable`).

::: figure {#fig-hm-wf-interviews src="assets/id/desktop/interviews.webp" alt="Halaman Wawancara dengan chip filter status Semua wawancara sampai Dibatalkan dan panel Tidak ada wawancara, tanpa tombol Jadwalkan wawancara" caption="Daftar wawancara dengan filter status dan tanpa kontrol penjadwalan"}

:::

## Penawaran dan tinjauan penawaran (hanya-baca) {#hiring-manager-wf-offers}

1. Buka **Rekrutmen → Penawaran** (`/hiring/offers`). Halaman dapat
   dijangkau karena peran memegang `hris.hiring.candidate.read`, yang
   memenuhi guard halaman bersama `hris.hiring.offer.manage`. Header berbunyi
   `Penawaran` dengan deskripsi `Buat, tinjau, dan kirim surat penawaran
kepada kandidat.` Tombol `Penawaran baru` tidak dirender.
2. Saring dengan `Semua status`, `Draf`, `Siap dikirim`, `Terkirim`,
   `Diterima`, `Ditolak`, `Kedaluwarsa`. Bila ada penawaran yang gajinya
   disamarkan, halaman menampilkan `Gaji yang ditawarkan disamarkan karena
peran Anda tidak dapat melihat bidang gaji.`
3. Kolom tabel adalah `Kandidat` (menaut ke profil kandidat), `Lowongan`,
   `Status`, `Gaji ditawarkan`, `Tanggal mulai`, `Tanggal kedaluwarsa`,
   `Kanal` (`Email`, `Portal`, `WhatsApp`), dan `Terkirim`. Gaji tersamar
   dirender sebagai `••••` dengan tooltip aksesibel `Disembunyikan karena
peran Anda tidak dapat melihat bidang ini`. Aksi `Kirim penawaran`
   disembunyikan; `Aksi` tetap kosong.
4. Kartu `Templat penawaran` dapat dibaca karena peran memegang
   `hris.hiring.vacancy.read`: kartu mencantumkan `Nama`, `Aktif`
   (`Aktif`/`Nonaktif`), dan `Diperbarui`, atau `Belum ada templat penawaran.`
   pada baseline hasil seed. Kontrol `Templat baru` dan `Ubah` tidak dirender.
5. Untuk peran ini `/hiring/offers` adalah tinjauan hanya-baca: Manajer
   Perekrutan dapat membaca penawaran lowongan yang ditugaskan dan kartu
   templat penawaran (bidang gaji disamarkan), tetapi tidak dapat menyetujui,
   membuat, mengirim, mengubah, atau mengedaluwarsakan penawaran. Sumber produk
   tidak memiliki alur kerja persetujuan penawaran, tugas persetujuan, atau
   aksi setujui/tolak pada halaman penawaran, dan peran tidak memegang
   `hris.hiring.offer.manage`. Menurut `src/lib/identity/permission-registry.ts`,
   `hris.hiring.offer.manage` diberikan kepada Recruiter (`HRIS-ROLE-005`) dan
   Platform Admin (`HRIS-ROLE-001`); pengguna tersebut menangani `DRAFT →
READY_TO_SEND → SENT`, kandidat menerima atau menolak melalui portal karier
   publik (`ACCEPTED`/`DECLINED`), dan pekerjaan kedaluwarsa terjadwal
   memindahkan penawaran terkirim yang basi ke `EXPIRED`. Manajer Perekrutan
   melacak status dan tanggal hasilnya di halaman ini serta mengandalkan
   pemeriksaan penawaran diterima sebelum memindahkan lamaran ke `HIRED`
   (lihat [Memindahkan lamaran melalui pipeline](#hiring-manager-wf-pipeline)).

::: callout {type="warning" title="Tidak ada kontrol persetujuan atau pengelolaan penawaran untuk Manajer Perekrutan"}
Jangan mengharapkan tombol Setujui, Tolak, `Penawaran baru`, atau `Kirim
penawaran` di `/hiring/offers`. Tidak ada alur kerja atau aksi persetujuan
penawaran di produk, Manajer Perekrutan tidak memegang
`hris.hiring.offer.manage`, dan mencoba `POST /api/v1/hiring/offers` atau
`/send` mengembalikan `FORBIDDEN_SCOPE`. Penawaran dikelola pengguna yang
memegang `hris.hiring.offer.manage` — peran Recruiter (`HRIS-ROLE-005`) dan
Platform Admin (`HRIS-ROLE-001`) pada registry hasil seed. Bila proses bisnis
memerlukan masukan Manajer Perekrutan sebelum penawaran dikirim, keputusan itu
tidak dimodelkan di build ini; lamaran tidak dapat mencapai `HIRED` sampai
kandidat menerima penawaran yang diterbitkan.

:::

::: figure {#fig-hm-wf-offers src="assets/id/desktop/offers.webp" alt="Halaman Penawaran dengan chip filter status, panel Tidak ada penawaran dan kartu Templat penawaran hanya-baca bertuliskan Belum ada templat penawaran" caption="Daftar penawaran dengan kartu templat penawaran hanya-baca"}

:::

## Menjalankan laporan dan mengelola tampilan tersimpan {#hiring-manager-wf-reports}

1. Buka **Laporan → Laporan** (`/reports`). Katalog mengelompokkan empat
   laporan dalam cakupan per modul: **Karyawan** — `Jumlah karyawan`
   (`employee.headcount`, 9 filter); **Perekrutan** — `Pipeline rekrutmen`
   (`hiring.pipeline`, 10 filter) dan `Kandidat rekrutmen` (`hiring.candidates`,
   11 filter); **Kinerja** — `Distribusi rating kinerja`
   (`performance.rating_distribution`, 4 filter). Setiap kartu memiliki tombol
   `Buka laporan`.
2. Buka laporan di `/reports/[key]`. Header menampilkan judul laporan dan
   tombol `Kembali ke laporan`, `Simpan tampilan`, dan `Ekspor`. Tombol Ekspor
   nonaktif dan halaman menjelaskan `Anda memerlukan izin untuk meminta
ekspor.` karena peran tidak memegang `hris.report.export`.
3. Kartu `Filter` berbunyi `Hanya filter yang didukung laporan ini yang
dikirim ke kueri.` Bidang filter dirender per definisi laporan (lihat tabel
   di [Referensi layar](#hiring-manager-screen-report-detail)). Tekan
   `Terapkan filter` untuk menjalankan kueri atau `Atur ulang` untuk
   menghapusnya. Baris meta hasil menampilkan `{count} baris` dan `Per {time}`
   dalam zona waktu pelaporan (zona waktu perusahaan hasil seed adalah
   `Asia/Jakarta`; jam beku menampilkan `Per Jan 1, 2026, 7:00 AM`). Bila
   tampilan tersimpan diterapkan, lencana menampilkan `Diterapkan: {name}`
   dan `Hapus tampilan` menghapusnya.
4. Bila laporan memiliki kolom tersamar, peringatan menampilkan `Beberapa field
disamarkan untuk peran Anda` dan `Nilai yang tidak dapat dibaca peran Anda
dihilangkan: Rating` untuk `performance.rating_distribution`. Tabel
   menghilangkan kolom tersebut; kolom `rating` memerlukan
   `hris.performance.cycle.read`, yang tidak dipegang peran ini.
5. `Hiring pipeline` dan `Hiring candidates` hanya mengueri lamaran pada
   lowongan yang ditugaskan. `Employee headcount` dan `Performance rating
distribution` memakai baris cakupan perusahaan hasil seed dan mengembalikan
   data untuk perusahaan `STC` (laporan jumlah karyawan hasil seed memiliki
   satu baris agregat untuk `2026-12`, unit organisasi `ENG` `Engineering`,
   status `ACTIVE`, jenis kepegawaian `FULL_TIME`, jumlah formasi `12`;
   tinjauan kinerja tidak di-seed, sehingga distribusi rating tidak
   menampilkan baris). Tidak ada tangkapan layar yang di-commit untuk
   `employee.headcount`: preload jam beku bersama saat ini membuat rute itu
   mengenai batas kesalahan server (`Date.UTC` tidak tersedia di runtime
   preload), dan panduan tidak mengirim gambar batas kesalahan sebagai
   tangkapan layar. Laporan itu sendiri merender normal seperti dijelaskan;
   lihat [Status Jumlah karyawan dan batasan
   tangkapan](#hiring-manager-screen-report-headcount-error).
6. Tampilan tersimpan: tekan `Simpan tampilan` untuk membuka dialog `Simpan
tampilan` / `Beri nama kombinasi filter ini untuk akses cepat.` Masukkan
   `Nama tampilan` (placeholder `mis. Staf Jakarta aktif`) dan perhatikan
   bahwa `Visibilitas` hanya menawarkan `Pribadi`; dialog menjelaskan
   `Membagikan tampilan memerlukan izin pengelola katalog laporan.` karena
   `hris.report.catalog.manage` tidak dipegang. Tekan `Simpan tampilan`; toast
   menampilkan `Tampilan tersimpan dibuat.` Kartu `Tampilan tersimpan`
   mencantumkan tampilan Anda dengan lencana `Pribadi` dan `Diperbarui
{time}` serta menyediakan `Terapkan`, `Ubah`, dan `Hapus` untuk tampilan
   sendiri. `Ubah` memakai dialog yang sama dengan `Simpan perubahan`; `Hapus`
   membuka `Hapus tampilan tersimpan?` / `Hapus "{name}"? Tindakan ini tidak
dapat dibatalkan.` dengan `Batal` dan `Hapus tampilan`. Nama duplikat
   mengembalikan `REPORT_VIEW_CONFLICT` (`Tampilan tersimpan dengan nama ini
sudah ada.`).
7. Bila tidak ada baris yang cocok, laporan menampilkan `Tidak ada baris yang
cocok` / `Sesuaikan filter atau hapus untuk melihat data sesuai cakupan
lagi.` dan, bila filter aktif, tombol `Hapus filter`. Parameter kueri tidak
   valid ditolak sebelum kueri dengan peringatan `Filter tidak diterima` dan
   teks kesalahan berkode (`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`,
   `RANGE_TOO_LARGE`).

::: figure {#fig-hm-wf-report src="assets/id/desktop/report-hiring-candidates.webp" alt="Laporan Kandidat rekrutmen dengan sebelas bidang filter, 0 baris, tombol Ekspor nonaktif dan pesan Anda memerlukan izin untuk meminta ekspor, kartu Tampilan tersimpan serta panel hasil kosong" caption="Laporan Kandidat rekrutmen dengan filter, Ekspor nonaktif, dan hasil kosong"}

:::

## Membaca dan membersihkan notifikasi {#hiring-manager-wf-notifications}

1. Buka **Pekerjaan → Notifikasi** (`/notifications`). Header berbunyi
   `Notifikasi` dengan deskripsi `Pembaruan dan peringatan untuk akun Anda.`
2. Gunakan filter tersegmen `Semua` / `Belum dibaca` dan tombol `Tandai semua
dibaca` (nonaktif saat jumlah belum dibaca nol). Tanpa notifikasi halaman
   menampilkan `Tidak ada notifikasi` / `Semua beres. Peringatan baru akan
muncul di sini.` dan tombol `Kembali ke dasbor`. Tampilan belum dibaca saja
   menampilkan `Tidak ada notifikasi belum dibaca` / `Anda sudah membaca semua
notifikasi.` dan `Tampilkan semua notifikasi`.
3. Setiap baris notifikasi menampilkan subjek (atau `Notifikasi`), lencana
   `Belum dibaca` atau `Sudah dibaca`, isi (atau `Tidak ada isi pesan.`), cap
   waktu terlokalisasi, dan untuk baris belum dibaca, tombol `Tandai dibaca`.
   Toast keberhasilan menampilkan `Notifikasi ditandai sudah dibaca.` atau
   `Semua notifikasi ditandai sudah dibaca.` Paginasi memakai `Sebelumnya`,
   nomor halaman, dan `Berikutnya`.
4. Baseline hasil seed tidak membuat baris notifikasi untuk
   `hiring.manager@example.com`, sehingga halaman dimulai kosong. Setelah
   pengguna menjadi pewawancara yang ditugaskan, `interview.scheduled`,
   `interview.rescheduled`, dan `interview.cancelled` dikirim di aplikasi;
   pekerjaan pengingat mengirim kode templat `interview.reminder`. Event untuk
   kandidat (perubahan tahap, penawaran dikirim) dikirim ke pengguna portal
   kandidat, bukan ke Manajer Perekrutan.

::: figure {#fig-hm-wf-notifications src="assets/id/desktop/notifications.webp" alt="Halaman Notifikasi dengan filter Semua dan Belum dibaca, tombol Tandai semua dibaca nonaktif, serta panel Tidak ada notifikasi dengan Kembali ke dasbor" caption="Halaman Notifikasi dengan filter Semua dan Belum dibaca dan status kosong"}

:::

## Memperbarui pengaturan layanan mandiri {#hiring-manager-wf-settings}

1. Buka menu akun dan pilih **Profil** (`/settings/profile`). Kartu `Profil`
   memiliki bidang `Nama`, `Email`, `Telepon`, dan `Jabatan`. `Nama` harus
   2–120 karakter (`validation.nameLength`), `Email` harus valid
   (`validation.email`), `Telepon` opsional hingga 40 karakter, dan `Jabatan`
   opsional hingga 120. `Simpan profil` menampilkan toast `Profil diperbarui.`
   Mengubah email menandainya belum terverifikasi, mengirim email verifikasi
   bila surat dikonfigurasi, dan menolak alamat yang dipakai akun lain dengan
   `errors.emailInUse` (`Email itu sudah dipakai.`).
2. Pilih **Kata sandi** (`/settings/password`). Bidangnya `Kata sandi saat
ini`, `Kata sandi baru` (8–128 karakter), dan `Konfirmasi kata sandi baru`
   (harus cocok). Formulir memakai `validation.passwordLength` dan
   `validation.passwordMismatch`; `Perbarui kata sandi` memanggil Better Auth
   `changePassword`, mencabut sesi lain, dan menampilkan `Kata sandi
diperbarui.` Kata sandi saat ini yang salah menampilkan `Kata sandi Anda
salah.`
3. Pilih **Tampilan** (`/settings/appearance`). Kontrolnya adalah `Tema`
   (`Terang`, `Gelap`, `Sistem`), `Bahasa` (`English`, `Bahasa Indonesia`),
   dan `Tema warna` (kartu palet hasil generate, dengan `Stripe` terpilih
   secara bawaan dan deskripsi `Pilih palet untuk mode terang dan gelap.
Default-nya adalah palet bergaya Stripe.`). Tema dan tema warna berlaku
   segera; bahasa memanggil aksi `setLocale`, mengatur cookie `locale`, dan
   memuat ulang halaman.
4. Pilih **Keamanan** (`/settings/security`). Kartu `Keamanan` menampilkan
   `Autentikasi dua faktor` dengan lencana `Nonaktif` atau `Aktif` serta
   tombol `Aktifkan 2FA` atau `Nonaktifkan 2FA`. Mengaktifkan meminta
   `Konfirmasi kata sandi Anda.`, lalu menampilkan kode QR (`Pindai kode QR
ini dengan aplikasi autentikator Anda.`), kode cadangan (`Simpan kode
cadangan ini di tempat aman. Setiap kode hanya bisa dipakai sekali.`), dan
   bidang `Kode 6 digit` dengan `Verifikasi kode`. Keberhasilan menampilkan
   `Autentikasi dua faktor aktif.` Menonaktifkan meminta kata sandi dan
   menampilkan `Autentikasi dua faktor nonaktif.` Kata sandi salah
   menampilkan `Kata sandi Anda salah.`; kode tidak valid jatuh ke `Kode itu
tidak valid.`
5. Tidak ada kartu penghapusan akun di `/settings/security` pada build ini;
   kunci terjemahan `Zona bahaya` ada, tetapi halaman hanya merender kartu
   dua faktor.

## Mencatat kehadiran sendiri dan mengajukan koreksi {#hiring-manager-wf-attendance}

Manajer Perekrutan memiliki permukaan layanan mandiri karyawan sendiri di luar grup **Saya** yang tersembunyi: kartu absen di `/me/attendance` dan formulir permintaan koreksi di `/me/attendance/corrections`. Keduanya dijaga sesi dan menyelesaikan data karyawan yang tertaut ke akun yang masuk (`STC-00006`); tidak ada token izin yang diperlukan.

1. Buka `/me/attendance` secara langsung (atau ikuti `Permintaan koreksi` dari kartu absen). Header menampilkan `Kehadiran saya` dan `Lakukan check-in dan check-out, lihat riwayat kehadiran, dan ajukan koreksi.` Kartu `Hari ini` menampilkan tanggal dan zona waktu hari ini, lencana status (`Belum absen`, `Menunggu`, atau status hari seperti `Hadir`), empat nilai (`Check-in`, `Check-out`, `Kerja`, `Terlambat`; `—` dan `0 menit` sebelum absen) serta kontrol: `Mode kerja` (`Di kantor (WFO)` / `Dari rumah (WFH)`), `Foto absensi` bila tenant mewajibkan foto (`ATTENDANCE.photo_required` bernilai `true` pada seed), `Lintang` dan `Bujur` opsional untuk WFO, serta tombol `Check-in` / `Check-out`.
2. Karena peran tidak memegang `hris.attendance.read` dan `hris.leave.read`, bagian `Riwayat kehadiran` dan `Kuota cuti` serta tombol `Cuti saya` tidak dirender; tautan `Permintaan koreksi` selalu tampil. Bila akun tidak memiliki karyawan tertaut, halaman menampilkan `Belum ada data karyawan tertaut` / `Akun Anda belum tertaut ke data karyawan. Hubungi HR untuk menautkannya.` Pada demo hasil seed karyawan tertaut `STC-00006` aktif, sehingga kartu absen dirender.
3. `Check-in` dan `Check-out` memanggil `POST /api/v1/attendance/check-in` dan `POST /api/v1/attendance/check-out` dengan kunci idempotensi. `Check-out` tetap nonaktif sampai ada check-in yang terbuka. Toast sukses berbunyi `Check-in berhasil.` / `Check-out berhasil.`; kegagalan muncul di peringatan formulir dan memakai kode kesalahan kehadiran, misalnya `CAMERA_PERMISSION_REQUIRED` (`Foto kamera wajib untuk absen ini.`), `GEOFENCE_NOT_CONFIGURED`, `OUTSIDE_GEOFENCE`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`, atau `NO_OPEN_CHECK_IN`.
4. Buka `/me/attendance/corrections` (URL langsung atau tombol `Permintaan koreksi`). Header menampilkan `Koreksi kehadiran` / `Ajukan koreksi untuk absensi yang hilang atau salah dan pantau statusnya.` dan tombol `Kembali ke kehadiran saya`. Kartu `Ajukan koreksi` memiliki empat bidang: `Tanggal kerja` (input tanggal), `Jenis koreksi` (`Check-in hilang`, `Check-out hilang`, `Waktu salah`), `Waktu absensi yang diusulkan` (input datetime-local), dan `Alasan` (textarea). Tekan `Ajukan koreksi`; sukses menampilkan toast `Permintaan koreksi telah diajukan.`
5. Validasi memerlukan tanggal kerja valid, jenis koreksi, waktu absensi yang diusulkan, dan alasan maksimal 2000 karakter (`validation.date`, `validation.required`, `validation.maxLength`). Di server tanggal kerja tidak boleh di masa depan (`VALIDATION_FAILED`), tidak boleh lebih lama dari `ATTENDANCE.correction_window_days` (nilai seed 7; `CORRECTION_WINDOW_EXPIRED`), dan hanya satu koreksi PENDING per karyawan, tanggal kerja, dan jenis koreksi yang diizinkan (`CORRECTION_ALREADY_EXISTS`). Pengiriman membuat koreksi PENDING, memulai alur kerja `ATTENDANCE_CORRECTION`, menulis audit `ATTENDANCE_CORRECTION_REQUESTED`, dan menampilkan baris di kartu `Permintaan koreksi saya` (`Tanggal kerja`, `Jenis`, `Status`, `Alasan`; status kosong `Belum ada permintaan koreksi.`). Manajer Perekrutan tidak dapat menyetujui koreksi; `/approvals` mengalihkan ke `/403`.

::: table {#tbl-hm-wf-attendance caption="Aksi dan aturan layanan mandiri kehadiran sendiri"}

| Aksi             | Titik masuk                                                                                            | Gate dan aturan utama                                                                                                                                  | Efek audit atau alur kerja                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Check-in         | Tombol `Check-in`; `POST /api/v1/attendance/check-in`                                                  | Sesi masuk + karyawan aktif sendiri (`resolveOwnEmployee`); kunci idempotensi; aturan foto, geofence, kuota WFH, dan shift berlaku                     | Mencatat event CLOCK_IN dan menghitung ulang hari kehadiran                                                    |
| Check-out        | Tombol `Check-out`; `POST /api/v1/attendance/check-out`                                                | Memerlukan check-in terbuka (`NO_OPEN_CHECK_IN`); kunci idempotensi                                                                                    | Mencatat event CLOCK_OUT dan menghitung ulang hari kehadiran                                                   |
| Ajukan koreksi   | Formulir `/me/attendance/corrections`; `createCorrectionAction`; `POST /api/v1/attendance/corrections` | Karyawan sendiri; tanggal, jenis, waktu usulan, dan alasan valid; tanpa tanggal masa depan; jendela 7 hari; satu koreksi PENDING per tanggal dan jenis | Membuat koreksi PENDING, memulai alur kerja `ATTENDANCE_CORRECTION`, menulis `ATTENDANCE_CORRECTION_REQUESTED` |
| Putuskan koreksi | Tidak dapat dijangkau peran ini                                                                        | Memerlukan izin persetujuan; `/approvals` mengalihkan ke `/403`                                                                                        | Tidak ada                                                                                                      |

:::

## Serah terima lintas modul {#hiring-manager-handoffs}

Manajer Perekrutan adalah salah satu peserta dalam alur perekrutan. Tabel ini
mencatat siapa yang membuat data yang dibaca Manajer Perekrutan dan siapa yang
mengonsumsi hasil partisipasi tulisnya (perubahan tahap, kartu penilaian, dan layanan
mandiri kehadiran sendiri).
::: table {#tbl-hm-wf-handoffs caption="Serah terima alur perekrutan di sekitar Manajer Perekrutan"}

| Langkah                                            | Peran atau aktor pemilik                                   | Permukaan atau perintah                              | Keterlibatan Manajer Perekrutan                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Membuat, mengatur, dan menerbitkan lowongan        | Recruiter atau Admin HR (`vacancy.edit`)                   | `/hiring/vacancies`, `POST /api/v1/hiring/vacancies` | Membaca lowongan yang ditugaskan beserta pipeline/kartu penilaian                                 |
| Menugaskan manajer perekrutan                      | Recruiter atau Admin HR                                    | Bidang formulir lowongan `Manajer perekrutan`        | Penugasan ke `STC-00006` membuat lowongan terlihat                                                |
| Kandidat melamar                                   | Kandidat (portal publik)                                   | `/careers/[tenant]`, endpoint lamaran publik         | Melihat lamaran di Kandidat dan Pipeline                                                          |
| Menyaring dan memindahkan tahap                    | Recruiter/Admin HR atau Manajer Perekrutan yang ditugaskan | `/hiring/pipeline` atau detail kandidat              | Memindahkan tahap pada lowongan yang ditugaskan; tidak dapat mengubah lowongan                    |
| Menjadwalkan, memperbarui, membatalkan wawancara   | Recruiter atau Admin HR (`application.manage`)             | `/hiring/interviews`                                 | Melihat baris dan mengirim kartu penilaian bila ditugaskan                                        |
| Mengirim umpan balik                               | Pewawancara dan Manajer Perekrutan yang ditugaskan         | Dialog Kartu penilaian / `submitScorecardAction`     | Mengirim kartu penilaian; skor mentah tidak pernah ditampilkan ke kandidat                        |
| Membuat, mengirim, dan mengedaluwarsakan penawaran | Recruiter atau Platform Admin (`hris.hiring.offer.manage`) | `/hiring/offers`, aksi penawaran                     | Membaca penawaran tersamar dan templat penawaran; tidak dapat menyetujui atau mengelola penawaran |
| Kandidat merespons penawaran                       | Kandidat (portal publik)                                   | Endpoint respons penawaran publik                    | Melacak status; perpindahan `HIRED` memerlukan penawaran diterima                                 |
| Mengonversi kandidat diterima                      | HRD atau Recruiter (`hiring.convert`)                      | Dialog konversi / API konversi                       | Kontrol Konversi disembunyikan; konversi membuat data karyawan                                    |
| Laporan dan tampilan tersimpan                     | Peran mana pun dengan `report.view`                        | `/reports`, `/reports/[key]`                         | Menjalankan empat laporan; menyimpan tampilan pribadi                                             |
| Audit dan notifikasi                               | Sistem dan peran pemilik                                   | Jejak audit dan `/notifications`                     | Aksi sendiri menulis baris audit; menerima peringatan pewawancara                                 |

:::

## Audit, notifikasi, dan antrean yang ditulis aksi perekrutan {#hiring-manager-wf-audit}

Manajer Perekrutan tidak dapat membuka log audit (`hris.audit.read` tidak
dipegang), tetapi aksi di modul perekrutan tetap menulis baris audit yang
tidak dapat diubah dan memasukkan notifikasi. Tabel mencatat apa yang
dihasilkan agar Manajer Perekrutan dapat meminta auditor atau Admin HR
melacak suatu aksi atau pengiriman.
::: table {#tbl-hm-wf-audit caption="Efek audit dan notifikasi dari perintah perekrutan"}

| Perintah atau aksi                                           | Aksi audit                                                                  | Efek notifikasi atau antrean                                                                      |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Membuat/mengubah lowongan (bukan MP)                         | `VACANCY_CREATED`, `VACANCY_UPDATED`                                        | Tidak ada                                                                                         |
| Menerbitkan/menahan/menutup/mengarsipkan lowongan (bukan MP) | `VACANCY_PUBLISHED`, `VACANCY_HELD`, `VACANCY_CLOSED`, `VACANCY_ARCHIVED`   | Menutup dengan `REJECT` memberi tahu kandidat terdampak dengan `application.stage_changed`        |
| Kandidat melamar (bukan MP)                                  | `APPLICATION_CREATED`                                                       | Tidak ada saat melamar; kandidat melihat lamaran baru di portal                                   |
| Memindahkan tahap lamaran (MP diizinkan)                     | `APPLICATION_STAGE_CHANGED` (sebelum/sesudah, alasan disunting)             | Event `candidate.hired` saat `HIRED`; `application.stage_changed` di aplikasi ke kandidat tertaut |
| Menjadwalkan wawancara (bukan MP)                            | `INTERVIEW_SCHEDULED`                                                       | `interview.scheduled`: email kandidat, di aplikasi untuk pewawancara; peringatan konflik lunak    |
| Memperbarui/membatalkan wawancara (bukan MP)                 | `INTERVIEW_UPDATED`, `INTERVIEW_CANCELLED`                                  | `interview.rescheduled` atau `interview.cancelled`                                                |
| Pekerjaan pengingat (sistem)                                 | Tidak ada                                                                   | `interview.reminder` untuk wawancara terjadwal yang dimulai dalam 24 jam                          |
| Mengirim/mengirim ulang kartu penilaian (MP diizinkan)       | `SCORECARD_SUBMITTED`, `SCORECARD_RESUBMITTED` dengan versi sebelum/sesudah | Tidak ada; skor mentah tidak pernah ditampilkan ke kandidat                                       |
| Membuat/mengirim penawaran (bukan MP)                        | `OFFER_CREATED`, `OFFER_SENT`                                               | `offer.sent`: email kandidat (kanal EMAIL) dan di aplikasi; `offer.expired` saat kedaluwarsa      |
| Mengonversi lamaran (bukan MP)                               | `CANDIDATE_CONVERTED`                                                       | `application.converted` di aplikasi ke pengguna HRD dan Recruiter                                 |

:::

## Daftar periksa harian {#hiring-manager-wf-checklist}

1. Masuk dan pastikan dasbor menampilkan kartu cadangan pribadi serta sidebar
   hanya memiliki empat grup.
2. Periksa lonceng notifikasi dan bersihkan peringatan pewawancara baru di
   `/notifications`.
3. Buka **Lowongan** dan tinjau lowongan baru yang ditugaskan; periksa
   konfigurasi pipeline dan kartu penilaian di setiap halaman detail.
4. Buka **Pipeline** untuk setiap lowongan yang ditugaskan dan pindahkan
   lamaran berjalan yang siap ke tahap berikutnya. Berikan alasan untuk
   perpindahan final dan jangan pernah mencoba `HIRED` sebelum penawaran
   diterima.
5. Buka **Kandidat** untuk membaca profil dan riwayat tahap; saring per
   lowongan atau tahap hanya saat daftar membesar.
6. Buka **Wawancara**, tinjau wawancara akan datang di mana Anda pewawancara
   atau manajer perekrutan vakansi, dan kirim kartu penilaian setelah
   wawancara. Jangan mencari kontrol penjadwalan; minta Recruiter Anda
   mengubahnya.
7. Buka **Penawaran** untuk melacak status dan tanggal penawaran; gaji sengaja
   disamarkan. Ingat tidak ada tombol persetujuan di layar ini.
8. Jalankan **Laporan** untuk kemajuan pipeline dan kandidat; simpan tampilan
   pribadi bila kombinasi filter dipakai ulang. Ekspor tetap nonaktif.
9. Jaga **Profil**, **Kata sandi**, **Tampilan**, dan **Keamanan** tetap
   mutakhir, terutama bahasa dan autentikasi dua faktor.
10. Gunakan `/me/attendance` untuk check-in atau check-out saat bekerja, dan
    `/me/attendance/corrections` untuk meminta perbaikan absensi yang hilang
    atau salah dalam jendela koreksi 7 hari.
