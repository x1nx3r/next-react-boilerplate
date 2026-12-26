# Masuk ke aplikasi {#login}

## Sebelum mulai {#login-before}

- Buka URL aplikasi di peramban terbaru. Pada pengembangan lokal, aplikasi
  berjalan di `http://localhost:3000`.
- Gunakan salah satu akun demo hasil seed di bawah. Semua akun demo memakai
  kata sandi `password`.
- Atur bahasa antarmuka ke English (`EN`) atau Bahasa Indonesia (`ID`) melalui
  pengalih bahasa di sidebar, atau dari **Pengaturan → Tampilan**.

## Akun demo {#demo-accounts}

Seed membuat satu akun demo untuk setiap peran. Panduan peran memakai akun
yang sesuai untuk tangkapan layar dan penelusuran langkah.

::: table {#demo-accounts-table caption="Akun demo hasil seed yang dipakai panduan peran"}

| Peran              | Email demo                   | Tipe akun        | Cakupan bawaan |
| ------------------ | ---------------------------- | ---------------- | -------------- |
| Admin Platform     | `platform@example.com`       | PLATFORM_ADMIN   | GROUP          |
| Admin Tenant       | `tenant.admin@example.com`   | TENANT_ADMIN     | TENANT         |
| Admin HR           | `hrd@example.com`            | HRD              | COMPANY        |
| Petugas Payroll    | `payroll@example.com`        | PAYROLL          | COMPANY        |
| Recruiter          | `recruiter@example.com`      | RECRUITER        | COMPANY        |
| Manajer Perekrutan | `hiring.manager@example.com` | HIRING_MANAGER   | COMPANY        |
| Manajer            | `manager@example.com`        | MANAGER          | DIRECT_REPORTS |
| Karyawan           | `employee@example.com`       | EMPLOYEE         | OWN            |
| Analis Keuangan    | `finance@example.com`        | FINANCE          | COMPANY        |
| Admin Kehadiran    | `attendance@example.com`     | ATTENDANCE_ADMIN | COMPANY        |
| Auditor            | `auditor@example.com`        | AUDITOR          | TENANT         |
| Kepala HR          | `hr.head@example.com`        | HRD              | COMPANY        |

:::

## Langkah masuk {#sign-in-steps}

1. Buka `/login`.
2. Masukkan email demo dan kata sandi `password`.
3. Centang **Ingat saya** hanya pada perangkat yang tepercaya.
4. Kirim formulir. Jika akun mengaktifkan autentikasi dua faktor, aplikasi
   mengalihkan ke `/two-factor` untuk kode sekali pakai.
5. Jika berhasil, aplikasi mengalihkan ke `/dashboard`, atau ke halaman `next`
   bila tautan asal membawanya.

## Keluar dan keamanan sesi {#signing-out}

- Keluar melalui menu akun di sidebar. Sesi berakhir di sisi server dan akun
  yang dinonaktifkan atau ditangguhkan langsung kehilangan akses.
- Lupa kata sandi? Gunakan `/forgot-password`; tautan reset dikirim melalui
  transport email yang dikonfigurasi.
- Jangan pernah membagikan cookie sesi atau meninggalkan peramban yang masih
  masuk tanpa pengawasan di komputer bersama.

## Pemecahan masalah masuk {#login-troubleshooting}

- **Akun menunggu persetujuan atau ditangguhkan** — formulir masuk
  menjelaskan bahwa akun tidak dapat membuat sesi. Minta administrator
  mengaktifkannya.
- **Dua faktor selalu diminta** — kode autentikator wajib; tidak ada jalan
  pintas untuk akun demo yang mengaktifkan autentikasi dua faktor.
- **Bahasa tidak berubah** — bahasa disimpan pada cookie `locale`; muat ulang
  halaman setelah menggantinya.
