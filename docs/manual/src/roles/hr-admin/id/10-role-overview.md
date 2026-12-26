# Sekilas peran Admin HR {#hr-admin-overview}

**Admin HR** (juga berlabel **HRD / Admin HR**) adalah peran operasi SDM tingkat perusahaan di STC HRIS. Admin HR memelihara data karyawan dari perekrutan hingga keluar, menjaga data organisasi dan master tetap akurat, mengelola kehadiran dan cuti, menjalankan siklus kinerja dan pengembangan, membaca slip gaji dan laporan, serta meninjau persetujuan yang ditugaskan. Peran ini luas di dalam satu perusahaan tetapi tidak melintas ke administrasi tenant, administrasi platform, atau kepemilikan perekrutan.

## Fakta peran dan akun demo {#hr-admin-facts}

::: table {#hr-admin-role-facts caption="Identitas Admin HR, akun demo, dan cakupan bawaan"}

| Fakta                     | Nilai                                                  |
| ------------------------- | ------------------------------------------------------ |
| Kode peran                | `HRIS-ROLE-003`                                        |
| Nama peran hasil seed     | `HRD / HR Admin`                                       |
| Akun demo                 | `hrd@example.com`                                      |
| Kata sandi demo           | `password`                                             |
| Jenis akun                | `HRD`                                                  |
| Cakupan akses bawaan      | `COMPANY`                                              |
| Kode karyawan hasil seed  | `STC-00003`                                            |
| Jabatan hasil seed        | `HR Generalist`                                        |
| Token izin yang diberikan | 55 (lihat [matriks izin](#hr-admin-permission-matrix)) |

:::

Masuk dengan `hrd@example.com` dan kata sandi demo `password`. Akun terhubung ke data karyawan hasil seed (`Kode karyawan STC-00003`), sehingga layar layanan mandiri seperti **Profil saya**, **Kehadiran saya**, dan **Cuti saya** menampilkan data seed nyata. Cakupan akses adalah `COMPANY`: data di perusahaan STC terlihat, sedangkan data di luar perusahaan atau tenant ditolak dengan `/403` atau tidak ditemukan.

## Cakupan panduan ini {#hr-admin-what-it-covers}

Panduan ini disusun berdasarkan layar dan tindakan yang dapat dijangkau dengan `HRIS-ROLE-003` pada versi dasar `W9.0`:

- [Sekilas peran](#hr-admin-overview) — tanggung jawab, cakupan, dan batasan.
- [Referensi layar dan field](#hr-admin-screens) — perilaku field demi field untuk setiap layar dan dialog yang dapat dijangkau.
- [Halaman, tindakan, dan matriks izin](#hr-admin-pages-and-actions) — peta navigasi, matriks cakupan, server action, kemampuan khusus API, dan celah.
- [Alur kerja dan serah terima lintas modul](#hr-admin-workflows) — tugas harian bertahap, efek notifikasi dan audit.
- [Pemecahan masalah, validasi, dan galat](#hr-admin-troubleshooting) — kode galat, remediasi, keadaan kosong, 403, dan FAQ.
- [Glosarium peran](#hr-admin-glossary) dan [indeks](#hr-admin-index).
- [Rute portal karier publik](#hr-admin-careers-portal) — halaman `/careers/[tenant]` yang dapat dijangkau tanpa izin `HRIS-ROLE-003` (daftar publik dan area profil khusus kandidat).

Bab bersama membahas dasar umum: [Cara menggunakan panduan ini](#how-to-use), [Masuk ke aplikasi](#login), [Navigasi dan model izin](#navigation-and-permissions), [Kesalahan umum](#common-errors), [Konvensi tangkapan layar dan anotasi](#screenshot-conventions), dan [glosarium bersama](#glossary).

## Yang dapat dilakukan Admin HR {#hr-admin-can-do}

::: table {#hr-admin-capabilities caption="Kemampuan Admin HR per modul"}

| Modul        | Kemampuan yang dapat dijangkau                                                                                           | Izin utama                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Beranda      | Dasbor pribadi dengan profil, peran, status, dan ringkasan keamanan                                                      | pengguna terautentikasi                                                                                                                                            |
| People       | Pencarian direktori, profil karyawan, edit, peristiwa timeline, dokumen, dan onboarding                                  | `hris.employee.read`, `hris.employee.create`, `hris.employee.update`, `hris.timeline.read`, `hris.document.*`, `hris.onboarding.*`, `hris.event.create`            |
| Organisasi   | Pohon organisasi, posisi, dan data master dengan buat/edit/arsip                                                         | `hris.org.*`, `hris.position.*`, `hris.master.*`, `hris.assignment.manage`                                                                                         |
| Kehadiran    | Situs, shift, jadwal, hari terhitung, pengecualian, koreksi, koreksi massal, dan keputusan                               | `hris.attendance.read`, `hris.attendance.site.manage`, `hris.attendance.schedule.manage`, `hris.attendance.correction.admin`, `hris.attendance.correction.approve` |
| Cuti         | Baca saldo dan pengajuan; setujui, kembalikan, tolak, override, dan batalkan; administrasi kebijakan dan saldo lewat API | `hris.leave.read`, `hris.leave.approve`, `hris.leave.override`, `hris.leave.policy.manage`, `hris.leave.balance.adjust`                                            |
| Me           | Edit profil mandiri; absen, riwayat, koreksi, dan lihat/batalkan cuti sendiri; slip gaji sendiri                         | `hris.self.read`, `hris.self.update`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read`                                                       |
| Work         | Pusat persetujuan untuk tugas cuti dan kehadiran; notifikasi                                                             | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`                                                                         |
| Payroll      | Daftar slip gaji, detail, dan tampilan cetak                                                                             | `hris.payroll.payslip.read`, `hris.salary.view`, `hris.statutory.view`                                                                                             |
| Kinerja      | Siklus, sasaran, penilaian, kalibrasi, kerangka/pemetaan/celah kompetensi, rencana pengembangan, dan jalur karier        | `hris.performance.*`, `hris.competency.*`, `hris.developmentplan.*`, `hris.careerpath.manage`, `hris.talent.review`                                                |
| Laporan      | Katalog laporan, eksekusi laporan, tampilan tersimpan, ekspor, dan unduhan ekspor                                        | `hris.report.view`, `hris.report.export`, `hris.export`, `hris.audit.read`                                                                                         |
| Administrasi | Log audit hanya baca                                                                                                     | `hris.audit.read`                                                                                                                                                  |
| Pengaturan   | Profil, kata sandi, tampilan, dan keamanan dua faktor milik sendiri                                                      | pengguna terautentikasi                                                                                                                                            |

:::

## Yang tidak dapat dilakukan Admin HR {#hr-admin-cannot-do}

Batasan berikut ditegakkan oleh penjaga halaman dan server action. Setiap butir ditautkan ke penjelasan di [halaman dan tindakan](#hr-admin-pages-and-actions) serta [pemecahan masalah](#hr-admin-troubleshooting).

- **Tidak ada administrasi identitas.** Peran tidak memiliki `hris.identity.user.read`, `hris.identity.role.read`, atau `hris.identity.access.manage`. `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, dan `/admin/access` mengalihkan ke `/403`. Karena itu dasbor menampilkan fallback pribadi, bukan statistik pengguna.
- **Tidak ada layar perekrutan.** Peran hanya memiliki `hris.hiring.convert`; tidak memiliki `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, atau `hris.hiring.application.manage`. Semua halaman `/hiring/*` mengalihkan ke `/403`. Konversi hanya tersedia melalui endpoint API `POST /api/v1/hiring/applications/[applicationId]/convert` (dan UI detail kandidat yang tidak terjangkau). Portal karier tenant publik (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`) dapat dijangkau di luar izin peran HRIS dan dijelaskan di [rute portal karier publik](#hr-admin-careers-portal).
- **Tidak ada periode, run, atau penyesuaian payroll.** Peran dapat membaca slip gaji tetapi tidak memiliki `hris.payroll.period.read`, `hris.payroll.run.read`, `hris.payroll.run.execute`, `hris.payroll.adjustment.read`, atau `hris.payroll.adjust`. `/payroll`, `/payroll/adjustments`, dan `/payroll/runs/[id]` mengalihkan ke `/403`.
- **Tidak ada pengajuan cuti mandiri.** Peran tidak memiliki `hris.leave.request`, sehingga tombol **Request leave** disembunyikan dan `/me/leave/new` mengalihkan ke `/403`. Pengajuan milik sendiri tetap terdaftar di `/me/leave`; pembatalan tersedia melalui `hris.leave.override` dengan alasan bila diperlukan.
- **Tidak ada layar kebijakan kehadiran atau pembersihan karyawan.** `hris.attendance.policy.manage` dan `hris.employee.purge` diberikan di registry tetapi tidak ada halaman atau server action yang mengeksposnya di build ini.
- **Tidak ada UI konfigurasi alur kerja.** `hris.workflow.config` ada tetapi tidak ada rute UI; definisi alur kerja hanya dapat dijangkau melalui API.
- **Tidak ada impersonasi, administrasi platform, atau tenant.** Izin tersebut milik peran lain; tidak ada banner impersonasi atau layar platform untuk akun ini.
- **Tidak ada tangkapan layar 403 melalui harness.** Harness sengaja gagal saat halaman mengalihkan ke `/403`; halaman 403 didokumentasikan dalam teks dan tabel batas.

::: callout {type="note" title="Cakupan bukan izin yang sama"}
Memiliki token izin tidak mengesampingkan cakupan akses `COMPANY`. Data di luar perusahaan atau tenant yang tercakup mengembalikan `/403` atau tidak ditemukan meskipun penjaga halaman lolos. Lihat [cakupan dan 403](#navigation-and-permissions).
:::
