# Alur kerja harian {#payroll-officer-workflows}

Bab ini membahas tugas yang dilakukan Petugas Payroll sehari-hari. Setiap
bagian mencantumkan langkah, kolom layar yang penting, token izin di balik
aksi, dan status yang dapat ditemui. Gambar memakai data demo hasil seed yang
diambil untuk edisi ini. Semua record berada di perusahaan `STC`; basis data
hasil seed dimulai tanpa periode, proses, slip gaji, penyesuaian, ekspor, atau
notifikasi.

## Masuk dan orientasi {#payroll-officer-daily}

1. Buka `/login` dan masuk dengan `payroll@example.com` dan kata sandi
   `password`.
2. Aplikasi mengalihkan ke `/dashboard`. Karena peran tidak memiliki
   `hris.identity.user.read`, dasbor menampilkan kartu profil pribadi: inisial
   avatar `PO`, nama **Payroll Officer**, email `payroll@example.com`, lencana
   peran **Payroll**, status **Aktif**, jabatan **Payroll Specialist**, telepon
   `—`, dan tiga kartu **Peran** (`Payroll`), **Status** (`Aktif`), serta
   **Keamanan** (`Nonaktif`).
3. Gunakan bilah atas untuk tombol sidebar, jejak navigasi, lonceng notifikasi,
   pengalih bahasa (`English` / `Bahasa Indonesia`), dan pengalih tema. Sidebar
   menampilkan **Beranda → Dasbor**, **Pekerjaan → Persetujuan / Notifikasi**,
   **Penggajian → Periode & proses / Penyesuaian / Slip gaji**, dan **Laporan →
   Laporan / Ekspor**.
4. Buka menu akun di bagian bawah sidebar untuk **Profil**, **Kata sandi**,
   **Tampilan**, **Keamanan**, dan **Keluar**.

