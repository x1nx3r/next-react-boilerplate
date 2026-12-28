# Portal karier publik {#tenant-admin-public-careers}

Portal karier publik adalah permukaan terpisah tanpa autentikasi untuk kandidat.
Portal tidak dipasang di cangkang aplikasi terautentikasi dan tidak digerbangi
token izin Admin Tenant. Portal didokumentasikan di sini karena batas Admin
Tenant melintasinya: `hris.hiring.portal.manage` menamai pengaturan portal
karier (label tahap publik melalui `PATCH /api/v1/hiring/config`), akun HRIS
(termasuk `tenant.admin@example.com`) ditolak oleh endpoint khusus kandidat,
dan akun `CANDIDATE` ditolak oleh setiap halaman internal serta endpoint
`/api/v1`. Tenant `STC` seed berstatus `ACTIVE` dan daftar karier publik
dirender dengan **Belum ada posisi terbuka** karena seed memiliki nol lowongan
berpublikasi (OPEN). Tabel permukaan tingkat tinggi ada di [Permukaan portal
karier publik](#tenant-admin-public-portal).

## Halaman daftar karier {#tenant-admin-public-careers-list}

**Rute** `/careers/[tenant]` · **Akses** publik, tanpa cookie sesi ·
**Proxy** pola publik persis di `proxy.ts` · **Dicapai dari** tautan publik
langsung.
**Bidang.** Judul halaman **Posisi terbuka** dan deskripsi **Jelajahi lowongan
kerja yang tersedia dan lamar sebagai kandidat.** Aksi header **Area kandidat**
menautkan ke `/careers/[tenant]/me/profile`. Setiap kartu lowongan OPEN
menampilkan **judul** lowongan, nama **perusahaan** dan **jenis pekerjaan**
opsional, pratinjau **deskripsi** tiga baris, dan tautan **Lihat detail** ke
`/careers/[tenant]/jobs/[id]`. **Keadaan kosong**: **Belum ada posisi terbuka**
dengan **Saat ini belum ada lowongan yang dipublikasikan. Silakan periksa
kembali nanti.** Pola publik `proxy.ts` mensyaratkan segmen tenant cocok
`[A-Za-z0-9][A-Za-z0-9_-]{0,31}`; slug salah seperti `/careers/foo.bar` tidak
dianggap publik dan tanpa cookie sesi mengalihkan **307** ke `/login?next=…`.
Slug yang cocok pola tetapi tak dikenal atau tenant non-`ACTIVE` mencapai halaman
dan merender halaman 404.
**Keadaan.** Memuat: `src/app/careers/loading.tsx`. Kosong: kartu kosong di atas
(baseline seed memiliki nol lowongan berpublikasi). Galat:
batas `src/app/careers/error.tsx`; tenant tak dikenal/nonaktif berformat valid
melempar `NOT_FOUND` dan merender 404 (slug salah dialihkan 307 oleh proxy
sebelum halaman berjalan). Nonaktif: tidak ada kontrol mutasi di halaman ini.
403/401: tidak pernah — halaman bersifat publik.

## Halaman detail lowongan dan lamaran {#tenant-admin-public-careers-job}

**Rute** `/careers/[tenant]/jobs/[id]` · **Akses** halaman publik; formulir
lamaran hanya muncul untuk sesi `CANDIDATE` yang terikat tenant yang sama ·
**Dicapai dari** **Lihat detail** di daftar.
**Bidang.** Judul adalah **judul** lowongan dengan nama **perusahaan**; aksi
header **Kembali ke lowongan**. Kartu **Deskripsi pekerjaan** menampilkan
deskripsi, bagian **Kualifikasi** opsional, dan nilai kaki **Perusahaan**,
**Jumlah formasi** (headcount), dan **Jenis pekerjaan** opsional. Kartu **Lamar
posisi ini** menampilkan **Lamar sekarang** (`ApplyForm`) untuk sesi kandidat
yang cocok, atau **Masuk untuk melamar** (menautkan ke
`/login?next=/careers/[tenant]/jobs/[id]`) dan **Area kandidat** untuk
pengunjung anonim atau non-kandidat. Slug tenant atau id pekerjaan salah (di
luar `[A-Za-z0-9][A-Za-z0-9_-]{0,31}` / `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`)
dialihkan **307** ke `/login?next=…` oleh proxy; lowongan tak dikenal atau
non-OPEN berformat valid merender 404.
**Keadaan dan pesan.** Memuat: `src/app/careers/loading.tsx`. Melamar: tombol
menampilkan **Mengirim...** dan nonaktif saat POST berjalan; formulir mengirim
`POST /api/v1/public/[tenant]/vacancies/[id]/apply` dengan kunci idempotensi dan
sumber default `CAREER_PORTAL`. Sukses menampilkan **Lamaran terkirim.** plus
**Lihat lamaran saya**. `ApplyForm` memetakan hanya empat kode kesalahan ke
pesan khusus: **Anda sudah memiliki lamaran aktif untuk lowongan ini.**
(`DUPLICATE_APPLICATION`), **Lowongan ini sudah tidak menerima lamaran.**
(`VACANCY_CLOSED`), **Silakan masuk sebagai kandidat untuk melamar.**
(`UNAUTHORIZED`), dan **Terlalu banyak percobaan. Coba lagi sebentar lagi.**
(`RATE_LIMITED`). Setiap kode lain — termasuk `FORBIDDEN_SCOPE` (misalnya sesi
Admin Tenant), kunci idempotensi hilang, atau kegagalan jaringan/non-JSON —
jatuh ke pesan generik **Lamaran gagal dikirim. Silakan coba lagi.** Pesan
dirender inline lewat `FormAlert` dan diulang dengan `toast.error`; tombol
nonaktif saat menunggu dan keadaan sukses menggantikannya dengan **Lamaran
terkirim.** dan **Lihat lamaran saya**.

## Halaman profil kandidat {#tenant-admin-public-careers-profile}

**Rute** `/careers/[tenant]/me/profile` · **Akses** membutuhkan sesi; hanya
akun `CANDIDATE` tenant itu yang melihat area kandidat.
**Keadaan akses.** Tanpa sesi: mengalihkan ke
`/login?next=%2Fcareers%2F%5Btenant%5D%2Fme%2Fprofile` (pengalihan langsung
untuk `STC` adalah `/login?next=%2Fcareers%2FSTC%2Fme%2Fprofile`). Akun HRIS
terautentikasi (misalnya Admin Tenant): merender **Akun kandidat diperlukan** —
**Area ini hanya tersedia untuk akun kandidat pada portal karier ini.** Sesi
kandidat untuk tenant lain: merender **Portal karier salah** — **Akun kandidat
Anda terdaftar pada portal karier yang berbeda.** Slug tenant salah dialihkan
**307** ke `/login?next=…` oleh proxy; tenant tak dikenal atau nonaktif
berformat valid merender 404.
**Bidang (kandidat tenant).** Header **Profil kandidat** dengan aksi **Jelajahi
lowongan**. Kartu ringkasan: **Nama lengkap**, **Email**, **Telepon** (atau
**Belum diisi**). Kartu ubah **Perbarui profil** dengan bidang **Nama lengkap**
dan **Telepon** serta **Simpan** (PATCH
`/api/v1/public/[tenant]/me/profile`; sukses **Profil diperbarui.**). Kartu
**Lamaran saya** mendaftar setiap lamaran dengan judul lowongan, **Dilamar
{date}**, dan label tahap saat ini; keadaan kosong **Anda belum melamar lowongan
apa pun.** Jika tidak ada profil kandidat untuk akun, kartu ringkasan
menampilkan **Profil tidak ditemukan** — **Kami tidak menemukan profil kandidat
untuk akun Anda. Kirim lamaran untuk membuatnya.**, dan kartu ubah
disembunyikan.

## Konvensi API publik {#tenant-admin-public-careers-conventions}

- **Base path** `/api/v1/public/[tenantCode]`; pembacaan lowongan hanya
  mengembalikan catatan `status = OPEN`. `tenantCode` berformat valid yang
  tidak dikenal atau bukan tenant `ACTIVE` mengembalikan `404 NOT_FOUND`.
- **Perutean proxy**: `proxy.ts` hanya menganggap pola publik persis sebagai
  publik: segmen tenant harus cocok `[A-Za-z0-9][A-Za-z0-9_-]{0,31}` dan
  segmen id lowongan atau penawaran harus cocok
  `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`. Path di luar pola itu (misalnya
  `/careers/foo.bar` atau `/api/v1/public/foo.bar/vacancies`) tidak publik;
  tanpa cookie sesi mengalihkan **307** ke `/login?next=…` (termasuk path API,
  bukan `404 NOT_FOUND` JSON).
- **Amplop respons**: sukses mengembalikan `{ data, nextCursor? }` dengan header
  `X-Request-Id`; galat mengembalikan
  `{ "error": { "code", "message", "requestId", "fields"? } }` dengan header
  yang sama.
- **Sesi**: penemuan lowongan dan `candidate/register` tidak butuh sesi.
  `apply`, `me/profile`, `me/applications`, dan `offers/[offerId]/respond`
  memanggil `requirePortalCandidateSession`: tanpa sesi → `401 UNAUTHORIZED`,
  akun non-kandidat → `403 FORBIDDEN_SCOPE` (terverifikasi dengan sesi Admin
  Tenant: `Candidate portal requires a candidate account.`), kandidat tenant
  lain → `403 FORBIDDEN_SCOPE` dari `assertPortalTenant`.
- **Mutasi** (`register`, `apply`, `PATCH me/profile`, `offers/.../respond`)
  membutuhkan permintaan same-origin (lintas origin → 403) dan kunci idempotensi
  lewat header `Idempotency-Key` atau bidang `client_request_id`; kunci hilang →
  `422 VALIDATION_FAILED` (`idempotencyKey`/`client_request_id` required), kunci
  dipakai ulang dengan payload berbeda → `409 IDEMPOTENCY_CONFLICT`.
- **Batas laju**: pembacaan publik 120 permintaan per menit, mutasi publik 30
  per menit, dikunci dengan kode tenant dan cakupan rute; melewati batas
  mengembalikan `429 RATE_LIMITED`. Dengan preload server jam beku, limiter
  dalam memori melihat waktu beku, jadi mulai ulang server di antara sesi
  tangkapan panjang.
- **Bidang tampilan lowongan publik**: `vacancyId`, `title`, `description`,
  `requirements`, `headcount`, `companyName`, `positionTitle`, `orgUnitName`,
  `employmentTypeName`, `publishedAt`. `GET me/applications` mengembalikan
  `MyApplicationView[]` dengan `applicationId`, `vacancyId`, `vacancyTitle`,
  `stageLabel`, dan `appliedAt`.
- **Baseline seed**: `GET /api/v1/public/STC/vacancies` mengembalikan
  `200 { "data": [], "nextCursor": null }`; `GET
/api/v1/public/Unknown/vacancies` mengembalikan `404 NOT_FOUND`; applying atau
  membaca profil kandidat dengan sesi Admin Tenant mengembalikan `403
FORBIDDEN_SCOPE`.

## Referensi endpoint {#tenant-admin-public-careers-endpoints}

::: table {#tbl-ta-public-endpoint-overview caption="Ikhtisar endpoint /api/v1/public publik"}

| Metode dan path                                                | Sesi                                              | Sukses                     |
| -------------------------------------------------------------- | ------------------------------------------------- | -------------------------- |
| `GET /api/v1/public/[tenantCode]/vacancies`                    | Tidak ada (publik)                                | `200 { data, nextCursor }` |
| `GET /api/v1/public/[tenantCode]/vacancies/[vacancyId]`        | Tidak ada (publik)                                | `200 { data }`             |
| `POST /api/v1/public/[tenantCode]/candidate/register`          | Tidak ada (publik); same-origin + idempotensi     | `201 { data }`             |
| `POST /api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply` | CANDIDATE, tenant sama; same-origin + idempotensi | `201 { data }`             |
| `GET /api/v1/public/[tenantCode]/me/profile`                   | CANDIDATE, tenant sama                            | `200 { data }`             |
| `PATCH /api/v1/public/[tenantCode]/me/profile`                 | CANDIDATE, tenant sama; same-origin + idempotensi | `200 { data }`             |
| `GET /api/v1/public/[tenantCode]/me/applications`              | CANDIDATE, tenant sama                            | `200 { data, nextCursor }` |
| `POST /api/v1/public/[tenantCode]/offers/[offerId]/respond`    | CANDIDATE, tenant sama; same-origin + idempotensi | `200 { data }`             |

:::

### Mendaftar lowongan publik {#tenant-admin-public-endpoint-vacancies}

`GET /api/v1/public/[tenantCode]/vacancies` · publik, batas 120/menit.
Kueri: `q` (cari judul/deskripsi, maks 100 karakter; lebih panjang
mengembalikan `VALIDATION_FAILED` dengan `q: too_long`), `cursor` (harus id
lowongan OPEN tenant, jika tidak `VALIDATION_FAILED` `cursor: invalid_cursor`),
`limit` (default 20, maks 50). Mengembalikan `{ data: PublicVacancyView[],
nextCursor }` terurut tanggal publikasi; galat `404 NOT_FOUND` (tenant tak
dikenal/nonaktif), `422 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### Mendapatkan satu lowongan publik {#tenant-admin-public-endpoint-vacancy}

`GET /api/v1/public/[tenantCode]/vacancies/[vacancyId]` · publik, batas
120/menit. Mengembalikan `{ data: PublicVacancyView }` untuk lowongan OPEN di
tenant. Galat: `404 NOT_FOUND` (tenant tak dikenal berformat valid, lowongan tak
dikenal, atau lowongan bukan OPEN), `429 RATE_LIMITED`. Slug tenant/lowongan
salah ditangani proxy sebagai pengalihan 307 ke `/login?next=…`.

### Mendaftarkan kandidat {#tenant-admin-public-endpoint-register}

`POST /api/v1/public/[tenantCode]/candidate/register` · publik, same-origin,
wajib idempotensi, batas 30/menit. Body: `email` (alamat valid, maks 254),
`password` (8–128), `fullName` (1–200), `phone` opsional (maks 32), `profile`
objek JSON opsional (maks 16 KB, kedalaman 8). Membuat akun `CANDIDATE` aktif
dan catatan kandidat, lalu mengembalikan `201 { data: RegisteredCandidate }`
dengan `RegisteredCandidate` adalah `{ candidate: CandidateView, userId, email }`.
Galat: `404 NOT_FOUND` (tenant), `422 VALIDATION_FAILED` (`email:
already_registered` untuk pengguna/kandidat yang ada, `invalid_email`,
`too_short`, `too_long`, `profile: too_large`/`too_deep`), `409
IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

### Melamar lowongan {#tenant-admin-public-endpoint-apply}

`POST /api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply` · sesi CANDIDATE
di tenant yang sama, same-origin, wajib idempotensi, batas 30/menit. Body
opsional: `source` (harus ada di sumber rekrutmen terkonfigurasi tenant, default
`CAREER_PORTAL`, maks 64), `sourceDetail` (maks 1000). Membuat lamaran pada
tahap pertama pipeline dan mengembalikan `201 { data: ApplicationView }`
(`applicationId`, `vacancyId`, `candidateId`, `currentStage`, `status`,
`source`, `sourceDetail`, `appliedAt`, `updatedAt`). Galat: `401 UNAUTHORIZED`,
`403 FORBIDDEN_SCOPE` (non-kandidat atau tenant salah), `404 NOT_FOUND`
(lowongan/kandidat), `409 VACANCY_CLOSED`, `409 DUPLICATE_APPLICATION` (lamaran
aktif sudah ada), `422 VALIDATION_FAILED` (sumber tak dikenal atau bidang tidak
valid), `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

### Membaca atau memperbarui profil kandidat {#tenant-admin-public-endpoint-profile}

`GET /api/v1/public/[tenantCode]/me/profile` (batas 120/menit) mengembalikan
`200 { data: CandidateView }` dengan `candidateId`, `tenantId`, `userId`,
`email`, `fullName`, `phone`, `status`, `profile`, `linkedPersonId`,
`createdAt`, `updatedAt`. `PATCH` (batas 30/menit, same-origin + idempotensi)
menerima `fullName` (1–200), `phone` (maks 32 atau null), dan `profile` JSON
(≤16 KB / kedalaman 8) opsional dan mengembalikan `200 { data: CandidateView }`.
Galat: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND` saat profil
kandidat tidak ada, `422 VALIDATION_FAILED`, `409 IDEMPOTENCY_CONFLICT`, `429
RATE_LIMITED`.

### Mendaftar lamaran saya {#tenant-admin-public-endpoint-applications}

`GET /api/v1/public/[tenantCode]/me/applications` · sesi CANDIDATE di tenant
yang sama, batas 120/menit. Kueri `cursor` dan `limit`; mengembalikan
`200 { data: MyApplicationView[], nextCursor }` dengan setiap item berisi
`applicationId`, `vacancyId`, `vacancyTitle`, `stageLabel`, dan `appliedAt`.
Galat: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `422 VALIDATION_FAILED`
(cursor/limit), `429 RATE_LIMITED`.

### Merespons penawaran {#tenant-admin-public-endpoint-offers}

`POST /api/v1/public/[tenantCode]/offers/[offerId]/respond` · sesi CANDIDATE di
tenant yang sama, same-origin, wajib idempotensi, batas 30/menit. Body harus
berisi tepat satu dari `response`, `decision`, atau `status` dengan nilai
`ACCEPTED` atau `DECLINED`, plus `note` opsional (maks 1000); tidak ada atau
lebih dari satu mengembalikan `422 VALIDATION_FAILED` (`response: required` /
`response: provide_one_response`). Memperbarui penawaran SENT milik kandidat dan
mengembalikan `200 { data: OfferView }`; penawaran bukan SENT mengembalikan
`409 CONFLICT_STATE` (`status: offer_not_pending_response`). Galat lain: `401
UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND` (kandidat/penawaran),
`409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

## Ringkasan penanganan galat publik {#tenant-admin-public-careers-errors}

::: table {#tbl-ta-public-errors caption="Kesalahan umum portal karier publik"}

| HTTP | Kode                    | Penyebab umum / pemulihan                                                                                                                               |
| ---- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401  | `UNAUTHORIZED`          | Sesi kandidat hilang pada apply/profile/applications/respond; masuk sebagai kandidat                                                                    |
| 403  | `FORBIDDEN_SCOPE`       | Akun HRIS dipakai pada endpoint kandidat (termasuk Admin Tenant), atau kandidat tenant lain; gunakan sesi CANDIDATE yang cocok                          |
| 307  | (pengalihan ke login)   | Path di luar pola proxy publik (slug tenant/lowongan/penawaran salah seperti `foo.bar`); `/login?next=…` alih-alih 404/NOT_FOUND                        |
| 404  | `NOT_FOUND`             | Kode tenant tak dikenal/nonaktif berformat valid, lowongan tak dikenal/non-OPEN, penawaran tak dikenal, atau profil kandidat hilang                     |
| 409  | `VACANCY_CLOSED`        | Lowongan bukan OPEN; pilih lowongan terbuka                                                                                                             |
| 409  | `DUPLICATE_APPLICATION` | Lamaran aktif sudah ada untuk lowongan                                                                                                                  |
| 409  | `CONFLICT_STATE`        | Penawaran tidak dalam status SENT saat merespons                                                                                                        |
| 409  | `IDEMPOTENCY_CONFLICT`  | Kunci idempotensi sama dipakai ulang dengan payload berbeda                                                                                             |
| 422  | `VALIDATION_FAILED`     | Email/kata sandi/fullName/phone/profile tidak valid, sumber tak dikenal, cursor/limit salah, kunci idempotensi hilang, atau respons penawaran nol/ganda |
| 429  | `RATE_LIMITED`          | Batas laju baca publik (120/menit) atau mutasi (30/menit) terlampaui; tunggu sebelum mencoba lagi                                                       |

:::

## Tangkapan layar dan baseline seed {#tenant-admin-public-careers-screenshots}

Tidak ada tangkapan layar portal karier publik yang di-commit untuk peran ini.
Baseline seed tidak memiliki lowongan berpublikasi (OPEN) dan tidak memiliki
akun `CANDIDATE` seed, sehingga halaman daftar adalah keadaan kosong, halaman
lowongan tidak memiliki target, dan halaman profil kandidat hanya menampilkan
batas **Akun kandidat diperlukan** untuk Admin Tenant yang masuk. Layar dan API
didokumentasikan bidang-per-bidang di atas dan diverifikasi terhadap aplikasi
seed langsung.
