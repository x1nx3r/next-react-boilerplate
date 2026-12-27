# Pemecahan masalah, kesalahan, dan FAQ {#manager-troubleshooting}

Permukaan Manajer memetakan penolakan izin dan pelanggaran cakupan ke `/403` atau peringatan formulir, dan kegagalan validasi ke kesalahan kolom inline. Pesan bersama didokumentasikan di [Kesalahan umum](#common-errors); bab ini mencantumkan pesan yang benar-benar dapat ditemui Manajer, keadaan kosong hasil seed di belakangnya, dan pertanyaan yang sering diajukan.

## Kode kesalahan khusus peran {#manager-error-codes}

::: table {#tbl-manager-errors caption="Kode kesalahan yang ditampilkan atau dikembalikan pada permukaan Manajer"}

| Kode                         | Pesan yang ditampilkan kepada pengguna                                        | Muncul di dan apa yang harus dilakukan                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `FORBIDDEN` / `forbidden`    | Anda tidak punya izin untuk melakukan itu.                                    | Server action dipanggil tanpa tokennya; penolakan halaman dialihkan ke `/403`                                     |
| `FORBIDDEN_SCOPE`            | Peran atau cakupan data Anda tidak mencakup aksi ini.                         | Karyawan lain di `/people/[id]`, slip gaji bukan milik sendiri, tugas pemberi lain; buka hanya data dalam cakupan |
| `TENANT_SCOPE_VIOLATION`     | Catatan ini milik tenant lain.                                                | Id data dari tenant lain; gunakan hanya data tenant STC                                                           |
| `NOT_FOUND`                  | Data yang diminta tidak ditemukan.                                            | Alur kerja, koreksi, slip gaji, atau kunci laporan tidak dikenal menampilkan halaman 404                          |
| `COMMENT_REQUIRED`           | Komentar wajib untuk aksi ini.                                                | Tolak atau kembalikan tanpa komentar; tambahkan komentar sebelum mengirim                                         |
| `SELF_APPROVAL_FORBIDDEN`    | Pemohon tidak dapat menyetujui atau memfinalkan prosesnya sendiri.            | Memutuskan cuti, koreksi, atau rencana sendiri; minta pemberi persetujuan lain                                    |
| `CONFLICT_STATE`             | Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi. | Permintaan sudah diputuskan, tugas alur kerja tidak lagi tertunda, atau status berubah                            |
| `VALIDATION_FAILED`          | Beberapa isian tidak valid. Periksa kolom yang ditandai.                      | Nilai formulir tidak valid, tanggal koreksi masa depan, nilai filter laporan tidak dikenal                        |
| `CORRECTION_WINDOW_EXPIRED`  | Tanggal ini berada di luar jendela koreksi.                                   | Tanggal koreksi lebih tua dari 7 hari terkonfigurasi; pilih tanggal dalam 7 hari                                  |
| `CORRECTION_ALREADY_EXISTS`  | Koreksi yang menunggu sudah ada untuk tanggal dan jenis ini.                  | Permintaan tertunda sudah ada untuk tanggal kerja dan jenis koreksi yang sama                                     |
| `NO_OPEN_CHECK_IN`           | Belum ada check-in yang terbuka untuk check-out.                              | Check-out dicoba sebelum check-in; check-in dulu                                                                  |
| `OUTSIDE_GEOFENCE`           | Absensi berada di luar geofence lokasi.                                       | Absensi di luar radius 150 m; gunakan lokasi yang benar atau WFH bila memenuhi syarat                             |
| `GEOFENCE_NOT_CONFIGURED`    | Lokasi kerja belum memiliki geofence.                                         | Lokasi tidak punya koordinat; hubungi Admin Kehadiran                                                             |
| `CAMERA_PERMISSION_REQUIRED` | Foto diperlukan untuk absensi ini.                                            | Lampirkan foto absensi sebelum check-in atau check-out                                                            |
| `WFH_NOT_ELIGIBLE`           | Kerja dari rumah tidak tersedia untuk karyawan ini.                           | WFH dinonaktifkan kebijakan atau kepegawaian; pilih Di kantor (WFO)                                               |
| `WFH_QUOTA_EXCEEDED`         | Kuota kerja dari rumah bulan ini sudah habis.                                 | Kuota WFH bulanan (seed: 4 hari) habis; gunakan WFO                                                               |
| `RANGE_TOO_LARGE`            | Rentang tanggal yang diminta terlalu besar.                                   | Rentang tanggal laporan melebihi batas laporan; persempit rentang                                                 |
| `FILTER_NOT_ALLOWED`         | Satu atau lebih filter laporan tidak diizinkan.                               | Kunci filter tidak didukung laporan itu; hapus atau gunakan kolom laporan                                         |
| `REPORT_VIEW_CONFLICT`       | Tampilan tersimpan dengan nama ini sudah ada.                                 | Nama tampilan tersimpan duplikat; pilih nama lain                                                                 |
| `WEIGHT_CONFIG_INVALID`      | Bobot harus berjumlah 100 untuk konfigurasi terpilih.                         | Bobot sasaran tidak berjumlah 100; sesuaikan bobot                                                                |
| `ASSESSMENT_WINDOW_CLOSED`   | Jendela penilaian ditutup untuk siklus ini.                                   | Penilaian atasan saat siklus bukan `IN_PROGRESS`                                                                  |
| `SCORE_OUT_OF_RANGE`         | Setiap skor harus bilangan bulat dalam skala penilaian.                       | Skor penilaian di luar skala rating siklus                                                                        |
| `IDEMPOTENCY_CONFLICT`       | Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi.        | Id permintaan klien duplikat dengan isi berbeda; muat ulang layar                                                 |

:::

## Pesan validasi {#manager-validation-messages}

::: table {#tbl-manager-validation caption="Pesan validasi sisi klien pada formulir Manajer"}

| Konteks                        | Pesan                                                                    | Kunci                                       |
| ------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------- |
| Kolom wajib                    | Kolom ini wajib diisi.                                                   | `validation.required`                       |
| Email profil                   | Masukkan alamat email yang valid.                                        | `validation.email`                          |
| Nama profil                    | Nama harus antara 2 dan 120 karakter.                                    | `validation.nameLength`                     |
| Panjang kata sandi             | Kata sandi harus antara 8 dan 128 karakter.                              | `validation.passwordLength`                 |
| Konfirmasi kata sandi          | Kata sandi tidak cocok.                                                  | `validation.passwordMismatch`               |
| Kolom panjang maksimum         | Nilai ini terlalu panjang.                                               | `validation.maxLength`                      |
| Kolom tanggal                  | Masukkan tanggal yang valid.                                             | `attendance.field.invalidDate`              |
| Rentang tanggal cuti           | Tanggal akhir harus sama dengan atau setelah tanggal mulai.              | `validation.dateRange`                      |
| Tanggal target rencana         | Minimal satu item pengembangan memerlukan tanggal target.                | `performance.validation.targetDateRequired` |
| Bobot sasaran                  | Bobot harus berjumlah 100.                                               | `validation.weightsSum`                     |
| Minimal satu sasaran atau item | Tambahkan minimal satu item.                                             | `validation.atLeastOne`                     |
| Skor penilaian                 | Masukkan nilai dalam skala penilaian.                                    | `validation.scoreRange`                     |
| Koordinat kehadiran            | Masukkan lintang (-90 sampai 90) dan bujur (-180 sampai 180) yang valid. | `me.attendance.coordinatesError`            |
| Jam cuti                       | Masukkan jam yang valid antara 0 dan 24.                                 | `attendance.field.invalidHours`             |

:::

## Keadaan kosong pada baseline seed {#manager-empty-states}

Seed tidak membuat peristiwa kehadiran, permintaan cuti, koreksi, pengecualian, siklus kinerja, sasaran, tinjauan, rencana pengembangan, kesenjangan kompetensi, slip gaji, notifikasi, tugas persetujuan, atau tampilan tersimpan. Keadaan kosong berikut karena itu diharapkan dan bukan kesalahan.

::: table {#tbl-manager-empty-states caption="Keadaan kosong dan nilai seed pada layar Manajer"}

| Layar                  | Teks kosong dan pembantu                                                                                                       | Data seed yang ditampilkan sebagai gantinya               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Direktori karyawan     | Belum ada karyawan / Karyawan yang cocok dengan filter akan muncul di sini.                                                    | Satu baris bawahan langsung `STC-00008`                   |
| Hari kehadiran         | Tidak ada hari kehadiran ditemukan.                                                                                            | Filter saja                                               |
| Pengecualian kehadiran | Tidak ada pengecualian kehadiran / Pengecualian absensi hilang tampil di sini setelah terdeteksi.                              | Filter saja                                               |
| Koreksi kehadiran      | Tidak ada permintaan koreksi ditemukan.                                                                                        | Formulir pengajuan                                        |
| Riwayat kehadiran saya | Belum ada data kehadiran / Kehadiran harian Anda akan tampil di sini setelah absen pertama.                                    | Kartu Hari ini dan tiga kartu saldo cuti                  |
| Permintaan cuti saya   | Belum ada permintaan cuti / Ajukan cuti untuk melihatnya di sini.                                                              | Tiga kartu saldo cuti                                     |
| Slip gaji saya         | Belum ada slip gaji / Slip gaji Anda akan muncul di sini setelah penggajian difinalkan.                                        | Header saja                                               |
| Slip gaji              | Belum ada slip gaji / Slip gaji dibuat saat proses penggajian difinalkan.                                                      | Header saja                                               |
| Persetujuan            | Tidak ada persetujuan untuk ditinjau / Tugas yang ditugaskan kepada Anda tampil di sini saat permintaan membutuhkan keputusan. | Filter Menunggu/Selesai                                   |
| Notifikasi             | Tidak ada notifikasi / Semua beres. Peringatan baru akan muncul di sini.                                                       | Semua/Belum dibaca dan Tandai semua dibaca nonaktif       |
| Kinerja saya           | Belum ada siklus yang diterbitkan / Siklus kinerja Anda akan muncul di sini setelah HRD menerbitkannya.                        | Tombol Kembali ke dasbor                                  |
| Tinjauan tim           | Belum ada siklus yang diterbitkan / Siklus kinerja Anda akan muncul di sini setelah HRD menerbitkannya.                        | Header saja                                               |
| Kesenjangan kompetensi | Belum ada kesenjangan kompetensi / Hitung kesenjangan setelah memetakan kompetensi ke posisi.                                  | Tab Hasil kesenjangan dan Hitung kesenjangan              |
| Rencana pengembangan   | Belum ada rencana pengembangan / Buat rencana pengembangan untuk melacak tindakan pertumbuhan.                                 | Rencana baru                                              |
| Jalur karier           | Belum ada jalur karier / Buat jalur karier untuk menampilkan opsi pertumbuhan.                                                 | Kartu kesiapan untuk `STC-00007`                          |
| Laporan tanpa baris    | Tidak ada baris yang cocok dengan filter ini / Sesuaikan filter atau bersihkan untuk melihat kembali data dalam cakupan.       | `attendance.recap`, `leave.recap` dan dua laporan kinerja |
| Tampilan tersimpan     | Belum ada tampilan tersimpan / Simpan filter saat ini untuk digunakan kembali nanti.                                           | Tombol Simpan tampilan                                    |
| Linimasa karyawan      | Belum ada entri linimasa / Peristiwa kepegawaian akan muncul di sini setelah dibuat.                                           | Kartu profil                                              |

:::

## Kasus 403 dan pengalihan {#manager-403-cases}

::: table {#tbl-manager-403 caption="Permintaan yang dialihkan ke /403 atau menampilkan 404 untuk Manajer"}

| Permintaan                                                                                                                                       | Hasil       | Alasan                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | -------------------------------------------------------------------------------------------------------------- |
| `/exports`                                                                                                                                       | `/403`      | Halaman memerlukan `hris.report.view` DAN (`hris.report.export` ATAU `hris.audit.read`)                        |
| `/me/leave/new`                                                                                                                                  | `/403`      | Memerlukan `hris.leave.request`                                                                                |
| `/people/<id-karyawan-lain>` atau `/people/<id-karyawan-sendiri>`                                                                                | `/403`      | `FORBIDDEN_SCOPE`; hanya bawahan langsung PRIMARY aktif yang dalam cakupan                                     |
| `/people/<bawahan-langsung>?tab=documents`                                                                                                       | `/403`      | Memerlukan `hris.document.read`                                                                                |
| `/people/<bawahan-langsung>?tab=onboarding`                                                                                                      | `/403`      | Memerlukan `hris.onboarding.read`                                                                              |
| `/performance/my?tab=self` atau `?tab=peers`                                                                                                     | `/403`      | Memerlukan token penilaian diri atau sejawat, tidak diberikan                                                  |
| `/performance/competency?tab=frameworks` atau `?tab=mappings`                                                                                    | `/403`      | Memerlukan token kelola kerangka atau pemetaan, tidak diberikan                                                |
| `/reports/<kunci-di-luar-cakupan>`                                                                                                               | `/403`      | Izin definisi tidak dipegang (penggajian, rekrutmen, identitas, audit)                                         |
| `/payroll/payslips/<id-bukan-milik>` atau `/payslips/<id-bukan-milik>`                                                                           | `/403`      | Slip gaji hanya untuk karyawan sendiri atau cakupan perusahaan; Manajer tidak punya keduanya untuk anggota tim |
| `/approvals/<tugas-pengguna-lain>` atau memutuskan tugas lain                                                                                    | `/403`      | Pemeriksaan kepemilikan tugas alur kerja                                                                       |
| `/corrections/<id-tenant-lain>/decision`                                                                                                         | `/403`      | Pelanggaran tenant atau cakupan                                                                                |
| `/people/<id>`, `/approvals/<id>`, `/corrections/<id>/decision`, `/payroll/payslips/<id>`, `/payslips/<id>`, atau `/reports/<key>` tidak dikenal | halaman 404 | Data atau kunci laporan tidak ada                                                                              |

:::

## Pertanyaan yang sering diajukan {#manager-faq}

**Mengapa direktori hanya menampilkan satu karyawan?** Cakupannya `DIRECT_REPORTS`, yang menyelesaikan penugasan pelaporan PRIMARY aktif. Seed membuat satu: `STC-00008` Software Engineer melapor ke `STC-00007` Engineering Manager. Perluasan departemen dan perusahaan memerlukan cakupan berbeda yang tidak dipegang peran ini.
**Mengapa nama saya sendiri tidak ada di direktori?** Cakupan `DIRECT_REPORTS` tidak mencakup karyawan yang masuk. Gunakan **Saya → Profil saya**; `/people/<id-sendiri>` dialihkan ke `/403`.
**Mengapa telepon, NIK, bank, dan pendidikan disamarkan di profil bawahan langsung?** Visibilitas Manajer terbatas pada kolom nama di grup identitas, kolom administratif, dan kolom penilaian bila token kinerja mengizinkan; grup kontak, keluarga, statutori, dan bank memerlukan konteks HR atau diri sendiri. Peringatan penyamaran mencantumkan setiap kolom tersembunyi dan nilainya tampil `••••`.
**Mengapa saya tidak dapat mengajukan cuti?** Manajer memegang `hris.leave.read` tetapi bukan `hris.leave.request`. Tombol **Ajukan cuti** tidak ada dan `/me/leave/new` dialihkan ke `/403`.
**Mengapa saya dapat mengajukan koreksi kehadiran tetapi tidak melihatnya di daftar koreksi tim?** Formulir koreksi mengajukan untuk data karyawan manajer yang masuk. `/me/attendance/corrections` mencantumkan koreksi sendiri; `/attendance/corrections` mencantumkan koreksi bawahan langsung dalam cakupan.
**Mengapa tombol Ekspor nonaktif dan `/exports` terlarang?** Ekspor memerlukan `hris.report.export`; laporan sensitif juga memerlukan `hris.export`; halaman Ekspor juga menerima `hris.audit.read`. Manajer tidak memegang token tersebut.
**Mengapa saya tidak dapat melihat slip gaji tim?** Kueri slip gaji mengizinkan karyawan sendiri atau cakupan seluruh perusahaan (`COMPANY`, `TENANT`, `GROUP`). Cakupan `DIRECT_REPORTS` Manajer hanya memberikan slip gaji sendiri, dan token pembuka penyamaran gaji/statutori tidak ada. Id slip gaji bawahan langsung mengembalikan `FORBIDDEN_SCOPE`.
**Mengapa tab Dokumen dan Onboarding dialihkan ke 403?** Halaman profil merender strip tab, tetapi URL tab memerlukan `hris.document.read` atau `hris.onboarding.read`. Hanya **Profil** dan **Linimasa** yang dapat dibaca peran ini.
**Mengapa kinerja dan laporan sebagian besar kosong?** Seed tidak membuat siklus, sasaran, tinjauan, kesenjangan, rencana, permintaan cuti, atau hari kehadiran. Layar menampilkan keadaan kosong yang sebenarnya; setelah HRD menerbitkan siklus atau karyawan mengajukan permintaan, layar yang sama terisi data bawahan langsung.
**Mengapa dasbor menampilkan kartu profil alih-alih statistik pengguna?** Dasbor statistik pengguna memerlukan `hris.identity.user.read`; tanpa itu halaman sengaja merender ringkasan pribadi dengan pintasan pengaturan.
**Mengapa halaman Karier bertuliskan "Hanya deskriptif"?** Kesiapan adalah perhitungan deskriptif dari nilai kinerja, masa jabatan, dan rencana terbuka; perhitungan ini tidak pernah menulis promosi. Nilai kinerja dan kesenjangan kompetensi yang hilang menampilkan **Data tidak cukup**.
**Bagaimana cara mengubah bahasa antarmuka?** Gunakan **Pengaturan → Tampilan → Bahasa** (`English` atau `Bahasa Indonesia`) atau pengalih bahasa di bilah atas; pilihan disimpan dalam cookie `locale` dan langsung memperbarui navigasi serta pesan.
