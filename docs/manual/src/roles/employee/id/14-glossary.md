# Glosarium Karyawan {#employee-glossary}

Istilah khusus untuk peran Karyawan. Kosakata bersama ada di
[glosarium bersama](#glossary).

::: glossary
Koreksi absensi :: Permintaan untuk memperbaiki punch yang hilang atau salah. Jenisnya `MISSING_IN`, `MISSING_OUT`, dan `WRONG_TIME`; harus dalam jendela koreksi 7 hari; koreksi yang disetujui membuat event absensi terkoreksi dan menghitung ulang hari.
Foto absensi :: Gambar JPEG/PNG yang dilampirkan pada check-in atau check-out saat `ATTENDANCE.photo_required` true. Disimpan sebagai dokumen bertipe `ATTENDANCE_PHOTO` dan diaudit `DOCUMENT_UPLOADED`.
Kode cadangan :: Salah satu dari sepuluh kode 10 karakter sekali pakai yang ditampilkan saat autentikasi dua faktor diaktifkan di `/settings/security`; gunakan di `/two-factor` bila autentikator tidak tersedia.
Check-in / check-out :: Dua event absensi seluler yang dicatat oleh `/me/attendance` melalui `POST /api/v1/attendance/check-in` dan `/check-out`, masing-masing memerlukan `Idempotency-Key` dan, menurut konfigurasi seed, foto.
Jendela koreksi :: Jumlah hari setelah tanggal kerja saat koreksi absensi dapat diajukan (`ATTENDANCE.correction_window_days`, seed 7).
Status hari :: Keadaan terhitung suatu hari absensi: `PRESENT`, `LATE`, `ABSENT`, `LEAVE`, `HOLIDAY`, `EXCEPTION`, atau `PENDING`.
Rencana pengembangan :: Rencana pertumbuhan Anda sendiri dengan aksi item, jenis, dan target date. Dimulai `DRAFT`, dikirim ke workflow `DEVELOPMENT_PLAN`, menjadi `ACTIVE` saat disetujui, dan ditutup melalui `COMPLETED` ke `CLOSED`.
Geofence :: Lintang/bujur situs dengan radius dalam meter. Punch WFO diterima bila jaraknya dari situs dalam `radiusM + accuracyM` (situs seed `STC HQ`, radius 150 m).
Lampiran cuti :: Bukti pendukung opsional atau wajib untuk permintaan cuti (PDF, PNG, JPEG, DOCX, XLSX, atau TXT, ≤ 10 MB). Untuk `SICK` wajib bila hari terhitung lebih dari 2 (`attachmentRequiredOverDays`).
Saldo cuti :: Hak dan pemakaian Anda untuk suatu jenis cuti pada tahun periode. Annual Leave ditegakkan kuotanya (12 di seed); Sick Leave dan Unpaid Leave tanpa kuota tahunan dan menampilkan hak 0.
Kunci idempotensi :: `client_request_id` / `Idempotency-Key` yang dikirim bersama permintaan punch, cuti, lampiran, dan koreksi agar percobaan ulang memutar ulang hasil tersimpan alih-alih menduplikasi catatan.
Bidang tersamar :: Bidang pribadi yang disembunyikan dari peran Karyawan dan ditampilkan sebagai `••••`: NIK, NPWP, nomor BPJS Kesehatan, nomor BPJS Ketenagakerjaan, nama bank, nomor rekening bank, dan pemilik rekening bank.
Punch hilang :: Hari absensi dengan tepat satu dari check-in atau check-out. Job harian `attendance.missingPunch` membuat pengecualian `OPEN` dan memberi tahu Anda serta manajer utama dengan `attendance.correction_required`.
Cakupan OWN :: Cakupan akses bawaan untuk HRIS-ROLE-008; setiap kueri dan pemeriksaan detail dibatasi pada catatan karyawan yang tertaut ke email Anda yang masuk.
Bidang layanan mandiri :: Bidang pribadi yang dapat disunting Karyawan di `/me/profile`, dikendalikan oleh `EMPLOYMENT.self_service_fields` (seed: phone, address, emergencyContact, education; photo hanya-baca). Bidang lain mengembalikan `FIELD_RESTRICTED`.
Autentikasi dua faktor (2FA) :: Perlindungan TOTP yang dikelola Better Auth di `/settings/security` (kode 6 digit, periode 30 detik, 10 kode cadangan). Saat aktif, proses masuk menantang di `/two-factor`.
Kuota WFH :: Jumlah tanggal kerja berbeda per bulan yang boleh Anda punch dengan mode kerja `WFH` (`ATTENDANCE.wfh_monthly_quota_days`, seed 4). Melebihi mengembalikan `WFH_QUOTA_EXCEEDED`.
:::
