# Sekilas peran Admin Tenant {#tenant-admin-overview}

**Admin Tenant** adalah administrator berlingkup tenant untuk STC HRIS. Peran
ini memegang peran sistem `HRIS-ROLE-002` (_Tenant Admin_, deskripsi `company
configuration`) dengan tipe akun `TENANT_ADMIN` dan cakupan akses bawaan
`TENANT`. Peran ini mengelola identitas, peran, cakupan akses, struktur
organisasi dan data master, audit, pelaporan dan ekspor, konfigurasi tenant,
definisi alur kerja, serta pengaturan portal karier untuk tenant asalnya `STC`
di dalam `STC Group` hasil seed. Panduan ini mendokumentasikan setiap layar,
tindakan, keluarga API, dan batas untuk peran tersebut pada versi dasar `W9.0`.

## Siapa peran ini {#tenant-admin-who}

Admin Tenant menyiapkan dan memelihara akun lokal tenant serta penetapan peran,
memberikan cakupan data berlaku tanggal, memelihara struktur organisasi dan
nilai master, menelusuri jejak audit append-only, menjalankan empat laporan
yang terlihat untuk peran ini, dan meminta ekspor CSV/HTML. Peran ini juga
memiliki titik masuk konfigurasi tenant, definisi alur kerja, dan pengaturan
portal karier melalui `/api/v1`, ditambah keamanan mandiri serta layar
kehadiran/koreksi mandiri. Pada demo hasil seed, peran ini memiliki **23 token
izin dari 100** dan dibatasi ke satu tenant (`STC`); peran ini **bukan** peran
platform, tidak dapat melintasi tenant, dan tidak dapat menyamar sebagai akun
lain.

