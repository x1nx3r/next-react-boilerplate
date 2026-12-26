# Kesalahan umum {#common-errors}

## Kesalahan HTTP dan halaman {#http-errors}

::: table {#http-errors-table caption="Kesalahan tingkat halaman yang umum dan cara mengatasinya"}

| Gejala                            | Kemungkinan penyebab                                   | Yang harus dilakukan                                                               |
| --------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Dialihkan ke `/403`               | Penjaga halaman menolak peran atau cakupan             | Periksa panduan peran untuk halaman itu; minta izin yang kurang dari administrator |
| Dialihkan ke `/login`             | Sesi tidak ada atau kedaluwarsa                        | Masuk lagi dengan akun demo Anda                                                   |
| Direktori atau daftar kosong      | Cakupan tidak mencakup data                            | Pastikan cakupan Anda (`OWN`, `DIRECT_REPORTS`, `COMPANY`, `TENANT`)               |
| Tombol laporan atau ekspor hilang | Tidak ada `hris.report.view` atau `hris.report.export` | Minta izin pelaporan                                                               |
| Halaman 404                       | Rute tidak ada pada build ini                          | Periksa versi dasar di sampul dan perbarui panduan                                 |

:::

## Kesalahan formulir dan validasi {#form-and-validation}

- **Kolom wajib** — kolom wajib dibiarkan kosong.
- **Email tidak valid** — masukkan alamat seperti `employee@example.com`.
- **Tanggal di luar rentang** — tanggal bertentangan dengan aturan periode,
  jadwal, atau tanggal efektif yang tampil di samping kolom.
- **Data duplikat** — kode atau email unik sudah ada; cari di daftar sebelum
  membuat data baru.

## Kesalahan sesi dan keamanan {#session-and-security}

- **Konfirmasi kata sandi diperlukan** — pengaturan sensitif meminta Anda
  mengonfirmasi kata sandi lagi sebelum menyimpan.
- **Dibatasi laju** — percobaan gagal berulang dibatasi; tunggu sebelum
  mencoba lagi.
- **Akun menunggu persetujuan atau ditangguhkan** — hanya akun aktif yang
  dapat memiliki sesi.

## Cara melaporkan kesalahan {#how-to-report}

Catat jalur halaman, peran yang dipakai masuk, versi dasar di sampul, dan
teks kesalahan persisnya. Slice peran mencatat keterbatasan yang diketahui
untuk perannya di `docs/manual/evidence/<role>.md`.
