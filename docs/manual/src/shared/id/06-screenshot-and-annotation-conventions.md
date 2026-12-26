# Konvensi tangkapan layar dan anotasi {#screenshot-conventions}

## Harness tangkapan layar {#capture-harness}

Tangkapan layar diambil oleh `scripts/manual/capture.mjs`. Harness masuk
dengan akun demo hasil seed untuk peran tersebut, menerapkan tema dan bahasa
yang tetap, mengunjungi halaman baca-saja yang terdaftar, lalu menulis gambar
WebP teroptimasi ke cache terabaikan di `.manus/manual/screenshots/`. Harness
tidak pernah menyunting berkas sumber. Proses masuk sementara membuat satu
baris sesi auth; pada blok `finally` harness menghapus semua baris sesi yang
dibuatnya lewat Prisma dan, bila `DATABASE_URL` disetel, memastikan baseline
basis data (jumlah baris dan hash baris setiap tabel publik) identik sebelum
dan sesudah eksekusi. Lewatkan pemeriksaan itu dengan `--no-db-check`.

```sh
node scripts/manual/capture.mjs --role sample-role
```

### Output deterministik {#deterministic-capture}

Setiap tangkapan membekukan jam peramban pada `2026-01-01T00:00:00.000Z`
(dapat diganti dengan `--fixed-time`), mengunci zona waktu ke `UTC`, serta
menetapkan locale, tema terang, tema warna bawaan, dan gerakan berkurang.
Animasi/transisi CSS dan kursor dimatikan, animasi grafik ditunggu hingga
tenang, dan harness menunggu network idle, font, gambar yang terdekode, serta
dua bingkai identik berturut-turut sebelum menyandikan WebP. Berkas keluaran
dibandingkan dengan SHA-256 mentah. Buktikan determinisme sebuah peran dengan
self-test bawaan:

```sh
node scripts/manual/capture.mjs --self-test --role sample-role
```

Self-test menangkap peran dua kali ke direktori sementara, membandingkan
SHA-256 setiap berkas (WebP dan WebP beranotasi), memastikan baseline basis
data identik sebelum/sesudah kedua eksekusi dan identik antar eksekusi, lalu
menghapus direktori sementara. Bila `--base-url` belum dilayani aplikasi,
self-test menjalankan server produksi lokal dengan
`scripts/manual/lib/frozen-clock.cjs` dimuat lebih awal sehingga nilai waktu
dinding sisi server seperti `Per {time}` tidak berubah antar eksekusi. Untuk
server yang dijalankan manual, muat preload yang sama dengan
`NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs"` dan
`MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z`.

## Viewport dan bahasa {#viewports-and-locales}

Setiap halaman terdaftar dapat diambil dalam empat kombinasi:

- Desktop: viewport `1440x900`.
- Seluler: viewport `390x844`.
- Bahasa: `en` dan `id` melalui cookie `locale`.

Tema dikunci ke terang (`theme=light`) dan tema warna bawaan
(`color-theme=default`) agar tangkapan layar tidak berubah antar eksekusi.

## Penamaan dan cache {#naming}

Gambar disimpan sebagai:

```
.manus/manual/screenshots/<role>/<locale>/<viewport>/<name>.webp
```

Varian beranotasi disimpan di sebelahnya sebagai `<name>.annotated.webp`.
Bab merujuk salah satunya dengan skema `shot:`:

```
::: figure {src="shot:sample-role/en/desktop/dashboard" alt="..." caption="..."}
:::
```

Build gagal bila tangkapan layar yang dirujuk tidak ada, jadi jalankan
harness sebelum membangun panduan peran.

## Manifest anotasi {#annotation-manifests}

Anotasi dideklarasikan di `docs/manual/src/roles/<role>/screenshots.json` dan
diterapkan oleh harness — tidak pernah dengan menyunting gambar secara manual.
Setiap entri menyebut halaman, viewport, bahasa, dan daftar anotasi:

```json
{
  "name": "dashboard",
  "path": "/dashboard",
  "annotations": [
    { "type": "box", "x": 24, "y": 120, "w": 320, "h": 180, "label": "1" },
    { "type": "arrow", "from": [640, 240], "to": [340, 200], "label": "2" },
    { "type": "label", "x": 640, "y": 320, "text": "Sidebar" }
  ]
}
```

- `box` — membingkai area, dengan lencana `label` bernomor opsional.
- `arrow` — menggambar penunjuk dari `from` ke `to`, dengan label opsional.
- `label` — menempatkan chip teks pada `x`/`y`.

Koordinat adalah piksel gambar pada skala perangkat 1. Kotak memakai warna
aksen, panah memakai warna peringatan, dan label tampil sebagai lencana kecil
bernomor.

## Privasi dan teks alt {#privacy}

- Hanya data demo hasil seed yang boleh tampil: akun demo, karyawan hasil
  seed, dan nilai sintetis. Jangan pernah menangkap nama, email, nilai payroll,
  atau token nyata.
- Setiap gambar wajib memiliki teks `alt` deskriptif yang menyebutkan apa yang
  ditampilkan dan mengapa penting; build menolak gambar tanpa teks alt.
- Area tangkapan layar harus bebas dari chrome peramban; harness hanya
  menangkap viewport halaman.
