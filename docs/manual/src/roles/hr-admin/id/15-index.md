# Indeks dan rujukan cepat {#hr-admin-index}

Indeks ini memetakan bab panduan, rute yang dapat dijangkau, dan istilah kunci ke penjelasannya. Gunakan bookmark PDF atau tautan internal untuk melompat ke anchor yang dirujuk.

## Bab panduan {#hr-admin-index-chapters}

- [Sekilas peran Admin HR](#hr-admin-overview) — fakta peran, kemampuan, dan daftar yang tidak dapat dilakukan.
- [Referensi layar dan field](#hr-admin-screens) — setiap layar, dialog, dan field yang dapat dijangkau.
- [Halaman, tindakan, dan matriks izin](#hr-admin-pages-and-actions) — peta navigasi, matriks 55 token, halaman/action terjangkau, dan audit API.
- [Alur kerja dan serah terima lintas modul](#hr-admin-workflows) — tugas harian, serah terima, audit, dan notifikasi.
- [Pemecahan masalah, validasi, dan galat](#hr-admin-troubleshooting) — 403/404, aturan validasi, kode galat, keadaan kosong, dan FAQ.
- [Glosarium peran Admin HR](#hr-admin-glossary) — kosakata khusus peran.

## Indeks rute {#hr-admin-index-routes}

::: table {#hr-admin-index-routes-table caption="Indeks rute cepat beserta tujuan dan kemampuan"}

| Rute                                     | Tujuan                  | Kemampuan utama                                                    |
| ---------------------------------------- | ----------------------- | ------------------------------------------------------------------ |
| `/dashboard`                             | Dasbor pribadi fallback | Ringkasan akun/pintasan pengaturan                                 |
| `/people`                                | Direktori karyawan      | Cari/filter/daftar karyawan                                        |
| `/people/new`                            | Karyawan baru           | Buat person + karyawan + employment                                |
| `/people/[id]`                           | Profil karyawan         | Tab profil, timeline, dokumen, onboarding                          |
| `/people/[id]?tab=timeline`              | Timeline employment     | Buat/batalkan peristiwa employment                                 |
| `/people/[id]?tab=documents`             | Dokumen karyawan        | Unggah/unduh dokumen berversi                                      |
| `/people/[id]?tab=onboarding`            | Checklist onboarding    | Buat, selesaikan, dan waive tugas                                  |
| `/organization`                          | Pohon organisasi        | Hierarki unit dan occupancy                                        |
| `/organization?tab=positions`            | Posisi                  | Buat/edit/arsip posisi                                             |
| `/organization?tab=masters`              | Data master             | Kelola nilai master per tipe                                       |
| `/attendance`                            | Administrasi kehadiran  | Situs (tab bawaan)                                                 |
| `/attendance?tab=shifts`                 | Administrasi kehadiran  | Shift                                                              |
| `/attendance?tab=schedules`              | Administrasi kehadiran  | Jadwal                                                             |
| `/attendance/days`                       | Hari kehadiran          | Hari terhitung terfilter                                           |
| `/attendance/exceptions`                 | Pengecualian kehadiran  | Pengecualian absen hilang                                          |
| `/attendance/corrections`                | Koreksi kehadiran       | Kirim/daftar/putuskan koreksi                                      |
| `/corrections/bulk`                      | Koreksi massal          | Dry-run/terapkan hingga 200 baris                                  |
| `/corrections/[correctionId]/decision`   | Keputusan koreksi       | Setujui/tolak/kembalikan dengan komentar                           |
| `/me/profile`                            | Profil saya             | Ringkasan baca + edit mandiri                                      |
| `/me/attendance`                         | Kehadiran saya          | Absen, riwayat, kuota                                              |
| `/me/attendance/corrections`             | Koreksi saya            | Kirim/lacak koreksi sendiri                                        |
| `/me/leave`                              | Cuti saya               | Saldo, pengajuan sendiri, override batal                           |
| `/me/payslips`                           | Slip gaji saya          | Daftar slip sendiri                                                |
| `/approvals`                             | Pusat persetujuan       | Tugas pending/completed                                            |
| `/approvals/[id]`                        | Detail persetujuan      | Workflow, pengajuan, keputusan, timeline                           |
| `/notifications`                         | Notifikasi              | Kotak masuk, filter unread, tandai baca                            |
| `/payroll/payslips`                      | Slip gaji               | Daftar slip cakupan perusahaan                                     |
| `/payroll/payslips/[id]`                 | Detail slip gaji        | Ringkasan, potongan, unduh/cetak                                   |
| `/payslips/[id]`                         | Slip cetak              | Tampilan cetak mandiri                                             |
| `/performance`                           | Siklus kinerja          | Daftar siklus, buat/publish/close                                  |
| `/performance/cycles/[id]`               | Detail siklus           | Konfigurasi, progress, review, sasaran                             |
| `/performance/my`                        | Kinerja saya            | Sasaran, self, peer, hasil sendiri                                 |
| `/performance/team`                      | Tinjauan tim            | Sasaran, penilaian, penugasan peer                                 |
| `/performance/competency`                | Kompetensi              | Gap (tab bawaan)                                                   |
| `/performance/competency?tab=frameworks` | Kompetensi              | Kerangka dan kompetensi                                            |
| `/performance/competency?tab=mappings`   | Kompetensi              | Pemetaan kompetensi posisi                                         |
| `/performance/development`               | Rencana pengembangan    | Buat/kirim/tutup rencana                                           |
| `/performance/career`                    | Karier                  | Tampilan kesiapan dan jalur karier                                 |
| `/reports`                               | Katalog laporan         | Kartu laporan yang dapat diakses                                   |
| `/reports/[key]`                         | Detail laporan          | Filter, hasil, tampilan tersimpan, ekspor                          |
| `/exports`                               | Ekspor                  | Job ekspor, status, unduhan                                        |
| `/admin/audit`                           | Log audit               | Event audit hanya baca                                             |
| `/careers/[tenant]`                      | Portal karier publik    | Daftar lowongan terpublikasi (kode tenant, mis. `STC`)             |
| `/careers/[tenant]/jobs/[id]`            | Detail lowongan publik  | Deskripsi lowongan dan titik masuk lamaran kandidat                |
| `/careers/[tenant]/me/profile`           | Area profil kandidat    | Profil kandidat; sesi HRD melihat kartu candidate-account-required |
| `/settings/profile`                      | Pengaturan profil       | Profil akun                                                        |
| `/settings/password`                     | Pengaturan kata sandi   | Ganti kata sandi                                                   |
| `/settings/appearance`                   | Pengaturan tampilan     | Tema, bahasa, tema warna                                           |
| `/settings/security`                     | Pengaturan keamanan     | Autentikasi dua faktor                                             |

:::

## Indeks cepat izin {#hr-admin-index-permissions}

- Token validasi people — [matriks izin people](#hr-admin-permission-matrix-people).
- Token kehadiran/cuti/payroll/work — [matriks izin kehadiran](#hr-admin-permission-matrix-attendance).
- Token kinerja/laporan/admin — [matriks izin lainnya](#hr-admin-permission-matrix-other).
- Permukaan API-only — [audit rute dan API](#hr-admin-route-api-audit).
- Izin hilang dan rute 403 — [tabel 403](#hr-admin-403-table) dan [daftar tidak dapat dilakukan](#hr-admin-cannot-do-list).

## Indeks cepat galat dan status {#hr-admin-index-states}

- Aturan validasi — [aturan validasi](#hr-admin-validation-rules).
- Galat umum/auth/workflow — [kode galat umum](#hr-admin-error-codes-common).
- Galat people/organisasi — [kode galat people](#hr-admin-error-codes-people).
- Galat kehadiran/cuti — [kode galat kehadiran](#hr-admin-error-codes-attendance).
- Galat kinerja/laporan — [kode galat kinerja](#hr-admin-error-codes-performance).
- Keadaan kosong — [daftar kosong dan keadaan awal](#hr-admin-troubleshooting-empty-states).
- FAQ — [pertanyaan yang sering diajukan](#hr-admin-faq).
- Glosarium — [glosarium peran](#hr-admin-glossary) dan [glosarium bersama](#glossary).
