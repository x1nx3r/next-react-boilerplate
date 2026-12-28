# Glosarium peran Manajer {#manager-glossary}

Definisi ini melengkapi [Glosarium](#glossary) bersama dengan istilah khusus peran Manajer dan layarnya.

::: glossary
Bawahan langsung :: Karyawan dengan penugasan pelaporan PRIMARY aktif yang manajernya adalah data karyawan manajer yang masuk. Manajer hasil seed memiliki satu bawahan langsung, `STC-00008` Software Engineer.
Penugasan pelaporan :: Tautan bertanggal antara karyawan dan manajer. Penugasan `PRIMARY` menyelesaikan manajer resmi; hanya penugasan yang jendela efektifnya mencakup waktu saat ini yang dihitung.
Cakupan DIRECT_REPORTS :: Cakupan data bawaan `HRIS-ROLE-007`. Cakupan ini hanya meluas ke karyawan yang manajer laporan PRIMARY aktifnya adalah data karyawan aktor; tidak pernah mencakup aktor, laporan sekunder, departemen, atau seluruh perusahaan.
Data karyawan manajer :: Baris karyawan yang tertaut ke email pengguna yang masuk di dalam tenant. Untuk akun demo, yaitu `STC-00007` Engineering Manager, yang dipakai layar layanan mandiri.
Kolom disamarkan :: Kolom yang tidak dapat dibaca peran. Kolom tampil sebagai `••••` dan disebut dalam peringatan yang mencantumkan kolom tersamarkan untuk peran.
Peringatan kolom disamarkan :: Banner baca-saja pada profil atau laporan yang menyebut kolom tersembunyi, misalnya **Beberapa kolom disamarkan untuk peran Anda: …** pada profil bawahan langsung.
Tugas persetujuan :: Langkah alur kerja tertunda yang ditugaskan ke pengguna. Manajer hanya melihat tugas yang ditugaskan kepadanya; tugas pemberi lain ditolak dengan `FORBIDDEN_SCOPE`.
Tingkat cuti :: Satu langkah dalam alur kerja `LEAVE_REQUEST`. Definisi hasil seed memiliki langkah `manager` lalu `hrd`, dengan persetujuan diri dinonaktifkan.
Koreksi kehadiran :: Permintaan untuk memperbaiki check-in hilang, check-out hilang, atau waktu absensi salah. Manajer dapat mengajukan koreksi sendiri dan memutuskan koreksi bawahan langsung yang ditugaskan dengan `hris.attendance.correction.approve`.
Jendela koreksi :: Usia tanggal koreksi yang diizinkan. Konfigurasi tenant hasil seed menetapkan `correction_window_days` 7 dan menolak tanggal masa depan.
Geofence :: Radius lintang/bujur di sekitar lokasi kerja yang dipakai memvalidasi absensi. Lokasi terisi di-seed dengan radius 150 m; lokasi STC HQ berada di Karawang dengan zona waktu Asia/Jakarta.
Kuota kerja dari rumah :: Tunjangan WFH bulanan yang diatur `wfh_enabled` dan `wfh_monthly_quota_days` (seed: aktif, 4 hari).
Siklus terbit :: Siklus kinerja yang terlihat oleh manajer dan karyawan. Hanya siklus terbit yang tampil di Kinerja saya dan Tinjauan tim; baseline seed tidak memilikinya.
Bobot sasaran :: Bobot persentase sasaran kinerja. Bobot untuk satu konfigurasi harus berjumlah 100 atau simpan mengembalikan `WEIGHT_CONFIG_INVALID`.
Penilaian atasan :: Tinjauan berskor manajer atas bawahan langsung dalam siklus kinerja, dikirim selama jendela `IN_PROGRESS` dan diaudit sebagai `MANAGER_ASSESSMENT_SUBMITTED`.
Peninjau sejawat :: Karyawan yang ditugaskan memberi tinjauan 360 untuk subjek dalam siklus dengan `enable360`. Manajer dapat menetapkan peninjau saat siklus aktif.
Kesenjangan kompetensi :: Level yang diharapkan dikurangi level saat ini untuk kompetensi yang dipetakan ke posisi. Data tidak lengkap ditandai alih-alih menghasilkan kesenjangan karangan.
Rencana pengembangan :: Kumpulan tindakan pertumbuhan dengan tanggal target, siklus dan kompetensi opsional, milik diri sendiri atau bawahan langsung. Draf rencana bergerak melalui ubah, ajukan, persetujuan, dan tutup.
Kesiapan karier :: Tampilan kesiapan promosi deskriptif (`Siap`, `Belum siap`, `Data tidak cukup`) yang dihitung dari rating, masa jabatan, dan rencana terbuka; tidak pernah memicu promosi.
Tampilan tersimpan :: Kombinasi filter bernama pada laporan. Manajer dapat menyimpan tampilan pribadi, menerapkan tampilan dibagikan, dan mengubah atau menghapus tampilan miliknya.
Ekspor di luar cakupan :: Job ekspor dan unduhan memerlukan `hris.report.export` (dan `hris.export` untuk laporan sensitif) ditambah guard halaman Ekspor; Manajer menerima `/403` dan kontrol Ekspor nonaktif.

:::

Kembali ke [glosarium bersama](#glossary) untuk istilah lintas peran seperti cakupan akses, peristiwa audit, token izin, tenant, dan locale.
