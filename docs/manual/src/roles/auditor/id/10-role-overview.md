# Sekilas peran Auditor {#auditor-overview}

Auditor adalah peran assurance read-only di STC HRIS. Peran ini meninjau jejak
audit tenant, katalog laporan, artefak ekspor, data identitas, struktur
organisasi, konteks kehadiran dan hasil penggajian tanpa mendapat izin untuk
mengubah catatan bisnis. Panduan ini mendokumentasikan semua yang dapat dibuka,
dibaca, difilter, diekspor dan diserahkan oleh akun Auditor hasil seed, beserta
setiap batas yang mengalihkan ke `/403`.

::: callout {type="note" title="Akun demo hasil seed"}
Semua contoh menggunakan akun demo `auditor@example.com` dengan kata sandi
`password`. Semua nilai, nama dan email berasal dari `prisma/seed.ts` dan aman
dipublikasikan.
:::

## Cakupan panduan ini {#auditor-what-covers}

- Fakta peran `HRIS-ROLE-011`: tipe akun `AUDITOR`, cakupan bawaan `TENANT`
  dan 28 token izin.
- Audit rute dan aksi lengkap: 41 layar aplikasi yang dapat dijangkau, server
  action yang dapat dipakai, aksi swalayan dan semua batas `/403`.
- Referensi field-by-field, aturan validasi, penanganan state, aturan masking
  dan remediasi kode kesalahan untuk setiap layar.
- Alur kerja log audit, laporan, tampilan tersimpan, ekspor dan unduhan,
  tinjauan identitas, direktori karyawan bermasker, baca penggajian/slip gaji,
  konteks kehadiran, notifikasi dan pengaturan akun.
- Serah terima lintas modul dan daftar cannot-do yang menyebut peran pemilik
  setiap aksi.

