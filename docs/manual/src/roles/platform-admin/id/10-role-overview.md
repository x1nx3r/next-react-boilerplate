# Sekilas peran Admin Platform {#platform-admin-overview}

**Admin Platform** adalah peran pemilik platform dan dukungan di STC HRIS.
Peran ini memegang peran sistem `HRIS-ROLE-001` (_Platform / Super Admin_)
dengan cakupan akses bawaan `GROUP`, sehingga dapat mengelola identitas,
peran, akses, konfigurasi, alur kerja, audit, dan pelaporan di seluruh STC
Group hasil seed. Panduan ini mendokumentasikan setiap layar, aksi, dan batas
peran tersebut pada versi dasar `W9.0`.

## Siapa peran ini {#platform-admin-who}

Admin Platform menyiapkan dan memelihara akun, penetapan peran, dan cakupan
data yang dipakai semua peran lain. Peran ini juga menjadi titik eskalasi
untuk konfigurasi, definisi alur kerja, penomoran, investigasi audit, dan
pekerjaan ekspor. Pada demo hasil seed, peran ini memiliki **100 token izin**
dan satu-satunya peran yang dapat menyamar sebagai akun lain serta membaca
dan menulis seluruh modul.

::: table {#tbl-platform-admin-facts caption="Fakta peran Admin Platform"}

| Fakta                | Nilai                                          |
| -------------------- | ---------------------------------------------- |
| ID peran             | `platform-admin` (slice panduan W9.1)          |
| Kode peran           | `HRIS-ROLE-001` — Platform / Super Admin       |
| Tipe akun            | `PLATFORM_ADMIN`                               |
| Akun demo            | `platform@example.com` / kata sandi `password` |
| Nama tampilan demo   | Platform Admin                                 |
| Tenant asal demo     | `STC` (anggota `STC Group`)                    |
| Cakupan akses bawaan | `GROUP`                                        |
| Token izin           | 100 dari 100 token terdaftar                   |
| Karyawan tertaut     | `STC-00001` (rekaman karyawan hasil seed)      |
| Versi dasar          | `W9.0`                                         |

:::

## Akun demo dan cakupan {#platform-admin-demo}

Masuk dengan `platform@example.com` dan kata sandi `password`. Jika berhasil,
aplikasi membuka `/dashboard`. Akun berstatus **aktif** dan memegang cakupan
`GROUP` yang diberikan pada 1 Januari 2024 tanpa tanggal berakhir. Akun yang
sama tampil di **Administrasi → Pengguna** dengan lencana `HRIS-ROLE-001` dan
di **Administrasi → Cakupan akses** dengan cakupan `Group` serta target
`Seluruh batas`.

::: callout {type="note" title="Hanya data demo hasil seed"}
Semua nama, email, perusahaan, kode, dan nilai dalam panduan ini berasal dari
`prisma/seed.ts`. Seed membuat satu grup (`STC Group`), tiga tenant (`STC`,
`TCN`, `TCL`), satu perusahaan per tenant, dua belas pengguna demo, lima unit
organisasi, lima jabatan, delapan belas nilai master, dan rekaman demo yang
dipakai pada tangkapan layar.
:::

## Apa yang dapat dilakukan Admin Platform {#platform-admin-can}

Peran ini menggabungkan administrasi platform dengan akses operasional penuh.
Tabel di bawah merangkum kemampuannya; bab
[Halaman, navigasi, dan aksi yang dapat dijangkau](#platform-admin-pages)
mencantumkan setiap rute, aksi, dan token izin.

::: table {#tbl-platform-admin-capabilities caption="Area kemampuan Admin Platform"}

| Area                         | Yang dilakukan peran                                                                              | Layar atau permukaan utama                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Administrasi identitas       | Membuat, mengubah, mengaktifkan, menangguhkan, dan mencabut akun; menautkan karyawan              | `/admin/users`, `/admin/access`                  |
| Administrasi peran dan izin  | Membaca semua peran sistem dan tenant; membuat serta mengubah peran tenant berkode `CUSTOM_`      | `/admin/roles`, `/admin/roles/[id]`              |
| Cakupan akses                | Memberikan dan memperbarui cakupan `OWN` sampai `GROUP` yang berlaku tanggal per pengguna         | `/admin/access`                                  |
| Penyamaran                   | Memulai sesi berbatas waktu dengan alasan (default hanya baca) dan menghentikannya                | aksi baris `/admin/users`                        |
| Audit                        | Mencari jejak audit append-only berdasarkan pelaku, aksi, entitas, dan tanggal                    | `/admin/audit`                                   |
| Organisasi dan data master   | Memelihara struktur organisasi, jabatan, dan nilai master                                         | `/organization` (tiga tab)                       |
| Konfigurasi dan alur kerja   | Membaca dan memperbarui entri konfigurasi; membuat/memperbarui definisi alur kerja dan delegasi   | `/api/v1/config`, `/api/v1/workflow-definitions` |
| Penomoran                    | Memegang konfigurasi templat kode karyawan (`hris.numbering.configure`)                           | layanan penomoran karyawan                       |
| Pelaporan dan ekspor         | Melihat katalog laporan, menjalankan laporan, menyimpan tampilan bersama, meminta ekspor CSV/HTML | `/reports`, `/reports/[key]`, `/exports`         |
| Layanan mandiri dan keamanan | Memperbarui profil, kata sandi, tampilan, dan autentikasi dua faktor sendiri                      | `/settings/*`                                    |
| Operasional                  | Akses penuh ke layar Karyawan, Kehadiran, Penggajian, Perekrutan, dan Kinerja                     | rute modul                                       |

:::

## Apa yang tidak dapat dilakukan Admin Platform {#platform-admin-cannot}

Izin tetap menegakkan invarian untuk peran ini. Tindakan berikut ditolak oleh
produk meskipun aktornya `HRIS-ROLE-001`:

::: table {#tbl-platform-admin-cannot caption="Tindakan yang tidak dapat dilakukan Admin Platform"}

| Tidak dapat                                                    | Alasan atau kode kesalahan                                                          |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Mengubah atau menghapus sebelas peran sistem kanonis           | Peran sistem dibagikan; `immutableRole` dan layar detail menyembunyikan tombol ubah |
| Mengganti nama atau menghapus peran Karyawan default           | `defaultRole`                                                                       |
| Menghapus peran yang masih ditetapkan ke pengguna              | `roleInUse`                                                                         |
| Mengubah peran atau izin sendiri                               | `SELF_ESCALATION_FORBIDDEN`                                                         |
| Mengubah atau menghapus akun sendiri dari layar admin          | `CANNOT_MODIFY_SELF`                                                                |
| Menyamar sebagai akun sendiri                                  | `CANNOT_IMPERSONATE_SELF`                                                           |
| Menyamar sebagai akun tidak aktif                              | `IMPERSONATION_INACTIVE_TARGET`                                                     |
| Memulai penyamaran kedua untuk target yang sama                | `IMPERSONATION_ACTIVE`                                                              |
| Menulis rekaman selama penyamaran hanya baca                   | Penyamaran hanya baca diblokir di sisi server                                       |
| Memperbarui atau menghapus peristiwa audit                     | Tabel audit append-only; hanya baca lewat `/admin/audit`                            |
| Menyetujui tugas alur kerja yang tidak ditugaskan kepada aktor | Pemeriksaan kepemilikan tugas saat memutuskan                                       |
| Menyetujui sendiri saat definisi melarangnya                   | `SELF_APPROVAL_FORBIDDEN`                                                           |
| Membuat tenant atau perusahaan dari layar                      | Tidak ada layar CRUD tenant/perusahaan pada build ini                               |
| Mengubah konfigurasi atau definisi alur kerja dari layar       | Permukaan hanya API pada build ini                                                  |
| Mengekspor laporan sensitif tanpa `hris.export`                | `requiresSensitivePermission` (peran ini memegang token)                            |

:::

## Cakupan, tenant, dan batas {#platform-admin-scope}

Izin menentukan _tindakan_ apa yang boleh dilakukan; cakupan akses menentukan
_data_ mana yang boleh disentuh. Cakupan `GROUP` menyelesaikan daftar
perusahaan aktor ke semua perusahaan dalam grup aktor. Tenant asal akun
platform tetap `STC`, dan itu penting bagi modul yang terikat pada tenant
asal.

::: table {#tbl-platform-admin-scope caption="Cara cakupan GROUP diselesaikan untuk platform@example.com"}

| Dimensi                    | Penyelesaian                                                                  |
| -------------------------- | ----------------------------------------------------------------------------- |
| Tenant asal                | `STC`                                                                         |
| Perusahaan terselesaikan   | `STC`, `TCN`, `TCL` (satu perusahaan per tenant pada seed)                    |
| Cakupan direktori karyawan | Perusahaan dari cakupan `GROUP`, lintas grup                                  |
| Daftar pengguna identitas  | Tenant asal ditambah setiap tenant pemilik perusahaan grup yang terselesaikan |
| Daftar cakupan akses       | Pengguna dan cakupan dalam batas tenant yang terselesaikan                    |
| Pembacaan audit            | Hanya tenant asal (`STC`); kueri audit terikat tenant                         |
| Laporan dan ekspor         | Dibatasi ke perusahaan terselesaikan dan izin laporan tersebut                |
| Struktur organisasi        | Perusahaan milik aktor; struktur hasil seed ada di perusahaan `STC`           |

:::

::: callout {type="warning" title="Pembacaan lintas tenant dicatat audit"}
Peran bercakupan grup dapat membaca rekaman identitas di tenant lain dalam
grup yang sama. Setiap pembacaan atau penulisan administratif seperti itu
dicatat di jejak audit bersama aktor, entitas, ID permintaan, dan alamat IP.
Jangan gunakan peran ini untuk menjelajahi tenant tanpa alasan bisnis.
:::

## Sebelum mulai {#platform-admin-before-start}

1. Baca [Masuk ke aplikasi](#login) lalu masuk sebagai `platform@example.com`.
2. Pahami [Navigasi dan model izin](#navigation-and-permissions) untuk model
   izin dan cakupan.
3. Buka [Kesalahan umum](#common-errors) saat mempelajari layar; kasus khusus
   peran ada di [Pemecahan masalah Admin Platform](#platform-admin-troubleshooting).
4. Gunakan [Glosarium](#glossary) bersama dan glosarium peran di
   [Glosarium Admin Platform](#platform-admin-glossary).
