# Portal karier publik {#platform-admin-public-careers}

Portal karier publik adalah permukaan terpisah tanpa autentikasi untuk kandidat.
Ia tidak dipasang di shell aplikasi terautentikasi dan tidak dijaga token izin
Admin Platform. Bagian ini mendokumentasikannya karena batas Admin Platform
bersinggungan dengannya: akun HRIS (termasuk `platform@example.com`) ditolak oleh
endpoint khusus kandidat, dan akun `CANDIDATE` ditolak oleh semua halaman
internal dan endpoint `/api/v1`. Tabel permukaan tingkat tinggi ada di
[Permukaan portal karier publik](#platform-admin-public-portal).

## Halaman daftar karier {#platform-admin-public-careers-list}

**Rute** `/careers/[tenant]` · **Akses** publik, tanpa cookie sesi · **Proxy**
pola publik persis di `proxy.ts` · **Dari** tautan publik langsung.

**Kolom.** Judul halaman **Posisi terbuka** beserta deskripsi. Aksi header
**Area kandidat** menuju `/careers/[tenant]/me/profile`. Setiap kartu lowongan
OPEN menampilkan **judul**, nama **perusahaan**, dan **jenis pekerjaan**
opsional, pratinjau **deskripsi** tiga baris, serta tautan **Lihat detail** ke
`/careers/[tenant]/jobs/[id]`. **Status kosong**: **Belum ada posisi terbuka**
dengan **Saat ini belum ada lowongan yang dipublikasikan. Silakan periksa
kembali nanti.** Pola publik `proxy.ts` mewajibkan segmen tenant cocok
`[A-Za-z0-9][A-Za-z0-9_-]{0,31}`; slug tidak valid seperti `/careers/foo.bar`
tidak dianggap publik dan tanpa cookie sesi dialihkan **307** ke
`/login?next=…`. Slug yang cocok pola tetapi menunjuk tenant tidak dikenal atau
non-`ACTIVE` mencapai halaman dan menampilkan 404.

**Status.** Memuat: kerangka pemuatan segmen di `src/app/careers/loading.tsx`.
Kosong: kartu kosong di atas (baseline demo hasil seed tidak memiliki lowongan
terbit). Kesalahan: batas `src/app/careers/error.tsx`; tenant valid-format yang tidak
dikenal/nonaktif melempar `NOT_FOUND` dan menampilkan 404 (slug tidak valid
dialihkan 307 oleh proxy sebelum halaman berjalan). Nonaktif: tidak ada kontrol mutasi di
halaman ini. 403/401: tidak pernah — halaman publik.

## Halaman detail lowongan dan lamaran {#platform-admin-public-careers-job}

**Rute** `/careers/[tenant]/jobs/[id]` · **Akses** halaman publik; formulir
lamaran hanya tampil untuk sesi `CANDIDATE` pada tenant yang sama · **Dari**
**Lihat detail** pada daftar.

**Kolom.** Judul adalah **judul** lowongan beserta nama **perusahaan**; aksi
header **Kembali ke lowongan**. Kartu **Deskripsi pekerjaan** menampilkan
deskripsi, bagian **Kualifikasi** opsional, serta nilai footer **Perusahaan**,
**Jumlah formasi** (headcount), dan **Jenis pekerjaan** opsional. Kartu **Lamar
posisi ini** menampilkan **Lamar sekarang** (`ApplyForm`) untuk sesi kandidat
yang cocok, atau **Masuk untuk melamar** (menuju
`/login?next=/careers/[tenant]/jobs/[id]`) dan **Area kandidat** untuk pengunjung
anonim/non-kandidat. Slug tenant/id tidak valid (di luar
`[A-Za-z0-9][A-Za-z0-9_-]{0,31}` /
`[A-Za-z0-9][A-Za-z0-9_-]{0,63}`) dialihkan **307** ke `/login?next=…` oleh
proxy; lowongan valid-format yang tidak dikenal atau bukan OPEN menampilkan 404.

**Status dan pesan.** Memuat: `src/app/careers/loading.tsx`. Mengirim: tombol
menampilkan **Mengirim...** dan nonaktif saat POST berjalan; formulir mengirim
`POST /api/v1/public/[tenant]/vacancies/[id]/apply` dengan kunci idempotensi dan
sumber default `CAREER_PORTAL`. Sukses menampilkan **Lamaran terkirim.** serta
**Lihat lamaran saya**. `ApplyForm` hanya memetakan empat kode kesalahan ke pesan khusus: **Anda sudah
memiliki lamaran aktif untuk lowongan ini.** (`DUPLICATE_APPLICATION`),
**Lowongan ini sudah tidak menerima lamaran.** (`VACANCY_CLOSED`), **Silakan
masuk sebagai kandidat untuk melamar.** (`UNAUTHORIZED`), dan **Terlalu banyak
percobaan. Coba lagi sebentar lagi.** (`RATE_LIMITED`). Kode lain — termasuk
`FORBIDDEN_SCOPE` (misalnya sesi kandidat basi atau tenant salah), kunci
idempotensi hilang, atau kegagalan jaringan/non-JSON — jatuh ke generik
**Lamaran gagal dikirim. Silakan coba lagi.** Pesan ditampilkan inline lewat
`FormAlert` dan diulang dengan `toast.error`; tombol nonaktif saat tertunda dan
status sukses menggantinya dengan **Lamaran terkirim.** serta **Lihat lamaran
saya**. 404 berlaku untuk tenant/lowongan valid-format yang tidak dikenal atau
bukan OPEN; slug tidak valid dialihkan 307 oleh proxy.

## Halaman profil kandidat {#platform-admin-public-careers-profile}

**Rute** `/careers/[tenant]/me/profile` · **Akses** memerlukan sesi; hanya akun
`CANDIDATE` tenant tersebut yang melihat area kandidat.

**Status akses.** Tanpa sesi: dialihkan ke
`/login?next=%2Fcareers%2F%5Btenant%5D%2Fme%2Fprofile`. Akun HRIS terautentikasi
(misalnya Admin Platform): menampilkan **Akun kandidat diperlukan** — **Area ini
hanya tersedia untuk akun kandidat pada portal karier ini.** Sesi kandidat untuk
tenant lain: menampilkan **Portal karier salah** — **Akun kandidat Anda terdaftar
pada portal karier yang berbeda.** Slug tenant tidak valid dialihkan 307 ke `/login?next=…` oleh proxy; tenant valid-format yang tidak dikenal atau nonaktif menampilkan 404.

**Kolom (kandidat tenant tersebut).** Header **Profil kandidat** dengan aksi
**Jelajahi lowongan**. Kartu ringkasan: **Nama lengkap**, **Email**, **Telepon**
(atau **Belum diisi**). Kartu ubah **Perbarui profil** dengan kolom **Nama
lengkap** dan **Telepon** serta **Simpan** (PATCH
`/api/v1/public/[tenant]/me/profile`; sukses **Profil diperbarui.**). Kartu
**Lamaran saya** mencantumkan setiap lamaran dengan judul lowongan, **Dilamar
{date}**, dan label tahap saat ini; status kosong **Anda belum melamar lowongan
apa pun.** Jika belum ada profil kandidat, kartu ringkasan menampilkan **Profil
tidak ditemukan** — **Kami tidak menemukan profil kandidat untuk akun Anda.
Kirim lamaran untuk membuatnya.**, dan kartu ubah disembunyikan.

## Konvensi API publik {#platform-admin-public-careers-conventions}

- **Base path** `/api/v1/public/[tenantCode]`; pembacaan lowongan hanya
  mengembalikan rekaman `status = OPEN`. `tenantCode` valid-format yang menunjuk
  tenant tidak dikenal/non-`ACTIVE` mengembalikan `404 NOT_FOUND`.
- **Perutean proxy**: `proxy.ts` hanya menganggap pola publik persis sebagai
  publik: segmen tenant harus cocok `[A-Za-z0-9][A-Za-z0-9_-]{0,31}` dan segmen
  id lowongan/penawaran harus cocok `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`. Path di
  luar pola tersebut (misalnya `/careers/foo.bar` atau
  `/api/v1/public/foo.bar/vacancies`) tidak publik; tanpa cookie sesi dialihkan
  **307** ke `/login?next=…` (termasuk rute API, bukan `NOT_FOUND` JSON).
- **Amplop respons**: sukses mengembalikan `{ data, nextCursor? }` dengan header
  `X-Request-Id`; kesalahan mengembalikan
  `{ "error": { "code", "message", "requestId", "fields"? } }` dengan header
  yang sama.
- **Sesi**: penemuan dan `candidate/register` tidak memerlukan sesi. `apply`,
  `me/profile`, `me/applications`, dan `offers/[offerId]/respond` memanggil
  `requirePortalCandidateSession`: tanpa sesi → `401 UNAUTHORIZED`, akun
  non-kandidat → `403 FORBIDDEN_SCOPE`, kandidat tenant lain → `403
FORBIDDEN_SCOPE` dari `assertPortalTenant`.
- **Mutasi** (`register`, `apply`, `PATCH me/profile`, `offers/.../respond`)
  memerlukan permintaan same-origin (lintas origin → 403) dan kunci idempotensi
  lewat header `Idempotency-Key` atau field body `client_request_id`; kunci
  hilang → `422 VALIDATION_FAILED`, kunci dipakai ulang dengan payload berbeda
  → `409 IDEMPOTENCY_CONFLICT`.
- **Batas laju**: baca publik 120 permintaan per menit, mutasi publik 30 per
  menit, dikunci per kode tenant dan scope rute; melewati batas → `429
RATE_LIMITED`. Pada server preload jam beku, limiter in-memory melihat waktu
  beku, jadi restart server di antara sesi tangkapan panjang.
- **Kolom tampilan lowongan publik**: `vacancyId`, `title`, `description`,
  `requirements`, `headcount`, `companyName`, `positionTitle`, `orgUnitName`,
  `employmentTypeName`, `publishedAt`. `GET me/applications` mengembalikan
  `MyApplicationView[]` dengan `applicationId`, `vacancyId`, `vacancyTitle`,
  `stageLabel`, dan `appliedAt`.

## Referensi endpoint {#platform-admin-public-careers-endpoints}

::: table {#tbl-pa-public-endpoint-overview caption="Ringkasan endpoint /api/v1/public"}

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

### Daftar lowongan publik {#platform-admin-public-endpoint-vacancies}

`GET /api/v1/public/[tenantCode]/vacancies` · publik, batas laju 120/menit.
Query: `q` (cari judul/deskripsi, maks 100 karakter; lebih panjang →
`VALIDATION_FAILED` `q: too_long`), `cursor` (harus id lowongan OPEN milik
tenant, jika tidak `VALIDATION_FAILED` `cursor: invalid_cursor`), `limit`
(default 20, maks 50). Mengembalikan `{ data: PublicVacancyView[], nextCursor }`
terurut tanggal terbit; kesalahan `404 NOT_FOUND` (tenant tidak dikenal atau
nonaktif), `422 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### Ambil lowongan publik {#platform-admin-public-endpoint-vacancy}

`GET /api/v1/public/[tenantCode]/vacancies/[vacancyId]` · publik, batas laju
120/menit. Mengembalikan `{ data: PublicVacancyView }` untuk lowongan OPEN di
tenant. Kesalahan: `404 NOT_FOUND` (tenant valid-format tidak dikenal, lowongan
tidak dikenal, atau lowongan bukan OPEN), `429 RATE_LIMITED`. Slug tenant/lowongan
tidak valid ditangani proxy sebagai pengalihan 307 ke `/login?next=…`.

### Daftarkan kandidat {#platform-admin-public-endpoint-register}

`POST /api/v1/public/[tenantCode]/candidate/register` · publik, same-origin,
idempotensi wajib, batas laju 30/menit. Body: `email` (alamat valid, maks 254),
`password` (8–128), `fullName` (1–200), `phone` opsional (maks 32), `profile`
objek JSON opsional (maks 16 KB, kedalaman 8). Membuat akun/kandidat `CANDIDATE`
ACTIVE dan mengembalikan `201 { data: RegisteredCandidate }` dengan bentuk
`{ candidate: CandidateView, userId, email }`. Kesalahan: `404
NOT_FOUND` (tenant), `422 VALIDATION_FAILED` (`email: already_registered` untuk
pengguna/kandidat yang ada, `invalid_email`, `too_short`, `too_long`, `profile:
too_large`/`too_deep`), `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

### Lamar lowongan {#platform-admin-public-endpoint-apply}

`POST /api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply` · sesi CANDIDATE
pada tenant sama, same-origin, idempotensi wajib, batas laju 30/menit. Body
opsional: `source` (harus ada di sumber perekrutan tenant, default
`CAREER_PORTAL`, maks 64), `sourceDetail` (maks 1000). Membuat lamaran pada tahap
pertama pipeline dan mengembalikan `201 { data: ApplicationView }`
(`applicationId`, `vacancyId`, `candidateId`, `currentStage`, `status`,
`source`, `sourceDetail`, `appliedAt`, `updatedAt`). Kesalahan: `401
UNAUTHORIZED`, `403 FORBIDDEN_SCOPE` (non-kandidat atau tenant salah), `404
NOT_FOUND` (lowongan/kandidat), `409 VACANCY_CLOSED`, `409 DUPLICATE_APPLICATION`
(lamaran aktif sudah ada), `422 VALIDATION_FAILED` (sumber tidak dikenal atau
kolom tidak valid), `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

### Baca atau perbarui profil kandidat {#platform-admin-public-endpoint-profile}

`GET /api/v1/public/[tenantCode]/me/profile` (batas laju 120/menit)
mengembalikan `200 { data: CandidateView }` dengan `candidateId`, `tenantId`,
`userId`, `email`, `fullName`, `phone`, `status`, `profile`, `linkedPersonId`,
`createdAt`, `updatedAt`. `PATCH` (batas laju 30/menit, same-origin +
idempotensi) menerima `fullName` (1–200), `phone` (maks 32 atau null), dan
`profile` JSON (≤16 KB / kedalaman 8) opsional dan mengembalikan `200 { data:
CandidateView }`. Kesalahan: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404
NOT_FOUND` bila profil kandidat belum ada, `422 VALIDATION_FAILED`, `409
IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

### Daftar lamaran saya {#platform-admin-public-endpoint-applications}

`GET /api/v1/public/[tenantCode]/me/applications` · sesi CANDIDATE pada tenant
sama, batas laju 120/menit. Query `cursor` dan `limit`; mengembalikan `200 {
data: MyApplicationView[], nextCursor }` dengan setiap item berisi
`applicationId`, `vacancyId`, `vacancyTitle`, `stageLabel`, dan `appliedAt`.
Kesalahan: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `422 VALIDATION_FAILED`
(cursor/limit), `429 RATE_LIMITED`.

### Tanggapi penawaran {#platform-admin-public-endpoint-offers}

`POST /api/v1/public/[tenantCode]/offers/[offerId]/respond` · sesi CANDIDATE
pada tenant sama, same-origin, idempotensi wajib, batas laju 30/menit. Body
harus berisi tepat satu dari `response`, `decision`, atau `status` bernilai
`ACCEPTED` atau `DECLINED`, ditambah `note` opsional (maks 1000); tidak ada atau
lebih dari satu → `422 VALIDATION_FAILED` (`response: required` /
`response: provide_one_response`). Memperbarui penawaran SENT milik kandidat dan
mengembalikan `200 { data: OfferView }`; penawaran bukan SENT → `409
CONFLICT_STATE` (`status: offer_not_pending_response`). Kesalahan lain: `401
UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND` (kandidat/penawaran), `409
IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

## Ringkasan penanganan kesalahan publik {#platform-admin-public-careers-errors}

::: table {#tbl-pa-public-errors caption="Kesalahan umum portal karier publik"}

| HTTP | Kode                    | Penyebab umum / pemulihan                                                                                                                                                                    |
| ---- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401  | `UNAUTHORIZED`          | Sesi kandidat hilang pada apply/profile/applications/offer respond; masuk sebagai kandidat                                                                                                   |
| 403  | `FORBIDDEN_SCOPE`       | Akun HRIS dipakai pada endpoint kandidat, atau kandidat dari tenant lain; gunakan sesi CANDIDATE yang cocok                                                                                  |
| 307  | (pengalihan ke login)   | Path di luar pola proxy publik (slug tenant/lowongan/penawaran tidak valid seperti `foo.bar`); `/login?next=…`, bukan 404/NOT_FOUND                                                          |
| 404  | `NOT_FOUND`             | Kode tenant valid-format tidak dikenal/nonaktif, lowongan tidak dikenal atau bukan OPEN, penawaran tidak dikenal, atau profil kandidat tidak ada                                             |
| 409  | `VACANCY_CLOSED`        | Lowongan bukan OPEN; pilih lowongan yang terbuka                                                                                                                                             |
| 409  | `DUPLICATE_APPLICATION` | Lamaran aktif sudah ada untuk kandidat dan lowongan ini                                                                                                                                      |
| 409  | `CONFLICT_STATE`        | Penawaran tidak lagi SENT saat ditanggapi (`offer_not_pending_response`)                                                                                                                     |
| 409  | `IDEMPOTENCY_CONFLICT`  | Kunci idempotensi sama dipakai ulang dengan payload berbeda; buat kunci baru                                                                                                                 |
| 422  | `VALIDATION_FAILED`     | Body/query tidak valid (`invalid_email`, `already_registered`, `too_short`, `too_long`, `q: too_long`, `invalid_cursor`, kunci idempotensi hilang, `response` required/provide_one_response) |
| 429  | `RATE_LIMITED`          | Batas laju baca publik (120/menit) atau mutasi (30/menit) terlampaui; tunggu dan coba lagi                                                                                                   |
| 500  | `INTERNAL_ERROR`        | Kesalahan server tak terduga; sertakan `requestId` / header `X-Request-Id`                                                                                                                   |

:::

## Tangkapan layar dan baseline seed {#platform-admin-public-careers-screenshots}

Tidak ada tangkapan layar yang di-commit untuk portal publik. Baseline demo
hasil seed tidak memiliki lowongan terbit (OPEN) dan tidak memiliki akun
`CANDIDATE`, sehingga daftar publik hanya akan mengulang status kosong dan area
kandidat tidak dapat dijangkau tanpa membuat akun kandidat. Layar dan endpoint
publik tetap terdokumentasi lengkap di atas dan pada tabel cakupan.
