# Alur kerja contoh {#sample-workflow}

## Langkah demi langkah {#sample-workflow-steps}

1. Masuk dengan akun demo yang tercantum di sampul.
2. Buka dasbor dari grup sidebar **Beranda**.
3. Tinjau kartu ringkasan pribadi dan tabel item mendatang.
4. Buka **Profil saya** dari grup **Saya** untuk memperbarui kolom swalayan.

::: callout {type="tip" title="Jaga kejujuran gambar"}
Setiap gambar harus menampilkan layar hasil seed yang nyata. Jika harness
tidak dapat menjangkau halaman dengan peran demo, halaman itu tidak dapat
dijangkau peran tersebut dan tidak boleh tampil sebagai langkah dalam panduan.
:::

## Gambar bernomor {#sample-figure}

Gambar di bawah menunjukkan wireframe dasbor untuk build contoh. Gambar ini
dirujuk lewat jangkarnya, [dasbor contoh](#fig-sample-dashboard).

::: figure {#fig-sample-dashboard src="assets/sample-dashboard.png" alt="Wireframe dasbor dengan sidebar STC HRIS, kartu ringkasan pribadi, tabel item mendatang, dan pemberitahuan lingkungan demo" caption="Wireframe dasbor contoh yang dirender dari data demo hasil seed"}
:::

## Panel beranotasi {#sample-annotated}

Manifest anotasi mendeskripsikan kotak, panah, dan label dalam piksel gambar.
Harness menerapkannya ke gambar tangkapan, menghasilkan varian beranotasi di
sebelah gambar asli.

::: figure {#fig-sample-annotated src="assets/sample-annotated-panel.png" alt="Wireframe profil saya dengan kartu profil berkotak berlabel 1 dan panah berlabel 2 yang menunjuk ke bagian kolom swalayan" caption="Panel contoh beranotasi dengan kotak bernomor dan label panah"}
:::

::: callout {type="warning" title="Tanpa data nyata"}
Jangan pernah menganotasi atau menerbitkan tangkapan layar yang memuat nama
karyawan nyata, data pelanggan, nilai payroll produksi, atau kredensial.
Gunakan akun demo hasil seed dan atur ulang data demo bila perlu.
:::

## Meninjau build contoh {#sample-reviewing}

Jalankan `make manual-build ROLE=sample-role` lalu periksa sampul, nomor
halaman daftar isi, header, footer, gambar, tabel, callout, dan glosarium
terhadap daftar periksa di `docs/manual/README.md`.
