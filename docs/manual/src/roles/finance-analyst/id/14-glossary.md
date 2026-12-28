# Glosarium Analis Keuangan {#finance-analyst-glossary}

Istilah khusus peran Analis Keuangan. Istilah bersama ada di
[glosarium bersama](#glossary); istilah di sini memperjelas bagaimana Analis
Keuangan bertemu istilah tersebut pada build ini.

::: glossary
Proses disetujui :: Proses penggajian berstatus `APPROVED`. Ini satu-satunya status tempat Analis Keuangan dapat mencatat persetujuan keuangan.
Peristiwa audit :: Rekaman append-only dengan aktor, aksi, entitas, snapshot sebelum/sesudah, ID permintaan, alamat IP, dan penanda sensitivitas. Aksi persetujuan keuangan, pembayaran, dan akses slip gaji menulis peristiwa audit dalam cakupan perusahaan yang dapat dibaca peran ini di `/admin/audit` dan laporan Peristiwa audit; `EXPORT_REQUESTED` ditulis dengan `company_id = NULL` dan tidak terlihat oleh kueri audit dalam cakupan perusahaan peran ini.
Cakupan perusahaan :: Cakupan akses `COMPANY` yang terikat ke perusahaan `STC` untuk `finance@example.com`; membatasi penggajian, slip gaji, laporan, ekspor, dan pembacaan audit ke perusahaan tersebut.
Artefak ekspor :: Berkas CSV atau HTML yang dihasilkan `ReportExportJob`. Artefak dapat diunduh hanya saat pekerjaan `DONE` dan belum melewati kedaluwarsa (default 24 jam).
Pekerjaan ekspor :: Baris `ReportExportJob` yang dibuat `requestExportAction` dengan status `QUEUED`, lalu diproses ke `RUNNING`, `DONE`, atau `FAILED`.
Persetujuan keuangan :: Langkah kontrol yang dicatat `financeSignOffAction` pada proses yang disetujui oleh aktor berbeda dari pembuat, pemverifikasi, penyetuju, dan pemfinal proses. Mengisi `financeSignOffAt`/`financeSignOffBy` dan menaikkan versi proses.
Field disamarkan :: Kolom laporan atau nominal slip gaji yang tidak dapat dibaca peran. Untuk Analis Keuangan hanya kolom `Rating` Distribusi rating kinerja yang disamarkan oleh izin (dihapus dari `result.columns` dan dicantumkan di alert penyamaran); nominal gaji terlihat karena peran memegang `hris.salary.view`.
Pembayaran :: Percobaan pembayaran yang dicatat `recordPayoutAction` pada proses final. Percobaan `SUCCEEDED` menandai proses dan slip gaji `PAID`, menyimpan referensi pembayaran, dan mengantrekan `payroll.payment.recorded`.
Token izin :: String `hris.<modul>.<aksi>` yang diperiksa penjaga halaman dan server action. Analis Keuangan memegang 12 dari 100 token.
Tampilan tersimpan pribadi :: Kombinasi filter laporan tersimpan yang hanya terlihat oleh pemiliknya. Analis Keuangan dapat membuat, mengubah, dan menghapus tampilan pribadi tetapi tidak dapat membagikannya.
Versi proses :: Penghitung kunci optimistis pada proses penggajian; persetujuan keuangan dan pembayaran mengirim versi yang diharapkan dan gagal dengan `CONFLICT_STATE` (`stale_version`) bila permintaan lain mengubah proses lebih dulu.
Laporan sensitif :: Definisi laporan yang ditandai `sensitive: true` (atau `exportPermission: "hris.export"`). Mengekspornya memerlukan `hris.export`; Analis Keuangan tidak dapat mengekspor empat laporan sensitif yang terlihat.
Pemisahan tugas :: Aturan yang memblokir satu aktor melakukan langkah penggajian yang bertentangan pada proses yang sama (`SEPARATION_OF_DUTIES_VIOLATION`) atau bertindak atas proses yang dibuatnya (`SELF_APPROVAL_FORBIDDEN`).
Token unduhan bertanda tangan :: Token HMAC berumur pendek (300 detik) yang diterbitkan `createExportDownloadTokenAction` untuk `/api/v1/files/<token>` agar ekspor siap dapat diunduh tanpa cookie sesi.
:::

Lihat juga [Glosarium](#glossary) bersama dan bab
[Pemecahan masalah Analis Keuangan](#finance-analyst-troubleshooting).
