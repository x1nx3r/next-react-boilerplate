# Glosarium Admin Kehadiran {#attendance-admin-glossary}

Istilah khusus peran Admin Kehadiran. Kosakata bersama ada di
[glosarium bersama](#glossary).

::: glossary

Attendance Admin :: Peran operasional kehadiran `HRIS-ROLE-010` yang didokumentasikan panduan ini.
Work site :: Lokasi perusahaan (`WorkSite`) dengan geofence opsional dan zona waktu yang menentukan batas hari.
Geofence :: Lintang/bujur/radius (meter) di sekitar lokasi kerja; absensi WFO diterima bila jarak ada dalam radius ditambah akurasi GPS.
Site timezone :: Zona IANA yang disimpan pada lokasi kerja (cadangan: zona waktu perusahaan, lalu `Asia/Jakarta`); dipakai untuk batas hari, tanggal lokal, dan tampilan.
Shift :: Definisi jam kerja (`startMinute`, `endMinute`, istirahat, toleransi terlambat) yang dirujuk jadwal.
Crosses midnight :: Penanda shift bahwa jam selesai berada pada hari lokal berikutnya; absensi dini hari milik tanggal kerja sebelumnya.
Work schedule :: Penetapan shift dan hari kerja (ISO 1–7) berlaku tanggal untuk satu karyawan; periode aktif tidak boleh tumpang tindih.
Work day :: Hari kerja ISO (1=Senin … 7=Minggu) pada jadwal atau konfigurasi `EMPLOYMENT.working_week`.
Attendance event :: Absensi `CLOCK_IN` atau `CLOCK_OUT` dengan sumber, mode kerja, koordinat, hasil geofence, dan status ternormalisasi.
Work mode :: `WFO` (di kantor, geofence wajib) atau `WFH` (dari rumah, digerbang konfigurasi dengan kuota hari bulanan).
Geofence result :: Hasil tersimpan pemeriksaan absensi: `INSIDE`, `OUTSIDE` atau `NOT_APPLICABLE`.
Attendance day :: Baris harian terhitung (`AttendanceDay`) dari event, jadwal/shift, cuti disetujui, libur, dan hari kerja.
Day status :: Salah satu dari `PRESENT`, `LATE`, `ABSENT`, `LEAVE`, `HOLIDAY`, `EXCEPTION`, `PENDING`.
Recompute priority :: Urutan evaluasi yang menentukan status hari: cuti disetujui menang pertama, lalu libur/hari bukan kerja, lalu pengecualian tanpa jadwal, lalu hasil terlambat, tidak hadir, dan hadir.
Attendance exception :: Rekaman `OPEN`/`PENDING`/`APPROVED`/`REJECTED`/`CANCELLED` untuk check-in atau check-out hilang pada hari terjadwal.
Missing-punch job :: Job harian (`attendance.missingPunch`) yang membuat pengecualian satu sisi setelah akhir shift dan memberi tahu karyawan serta manajer utama.
Attendance correction :: Permintaan perbaikan (`MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`) untuk tanggal kerja dengan waktu usulan dan alasan.
Correction window :: `ATTENDANCE.correction_window_days` (bawaan 7) yang membatasi seberapa mundur tanggal kerja koreksi.
Bulk admin correction :: Batch hingga 200 baris koreksi yang diterapkan admin dengan `correction.admin`, mendukung uji coba, dengan savepoint per baris.
Correction workflow :: Alur kerja `ATTENDANCE_CORRECTION` hasil seed dengan langkah manajer dan langkah HRD.
Self-approval :: Keputusan oleh pengaju atas koreksinya sendiri; ditolak dengan `SELF_APPROVAL_FORBIDDEN`.
Field masking :: Menyembunyikan kolom karyawan sensitif (`••••`) saat pelaku tidak memiliki visibilitas diri/HR/manajer atau token statutori/gaji.
Sensitive report export :: Ekspor laporan yang juga memerlukan `hris.export`; peran ini tidak memilikinya.
Saved view :: Kombinasi filter bernama untuk laporan, pribadi secara bawaan; membagikan memerlukan `hris.report.catalog.manage`.
Export job :: Ekspor CSV/HTML asinkron yang dilacak di `/exports` dengan status dan kedaluwarsa.
Idempotency key :: Kunci pemanggil (`Idempotency-Key` atau `client_request_id`) yang memutar ulang respons tersimpan dan menolak payload yang bertentangan.

:::
