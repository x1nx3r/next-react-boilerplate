# Penanganan masalah Manajer Perekrutan {#hiring-manager-troubleshooting}

Bab ini mencantumkan kesalahan, status kosong, kontrol nonaktif, dan pesan
validasi yang ditemui Manajer Perekrutan, beserta teks UI bahasa Inggris dan
Indonesia yang tepat serta kode server di baliknya. Gejala bersama (masuk,
sesi, dua faktor, kesalahan halaman umum) ada di [Kesalahan umum](#common-errors);
bab ini mencakup permukaan perekrutan dan layanan mandiri `HRIS-ROLE-006`.

## Pemeriksaan pertama {#hiring-manager-troubleshooting-first-checks}

1. Pastikan Anda masuk sebagai `hiring.manager@example.com`, bukan akun demo
   lain. Menu akun menampilkan `Hiring Manager` dan sidebar tepat memiliki
   grup Beranda, Pekerjaan, Rekrutmen, dan Laporan.
2. Pastikan tautan karyawan: lowongan harus mengisi `Manajer perekrutan`
   dengan `STC-00006` (data karyawan yang tertaut melalui
   `persons.personal_email = hiring.manager@example.com`). Tanpa penugasan
   itu cakupan perekrutan hanya-ditugaskan mengembalikan nol lowongan.
3. Pastikan versi dasar pada sampul panduan (`W9.0`) cocok dengan build
   aplikasi dan rute yang Anda buka memang ada.
4. Periksa URL halaman dan apakah aksi tersebut milik peran lain (lihat
   [Daftar terlarang dan di luar cakupan](#hiring-manager-boundaries)).
5. Bila daftar kosong pada basis data hasil seed, pastikan seed tidak memiliki
   data perekrutan: lowongan, kandidat, lamaran, wawancara, penawaran, dan
   templat penawaran dibuat oleh aksi produk, bukan oleh `prisma/seed.ts`.

## 403 dan batas akses {#hiring-manager-403}

Guard halaman atau pemeriksaan cakupan yang gagal mengalihkan ke `/403`.
Halaman menampilkan angka `403`, judul `Access denied` (`Akses ditolak`),
deskripsi `You do not have permission to view this page.` (`Anda tidak punya
izin untuk melihat halaman ini.`), dan tombol `Back to dashboard` (`Kembali ke
dasbor`). Tabel mencantumkan kasus yang paling mungkin Anda temui.
::: table {#tbl-hm-ts-403 caption="Kasus 403 dan cakupan untuk Manajer Perekrutan"}

| Situasi                                                                                           | Penyebab                                                                                                                        | Yang harus dilakukan                                                                                                    |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `/exports` menampilkan 403                                                                        | Halaman memerlukan `hris.report.export` atau `hris.audit.read` selain `hris.report.view`                                        | Gunakan `/reports` untuk empat laporan dalam cakupan; minta hak ekspor ke administrator bila kebutuhan bisnis disetujui |
| `/people`, `/organization`, `/attendance`, `/payroll`, `/performance`, `/admin/*` menampilkan 403 | Token karyawan, organisasi, kehadiran, penggajian, kinerja, atau identitas tidak ada                                            | Gunakan peran pemilik area; jangan minta izin tambahan untuk pembacaan sekali jalan                                     |
| `/hiring/vacancies/{id}` menampilkan 403                                                          | Lowongan tidak ditugaskan ke `STC-00006`, atau milik tenant lain                                                                | Minta Recruiter/Admin HR menugaskan manajer perekrutan; periksa ID                                                      |
| `/hiring/candidates/{id}` menampilkan 403                                                         | Kandidat tidak memiliki lamaran pada lowongan yang terlihat (ditugaskan)                                                        | Buka kandidat dari pipeline lowongan yang ditugaskan                                                                    |
| `/reports/{key}` menampilkan 403                                                                  | Izin definisi laporan tidak dipegang (mis. `employee.directory`)                                                                | Buka salah satu dari empat laporan di [Matriks izin](#hiring-manager-permissions)                                       |
| `/hiring/vacancies/{id}` atau `/hiring/candidates/{id}` menampilkan 404                           | ID tidak ada di tenant                                                                                                          | Kembali ke daftar dan buka ulang dari baris                                                                             |
| Perpindahan tahap mengembalikan `FORBIDDEN_SCOPE`                                                 | Lowongan tidak ditugaskan ke karyawan yang masuk                                                                                | Hanya manajer perekrutan yang ditugaskan atau `application.manage` yang dapat memindahkan tahap                         |
| Kartu penilaian mengembalikan `FORBIDDEN_SCOPE`                                                   | Anda bukan pewawancara yang ditugaskan pada wawancara maupun manajer perekrutan vakansi, atau akun tidak memiliki data karyawan | Minta Recruiter menambahkan Anda sebagai pewawancara; periksa tautan karyawan                                           |
| Data tenant lain mengembalikan `TENANT_SCOPE_VIOLATION`                                           | ID milik tenant lain                                                                                                            | Gunakan ID dari tenant hasil seed `STC`                                                                                 |

:::

## Status kosong dan nonaktif {#hiring-manager-empty}

Baseline hasil seed sengaja tidak memiliki data perekrutan, sehingga sebagian
besar daftar menampilkan panel kosong. Tabel memasangkan setiap status kosong
dengan alasannya dan kontrol yang disembunyikan atau dinonaktifkan untuk peran
ini.
::: table {#tbl-hm-ts-empty caption="Status kosong dan kontrol nonaktif pada baseline hasil seed"}

| Layar                                      | Status kosong (Inggris / Indonesia)                                                                                                                                                                                                                                                           | Kontrol tersembunyi atau nonaktif dan alasannya                                                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/hiring/vacancies`                        | `No vacancies yet` / `Create a vacancy, configure its pipeline and scorecard, then publish it to the career portal.` — `Belum ada lowongan` / `Buat lowongan, atur pipeline dan kartu penilaian, lalu terbitkan ke portal karier.`                                                            | `Lowongan baru` tidak dirender (memerlukan `hris.hiring.vacancy.edit`)                                                                                                       |
| `/hiring/pipeline`                         | `No vacancies to show` / `Create a vacancy first, then track its applications here.` — `Belum ada lowongan` / `Buat lowongan terlebih dahulu, lalu lacak lamarannya di sini.`                                                                                                                 | Tombol `Ke halaman lowongan` membuka `/hiring/vacancies`; tidak ada tombol `Pindahkan` tanpa tahap                                                                           |
| `/hiring/candidates`                       | `No candidates found` / `Candidates appear here after they apply to a published vacancy.` — `Tidak ada kandidat` / `Kandidat muncul di sini setelah melamar ke lowongan yang diterbitkan.`                                                                                                    | Tidak ada aksi `Konversi` di mana pun (memerlukan `hris.hiring.convert`)                                                                                                     |
| `/hiring/interviews`                       | `No interviews found` / `Schedule an interview from an active application.` — `Tidak ada wawancara` / `Jadwalkan wawancara dari lamaran yang aktif.`                                                                                                                                          | `Jadwalkan wawancara` tidak dirender; `Perbarui`/`Batalkan` baris disembunyikan (memerlukan `application.manage`)                                                            |
| `/hiring/offers`                           | `No offers found` / `Move an application to the OFFER stage, then create an offer.` — `Tidak ada penawaran` / `Pindahkan lamaran ke tahap OFFER, lalu buat penawaran.`; kartu templat `No offer templates yet.` / `Belum ada templat penawaran.`                                              | `Penawaran baru`, `Kirim penawaran`, `Templat baru`, `Ubah` disembunyikan (memerlukan `offer.manage`)                                                                        |
| `/reports`                                 | `No reports available` hanya bila tidak ada laporan yang cocok (tidak di seed; empat laporan dirender) — `Tidak ada laporan tersedia`                                                                                                                                                         | Empat kartu dirender; sembilan laporan lain disaring keluar                                                                                                                  |
| `/reports/[key]`                           | `No rows match these filters` / `Adjust the filters or clear them to see the scoped data again.` — `Tidak ada baris yang cocok` / `Sesuaikan filter atau hapus untuk melihat data sesuai cakupan lagi.`                                                                                       | `Ekspor` nonaktif (`Anda memerlukan izin untuk meminta ekspor.`); tampilan tersimpan `Belum ada tampilan tersimpan`                                                          |
| `/notifications`                           | `No notifications` / `You're all caught up. New alerts will appear here.` — `Tidak ada notifikasi` / `Semua beres. Peringatan baru akan muncul di sini.`; belum dibaca saja `No unread notifications` / `You have read every notification.`                                                   | `Tandai semua dibaca` nonaktif selama jumlah belum dibaca nol                                                                                                                |
| `/hiring/vacancies/[id]`                   | `No requirements listed.` bila bidang opsional kosong; `No pipeline stages configured.`; `No scorecard criteria configured yet.`                                                                                                                                                              | Ubah/terbitkan/tahan/tutup/arsipkan disembunyikan                                                                                                                            |
| `/hiring/candidates/[id]`                  | `No applications in scope` / `No stage changes recorded yet.` bila tidak ada yang ditampilkan                                                                                                                                                                                                 | `Pindahkan` hanya untuk manajer yang ditugaskan pada lamaran berjalan; `Konversi` disembunyikan                                                                              |
| `/reports/performance.rating_distribution` | `Some fields are masked for your role` / `Values your role cannot read are omitted: Rating` bila ada baris                                                                                                                                                                                    | Kolom `Rating` selalu dihilangkan (`hris.performance.cycle.read` tidak ada)                                                                                                  |
| `/me/attendance`                           | `No employee record linked` / `Your account is not linked to an employee record. Contact HR to link it.` bila belum ada karyawan (`Belum ada data karyawan tertaut` / `Akun Anda belum tertaut ke data karyawan. Hubungi HR untuk menautkannya.`); bila karyawan tertaut kartu absen dirender | Kartu absen selalu dirender untuk karyawan tertaut; `Riwayat kehadiran`, `Kuota cuti`, dan `Cuti saya` disembunyikan (memerlukan `hris.attendance.read` / `hris.leave.read`) |
| `/me/attendance/corrections`               | `No correction requests yet.` / `Belum ada permintaan koreksi.`; panel tanpa karyawan seperti di atas                                                                                                                                                                                         | Formulir `Ajukan koreksi` dirender untuk karyawan tertaut; daftar kosong pada baseline hasil seed                                                                            |

:::

## Aturan validasi {#hiring-manager-validation}

Pesan validasi adalah kunci terjemahan di bawah `validation.*` dan
ditampilkan di bawah bidang yang salah; kesalahan server muncul di peringatan
formulir atau toast. Tabel mencantumkan aturan yang berlaku untuk aksi yang
dapat dijangkau atau diamati Manajer Perekrutan.
::: table {#tbl-hm-ts-validation-stage caption="Validasi pindah tahap dan kartu penilaian"}

| Formulir atau aksi | Bidang atau aturan               | Aturan dan kunci pesan                                                                                                                                                             | Teks UI (Inggris / Indonesia)                                                                                                                            |
| ------------------ | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pindahkan lamaran  | Tahap tujuan                     | Wajib, salah satu tahap maju yang ditawarkan, `REJECTED` atau `WITHDRAWN`; `validation.required`                                                                                   | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                     |
| Pindahkan lamaran  | Alasan                           | Maks 1000 karakter; wajib bila tujuan final, `REJECTED`, atau `WITHDRAWN`; `validation.required`                                                                                   | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                     |
| Pindahkan lamaran  | Transisi server                  | `STAGE_TRANSITION_INVALID` dengan alasan bidang: `application_terminal`, `unknown_stage`, `backward_transition`, `skip_not_allowed`, `accepted_offer_required`, `reason: required` | `Application stage transition is not allowed.` / `Perpindahan tahap lamaran tidak diizinkan.`                                                            |
| Pindahkan lamaran  | Penulisan basi                   | `CONFLICT_STATE` (`stale_stage`)                                                                                                                                                   | `This change conflicts with the current state. Refresh and try again.` / `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` |
| Kartu penilaian    | Skor setiap kriteria             | Angka wajib, terhingga, `0` sampai `maxScore`; `validation.number`, `validation.scoreRange`                                                                                        | `Enter a valid number.` / `Enter a value within the rating scale.` — `Masukkan angka yang valid.` / `Masukkan nilai dalam skala penilaian.`              |
| Kartu penilaian    | Kriteria hilang                  | Semua kriteria yang dikonfigurasi harus dinilai; `SCORECARD_INCOMPLETE`; `validation.required`                                                                                     | `All scorecard criteria must be scored.` / `Semua kriteria scorecard harus dinilai.`                                                                     |
| Kartu penilaian    | Rekomendasi                      | Salah satu `HIRE`, `NO_HIRE`, `HOLD`; wajib                                                                                                                                        | Opsi: `Hire`, `No hire`, `Hold` / `Terima`, `Tolak`, `Tahan`                                                                                             |
| Kartu penilaian    | Komentar per kriteria            | Opsional, maks 2000 karakter (`validation.maxLength`)                                                                                                                              | `This value is too long.` / `Nilai ini terlalu panjang.`                                                                                                 |
| Kartu penilaian    | Catatan                          | Opsional, maks 5000 karakter (`validation.maxLength`)                                                                                                                              | `This value is too long.` / `Nilai ini terlalu panjang.`                                                                                                 |
| Kartu penilaian    | Status wawancara                 | `CANCELLED` atau `NO_SHOW` menolak pengiriman (`CONFLICT_STATE`, `interview_not_evaluable`)                                                                                        | `This change conflicts with the current state. Refresh and try again.` / `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` |
| Kartu penilaian    | Tidak ada kriteria dikonfigurasi | Dialog menampilkan `This vacancy has no scorecard criteria configured.`; server `SCORECARD_INCOMPLETE` (`no_criteria`)                                                             | `This vacancy has no scorecard criteria configured.` / `Lowongan ini belum memiliki kriteria kartu penilaian.`                                           |

:::
::: table {#tbl-hm-ts-validation-settings caption="Validasi profil, kata sandi, tampilan tersimpan, dan filter laporan"}

| Formulir atau aksi | Bidang atau aturan            | Aturan dan kunci pesan                                                               | Teks UI (Inggris / Indonesia)                                                                                                                                                                                               |
| ------------------ | ----------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profil             | Nama                          | 2–120 karakter (`validation.nameLength`)                                             | `Name must be between 2 and 120 characters.` / `Nama harus antara 2 dan 120 karakter.`                                                                                                                                      |
| Profil             | Email                         | Email valid (`validation.email`); email duplikat ditolak server                      | `Enter a valid email address.` / `Masukkan alamat email yang valid.`; `That email is already in use.` / `Email itu sudah dipakai.`                                                                                          |
| Profil             | Telepon                       | Opsional, maks 40 karakter                                                           | —                                                                                                                                                                                                                           |
| Profil             | Jabatan                       | Opsional, maks 120 karakter                                                          | —                                                                                                                                                                                                                           |
| Kata sandi         | Kata sandi saat ini           | Wajib (`validation.required`)                                                        | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                                                                                        |
| Kata sandi         | Kata sandi baru               | 8–128 karakter (`validation.passwordLength`)                                         | `Password must be between 8 and 128 characters.` / `Kata sandi harus antara 8 dan 128 karakter.`                                                                                                                            |
| Kata sandi         | Konfirmasi kata sandi         | Wajib; harus sama dengan kata sandi baru (`validation.passwordMismatch`)             | `Passwords do not match.` / `Kata sandi tidak cocok.`                                                                                                                                                                       |
| Kata sandi         | Kata sandi saat ini salah     | Better Auth menolak; peringatan formulir `errors.incorrectPassword`                  | `Your password is incorrect.` / `Kata sandi Anda salah.`                                                                                                                                                                    |
| Tampilan tersimpan | Nama tampilan                 | Wajib, maks 120 karakter (`validation.required`, `validation.maxLength`)             | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                                                                                        |
| Tampilan tersimpan | Visibilitas                   | Hanya `PRIVATE` yang diterima untuk peran ini; `SHARED` gagal `validation.invalid`   | `Choose a valid value.` / `Pilih nilai yang valid.` dan petunjuk `Sharing a view requires the report catalog manager permission.` / `Membagikan tampilan memerlukan izin pengelola katalog laporan.`                        |
| Tampilan tersimpan | Nama duplikat                 | `REPORT_VIEW_CONFLICT`                                                               | `A saved view with this name already exists.` / `Tampilan tersimpan dengan nama ini sudah ada.`                                                                                                                             |
| Filter laporan     | Filter teks                   | Maks 500 karakter per nilai (`validation.maxLength`)                                 | `This value is too long.` / `Nilai ini terlalu panjang.`                                                                                                                                                                    |
| Filter laporan     | Filter angka                  | Harus bilangan bulat (`validation.integer` / `VALIDATION_FAILED`)                    | `Enter a whole number.` / `Masukkan bilangan bulat.`                                                                                                                                                                        |
| Filter laporan     | Filter tanggal                | `YYYY-MM-DD`, tanggal kalender valid (`validation.date` / `VALIDATION_FAILED`)       | `Enter a valid date.` / `Masukkan tanggal yang valid.`                                                                                                                                                                      |
| Filter laporan     | Rentang tanggal               | `to` sama dengan atau setelah `from`; rentang maks 366 hari (`RANGE_TOO_LARGE`)      | `The end date must be on or after the start date.` / `Tanggal akhir harus sama dengan atau setelah tanggal mulai.` dan `The requested date range is too large.` / `Rentang tanggal yang diminta terlalu besar.`             |
| Filter laporan     | Filter tak dikenal atau rusak | `FILTER_NOT_ALLOWED` atau `VALIDATION_FAILED` bila JSON rusak atau kunci tak dikenal | `One or more report filters are not allowed.` / `Satu atau lebih filter laporan tidak diizinkan.` dan `Some fields are invalid. Check the highlighted inputs.` / `Beberapa isian tidak valid. Periksa kolom yang ditandai.` |
| Dua faktor         | Konfirmasi kata sandi         | Kata sandi salah ditolak                                                             | `Your password is incorrect.` / `Kata sandi Anda salah.`                                                                                                                                                                    |
| Dua faktor         | Kode 6 digit                  | Kode tidak valid ditolak                                                             | `That code is invalid.` / `Kode itu tidak valid.`                                                                                                                                                                           |

:::

::: table {#tbl-hm-ts-validation-attendance caption="Validasi layanan mandiri kehadiran"}

| Formulir atau aksi   | Bidang atau aturan           | Aturan dan kunci pesan                                                                                                                                                                  | Teks UI (Inggris / Indonesia)                                                                                                                                                                   |
| -------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permintaan koreksi   | Tanggal kerja                | Input tanggal harus tanggal valid (`validation.date`); server menolak tanggal masa depan (`VALIDATION_FAILED`) dan tanggal lebih dari 7 hari (`CORRECTION_WINDOW_EXPIRED`)              | `Enter a valid date.` / `Masukkan tanggal yang valid.`; `The attendance correction window has expired.` / `Jendela koreksi absensi sudah berakhir.`                                             |
| Permintaan koreksi   | Jenis koreksi                | Salah satu `MISSING_IN`, `MISSING_OUT`, `WRONG_TIME` (`validation.invalid`)                                                                                                             | Opsi: `Missing check-in`, `Missing check-out`, `Wrong time` / `Check-in hilang`, `Check-out hilang`, `Waktu salah`                                                                              |
| Permintaan koreksi   | Waktu absensi yang diusulkan | Wajib (`validation.required`)                                                                                                                                                           | `This field is required.` / `Kolom ini wajib diisi.`                                                                                                                                            |
| Permintaan koreksi   | Alasan                       | Wajib, maks 2000 karakter (`validation.required`, `validation.maxLength`)                                                                                                               | `This field is required.` / `Kolom ini wajib diisi.`; `This value is too long.` / `Nilai ini terlalu panjang.`                                                                                  |
| Permintaan koreksi   | Duplikat menunggu            | Satu koreksi PENDING per karyawan, tanggal kerja, dan jenis; `CORRECTION_ALREADY_EXISTS`                                                                                                | `A correction already exists for this attendance record.` / `Koreksi sudah ada untuk catatan absensi ini.`                                                                                      |
| Check-in / Check-out | Aturan foto, lokasi, dan WFH | Foto wajib bila dikonfigurasi; geofence dan kuota WFH ditegakkan; `CAMERA_PERMISSION_REQUIRED`, `GEOFENCE_NOT_CONFIGURED`, `OUTSIDE_GEOFENCE`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED` | `A camera photo is required for this attendance punch.` / `Foto kamera wajib untuk absen ini.`; `Punch location is outside the site geofence.` / `Lokasi absen berada di luar geofence lokasi.` |
| Check-out            | Check-in terbuka             | Memerlukan check-in terbuka; `NO_OPEN_CHECK_IN`                                                                                                                                         | `No open check-in was found.` / `Tidak ada check-in yang masih terbuka.`                                                                                                                        |

:::

## Referensi kode kesalahan {#hiring-manager-error-codes}

Tabel mencantumkan kode yang dapat muncul di layar atau panggilan API peran
ini, beserta teks UI dari `src/messages/en.json` dan `id.json`.
::: table {#tbl-hm-ts-errors-1 caption="Kode kesalahan (1 dari 3): akses, status, dan validasi"}

| Kode                     | Teks UI (Inggris)                                                      | Teks UI (Indonesia)                                                             | Kapan muncul                                                                       |
| ------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `UNAUTHORIZED`           | `Sign in to continue.`                                                 | `Masuk untuk melanjutkan.`                                                      | Sesi hilang atau kedaluwarsa pada aksi atau panggilan API                          |
| `FORBIDDEN_SCOPE`        | `Your role or data scope does not cover this action.`                  | `Peran atau cakupan data Anda tidak mencakup aksi ini.`                         | Token hilang atau pelanggaran cakupan yang ditugaskan (`FORBIDDEN_SCOPE`)          |
| `TENANT_SCOPE_VIOLATION` | `This record belongs to another tenant.`                               | `Catatan ini milik tenant lain.`                                                | ID data milik tenant lain                                                          |
| `VALIDATION_FAILED`      | `Some fields are invalid. Check the highlighted inputs.`               | `Beberapa isian tidak valid. Periksa kolom yang ditandai.`                      | Validasi bidang, kursor, filter, atau payload gagal                                |
| `NOT_FOUND`              | `The requested record was not found.`                                  | `Data yang diminta tidak ditemukan.`                                            | ID lowongan, kandidat, lamaran, wawancara, atau penawaran tidak dikenal            |
| `CONFLICT_STATE`         | `This change conflicts with the current state. Refresh and try again.` | `Perubahan ini bertentangan dengan status saat ini. Muat ulang lalu coba lagi.` | Pembaruan tahap basi, wawancara tidak dapat dinilai, notifikasi bukan belum dibaca |
| `IDEMPOTENCY_CONFLICT`   | `This request was retried with different data. Reload and try again.`  | `Permintaan ini diulang dengan data berbeda. Muat ulang lalu coba lagi.`        | Kunci idempotensi sama dipakai ulang dengan payload berbeda                        |
| `RATE_LIMITED`           | `Too many requests.`                                                   | `Terlalu banyak permintaan.`                                                    | Batas laju login, konfirmasi kata sandi, atau API terlampaui                       |
| `FIELD_RESTRICTED`       | `One or more fields are outside your allowed scope.`                   | `Satu atau lebih kolom di luar cakupan yang diizinkan.`                         | Payload mencoba menulis bidang terbatas                                            |
| `SESSION_REVOKED`        | `Session has been revoked.`                                            | `Sesi telah dicabut.`                                                           | Sesi dicabut oleh perubahan kata sandi atau admin                                  |
| `INTERNAL_ERROR`         | `An unexpected server error occurred.`                                 | `Terjadi kesalahan server tak terduga.`                                         | Kegagalan server tak terduga                                                       |
| `AUDIT_UNAVAILABLE`      | `Audit logging is unavailable.`                                        | `Pencatatan audit tidak tersedia.`                                              | Penulisan audit tidak dapat dicatat; mutasi gagal tertutup                         |

:::
::: table {#tbl-hm-ts-errors-2 caption="Kode kesalahan (2 dari 3): perekrutan dan pelaporan"}

| Kode                        | Teks UI (Inggris)                                                    | Teks UI (Indonesia)                                                    | Kapan muncul                                                                                    |
| --------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `STAGE_TRANSITION_INVALID`  | `Application stage transition is not allowed.`                       | `Perpindahan tahap lamaran tidak diizinkan.`                           | Perpindahan mundur, lewati tahap tanpa izin, final tanpa alasan, HIRED tanpa penawaran diterima |
| `VACANCY_CLOSED`            | `Vacancy is not open for applications.`                              | `Lowongan tidak dibuka untuk lamaran.`                                 | Melamar ke lowongan yang tidak dibuka (portal publik)                                           |
| `DUPLICATE_APPLICATION`     | `An active application already exists for this vacancy.`             | `Sudah ada lamaran aktif untuk lowongan ini.`                          | Kandidat melamar dua kali ke lowongan terbuka yang sama                                         |
| `SCORECARD_INCOMPLETE`      | `All scorecard criteria must be scored.`                             | `Semua kriteria scorecard harus dinilai.`                              | Kartu penilaian kehilangan kriteria atau lowongan tidak memiliki kriteria                       |
| `PIPELINE_CONFIG_INVALID`   | `Vacancy pipeline or scorecard configuration is invalid.`            | `Konfigurasi pipeline atau scorecard lowongan tidak valid.`            | Menerbitkan atau memperbarui dengan pipeline/kartu penilaian tidak valid (peran lain)           |
| `TEMPLATE_NOT_FOUND`        | `Offer template was not found.`                                      | `Templat penawaran tidak ditemukan.`                                   | Pembuatan penawaran dengan templat hilang (peran lain)                                          |
| `CHANNEL_DISABLED`          | `Delivery channel is not enabled.`                                   | `Saluran pengiriman tidak diaktifkan.`                                 | Pengiriman penawaran WhatsApp (peran lain)                                                      |
| `IDENTITY_AMBIGUOUS`        | `The candidate matches multiple or conflicting existing identities.` | `Kandidat cocok dengan beberapa identitas yang ada atau bertentangan.` | Konversi cocok dengan beberapa orang (peran lain)                                               |
| `EMPLOYMENT_INACTIVE`       | `Employment is not active.`                                          | `Data kepegawaian tidak aktif.`                                        | Konversi atau aksi karyawan pada hubungan kerja nonaktif (peran lain)                           |
| `REPORT_NOT_FOUND`          | `Report was not found.`                                              | `Laporan tidak ditemukan.`                                             | Kunci `/reports/[key]` atau kunci laporan API tidak dikenal                                     |
| `FILTER_NOT_ALLOWED`        | `One or more report filters are not allowed.`                        | `Satu atau lebih filter laporan tidak diizinkan.`                      | Kunci filter tidak ada di definisi laporan                                                      |
| `RANGE_TOO_LARGE`           | `The requested date range is too large.`                             | `Rentang tanggal yang diminta terlalu besar.`                          | Rentang tanggal melebihi 366 hari                                                               |
| `REPORT_VIEW_CONFLICT`      | `A saved view with this name already exists.`                        | `Tampilan tersimpan dengan nama ini sudah ada.`                        | Nama tampilan tersimpan duplikat untuk laporan yang sama                                        |
| `EXPORT_FORMAT_UNSUPPORTED` | `Only CSV and HTML exports are supported.`                           | `Hanya ekspor CSV dan HTML yang didukung.`                             | Permintaan ekspor dengan format lain (tidak terjangkau peran ini)                               |
| `EXPORT_NOT_READY`          | `Export artifact is not ready.`                                      | `Artefak ekspor belum siap.`                                           | Mengunduh sebelum pekerjaan selesai (tidak terjangkau peran ini)                                |
| `EXPORT_EXPIRED`            | `Export artifact has expired.`                                       | `Artefak ekspor sudah kedaluwarsa.`                                    | Mengunduh setelah kedaluwarsa (tidak terjangkau peran ini)                                      |
| `URL_EXPIRED`               | `This download link has expired. Prepare a new one.`                 | `Tautan unduhan sudah kedaluwarsa. Siapkan tautan baru.`               | Token unduhan bertanda tangan kedaluwarsa (tidak terjangkau peran ini)                          |

:::
Penyelesai kesalahan server action juga memetakan `FORBIDDEN_SCOPE` dan
`TENANT_SCOPE_VIOLATION` ke `errors.forbidden` (`You do not have permission
to do that.`/`Anda tidak punya izin untuk melakukan itu.`),
`VALIDATION_FAILED` dan `CONFLICT_STATE` ke kunci UI yang lebih pendek, serta
kode tak dikenal ke `errors.unexpected` (`Something went wrong. Try again.` /
`Terjadi kesalahan. Coba lagi.`).

::: table {#tbl-hm-ts-errors-3 caption="Kode kesalahan (3 dari 3): layanan mandiri kehadiran"}

| Kode                         | Teks UI (Inggris)                                         | Teks UI (Indonesia)                                        | Kapan muncul                                                          |
| ---------------------------- | --------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------- |
| `CAMERA_PERMISSION_REQUIRED` | `A camera photo is required for this attendance punch.`   | `Foto kamera wajib untuk absen ini.`                       | Check-in/out dengan foto wajib tanpa foto                             |
| `GEOFENCE_NOT_CONFIGURED`    | `No geofence is configured for this site.`                | `Tidak ada geofence yang dikonfigurasi untuk lokasi ini.`  | Absen di lokasi tanpa geofence                                        |
| `OUTSIDE_GEOFENCE`           | `Punch location is outside the site geofence.`            | `Lokasi absen berada di luar geofence lokasi.`             | Koordinat absen di luar radius yang diizinkan                         |
| `WFH_NOT_ELIGIBLE`           | `Employee is not eligible for work from home.`            | `Karyawan tidak memenuhi syarat untuk bekerja dari rumah.` | Mode WFH dipilih tetapi tidak memenuhi syarat                         |
| `WFH_QUOTA_EXCEEDED`         | `Monthly work-from-home quota is exhausted.`              | `Kuota bekerja dari rumah bulanan sudah habis.`            | Kuota WFH bulan itu habis                                             |
| `NO_OPEN_CHECK_IN`           | `No open check-in was found.`                             | `Tidak ada check-in yang masih terbuka.`                   | Check-out tanpa check-in terbuka                                      |
| `CORRECTION_ALREADY_EXISTS`  | `A correction already exists for this attendance record.` | `Koreksi sudah ada untuk catatan absensi ini.`             | Koreksi PENDING duplikat untuk tanggal dan jenis yang sama            |
| `CORRECTION_WINDOW_EXPIRED`  | `The attendance correction window has expired.`           | `Jendela koreksi absensi sudah berakhir.`                  | Tanggal kerja lebih lama dari `ATTENDANCE.correction_window_days` (7) |

:::

## Pertanyaan yang sering diajukan {#hiring-manager-faq}

**Mengapa halaman Lowongan, Pipeline, Kandidat, Wawancara, dan Penawaran
semuanya menampilkan status kosong?** Seed tidak membuat lowongan, kandidat,
lamaran, wawancara, atau penawaran. Recruiter atau Admin HR harus membuat dan
menerbitkan lowongan serta menugaskan `STC-00006` sebagai manajer
perekrutannya. Sampai itu terjadi, cakupan yang ditugaskan memang
mengembalikan nol baris.
**Mengapa dasbor tidak menampilkan total pengguna dan grafik?** Dasbor
menampilkan widget itu hanya dengan `hris.identity.user.read`. Manajer
Perekrutan tidak memegangnya, sehingga kartu cadangan pribadi yang dirender.
**Bagaimana saya ditugaskan ke lowongan?** Recruiter atau Admin HR mengubah
lowongan dan mengisi bidang `Manajer perekrutan` dengan karyawan `STC-00006`.
Akun demo tertaut ke karyawan itu melalui email pribadinya.
**Mengapa tidak ada tombol `Lowongan baru` atau `Ubah`?** Membuat, mengubah,
menerbitkan, menahan, menutup, dan mengarsipkan memerlukan
`hris.hiring.vacancy.edit`, yang tidak dipegang peran ini. Kontrolnya tidak
dirender.
**Mengapa saya tidak dapat membuka URL lowongan atau kandidat yang dikirim
kepada saya?** ID berada di luar cakupan lowongan yang ditugaskan (atau milik
tenant lain), sehingga pembantu halaman mengalihkan ke `/403`; ID yang tidak
ada merender 404.
**Mengapa `/exports` mengalihkan ke `/403`?** Guard halaman lebih dulu
memeriksa `hris.report.view` (dipegang) lalu memerlukan `hris.report.export`
atau `hris.audit.read` (tidak keduanya). Gunakan `/reports`.
**Mengapa tombol `Ekspor` nonaktif di halaman laporan?** Meminta ekspor
memerlukan `hris.report.export`; halaman menampilkan `Anda memerlukan izin
untuk meminta ekspor.` dan tombol tetap nonaktif.
**Mengapa laporan distribusi rating menyamarkan `Rating`?** Kolom `rating`
memerlukan `hris.performance.cycle.read`. Laporan mencantumkan `Rating` di
peringatan tersamar dan menghilangkan kolom dari tabel.
**Mengapa saya tidak dapat memindahkan lamaran ke `Hired`?** Dua aturan
berlaku: tahap tujuan memerlukan alasan dan lamaran harus memiliki penawaran
`ACCEPTED`. Dialog mengembalikan `STAGE_TRANSITION_INVALID` dengan
`accepted_offer_required` sampai kandidat menerima penawaran di portal publik.
**Mengapa perpindahan tahap meminta alasan?** Tujuan final (`HIRED` atau tahap
bertanda final) dan status merugikan `REJECTED`/`WITHDRAWN` memerlukan alasan,
baik di dialog maupun di server.
**Mengapa tidak ada tombol `Pindahkan` pada beberapa kartu kandidat?** Tombol
muncul hanya bila Anda adalah manajer perekrutan vakansi yang ditugaskan,
lamaran berstatus `Berjalan`, dan lowongan memiliki tahap pipeline. Peran lain
atau lamaran final tidak menawarkan perpindahan.
**Mengapa saya tidak dapat menjadwalkan atau mengubah wawancara?**
Penjadwalan, pembaruan, dan pembatalan memerlukan
`hris.hiring.application.manage`; Manajer Perekrutan hanya memegang
`hris.hiring.candidate.read` untuk daftar wawancara. Minta Recruiter Anda
menjadwalkan atau menjadwalkan ulang.
**Mengapa tombol Kartu penilaian muncul tetapi pengiriman mengatakan
terlarang?** Tombol ditampilkan untuk setiap wawancara yang tidak dibatalkan
atau tidak hadir karena peran memegang `hris.hiring.scorecard.submit`, tetapi
server juga memerlukan Anda sebagai pewawancara yang ditugaskan pada
wawancara itu atau manajer perekrutan vakansinya.
**Dapatkah saya mengubah kartu penilaian setelah mengirimnya?** Ya. Mengirim
ulang menggantikan kartu penilaian wawancara+pewawancara yang sama sebagai
versi baru dan menulis `SCORECARD_RESUBMITTED` dengan versi sebelum dan
sesudah.
**Dapatkah saya membagikan tampilan tersimpan?** Tidak. Pemilih `Visibilitas`
hanya menawarkan `Pribadi`; membagikan memerlukan `hris.report.catalog.manage`.
Dialog menjelaskan izin yang hilang.
**Mengapa gaji penawaran ditampilkan sebagai titik-titik?** Peran tidak
memegang `hris.salary.view`. Daftar penawaran menyamarkan `offeredSalary` dan
bidang `salary` penawaran serta menampilkan `Gaji yang ditawarkan disamarkan
karena peran Anda tidak dapat melihat bidang gaji.`
**Dapatkah saya menyetujui atau mengelola penawaran?** Tidak. Build ini tidak
memiliki alur kerja persetujuan penawaran, tugas persetujuan, atau kontrol
pengelolaan di `/hiring/offers`, dan Manajer Perekrutan tidak memegang
`hris.hiring.offer.manage`. Penawaran dibuat dan dikirim pengguna yang
memegang token itu — peran Recruiter (`HRIS-ROLE-005`) dan Platform Admin
(`HRIS-ROLE-001`) pada registry hasil seed; kandidat menerima atau menolak di
portal. Keterlibatan Anda adalah tinjauan hanya-baca atas penawaran/templat
yang ditugaskan dan pemeriksaan penawaran diterima saat memindahkan ke
`HIRED`.
**Mengapa tidak ada tangkapan layar untuk `Employee headcount`?**
Preload jam beku bersama saat ini membuat rute itu melempar `Date.UTC is not a
function` dan merender batas kesalahan server, sehingga panduan sengaja tidak
mengirim gambar batas kesalahan untuknya. Di aplikasi laporan merender satu
baris agregat hasil seed untuk `2026-12` (Engineering, `ACTIVE`, `FULL_TIME`,
jumlah `12`); laporan didokumentasikan bidang demi bidang pada [Status Jumlah
karyawan dan batasan
tangkapan](#hiring-manager-screen-report-headcount-error).
**Mengapa `/me/attendance` terbuka padahal Kehadiran saya tidak ada di sidebar?**
Grup Saya disembunyikan karena item navigasinya memerlukan
`hris.attendance.read`, tetapi halaman itu sendiri tidak mengalihkan: ia
menampilkan kartu absen untuk sesi dengan karyawan tertaut. Bagian riwayat
kehadiran dan kuota cuti tersembunyi tanpa izinnya. Dua halaman khusus sesi
tercantum di [Halaman yang dapat dijangkau](#hiring-manager-pages-table).
**Apa yang dapat saya lakukan di `/me/attendance/corrections`?**
Ajukan permintaan koreksi untuk kehadiran sendiri (Tanggal kerja, Jenis
koreksi, Waktu absensi yang diusulkan, Alasan) dan baca daftar `Permintaan
koreksi saya` sendiri. Aksinya `createCorrectionAction`; memerlukan sesi masuk
dan karyawan aktif tertaut, bukan token izin. Anda tidak dapat menyetujui
koreksi; `/approvals` mengalihkan ke `/403`.
**Mengapa beberapa nama kolom laporan berbahasa Inggris di UI Indonesia?**
Label kolom laporan berbahasa Inggris di `en.json` maupun `id.json`; produk
menampilkannya sebagai `Name`, `Email`, `Stage`, `Status`, dan seterusnya.
Panduan Indonesia mengutip nama kolom tersebut apa adanya.
**Mengapa halaman Notifikasi kosong?** Seed tidak membuat baris notifikasi
untuk akun demo ini. Notifikasi muncul ketika Anda ditugaskan sebagai
pewawancara dan wawancara dijadwalkan, dijadwalkan ulang, dibatalkan, atau
diingatkan.
**Mengapa tidak ada kartu Hapus akun di Keamanan?** Halaman hanya merender
kartu autentikasi dua faktor; terjemahan `Zona bahaya` ada di file pesan tetapi
tidak dipakai build ini.

## Daftar periksa penanganan masalah {#hiring-manager-troubleshooting-checklist}

1. Periksa ulang email akun dan karyawan tertaut `STC-00006`.
2. Periksa ulang bahwa lowongan ditugaskan ke karyawan itu dan milik tenant
   hasil seed `STC`.
3. Periksa ulang rute terhadap tabel halaman terjangkau dan daftar terlarang.
4. Untuk tombol nonaktif, periksa apakah kontrol yang hilang memang wajar untuk
   peran ini; jangan mencari cara melewatinya.
5. Untuk kesalahan berkode, catat kode, layar, ID data (jangan sertakan data
   pribadi nyata), dan waktunya, lalu laporkan ke Admin HR atau Recruiter.
6. Pada baseline hasil seed, pastikan status kosong memang wajar sebelum
   melaporkan cacat.
7. Untuk aksi kehadiran sendiri, ingat jendela koreksi 7 hari dan bahwa
   `/me/attendance` tetap dapat dijangkau meski grup Saya disembunyikan.
