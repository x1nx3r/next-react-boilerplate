# Glosarium {#glossary}

Istilah bersama yang dipakai di seluruh panduan peran.

::: glossary
Cakupan akses :: Kumpulan data yang boleh disentuh pengguna (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, `TENANT`, `ASSIGNED`, `GROUP`). Bersama izin, cakupan menentukan apa yang dapat dilihat dan diubah sebuah peran.
Kode peran :: Pengenal peran sistem, misalnya `HRIS-ROLE-001` sampai `HRIS-ROLE-011` dan peran bercakupan tenant `LEAVE_HR_HEAD`.
Koreksi kehadiran :: Permintaan perbaikan hari kehadiran yang hilang atau salah, lalu disetujui atau ditolak oleh penyetuju berwenang.
Laporan ekspor :: Permintaan asinkron untuk menghasilkan ekstrak data laporan atau HR yang sudah disamarkan.
Perusahaan :: Badan hukum pemberi kerja di dalam tenant; data payroll, kehadiran, dan karyawan dimiliki perusahaan.
Peristiwa audit :: Catatan permanen atas tindakan sensitif seperti perubahan peran, ekspor, atau penyamaran pengguna.
Peran :: Kumpulan token izin bernama (`HRIS-ROLE-001` … `HRIS-ROLE-011`, ditambah `LEAVE_HR_HEAD` bercakupan tenant).
Tangkapan layar :: Gambar antarmuka yang dihasilkan harness tangkapan layar dengan data demo dan anotasi opsional.
Tenant :: Batas pelanggan yang menaungi perusahaan; akses tidak pernah melintasi tenant kecuali peran bercakupan grup platform.
Token izin :: String `hris.<modul>.<aksi>` yang diperiksa penjaga halaman dan server action.
Unit organisasi :: Simpul pada pohon organisasi (departemen, divisi, tim) untuk pelaporan dan cakupan.
Versi dasar :: Build aplikasi yang didokumentasikan panduan ini (tercetak di sampul dan header halaman).
Alur persetujuan :: Tinjauan bertahap yang melekat pada cuti, koreksi kehadiran, rencana pengembangan, atau proses payroll.
Akun demo :: Akun hasil seed dari `prisma/seed.ts`, semuanya memakai kata sandi `password`, untuk tangkapan layar dan penelusuran.
Bahasa (locale) :: Bahasa antarmuka yang disimpan di cookie `locale` (`en` atau `id`).
HRIS :: Human Resource Information System — aplikasi yang didokumentasikan panduan ini.
:::
