# Sekilas peran Admin Tenant {#tenant-admin-overview}

::: callout {type="warning" title="Kerangka draf (W9.2)"}
Bab ini adalah kerangka placeholder dari fondasi W9.0. Ganti dengan isi
panduan Admin Tenant yang sebenarnya sebelum menerbitkan.
:::

## Cakupan panduan ini {#tenant-admin-what-it-covers}

- TODO: jelaskan peran Admin Tenant, tanggung jawab, dan batasannya.
- TODO: cantumkan akun demo hasil seed `tenant.admin@example.com` dan cakupan bawaan `TENANT`.
- TODO: tautkan bab bersama ([Masuk ke aplikasi](#login),
  [Navigasi dan model izin](#navigation-and-permissions),
  [Kesalahan umum](#common-errors), [Glosarium](#glossary)).

## Akun demo dan cakupan {#tenant-admin-demo-account}

Masuk dengan `tenant.admin@example.com` / `password`. Kode peran: `HRIS-ROLE-002`.

## Halaman dan tindakan yang dapat dijangkau {#tenant-admin-coverage}

Jalankan `node scripts/manual/coverage.mjs --role tenant-admin` lalu tempelkan
matriksnya di sini: item navigasi, halaman, server action, dan celah yang tersisa.

## Tangkapan layar {#tenant-admin-screenshots}

Tambahkan `screenshots.json` peran, ambil halamannya dengan harness, dan rujuk
dengan `shot:tenant-admin/en/desktop/<name>` serta `shot:tenant-admin/id/desktop/<name>`.