::: table {#tbl-ta-facts caption="Fakta peran Admin Tenant"}

| Fakta                | Nilai                                                      |
| -------------------- | ---------------------------------------------------------- |
| Id peran             | `tenant-admin` (slice panduan W9.2)                        |
| Kode peran           | `HRIS-ROLE-002` — Admin Tenant (`company configuration`)   |
| Tipe akun            | `TENANT_ADMIN`                                             |
| Akun demo            | `tenant.admin@example.com` / kata sandi `password`         |
| Nama tampilan demo   | Tenant Admin                                               |
| Jabatan demo         | Tenant Administrator                                       |
| Tenant asal demo     | `STC` (anggota `STC Group`)                                |
| Cakupan akses bawaan | `TENANT` (target `Whole boundary`, perusahaan `STC`)       |
| Token izin           | 23 dari 100 token terdaftar                                |
| Karyawan tertaut     | `STC-00002` (data karyawan seed untuk akun demo)           |
| Peran terlihat       | 12 (11 peran sistem ditambah peran tenant `LEAVE_HR_HEAD`) |
| Versi dasar          | `W9.0`                                                     |

:::

## Akun demo dan cakupan {#tenant-admin-demo}

Masuk dengan `tenant.admin@example.com` dan kata sandi `password`. Setelah
berhasil, aplikasi membuka `/dashboard`. Akun berstatus **aktif** dan memegang
satu cakupan akses `TENANT` yang diberikan pada 1 Januari 2024 tanpa tanggal
berakhir. Akun tampil di **Administrasi → Pengguna** dengan lencana
`HRIS-ROLE-002` dan kode karyawan miliknya sendiri `STC-00002`; setiap akun
seed lainnya menampilkan `••••` pada kolom **Karyawan** karena Admin Tenant
tidak memiliki `hris.employee.update`. Di **Administrasi → Cakupan akses**, akun
menampilkan `Tenant`, target `Whole boundary`, status `Efektif`. Data karyawan
tertaut memiliki email pribadi `tenant.admin@example.com`, sehingga halaman
kehadiran mandiri langsung dapat digunakan untuk akun ini.

::: callout {type="note" title="Hanya data demo hasil seed"}
Setiap nama, email, perusahaan, kode, dan nilai dalam panduan ini berasal dari
`prisma/seed.ts`. Seed membuat satu grup (`STC Group`), tiga tenant (`STC`,
`TCN`, `TCL`) dengan satu perusahaan masing-masing, dua belas pengguna demo,
sebelas peran sistem ditambah satu peran tenant (`LEAVE_HR_HEAD`), dua belas
cakupan akses, lima unit organisasi, lima jabatan, delapan belas nilai master,
dua belas data karyawan, 105 baris riwayat konfigurasi (35 kunci aktif pada 9
area), lima belas definisi alur kerja (lima per tenant), satu templat kode
karyawan, serta baseline kosong untuk audit, notifikasi, ekspor, tampilan
tersimpan, lowongan, dan kandidat.
:::

## Apa yang dapat dilakukan Admin Tenant {#tenant-admin-can}

Peran ini menggabungkan administrasi lokal tenant dengan audit baca-saja,
pelaporan, dan layanan mandiri yang terkendali. Tabel berikut mengelompokkan
kemampuannya; bab [Halaman, navigasi, dan tindakan yang dapat dijangkau](#tenant-admin-pages)
mencantumkan setiap rute, tindakan, token izin, dan keluarga API.

::: table {#tbl-ta-capabilities caption="Area kemampuan Admin Tenant"}

| Area                            | Yang dilakukan peran                                                                                                         | Layar atau permukaan utama                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Administrasi identitas tenant   | Membuat, mengubah, mengaktifkan, menangguhkan, dan mencabut akun tenant `STC`; menetapkan dan mencabut peran berlaku tanggal | `/admin/users`                                                               |
| Administrasi peran dan izin     | Membaca 12 peran terlihat; membuat, mengubah, dan menghapus peran lokal tenant `CUSTOM_`                                     | `/admin/roles`, `/admin/roles/[id]`                                          |
| Cakupan akses                   | Memberikan dan memperbarui cakupan berlaku tanggal `OWN` sampai `TENANT` untuk pengguna tenant                               | `/admin/access`                                                              |
| Audit                           | Menelusuri jejak audit tenant `STC` yang append-only berdasarkan pelaku, aksi, entitas, dan tanggal                          | `/admin/audit`                                                               |
| Organisasi dan data master      | Memelihara struktur organisasi dan nilai master (tanpa tab Jabatan)                                                          | `/organization` (tab struktur dan data master)                               |
| Pelaporan dan ekspor            | Melihat empat laporan, menyimpan tampilan pribadi/dibagikan, meminta ekspor CSV/HTML termasuk laporan sensitif               | `/reports`, `/reports/[key]`, `/exports`                                     |
| Konfigurasi dan alur kerja      | Membaca dan menulis entri konfigurasi serta definisi alur kerja melalui `/api/v1`                                            | `/api/v1/config`, `/api/v1/workflow-definitions`                             |
| Pengaturan portal karier        | Membaca dan memperbarui sumber lowongan, pipeline bawaan, dan label tahap publik                                             | `/api/v1/hiring/config`                                                      |
| Organisasi, master, dan dokumen | Mengelola unit organisasi, nilai master, dan dokumen melalui `/api/v1`                                                       | `/api/v1/organization/**`, `/api/v1/job-definitions`, `/api/v1/documents/**` |
| Layanan mandiri dan keamanan    | Memperbarui profil, kata sandi, tampilan, dan autentikasi dua faktor sendiri; membaca notifikasi sendiri                     | `/settings/*`, `/notifications`                                              |
| Kehadiran mandiri               | Check-in/out dan mengajukan permintaan koreksi untuk karyawan tertaut `STC-00002`                                            | `/me/attendance`, `/me/attendance/corrections`                               |
| Portal karier publik            | Melihat halaman karier publik dan endpoint lowongan `/api/v1/public`; tidak dapat memakai API kandidat                       | `/careers/[tenant]` (publik), `/api/v1/public/**`                            |

:::

## Apa yang tidak dapat dilakukan Admin Tenant {#tenant-admin-cannot}

Izin, pemeriksaan cakupan, dan invarian produk tetap menolak tindakan tertentu
untuk peran ini. Tabel berikut mencantumkan batas yang terverifikasi di kode
sumber dan basis data hasil seed.

::: table {#tbl-ta-cannot caption="Tindakan yang tidak dapat dilakukan Admin Tenant"}

| Tidak dapat melakukan                                                                                   | Alasan atau kode kesalahan                                                                                      |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Mengubah atau menghapus salah satu dari 11 peran sistem (`HRIS-ROLE-001`…`011`)                         | Peran sistem dibagikan; UI menyembunyikan Ubah/Hapus dan server mengembalikan `immutableRole`                   |
| Menghapus peran tenant `LEAVE_HR_HEAD` selama ditetapkan ke pengguna                                    | Tombol Hapus dinonaktifkan dengan `roles.deleteInUse`; server mengembalikan `roleInUse`                         |
| Memberikan peran ke akun sendiri atau menaikkan izin peran yang dipegang aktor                          | `SELF_ESCALATION_FORBIDDEN` (menu tampil di baris diri sendiri; aksi menolak)                                   |
| Mengubah tipe akun sendiri, menangguhkan, atau mencabut akun sendiri                                    | `CANNOT_MODIFY_SELF`; aksi status disembunyikan untuk diri sendiri                                              |
| Mengubah, menangguhkan, atau mencabut akun `PLATFORM_ADMIN`                                             | Server mengembalikan `errors.forbidden`; hanya Admin Platform yang boleh mengubah tipe akun tersebut            |
| Menetapkan peran `HRIS-ROLE-001` (Platform / Super Admin)                                               | Server mengembalikan `errors.forbidden` untuk aktor non-platform                                                |
| Menyamar sebagai akun mana pun                                                                          | Tidak memiliki `hris.identity.impersonate`; tidak ada aksi baris, tidak ada kartu sesi aktif, aksi menolak      |
| Memberikan cakupan akses `GROUP` atau cakupan di luar `STC`                                             | `errors.forbidden` (aktor tidak memiliki cakupan `GROUP`); `INVALID_SCOPE_COMPANY` / `INVALID_SCOPE_ORG_UNIT`   |
| Membuka tab Jabatan atau memanggil `/api/v1/positions`                                                  | Tidak memiliki `hris.position.read`; `/organization?tab=positions` mengalihkan ke `/403`, API mengembalikan 403 |
| Membuka Persetujuan, Orang, admin Kehadiran, Penggajian, Rekrutmen, Kinerja, atau Profil/Cuti/Slip saya | Token halaman tidak ada; guard mengalihkan ke `/403` dan navigasi menyembunyikan item                           |
| Membaca detail karyawan selain sel `••••` yang disamarkan                                               | Tidak memiliki `hris.employee.read` / `hris.employee.update`; `/people` mengalihkan ke `/403`                   |
| Mengelola delegasi alur kerja, membatalkan, atau menutup paksa instans                                  | Tidak memiliki `hris.workflow.delegate`, `hris.workflow.cancel`, `hris.workflow.force_close`                    |
| Mengelola templat notifikasi atau mengirim notifikasi                                                   | Tidak memiliki `hris.notification.template.manage`; `POST /api/v1/notifications` mengembalikan 403              |
| Mengubah entri konfigurasi dari layar                                                                   | Tidak ada layar konfigurasi pada build ini; perubahan memakai `GET/POST /api/v1/config`                         |
| Mengubah templat kode karyawan seed dari layar atau API                                                 | `hris.numbering.configure` hanya layanan; templat hanya hasil seed                                              |
| Memperbarui, mengarsipkan, atau menghapus peristiwa audit                                               | Tabel audit bersifat append-only; `/admin/audit` hanya baca                                                     |
| Memakai endpoint portal kandidat saat masuk sebagai akun staf                                           | `403 FORBIDDEN_SCOPE` (`Candidate portal requires a candidate account`)                                         |
| Membuat, mengganti nama, atau menghapus tenant dan perusahaan                                           | Tidak ada layar maupun API CRUD tenant/perusahaan pada build ini                                                |
| Melihat laporan yang definisinya butuh token kepegawaian                                                | Detail laporan mengalihkan ke `/403`; API mengembalikan `403 FORBIDDEN_SCOPE` atau `404 REPORT_NOT_FOUND`       |

:::

## Cakupan, tenancy, dan batas {#tenant-admin-scope}

Izin menentukan _apa_ yang boleh dilakukan sebuah tindakan; cakupan akses
menentukan _catatan mana_ yang boleh disentuh. Akun demo memegang cakupan
`TENANT` di tenant `STC`. Cakupan `TENANT` menyelesaikan semua perusahaan
tenant asal aktor (`STC` memiliki satu perusahaan seed, `STC`) dan tidak pernah
melintasi `TCN` atau `TCL`. Cakupan `GROUP` ditolak karena aktor tidak
memegang cakupan `GROUP`.

::: table {#tbl-ta-scope caption="Cara cakupan TENANT diselesaikan untuk tenant.admin@example.com"}

| Dimensi                      | Penyelesaian                                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant asal                  | `STC`                                                                                                                                           |
| Perusahaan yang diselesaikan | `STC` (satu-satunya perusahaan tenant `STC` pada seed)                                                                                          |
| Daftar pengguna identitas    | Dua belas pengguna seed di tenant `STC` (`listIdentityUsers` dibatasi 100 baris)                                                                |
| Daftar peran                 | Sebelas peran sistem ditambah peran tenant `STC` `LEAVE_HR_HEAD` (12 baris)                                                                     |
| Daftar cakupan akses         | Pengguna dan cakupan di tenant `STC` (12 baris seed, satu per pengguna)                                                                         |
| Pembacaan audit              | Hanya tenant `STC`; filter perusahaan berlaku seluruh tenant untuk cakupan `TENANT`                                                             |
| Laporan dan ekspor           | Dibatasi tenant `STC` dan empat definisi yang izinnya dipegang peran                                                                            |
| Struktur organisasi          | Tenant `STC`; struktur seed ada di perusahaan `STC` (5 unit, 2 nilai master keluarga jabatan terlihat)                                          |
| API organisasi/master        | Hanya baris tenant `STC`; target `GROUP`/tenant lain ditolak                                                                                    |
| Dokumen                      | Dokumen tenant `STC`; dokumen terikat karyawan diselesaikan ke karyawan di dalam `STC`                                                          |
| Penghitung dasbor            | Total dataset seed (12 pengguna, 12 aktif, 0 menunggu, 12 peran); kueri tidak difilter aktor pada build ini dan semua pengguna seed milik `STC` |

:::

::: callout {type="warning" title="Batas tenant ditegakkan di server"}
Setiap pembacaan identitas, peran, cakupan akses, organisasi, laporan, ekspor,
konfigurasi, alur kerja, dan dokumen terikat pada tenant aktor atau cakupan
perusahaan yang diselesaikan. Catatan milik tenant lain gagal tertutup dengan
`TENANT_SCOPE_VIOLATION` (atau `FORBIDDEN_SCOPE` saat izin atau perusahaan di
luar cakupan). Jangan memakai sesi Admin Tenant untuk menyelidiki `TCN` atau
`TCL`; produk menolak dan mencatat tindakan administrasi identitas di jejak
audit.
:::

## Sebelum mulai {#tenant-admin-before-start}

1. Baca [Masuk ke aplikasi](#login) dan masuk sebagai `tenant.admin@example.com`
   dengan kata sandi `password`.
2. Pindai [Navigasi dan model izin](#navigation-and-permissions) untuk model
   izin dan cakupan.
3. Jalankan `node scripts/manual/coverage.mjs --role tenant-admin` untuk
   mereproduksi matriks navigasi, halaman, dan tindakan yang dipakai panduan
   ini.
4. Simpan [Kesalahan umum](#common-errors) saat mempelajari layar; kasus khusus
   peran ada di [Pemecahan masalah Admin Tenant](#tenant-admin-troubleshooting).
5. Gunakan [Glosarium](#glossary) bersama dan glosarium peran di
   [Glosarium Admin Tenant](#tenant-admin-glossary).
