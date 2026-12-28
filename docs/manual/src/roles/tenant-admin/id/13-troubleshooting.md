# Pemecahan masalah Admin Tenant {#tenant-admin-troubleshooting}

Bab ini mengumpulkan kegagalan khusus peran dan langkah pemulihan untuk Admin
Tenant. Penyebab bersama ada di [Kesalahan umum](#common-errors); dasar
keamanan dan sesi ada di [Masuk ke aplikasi](#login). Setiap kode di bawah
dikembalikan oleh guard halaman, server action, amplop kesalahan `/api/v1`, atau
alur Better Auth.

## 403 dan batas akses {#tenant-admin-403}

::: table {#tbl-ta-403 caption="Kasus 403 dan batas akses"}

| Gejala                                                                                                                                     | Kemungkinan penyebab                                                                                            | Yang harus dilakukan                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Dialihkan ke `/403` pada `/approvals`                                                                                                      | Peran tidak memiliki token `APPROVAL_PERMISSIONS` mana pun; halaman mengalihkan meski item sidebar tersembunyi  | Jangan pakai Persetujuan dengan peran ini; minta Admin Platform atau peran penyetuju                                                           |
| Dialihkan ke `/403` pada `/organization?tab=positions`                                                                                     | URL langsung tanpa `hris.position.read`; tab tersembunyi                                                        | Gunakan tab Struktur organisasi atau Data master; jabatan di luar peran ini                                                                    |
| Dialihkan ke `/403` pada `/reports/employee.directory`                                                                                     | Definisi laporan butuh `hris.employee.read` (tidak dipegang)                                                    | Buka salah satu dari empat laporan terlihat: `employee.headcount`, `performance.rating_distribution`, `identity.access_review`, `audit.events` |
| Dialihkan ke `/403` pada `/people`, `/attendance`, `/payroll`, `/hiring/*`, `/performance/*`, `/me/profile`, `/me/leave`, `/me/payslips`   | Token guard halaman tidak ada untuk peran ini                                                                   | Gunakan layar yang diizinkan peran; `/settings/*` mencakup profil mandiri                                                                      |
| Dialihkan ke `/login?next=…`                                                                                                               | Tidak ada cookie sesi, sesi kedaluwarsa, atau akun ditangguhkan                                                 | Masuk lagi; akun yang ditangguhkan tidak dapat membuat sesi                                                                                    |
| JSON 403 pada `/api/v1/positions`, `/employees`, `/attendance`, `/payroll`, `/performance`, `/hiring/vacancies`, `/notification-templates` | Token izin tidak ada; kode respons `FORBIDDEN_SCOPE` dengan `X-Request-Id`                                      | Periksa matriks izin di [Halaman yang dapat dijangkau](#tenant-admin-pages) dan pakai hanya keluarga API terjangkau                            |
| `errors.forbidden` saat mengubah akun Admin Platform                                                                                       | Target `accountType = PLATFORM_ADMIN` dan aktor bukan Admin Platform                                            | Minta Admin Platform mengubah akun tersebut                                                                                                    |
| `errors.forbidden` saat menetapkan peran `HRIS-ROLE-001`                                                                                   | Hanya Admin Platform yang boleh memberikan peran platform                                                       | Tetapkan peran yang sesuai tenant                                                                                                              |
| `errors.forbidden` saat memilih cakupan `GROUP`                                                                                            | Cakupan aktor `TENANT`; cakupan `GROUP` butuh aktor berlingkup GROUP                                            | Gunakan `OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, atau `TENANT`                                                                        |
| `SELF_ESCALATION_FORBIDDEN`                                                                                                                | Mencoba menetapkan peran ke akun sendiri atau menambah izin ke peran yang dipegang aktor yang tidak dimilikinya | Gunakan peran admin tenant untuk perubahan admin; jangan menetapkan ke diri sendiri                                                            |
| `immutableRole` pada mutasi peran                                                                                                          | Target peran sistem (`HRIS-ROLE-001`…`011`)                                                                     | Buat peran tenant dengan kode `CUSTOM_` sebagai gantinya                                                                                       |
| `roleInUse` / tombol Hapus peran nonaktif                                                                                                  | Peran ditetapkan ke minimal satu pengguna (misalnya `LEAVE_HR_HEAD` punya satu penetapan)                       | Cabut penetapan peran terlebih dahulu atau biarkan peran tetap ada                                                                             |
| `FORBIDDEN_SCOPE` pada endpoint kandidat publik                                                                                            | Masuk sebagai Admin Tenant (akun staf), bukan akun `CANDIDATE` tenant                                           | Gunakan halaman publik untuk menelusuri; aksi kandidat butuh sesi kandidat                                                                     |
| Pengalihan 307 dari `/careers/foo.bar`                                                                                                     | Path di luar pola proxy publik dan tidak ada cookie sesi                                                        | Gunakan slug tenant valid seperti `STC`; tenant tak dikenal berformat valid menghasilkan 404                                                   |
| Halaman 404 untuk `/admin/roles/DOES_NOT_EXIST` atau `/reports/does.not.exist`                                                             | Id peran atau kunci laporan tak dikenal (kunci laporan memakai titik seperti `employee.headcount`)              | Buka data dari baris daftarnya                                                                                                                 |
| JSON 404 `NOT_FOUND` pada `/api/v1/workflows/does-not-exist`                                                                               | Instans alur kerja tak dikenal atau di luar tenant                                                              | Gunakan id alur kerja tenant Anda; id lintas tenant gagal tertutup                                                                             |
| `TENANT_SCOPE_VIOLATION` pada API atau action                                                                                              | Data milik tenant lain (`TCN`, `TCL`)                                                                           | Tetap di tenant `STC`; peran tidak dapat melintasi tenant                                                                                      |
| Daftar kosong alih-alih kesalahan                                                                                                          | Filter cakupan menghasilkan nol baris (misalnya tenant tanpa catatan cocok)                                     | Periksa cakupan aktif di `/admin/access`; jangan mengharapkan data lintas tenant                                                               |

:::

## Keadaan kosong dan nonaktif {#tenant-admin-empty}

::: table {#tbl-ta-empty caption="Keadaan kosong dan cara memulihkannya"}

| Layar                         | Teks kosong                                         | Penyebab                                                                      | Pemulihan                                                                                    |
| ----------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Pengguna                      | Tidak ada pengguna yang cocok dengan filter.        | Kombinasi filter menghasilkan nol baris                                       | Pilih **Hapus** atau longgarkan Status / Tipe akun                                           |
| Pengguna (tanpa baris)        | Tidak ada pengguna yang cocok dengan filter.        | Tidak ada akun dalam cakupan tenant                                           | Buat pengguna pertama dengan **Buat pengguna**                                               |
| Peran                         | Belum ada peran.                                    | Tidak ada peran terlihat dalam cakupan tenant                                 | Jalankan `make db-seed`; peran sistem bersama selalu terlihat                                |
| Detail peran                  | Peran ini tidak memiliki izin.                      | Peran tenant tanpa baris izin (tidak mungkin lewat formulir)                  | Ubah peran dan pilih minimal satu izin                                                       |
| Cakupan akses                 | Belum ada cakupan akses.                            | Daftar cakupan kosong untuk tenant `STC`                                      | Buat hibah pertama dengan **Hibah akses baru**                                               |
| Log audit                     | Tidak ada peristiwa audit yang cocok dengan filter. | Seed bersih tidak memiliki peristiwa audit; filter mengecualikan semua baris  | Hapus filter; peristiwa muncul setelah tindakan beraudit                                     |
| Struktur organisasi           | Belum ada unit organisasi                           | Struktur kosong dalam cakupan perusahaan                                      | Gunakan **Unit baru**; seed membuat ENG, PLATFORM, PRODUCT, PLATFORM_TEAM, PRODUCT_TEAM      |
| Data master (Kategori peran)  | Belum ada nilai master untuk tipe ini               | `ROLE_CATEGORY` memiliki nol nilai seed                                       | Ganti **Tipe** ke Keluarga jabatan, Level, Grade, Jenis kepegawaian, atau Status kepegawaian |
| Katalog laporan               | Tidak ada laporan yang tersedia                     | Tidak ada izin laporan atau katalog cocok                                     | Pastikan `hris.report.view`; buka `/reports` lagi                                            |
| Tinjauan akses identitas      | Tidak ada baris yang cocok                          | Filter mengecualikan semua baris dalam cakupan                                | Pilih **Hapus filter** atau **Atur ulang**                                                   |
| Distribusi rating kinerja     | Tidak ada baris yang cocok                          | Tidak ada siklus atau rating kinerja pada seed                                | Hapus filter; seed tidak memiliki siklus kinerja                                             |
| Laporan Peristiwa audit       | Tidak ada baris yang cocok                          | Seed bersih memiliki nol baris audit                                          | Hapus filter setelah melakukan tindakan beraudit                                             |
| Tampilan tersimpan            | Belum ada tampilan tersimpan                        | Tidak ada kombinasi filter tersimpan untuk laporan                            | Pilih **Simpan tampilan** untuk membuatnya                                                   |
| Ekspor                        | Belum ada pekerjaan ekspor                          | Seed bersih tidak memiliki pekerjaan ekspor                                   | Minta ekspor dari laporan atau **Minta ekspor**                                              |
| Notifikasi                    | Tidak ada notifikasi                                | Seed bersih tidak memiliki pesan dalam aplikasi; Tandai semua dibaca nonaktif | Tunggu peristiwa yang memakai templat dalam aplikasi                                         |
| Koreksi kehadiran saya        | Belum ada permintaan koreksi.                       | Tidak ada permintaan koreksi untuk karyawan tertaut                           | Ajukan koreksi dengan formulir                                                               |
| Kehadiran saya (tanpa tautan) | Belum ada data karyawan tertaut                     | Akun tidak tertaut lewat email ke data karyawan                               | Akun seed tertaut ke `STC-00002`; hubungi HR jika berubah                                    |
| Daftar karier publik          | Belum ada posisi terbuka                            | Seed tidak memiliki lowongan OPEN                                             | Publikasikan lowongan dengan peran rekrutmen; daftar publik merendernya                      |
| Profil kandidat (staf)        | Akun kandidat diperlukan                            | Akun yang masuk bukan `CANDIDATE`                                             | Masuk dengan akun kandidat untuk melihat data kandidat                                       |

:::

## Pesan validasi formulir {#tenant-admin-validation}

::: table {#tbl-ta-validation caption="Pesan validasi dan pemulihan"}

| Bidang / konteks            | Kunci                            | Pesan (ID)                                                                | Pemulihan                                                           |
| --------------------------- | -------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Kontrol wajib apa pun       | `validation.required`            | Kolom ini wajib diisi.                                                    | Isi kolom wajib                                                     |
| Bidang email                | `validation.email`               | Masukkan alamat email yang valid.                                         | Pakai format `tenant.admin@example.com`                             |
| Bidang nama                 | `validation.nameLength`          | Nama harus antara 2 dan 120 karakter.                                     | Gunakan 2–120 karakter                                              |
| Batas panjang teks          | `validation.maxLength`           | Nilai ini terlalu panjang.                                                | Perpendek nilai                                                     |
| Kode peran tenant           | `validation.roleCode`            | Gunakan kode yang diawali CUSTOM_ (huruf besar, angka, dan garis bawah).  | Pakai `CUSTOM_` ditambah 2–48 huruf besar, angka, atau garis bawah  |
| Izin peran                  | `validation.permissionsRequired` | Pilih minimal satu izin.                                                  | Pilih minimal satu izin di pemilih                                  |
| Tipe akun                   | `validation.invalidAccountType`  | Pilih tipe akun yang valid.                                               | Pilih salah satu dari 12 tipe akun seed                             |
| Tipe cakupan                | `validation.invalidScopeType`    | Pilih tipe cakupan yang valid.                                            | Pilih `OWN` sampai `TENANT`; `GROUP` ditolak server                 |
| Target cakupan              | `validation.scopeTarget`         | Tipe cakupan ini tidak menerima perusahaan atau unit organisasi terpilih. | Departemen butuh unit; tenant/grup tanpa target; lainnya tanpa unit |
| Jendela berlaku             | `validation.effectiveWindow`     | Tanggal berakhir harus setelah tanggal mulai.                             | Kosongkan tanggal akhir atau pilih tanggal lebih lambat             |
| Status akses                | `validation.invalidStatus`       | Pilih status yang valid.                                                  | Gunakan Aktif, Ditangguhkan, atau Dicabut                           |
| Kata sandi awal             | `validation.passwordLength`      | Kata sandi harus antara 8 dan 128 karakter.                               | Gunakan 8–128 karakter atau biarkan kosong                          |
| Konfirmasi kata sandi       | `validation.passwordMismatch`    | Kata sandi tidak cocok.                                                   | Ketik ulang konfirmasi                                              |
| Email profil diubah         | `errors.emailInUse`              | Email itu sudah dipakai.                                                  | Pilih email yang belum dipakai                                      |
| Tautan karyawan buat        | `errors.EMPLOYEE_EMAIL_MISMATCH` | Email harus cocok dengan email pribadi karyawan yang dipilih.             | Gunakan `tenant.admin@example.com` atau tanpa tautan karyawan       |
| Peringkat master organisasi | `organization.field.invalidRank` | Peringkat harus berupa bilangan bulat.                                    | Masukkan bilangan bulat atau biarkan kosong                         |
| Telepon pengaturan          | `validation.maxLength`           | Nilai ini terlalu panjang.                                                | Telepon maksimal 40 karakter                                        |

:::

## Kode kesalahan — identitas, peran, dan akses {#tenant-admin-errors-identity}

::: table {#tbl-ta-errors-1 caption="Kode kesalahan identitas, peran, akses, dan sesi"}

| Kode                             | Pesan (ID)                                                                    | Pemulihan                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `SELF_ESCALATION_FORBIDDEN`      | Anda tidak dapat memberikan peran atau izin tambahan untuk diri sendiri.      | Jangan tetapkan peran ke diri sendiri atau tambah izin yang tidak dimiliki    |
| `SEPARATION_OF_DUTIES_VIOLATION` | Pengguna yang sama tidak dapat melakukan langkah yang dipisahkan ini.         | Tidak terjangkau di layar tenant; langkah penggajian terpisah di luar cakupan |
| `CANNOT_MODIFY_SELF`             | Anda tidak dapat melakukan aksi ini pada akun sendiri.                        | Minta admin lain untuk perubahan tipe akun atau status milik sendiri          |
| `CANNOT_IMPERSONATE_SELF`        | Anda tidak dapat menyamar sebagai akun sendiri.                               | Penyamaran tidak tersedia untuk peran ini                                     |
| `IMPERSONATION_ACTIVE`           | Sesi penyamaran aktif sudah ada untuk pengguna ini.                           | Tidak terjangkau: `hris.identity.impersonate` tidak dipegang                  |
| `IMPERSONATION_INACTIVE_TARGET`  | Hanya akun aktif yang dapat disamarkan.                                       | Tidak terjangkau: `hris.identity.impersonate` tidak dipegang                  |
| `immutableRole`                  | Peran superadmin dilindungi.                                                  | Peran sistem dibagikan dan baca-saja; buat peran tenant `CUSTOM_`             |
| `defaultRole`                    | Peran pengguna default tidak bisa diganti namanya atau dihapus.               | Peran Karyawan dilindungi; jangan jadikan target                              |
| `roleInUse`                      | Peran ini masih dipakai pengguna dan tidak bisa dihapus.                      | Cabut penetapan sebelum menghapus; Leave HR Head saat ini punya satu pengguna |
| `ROLE_CODE_IN_USE`               | Kode peran itu sudah dipakai di tenant ini.                                   | Pilih kode `CUSTOM_` berbeda di tenant `STC`                                  |
| `ROLE_ALREADY_ASSIGNED`          | Peran ini sudah ditetapkan ke pengguna.                                       | Pilih peran atau perusahaan/jendela berbeda                                   |
| `ROLE_ALREADY_REVOKED`           | Penetapan peran ini sudah dicabut.                                            | Muat ulang baris pengguna; buka penetapan terbuka saja                        |
| `userNotFound` / `roleNotFound`  | Pengguna tidak ditemukan. / Peran tidak ditemukan.                            | Muat ulang daftar; pilih baris di dalam tenant `STC`                          |
| `INVALID_COMPANY`                | Pilih perusahaan yang valid.                                                  | Gunakan perusahaan `STC` yang ditawarkan formulir                             |
| `INVALID_PERMISSION`             | Satu atau lebih izin tidak valid.                                             | Gunakan kunci izin dari pemilih katalog                                       |
| `INVALID_SCOPE_COMPANY`          | Perusahaan terpilih tidak valid untuk tenant pengguna ini.                    | Pilih perusahaan di dalam tenant pengguna target                              |
| `INVALID_SCOPE_ORG_UNIT`         | Unit organisasi terpilih tidak valid untuk tenant pengguna ini.               | Pilih unit di dalam tenant dan perusahaan pengguna target                     |
| `UNAUTHORIZED`                   | Masuk untuk melanjutkan.                                                      | Masuk lagi; sesi mungkin kedaluwarsa                                          |
| `SESSION_REVOKED`                | Sesi telah dicabut.                                                           | Masuk lagi; akun mungkin ditangguhkan                                         |
| `FORBIDDEN_SCOPE`                | Peran atau cakupan data Anda tidak mencakup aksi ini.                         | Periksa matriks izin dan batas `STC` yang diselesaikan                        |
| `TENANT_SCOPE_VIOLATION`         | Catatan ini milik tenant lain.                                                | Gunakan sesi di tenant catatan; tetap di `STC`                                |
| `IDEMPOTENCY_CONFLICT`           | Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi.        | Gunakan `Idempotency-Key` baru untuk payload baru                             |
| `CONFLICT_STATE`                 | Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi. | Muat ulang halaman dan terapkan ulang aksi                                    |
| `VALIDATION_FAILED`              | Beberapa isian tidak valid. Periksa kolom yang ditandai.                      | Perbaiki bidang yang ditandai pada peta `fields` kesalahan                    |
| `NOT_FOUND`                      | Data yang diminta tidak ditemukan.                                            | Muat ulang daftar; buka data dari baris daftarnya                             |
| `RATE_LIMITED`                   | Terlalu banyak permintaan.                                                    | Tunggu jendela pembatasan sebelum mencoba lagi                                |

:::

## Kode kesalahan — organisasi dan data master {#tenant-admin-errors-org}

::: table {#tbl-ta-errors-2 caption="Kode kesalahan organisasi dan data master"}

| Kode                             | Pesan (ID)                                                   | Pemulihan                                                                                  |
| -------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `ORG_CYCLE_DETECTED`             | Hierarki organisasi akan membentuk siklus.                   | Pilih induk di luar subpohon unit                                                          |
| `ORG_DEPTH_EXCEEDED`             | Hierarki organisasi melebihi kedalaman maksimum.             | Pindahkan unit ke induk lebih dangkal atau naikkan `ORGANIZATION.max_org_depth` via config |
| `ORG_UNIT_CODE_CONFLICT`         | Unit organisasi dengan kode ini sudah ada.                   | Gunakan kode unik dalam perusahaan                                                         |
| `MASTER_IN_USE`                  | Nilai master masih dipakai dan tidak dapat diarsipkan.       | Hapus rujukan atau nonaktifkan sebagai gantinya                                            |
| `ASSIGNMENT_CONFLICT`            | Sudah ada penetapan atasan yang bertentangan.                | Tidak terjangkau di layar tenant; penetapan atasan di luar cakupan                         |
| `EMPLOYEE_DUPLICATE`             | Karyawan dengan kontak ini sudah ada.                        | Layar orang di luar cakupan; API create mengembalikan ini jika duplikat                    |
| `EMPLOYEE_CODE_CONFLICT`         | Tidak dapat menentukan kode karyawan unik. Coba lagi.        | Coba lagi; penomoran hanya layanan untuk peran ini                                         |
| `MANAGER_INACTIVE`               | Atasan yang dipilih tidak aktif.                             | Tidak terjangkau di layar tenant; pilih atasan aktif di tempat lain                        |
| `SELF_MANAGER_INVALID`           | Karyawan tidak dapat menjadi atasannya sendiri.              | Tidak terjangkau di layar tenant                                                           |
| `organization.field.invalidRank` | Peringkat harus berupa bilangan bulat.                       | Masukkan peringkat bilangan bulat atau biarkan kosong                                      |
| `VALIDATION_FAILED`              | Beberapa kolom tidak valid. Periksa nilainya lalu coba lagi. | Perbaiki bidang yang ditandai formulir organisasi                                          |
| `NOT_FOUND`                      | Data tersebut sudah tidak ada.                               | Muat ulang struktur atau tabel master                                                      |

:::

## Kode kesalahan — pelaporan, ekspor, dan keamanan {#tenant-admin-errors-reporting}

::: table {#tbl-ta-errors-3 caption="Kode kesalahan pelaporan, ekspor, pengaturan, dan keamanan"}

| Kode                         | Pesan (ID)                                             | Pemulihan                                                              |
| ---------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------- |
| `REPORT_NOT_FOUND`           | Laporan tidak ditemukan.                               | Buka laporan dari `/reports`; kunci memakai titik                      |
| `FILTER_NOT_ALLOWED`         | Satu atau lebih filter laporan tidak diizinkan.        | Gunakan hanya filter yang tercantum untuk laporan itu                  |
| `RANGE_TOO_LARGE`            | Rentang tanggal yang diminta terlalu besar.            | Persempit rentang tanggal                                              |
| `REPORT_VIEW_CONFLICT`       | Tampilan tersimpan dengan nama ini sudah ada.          | Pilih nama tampilan berbeda                                            |
| `EXPORT_NOT_READY`           | Artefak ekspor belum siap.                             | Tunggu status Siap lalu unduh                                          |
| `EXPORT_EXPIRED`             | Artefak ekspor sudah kedaluwarsa.                      | Minta pekerjaan ekspor baru                                            |
| `EXPORT_FORMAT_UNSUPPORTED`  | Hanya ekspor CSV dan HTML yang didukung.               | Pilih CSV atau HTML                                                    |
| `URL_EXPIRED`                | Tautan unduhan sudah kedaluwarsa. Siapkan tautan baru. | Buat token unduhan baru dari Ekspor                                    |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | Jenis dokumen ini tidak diizinkan.                     | Pilih jenis dokumen yang diizinkan                                     |
| `errors.incorrectPassword`   | Kata sandi Anda salah.                                 | Masukkan kata sandi akun saat ini; pakai `/forgot-password` jika lupa  |
| `errors.emailInUse`          | Email itu sudah dipakai.                               | Pilih email yang belum dipakai di profil atau ubah pengguna            |
| `errors.invalidCode`         | Kode itu tidak valid.                                  | Pindai ulang QR atau pakai kode cadangan; periksa waktu perangkat      |
| `errors.twoFactorNotEnabled` | Autentikasi dua faktor belum aktif.                    | Hanya nonaktifkan saat 2FA sudah aktif                                 |
| `errors.smtpNotConfigured`   | Email belum dikonfigurasi.                             | Atur variabel transport SMTP; notifikasi dalam aplikasi tetap berjalan |
| `errors.accountInactive`     | Akun Anda tidak aktif.                                 | Minta administrator mengaktifkan akun                                  |
| `errors.tooManyRequests`     | Terlalu banyak percobaan. Coba lagi nanti.             | Tunggu jendela pembatasan autentikasi                                  |

:::

## Kode kesalahan — kehadiran mandiri dan dokumen {#tenant-admin-errors-self}

::: table {#tbl-ta-errors-4 caption="Kode kesalahan layanan kehadiran mandiri dan API"}

| Kode                         | Pesan (ID)                                                               | Pemulihan                                                                          |
| ---------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `CORRECTION_ALREADY_EXISTS`  | Koreksi sudah ada untuk catatan absensi ini.                             | Ubah atau batalkan permintaan koreksi yang ada terlebih dahulu                     |
| `CORRECTION_WINDOW_EXPIRED`  | Jendela koreksi absensi sudah berakhir.                                  | Ajukan dalam `ATTENDANCE.correction_window_days` (7 hari pada seed)                |
| `CAMERA_PERMISSION_REQUIRED` | Foto kamera wajib untuk absen ini.                                       | Lampirkan foto sebelum Check-in atau Check-out                                     |
| `GEOFENCE_NOT_CONFIGURED`    | Tidak ada geofence yang dikonfigurasi untuk lokasi ini.                  | Gunakan WFH jika diizinkan atau minta admin kehadiran mengonfigurasi lokasi        |
| `OUTSIDE_GEOFENCE`           | Lokasi absen berada di luar geofence lokasi.                             | Absen di dalam radius lokasi atau beralih ke WFH saat memenuhi syarat              |
| `WFH_NOT_ELIGIBLE`           | Karyawan tidak memenuhi syarat untuk bekerja dari rumah.                 | Gunakan mode WFO                                                                   |
| `WFH_QUOTA_EXCEEDED`         | Kuota bekerja dari rumah bulanan sudah habis.                            | Gunakan WFO atau tunggu periode kuota berikutnya                                   |
| `NO_OPEN_CHECK_IN`           | Tidak ada check-in yang masih terbuka.                                   | Check-in sebelum check-out                                                         |
| `VALIDATION_FAILED`          | Beberapa isian tidak valid.                                              | Periksa koordinat (lintang −90 sampai 90, bujur −180 sampai 180), foto, dan alasan |
| Kesalahan UI koordinat       | Masukkan lintang (-90 sampai 90) dan bujur (-180 sampai 180) yang valid. | Pemeriksaan klien sebelum permintaan absen                                         |
| Kesalahan lokasi UI          | Lokasi tidak dapat diambil. Izinkan akses lokasi lalu coba lagi.         | Izinkan geolokasi atau masukkan koordinat secara manual                            |
| Kesalahan foto UI            | Ambil atau pilih foto sebelum absen.                                     | Lampirkan foto saat kebijakan kehadiran mewajibkannya                              |
| `WORKFLOW_TYPE_UNDEFINED`    | Jenis alur kerja tidak memiliki definisi aktif.                          | Publikasikan definisi melalui `/api/v1/workflow-definitions` terlebih dahulu       |
| `PIPELINE_CONFIG_INVALID`    | Konfigurasi pipeline atau scorecard lowongan tidak valid.                | Berikan array tahap termasuk `APPLIED` dan `HIRED`                                 |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | Jenis dokumen ini tidak diizinkan.                                       | Gunakan kode jenis dokumen yang diizinkan                                          |
| `INVALID_CURSOR`             | Kursor halaman tidak valid.                                              | Daftar kembali ke halaman pertama; terapkan ulang filter                           |

:::

## FAQ {#tenant-admin-faq}

- **Mengapa saya tidak dapat menyamar sebagai pengguna?** Peran
  `HRIS-ROLE-002` tidak memuat `hris.identity.impersonate`. Tidak ada aksi baris
  Samar dan tidak ada kartu sesi aktif; server menolak aksi. Minta Admin
  Platform jika penyamaran diperlukan.
- **Mengapa kolom Karyawan disamarkan `••••`?** Admin Tenant tidak memiliki
  `hris.employee.update` (dan `hris.employee.read`), sehingga kode karyawan
  disamarkan untuk semua pengguna kecuali data milik aktor `STC-00002`.
- **Mengapa `/organization?tab=positions` mengalihkan ke `/403`?** Jabatan
  membutuhkan `hris.position.read`, yang tidak dipegang peran ini. Hanya tab
  Struktur organisasi dan Data master yang dirender.
- **Mengapa saya hanya melihat empat laporan?** Katalog memfilter definisi
  laporan berdasarkan izin aktor. `employee.headcount` dan
  `performance.rating_distribution` butuh `hris.report.view`;
  `identity.access_review` butuh `hris.identity.user.read` atau
  `hris.audit.read`; `audit.events` butuh `hris.audit.read`. Sembilan definisi
  lain butuh token karyawan, kehadiran, cuti, penggajian, rekrutmen, atau
  kompetensi yang tidak dimiliki peran.
- **Mengapa kolom Rating disamarkan pada Distribusi rating kinerja?** Kolom
  `rating` membutuhkan `hris.performance.cycle.read`; peran melihat definisi
  laporannya tetapi kolom itu dihilangkan dan dicantumkan di peringatan
  penyamaran.
- **Mengapa saya tidak dapat memberikan cakupan akses `GROUP`?** Cakupan aktor
  `TENANT`; server menolak `GROUP` untuk aktor tanpa cakupan grup. Cakupan
  `GROUP` milik Admin Platform terlihat di daftar tetapi tidak dapat dibuat
  ulang atau diperluas oleh peran ini.
- **Mengapa saya tidak dapat mengubah atau menghapus peran sistem?** Sebelas
  peran `HRIS-ROLE-001` … `HRIS-ROLE-011` dibagikan ke semua tenant. UI
  menyembunyikan ubah dan hapus dan server mengembalikan `immutableRole`. Buat
  peran tenant dengan kode `CUSTOM_` sebagai gantinya.
- **Mengapa saya tidak dapat menghapus `LEAVE_HR_HEAD`?** Peran itu ditetapkan
  ke `hr.head@example.com`; tombol Hapus nonaktif (`roleInUse`) sampai
  penetapannya dicabut.
- **Mengapa dasbor menampilkan 12 pengguna padahal cakupan saya satu tenant?**
  Kedua belas pengguna demo seed milik tenant `STC`, dan kueri dasbor pada build
  ini mengagregasi dataset seed tanpa memfilter aktor. Halaman Pengguna dan
  daftar API berlingkup tenant.
- **Mengapa saya tidak melihat peristiwa audit?** Seed bersih memiliki nol baris
  audit. Lakukan tindakan beraudit (buat pengguna, tetapkan peran, berikan
  cakupan, ubah nilai master, perbarui config) lalu muat ulang `/admin/audit`.
- **Di mana saya mengubah konfigurasi, definisi alur kerja, atau pengaturan
  portal karier?** Melalui `/api/v1/config`, `/api/v1/workflow-definitions`, dan
  `/api/v1/hiring/config`; tidak ada layar khusus. Lihat [API administrasi
  tenant](#tenant-admin-api-tasks) dan [Kemampuan tenant](#tenant-admin-capabilities).
- **Mengapa `/approvals` mengalihkan ke `/403`?** Halaman membutuhkan salah satu
  dari empat izin persetujuan (`hris.leave.approve`,
  `hris.attendance.correction.approve`, `hris.developmentplan.approve`,
  `hris.payroll.run.approve`). CLI cakupan statis menandai halaman tanpa guard
  karena pemeriksaannya memakai daftar konstanta, tetapi halaman langsung
  menolak peran ini.
- **Mengapa saya dapat membuka `/me/attendance` dan `/me/attendance/corrections`
  tanpa navigasi Saya?** Halaman tersebut tidak mengalihkan saat token
  self/kehadiran tidak ada; halaman menyelesaikan karyawan tertaut `STC-00002`,
  menampilkan kartu Today dan formulir koreksi, serta menyembunyikan riwayat dan
  kuota cuti. Keduanya permukaan khusus sesi langsung.
- **Apa yang terjadi saat saya menangguhkan pengguna?** Status menjadi
  `SUSPENDED` dan semua sesi pengguna langsung dihapus; masuk ditolak sampai
  akun diaktifkan kembali. Mencabut adalah perubahan status permanen dengan
  penghapusan sesi yang sama.
- **Mengapa saya tidak dapat melihat data `TCN` atau `TCL`?** Admin Tenant
  memegang cakupan `TENANT` untuk tenant asal `STC` saja. Pembacaan lintas
  tenant membutuhkan cakupan `GROUP`, yang tidak dimiliki peran ini.
- **Mengapa ekspor saya tidak dapat diunduh?** Pekerjaan masih dalam antrean
  atau berjalan (`EXPORT_NOT_READY`) atau artefaknya kedaluwarsa
  (`EXPORT_EXPIRED`). Muat ulang `/exports` atau minta ekspor baru.
- **Mengapa label kolom laporan tetap berbahasa Inggris pada UI Indonesia?**
  Label kolom laporan di `src/messages/id.json` di-seed dalam bahasa Inggris;
  panduan ini mengutip teks antarmuka sebenarnya untuk setiap locale agar
  operator dapat mencocokkan layar dengan tepat.
