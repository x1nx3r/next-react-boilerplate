# Sekilas peran contoh {#sample-overview}

Peran Contoh ada agar penulis panduan peran dapat melihat panduan lengkap
yang dapat dibangun sebelum menulis untuk peran nyata. Peran ini mengikuti
struktur bersama dan menambahkan bab khusus peran seminimal mungkin.

## Yang ditunjukkan contoh ini {#sample-what-it-demonstrates}

- `role.json` berstatus terbit dengan judul, ringkasan, dan pembaca yang
  dilokalkan.
- Dua bab peran dengan judul yang mengisi daftar isi dan bookmark PDF.
- Satu tabel bernomor, dua gambar bernomor berketerangan dan berteks alt,
  callout, tautan internal, dan bagian glosarium khusus peran.
- Bab bersama yang ditautkan dari teks peran, misalnya
  [Masuk ke aplikasi](#login) dan [Glosarium](#glossary) bersama.

::: callout {type="note" title="Disalin oleh slice peran"}
Salin tata letak bab dan sintaks direktif dari peran ini, bukan isinya. Slice
peran hanya memiliki direktorinya sendiri, keluaran `dist/<role>/`, dan
`docs/manual/evidence/<role>.md`.
:::

## Akun demo dan cakupan {#sample-demo-account}

Contoh ini memakai akun Karyawan hasil seed `employee@example.com` dengan
peran `HRIS-ROLE-008` dan cakupan akses `OWN`. Semua nilai contoh dalam
panduan ini adalah data demo hasil seed.

::: table {#sample-capabilities-table caption="Kemampuan contoh dan perilaku yang terlihat"}

| Area           | Halaman        | Yang dilihat peran contoh                       |
| -------------- | -------------- | ----------------------------------------------- |
| Dasbor         | `/dashboard`   | Ringkasan pribadi dan item mendatang            |
| Profil saya    | `/me/profile`  | Profil sendiri dengan kolom milik HR hanya-baca |
| Cuti saya      | `/me/leave`    | Pengajuan cuti dan saldo sendiri                |
| Slip gaji saya | `/me/payslips` | Riwayat slip gaji sendiri                       |

:::

## Cara gambar dirangkai {#sample-how-figures-are-wired}

Gambar pada bab berikutnya adalah aset PNG yang dikomit sehingga PDF contoh
dapat dibangun tanpa aplikasi berjalan. Slice peran nyata menangkap tangkapan
layar dengan harness dan merujuknya dengan `shot:<role>/<locale>/<viewport>/<name>`;
lihat [Konvensi tangkapan layar dan anotasi](#screenshot-conventions) dan
[alur kerja contoh](#sample-workflow).
