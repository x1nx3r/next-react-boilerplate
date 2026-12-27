# Glosarium Petugas Payroll {#payroll-officer-glossary}

Istilah khusus untuk peran Petugas Payroll. Istilah bersama ada di
[Glosarium](#glossary) bersama.

::: glossary
Periode penggajian :: Jendela penggajian bulanan untuk satu perusahaan (`periodMonth` `YYYY-MM`) dengan tanggal cut-off, zona waktu, dan status `OPEN` atau `CLOSED`. Penutupan mengambil snapshot populasi dan mengunci periode.
Snapshot populasi :: Daftar karyawan imutabel yang diklasifikasikan untuk periode atau proses dengan kelayakan `ELIGIBLE`, `EXCLUDED`, `JOINER`, atau `RESIGNER`, ditulis saat periode ditutup atau proses dibuat.
Kelayakan :: Klasifikasi satu kepegawaian terhadap jendela periode: `ELIGIBLE`, `JOINER` (mulai di dalam periode), `RESIGNER` (berakhir di dalam periode), atau `EXCLUDED` (preboarding/arsip, mulai setelah cut-off, atau berakhir sebelum awal periode).
Proses penggajian :: Unit perhitungan dari draf sampai dibayar untuk satu periode dan perusahaan, membawa jenis proses (`REGULAR` atau `SPECIAL`), status, versi, jumlah karyawan, dan total.
Status proses :: Salah satu `DRAFT`, `CALCULATING`, `REVIEW`, `VERIFIED`, `APPROVED`, `FINALIZED`, `PAID`; transisi mengikuti rantai siklus tetap.
Proses reguler :: Proses yang memerlukan periode DITUTUP dan memakai seluruh snapshot populasi periode; jenis proses default di dialog Buat proses.
Proses khusus :: Proses yang memerlukan alasan, dapat dibuat di luar periode tertutup, dan dapat menargetkan subset karyawan melalui API (`employeeIds`).
Item penggajian :: Satu baris komponen terhitung per karyawan (misalnya `BASIC`, `ALLOWANCE_TRANSPORT`, `DEDUCTION_PPH21`, `EMPLOYER_BPJS_KES`) dengan nominal, jenis, flag prorata, trace JSON, dan status (`CALCULATED` atau `FROZEN`).
Varians :: Perbandingan item proses saat ini dengan proses FINAL sebelumnya untuk perusahaan yang sama; baris membawa saat ini, sebelumnya, selisih, persentase selisih, dan status ditandai terhadap ambang (default 10%).
Nilai bulanan :: Nilai kompensasi yang dibulanan per karyawan untuk periode proses, dengan tanggal berlaku, metode pembulanan (`MONTHLY`, `ANNUAL_DIV_12`, `ANNUAL`), rincian komponen, dan total.
Persetujuan keuangan :: Persetujuan terpisah pada status APPROVED yang dicatat dengan `hris.payroll.finance.signoff` oleh aktor selain pemverifikasi, penyetuju, dan pemfinal; diperlukan sebelum finalisasi.
Pemisahan tugas :: Aturan bahwa verifikasi, persetujuan, persetujuan keuangan, dan finalisasi pada satu proses harus dilakukan aktor berbeda dan pemohon proses tidak dapat menyetujui atau memfinalkan (`SELF_APPROVAL_FORBIDDEN`).
Slip gaji :: Hasil karyawan yang dibuat saat finalisasi dengan nomor `PS-YYYYMM-NNNNN`, bruto, baris potongan, bersih, status `GENERATED` lalu `ISSUED` (dan `PAID` setelah pembayaran), serta dokumen HTML yang dihasilkan.
Nomor slip gaji :: Urutan yang dialokasikan per tenant dan periode, berformat `PS-YYYYMM-00001`, `PS-YYYYMM-00002`, dan seterusnya.
Penyesuaian pasca-final :: Koreksi `EARNING` atau `DEDUCTION` yang dibuat setelah proses FINAL atau DIBAYAR; disimpan sebagai `PENDING_APPROVAL`, disetujui melalui alur kerja `PAYROLL_ADJUSTMENT`, lalu `APPLIED` atau `REJECTED`.
Alur kerja PAYROLL_ADJUSTMENT :: Alur kerja persetujuan hasil seed untuk penyesuaian dengan langkah berurutan `payroll_owner` (`HRIS-ROLE-004`) lalu `finance` (`HRIS-ROLE-009`) dan `allowSelfApproval: false`.
Tampilan tersimpan :: Kombinasi filter bernama yang disimpan per laporan dan aktor; peran ini dapat membuat, mengubah, dan menghapus tampilan pribadinya sendiri.
Ekspor sensitif :: Ekspor laporan yang memerlukan `hris.export` selain `hris.report.export`; Ringkasan gaji, Varians gaji, dan Distribusi rating kinerja bersifat sensitif.
Pekerjaan ekspor :: `ReportExportJob` dalam antrean berstatus `QUEUED`, `RUNNING`, `DONE` (ditampilkan Siap), `FAILED`, atau `EXPIRED` yang menghasilkan artefak CSV atau HTML yang dapat diunduh lewat tautan bertanda tangan 300 detik.
Slip gaji cetak :: Halaman ramah cetak `/payslips/[id]` yang menampilkan perusahaan, karyawan, periode, bruto, baris potongan, dan bersih dengan aksi Cetak peramban.

:::
