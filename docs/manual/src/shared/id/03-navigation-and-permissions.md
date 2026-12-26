# Navigasi dan model izin {#navigation-and-permissions}

## Grup sidebar {#sidebar-groups}

Sidebar dibangun dari `src/config/navigation.ts`. Sebuah grup hanya muncul
jika pengguna yang masuk memiliki setidaknya satu izin untuk salah satu
itemnya. Grup kosong disembunyikan agar sidebar tidak menampilkan tautan mati.

::: table {#sidebar-groups-table caption="Grup sidebar dan isinya"}

| Grup         | Isinya                                                             |
| ------------ | ------------------------------------------------------------------ |
| Beranda      | Dasbor                                                             |
| Orang        | Direktori, Organisasi, Kehadiran                                   |
| Saya         | Profil saya, Kehadiran saya, Cuti saya, Slip gaji saya             |
| Pekerjaan    | Persetujuan, Notifikasi                                            |
| Payroll      | Periode & proses, Penyesuaian, Slip gaji                           |
| Perekrutan   | Lowongan, Pipeline, Kandidat, Wawancara, Penawaran                 |
| Kinerja      | Siklus, Kinerja saya, Ulasan tim, Kompetensi, Pengembangan, Karier |
| Laporan      | Laporan, Ekspor                                                    |
| Administrasi | Pengguna, Peran, Cakupan akses, Log audit                          |

:::

## Model peran {#role-model}

Setiap pengguna memiliki satu peran sistem utama dari registri di
`src/lib/identity/permission-registry.ts`. Peran adalah kumpulan token izin
bernama. Peran **Leave HR Head** yang bercakupan tenant menambahkan izin
persetujuan cuti di atas Admin HR untuk akun demo Kepala HR.

## Token izin {#permission-tokens}

Izin mengikuti pola `hris.<modul>.<aksi>`, misalnya `hris.employee.read`,
`hris.payroll.run.approve`, atau `hris.hiring.vacancy.edit`. Setiap token di
konfigurasi navigasi dan di penjaga halaman harus ada di registri izin;
laporan cakupan menandai token yang tidak ada.

Halaman hanya menampilkan isinya jika penjaga berhasil. Jika gagal, aplikasi
mengalihkan ke `/403`. Server action memeriksa ulang izin yang sama dekat
dengan data, jadi menyembunyikan tombol tidak pernah menjadi satu-satunya
perlindungan.

## Cakupan dan 403 {#scope-and-403}

Izin menentukan _tindakan_ apa yang boleh dilakukan; cakupan akses menentukan
_data_ mana yang boleh disentuh. Cakupan meliputi `OWN`, `DIRECT_REPORTS`,
`DEPARTMENT`, `COMPANY`, `TENANT`, `ASSIGNED`, dan `GROUP`. Peran bisa
memiliki izin tetapi tetap melihat daftar kosong karena cakupannya tidak
mencakup data tersebut.

## Katalog peran {#role-catalog}

::: table {#role-catalog-table caption="Peran sistem, cakupan bawaan, dan akun demo"}

| Panduan peran      | Kode peran                        | Cakupan bawaan | Akun demo                    |
| ------------------ | --------------------------------- | -------------- | ---------------------------- |
| Admin Platform     | `HRIS-ROLE-001`                   | GROUP          | `platform@example.com`       |
| Admin Tenant       | `HRIS-ROLE-002`                   | TENANT         | `tenant.admin@example.com`   |
| Admin HR           | `HRIS-ROLE-003`                   | COMPANY        | `hrd@example.com`            |
| Petugas Payroll    | `HRIS-ROLE-004`                   | COMPANY        | `payroll@example.com`        |
| Recruiter          | `HRIS-ROLE-005`                   | COMPANY        | `recruiter@example.com`      |
| Manajer Perekrutan | `HRIS-ROLE-006`                   | ASSIGNED       | `hiring.manager@example.com` |
| Manajer            | `HRIS-ROLE-007`                   | DIRECT_REPORTS | `manager@example.com`        |
| Karyawan           | `HRIS-ROLE-008`                   | OWN            | `employee@example.com`       |
| Analis Keuangan    | `HRIS-ROLE-009`                   | COMPANY        | `finance@example.com`        |
| Admin Kehadiran    | `HRIS-ROLE-010`                   | COMPANY        | `attendance@example.com`     |
| Auditor            | `HRIS-ROLE-011`                   | TENANT         | `auditor@example.com`        |
| Kepala HR          | `HRIS-ROLE-003` + `LEAVE_HR_HEAD` | COMPANY        | `hr.head@example.com`        |

:::
Setiap panduan peran mencantumkan halaman dan tindakan yang dapat dijangkau
dengan kode perannya. Penulis peran membuat daftar itu dengan CLI cakupan yang
dijelaskan di `docs/manual/README.md`.
