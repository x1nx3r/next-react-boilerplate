# Glosarium Admin Tenant {#tenant-admin-glossary}

Istilah khusus untuk peran Admin Tenant. Kosakata bersama ada di
[glosarium bersama](#glossary).

::: glossary
Admin Tenant :: Peran administrator berlingkup tenant `HRIS-ROLE-002` yang didokumentasikan panduan ini.
Tenant :: Batas isolasi komersial dan kebijakan (`STC`, `TCN`, `TCL`); peran ini terikat ke `STC`.
Cakupan TENANT :: Cakupan akses yang menyelesaikan semua perusahaan tenant asal aktor dan tidak pernah melintasi tenant lain.
Tenant asal :: Tenant tempat pengguna bernaung (`STC` untuk `tenant.admin@example.com`).
STC Group :: Batas teratas di atas tenant (`STC-GROUP`) yang memuat `STC`, `TCN`, dan `TCL` pada seed.
Perusahaan :: Pemberi kerja legal di dalam tenant; seed memiliki satu perusahaan per tenant (`STC` untuk peran ini).
Tipe akun :: Klasifikasi akun (`TENANT_ADMIN` untuk peran ini); tipe akun sendiri tidak memberikan izin.
Peran sistem :: Peran bersama dengan `tenantId` null (`HRIS-ROLE-001` … `HRIS-ROLE-011`); baca-saja di UI.
Peran tenant :: Peran milik satu tenant, baik seed `LEAVE_HR_HEAD` maupun peran `CUSTOM_` buatan pengguna.
Peran CUSTOM_ :: Peran lokal tenant yang kodenya diawali `CUSTOM_` ditambah 2–48 huruf besar, angka, atau garis bawah.
LEAVE_HR_HEAD :: Peran tenant `STC` hasil seed dengan `hris.leave.approve`; saat ini ditetapkan ke `hr.head@example.com`.
Penetapan berlaku tanggal :: Penetapan peran atau cakupan akses dengan `effectiveFrom` dan `effectiveTo` opsional; hanya jendela aktif yang memberikan akses.
Cakupan akses :: Baris yang memberikan batas data pengguna (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, `TENANT`, `GROUP`). Peran ini dapat memberikan semua kecuali `GROUP`.
Token izin :: String `hris.<module>.<action>` yang diperiksa guard halaman, server action, dan handler API.
Penyamaran bidang :: Penghilangan bidang di server untuk aktor yang tidak boleh melihatnya; tabel Pengguna menampilkan `••••` untuk kode karyawan lain.
Tautan karyawan :: Pencocokan email pengguna ke email pribadi karyawan; `tenant.admin@example.com` tertaut ke `STC-00002`.
Penyamaran akun :: Sesi admin berbatas waktu yang bertindak sebagai pengguna lain. Peran ini mendokumentasikan batasnya tetapi tidak memegang `hris.identity.impersonate`.
Administrasi pengguna identitas :: Mendaftar, membuat, mengubah, mengaktifkan, menangguhkan, dan mencabut akun tenant melalui `/admin/users`.
IdentityLink :: Baris tautan penyedia (`PASSWORD`) yang dibuat bersama akun; relink adalah kemampuan khusus layanan ber-guard `hris.identity.link.manage`.
Peristiwa audit :: Catatan append-only tak berubah untuk tindakan sensitif dengan snapshot sebelum/sesudah, id permintaan, dan IP; pembacaan hanya tenant `STC`.
Entri konfigurasi :: `ConfigEntry` berlaku tanggal (`area`, `key`, `value`) dengan override perusahaan dan alasan opsional; 35 kunci aktif pada 9 area di seed.
Area konfigurasi :: Namespace modul untuk kunci konfigurasi (`ORGANIZATION`, `EMPLOYMENT`, `ATTENDANCE`, `LEAVE`, `PAYROLL`, `HIRING`, `PERFORMANCE`, `NOTIFICATION`, `DOCUMENTS`).
Definisi alur kerja :: Definisi berlingkup tenant berversi (`type`, `version`, `config`, `active`); lima jenis di-seed per tenant.
Konfigurasi definisi alur kerja :: JSON berisi `steps` (`key`, `mode`, `approverSource`, `roleCode`, `slaHours`, `escalateAfterHours` opsional) dan `allowSelfApproval`.
Instans alur kerja :: Satu proses alur untuk entitas domain; dapat dibaca lewat `hris.workflow.config` atau `hris.audit.read` tetapi tidak dapat diputuskan, dibatalkan, atau didelegasikan peran ini.
Pengaturan portal karier :: Konfigurasi tenant untuk sumber lowongan, pipeline bawaan, dan label tahap publik, dibaca dan ditulis lewat `/api/v1/hiring/config`.
Label tahap publik :: Label tahap lamaran untuk kandidat (`applied`, `screening`, `interview`, `offer`, `hired`, `rejected`, `withdrawn`), di-seed dalam bahasa Indonesia.
Dokumen :: Berkas tersimpan berlingkup tenant dengan metadata, jenis, dan versi; dikelola lewat `/api/v1/documents` dengan token `hris.document.*`.
Versi dokumen :: Satu revisi berkas terunggah; menambah versi menggantikan versi saat ini sebelumnya; arsip menghormati legal hold.
Katalog laporan :: Daftar definisi laporan yang difilter izin aktor; empat dari 13 definisi terlihat untuk peran ini.
Definisi laporan :: Kunci laporan, judul, modul pemilik, izin, filter, kolom, dan format; `employee.headcount`, `performance.rating_distribution`, `identity.access_review`, dan `audit.events` terlihat.
Tampilan tersimpan :: Kombinasi filter bernama untuk satu laporan; pribadi secara default, dibagikan butuh `hris.report.catalog.manage`.
Tampilan dibagikan :: Tampilan tersimpan yang terlihat oleh pengguna lain di tenant; menerapkannya mengevaluasi cakupan penampil sendiri.
Pekerjaan ekspor :: `ReportExportJob` asinkron yang menghasilkan CSV atau HTML dan kedaluwarsa.
Token unduhan :: Token bertanda tangan HMAC berbatas waktu untuk `/api/v1/files/[token]`; unduhan ekspor menerimanya tanpa sesi.
Ekspor sensitif :: Ekspor yang juga membutuhkan `hris.export`; peran memegang token dan dapat mengekspor laporan sensitifnya.
Laporan sensitif :: Definisi laporan bertanda `sensitive` (misalnya `audit.events` dan `performance.rating_distribution`), butuh `hris.export` untuk ekspor.
Templat penomoran :: `EmployeeCodeTemplate` aktif; seed prefix `STC-`, panjang 5, reset `NEVER`, urutan berikutnya 13 (`STC-00013`). Hanya layanan untuk peran ini.
Permukaan layanan mandiri :: Halaman khusus sesi yang terjangkau tanpa token administratif; mencakup `/settings/*`, `/notifications`, `/me/attendance`, dan `/me/attendance/corrections`.
Kartu absen :: Kartu Hari ini di `/me/attendance` yang mencatat CLOCK_IN/CLOCK_OUT dengan mode kerja, foto, dan koordinat opsional.
Koreksi kehadiran :: Permintaan perbaikan absensi hilang atau salah (`MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`) yang dirutekan lewat alur koreksi.
Filter kategori :: Filter **Tipe** data master; `ROLE_CATEGORY` tidak memiliki nilai seed dan menunjukkan keadaan kosong.
Portal kandidat :: Permukaan karier publik di `/careers/[tenant]` dan `/api/v1/public/[tenantCode]`; akun staf ditolak pada endpoint khusus kandidat.
Tampilan lowongan publik :: Bidang lowongan untuk kandidat (`vacancyId`, `title`, `description`, `requirements`, `headcount`, `companyName`, `positionTitle`, `orgUnitName`, `employmentTypeName`, `publishedAt`).
Kunci idempotensi :: Kunci dari pemanggil (`Idempotency-Key` atau `client_request_id`) yang memutar ulang respons tersimpan dan menolak payload bertentangan.
:::