::: figure {#fig-po-dashboard src="assets/screenshots/id/desktop/dashboard-annotated.annotated.webp" alt="Dasbor Petugas Payroll dengan kartu identitas profil dibingkai 1, detail jabatan dan telepon dibingkai 2, dan sidebar dibingkai 3" caption="Tampilan profil pribadi dasbor Petugas Payroll dengan kartu profil (1), detail kontak (2), dan sidebar (3)"}

:::

::: callout {type="tip" title="Tampilan deterministik"}
Tangkapan layar panduan menetapkan `theme=light`, `color-theme=default`, dan
locale halaman agar gambar dapat direproduksi. Peramban Anda sendiri mungkin
menampilkan tema warna berbeda dari **Pengaturan → Tampilan**.

:::

## Buka dan tutup periode penggajian {#payroll-officer-period-tasks}

1. Buka **Penggajian → Periode & proses** (`/payroll`). Halaman memiliki dua
   kartu: **Periode penggajian** dan **Proses penggajian**.
2. Pilih **Buka periode**. Isi **Perusahaan** (default `STC — STC`, satu-satunya
   perusahaan dalam cakupan), **Bulan periode** (`YYYY-MM`, default ke bulan UTC
   saat ini, `2026-01` pada jam panduan tetap), **Tanggal cut-off** (opsional;
   default ke hari terakhir bulan dan harus berada di dalam bulan), dan **Zona
   waktu** (opsional; default ke zona waktu perusahaan `Asia/Jakarta`).
3. Kirim. Toast berbunyi **Periode penggajian dibuka.** dan periode muncul di
   tabel **Periode penggajian** dengan kolom **Perusahaan**, **Periode**,
   **Tanggal cut-off**, **Status** (`Terbuka`), **Ditutup pada** (`—`), dan
   **Aksi**. Periode berstatus TERBUKA dan dapat dipilih di dialog Buat proses.
4. Untuk mengunci periode, pilih **Tutup periode** pada baris TERBUKA. Dialog
   konfirmasi **Tutup periode penggajian ini?** menjelaskan bahwa menutup
   `{periodMonth}` mengambil snapshot populasi dan mengunci periode. Konfirmasi
   untuk menerima **Periode penggajian ditutup.**
5. Penutupan ditolak dengan `CONFLICT_STATE` bila ada proses aktif (bukan FINAL
   atau DIBAYAR); toast kesalahan menampilkan **Perubahan ini bertentangan
   dengan status saat ini. Muat ulang lalu coba lagi.**

::: figure {#fig-po-payroll src="assets/screenshots/id/desktop/payroll-annotated.annotated.webp" alt="Layar Penggajian dengan kartu Periode penggajian dibingkai 1 dan kartu Proses penggajian dibingkai 2, masing-masing menampilkan status kosong dan tombol aksi" caption="Layar periode dan proses dengan kartu periode (1) dan kartu proses (2) pada seed bersih"}

:::

::: callout {type="warning" title="Aturan periode dan audit"}
`periodMonth` harus cocok `YYYY-MM` dan unik per perusahaan; duplikat
mengembalikan `CONFLICT_STATE` (`period_already_exists`). Tanggal cut-off di
luar bulan mengembalikan `VALIDATION_FAILED` (`must_be_inside_period`). Membuka
mengaudit `PAYROLL_PERIOD_OPENED`; menutup mengambil `PopulationSnapshot`
imutabel dan mengaudit `PAYROLL_PERIOD_CLOSED`. Menutup periode yang sudah
ditutup mengembalikan `CONFLICT_STATE` (`already_closed`).

:::

## Buat dan hitung proses penggajian {#payroll-officer-run-tasks}

1. Di `/payroll`, pilih **Buat proses** di kartu **Proses penggajian**. Tombol
   nonaktif selama belum ada periode (seed bersih). Di dialog isi **Periode**
   (pilihan terbaca `{Bulan Tahun} · {Perusahaan} · {Status}`), **Jenis proses**
   (`Reguler` atau `Khusus`), dan hanya untuk **Khusus**, **Alasan** (wajib,
   maksimum 500 karakter).
2. Kirim. Toast berbunyi **Proses penggajian dibuat.** dan proses muncul dengan
   status **Draf**, versi `0`, jumlah karyawan dari snapshot populasi, dan **—**
   untuk bruto/bersih sampai dihitung. Pilih **Lihat proses** untuk membuka
   `/payroll/runs/[id]`.
3. Di halaman detail proses, kartu **Kontrol alur kerja** hanya menampilkan
   langkah yang tersedia untuk status proses, izin Anda, dan pemisahan tugas.
   Untuk proses DRAF pilih **Hitung** dan konfirmasi **Hitung proses penggajian
   ini?**. Proses berpindah DRAF → MENGHITUNG → TINJAUAN, item ditulis dengan
   trace JSON dan total disimpan; toast berbunyi **Proses penggajian dihitung.**
4. Tinjau tabel **Snapshot populasi** (Karyawan, Kelayakan, Waktu snapshot),
   tabel **Tinjauan karyawan** (rincian komponen per karyawan, bruto, potongan,
   biaya pemberi kerja, bersih), kartu **Varians**, kartu **Nilai bulanan**, dan
   kartu **Penyesuaian**.

::: table {#tbl-po-run-steps caption="Kontrol alur kerja proses, status, dan token"}

| Langkah              | Tampil bila (izin dan status)                                          | Kolom formulir atau dialog                                          | Pesan sukses dan peristiwa audit                                                      |
| -------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Hitung               | `hris.payroll.run.execute` dan status `DRAFT`                          | Konfirmasi saja                                                     | **Proses penggajian dihitung.** / `PAYROLL_RUN_CALCULATED`                            |
| Verifikasi           | `hris.payroll.run.verify` dan status `REVIEW`                          | **Catatan** (opsional, maks 500)                                    | **Proses penggajian diverifikasi.** / `PAYROLL_RUN_VERIFIED`                          |
| Setujui              | `hris.payroll.run.approve` dan status `VERIFIED`                       | Konfirmasi saja                                                     | **Proses penggajian disetujui.** / `PAYROLL_RUN_APPROVED`                             |
| Persetujuan keuangan | `hris.payroll.finance.signoff` dan `APPROVED` tanpa persetujuan        | Konfirmasi saja                                                     | **Persetujuan keuangan dicatat.** / `FINANCE_SIGN_OFF` (tidak tampil untuk peran ini) |
| Finalkan             | `hris.payroll.finalize` dan `APPROVED` dengan persetujuan keuangan ada | Konfirmasi menampilkan versi yang diharapkan                        | **Proses penggajian difinalkan.** / `PAYROLL_RUN_FINALIZED`                           |
| Catat pembayaran     | `hris.payroll.paid` dan status `FINALIZED`                             | **Nominal dibayar**, **Referensi pembayaran**, **Status percobaan** | **Pembayaran dicatat.** / `PAYROLL_RUN_PAID` atau `PAYROLL_PAYMENT_FAILED`            |

:::

::: callout {type="warning" title="Proses reguler versus khusus"}
Proses **Reguler** memerlukan periode DITUTUP; membuatnya pada periode
TERBUKA mengembalikan `CONFLICT_STATE` (`period_not_closed`). Proses **Khusus**
memerlukan **Alasan** (`reasonRequired`) dan dapat memakai id karyawan hanya
lewat API; dialog web tidak menampilkan subset karyawan. Hanya satu proses
terbuka (bukan FINAL/DIBAYAR) per periode yang diizinkan (`CONFLICT_STATE`,
`open_run_exists`). Perhitungan gagal dengan `INPUT_DATA_MISSING` (422) bila
karyawan snapshot kekurangan data kepegawaian atau kompensasi efektif, dan
`VALIDATION_FAILED` bila payload tunjangan kompensasi tidak valid.

:::

## Verifikasi, persetujuan, dan serah terima persetujuan keuangan {#payroll-officer-approval-tasks}

1. Pada proses TINJAUAN pilih **Verifikasi**. Isi **Catatan** opsional dan ikat
   versi yang diharapkan. Proses berpindah ke **Terverifikasi** dan toast
   berbunyi **Proses penggajian diverifikasi.**
2. Pada proses TERVERIFIKASI pilih **Setujui** dan konfirmasi. Proses berpindah
   ke **Disetujui** dan toast berbunyi **Proses penggajian disetujui.**
3. Aktor yang membuat proses tidak dapat menyetujui atau memfinalkannya
   (`SELF_APPROVAL_FORBIDDEN`); tombol nonaktif dan menampilkan **Aktor yang membuat proses ini tidak dapat menyetujui atau memfinalkannya.** Pemverifikasi tidak
   dapat menjadi penyetuju, penanda tangan keuangan, atau pemfinal
   (`SEPARATION_OF_DUTIES_VIOLATION`); tombol menampilkan **Anda sudah melakukan langkah lain pada proses ini; pemisahan tugas memblokir aksi ini.**
4. Kontrol **Persetujuan keuangan** tidak terlihat untuk peran ini karena tidak
   memegang `hris.payroll.finance.signoff`. Serahkan id proses yang disetujui
   kepada aktor keuangan (seed: `finance@example.com`, `HRIS-ROLE-009`, atau
   Admin Platform) untuk mencatat persetujuan keuangan pada proses DISETUJUI.
   Kartu **Persetujuan keuangan** menampilkan waktu setelah tercatat.
5. Setelah persetujuan keuangan, proses DISETUJUI menampilkan **Finalkan** untuk
   peran ini. Konfirmasi **Finalkan proses penggajian ini?** (mengirim versi
   yang diharapkan). Finalisasi membekukan item penggajian, membuat slip gaji
   bernomor `PS-YYYYMM-00001…`, menerbitkannya, memberi notifikasi karyawan,
   dan toast berbunyi **Proses penggajian difinalkan.**

::: callout {type="danger" title="Finalisasi adalah titik tanpa kembali"}
Finalisasi memerlukan persetujuan keuangan terpisah; tanpanya server
mengembalikan `FINANCE_APPROVAL_REQUIRED` (422). Finalisasi juga diblokir untuk
pemohon proses (`SELF_APPROVAL_FORBIDDEN`) dan bagi aktor yang memverifikasi
atau menyetujui proses (`SEPARATION_OF_DUTIES_VIOLATION`). Setelah FINAL, item
berstatus `FROZEN`; koreksi berikutnya hanya melalui penyesuaian pasca-final.

:::

## Catat pembayaran {#payroll-officer-payout-tasks}

1. Buka proses FINAL dan pilih **Catat pembayaran**.
2. Isi **Nominal dibayar** (default ke total bersih proses; harus sama dengan
   `totalNet` dengan maksimal 2 desimal), **Referensi pembayaran** (wajib, maks
   128; placeholder **Referensi transfer bank**), dan **Status percobaan**
   (`Berhasil` default, `Gagal`, `Dikembalikan`).
3. Percobaan **Berhasil** memindahkan proses FINAL → DIBAYAR, menandai slip gaji
   DIBAYAR dengan waktu bayar, membuat percobaan pembayaran BERHASIL,
   mengantrekan `payroll.payment.recorded`, mengaudit `PAYROLL_RUN_PAID`, dan
   toast **Pembayaran dicatat.** Percobaan `Gagal` atau `Dikembalikan`
   membiarkan proses FINAL, menulis PaymentAttempt dengan status tersebut, dan
   mengaudit `PAYROLL_PAYMENT_FAILED`; Anda dapat mencoba lagi dengan referensi
   baru.
4. Nominal dibayar berbeda dari `totalNet` mengembalikan `AMOUNT_MISMATCH`
   (422); formulir membiarkan dialog terbuka dan menampilkan **Nominal dibayar
   tidak sama dengan total bersih proses.** Versi diharapkan yang basi
   mengembalikan `CONFLICT_STATE` (`stale_version`); muat ulang proses dan coba
   lagi.

::: figure {#fig-po-mobile-payroll src="assets/screenshots/id/mobile/payroll.webp" alt="Tampilan seluler layar Penggajian yang menampilkan kartu periode dan proses bertumpuk, tombol Buka periode, dan teks status kosong" caption="Layar Penggajian pada viewport seluler (390 × 844)"}

:::

## Slip gaji {#payroll-officer-payslip-tasks}

1. Buka **Penggajian → Slip gaji** (`/payroll/payslips`). Tabel menampilkan
   **Slip**, **Karyawan**, **Periode**, **Perusahaan**, **Status**, **Bruto**,
   **Bersih**, dan **Aksi** (**Lihat**, **Cetak**). Pada seed bersih kartu
   menampilkan **Belum ada slip gaji** dengan **Slip gaji dibuat saat proses
   penggajian difinalkan.**
2. Pilih **Lihat** untuk membuka `/payroll/payslips/[id]`. Header menampilkan
   **Slip gaji {number}** dan `{employee} · {period}`; aksinya **Kembali ke
   slip gaji** dan **Tampilan cetak**. Ringkasan mencantumkan **Karyawan**,
   **Periode**, **Nomor slip gaji**, **Status**, **Bruto**, **Bersih**,
   **Diterbitkan pada**, dan **Dibayar pada**; kartu **Potongan** mencantumkan
   **Komponen** dan **Nominal** atau **Tidak ada potongan tercatat.**
3. Karena peran ini tidak memiliki `hris.document.read`, tombol **Unduh
   dokumen** tidak dirender; gunakan **Tampilan cetak** (`/payslips/[id]`).
   Halaman cetak menampilkan perusahaan, periode, nomor slip gaji, karyawan,
   status, tabel Bruto / baris potongan / Bersih, dan **Dihasilkan dari proses
   penggajian final. Nominal ditampilkan dalam mata uang perusahaan.**, dengan
   **Kembali ke slip gaji** dan tombol **Cetak** peramban.
4. Peran memegang `hris.salary.view`, sehingga bruto, bersih, dan potongan tidak
   disamarkan; peran tanpa token itu akan melihat `••••` dan **Nominal slip
   gaji disembunyikan untuk peran Anda.** Membuka slip gaji menulis
   `PAYSLIP_ACCESSED` dengan flag `own` dan `masked`.

::: figure {#fig-po-payslips src="assets/screenshots/id/desktop/payroll-payslips-annotated.annotated.webp" alt="Layar Slip gaji dengan panel slip gaji kosong dibingkai 1, menjelaskan bahwa slip gaji dibuat saat proses difinalkan" caption="Layar Slip gaji pada seed bersih dengan panel status kosong (1)"}

:::

## Penyesuaian pasca-final {#payroll-officer-adjustment-tasks}

1. Buka **Penggajian → Penyesuaian** (`/payroll/adjustments`). Halaman
   menampilkan tabel **Riwayat penyesuaian** dan tombol **Buat penyesuaian**.
   Tombol nonaktif bila belum ada proses FINAL atau DIBAYAR; teks bantu berbunyi
   **Finalkan atau bayar proses sebelum membuat penyesuaian pasca-final.**
2. Pilih **Buat penyesuaian**. Isi **Proses** (hanya proses FINAL atau DIBAYAR
   di perusahaan `STC`), **Karyawan** (karyawan snapshot proses tersebut),
   **Jenis penyesuaian** (`Pendapatan` atau `Potongan`), **Nominal** (positif,
   maksimal 2 desimal), dan **Alasan** (wajib, maks 500). Kirim. Toast berbunyi
   **Penyesuaian dikirim untuk persetujuan.**
3. Penyesuaian disimpan sebagai **Menunggu persetujuan**, versi proses dinaikkan,
   dan alur kerja `PAYROLL_ADJUSTMENT` dimulai dengan langkah seed
   `payroll_owner` (peran `HRIS-ROLE-004`) lalu `finance` (peran
   `HRIS-ROLE-009`), `allowSelfApproval: false`. Peristiwa audit
   `ADJUSTMENT_CREATED` ditulis.
4. Hanya satu penyesuaian terbuka (MENUNGGU PERSETUJUAN atau DISETUJUI) per
   proses dan karyawan yang diizinkan; penyesuaian kedua mengembalikan
   `ADJUSTMENT_ALREADY_EXISTS` (409, **Sudah ada penyesuaian terbuka untuk
   karyawan dan proses ini.**). Saat alur kerja selesai, penyesuaian menjadi
   **Diterapkan**, dokumen slip gaji selisih dan item `ADJUSTMENT_<TYPE>` beku
   ditulis, `ADJUSTMENT_APPLIED` dan `payroll.adjustment.applied` dipancarkan.
   Alur kerja yang ditolak/dibatalkan menetapkan **Ditolak** dan mengaudit
   `ADJUSTMENT_REJECTED`, membebaskan slot.

::: figure {#fig-po-adjustments src="assets/screenshots/id/desktop/payroll-adjustments-annotated.annotated.webp" alt="Layar Penyesuaian dengan tombol Buat penyesuaian dibingkai 1 dan kartu Riwayat penyesuaian kosong dibingkai 2" caption="Layar Penyesuaian dengan Buat penyesuaian (1) dan riwayat kosong (2)"}

:::

::: callout {type="note" title="Batas persetujuan untuk penyesuaian"}
Item sidebar Persetujuan terlihat karena peran memegang `hris.payroll.run.approve`,
tetapi `/approvals` hanya mencantumkan permintaan cuti dan koreksi kehadiran;
kontrol keputusan halaman detail memerlukan `hris.leave.approve` atau
`hris.attendance.correction.approve`. Petugas Payroll karena itu mengirim
penyesuaian tetapi tidak memutuskannya dari UI ini. Lihat
[Pemecahan masalah](#payroll-officer-troubleshooting).

:::

## Laporan, tampilan tersimpan, dan ekspor {#payroll-officer-report-tasks}

1. Buka **Laporan → Laporan** (`/reports`). Katalog mengelompokkan empat laporan
   yang terlihat: **Karyawan → Jumlah karyawan**, **Penggajian → Ringkasan gaji
   / Varians gaji**, **Kinerja → Distribusi rating kinerja**. Setiap kartu
   menampilkan kunci bertitik, jumlah filter, dan **Buka laporan**.
2. Buka laporan. **Filter** hanya menampilkan filter yang didukung laporan
   dengan **Terapkan filter** dan **Atur ulang**; baris hasil menampilkan
   `N baris` dan **Per {time}**. Kartu **Tampilan tersimpan** mencantumkan
   tampilan Anda; **Simpan tampilan** menyimpan kombinasi filter saat ini dengan
   **Nama tampilan** (maks 120) dan **Visibilitas**; karena peran tidak memegang
   `hris.report.catalog.manage`, hanya **Pribadi** yang tersedia dengan catatan
   **Membagikan tampilan memerlukan izin pengelola katalog laporan.** Tampilan
   milik sendiri menampilkan **Terapkan**, **Ubah**, dan **Hapus**; **Hapus**
   mengonfirmasi `Hapus "{name}"? Tindakan ini tidak dapat dibatalkan.`
3. **Ringkasan gaji**, **Varians gaji**, dan **Distribusi rating kinerja**
   merender **Ekspor** nonaktif dengan **Laporan sensitif ini juga memerlukan
   izin ekspor sensitif.** Kolom rating disamarkan pada **Distribusi rating
   kinerja** dengan **Beberapa field disamarkan untuk peran Anda** dan `Nilai
yang tidak dapat dibaca peran Anda dihilangkan: Rating`.
4. **Jumlah karyawan** tidak sensitif. Tombol **Ekspor** membuka dialog **Minta
   ekspor** dengan **Format** `CSV` atau `HTML` dan **Minta ekspor**; toast
   berbunyi **Ekspor diminta. Pantau kemajuan di Ekspor.** Pekerjaan ekspor
   mengantre sebagai `Dalam antrean`, dirender `Berjalan`, selesai sebagai
   `Siap` (`Done`) atau `Gagal`, dan kedaluwarsa setelah jendela retensi yang
   dikonfigurasi (default 24 jam) menjadi `Kedaluwarsa`.
5. Buka **Laporan → Ekspor** (`/exports`). Header memiliki **Kembali ke laporan**
   dan **Minta ekspor** (hanya menawarkan **Jumlah karyawan**). Tabel
   menampilkan **Laporan**, **Format**, **Status**, **Baris**, **Diminta**,
   **Kedaluwarsa**, dan **Unduh**; paginasi memakai **Pekerjaan lebih baru** /
   **Pekerjaan lebih lama**. **Unduh** hanya aktif untuk artefak siap yang belum
   kedaluwarsa; ia meminta URL bertanda tangan berlaku 300 detik dan mengunduh
   berkas. Artefak kedaluwarsa atau belum siap menampilkan **Artefak ekspor ini
   sudah kedaluwarsa.** atau **Artefak ekspor belum siap.**

::: figure {#fig-po-report-summary src="assets/screenshots/id/desktop/report-summary-annotated.annotated.webp" alt="Laporan Ringkasan gaji dengan tombol Simpan tampilan dan Ekspor nonaktif dibingkai 1 serta kartu Filter dibingkai 2" caption="Laporan Ringkasan gaji dengan tombol aksi (1) dan filter yang didukung (2)"}

:::

::: figure {#fig-po-report-variance src="assets/screenshots/id/desktop/report-payroll-variance.webp" alt="Laporan Varians gaji menampilkan alasan ekspor sensitif nonaktif, tiga filter, jumlah hasil kosong, dan tampilan tersimpan kosong" caption="Laporan Varians gaji pada basis penggajian hasil seed yang kosong"}

:::

::: figure {#fig-po-report-rating src="assets/screenshots/id/desktop/report-performance-rating.webp" alt="Laporan Distribusi rating kinerja menampilkan peringatan rating disamarkan, empat filter, dan status hasil kosong" caption="Laporan Distribusi rating kinerja dengan field Rating disamarkan"}

:::

## Tinjau notifikasi {#payroll-officer-notification-tasks}

1. Buka lonceng di bilah atas atau **Pekerjaan → Notifikasi** (`/notifications`).
2. Gunakan **Semua** / **Belum dibaca** untuk memfilter; **Tandai semua
   dibaca** nonaktif saat jumlah belum dibaca nol. Setiap baris menampilkan
   subjek (atau **Notifikasi**), isi (atau **Tidak ada isi pesan.**), waktu,
   lencana belum dibaca/dibaca, dan **Tandai dibaca**.
3. Seed bersih menampilkan **Tidak ada notifikasi** dengan **Semua beres.
   Peringatan baru akan muncul di sini.** dan **Kembali ke dasbor**;
   mode belum dibaca menampilkan **Tidak ada notifikasi belum dibaca** /
   **Anda sudah membaca semua notifikasi.** dan **Tampilkan semua notifikasi**.
4. Memfinalkan proses mengirim notifikasi dalam aplikasi `payroll.payslip_available`
   (**Slip gaji tersedia** / **Slip gaji Anda untuk {period} sudah
   tersedia.**) kepada pengguna aktif yang emailnya cocok dengan email pribadi
   karyawan snapshot.

::: figure {#fig-po-notifications src="assets/screenshots/id/desktop/notifications-annotated.annotated.webp" alt="Layar Notifikasi dengan filter Semua dan Hanya belum dibaca dibingkai 1 serta panel notifikasi kosong dibingkai 2" caption="Halaman Notifikasi dengan filter (1) dan status kosong (2)"}

:::

## Persetujuan dan layanan mandiri {#payroll-officer-self-service}

1. **Pekerjaan → Persetujuan** (`/approvals`) menampilkan filter **Menunggu** /
   **Selesai** dan teks kosong **Tidak ada persetujuan untuk ditinjau**; ia
   hanya mencantumkan tugas cuti dan koreksi kehadiran, dan peran ini tidak
   memiliki token persetujuan keduanya.
2. **Pengaturan → Profil** (`/settings/profile`): ubah **Nama** (2–120), **Email**
   (valid, unik; mengubahnya menetapkan verifikasi email false dan memicu email
   verifikasi), **Telepon** (maks 40), **Jabatan** (maks 120) dan pilih **Simpan
   profil**; toast **Profil diperbarui.**
3. **Pengaturan → Kata sandi** (`/settings/password`): **Kata sandi saat ini**,
   **Kata sandi baru** (8–128), **Konfirmasi kata sandi baru** (harus cocok);
   perubahan mencabut sesi lain dan toast **Kata sandi diperbarui.** Kata sandi
   saat ini yang salah menampilkan **Kata sandi Anda salah.**
4. **Pengaturan → Tampilan** (`/settings/appearance`): pilih **Tema** (`Terang`,
   `Gelap`, `Sistem`), **Bahasa** (`English` / `Bahasa Indonesia`, disimpan di
   cookie `locale`), dan kartu **Tema warna** dari daftar palet yang dihasilkan
   (default **Stripe**).
5. **Pengaturan → Keamanan** (`/settings/security`): kartu **Autentikasi dua
   faktor** menampilkan **Nonaktif** pada seed. Pilih **Aktifkan 2FA**, konfirmasi
   kata sandi, pindai kode QR atau salin rahasia, masukkan **Kode 6 digit**, dan
   simpan kode cadangan; pilih **Nonaktifkan 2FA** dan konfirmasi kata sandi
   untuk mematikannya.

::: figure {#fig-po-approvals src="assets/screenshots/id/desktop/approvals-annotated.annotated.webp" alt="Layar Persetujuan dengan filter Menunggu dan Selesai dibingkai 1 serta panel persetujuan kosong dibingkai 2" caption="Layar Persetujuan untuk Petugas Payroll dengan hanya tugas cuti/koreksi"}

:::

::: figure {#fig-po-exports src="assets/screenshots/id/desktop/exports-annotated.annotated.webp" alt="Layar Ekspor dengan tombol Minta ekspor dibingkai 1 dan panel pekerjaan ekspor kosong dibingkai 2" caption="Layar Ekspor dengan Minta ekspor (1) dan pekerjaan kosong (2)"}

:::

## Serah terima lintas modul {#payroll-officer-handoffs}

::: table {#tbl-po-handoffs caption="Aksi Petugas Payroll dan efek hilirnya"}

| Aksi                                  | Efek hilir                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Buka periode                          | Periode tersedia untuk pembuatan proses; audit `PAYROLL_PERIOD_OPENED`                                                    |
| Tutup periode                         | Snapshot populasi terkunci; periode ditutup; proses aktif memblokir penutupan; audit `PAYROLL_PERIOD_CLOSED`              |
| Buat proses                           | Baris snapshot ditulis dengan kelayakan; satu proses terbuka per periode; audit `PAYROLL_RUN_CREATED`                     |
| Hitung proses                         | Item penggajian dengan trace JSON; total disimpan; status TINJAUAN; audit `PAYROLL_RUN_CALCULATED`                        |
| Verifikasi / Setujui                  | Versi bertambah; aktor tercatat membatasi langkah berikutnya; peristiwa audit ditulis                                     |
| Persetujuan keuangan (aktor lain)     | Menetapkan `financeSignOffAt/By`; mengaktifkan Finalkan untuk peran ini; audit `FINANCE_SIGN_OFF`                         |
| Finalkan                              | Item FROZEN; slip gaji DIBUAT→DITERBITKAN dengan dokumen; notifikasi; `payroll.finalized`; audit                          |
| Catat pembayaran (Berhasil)           | Proses DIBAYAR; slip gaji DIBAYAR; percobaan pembayaran BERHASIL; `payroll.payment.recorded`; audit `PAYROLL_RUN_PAID`    |
| Catat pembayaran (Gagal/Dikembalikan) | Proses tetap FINAL; percobaan pembayaran dicatat; audit `PAYROLL_PAYMENT_FAILED`                                          |
| Buat penyesuaian                      | Penyesuaian MENUNGGU PERSETUJUAN + alur kerja PAYROLL_ADJUSTMENT; versi proses naik; audit `ADJUSTMENT_CREATED`           |
| Alur kerja menyelesaikan penyesuaian  | Penyesuaian DITERAPKAN; dokumen slip gaji selisih dan item beku; `payroll.adjustment.applied`; audit `ADJUSTMENT_APPLIED` |
| Minta ekspor                          | Pekerjaan ekspor DALAM ANTREAN; output worker; audit `EXPORT_REQUESTED` / `EXPORT_COMPLETED` / `EXPORT_DOWNLOADED`        |
| Simpan, ubah, atau hapus tampilan     | Tampilan pribadi disimpan untuk aktor; konflik mengembalikan `REPORT_VIEW_CONFLICT`                                       |

:::
