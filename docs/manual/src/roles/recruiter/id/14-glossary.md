# Glosarium Recruiter {#recruiter-glossary}

Istilah khusus peran yang dipakai dalam panduan Recruiter. Istilah bersama
didefinisikan di bab [Glosarium](#glossary).

::: glossary
Allow skip :: Penanda tahap pipeline (`allowSkip`) yang mengizinkan memindahkan lamaran ke tahap tersebut dari lebih dari satu tahap sebelumnya. Tanpanya, melewati tahap mengembalikan `STAGE_TRANSITION_INVALID`.
Application :: Lamaran kandidat ke satu lowongan, dilacak oleh `currentStage` dari pipeline lowongan dan `status` salah satu dari `IN_PROGRESS`, `HIRED`, `REJECTED`, atau `WITHDRAWN`.
Audit event :: Catatan tak berubah dari aksi sensitif yang ditulis `writeAudit`, termasuk perubahan lowongan, lamaran, wawancara, kartu penilaian, penawaran, konversi, dan tampilan tersimpan.
Candidate :: Profil yang dapat dipakai ulang (nama, email, telepon, JSON profil) yang dapat memiliki beberapa lamaran dan tertaut ke pengguna portal kandidat melalui `externalSubject`.
Candidate portal :: Area karier publik (`/careers/{tenant}`) dan endpoint `/api/v1/public/{tenantCode}` yang dipakai akun `CANDIDATE` untuk mendaftar, melamar, mengubah profil, dan menanggapi penawaran.
Cakupan perusahaan :: Cakupan `COMPANY` Recruiter yang dibatasi ke perusahaan STC di tenant STC; semua daftar dan perintah disaring ke perusahaan tersebut.
Konversi :: Mengubah lamaran `HIRED` menjadi data Employee dan Employment dengan kode karyawan baru, Person tertaut, dan dokumen kandidat yang dipakai ulang; diaudit sebagai `CANDIDATE_CONVERTED` dan idempoten per lamaran.
Kanal pengiriman :: Cara penawaran dikirim: `EMAIL` (email plus di aplikasi), `PORTAL` (hanya di aplikasi), atau `WHATSAPP` (ditunda, mengembalikan `CHANNEL_DISABLED`).
Manajer perekrutan :: Karyawan opsional yang ditugaskan ke lowongan. Manajer yang ditugaskan dapat memindahkan lamaran untuk lowongan itu dan mengirim kartu penilaiannya selain pemegang token.
Cakupan perekrutan :: Aturan visibilitas query perekrutan: berlingkup perusahaan untuk pemegang token manajemen, hanya lowongan yang ditugaskan untuk manajer perekrutan tanpa token manajemen.
Kunci idempotensi :: Kunci dari pemanggil (header `idempotency-key` atau `client_request_id`) yang wajib pada perintah mutasi; pemakaian ulang dengan payload berbeda mengembalikan `IDEMPOTENCY_CONFLICT`.
Wawancara :: Pertemuan terjadwal untuk lamaran `IN_PROGRESS` dengan `scheduledAt` di masa depan, durasi 1–1440 menit, mode `ONLINE` atau `OFFLINE`, lokasi atau URL opsional, dan minimal satu pewawancara aktif.
Peringatan konflik pewawancara :: Peringatan lunak yang dikembalikan bila pewawancara memiliki jadwal ganda; wawancara tetap dijadwalkan dan toast melaporkan jumlah peringatan.
Penawaran :: Surat penawaran yang dihasilkan untuk lamaran pada tahap `OFFER`, dengan rendering templat, gaji opsional, usulan tanggal mulai, tanggal kedaluwarsa, dan status dari `DRAFT` hingga `ACCEPTED`, `DECLINED`, atau `EXPIRED`.
Templat penawaran :: Templat isi yang dapat dipakai ulang di tingkat tenant dengan placeholder `&#123;&#123;candidate_name&#125;&#125;`, `&#123;&#123;position&#125;&#125;`, `&#123;&#123;start_date&#125;&#125;`, dan `&#123;&#123;salary&#125;&#125;` plus bidang penawaran kustom skalar, dibuat dan diubah dengan `hris.hiring.offer.manage`.
Papan pipeline :: Tampilan kanban di `/hiring/pipeline` yang mengelompokkan lamaran berdasarkan tahap terkonfigurasi lowongan dan menampilkan dialog pindah tahap.
Tahap pipeline :: Satu entri berurutan dalam `pipelineConfig` lowongan dengan `key`, `label`, `allowSkip`, dan `terminal`; pipeline bawaan adalah `APPLIED`, `SCREENING`, `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`.
Label tahap publik :: Teks untuk kandidat dari `HIRING.public_stage_labels` yang dipakai dalam notifikasi dan daftar lamaran kandidat alih-alih kunci tahap internal.
Siap dikirim :: Status penawaran `READY_TO_SEND` antara `DRAFT` dan `SENT`; hanya penawaran berstatus ini yang menampilkan dialog **Kirim penawaran**.
Recruiter :: Peran operasi perekrutan hasil seed `HRIS-ROLE-005` dengan tipe akun `RECRUITER`, cakupan perusahaan STC, akun demo `recruiter@example.com`, dan sembilan token izin.
Penyamaran gaji :: Mengembalikan `offeredSalary` dan `fields.salary` sebagai null dengan `maskedFields` bila aktor tidak memiliki `hris.salary.view`, dirender sebagai `••••` di UI.
Tampilan tersimpan :: Kombinasi filter bernama yang disimpan per pengguna dan laporan (saved views pelaporan). Tampilan pribadi bersifat personal; tampilan dibagikan memerlukan `hris.report.catalog.manage` untuk dibuat dan mengevaluasi cakupan penampil saat diterapkan.
Kartu penilaian :: Evaluasi satu pewawancara atas wawancara terhadap kriteria kartu penilaian lowongan, dengan skor, komentar per kriteria, rekomendasi `HIRE`, `NO_HIRE`, atau `HOLD`, catatan opsional, status `SUBMITTED`, dan versi yang bertambah saat dikirim ulang.
Tahap final :: Tahap pipeline dengan `terminal: true` (misalnya `HIRED`). Pindah ke sana memerlukan alasan, menghasilkan status `HIRED`, memerlukan penawaran `ACCEPTED`, dan memasukkan `candidate.hired` ke antrean.
Lowongan :: Requisisi pekerjaan di satu perusahaan dengan judul, referensi, jumlah formasi, deskripsi, persyaratan, konfigurasi pipeline, konfigurasi kartu penilaian, manajer perekrutan, dan status siklus hidup `DRAFT`, `OPEN`, `ON_HOLD`, `CLOSED`, atau `ARCHIVED`.
Skor berbobot :: Ringkasan kartu penilaian `sum(score / maxScore * weight) / sum(weight)` dibulatkan ke empat angka desimal; skor mentah tidak pernah dikirim ke kandidat.
:::

Lihat juga [Glosarium](#glossary) bersama untuk definisi cakupan akses, alur
persetujuan, peristiwa audit, versi dasar, perusahaan, akun demo, pekerjaan
ekspor, HRIS, locale, unit organisasi, token izin, peran, dan tenant.