Bab bersama wajib dibaca lebih dulu:
[Cara menggunakan panduan ini](#how-to-use), [Masuk ke aplikasi](#login),
[Navigasi dan model izin](#navigation-and-permissions),
[Kesalahan umum](#common-errors), [Glosarium](#glossary) dan
[Konvensi tangkapan layar dan anotasi](#screenshot-conventions).

## Fakta peran {#auditor-facts}

::: table {#tbl-auditor-facts caption="Fakta dan bawaan peran Auditor"}

| Atribut                                | Nilai                                                              |
| -------------------------------------- | ------------------------------------------------------------------ |
| Panduan peran                          | `auditor` (slice W9.11)                                            |
| Kode peran                             | `HRIS-ROLE-011`                                                    |
| Tipe akun                              | `AUDITOR`                                                          |
| Akun demo                              | `auditor@example.com`                                              |
| Kata sandi demo                        | `password`                                                         |
| Cakupan bawaan                         | `TENANT` (tenant STC; tenant STC hasil seed berisi perusahaan STC) |
| Tautan karyawan seed                   | `STC-00011` — Auditor                                              |
| Token izin                             | 28                                                                 |
| Item navigasi (termasuk pengaturan)    | 29                                                                 |
| Halaman aplikasi terverifikasi runtime | 41                                                                 |
| Versi dasar                            | `W9.0`                                                             |

:::

Cakupan `TENANT` berarti Auditor dapat membaca data perusahaan STC di dalam
tenant STC dan tidak pernah menembus tenant lain seperti `TCN` atau `TCL`. Cakupan ini
tidak melewati masking field: NIK/NPWP/BPJS, data bank, nominal gaji dan data
pribadi orang lain tetap bermasker kecuali peran memiliki izin field-nya.

## Yang dapat dilakukan Auditor {#auditor-can}

- Membuka dasbor berisi statistik pengguna tenant, grafik distribusi peran,
  grafik pertumbuhan pengguna dan pengguna terbaru.
- Membaca log audit append-only, memfilter, membuka detail event dan mengikuti
  laporan audit events untuk ekspor yang telah diredaksi.
- Menjelajahi katalog laporan dan menjalankan seluruh 13 laporan yang boleh
  dilihat, menyimpan tampilan filter privat, menerapkan tampilan bersama dan
  meminta ekspor CSV atau HTML.
- Memantau semua pekerjaan ekspor tenant di pusat Ekspor, membuat token unduhan
  berumur pendek untuk artefak siap dan mengunduhnya sebelum kedaluwarsa.
- Membaca akun identitas, katalog peran dan pemetaan izin per peran, termasuk
  peran Leave HR Head milik tenant.
- Membaca direktori dan profil karyawan bermasker (tab Profil, Timeline,
  Dokumen, Onboarding) dalam cakupan tenant.
- Membaca pohon organisasi, posisi dan master data.
- Membaca konteks administrasi kehadiran (situs, shift, jadwal, hari terhitung,
  koreksi dan pengecualian) serta kehadiran, saldo cuti dan slip gaji sendiri.
- Membaca periode, proses, penyesuaian, nilai bulanan dan slip gaji dengan
  nominal gaji/potongan bermasker karena tidak ada `hris.salary.view`.
- Membaca lowongan, pipeline, kandidat, wawancara dan penawaran (gaji yang
  ditawarkan bermasker).
- Membaca siklus kinerja untuk diri, hasil gap kompetensi dan kesiapan karier.
- Memakai fitur swalayan semua pengguna: notifikasi sendiri, profil akun,
  kata sandi, autentikasi dua faktor, tampilan dan locale, punch kehadiran dan
  permintaan koreksi sendiri, serta tampilan laporan privat.

## Yang tidak dapat dilakukan Auditor {#auditor-cannot}

- **Tidak ada izin tulis bisnis.** Tidak ada token create, update, delete,
  approve, finalize, pay, manage atau configure untuk HR, penggajian,
  rekrutmen, kebijakan kehadiran, kinerja, administrasi identitas atau
  konfigurasi.
- **Tidak ada operasi penggajian.** Tidak dapat membuka/menutup periode,
  membuat/menghitung/memverifikasi/menyetujui/tanda tangan/finalisasi/membayar
  proses, atau membuat penyesuaian.
- **Tidak ada administrasi identitas.** Tidak dapat membuat/mengubah pengguna,
  menetapkan/mencabut peran, membuat peran tenant, mengelola cakupan akses atau
  menyamar.
- **Tidak dapat membuka `/admin/access`, `/approvals`, koreksi massal, buat cuti,
  buat karyawan, administrasi siklus kinerja, tinjauan tim atau rencana
  pengembangan.** Semuanya mengalihkan ke `/403`.
- **Tidak dapat melihat data statutori, bank atau gaji.** Kolom dan field
  tersebut dihilangkan atau diganti `••••`.
- **Tidak ada akses lintas tenant.** Data tenant lain menghasilkan
  `TENANT_SCOPE_VIOLATION` atau 404 tergantung endpoint.
- **Tidak dapat mengubah/menghapus audit event.** Jejak audit append-only;
  antarmuka hanya menyediakan baca, filter, buka detail dan ekspor.

## Untuk siapa panduan ini {#auditor-who-uses}

Auditor internal, peninjau kepatuhan, analis tata kelola HR dan engineer
pendukung yang mereproduksi sesi Auditor di lingkungan demo hasil seed. Setiap
bagian menyebut token izin atau aturan masking yang menjelaskan tampilan layar.

## Urutan membaca {#auditor-reading-order}

1. [Halaman, aksi dan izin Auditor](#auditor-pages-actions).
2. [Alur kerja Auditor](#auditor-workflows).
3. [Pemecahan masalah Auditor](#auditor-troubleshooting).
4. [Layar dan field Auditor](#auditor-screens).
5. [Glosarium Auditor](#auditor-glossary) dan [glosarium bersama](#glossary).
