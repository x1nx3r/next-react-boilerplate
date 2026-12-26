# Glosarium Admin Platform {#platform-admin-glossary}

Istilah khusus peran Admin Platform. Kosakata bersama ada di
[glosarium bersama](#glossary).

::: glossary
Platform Admin :: Peran pemilik platform `HRIS-ROLE-001` yang didokumentasikan panduan ini.
Platform / Super Admin :: Nama peran sistem hasil seed untuk `HRIS-ROLE-001`.
Home tenant :: Tenant tempat pengguna berada (`STC` untuk `platform@example.com`). Beberapa pembacaan, termasuk audit, terikat padanya.
Group :: Batas teratas di atas tenant (`STC Group`), berisi tiga tenant pada seed.
Tenant :: Batas isolasi komersial dan kebijakan (`STC`, `TCN`, `TCL`).
Company :: Pemberi kerja legal di dalam tenant; seed punya satu perusahaan per tenant.
Account type :: Klasifikasi akun (`PLATFORM_ADMIN`, `TENANT_ADMIN`, `HRD`, ...). Penyamaran memerlukan tipe akun admin.
System role :: Peran bersama dengan `tenantId` null (`HRIS-ROLE-001` sampai `HRIS-ROLE-011`); hanya baca di UI.
Tenant role :: Peran milik satu tenant, yaitu `LEAVE_HR_HEAD` hasil seed atau peran `CUSTOM_` buatan pengguna.
Effective-dated assignment :: Penetapan peran atau cakupan akses dengan `effectiveFrom` dan `effectiveTo` opsional; hanya jendela aktif memberi akses.
Access scope :: Baris yang memberi pengguna batas data (`OWN` sampai `GROUP`). Beberapa cakupan aktif digabung.
Impersonation :: Sesi berbatas waktu dengan alasan saat aktor bertindak sebagai akun target (default hanya baca, maksimal 60 menit).
Read-only impersonation :: Mode penyamaran yang menolak semua penulisan di server.
Audit event :: Rekaman append-only yang tidak dapat diubah atas aksi sensitif dengan snapshot sebelum/sesudah, ID permintaan, dan IP.
Configuration entry :: `ConfigEntry` berlaku tanggal (`area`, `key`, `value`) dengan penimpaan perusahaan dan alasan opsional.
Config area :: Ruang nama modul untuk kunci konfigurasi (misalnya `ATTENDANCE` atau `PAYROLL`).
Workflow definition :: Definisi berversi dan bercakupan tenant (`type`, `version`, `config`, `active`) untuk satu jenis alur kerja.
Workflow step :: Satu langkah persetujuan dalam definisi (`key`, `mode`, `approverSource`, `roleCode`/`userId`, SLA, dan eskalasi).
Approver source :: Cara langkah menyelesaikan penerima tugas: `MANAGER`, `ROLE`, atau `USER`.
Workflow delegation :: Pelimpahan tugas persetujuan berbasis waktu dari satu aktor ke penerima; jendela tumpang tindih ditolak.
Numbering template :: `EmployeeCodeTemplate` aktif yang memformat kode karyawan berikutnya (`prefix`, `sequence_length`, `year_flag`, `reset_policy`).
Employee code :: Kode tak berubah yang dialokasikan layanan penomoran; tabrakan dicoba ulang sekali sebelum `EMPLOYEE_CODE_CONFLICT`.
Report catalog :: Daftar definisi laporan yang difilter berdasarkan izin dan cakupan aktor.
Saved view :: Kombinasi filter bernama untuk satu laporan; default pribadi, berbagi memerlukan `hris.report.catalog.manage`.
Export job :: `ReportExportJob` asinkron yang menghasilkan artefak CSV atau HTML dan kedaluwarsa.
Download token :: Token bertanda tangan HMAC dan berbatas waktu yang dipakai `/api/v1/files/[token]` untuk mengunduh artefak.
Sensitive export :: Ekspor yang juga memerlukan `hris.export` karena berisi PII atau data audit.
Masked field :: Field yang dihilangkan atau disamarkan karena aktor tidak punya izin gaji, statutori, atau ubah karyawan.
Two-factor authentication (TOTP) :: Pendaftaran kode sekali pakai berbasis waktu lewat Better Auth di **Pengaturan → Keamanan**.
Backup code :: Kode pemulihan sekali pakai yang tampil sekali saat autentikasi dua faktor diaktifkan.
Confirmation password :: Kata sandi akun saat ini yang diminta lagi sebelum perubahan sensitif (2FA, hapus akun).
Idempotency key :: Kunci dari pemanggil (`Idempotency-Key` atau `client_request_id`) yang memutar ulang respons tersimpan dan menolak payload bertentangan.
:::
