# Cakupan direct reports dan penyamaran {#manager-scope-masking}

Izin menentukan _apa_ yang boleh dilakukan Manajer; cakupan akses `DIRECT_REPORTS` menentukan _karyawan mana_ yang boleh disentuh peran; penyamaran kolom menentukan atribut karyawan mana yang dapat dibaca. Bab ini menyatakan kedua aturan tepat seperti yang diimplementasikan di `src/lib/identity/scope.ts`, `src/lib/identity/mask.ts`, dan kueri modul, dengan hasil seed yang diamati di aplikasi langsung.

## Cara cakupan diselesaikan {#mgr-scope-resolution}

1. `getActor` membangun `ActorContext` dengan tenant pengguna, `scopes` efektif, id perusahaan, dan himpunan izin. Manajer hasil seed memiliki satu baris cakupan efektif: `scopeType = DIRECT_REPORTS`, `companyId = STC`, `effectiveFrom = 2024-01-01`, `effectiveTo = null`.
2. `resolveActorEmployeeId` membaca email pengguna yang masuk (`manager@example.com`) dan menemukan karyawan di tenant yang sama yang `persons.personal_email`-nya cocok tanpa membedakan huruf besar-kecil. Pada seed, itu adalah `STC-00007` Engineering Manager.
3. Untuk setiap cakupan `DIRECT_REPORTS`, pembantu cakupan mengkueri `reporting_assignments` dengan `type = PRIMARY`, `managerEmployeeId = id karyawan aktor`, `effectiveFrom <= now`, dan (`effectiveTo IS NULL` ATAU `effectiveTo > now`). Id karyawan yang dihasilkan membentuk cabang cakupan; seed menghasilkan tepat satu id: `STC-00008` Software Engineer.
4. `employeeScopeWhere` menggabungkan cabang di bawah id tenant aktor. Tanpa bawahan langsung daftar cabang kosong dan kueri gagal tertutup (`id in []`). Penugasan `SECONDARY`, karyawan yang penugasannya di luar jendela efektif, baris karyawan manajer sendiri, departemen, perusahaan, dan tenant lain tidak pernah dimasukkan oleh `DIRECT_REPORTS`.
5. `assertEmployeeInScope` dan `assertEmployeeAccessible` menjalankan ulang predikat yang sama untuk rute detail, filter `employeeId` eksplisit, dan input mutasi. Data di luar cakupan melempar `FORBIDDEN_SCOPE`, yang dipetakan halaman ke `/403`.
6. Halaman layanan mandiri memanggil `resolveActorEmployeeId` langsung alih-alih menerapkan predikat cakupan, karena membaca data milik karyawan yang masuk.

## Data yang dapat dilihat Manajer {#mgr-scope-included}

