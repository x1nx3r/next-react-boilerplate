# Sekilas peran Manajer {#manager-overview}

**Manajer** adalah peran manajemen lini di STC HRIS. Peran ini memegang peran sistem `HRIS-ROLE-007` dengan cakupan akses bawaan `DIRECT_REPORTS`, sehingga dapat melihat karyawan yang melapor kepada manajer yang masuk melalui penugasan pelaporan PRIMARY yang aktif, menyetujui cuti dan koreksi kehadiran mereka, menjalankan pekerjaan kinerja dan pengembangan tim, membaca laporan sesuai cakupan, serta memakai layanan mandiri pribadi. Peran ini sengaja lebih sempit daripada Admin HR: peran ini tidak pernah menjadi direktori seluruh perusahaan, petugas penggajian, perekrut, administrator identitas, atau auditor.

## Fakta peran dan akun demo {#manager-facts}

::: table {#tbl-manager-facts caption="Identitas Manajer, akun demo, dan cakupan bawaan"}

| Fakta                     | Nilai                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------- |
| Id peran                  | `manager` (irisan panduan W9.7)                                                        |
| Kode peran                | `HRIS-ROLE-007` — Manager                                                              |
| Tipe akun                 | `MANAGER`                                                                              |
| Akun demo                 | `manager@example.com` / kata sandi `password`                                          |
| Nama tampilan demo        | Engineering Manager                                                                    |
| Tenant dan perusahaan     | tenant `STC`, perusahaan `STC` (anggota grup STC Group)                                |
| Cakupan akses bawaan      | `DIRECT_REPORTS` — perusahaan `STC`, berlaku 1 Januari 2024, tanpa tanggal berakhir    |
| Karyawan tertaut          | `STC-00007` — Engineering Manager, Engineering, Full Time, mulai 1 Januari 2024, Aktif |
| Bawahan langsung          | 1 laporan PRIMARY aktif: `STC-00008` — Software Engineer (`employee@example.com`)      |
| Token izin yang diberikan | 15 dari 100 token terdaftar (lihat [matriks izin](#manager-permission-matrix))         |
| Versi dasar               | `W9.0`                                                                                 |

:::

Masuk dengan `manager@example.com` dan kata sandi demo bersama `password`. Setelah berhasil, aplikasi membuka `/dashboard`. Akun berstatus aktif dan memegang satu baris cakupan `DIRECT_REPORTS` yang berlaku dan terikat pada perusahaan STC. Cakupan menyelesaikan data karyawan manajer dari email masuk (`users.email` dicocokkan tanpa membedakan huruf besar-kecil dengan `persons.personal_email` di dalam tenant), lalu memperluas ke setiap karyawan dengan `reporting_assignment` PRIMARY aktif yang manajernya adalah karyawan tersebut. Pada baseline hasil seed, daftar itu berisi tepat satu orang: `STC-00008` Software Engineer.

::: callout {type="note" title="Hanya data demo hasil seed"}

Setiap nama, email, kode, tanggal, dan nilai dalam panduan ini berasal dari `prisma/seed.ts` dan basis data dev hasil seed tetap yang dijelaskan di `docs/manual/README.md`. Seed membuat 12 pengguna demo, 12 peran, 100 izin, 5 unit organisasi, 5 posisi, dan 36 baris saldo cuti, tetapi tidak membuat peristiwa kehadiran, permintaan cuti, siklus kinerja, slip gaji, atau persetujuan. Daftar kosong dalam panduan ini adalah keadaan seed yang sebenarnya, bukan dokumentasi yang hilang.

:::

## Apa yang dapat dilakukan Manajer {#manager-can-do}

Peran ini menggabungkan pengawasan tim dengan layanan mandiri pribadi. Tabel di bawah mengelompokkan kemampuannya; [Halaman, navigasi, dan tindakan](#manager-pages-and-actions) mencantumkan setiap rute, token, dan server action.

::: table {#tbl-manager-capabilities caption="Kemampuan Manajer per modul"}

| Modul      | Kemampuan yang dapat dijangkau                                                                                                                  | Izin utama                                                                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Beranda    | Fallback dasbor pribadi dengan kartu profil, kartu peran/status/keamanan, dan pintasan pengaturan                                               | sesi terautentikasi (tanpa `hris.identity.user.read`)                                                                                                           |
| Orang      | Pencarian direktori bawahan langsung dan detail profil; tab linimasa; kolom identitas, kontak, statutori, dan bank disamarkan                   | `hris.employee.read`, `hris.timeline.read`                                                                                                                      |
| Kehadiran  | Tampilan baca-saja lokasi kerja, shift, dan jadwal; hari kehadiran dan pengecualian tim; daftar permintaan koreksi dan keputusan                | `hris.attendance.read`, `hris.attendance.correction.approve`                                                                                                    |
| Saya       | Ubah profil sendiri; absensi dan riwayat sendiri; saldo dan permintaan cuti sendiri (baca/batal); slip gaji sendiri                             | `hris.self.read`, `hris.self.update`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read`                                                    |
| Pekerjaan  | Daftar dan detail persetujuan untuk tugas cuti dan koreksi kehadiran yang ditugaskan; notifikasi                                                | `hris.leave.approve`, `hris.attendance.correction.approve`                                                                                                      |
| Penggajian | Hanya daftar, detail, dan tampilan cetak slip gaji sendiri; tanpa daftar penggajian tim atau visibilitas gaji                                   | `hris.payroll.payslip.read`                                                                                                                                     |
| Kinerja    | Baca kinerja saya; sasaran tim, penilaian atasan, dan penetapan peninjau sejawat; kesenjangan kompetensi; rencana pengembangan; kesiapan karier | `hris.performance.cycle.read`, `hris.performance.goal.manage`, `hris.performance.assessment.manager`, `hris.competency.gap.read`, `hris.developmentplan.manage` |
| Laporan    | Tujuh laporan katalog dalam cakupan; jalankan laporan, simpan tampilan pribadi, lihat baris tersamarkan; ekspor tetap nonaktif/403              | `hris.report.view`                                                                                                                                              |
| Pengaturan | Profil, kata sandi, tampilan, dan keamanan dua faktor milik sendiri                                                                             | sesi terautentikasi                                                                                                                                             |

:::

## Apa yang tidak dapat dilakukan Manajer {#manager-cannot-do}

Izin tetap ditegakkan untuk setiap tindakan. Operasi berikut ditolak atau disembunyikan untuk `HRIS-ROLE-007` meskipun halaman terkait mungkin terlihat:

::: table {#tbl-manager-cannot caption="Tindakan dan permukaan di luar peran Manajer"}

| Tidak dapat melakukan                                                                                         | Alasan, hasil layar, atau kode kesalahan                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Melihat karyawan di luar cakupan bawahan langsung (direktori perusahaan, tim lain, data sendiri di `/people`) | Cakupan `DIRECT_REPORTS`; permintaan detail dialihkan ke `/403`                                                                                                           |
| Mengubah profil karyawan atau membuat karyawan                                                                | Tidak ada `hris.employee.update` atau `hris.employee.create`; tidak ada tombol ubah atau buat                                                                             |
| Membuka tab Dokumen atau Onboarding karyawan                                                                  | Tidak ada `hris.document.read` atau `hris.onboarding.read`; URL tab dialihkan ke `/403`                                                                                   |
| Membaca kolom identitas, kontak, statutori, atau bank laporan tanpa penyamaran                                | Manajer melihat nama ditambah kolom administratif; peringatan penyamaran mencantumkan kolom tersembunyi                                                                   |
| Mengelola lokasi kerja, shift, atau jadwal                                                                    | Tidak ada `hris.attendance.site.manage` atau `hris.attendance.schedule.manage`; tabel baca-saja                                                                           |
| Mengajukan koreksi kehadiran untuk orang lain                                                                 | Formulir koreksi selalu mengarah ke karyawan yang masuk; menyetujui koreksi bawahan langsung yang ditugaskan tetap diizinkan melalui `hris.attendance.correction.approve` |
| Mengajukan permintaan cuti                                                                                    | Tidak ada `hris.leave.request`; `/me/leave/new` dialihkan ke `/403` dan tidak ada tautan Ajukan cuti                                                                      |
| Menyetujui cuti, koreksi, penilaian, atau rencana pengembangan sendiri                                        | `SELF_APPROVAL_FORBIDDEN` (403) dan alur kerja `allowSelfApproval: false`                                                                                                 |
| Mengelola siklus kinerja, mengalibrasi, atau membaca data kalibrasi                                           | Tidak ada `hris.performance.cycle.manage` atau `hris.performance.calibrate`                                                                                               |
| Mengirim penilaian diri atau sejawat                                                                          | Tidak ada `hris.performance.assessment.self` atau `hris.performance.assessment.peer`                                                                                      |
| Mengelola kerangka kompetensi, pemetaan, atau jalur karier                                                    | Tidak ada `hris.competency.framework.manage`, `hris.competency.mapping.manage`, atau `hris.careerpath.manage`                                                             |
| Membaca slip gaji tim atau perusahaan, atau membuka penyamaran gaji                                           | Tidak ada `hris.salary.view`; kueri slip gaji hanya mengembalikan karyawan sendiri; id slip gaji tim 403                                                                  |
| Membuka Ekspor atau meminta ekspor                                                                            | Tidak ada `hris.report.export` atau `hris.audit.read`; `/exports` dialihkan ke `/403`, Ekspor nonaktif                                                                    |
| Melihat audit, pengguna, peran, cakupan akses, atau menyamar                                                  | Tidak ada token identitas/audit; grup Administrasi dan Rekrutmen tidak ada di sidebar                                                                                     |
| Memakai periode, proses, atau penyesuaian penggajian                                                          | Tidak ada token periode/proses/penyesuaian penggajian; grup Penggajian hanya menampilkan Slip gaji                                                                        |
| Menjalankan laporan sensitif seperti penggajian, rekrutmen, identitas, atau audit                             | Definisi laporan memerlukan token yang tidak dipegang peran; `/reports/<key>` dialihkan ke `/403`                                                                         |

:::

## Cakupan dan layanan mandiri secara singkat {#manager-scope-glance}

Cakupan `DIRECT_REPORTS` berlaku untuk data yang menghadap tim: direktori karyawan, detail karyawan, kueri kehadiran tim, sasaran dan tinjauan kinerja tim, kesenjangan kompetensi, rencana pengembangan (digabung dengan diri sendiri), dan laporan sesuai cakupan. Layar pribadi memakai data karyawan tertaut milik pengguna yang masuk: **Profil saya**, **Kehadiran saya**, **Cuti saya**, dan **Slip gaji saya** selalu menampilkan `STC-00007` (data milik manajer). Bab [Cakupan DIRECT_REPORTS dan penyamaran](#manager-scope-masking) menyatakan aturan inklusi, daftar penyamaran, dan kasus batas secara tepat.

::: figure {#fig-mgr-dashboard-annotated src="assets/screenshots/id/desktop/dashboard-annotated.annotated.webp" alt="Dasbor Manajer dengan sidebar dikotaki 1, kartu ringkasan profil dikotaki 2, tiga kartu peran, status, dan keamanan dikotaki 3, serta label yang menyebut ringkasan profil, peran, dan keamanan" caption="Dasbor Manajer: sidebar (1), kartu profil (2), dan kartu peran, status, keamanan (3)"}
:::

Dasbor adalah fallback pribadi karena peran Manajer tidak memegang `hris.identity.user.read`; angka dan daftar kolom khusus peran ada di [Referensi layar dan kolom](#manager-screens).

## Cara membaca panduan ini {#manager-how-to-read}

Bab bersama membahas hal umum: [Cara menggunakan panduan ini](#how-to-use), [Masuk ke aplikasi](#login), [Navigasi dan model izin](#navigation-and-permissions), [Kesalahan umum](#common-errors), [Glosarium](#glossary), dan [Konvensi tangkapan layar dan anotasi](#screenshot-conventions). Bab peran membahas:

- [Halaman, navigasi, dan tindakan](#manager-pages-and-actions) — peta sidebar, matriks izin, keluaran coverage, akses laporan, dan daftar terlarang.
- [Alur kerja dan tugas harian](#manager-workflows) — tugas langkah demi langkah dengan efek notifikasi dan audit.
- [Pemecahan masalah, kesalahan, dan FAQ](#manager-troubleshooting) — pesan validasi, kode kesalahan, keadaan kosong, kasus 403, dan pertanyaan.
- [Glosarium peran](#manager-glossary) — kosakata khusus peran.
- [Referensi layar dan kolom](#manager-screens) — perilaku kolom setiap layar dan dialog yang dapat dijangkau.
- [Cakupan DIRECT_REPORTS dan penyamaran](#manager-scope-masking) — perluasan cakupan, grup penyamaran, dan kasus batas.
- [Indeks](#manager-index) — referensi cepat abjad.
