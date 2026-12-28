# Glosarium Manajer Perekrutan {#hiring-manager-glossary}

Istilah khusus untuk peran Manajer Perekrutan dan modul perekrutan.
[Glosarium](#glossary) bersama mendefinisikan kosakata umum semua peran
(cakupan akses, token izin, tenant, peristiwa audit, dan sejenisnya).
::: glossary
Assigned requisition :: Lowongan yang bidang `Manajer perekrutan`-nya menunjuk ke data karyawan yang tertaut ke pengguna yang masuk. Hanya requisition yang ditugaskan yang muncul dalam cakupan perekrutan Manajer Perekrutan.
Hiring Manager (peran) :: Peran sistem STC HRIS `HRIS-ROLE-006` dengan cakupan bawaan `ASSIGNED`, memegang `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.scorecard.submit`, dan `hris.report.view`.
Penugasan manajer perekrutan :: Tautan antara lowongan (`hiringManagerEmployeeId`) dan karyawan. Pada demo hasil seed akun tertaut ke karyawan `STC-00006` melalui `persons.personal_email`.
Cakupan perekrutan hanya-ditugaskan :: Aturan resolver yang dipakai saat aktor tidak memiliki token pengelolaan perekrutan: `visibleVacancyWhere` membatasi lowongan ke `hiringManagerEmployeeId = ID karyawan aktor`.
Lowongan :: Requisition pekerjaan dengan judul, perusahaan, jumlah formasi, deskripsi, persyaratan, konfigurasi pipeline, konfigurasi kartu penilaian, dan status (`DRAFT`, `OPEN`, `ON_HOLD`, `CLOSED`, `ARCHIVED`).
Konfigurasi pipeline :: Daftar tahap berurutan (`key`, `label`, `allowSkip`, `terminal`) yang disimpan pada lowongan. Perpindahan lamaran memvalidasi tujuan terhadap daftar ini.
Tahap :: Langkah dalam pipeline lowongan, misalnya `APPLIED`, `SCREENING`, `INTERVIEW`, `OFFER`, atau `HIRED`. Pipeline bawaan memiliki tujuh tahap.
Perpindahan tahap :: Perubahan `currentStage` dan `status` lamaran yang tervalidasi oleh `moveApplicationStage`; memerlukan `hris.hiring.application.manage` atau manajer perekrutan yang ditugaskan.
Tahap final :: Tahap bertanda `terminal` (dan selalu `HIRED`). Mencapainya memerlukan alasan dan penawaran `ACCEPTED` serta menetapkan status lamaran ke `HIRED`.
Izinkan lewati :: Flag tahap pipeline yang mengizinkan melompati tahap perantara untuk mencapai tahap tersebut. Tanpanya hanya tahap berikutnya yang dapat dicapai.
Status merugikan :: Status lamaran final `REJECTED` dan `WITHDRAWN`, yang mempertahankan tahap saat ini dan memerlukan alasan.
Status lamaran :: `IN_PROGRESS`, `HIRED`, `REJECTED`, atau `WITHDRAWN`. Lamaran final tidak dapat dipindahkan lagi.
Kartu penilaian :: Evaluasi terstruktur satu pewawancara untuk satu wawancara, disimpan per wawancara dan pewawancara dengan versi, rekomendasi (`HIRE`, `NO_HIRE`, `HOLD`), skor kriteria, komentar opsional, dan catatan.
Kriteria kartu penilaian :: Baris yang dikonfigurasi pada lowongan dengan `key`, `label`, `weight`, dan `maxScore`; setiap kriteria harus dinilai agar kartu penilaian lengkap.
Konflik pewawancara :: Peringatan lunak yang dikembalikan bila pewawancara yang ditugaskan sudah memiliki wawancara lain yang tumpang tindih dengan waktu terjadwal. Penjadwalan tetap berhasil dan jumlah peringatan ditampilkan ke penjadwal.
Skor mentah :: Skor angka kriteria yang dimasukkan di dialog kartu penilaian. Skor mentah dan catatan internal tidak pernah ditampilkan kepada kandidat.
Penawaran :: Surat penawaran untuk lamaran pada tahap `OFFER`, dengan status `DRAFT`, `READY_TO_SEND`, `SENT`, `ACCEPTED`, `DECLINED`, atau `EXPIRED`. Status dibuat dan dikirim pengguna dengan `hris.hiring.offer.manage` (Recruiter `HRIS-ROLE-005` dan Platform Admin `HRIS-ROLE-001`) serta dijawab kandidat di portal; Manajer Perekrutan hanya dapat membaca penawaran/templat tersamar dan tidak memiliki aksi persetujuan.
Bidang tersamar :: Nilai yang dilarang dibaca izin aktor. Bidang gaji penawaran disamarkan (`••••`) tanpa `hris.salary.view`; kolom laporan `rating` disamarkan tanpa `hris.performance.cycle.read`.
Templat penawaran :: Isi surat penawaran yang dapat dipakai ulang dengan placeholder, disimpan per tenant. Manajer Perekrutan dapat membaca templat karena `hris.hiring.vacancy.read` tetapi tidak dapat membuat atau mengubahnya.
Tampilan tersimpan :: Kumpulan filter laporan bernama yang disimpan per pengguna dan laporan. Manajer Perekrutan hanya dapat membuat tampilan `Pribadi`; membagikan memerlukan `hris.report.catalog.manage`.
Label tahap publik :: Label yang dilihat kandidat untuk tahap atau status dari `HIRING.public_stage_labels`. Catatan dan skor internal tidak pernah disertakan dalam notifikasi kandidat.
Portal kandidat :: Portal karier publik (`/careers/[tenant]`) dan API sesi kandidat tempat kandidat melamar, memperbarui profil, dan merespons penawaran. Sesi HRIS internal tidak dapat memakai endpoint area kandidat.
Konversi :: Perintah `hris.hiring.convert` yang mengubah lamaran `HIRED` menjadi data `Person` dan `Employee` dengan kode karyawan baru. Manajer Perekrutan tidak dapat menjalankannya.
Tautan karyawan :: Pencocokan email pengguna yang masuk ke `persons.personal_email` yang menyelesaikan `resolveActorEmployeeId`; tanpanya cakupan yang ditugaskan tidak dapat diselesaikan dan kartu penilaian memerlukan data karyawan.
Layanan mandiri kehadiran sendiri :: Halaman khusus sesi `/me/attendance` (kartu absen) dan `/me/attendance/corrections` (formulir permintaan koreksi) yang menyelesaikan data karyawan pengguna yang masuk sendiri (`STC-00006`) tanpa token izin kehadiran; riwayat dan kuota cuti memerlukan `hris.attendance.read` dan `hris.leave.read`.
Kartu absen :: Kartu `Hari ini` di `/me/attendance` yang menampilkan tanggal hari ini, zona waktu, status hari, nilai Check-in/Check-out/Kerja/Terlambat, mode kerja, foto, koordinat opsional, dan tombol Check-in/Check-out.
Check-in / Check-out :: Aksi absen kehadiran sendiri yang memanggil `POST /api/v1/attendance/check-in` atau `check-out`; keduanya memerlukan sesi masuk, karyawan aktif tertaut, dan kunci idempotensi, serta menegakkan aturan foto, geofence, kuota WFH, dan shift.
Koreksi kehadiran :: Permintaan PENDING untuk memperbaiki absensi yang hilang atau salah pada kehadiran sendiri, dibuat oleh `createCorrectionAction` atau `POST /api/v1/attendance/corrections`; memulai alur kerja `ATTENDANCE_CORRECTION` dan menunggu penyetuju yang bukan pemohon.
Jendela koreksi :: Jumlah hari setelah tanggal kerja ketika permintaan koreksi masih diterima, dibaca dari `ATTENDANCE.correction_window_days` (nilai seed 7); tanggal lebih lama gagal dengan `CORRECTION_WINDOW_EXPIRED`.
Geofence :: Batas lokasi yang diperiksa saat absen WFO; konfigurasi yang tidak ada gagal dengan `GEOFENCE_NOT_CONFIGURED` dan absen di luar radius gagal dengan `OUTSIDE_GEOFENCE`.
Kuota WFH :: Jatah bekerja dari rumah bulanan; memilih WFH saat tidak memenuhi syarat atau melebihi kuota gagal dengan `WFH_NOT_ELIGIBLE` atau `WFH_QUOTA_EXCEEDED`.
:::