::: table {#tbl-manager-scope-surfaces caption="Cakupan yang diterapkan pada setiap permukaan Manajer"}

| Permukaan atau kueri                                      | Aturan cakupan                                                                                     | Hasil seed / bukti                                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Dasbor                                                    | Ringkasan akun pengguna sendiri                                                                    | Kartu profil, peran, dan status Engineering Manager                                  |
| Direktori karyawan (`/people`)                            | `employeeScopeWhere` — hanya bawahan langsung PRIMARY aktif                                        | 1 baris: `STC-00008`                                                                 |
| Detail karyawan (`/people/[id]`)                          | `assertEmployeeInScope`; hanya bawahan langsung; id sendiri dikecualikan                           | `STC-00008` 200; karyawan lain atau `STC-00007` 403                                  |
| Hari/pengecualian/koreksi kehadiran tim                   | `employeeScopeWhere` untuk daftar; `employeeId` eksplisit harus dalam cakupan                      | 0 baris seed; id bawahan langsung diterima, id lain 403                              |
| Formulir pengajuan koreksi                                | Karyawan sendiri (`resolveOwnEmployee`) karena tidak ada pemilih karyawan                          | Membuat koreksi untuk `STC-00007`; daftar sendiri di `/me/attendance/corrections`    |
| Persetujuan (`/approvals`)                                | Tugas alur kerja yang ditugaskan ke id pengguna aktor                                              | 0 baris seed; tugas cuti/koreksi bawahan langsung akan muncul                        |
| Laporan saldo cuti / rekap cuti                           | `employeeScopeWhere`                                                                               | Saldo cuti mengembalikan 3 baris untuk `STC-00008`; rekap cuti 0 baris               |
| Laporan rekap kehadiran                                   | `employeeScopeWhere`                                                                               | 0 baris; tidak ada hari kehadiran hasil seed                                         |
| Laporan jumlah karyawan                                   | `employeeScopeWhere`                                                                               | 1 baris: 2026-01 ENG ACTIVE FULL_TIME headcount 1                                    |
| Laporan direktori karyawan                                | `employeeScopeWhere` ditambah kebijakan penyamaran baris manajer                                   | 1 baris: `STC-00008`; 10 kolom tersamarkan dicantumkan                               |
| Tinjauan tim, sasaran, dan tinjauan                       | Bawahan langsung di perusahaan siklus                                                              | 0 baris seed; tidak ada siklus terbit                                                |
| Halaman kesenjangan kompetensi                            | Diri sendiri ditambah `employeeScopeWhere` (bawahan langsung)                                      | 0 baris seed                                                                         |
| Halaman rencana pengembangan                              | Diri sendiri ditambah `employeeScopeWhere` (bawahan langsung)                                      | 0 baris seed; pemilih karyawan Rencana baru mencantumkan `STC-00007` dan `STC-00008` |
| Halaman karier                                            | Diri sendiri ditambah pemilih bawahan langsung; kesiapan per karyawan terpilih                     | Bawaan `STC-00007`; pemilih mencantumkan `STC-00008`                                 |
| Daftar slip gaji (`/payroll/payslips`)                    | Karyawan sendiri saja bila aktor tidak punya cakupan seluruh perusahaan                            | 0 baris seed; baris tim tidak pernah dikembalikan                                    |
| Detail / cetak slip gaji                                  | Karyawan sendiri atau cakupan seluruh perusahaan; selain itu `FORBIDDEN_SCOPE`                     | Id slip gaji bawahan langsung akan dialihkan `/403`; id sendiri diizinkan            |
| Profil saya / Kehadiran saya / Cuti saya / Slip gaji saya | Data karyawan sendiri                                                                              | Nilai `STC-00007` dan saldo cuti 2026 sendiri                                        |
| Notifikasi                                                | Id pengguna sendiri                                                                                | 0 baris seed                                                                         |
| Tampilan laporan tersimpan                                | Tampilan pribadi sendiri ditambah tampilan dibagikan; aplikasi mengevaluasi ulang cakupan penampil | 0 baris seed; dialog Buat hanya menawarkan Private                                   |

:::

## Grup penyamaran dan visibilitas Manajer {#mgr-masking-groups}

Penyamaran mengikuti grup kolom di `src/lib/identity/mask.ts`. Manajer yang bukan HR dan bukan subjek melihat kolom identitas dipersempit ke nama, ditambah kolom administratif dan penilaian; grup kontak, keluarga, statutori, dan bank disembunyikan. Pada data layanan mandiri manajer sendiri konteks diri membuka grup identitas, kontak, dan keluarga, sementara statutori dan bank tetap tersembunyi karena peran tidak memegang `hris.statutory.view`.

::: table {#tbl-manager-masking-matrix caption="Grup kolom dan visibilitas untuk Manajer"}

| Grup kolom                    | Kolom                                                                              | Bawahan langsung | Data sendiri         | Catatan                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------- | ---------------- | -------------------- | --------------------------------------------------------------------------------------------------- |
| Identitas                     | legalName, preferredName, dateOfBirth, gender, photoDocumentId                     | Hanya nama       | Terlihat             | Tanggal lahir, jenis kelamin, dan foto disamarkan pada bawahan langsung                             |
| Kontak                        | personalEmail, phone, address                                                      | Disamarkan       | Terlihat             | Memerlukan konteks HR atau diri sendiri                                                             |
| Keluarga, darurat, pendidikan | maritalStatus, dependents, emergencyContact, education                             | Disamarkan       | Terlihat             | Memerlukan konteks HR atau diri sendiri                                                             |
| Administratif                 | employeeCode, companyId, orgUnitId, positionId, status                             | Terlihat         | Terlihat             | Konteks manajer dan HR membuka kolom ini                                                            |
| Statutori                     | nik, npwp, bpjsKesehatanNo, bpjsTkNo                                               | Disamarkan       | Disamarkan           | Memerlukan `hris.statutory.view`                                                                    |
| Bank                          | bankName, bankAccountNumber, bankAccountHolder                                     | Disamarkan       | Disamarkan           | Memerlukan `hris.statutory.view`; nilai NIK dan rekening bank disamarkan menjadi null walau terbuka |
| Penggajian                    | baseSalary, salary, allowances, gross, deductions, net                             | Disamarkan       | Disamarkan di profil | Memerlukan `hris.salary.view`; baris slip gaji sendiri diatur terpisah oleh cakupan slip gaji       |
| Penilaian                     | scores, comments, overallRating, weightedScore, calibratedRating, calibrationNotes | Terlihat         | Terlihat             | Diizinkan oleh `hris.performance.cycle.read` atau token penilaian yang dipegang                     |

:::

## Kolom tersamarkan per permukaan {#mgr-masked-field-lists}

::: table {#tbl-manager-masked-lists caption="Daftar kolom tersamarkan yang tepat pada layar Manajer"}

| Permukaan                                     | Teks peringatan dan kolom tersembunyi                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profil bawahan langsung                       | **Beberapa kolom disamarkan untuk peran Anda: Tanggal lahir, Jenis kelamin, Dokumen foto, Email pribadi, Telepon, Alamat, Status pernikahan, Tanggungan, Kontak darurat, Pendidikan, NIK, NPWP, Nomor BPJS Kesehatan, Nomor BPJS Ketenagakerjaan, Nama bank, Nomor rekening, Nama pemilik rekening.** Nilai tampil `••••`.                                       |
| Profil saya (diri sendiri)                    | **Beberapa kolom disamarkan untuk peran Anda: NIK, NPWP, Nomor BPJS Kesehatan, Nomor BPJS Ketenagakerjaan, Nama bank, Nomor rekening, Nama pemilik rekening.** Kontak, alamat, kontak darurat, dan pendidikan terlihat serta dapat diubah.                                                                                                                       |
| Laporan direktori karyawan                    | **Beberapa field disamarkan untuk peran Anda** / **Nilai yang tidak dapat dibaca peran Anda dihilangkan: Bank Account Holder, Bank Account Number, Bank Name, Base Salary, Bpjs Kesehatan No, Bpjs Tk No, Nik, Npwp, Personal Email, Phone.** Employee Id, Employee Code, Legal Name, Preferred Name, Status, Org Unit, Position, dan Start Date tetap terlihat. |
| Slip gaji saya / Slip gaji / detail slip gaji | **Nominal disembunyikan untuk peran Anda.** atau **Nominal slip gaji disembunyikan untuk peran Anda.** bila baris tersamarkan; nilai tersamarkan tampil `••••`. Baris cakupan pribadi sendiri tidak disamarkan; baris tim tidak dikembalikan.                                                                                                                    |
| Tanpa penyamaran                              | Administrasi kehadiran, Kehadiran saya, saldo Cuti saya, Notifikasi, Pengaturan, kesiapan Karier, Tinjauan tim, dan Rencana pengembangan tidak menampilkan peringatan kolom tersamarkan pada keadaan seed.                                                                                                                                                       |

:::

## Pencarian dan filter laporan di bawah cakupan {#mgr-scope-search}

Kebijakan pencarian direktori berasal dari aturan grup yang sama: baris manajer dapat dicari pada kolom **administratif** (kode karyawan) dan **identitas** nama (nama legal dan panggilan); kolom kontak seperti email pribadi tidak dapat dicari oleh manajer. Di direktori langsung, mencari `Software` mengembalikan bawahan langsung; baris di luar cakupan tidak pernah dicari. Filter laporan diterapkan di atas cakupan: memberikan `employeeId` di luar cakupan ke laporan atau daftar sesuai cakupan mengembalikan `FORBIDDEN_SCOPE` atau hasil kosong, dan kunci filter tidak didukung mengembalikan `FILTER_NOT_ALLOWED`.

## Skenario batas cakupan {#mgr-scope-boundaries}

::: table {#tbl-manager-scope-boundaries caption="Skenario batas cakupan dan penyamaran untuk Manajer"}

| Skenario                                                          | Hasil yang diharapkan                                                                                             |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Buka `/people/<id STC-00008>`                                     | 200; profil dengan peringatan penyamaran dan nama, kode, organisasi, jabatan, serta garis pelaporan yang terlihat |
| Buka `/people/<id rekan>` atau `/people/<id sendiri STC-00007>`   | `/403` (`FORBIDDEN_SCOPE`); `DIRECT_REPORTS` mengecualikan bukan bawahan dan diri sendiri                         |
| Cari nama atau email rekan di direktori                           | Tidak ada baris; cakupan membatasi kueri, dan pencarian kontak tidak tersedia untuk baris manajer                 |
| Saring hari kehadiran dengan id karyawan dalam cakupan            | Diterima; mengembalikan 0 baris pada baseline seed                                                                |
| Saring hari kehadiran dengan id karyawan di luar cakupan          | `FORBIDDEN_SCOPE`; input filter harus karyawan dalam cakupan                                                      |
| Ajukan koreksi di `/attendance/corrections`                       | Membuat koreksi untuk `STC-00007` (sendiri); muncul di `/me/attendance/corrections`, bukan daftar tim             |
| Putuskan koreksi yang ditugaskan ke manajer lain atau tenant lain | `FORBIDDEN_SCOPE` atau `TENANT_SCOPE_VIOLATION` (403) pada halaman atau aksi keputusan                            |
| Buka slip gaji bawahan langsung berdasarkan id                    | `FORBIDDEN_SCOPE` → `/403`; slip gaji memerlukan karyawan sendiri atau cakupan seluruh perusahaan                 |
| Buka slip gaji sendiri berdasarkan id                             | Diizinkan bila baris ada; audit `PAYSLIP_ACCESSED` mencatat `own: true`                                           |
| Jalankan laporan `employee.directory` atau `leave.balances`       | Baris dibatasi ke `STC-00008`; kolom sensitif dihilangkan dengan peringatan penyamaran                            |
| Buka laporan penggajian, rekrutmen, identitas, atau audit         | Izin definisi tidak dipegang → `/403`                                                                             |
| Ajukan permintaan cuti untuk diri sendiri                         | `/me/leave/new` dialihkan `/403`; `hris.leave.request` tidak diberikan                                            |
| Setujui cuti, koreksi, atau rencana pengembangan sendiri          | `SELF_APPROVAL_FORBIDDEN` (403); definisi alur kerja menetapkan `allowSelfApproval: false`                        |
| Ubah profil karyawan sendiri di `/me/profile`                     | Diizinkan untuk kolom layanan mandiri daftar putih; kolom statutori dan bank tetap disamarkan                     |
| Ubah peran, cakupan, atau data karyawan sendiri dari layar admin  | Rute Administrasi tidak dapat dijangkau; token identitas tidak ada                                                |

:::

::: callout {type="warning" title="Penyamaran ada di sisi server"}
| Nilai tersamarkan dinolkan di lapisan kueri dengan `maskPersonFields` sebelum halaman dirender; menyembunyikan kolom di peramban bukan perlindungannya. Peringatan kolom tersamarkan bersifat informatif, sedangkan nilai sebenarnya tidak pernah mencapai muatan halaman untuk kolom tersembunyi. |

:::
