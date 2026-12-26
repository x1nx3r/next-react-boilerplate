# Cara menggunakan panduan ini {#how-to-use}

Panduan ini adalah acuan kerja untuk peran **{{roleTitle}}** di STC HRIS.
Isinya dihasilkan dari konfigurasi navigasi, registri izin, dan tabel rute
yang sama dengan yang dipakai aplikasi, sehingga setiap halaman, menu, dan
izin yang dibahas ada pada produk versi dasar `{{baseVersion}}`.

## Pembaca dan cakupan {#audience-and-scope}

{{audience}}

Panduan ini berfokus pada apa yang dapat dilihat dan dilakukan peran ini.
Bab bersama menjelaskan proses masuk, navigasi sidebar, model izin, kesalahan
umum, dan glosarium. Bab peran, yang mengikuti bab bersama, membahas layar
dan tindakan yang menjadi milik **{{roleTitle}}**.

## Konvensi dalam panduan ini {#conventions}

- **Bab** dimulai pada halaman baru dan muncul di bookmark PDF.
- **Gambar** bernomor berurutan dan selalu memiliki keterangan serta teks alt.
- **Tabel** bernomor, berketerangan, dan tidak terpotong antarhalaman.
- **Callout** menyorot catatan, tips, peringatan, dan tindakan berbahaya.
- **Tautan** di dalam panduan melompat ke bagian lain pada PDF yang sama.
- **Nomor halaman** muncul di footer dan di daftar isi.

## Urutan membaca {#reading-order}

1. [Masuk ke aplikasi](#login) — akun, proses masuk, dan bahasa.
2. [Navigasi dan model izin](#navigation-and-permissions) — grup sidebar,
   peran, cakupan, dan token izin yang menjaga setiap halaman.
3. [Kesalahan umum](#common-errors) — pesan yang mungkin muncul dan solusinya.
4. [Konvensi tangkapan layar dan anotasi](#screenshot-conventions) — cara
   gambar dibuat dan diberi label.
5. [Glosarium](#glossary) — istilah bersama.

## Data demo dan privasi {#demo-data}

Semua contoh, akun, dan tangkapan layar dalam panduan ini memakai data demo
hasil seed dari `prisma/seed.ts`. Semua akun demo memakai kata sandi
`password`. Tangkapan layar tidak boleh memuat orang nyata, nilai payroll
nyata, atau rahasia produksi.

## Versi dasar {#base-version}

Edisi ini mendokumentasikan versi dasar **{{baseVersion}}**. Versi dasar
tercetak pada header halaman dan sampul agar pembaca tahu build aplikasi mana
yang dijelaskan panduan cetak ini.
