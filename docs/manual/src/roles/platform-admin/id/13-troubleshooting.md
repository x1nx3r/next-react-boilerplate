# Pemecahan masalah Admin Platform {#platform-admin-troubleshooting}

Bab ini mengumpulkan kegagalan khusus peran dan langkah pemulihan untuk Admin Platform. Penyebab bersama ada di [Kesalahan umum](#common-errors); dasar keamanan dan sesi ada di [Masuk ke aplikasi](#login). Setiap kode di bawah dikembalikan oleh penjaga halaman, aksi server, atau amplop kesalahan `/api/v1`.

## 403 dan batas akses {#platform-admin-403}

::: table {#tbl-pa-403 caption="Kasus 403 dan batas"}

| Gejala                                   | Kemungkinan penyebab                                                                                                            | Yang harus dilakukan                                                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Dialihkan ke `/403` di `/admin/users`    | Kumpulan izin aktif lacks `hris.identity.user.read` (misalnya penetapan peran kedaluwarsa)                                      | Jalankan ulang `node scripts/manual/coverage.mjs --role platform-admin`; periksa `effectiveFrom`/`effectiveTo` penetapan peran di Pengguna |
| Dialihkan ke `/login?next=…`             | Tidak ada cookie sesi atau sesi kedaluwarsa                                                                                     | Masuk lagi; `proxy.ts` mengalihkan kembali ke jalur yang diminta setelah masuk                                                             |
| Halaman 403 setelah perubahan izin       | Penetapan peran berubah atau peran tenant diubah                                                                                | Tunggu permintaan berikutnya; keluar dan masuk lagi jika menu klien masih basi                                                             |
| 403 untuk akun kandidat                  | Akun `CANDIDATE` hanya portal dan tidak dapat memanggil rute internal                                                           | Gunakan akun staf; alur kandidat ada di `/careers/[tenant]`                                                                                |
| Peristiwa audit TCN/TCL tidak terlihat   | Pembacaan audit difilter ke tenant asal STC                                                                                     | Masuk dengan akun bercakupan tenant tersebut; jangan mencoba mengubah cakupan filter                                                       |
| `FORBIDDEN_SCOPE` pada panggilan API     | Token hilang, tenant salah, atau perusahaan di luar cakupan terselesaikan                                                       | Periksa token di [matriks izin](#platform-admin-permissions) dan daftar perusahaan aktor                                                   |
| `TENANT_SCOPE_VIOLATION`                 | Rekaman milik tenant berbeda dari tenant asal aktor                                                                             | Gunakan sesi di tenant tersebut; pembacaan lintas tenant memerlukan konteks tenant pemilik                                                 |
| Keputusan ditolak pada tugas persetujuan | Tugas tidak ditugaskan kepada Anda atau jendela delegasi tidak aktif                                                            | Buka **Persetujuan**; hanya tugas yang ditugaskan menampilkan **Tinjau**. Minta manajer pemohon atau tetapkan delegasi                     |
| Penulisan diblokir saat penyamaran       | Penyamaran hanya baca (`READ_ONLY`) menolak mutasi                                                                              | Hentikan sesi dan mulai sesi `READ_WRITE` dengan justifikasi jika kebijakan mengizinkan                                                    |
| Kartu 404 alih-alih peran atau laporan   | ID `/admin/roles/[id]` atau kunci `/reports/[key]` tidak dikenal (misalnya `employee_directory` alih-alih `employee.directory`) | Buka rekaman dari daftar; kunci laporan memakai titik (`employee.directory`)                                                               |

:::

## Status kosong dan nonaktif {#platform-admin-empty}

::: table {#tbl-pa-empty caption="Status kosong dan cara memulihkan"}

| Layar               | Teks kosong                                         | Sebab                                                                          | Pemulihan                                                                 |
| ------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Pengguna            | Tidak ada pengguna yang cocok dengan filter.        | Kombinasi filter menghasilkan nol baris; hapus filter                          | Pilih **Hapus** atau perluas Status/Tipe akun                             |
| Peran               | Belum ada peran.                                    | Tidak ada peran terlihat dalam cakupan tenant                                  | Jalankan `make db-seed`; peran sistem dibagikan dan selalu terlihat       |
| Detail peran        | Peran ini tidak memiliki izin.                      | Peran tenant disimpan tanpa baris izin                                         | Ubah peran dan pilih minimal satu izin                                    |
| Cakupan akses       | Belum ada cakupan akses.                            | Daftar cakupan kosong untuk batas tenant terselesaikan                         | Buat hibah pertama dengan **Hibah akses baru**                            |
| Log audit           | Tidak ada peristiwa audit yang cocok dengan filter. | Seed bersih punya nol peristiwa audit; atau filter mengecualikan semua baris   | Hapus filter; peristiwa muncul setelah aksi teraudit                      |
| Struktur organisasi | Belum ada unit organisasi                           | Struktur kosong dalam cakupan perusahaan                                       | Gunakan **Unit baru**; seed membuat ENG/PLATFORM/PRODUCT di STC           |
| Jabatan             | Belum ada jabatan                                   | Tidak ada jabatan dalam cakupan                                                | Gunakan **Jabatan baru**; seed membuat lima jabatan STC                   |
| Data master         | Belum ada nilai master untuk tipe ini               | Tipe terpilih tidak memiliki baris                                             | Ganti **Tipe**; seed mencakup JOB_FAMILY, LEVEL, GRADE, EMPLOYMENT_*      |
| Katalog laporan     | Tidak ada laporan tersedia                          | Tidak ada izin laporan atau kecocokan katalog                                  | Pastikan `hris.report.view`; buka `/reports` lagi                         |
| Detail laporan      | Tidak ada baris yang cocok                          | Filter mengecualikan semua baris sesuai cakupan                                | Pilih **Hapus filter** atau **Atur ulang**                                |
| Tampilan tersimpan  | Belum ada tampilan tersimpan                        | Tidak ada kombinasi filter tersimpan untuk laporan                             | Pilih **Simpan tampilan** untuk membuatnya                                |
| Ekspor              | Belum ada pekerjaan ekspor                          | Seed bersih tidak punya pekerjaan ekspor                                       | Minta ekspor dari laporan atau **Minta ekspor**                           |
| Notifikasi          | Tidak ada notifikasi                                | Seed bersih tidak punya pesan dalam aplikasi; **Tandai semua dibaca** nonaktif | Tunggu peristiwa yang memakai templat dalam aplikasi                      |
| Persetujuan         | Tidak ada persetujuan untuk ditinjau                | Tidak ada tugas menunggu yang ditugaskan kepada aktor                          | Tugas muncul saat permintaan merutekan langkah ke Anda atau delegasi Anda |

:::

## Pesan validasi formulir {#platform-admin-validation}

::: table {#tbl-pa-validation caption="Pesan validasi dan pemulihan"}

| Kolom                 | Kunci                                 | Pesan (ID)                                                                | Pemulihan                                                                |
| --------------------- | ------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Kolom wajib           | `validation.required`                 | Kolom ini wajib diisi.                                                    | Isi input yang ditandai sebelum mengirim                                 |
| Format email          | `validation.email`                    | Masukkan alamat email yang valid.                                         | Gunakan pola hasil seed seperti `employee@example.com`                   |
| Panjang nama          | `validation.nameLength`               | Nama harus antara 2 dan 120 karakter.                                     | Masukkan 2–120 karakter                                                  |
| Kode peran            | `validation.roleCode`                 | Gunakan kode yang diawali CUSTOM_ (huruf besar, angka, dan garis bawah).  | Contoh: `CUSTOM_AUDITOR_VIEWER`                                          |
| Nama peran            | `validation.roleName`                 | Gunakan huruf kecil, angka, dan garis bawah saja.                         | Contoh: `audit_viewer`                                                   |
| Izin wajib            | `validation.permissionsRequired`      | Pilih minimal satu izin.                                                  | Centang satu izin di pemilih                                             |
| Target cakupan        | `validation.scopeTarget`              | Tipe cakupan ini tidak menerima perusahaan atau unit organisasi terpilih. | Kosongkan target atau pilih tipe cakupan yang cocok                      |
| Rentang efektif       | `validation.effectiveWindow`          | Tanggal berakhir harus setelah tanggal mulai.                             | Atur `effectiveTo` setelah `effectiveFrom` atau kosongkan                |
| Tipe cakupan          | `validation.invalidScopeType`         | Pilih tipe cakupan yang valid.                                            | Pilih salah satu OWN, DIRECT_REPORTS, DEPARTMENT, COMPANY, TENANT, GROUP |
| Tipe akun             | `validation.invalidAccountType`       | Pilih tipe akun yang valid.                                               | Pilih tipe hasil seed seperti `HRD` atau `EMPLOYEE`                      |
| Alasan penyamaran     | `validation.reasonLength`             | Alasan harus 5 sampai 500 karakter.                                       | Tulis alasan bisnis yang spesifik                                        |
| Durasi penyamaran     | `validation.durationRange`            | Durasi harus antara 1 dan 60 menit.                                       | Gunakan 1–60; default 30                                                 |
| Mode penyamaran       | `validation.invalidImpersonationMode` | Pilih mode penyamaran yang valid.                                         | Pilih `READ_ONLY` kecuali akses tulis disetujui                          |
| Panjang kata sandi    | `validation.passwordLength`           | Kata sandi harus antara 8 dan 128 karakter.                               | Gunakan 8–128 karakter                                                   |
| Konfirmasi kata sandi | `validation.passwordMismatch`         | Kata sandi tidak cocok.                                                   | Ketik ulang kata sandi baru yang sama                                    |
| Peringkat master      | `organization.field.invalidRank`      | Peringkat harus berupa bilangan bulat.                                    | Masukkan bilangan bulat seperti 1, 2, 10                                 |
| Body JSON (API)       | `validation.json`                     | Masukkan JSON yang valid.                                                 | Escape tanda kutip dan kirim objek JSON                                  |

:::

::: table {#tbl-pa-errors-1 caption="Kode kesalahan identitas, peran, dan akses"}

| Kode                             | Pesan                                                              | Pemulihan                                                         |
| -------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| SELF_ESCALATION_FORBIDDEN        | Anda tidak dapat memberi peran atau izin tambahan ke diri sendiri. | Tetapkan peran ke pengguna lain atau minta admin lain             |
| SEPARATION_OF_DUTIES_VIOLATION   | Pengguna yang sama tidak dapat melakukan langkah terpisah ini.     | Gunakan penyetuju berbeda untuk langkah terpisah                  |
| CANNOT_MODIFY_SELF               | Anda tidak dapat melakukan aksi ini pada akun sendiri.             | Gunakan akun admin lain untuk perubahan akun sendiri              |
| CANNOT_IMPERSONATE_SELF          | Anda tidak dapat menyamar sebagai akun sendiri.                    | Pilih target aktif lain                                           |
| IMPERSONATION_ACTIVE             | Sesi penyamaran aktif sudah ada untuk pengguna ini.                | Hentikan sesi yang ada terlebih dahulu                            |
| IMPERSONATION_INACTIVE_TARGET    | Hanya akun aktif yang dapat disamarkan.                            | Aktifkan akun atau pilih target aktif                             |
| EMAIL_IN_USE / errors.emailInUse | Email tersebut sudah dipakai.                                      | Cari email di Pengguna; ubah akun yang ada                        |
| ROLE_CODE_IN_USE                 | Kode peran tersebut sudah dipakai di tenant ini.                   | Pilih kode `CUSTOM_` lain                                         |
| ROLE_ALREADY_ASSIGNED            | Peran ini sudah ditetapkan ke pengguna.                            | Cabut penetapan yang ada atau pilih peran lain                    |
| ROLE_ALREADY_REVOKED             | Penetapan peran ini sudah dicabut.                                 | Muat ulang baris pengguna                                         |
| INVALID_COMPANY                  | Pilih perusahaan yang valid.                                       | Pilih perusahaan dari tenant pengguna atau daftar cakupan grup    |
| INVALID_PERMISSION               | Satu atau lebih izin tidak valid.                                  | Gunakan kunci dari `PERMISSION_REGISTRY`; muat ulang pemilih izin |
| INVALID_SCOPE_COMPANY            | Perusahaan terpilih tidak valid untuk tenant pengguna ini.         | Pilih perusahaan di tenant pengguna                               |
| INVALID_SCOPE_ORG_UNIT           | Unit organisasi terpilih tidak valid untuk tenant pengguna ini.    | Pilih unit di tenant pengguna                                     |
| immutableRole                    | Peran superadmin dilindungi.                                       | Peran sistem tidak dapat diubah atau dihapus; buat peran tenant   |
| defaultRole                      | Peran pengguna default tidak dapat diganti nama atau dihapus.      | Biarkan peran Karyawan tidak berubah                              |
| roleInUse                        | Peran ini ditetapkan ke pengguna dan tidak dapat dihapus.          | Cabut semua penetapan terlebih dahulu                             |
| lastSuperadmin                   | Anda tidak dapat menghapus superadmin terakhir.                    | Tetapkan superadmin lain sebelum menghapus ini                    |

:::

::: table {#tbl-pa-errors-2 caption="Kode kesalahan organisasi, alur kerja, dan platform"}

| Kode                        | Pesan                                                                        | Pemulihan                                                                       |
| --------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| VALIDATION_FAILED           | Beberapa kolom tidak valid. Periksa input yang ditandai.                     | Perbaiki kesalahan kolom; untuk API baca peta `fields`                          |
| NOT_FOUND                   | Rekaman yang diminta tidak ditemukan.                                        | Muat ulang daftar; buka rekaman dari barisnya                                   |
| IDENTITY_ALREADY_REGISTERED | Identitas ini sudah terdaftar.                                               | Cari pengguna yang ada sebelum membuat                                          |
| IDENTITY_AMBIGUOUS          | Kandidat cocok dengan beberapa atau identitas yang bertentangan.             | Selesaikan duplikat di data identitas terlebih dahulu                           |
| ORG_CYCLE_DETECTED          | Unit tidak dapat dipindahkan ke bawah dirinya sendiri atau turunannya.       | Pilih induk di luar subtree unit                                                |
| ORG_DEPTH_EXCEEDED          | Memindahkan unit ke sini akan melebihi kedalaman struktur maksimum.          | Pindahkan ke induk lebih dangkal atau naikkan `max_org_depth` lewat konfigurasi |
| ORG_UNIT_CODE_CONFLICT      | Kode unit tersebut sudah dipakai di perusahaan ini.                          | Gunakan kode unik dalam perusahaan                                              |
| MASTER_IN_USE               | Nilai master sedang dipakai dan tidak dapat diarsipkan.                      | Kosongkan referensi atau nonaktifkan saja                                       |
| EMPLOYEE_CODE_CONFLICT      | Tidak dapat menentukan kode karyawan unik. Coba lagi.                        | Coba lagi; periksa `EmployeeCodeTemplate` aktif                                 |
| EMPLOYMENT_INACTIVE         | Kepegawaian tidak aktif.                                                     | Buka rekaman kepegawaian aktif terlebih dahulu                                  |
| WORKFLOW_TYPE_UNDEFINED     | Jenis alur kerja tidak memiliki definisi aktif.                              | Terbitkan definisi aktif dengan `POST /api/v1/workflow-definitions`             |
| COMMENT_REQUIRED            | Komentar diperlukan untuk aksi ini.                                          | Tambahkan komentar sebelum menolak atau mengembalikan                           |
| SELF_APPROVAL_FORBIDDEN     | Pengaju tidak dapat menyetujui atau finalisasi prosesnya sendiri.            | Minta penyetuju lain memutuskan langkah                                         |
| DELEGATION_CONFLICT         | Delegasi aktif sudah mencakup jendela ini.                                   | Akhiri delegasi tumpang tindih atau ubah tanggalnya                             |
| CONFLICT_STATE              | Perubahan ini bertentangan dengan status saat ini. Muat ulang dan coba lagi. | Muat ulang halaman dan terapkan ulang aksi                                      |
| IDEMPOTENCY_CONFLICT        | Permintaan ini diulang dengan data berbeda. Muat ulang dan coba lagi.        | Gunakan `Idempotency-Key` baru untuk payload baru                               |
| CONFIG_UPDATED              | Aksi audit ditulis saat entri konfigurasi berubah.                           | Pastikan entri dengan `GET /api/v1/config?area=…&key=…`                         |
| INVALID_CURSOR              | Kursor halaman tidak valid.                                                  | Halaman audit kembali ke halaman pertama; terapkan ulang filter                 |

:::

::: table {#tbl-pa-errors-3 caption="Kode kesalahan pelaporan, ekspor, sesi, dan keamanan"}

| Kode                      | Pesan                                                    | Pemulihan                                                               |
| ------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------- |
| REPORT_NOT_FOUND          | Laporan tidak ditemukan.                                 | Buka laporan dari `/reports`; kunci memakai titik                       |
| FILTER_NOT_ALLOWED        | Satu atau lebih filter laporan tidak diizinkan.          | Gunakan hanya filter yang tercantum untuk laporan                       |
| RANGE_TOO_LARGE           | Rentang tanggal yang diminta terlalu besar.              | Persempit rentang tanggal                                               |
| REPORT_VIEW_CONFLICT      | Tampilan tersimpan dengan nama ini sudah ada.            | Pilih nama tampilan berbeda                                             |
| EXPORT_NOT_READY          | Artefak ekspor belum siap.                               | Tunggu hingga status pekerjaan Siap, lalu unduh                         |
| EXPORT_EXPIRED            | Artefak ekspor sudah kedaluwarsa.                        | Minta pekerjaan ekspor baru                                             |
| EXPORT_FORMAT_UNSUPPORTED | Hanya ekspor CSV dan HTML yang didukung.                 | Pilih CSV atau HTML                                                     |
| URL_EXPIRED               | Tautan unduhan ini sudah kedaluwarsa. Siapkan yang baru. | Buat token unduhan baru dari Ekspor                                     |
| DOCUMENT_TYPE_NOT_ALLOWED | Jenis dokumen ini tidak diizinkan.                       | Pilih jenis dokumen yang diizinkan                                      |
| RATE_LIMITED              | Terlalu banyak permintaan.                               | Tunggu sebelum mencoba lagi; batas laju berlaku untuk auth dan ekspor   |
| FORBIDDEN_SCOPE           | Peran atau cakupan data Anda tidak mencakup aksi ini.    | Periksa token izin dan cakupan perusahaan terselesaikan                 |
| TENANT_SCOPE_VIOLATION    | Rekaman ini milik tenant lain.                           | Gunakan sesi yang terikat ke tenant rekaman                             |
| UNAUTHORIZED              | Masuk untuk melanjutkan.                                 | Masuk lagi; sesi mungkin kedaluwarsa                                    |
| SESSION_REVOKED           | Sesi telah dicabut.                                      | Masuk lagi; akun mungkin ditangguhkan                                   |
| RATE_LIMITED (auth)       | Terlalu banyak percobaan. Coba lagi nanti.               | Tunggu jendela pembatasan selesai                                       |
| errors.incorrectPassword  | Kata sandi Anda salah.                                   | Masukkan kata sandi akun saat ini; gunakan `/forgot-password` jika lupa |
| errors.invalidCode        | Kode tersebut tidak valid.                               | Pindai ulang QR atau gunakan kode cadangan; periksa waktu perangkat     |
| errors.smtpNotConfigured  | Email tidak dikonfigurasi.                               | Atur variabel transport SMTP; notifikasi dalam aplikasi tetap berfungsi |

:::

## FAQ {#platform-admin-faq}

- **Mengapa saya tidak melihat peristiwa audit?** Seed bersih punya nol baris audit. Lakukan aksi teraudit (misalnya buat pengguna) lalu muat ulang `/admin/audit`.
- **Apakah saya bisa mengubah peran sistem?** Tidak. `HRIS-ROLE-001` sampai `HRIS-ROLE-011` dibagikan lintas tenant. Buat peran tenant berkode `CUSTOM_`.
- **Mengapa katalog Laporan menampilkan 13 laporan?** Katalog punya 13 definisi hasil seed; semuanya terlihat karena peran memegang semua izin laporan dan token tampilan sensitif.
- **Di mana saya mengubah tenant atau perusahaan?** Tidak ada layar CRUD tenant/perusahaan pada build ini. Tenant dan perusahaan berasal dari seed dan dirujuk lewat pemilih perusahaan.
- **Di mana saya mengubah konfigurasi atau definisi alur kerja?** Lewat `/api/v1/config` dan `/api/v1/workflow-definitions`; lihat [Kemampuan platform](#platform-admin-platform).
- **Mengapa ekspor saya tidak dapat diunduh?** Pekerjaan masih antre/berjalan (`EXPORT_NOT_READY`) atau artefak kedaluwarsa (`EXPORT_EXPIRED`). Muat ulang `/exports`.
- **Apakah saya bisa melihat data dari TCN atau TCL?** Cakupan `GROUP` menyelesaikan perusahaan di ketiga tenant untuk cakupan identitas dan karyawan, tetapi pembacaan audit tetap di tenant asal `STC`.
- **Bagaimana menghentikan sesi penyamaran?** Gunakan **Akhiri penyamaran** di banner atau kartu sesi aktif di `/admin/users`. Sesi hanya baca tidak dapat menulis.
- **Mengapa saya tidak bisa menyetujui permintaan sendiri?** Definisi hasil seed menetapkan `allowSelfApproval: false`; server mengembalikan `SELF_APPROVAL_FORBIDDEN`.
- **Apa yang terjadi saat saya menangguhkan pengguna?** Status menjadi `SUSPENDED` dan semua sesi pengguna langsung dihapus; masuk ditolak hingga diaktifkan kembali.
