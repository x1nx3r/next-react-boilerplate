# Navigasi, izin, dan tindakan yang dapat dijangkau {#finance-analyst-pages}

Bab ini mencerminkan keluaran
`node scripts/manual/coverage.mjs --role finance-analyst` pada versi basis
`W9.0`: **12 token izin diberikan**, **13 item navigasi terlihat**, **19 halaman
yang dapat dijangkau** (6 hanya melalui penjaga URL langsung, tidak tertaut dari
navigasi) dan **7 server action berizin** dari 102 aksi ter-ekspor. Navigasi
dihitung dari `src/config/navigation.ts` dan registri izin di
`src/lib/identity/permission-registry.ts`.

## Peta navigasi sidebar {#finance-analyst-navigation}

Sidebar hanya menampilkan grup dan item yang syarat izinnya lolos. Untuk
`finance@example.com` grup yang terlihat adalah **Beranda**, **Pekerjaan**,
**Penggajian**, **Laporan**, **Administrasi**, dan **Pengaturan** (item
pengaturan berada di menu akun/tata letak pengaturan, bukan grup sidebar).
Sidebar persisten juga menampilkan nama produk, label peran masuk `Finance`,
pengalih bahasa, dan blok akun `Finance Analyst` / `Finance`.

::: table {#tbl-fin-nav caption="Item navigasi sidebar yang terlihat oleh Analis Keuangan"}

| Grup         | Item (EN / ID)                    | Href                   | Syarat izin                                                               |
| ------------ | --------------------------------- | ---------------------- | ------------------------------------------------------------------------- |
| Beranda      | Dashboard / Dasbor                | `/dashboard`           | tidak ada (item tanpa penjaga)                                            |
| Pekerjaan    | Notifications / Notifikasi        | `/notifications`       | tidak ada (item tanpa penjaga)                                            |
| Penggajian   | Periods & runs / Periode & proses | `/payroll`             | `hris.payroll.period.read` ATAU `hris.payroll.run.read`                   |
| Penggajian   | Payslips / Slip gaji              | `/payroll/payslips`    | `hris.payroll.payslip.read`                                               |
| Laporan      | Reports / Laporan                 | `/reports`             | `hris.report.view`                                                        |
| Laporan      | Exports / Ekspor                  | `/exports`             | (`hris.report.export` ATAU `hris.audit.read`) DAN grup `hris.report.view` |
| Administrasi | Users / Pengguna                  | `/admin/users`         | `hris.identity.user.read`                                                 |
| Administrasi | Roles / Peran                     | `/admin/roles`         | `hris.identity.role.read`                                                 |
| Administrasi | Audit log / Log audit             | `/admin/audit`         | `hris.audit.read`                                                         |
| Pengaturan   | Profile / Profil                  | `/settings/profile`    | tidak ada                                                                 |
| Pengaturan   | Password / Kata sandi             | `/settings/password`   | tidak ada                                                                 |
| Pengaturan   | Appearance / Tampilan             | `/settings/appearance` | tidak ada                                                                 |
| Pengaturan   | Security / Keamanan               | `/settings/security`   | tidak ada                                                                 |

:::

Grup **Pekerjaan** hanya menampilkan **Notifikasi** karena item **Persetujuan**
memerlukan salah satu `hris.leave.approve`, `hris.attendance.correction.approve`,
`hris.developmentplan.approve`, atau `hris.payroll.run.approve`, yang tidak
dipegang Analis Keuangan. Grup **Penggajian** melewatkan **Penyesuaian** karena
memerlukan `hris.payroll.adjustment.read` atau `hris.payroll.adjust`. Grup
**Administrasi** melewatkan **Cakupan akses** karena memerlukan
`hris.identity.access.manage`. Grup **Orang**, **Saya**, **Rekrutmen**, dan
**Kinerja** tersembunyi sepenuhnya karena peran tidak memegang izin baca
modulnya.

::: figure {#fig-fin-dashboard-annotated src="assets/screenshots/id/desktop/dashboard-annotated.annotated.webp" alt="Dasbor Analis Keuangan beranotasi dengan kotak bernomor di sekitar grup sidebar yang terlihat, empat kartu statistik, dua grafik dan tabel pengguna terbaru" caption="Navigasi terlihat, metrik dasbor dan pengguna terbaru" width="100%"}
:::

## Matriks izin {#finance-analyst-permission-matrix}

Peran memberikan 12 token. Registri berisi total 100 token; 12 token Analis
Keuangan didaftar lebih dulu, disusul token yang ketiadaannya membentuk batas
peran.

::: table {#tbl-fin-permissions caption="Token izin yang diberikan ke HRIS-ROLE-009"}

| Token                           | Label registri                                          | Dipakai oleh                                                                                                      |
| ------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `hris.payroll.period.read`      | read payroll periods                                    | Kartu periode `/payroll`; pembacaan periode di laporan dan API                                                    |
| `hris.payroll.run.read`         | read runs, items, variance                              | Kartu proses `/payroll`, `/payroll/runs/[id]`, `/reports/payroll.summary`, `/reports/payroll.variance`            |
| `hris.payroll.finance.signoff`  | Finance sign-off on APPROVED step                       | Kontrol persetujuan keuangan `/payroll/runs/[id]`; `financeSignOffAction`                                         |
| `hris.payroll.paid`             | record payout                                           | Kontrol pencatatan pembayaran `/payroll/runs/[id]`; `recordPayoutAction`                                          |
| `hris.payroll.payslip.read`     | read payslips in scope (own/team/company by data scope) | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`; laporan dan API slip gaji                        |
| `hris.salary.view`              | unmask salary fields                                    | Total proses, bruto/bersih/potongan slip gaji, kolom ringkasan dan varians penggajian, varians proses             |
| `hris.report.view`              | view reports in scope                                   | Grup Laporan dan `/reports`, `/reports/[key]`; aksi tampilan tersimpan                                            |
| `hris.report.export`            | request report exports                                  | Tombol Ekspor di `/reports/[key]` dan `/exports`; `requestExportAction`; token unduhan ekspor                     |
| `hris.audit.read`               | query/export audit events                               | `/admin/audit`, `/reports/audit.events`; `/exports` menampilkan pekerjaan ekspor perusahaan; token unduhan ekspor |
| `hris.identity.user.read`       | list/read user accounts in scope                        | `/admin/users`, cabang statistik dasbor, filter aktor audit; `refreshIdentityUsersAction`                         |
| `hris.identity.role.read`       | list roles and permission mappings                      | `/admin/roles`, `/admin/roles/[id]`; lencana peran daftar pengguna                                                |
| `hris.identity.permission.read` | read the permission catalog                             | Label izin detail peran dan pembacaan katalog izin                                                                |

:::

::: table {#tbl-fin-missing-permissions caption="Token izin yang tidak dipegang dan batas yang ditegakkannya"}

| Token yang tidak dipegang                                                                                            | Apa yang diblokir ketiadaannya                                                                     |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `hris.payroll.period.manage`                                                                                         | Kontrol Buka periode dan Tutup periode di `/payroll`                                               |
| `hris.payroll.run.execute`                                                                                           | Kontrol Buat proses dan Hitung                                                                     |
| `hris.payroll.run.verify`                                                                                            | Kontrol Verifikasi pada proses tinjauan                                                            |
| `hris.payroll.run.approve`                                                                                           | Kontrol Setujui serta item navigasi dan halaman `/approvals`                                       |
| `hris.payroll.finalize`                                                                                              | Kontrol Finalkan pada proses yang disetujui                                                        |
| `hris.payroll.adjustment.read`, `hris.payroll.adjust`                                                                | `/payroll/adjustments`, kartu penyesuaian detail proses, dan item navigasi Penyesuaian             |
| `hris.payroll.monthlyvalue.read`                                                                                     | Blok Nilai bulanan di `/payroll/runs/[id]`                                                         |
| `hris.export`                                                                                                        | Ekspor laporan sensitif (Ringkasan gaji, Varians gaji, Distribusi rating kinerja, Peristiwa audit) |
| `hris.report.catalog.manage`                                                                                         | Membagikan tampilan tersimpan (hanya Pribadi yang ditawarkan)                                      |
| `hris.performance.cycle.read`                                                                                        | Kolom `rating` Distribusi rating kinerja (disamarkan)                                              |
| `hris.statutory.view`                                                                                                | Kolom NIK/NPWP/BPJS/bank Direktori karyawan (juga tersembunyi oleh izin lihat laporan)             |
| `hris.document.read`                                                                                                 | Tombol Unduh dokumen pada detail slip gaji                                                         |
| `hris.self.read`                                                                                                     | `/me/profile` dan semua rute `/me/*`, termasuk `/me/payslips` (dialihkan ke `/403`)                |
| `hris.employee.read`, `hris.org.read`, `hris.attendance.read`, `hris.leave.read`                                     | Layar dan laporan karyawan, organisasi, kehadiran, dan cuti                                        |
| `hris.identity.user.manage`, `hris.identity.role.manage`, `hris.identity.access.manage`, `hris.identity.impersonate` | Manajemen pengguna, peran, akses, dan penyamaran                                                   |

:::

## Halaman yang dapat dijangkau {#finance-analyst-reachable-pages}

Matriks cakupan mendaftar 19 halaman yang dapat dijangkau. Enam tidak tertaut
dari navigasi dan hanya dapat dijangkau lewat penjaga halaman:
`/admin/roles/[id]`, `/me/payslips`, `/payroll/payslips/[id]`,
`/payroll/runs/[id]`, `/payslips/[id]`, dan `/reports/[key]`.

::: table {#tbl-fin-pages caption="Halaman dan penjaga yang dapat dijangkau Analis Keuangan"}

| Rute                     | Izin penjaga                                   | Lewat         | Keadaan seed dan catatan                                                                                                                    |
| ------------------------ | ---------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`             | `hris.identity.user.read`                      | nav + penjaga | Cabang dasbor admin penuh karena peran memegang `hris.identity.user.read`                                                                   |
| `/notifications`         | —                                              | nav           | Keadaan kosong (0 notifikasi hasil seed)                                                                                                    |
| `/payroll`               | `hris.payroll.period.read`                     | nav + penjaga | Kartu periode dan proses, keduanya kosong; tombol Buka/Buat tidak ada                                                                       |
| `/payroll/payslips`      | `hris.payroll.payslip.read`                    | nav + penjaga | Keadaan kosong; nominal tidak disamarkan karena peran memegang `hris.salary.view`                                                           |
| `/payroll/payslips/[id]` | `hris.payroll.payslip.read`                    | penjaga       | Tidak ada slip gaji hasil seed; rute detail didokumentasikan di referensi layar                                                             |
| `/payroll/runs/[id]`     | `hris.payroll.run.read`                        | penjaga       | Tidak ada proses hasil seed; kontrol alur kerja, populasi, tinjauan, dan varians didokumentasikan                                           |
| `/payslips/[id]`         | `hris.payroll.payslip.read`                    | penjaga       | Slip gaji cetak; tidak ada slip hasil seed                                                                                                  |
| `/me/payslips`           | `hris.payroll.payslip.read` + `hris.self.read` | penjaga       | Cakupan melaporkan token penjaga pertama, tetapi halaman juga memerlukan `hris.self.read` yang tidak dipegang, sehingga dialihkan ke `/403` |
| `/reports`               | `hris.report.view`                             | nav + penjaga | Enam kartu laporan dalam lima grup modul                                                                                                    |
| `/reports/[key]`         | `hris.report.view`                             | penjaga       | Enam kunci laporan terjangkau; kunci lain 404 atau dialihkan ke `/403`                                                                      |
| `/exports`               | `hris.report.view`                             | nav + penjaga | Keadaan kosong; dialog minta ekspor hanya menawarkan laporan non-sensitif                                                                   |
| `/admin/users`           | `hris.identity.user.read`                      | nav + penjaga | 12 pengguna hasil seed; kode karyawan disamarkan kecuali `STC-00009`; kolom Aksi kosong                                                     |
| `/admin/roles`           | `hris.identity.role.read`                      | nav + penjaga | 12 peran; hanya aksi **Lihat peran**                                                                                                        |
| `/admin/roles/[id]`      | `hris.identity.role.read`                      | penjaga       | Detail peran dengan pemetaan izin per modul; peran sistem hanya baca                                                                        |
| `/admin/audit`           | `hris.audit.read`                              | nav + penjaga | Keadaan kosong (0 peristiwa audit); jejak audit hanya baca dalam cakupan perusahaan                                                         |
| `/settings/profile`      | —                                              | nav           | Formulir profil terisi `Finance Analyst` / `finance@example.com`                                                                            |
| `/settings/password`     | —                                              | nav           | Kartu ubah kata sandi                                                                                                                       |
| `/settings/appearance`   | —                                              | nav           | Tema, bahasa, dan 38 kartu tema warna                                                                                                       |
| `/settings/security`     | —                                              | nav           | Kartu autentikasi dua faktor, Nonaktif saat seed                                                                                            |

:::

## Halaman hanya lewat URL langsung {#finance-analyst-direct-pages}

Enam rute ini muncul di matriks cakupan tetapi tidak memiliki item navigasi.
Rute tetap terselesaikan saat diketik atau ditautkan dari dalam layar, tunduk
pada penjaga halaman.

::: table {#tbl-fin-direct-pages caption="Halaman yang dapat dijangkau tanpa tertaut dari navigasi"}

| Rute                     | Titik masuk pengguna                                                       | Catatan                                                                                   |
| ------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `/admin/roles/[id]`      | Tautan nama peran dan tombol **Lihat peran** di `/admin/roles`             | Memakai ID peran (ULID) dari peran hasil seed; peran sistem menampilkan footer hanya baca |
| `/payroll/payslips/[id]` | Tombol **Lihat** pada baris slip gaji                                      | Memerlukan `hris.payroll.payslip.read`; menulis peristiwa audit `PAYSLIP_ACCESSED`        |
| `/payslips/[id]`         | Tombol **Cetak** pada baris slip atau **Tampilan cetak** di halaman detail | Tata letak cetak mandiri; berisi **Kembali ke slip gaji** dan kontrol **Cetak**           |
| `/payroll/runs/[id]`     | Tombol **Lihat proses** pada baris proses                                  | Menampilkan kontrol alur kerja yang diizinkan peran dan status proses                     |
| `/reports/[key]`         | Tombol kartu **Buka laporan** di `/reports`                                | Enam kunci terjangkau; `employee.directory` dialihkan ke `/403`                           |
| `/me/payslips`           | Tanpa tautan (item navigasi tersembunyi karena `hris.self.read`)           | Dialihkan ke `/403` untuk Analis Keuangan karena `hris.self.read` tidak dipegang          |

:::

## Server action yang dapat dijangkau {#finance-analyst-actions}

Cakupan memindai server action ter-ekspor (modul `"use server"`) dan
melaporkan aksi yang token izinnya beririsan dengan token peran: **7 dari 102**.

::: table {#tbl-fin-actions caption="Server action berizin yang dapat dijangkau Analis Keuangan"}

| Aksi                         | Berkas                            | Izin yang dipegang             | Pemicu dan perilaku                                                                                                                                                     |
| ---------------------------- | --------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `refreshIdentityUsersAction` | `src/lib/identity/actions.ts`     | `hris.identity.user.read`      | Tombol **Muat ulang** di `/admin/users`; merevalidasi `/admin/users` dan mengembalikan `{ ok: true }`                                                                   |
| `financeSignOffAction`       | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.finance.signoff` | Dialog konfirmasi di `/payroll/runs/[id]`; mencatat persetujuan, menaikkan versi proses, menulis audit `FINANCE_SIGN_OFF`                                               |
| `recordPayoutAction`         | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.paid`            | Dialog pembayaran di `/payroll/runs/[id]`; mencatat percobaan pembayaran, membayar proses saat berhasil, menulis audit `PAYROLL_RUN_PAID` atau `PAYROLL_PAYMENT_FAILED` |
| `requestExportAction`        | `src/lib/reporting/ui-actions.ts` | `hris.report.export`           | Dialog **Minta ekspor** di `/exports` atau halaman laporan; mengantrekan `ReportExportJob` dan merevalidasi `/exports` serta laporan                                    |
| `createSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | Dialog **Simpan tampilan** di halaman laporan; menyisipkan tampilan tersimpan pribadi                                                                                   |
| `updateSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | **Ubah** pada tampilan tersimpan milik sendiri; memperbarui nama dan visibilitas (Pribadi untuk peran ini)                                                              |
| `deleteSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | **Hapus** pada tampilan tersimpan milik sendiri; dikonfirmasi AlertDialog                                                                                               |

:::

## Aksi khusus sesi dan yang dilaporkan ke UI {#finance-analyst-session-actions}

Beberapa aksi yang dipakai layar Analis Keuangan tidak membawa token izin statis
pada pemindaian cakupan karena bergantung pada sesi dan otorisasi tingkat data.
Aksi tersebut dapat dijangkau dari layar peran:

- `createExportDownloadTokenAction` (`src/lib/reporting/ui-actions.ts`) — tombol
  **Unduh** di `/exports`; tanpa token statis pada pemindai cakupan, tetapi
  `createExportDownloadToken` memeriksa ulang pekerjaan, tenant, izin ekspor
  saat ini, dan cakupan perusahaan, lalu menerbitkan token bertanda tangan
  berlaku 300 detik.
- `updateProfileAction` (`src/lib/settings/actions.ts`) — **Simpan profil** di
  `/settings/profile`; memperbarui nama, email, telepon, dan jabatan pengguna
  terautentikasi, serta mengirim email verifikasi bila email berubah.
- `setLocale` (`src/lib/i18n/locale-actions.ts`) — pemilih bahasa di
  `/settings/appearance` dan bilah atas; menulis cookie `locale`.
- `markNotificationReadAction` dan `markAllNotificationsReadAction`
  (`src/app/(app)/notifications/actions.ts`) — **Tandai dibaca** dan **Tandai
  semua dibaca** di `/notifications`; dibatasi ke notifikasi milik aktor.
- Panggilan klien Better Auth (`authClient.changePassword`,
  `authClient.twoFactor.enable`, `authClient.twoFactor.verifyTotp`,
  `authClient.twoFactor.disable`) — formulir kata sandi dan keamanan; memanggil
  route handler auth, bukan server action Next.js.

## Celah cakupan yang dijelaskan {#finance-analyst-gaps}

Perintah cakupan melaporkan tidak ada kode peran yang hilang, tidak ada akun
demo yang hilang, tidak ada item navigasi tanpa rute halaman, dan tidak ada
token izin tak dikenal di navigasi, penjaga halaman, atau aksi. Celah
informasional yang tersisa dijelaskan di sini dan tidak memerlukan perubahan
produk untuk panduan peran ini:

::: table {#tbl-fin-gaps caption="Celah cakupan yang dilaporkan untuk Analis Keuangan dan maknanya"}

| Kategori celah cakupan                         | Item yang dilaporkan                                                                                                                                                                                  | Makna bagi Analis Keuangan                                                                                                                                                                                                     |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Halaman app tanpa token izin                   | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security`                                    | Notifikasi dan pengaturan adalah layanan mandiri khusus sesi; `/approvals` juga memeriksa `APPROVAL_PERMISSIONS` saat runtime dan dialihkan ke `/403`; `/me/attendance/corrections` tetap tersembunyi di balik penjaga grup/Me |
| Server action tanpa pemeriksaan izin           | Aksi kehadiran, SDM, rekrutmen, kinerja, karyawan, akhir penyamaran identitas, `confirmPasswordAction`, `createExportDownloadTokenAction`, `updateProfileAction`, `setLocale`, aksi tandai notifikasi | Hanya token unduhan laporan, ubah profil, ganti bahasa, dan tandai notifikasi yang dipakai layar Analis Keuangan; sisanya tak terjangkau karena halamannya terlarang                                                           |
| Halaman terjangkau yang tidak tertaut navigasi | `/admin/roles/[id]`, `/me/payslips`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`, `/payslips/[id]`, `/reports/[key]`                                                                               | Lima adalah rute detail normal dari daftar atau kartu; `/me/payslips` mengarah ke `/403` untuk peran ini karena juga memerlukan `hris.self.read`                                                                               |

:::

::: callout {type="note" title="Pembacaan penjaga statis untuk halaman dua token"}
`/me/payslips` memeriksa `hris.payroll.payslip.read` lebih dulu lalu
`hris.self.read`. Pemindai cakupan hanya mencatat token pertama, sehingga rute
tampil di halaman terjangkau, sementara aplikasi langsung mengalihkan ke `/403`
untuk Analis Keuangan. Panduan ini mengikuti perilaku langsung dan tidak
mengambil tangkapan layar `/me/payslips`.
:::
