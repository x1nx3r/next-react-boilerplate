# Glosarium Auditor {#auditor-glossary}

Istilah khusus peran Auditor. Definisi bersama seperti cakupan akses, alur
approval, audit event, akun demo, job ekspor, locale, token izin dan tenant ada
di [glosarium bersama](#glossary).

::: glossary
Log audit :: Layar read-only `/admin/audit` yang mendaftar audit event tenant append-only, mendukung filter aktor/aksi/entitas/tanggal dan membuka snapshot tiap event.
Laporan audit events :: Key laporan `audit.events` yang menyajikan audit event terfilter sebagai ekspor CSV atau HTML dengan kunci payload sensitif diredaksi.
Artefak ekspor :: File CSV atau HTML yang dihasilkan `ReportExportJob` selesai dan diunduh lewat token bertanda tangan berumur pendek.
Job ekspor :: Baris `ReportExportJob` berstatus `QUEUED`, `RUNNING`, `DONE`, `FAILED` atau `EXPIRED` di `/exports`.
Retensi ekspor :: Jumlah jam artefak ekspor tetap dapat diunduh; bawaan seed 24 jam.
Token unduhan bertanda tangan :: URL HMAC dari `createExportDownloadTokenAction`, berlaku 5 menit dan terikat satu job ekspor serta pengguna.
Masking :: Penyembunyian field berdasarkan grup izin; kolom dapat dihilangkan dari laporan atau sel menjadi `••••`.
Grup field :: Grup masking: `IDENTITY`, `CONTACT`, `FAMILY_EMERGENCY_EDUCATION`, `ADMINISTRATIVE`, `STATUTORY`, `BANK`, `PAYROLL` atau `ASSESSMENT`.
Field statutori :: NIK, NPWP, nomor BPJS Kesehatan dan BPJS Ketenagakerjaan; butuh `hris.statutory.view` dan bermasker bagi Auditor.
Field bank :: Nama bank, nomor rekening dan pemilik rekening; butuh `hris.statutory.view` dan bermasker bagi Auditor.
Field gaji :: Bruto, neto, potongan, gaji pokok dan nominal varians; butuh `hris.salary.view` dan bermasker bagi Auditor.
Redaksi :: Penggantian kunci snapshot sensitif menjadi `[REDACTED]` pada payload dan ekspor audit.
Laporan sensitif :: Laporan dengan definisi `sensitive: true` atau `exportPermission: "hris.export"`; ekspor butuh `hris.report.export` dan `hris.export`.
Tampilan tersimpan :: Kombinasi filter bernama pada laporan; tampilan privat milik pemilik dan tampilan bersama mengevaluasi cakupan penonton.
Katalog laporan :: Katalog 13 entri dalam grup Orang, Kehadiran & cuti, Penggajian, Rekrutmen, Kinerja, Identitas dan Audit.
Key laporan :: Pengenal stabil seperti `employee.directory` atau `audit.events` untuk `/reports/<key>` dan permintaan ekspor.
Kunci idempotensi :: Request id klien yang dikirim pada mutasi ekspor dan tampilan agar retry tidak menggandakan pekerjaan.
Request ID :: Pengenal dari server pada error dan detail audit untuk penelusuran.
Cakupan TENANT :: Cakupan bawaan Auditor untuk membaca lintas perusahaan dalam tenant STC saja.
Kode peran :: Pengenal sistem peran; Auditor adalah `HRIS-ROLE-011`.
Karyawan seed :: Pengguna demo Auditor terhubung ke karyawan `STC-00011` dan dapat membaca identitas, kontak dan administratif sendiri tanpa masker.
Direktori bermasker :: Tampilan `/people` tempat sel identitas, kontak dan administratif rekan tampil `••••`.
Tampilan cetak slip gaji :: Halaman `/payslips/[id]` untuk mencetak slip dengan total bermasker bagi Auditor.
Permintaan koreksi :: Koreksi kehadiran sendiri dari `/me/attendance/corrections` atau `/attendance/corrections`; persetujuan milik Admin Kehadiran atau manajer.
Tinjauan akses :: Laporan `identity.access_review` berisi pengguna, peran, cakupan, tanda kedaluwarsa dan tanggal kedaluwarsa.
:::

Istilah di atas melengkapi definisi bersama. Perintah, rute, token izin dan
kode error ditulis dalam format `code` agar cocok dengan aplikasi dan API.
