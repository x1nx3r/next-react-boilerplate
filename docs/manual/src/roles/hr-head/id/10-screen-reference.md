# Referensi layar dan field {#hr-head-screens}

Bab ini menjelaskan setiap layar, tab, dialog, dan field yang dijangkau akun Kepala HR, termasuk keadaan kosong, memuat, validasi, tersamar, dan galat. Token izin ditulis dalam `code`; matriks lengkap ada di [matriks izin](#hr-head-permission-matrix).

## Kerangka aplikasi dan navigasi {#hr-head-shell}

Setelah masuk, kerangka aplikasi memiliki tiga area tetap:

- **Sidebar** — grup yang difilter berdasarkan izin pengguna. Kepala HR melihat Home, People, Me, Work, Payroll, Performance, Reports, dan Administration; grup Hiring disembunyikan. Dalam mode ikon, label menjadi tooltip; di ponsel sidebar terbuka sebagai sheet.
- **Header** — tombol sidebar, breadcrumb, lonceng notifikasi dengan badge belum dibaca, pengalih bahasa (`EN` / `ID`), dan pengalih tema terang/gelap/sistem. Breadcrumb menampilkan segmen terpetakan untuk rute admin/pengaturan/notifikasi dan kembali ke label **Dashboard** pada rute tanpa segmen terpetakan.
- **Menu akun** — di bagian bawah sidebar. Menampilkan nama dan label peran, tautan ke `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`, serta **Sign out**. Pengaturan tidak berada di sidebar; diakses dari menu ini.

Setiap halaman memiliki satu `h1` di header halaman, diikuti deskripsi dan tombol aksi. Loading boundary menampilkan skeleton; galat rute menampilkan error boundary dengan **Try again** kecuali galat izin atau cakupan yang mengalihkan ke `/403`.

### Peta navigasi khusus peran {#hr-head-nav-map}

::: table {#hr-head-nav-map-table caption="Grup dan item sidebar yang terlihat oleh Kepala HR"}

| Grup           | Item terlihat (href)                                                                                                                                                                                              | Tersembunyi di grup ini                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Home           | Dashboard (`/dashboard`)                                                                                                                                                                                          | —                                                                                                                             |
| People         | Directory (`/people`), Organization (`/organization`), Attendance (`/attendance`)                                                                                                                                 | —                                                                                                                             |
| Me             | My profile (`/me/profile`), My attendance (`/me/attendance`), My leave (`/me/leave`), My payslips (`/me/payslips`)                                                                                                | —                                                                                                                             |
| Work           | Approvals (`/approvals`), Notifications (`/notifications`)                                                                                                                                                        | —                                                                                                                             |
| Payroll        | Payslips (`/payroll/payslips`)                                                                                                                                                                                    | Periods & runs, Adjustments (`hris.payroll.period.read` / `hris.payroll.run.read` / `hris.payroll.adjustment.read` tidak ada) |
| Performance    | Cycles (`/performance`), My performance (`/performance/my`), Team reviews (`/performance/team`), Competency (`/performance/competency`), Development (`/performance/development`), Career (`/performance/career`) | —                                                                                                                             |
| Reports        | Reports (`/reports`), Exports (`/exports`)                                                                                                                                                                        | —                                                                                                                             |
| Administration | Audit log (`/admin/audit`)                                                                                                                                                                                        | Users, Roles, Access scopes                                                                                                   |
| Hiring         | — (seluruh grup tersembunyi)                                                                                                                                                                                      | Vacancies, Pipeline, Candidates, Interviews, Offers                                                                           |

:::

### Dasbor {#hr-head-dashboard}

Halaman dasbor memiliki dua tampilan. Kepala HR tidak memiliki `hris.identity.user.read`, sehingga tampil **fallback pribadi**, bukan kartu statistik dan grafik tenant. Fallback berisi:

- **Header halaman** — judul _Dashboard_, deskripsi, dan tombol **Profile** ke `/settings/profile`.
- **Kartu profil** — inisial avatar, nama, email, badge peran, badge status akun, jabatan, dan nomor telepon (atau `—` bila kosong).
- **Kartu statistik** — Role, Status, dan Security (Enabled/Disabled untuk autentikasi dua faktor).
- **Tombol pintas** — Profile, Password, dan Security menuju halaman pengaturan terkait.

::: figure {#fig-hr-head-dashboard src="assets/id/desktop/dashboard.webp" alt="Dasbor Kepala HR menampilkan kartu profil pribadi, kartu peran/status/keamanan, dan tombol pengaturan dengan sidebar yang difilter" caption="Dasbor Kepala HR: fallback pribadi karena identity user read tidak diberikan"}
:::

::: figure {#fig-hr-head-dashboard-mobile src="assets/id/mobile/dashboard-annotated-mobile.annotated.webp" alt="Dasbor seluler dengan header navigasi terlipat dan kartu profil pribadi berlabel 1" caption="Dasbor seluler dengan kerangka terlipat dan ringkasan profil"}
:::

::: figure {#fig-hr-head-dashboard-annotated src="assets/id/desktop/dashboard-annotated-desktop.annotated.webp" alt="Dasbor desktop beranotasi dengan kotak 1 di sekitar sidebar dan kotak 2 di sekitar kartu profil dan statistik" caption="Dasbor beranotasi: 1 grup sidebar, 2 ringkasan peran dan akun"}
:::

## Modul People {#hr-head-people-screens}

### Direktori karyawan (`/people`) {#hr-head-people-directory}

Direktori menampilkan karyawan dalam cakupan `COMPANY`, 20 baris per halaman dengan paginasi kursor.

- **Header** — _Employee directory_, deskripsi, dan tombol **New employee** (tampil karena `hris.employee.create` diberikan).
- **Filter** — Search (`q`, kode/nama/email), dropdown Organization unit, dropdown Status (Preboarding, Probation, Active, Notice period, Terminated, Archived), serta **Apply** / **Clear**. Filter disimpan di URL dan tautan kursor.
- **Petunjuk tersamar** — tampil bila ada baris dengan field tersamar; sel tersamar menampilkan `••••`.
- **Peringatan kursor tidak valid** — _The page cursor was invalid. Showing the first page instead._ bila kursor tidak dapat didekode.
- **Kolom tabel** — Employee code, Legal name (tautan ke `/people/[id]`), Organization unit, Position, Status.
- **Footer** — jumlah baris, Previous, nomor halaman aktif, Next. Halaman kosong dengan kursor kembali ke halaman pertama.
- **Keadaan kosong** — _No employees found_ dengan tombol **New employee**.

::: figure {#fig-hr-head-people-directory src="assets/id/desktop/people-directory.webp" alt="Direktori karyawan dengan kontrol pencarian dan filter di atas tabel karyawan hasil seed" caption="Direktori karyawan dengan filter, tabel sadar-samar, dan paginasi"}
:::

::: figure {#fig-hr-head-people-directory-annotated src="assets/id/desktop/people-directory-annotated-desktop.annotated.webp" alt="Direktori karyawan beranotasi dengan kotak 1 di sekitar panel filter dan kotak 2 di sekitar tabel karyawan" caption="Direktori beranotasi: 1 filter, 2 baris karyawan"}
:::

### Karyawan baru (`/people/new`) {#hr-head-people-new}

Formulir membuat person, data karyawan, dan employment preboarding dalam satu langkah. Semua field berada di satu halaman dalam tiga kartu.

::: table {#hr-head-people-new-fields caption="Field formulir karyawan baru dan aturannya"}

| Bagian             | Field              | Aturan                                                   |
| ------------------ | ------------------ | -------------------------------------------------------- |
| Identitas          | Legal name         | Wajib, 1–200 karakter                                    |
| Identitas          | Preferred name     | Opsional, maks 120                                       |
| Identitas          | Personal email     | Opsional, format email valid                             |
| Identitas          | Phone              | Opsional, maks 40                                        |
| Identitas          | Tanggal lahir      | Opsional, tanggal valid (`YYYY-MM-DD`)                   |
| Identitas          | Gender             | Opsional: Male, Female, Other, Unspecified               |
| Statutory dan bank | NIK                | Opsional, tepat 16 digit                                 |
| Statutory dan bank | NPWP               | Opsional, 15–16 digit atau format `00.000.000.0-000.000` |
| Statutory dan bank | Nama bank          | Opsional, maks 120                                       |
| Statutory dan bank | Nomor rekening     | Opsional, hanya angka, maks 34                           |
| Statutory dan bank | Pemilik rekening   | Opsional, maks 160                                       |
| Employment         | Employment type    | Wajib, dari master `EMPLOYMENT_TYPE` aktif               |
| Employment         | Organization unit  | Wajib, dari opsi pohon organisasi                        |
| Employment         | Position           | Wajib, dari posisi aktif                                 |
| Employment         | Start date         | Wajib, tanggal valid                                     |
| Employment         | Probation end date | Opsional, tanggal valid                                  |

:::

Mengirim memanggil `createEmployeeAction` (`hris.employee.create`). Sukses menampilkan toast _Employee created._ dan keadaan sibuk _Creating..._; galat field diterjemahkan dari `validation.*`, sedangkan galat domain seperti `EMPLOYEE_DUPLICATE`, `EMPLOYEE_CODE_CONFLICT`, `INVALID_COMPANY`, `FORBIDDEN_SCOPE` tampil di alert formulir. Tombol **Back to directory** kembali ke `/people`.

### Profil karyawan (`/people/[id]`) {#hr-head-people-detail}

Halaman profil dibuka dari tautan nama di direktori atau langsung dengan ID karyawan. Header menampilkan legal name dan baris meta `{employeeCode} · {status}`. Aksi: **Back to directory** dan **Edit** (bila `hris.employee.update` diberikan). Banner field tersamar menampilkan daftar field yang disembunyikan.

Empat tab tersedia; tab aktif disimpan di `?tab=`:

1. **Profile** — kartu baca-saja:
   - Identity: Legal name, Preferred name, Date of birth, Gender, Photo document (Photo on file / No photo on file).
   - Contact and family: Personal email, Phone, Address, Marital status, Dependents, Emergency contact, Education.
   - Statutory: NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number.
   - Bank: Bank name, Bank account number, Bank account holder.
   - Employment: Employee code, Status, Organization unit, Position, Employment type, Start date, End date, Contract end date, Probation end date.
   - Tabel Reporting lines: Manager, Type (Primary/Secondary), From, To, Note; teks kosong _No reporting lines recorded._
2. **Timeline** — tabel peristiwa employment (lihat di bawah).
3. **Documents** — tabel dokumen dan dialog unggah (lihat di bawah).
4. **Onboarding** — progres, gerbang aktivasi, daftar tugas, dan aksi (lihat di bawah).

Dialog **Edit employee profile** hanya mengubah field person: Legal name (wajib), Preferred name, Personal email, Phone, Date of birth, Gender, Marital status, Address line/city/province/postal code, Emergency contact name/phone, Education school/level/year, NIK, NPWP, BPJS, Bank name/account/holder. Field yang dikendalikan employment (status, unit, position, tanggal) tidak dapat diedit di sini; gunakan peristiwa employment. Simpan memanggil `updateEmployeeProfileAction` (`hris.employee.update`), menampilkan _Profile updated._ bila sukses dan mempertahankan dialog saat galat validasi.

::: figure {#fig-hr-head-people-profile src="assets/id/desktop/people-profile.webp" alt="Tab profil karyawan dengan kartu identitas, kontak, statutori, bank, dan employment untuk karyawan hasil seed" caption="Tab profil karyawan dengan kartu baca-saja dan pengalih tab"}
:::

### Timeline employment (`/people/[id]?tab=timeline`) {#hr-head-people-timeline}

Timeline mendaftar peristiwa employment bertanggal efektif dengan kolom Effective date, Event, Reason, Status, Document, Actions.

- **Status** — Pending approval, Scheduled, Applied, Rejected, Cancelled.
- **Create event** (`hris.event.create`) — Event type, Effective date (wajib), Reason (wajib, maks 1000), dokumen opsional, serta field sesuai jenis: New position, New organization unit, Target company, Employment type, New manager, Contract end date, End date, Probation end date, New status. Jenis yang dapat dibuat: Promotion, Transfer, Manager change, Company change, Contract change, Status change, Probation confirmation, Resignation.
- **Aturan jenis** — Promotion butuh position; Transfer butuh organization unit; Manager change butuh manager; Company change butuh company, unit, position; Contract change butuh salah satu tanggal kontrak atau metadata; Status change butuh status baru; status Resignation harus Notice period atau Terminated. Promotion, Transfer, dan Company change mewajibkan dokumen pendukung. Tanggal efektif tidak boleh lebih dari 30 hari ke belakang.
- **Cancel event** — tersedia untuk status Pending approval atau Scheduled dengan alasan opsional. Peristiwa Applied, Rejected, Cancelled tidak dapat dibatalkan.

::: figure {#fig-hr-head-people-timeline src="assets/id/desktop/people-timeline.webp" alt="Tab timeline employment menampilkan aksi Create event dan tabel timeline kosong" caption="Tab timeline employment dengan aksi Create event dan keadaan kosong"}
:::

### Dokumen karyawan (`/people/[id]?tab=documents`) {#hr-head-people-documents}

Tab Documents menampilkan kolom Title, Type (badge Sensitive bila relevan), Current version, Uploaded, Size, Actions.

- **Upload document** (`hris.document.upload`) — File (wajib; PDF, PNG, JPEG, DOCX, XLSX), Document type (wajib), Title opsional. Galat: _Choose a file to upload._ dan _Choose a document type._
- **Download** — memakai alur unduhan bertanda tangan; gagal menampilkan _Could not prepare the download._
- **Keadaan kosong** — _No documents_ dengan panduan mengunggah kontrak, SK, atau sertifikat.

::: figure {#fig-hr-head-people-documents src="assets/id/desktop/people-documents.webp" alt="Tab dokumen karyawan dengan aksi unggah dan tabel dokumen kosong" caption="Tab dokumen karyawan dengan aksi Upload document"}
:::

### Onboarding (`/people/[id]?tab=onboarding`) {#hr-head-people-onboarding}

Tab onboarding memiliki dua kartu ringkasan dan tabel tugas:

- **Progress** — ringkasan selesai/total, persentase, progress bar, penghitung Completed, Waived, Open required.
- **Activation gate** — badge Disabled, Blocked, Clear, Not applicable dengan penjelasan. Blocked mencantumkan kode tugas wajib terbuka; Not applicable tampil bila employment bukan preboarding.
- **Generate tasks** (`hris.onboarding.manage`) — membuat tugas dari template onboarding aktif; toast _Generated {created} onboarding task(s)._
- **Tabel tugas** — Task (judul + kode), Status (Not started, Assigned, In progress, Completed, Waived), Due date, Owner (Assigned/Unassigned), Requirements (Required/Optional, Evidence required), Evidence (label dokumen atau alasan waiver), Actions.
- **Complete** — pemilih dokumen bukti; wajib bila tugas membutuhkan bukti. Mengirim `completeOnboardingTaskAction`.
- **Waive** (`hris.onboarding.waive`) — alasan waiver wajib. Mengirim `waiveOnboardingTaskAction`.
- **Keadaan kosong** — _No onboarding tasks_ dengan panduan membuat tugas.

::: figure {#fig-hr-head-people-onboarding src="assets/id/desktop/people-onboarding.webp" alt="Tab onboarding dengan kartu progres dan gerbang aktivasi di atas tabel tugas kosong dan tombol Generate tasks" caption="Tab onboarding dengan progres, gerbang aktivasi, dan Generate tasks"}
:::

### Tangkapan layar karyawan baru {#hr-head-people-new-figure}

::: figure {#fig-hr-head-people-new src="assets/id/desktop/people-new.webp" alt="Formulir karyawan baru dengan bagian identitas, statutori, dan employment" caption="Formulir karyawan baru dengan tiga kartu terkelompok"}
:::

## Modul Organisasi {#hr-head-organization-screens}

### Tab organisasi (`/organization`) {#hr-head-organization-tabs}

Header menampilkan **Organization** dan deskripsi _Manage the organization tree, positions and master data._ Tiga tab beralih dengan `?tab=tree` (bawaan), `?tab=positions`, dan `?tab=masters`. Kepala HR memiliki `hris.org.read`, `hris.position.read`, dan `hris.master.read`, sehingga ketiga tab terlihat.

#### Pohon organisasi {#hr-head-organization-tree}

- Pohon menampilkan unit organisasi dengan tipe (Division, Department, Team), kode, hierarki induk/anak, dan occupancy (`{count} employees`).
- **New unit** (`hris.org.manage`) membuka dialog: Company (wajib), Type (Division/Department/Team), Code (wajib, unik per perusahaan), Name (wajib), Parent unit (atau _No parent (root)_).
- Unit yang ada memiliki **Edit** dan **Archive**. Konfirmasi arsip menyatakan unit tetap di riwayat tetapi tersembunyi dari pemilihan aktif.
- Galat: `ORG_CYCLE_DETECTED`, `ORG_DEPTH_EXCEEDED`, `ORG_UNIT_CODE_CONFLICT`, `MASTER_IN_USE`, `NOT_FOUND`, `ASSIGNMENT_CONFLICT`, `VALIDATION_FAILED`.

::: figure {#fig-hr-head-organization-tree src="assets/id/desktop/organization-tree.webp" alt="Tab pohon organisasi menampilkan unit Engineering, Platform, dan Product hasil seed beserta occupancy" caption="Pohon organisasi dengan aksi New unit, edit, dan arsip"}
:::

#### Posisi {#hr-head-organization-positions}

- Aksi header **New position** (`hris.position.manage`).
- Kolom tabel: Title, Organization unit, Job family, Level, Grade, Status (Active/Inactive/Archived), Occupancy (`{count} assigned`), Actions.
- Field dialog posisi: Title (wajib, maks 200), Organization unit (opsional), Job family (opsional dari master aktif), Level (opsional), Grade (opsional), Status (Active/Inactive/Archived).
- Edit dan Archive tersedia per baris; posisi terarsip menyembunyikan aksi arsip. Keadaan kosong menawarkan **New position**.

::: figure {#fig-hr-head-organization-positions src="assets/id/desktop/organization-positions.webp" alt="Tab posisi menampilkan posisi hasil seed, klasifikasi, status, dan occupancy" caption="Tab posisi dengan klasifikasi, status, dan occupancy"}
:::

#### Data master {#hr-head-organization-masters}

- **Type filter** memilih Job family, Role category, Level, Grade, Employment type, atau Employment status.
- Dialog **New value** (`hris.master.manage`): Type (tetap sesuai filter saat membuat), Code (wajib, maks 64), Name (wajib, maks 200), Rank (bilangan bulat atau kosong), Description (maks 1000), Parent value (opsional), toggle Active.
- Kolom tabel: Code, Name, Rank, Parent, Description, Status (Active/Archived), Actions (Edit, Archive). Saat edit, Type dan Code tidak diubah; arsip diblokir bila nilai masih dipakai (`MASTER_IN_USE`).
- Keadaan kosong: _No master values for this type_.

::: figure {#fig-hr-head-organization-masters src="assets/id/desktop/organization-masters.webp" alt="Tab data master dengan filter tipe, aksi New value, dan tabel nilai master" caption="Tab data master dengan filter tipe dan nilai hasil seed"}
:::

## Modul Kehadiran {#hr-head-attendance-screens}

### Administrasi kehadiran (`/attendance`) {#hr-head-attendance-tabs}

Header memiliki _Attendance administration_ dan tiga tombol pintas: **Attendance days** (`/attendance/days`), **Correction requests** (`/attendance/corrections`), dan **Attendance exceptions** (`/attendance/exceptions`). Tiga tab memakai `?tab=sites` (bawaan), `?tab=shifts`, dan `?tab=schedules`.

#### Situs {#hr-head-attendance-sites}

- Kolom tabel: Name, Company, Address, Timezone, Geofence (`latitude, longitude · radius m` atau _No geofence_), Status (Active/Archived), Actions.
- Field **Create site** / **Edit work site** (`hris.attendance.site.manage`): Company (wajib), Name (wajib, maks 200), Address (maks 500), Timezone (wajib, IANA seperti `Asia/Jakarta`), Latitude (-90..90), Longitude (-180..180), Radius meter (bilangan bulat positif), toggle Active. Latitude dan longitude harus diisi berpasangan.
- Arsip tersedia untuk situs aktif; situs yang dipakai mengembalikan `SITE_IN_USE`. Keadaan kosong: _No work sites yet_.

::: figure {#fig-hr-head-attendance-sites src="assets/id/desktop/attendance-sites.webp" alt="Tab situs kehadiran menampilkan situs STC HQ hasil seed dengan timezone dan geofence" caption="Tab situs kehadiran dengan aksi dialog situs dan kolom geofence"}
:::

::: figure {#fig-hr-head-attendance-annotated src="assets/id/desktop/attendance-sites-annotated-desktop.annotated.webp" alt="Layar kehadiran beranotasi dengan kotak 1 di sekitar header dan kotak 2 di sekitar tabel situs" caption="Administrasi kehadiran beranotasi: 1 aksi header, 2 tabel situs"}
:::

#### Shift {#hr-head-attendance-shifts}

- Kolom tabel: Code, Name, Company (atau `—`), Time (`HH:MM–HH:MM`, dengan penanda _crosses midnight_), Break (menit), Late tolerance (menit), Status, Actions.
- Field **Create shift** / **Edit shift**: Code (wajib, maks 64), Name (wajib, maks 200), Company (opsional; _No company (tenant-wide)_), Start time dan End time (`HH:MM`), toggle Crosses midnight, Break minutes (>= 0 bilangan bulat), Late tolerance minutes (>= 0 bilangan bulat), toggle Active.
- Validasi: end time harus setelah start time kecuali Crosses midnight aktif; bila aktif, end harus sebelum start. Kode duplikat mengembalikan `SHIFT_CODE_CONFLICT`; shift terpakai mengembalikan `SHIFT_IN_USE`.

::: figure {#fig-hr-head-attendance-shifts src="assets/id/desktop/attendance-shifts.webp" alt="Tab shift menampilkan Day Shift dan Night Shift dengan jendela waktu, istirahat, dan toleransi" caption="Tab shift dengan Day Shift dan Night Shift melewati tengah malam"}
:::

#### Jadwal {#hr-head-attendance-schedules}

- Kolom tabel: Employee, Shift, From, To (`—` bila terbuka), Work days (label Senin–Minggu), Status, Actions.
- Field **Create work schedule** / **Edit work schedule**: Employee (wajib saat membuat), Shift (opsional; _No shift_), Effective from (wajib), Effective to (opsional, >= Effective from), Work days (minimal satu checkbox Senin–Minggu), toggle Active.
- Periode efektif yang tumpang tindih untuk karyawan yang sama mengembalikan `SCHEDULE_OVERLAP`. Keadaan kosong: _No schedules yet_.

::: figure {#fig-hr-head-attendance-schedules src="assets/id/desktop/attendance-schedules.webp" alt="Tab jadwal menampilkan jadwal karyawan hasil seed dengan Day Shift dan hari kerja Senin hingga Jumat" caption="Tab jadwal dengan periode efektif dan pilihan hari kerja"}
:::

### Hari kehadiran (`/attendance/days`) {#hr-head-attendance-days}

- **Kartu filter** — Employee ID, From date, To date, Status (Present, Late, Absent, Leave, Holiday, Exception, Pending), dengan tombol **Filter**. Formulir mengirim parameter GET.
- **Alert galat** — `Could not load attendance days: {code}` bila status tidak valid atau layanan menolak rentang.
- **Kolom tabel** — Employee, Work date, Clock in, Clock out, Worked (min), Late (min), Status. Waktu diformat dalam timezone karyawan (fallback timezone tenant).
- **Keadaan kosong** — _No attendance days found._
- Tombol **Correction requests** menuju `/attendance/corrections`.

::: figure {#fig-hr-head-attendance-days src="assets/id/desktop/attendance-days.webp" alt="Halaman hari kehadiran dengan filter karyawan, tanggal, dan status di atas tabel hasil kosong" caption="Filter hari kehadiran dan keadaan kosong hasil seed"}
:::

### Pengecualian kehadiran (`/attendance/exceptions`) {#hr-head-attendance-exceptions}

- **Aksi header** — **Back to attendance** dan **Correction requests**.
- **Filter** — Employee ID, Work date, Status (Open, Pending, Approved, Rejected, Cancelled).
- **Kolom tabel** — Employee, Work date, Type (Missing check-in / Missing check-out), Status, Detected at (format timezone perusahaan).
- **Keadaan** — tanggal/status tidak valid menampilkan alert validasi; keadaan kosong _No attendance exceptions found_ dengan bantuan bahwa pengecualian muncul saat job mendeteksi; galat cakupan/tenant mengalihkan ke `/403`.

::: figure {#fig-hr-head-attendance-exceptions src="assets/id/desktop/attendance-exceptions.webp" alt="Halaman pengecualian kehadiran dengan tiga filter dan panel keadaan kosong" caption="Filter pengecualian kehadiran dan keadaan kosong"}
:::

### Koreksi kehadiran (`/attendance/corrections`) {#hr-head-attendance-corrections}

Halaman ini menggabungkan formulir pengajuan koreksi inline (tersedia untuk karyawan terautentikasi dengan data karyawan) dan daftar tinjauan.

- **Formulir Request a correction** — Work date (wajib), Correction type (Missing check-in, Missing check-out, Wrong time), Proposed punch time (wajib `datetime-local`), Reason (wajib). Mengirim server action inline; sukses mengalihkan ke `?submitted=1` dan menampilkan _Correction request submitted._; input tidak valid mengalihkan dengan `?error=VALIDATION_FAILED`; galat domain dengan `?error=CODE`.
- **Tabel Correction requests** — Employee, Work date, Type, Status (Pending/Approved/Rejected/Returned/Cancelled), Reason, Actions. Bila `hris.attendance.correction.approve` diberikan, baris Pending menampilkan **Review** ke `/corrections/[correctionId]/decision`.
- Tombol **Bulk corrections** (`hris.attendance.correction.admin`) menuju `/corrections/bulk`.
- **Keadaan kosong** — _No correction requests found._

::: figure {#fig-hr-head-attendance-corrections src="assets/id/desktop/attendance-corrections.webp" alt="Halaman koreksi kehadiran dengan formulir pengajuan inline dan daftar pengajuan kosong" caption="Halaman koreksi kehadiran dengan formulir inline dan aksi Bulk corrections"}
:::

### Keputusan koreksi (`/corrections/[correctionId]/decision`) {#hr-head-correction-decision}

Memerlukan `hris.attendance.correction.approve`. Halaman memuat koreksi atau menampilkan tidak ditemukan bila tidak ada, dan mengalihkan ke `/403` untuk data di luar cakupan.

- **Correction details** — Employee, Work date, Type, Status, Proposed time, Requested by, Reason.
- **Formulir keputusan** — Comment (opsional; wajib untuk Reject atau Return) dan tiga tombol: **Approve**, **Reject** (gaya destruktif), **Return** (outline). Formulir memanggil server action `decide`; sukses mengalihkan dengan `?decided=1` dan menampilkan _Decision recorded._; galat izin ke `/403`; galat domain `?error=CODE`.
- Komentar divalidasi layanan (`COMMENT_REQUIRED`); persetujuan diri dan konflik status mengembalikan `SELF_APPROVAL_FORBIDDEN` dan `CONFLICT_STATE`.

::: callout {type="note" title="Kepala HR memiliki hak keputusan koreksi kehadiran"}
Kepala HR hasil seed memegang `hris.attendance.correction.approve` dan `hris.attendance.correction.admin` karena `HRIS-ROLE-003` memberikannya. Pemeriksaan langsung dengan sesi `hr.head@example.com` mengembalikan HTTP 200 untuk `/attendance/corrections` dan `/corrections/bulk`, sehingga baris koreksi tertunda menampilkan **Review** dan halaman keputusan dapat dijangkau. Pengguna yang satu-satunya peran adalah `LEAVE_HR_HEAD` (tidak di-seed) hanya memegang `hris.leave.approve` dan tidak memiliki kedua token koreksi tersebut.
:::

### Koreksi massal (`/corrections/bulk`) {#hr-head-corrections-bulk}

Memerlukan `hris.attendance.correction.admin`.

- **Field formulir** — Batch reason (wajib), Rows (textarea JSON, wajib, placeholder array `{employeeId, workDate, correctionType, proposedTime, reason?}`), checkbox Dry run only, tombol **Submit batch**.
- **Alert hasil** — dry run: _Dry run complete: {applied} valid, {failed} invalid._; run nyata: _Batch {batchId}: {applied} applied, {failed} failed._ Parameter kueri `applied`, `failed`, `dryRun`, `batchId` opsional; galat `?error=CODE`.
- **Batas** — maksimal 200 baris (`BATCH_LIMIT_EXCEEDED`); JSON tidak valid mengalihkan dengan `VALIDATION_FAILED`.
- **Back to corrections** kembali ke `/attendance/corrections`.

::: figure {#fig-hr-head-corrections-bulk src="assets/id/desktop/corrections-bulk.webp" alt="Halaman koreksi kehadiran massal dengan alasan, textarea baris JSON, dan checkbox dry-run" caption="Formulir koreksi massal dengan baris JSON dan opsi dry-run"}
:::

## Modul Me dan layanan mandiri {#hr-head-me-screens}

### Kehadiran saya (`/me/attendance`) {#hr-head-my-attendance}

- **Keadaan tanpa data karyawan** — _No employee record linked_ dengan bantuan menghubungi HR.
- **Kartu Today** — tanggal dan timezone hari ini, badge status (Present/Late/Absent/Leave/Holiday/Exception/Pending atau _Not punched_), empat bacaan (Check-in, Check-out, Worked, Late), dan formulir absen:
  - Pilihan Work mode: _At office (WFO)_ atau _Work from home (WFH)_ (WFH nonaktif bila konfigurasi mematikan).
  - Input Attendance photo saat `photo_required` aktif; JPEG/PNG dengan petunjuk kamera.
  - Latitude dan Longitude manual opsional saat WFO; kosongkan untuk memakai lokasi perangkat. Koordinat harus valid dan berpasangan.
  - Tombol **Check-in** / **Check-out** dengan keadaan sibuk; galat seperti `CAMERA_PERMISSION_REQUIRED`, `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`, `NO_OPEN_CHECK_IN`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED` diterjemahkan dari peta galat.
- **Attendance history** — hari terhitung terbaru dengan work date, badge status, clock-in, clock-out, worked minutes; keadaan kosong _No attendance records yet_.
- **Leave quota** — satu kartu per saldo cuti berisi Available, Entitlement, Used, Pending; tombol **Correction requests** (`/me/attendance/corrections`) dan **My leave** (`/me/leave`). Keadaan kosong _No leave balances available._

::: figure {#fig-hr-head-my-attendance src="assets/id/desktop/my-attendance.webp" alt="Halaman kehadiran saya dengan kartu absen hari ini, riwayat kehadiran, dan bagian kuota cuti" caption="Kehadiran saya dengan kartu absen, riwayat, dan kartu kuota cuti"}
:::

### Koreksi saya (`/me/attendance/corrections`) {#hr-head-my-corrections}

- **Header** — judul _Attendance corrections_, deskripsi, dan **Back to my attendance**.
- **Formulir** — Work date, Correction type, Proposed punch time, Reason, dan **Submit correction**; sukses menampilkan _Correction request submitted._
- **Tabel My correction requests** — Work date, Type, Status, Reason; keadaan kosong _No correction requests yet._
- **Keadaan tanpa data karyawan** — menyembunyikan formulir dan menjelaskan akun belum terhubung.

::: callout {type="note" title="Tidak ada tangkapan layar untuk rute yang dilewati cakupan"}
`/me/attendance/corrections` dapat dijangkau langsung (HTTP 200) untuk `hr.head@example.com`, tetapi `coverage.mjs` melewatkannya dari 36 halaman terjangkau karena halaman ini tidak memiliki token izin dan tidak punya entri navigasi. Manifes `screenshots.json` karena itu hanya memuat rute yang terdaftar di cakupan dan layar ini didokumentasikan secara tekstual, bukan ditangkap.
:::

### Cuti saya (`/me/leave`) {#hr-head-my-leave}

Memerlukan `hris.leave.read`. Kepala HR tidak memiliki `hris.leave.request`, sehingga tombol **Request leave** tidak ditampilkan dan `/me/leave/new` mengalihkan ke `/403`.

- **Leave balances** — kartu per jenis cuti dan periode: Available, Entitlement, Used, Pending, plus Carried forward dan Expiring bila > 0; keadaan kosong _No leave balances available._
- **My leave requests** — daftar dengan jenis cuti, badge status (Draft, Submitted, In review, Approved, Rejected, Returned, Completed, Cancelled), rentang tanggal, jumlah hari, dan alasan.
- **Cancel request** — tampil karena `hris.leave.override` diberikan (dan pengajuan bukan Cancelled/Rejected). Dialog konfirmasi mewajibkan alasan bila berstatus Approved atau Completed, dengan tombol **Cancel leave** dan **Keep request**. Sukses menampilkan _Leave request cancelled._ Keadaan kosong _No leave requests yet_.
- **Keadaan tanpa data karyawan** — bila akun belum terhubung ke data karyawan.

::: figure {#fig-hr-head-my-leave src="assets/id/desktop/my-leave.webp" alt="Halaman cuti saya menampilkan kartu saldo cuti untuk jenis cuti hasil seed dan daftar pengajuan kosong" caption="Saldo cuti saya untuk Annual, Sick, dan Unpaid"}
:::

### Profil saya (`/me/profile`) {#hr-head-my-profile}

Memerlukan `hris.self.read`. Ringkasan baca-saja menampilkan Legal name, Employee code, Status, Organization unit, Position, Employment type, Gender, Start date, End date. Bila `hris.self.update` diberikan, kartu edit hanya menampilkan field yang diaktifkan konfigurasi `EMPLOYMENT.self_service_fields` tenant; field yang didukung: phone, personal email, preferred name, marital status, address (line, city, province, postal code), emergency contact (name, phone), education (school, level, year). Photo document ditampilkan baca-saja. Bila tidak ada field yang dapat diedit, kartu menampilkan _No self-service fields are editable for your account right now._ Pemberitahuan baca-saja tampil bila `hris.self.update` tidak ada. Galat validasi diterjemahkan per field dan tombol simpan menampilkan _Saving..._.

::: figure {#fig-hr-head-my-profile src="assets/id/desktop/my-profile.webp" alt="Halaman profil saya dengan ringkasan identitas dan kartu field layanan mandiri" caption="Ringkasan profil saya dan kartu edit layanan mandiri"}
:::

### Slip gaji saya (`/me/payslips`) {#hr-head-my-payslips}

Memerlukan `hris.payroll.payslip.read` dan `hris.self.read`. Halaman menyelesaikan karyawan tertaut dan menampilkan slip gajinya dengan kolom Payslip, Period, Status, Gross, Net, Actions (View/Print). Kolom Company disembunyikan untuk daftar mandiri. Teks kosong: _Your payslips will appear here after payroll is finalized._ Nominal disamarkan bila tampilan gaji dibatasi (Kepala HR memiliki `hris.salary.view`, tetapi komponen tetap menghormati `maskedFields`). Data seed belum memiliki slip gaji, jadi keadaan awal kosong.

::: figure {#fig-hr-head-my-payslips src="assets/id/desktop/my-payslips.webp" alt="Halaman slip gaji saya dengan keadaan kosong yang menjelaskan slip muncul setelah payroll difinalisasi" caption="Keadaan kosong slip gaji saya pada data demo hasil seed"}
:::

## Modul Work: persetujuan dan notifikasi {#hr-head-work-screens}

### Daftar persetujuan (`/approvals`) {#hr-head-approvals}

Halaman memerlukan salah satu dari `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, atau `hris.payroll.run.approve`. Kepala HR memiliki tiga yang pertama.

- **Filter** — **Pending** (`?status=PENDING`, bawaan) dan **Completed** (`?status=COMPLETED`). Status tidak valid mengembalikan `VALIDATION_FAILED`.
- **Kartu tugas** — jenis workflow (Leave request / Attendance correction), due date, badge status workflow, dan detail pengajuan: jenis cuti, tanggal, hari, status cuti, alasan; atau work date, correction type, proposed time, status, reason. Detail entitas tidak tersedia menampilkan _Linked request details are not available to your role._ Footer menampilkan waktu dibuat dan tombol **Review** ke `/approvals/[id]`.
- **Keadaan kosong** — _No approvals to review_ dengan bantuan bahwa tugas muncul saat pengajuan membutuhkan keputusan. Data seed tidak memiliki workflow instance, jadi ini keadaan awal.
- Halaman memfilter feed tugas ke jenis cuti dan koreksi kehadiran meskipun izin persetujuan rencana pengembangan dan payroll ikut membuat navigasi terlihat.
- **Khusus Kepala HR** — Kepala HR memegang `hris.leave.approve`, `hris.attendance.correction.approve`, dan `hris.developmentplan.approve` (bukan `hris.payroll.run.approve`). Peran tenant `LEAVE_HR_HEAD` membuat Kepala HR menjadi kandidat hasil seed untuk tingkat cuti `HR_HEAD` bila dikonfigurasi; peran itu tidak menambah token ke-56. Delegasi aktif kepada Kepala HR menambahkan tugas pemberi delegasi ke daftar ini (`listMyApprovals` menyertakan ID pengguna pemberi delegasi; delegasi dicatat pada action persetujuan melalui `delegatedFromUserId`).

::: figure {#fig-hr-head-approvals src="assets/id/desktop/approvals.webp" alt="Halaman persetujuan dengan tombol filter Pending dan Completed serta panel persetujuan kosong" caption="Pusat persetujuan filter pending pada keadaan demo hasil seed"}
:::

### Detail persetujuan (`/approvals/[id]`) {#hr-head-approval-detail}

- **Kartu Workflow** — Status, Current step (Manager/HRD/HR Head atau kunci mentah), Requested by, Started at, Completed at, Cancelled at.
- **Request details** — field cuti (employee, leave type, dates, days, status, requested by, reason) atau field koreksi (employee, work date, correction type, proposed time, status, requested by, reason); bila tidak ada: _Linked request details are not available to your role._
- **Formulir keputusan** — hanya tampil bila workflow `IN_REVIEW`, pengguna memiliki tugas pending, dan izin persetujuan yang cocok. Field: Comment (wajib untuk Reject/Return) dan tombol **Approve**, **Reject**, **Return**. Bila workflow dalam review tetapi tidak ada tugas untuk aktor, halaman menampilkan _No pending task is assigned to you for this request._
- **Timeline** — Approval tasks (step, status tugas, assignee userId, due date) dan Decision history (action, actor userId, timestamp, comment); teks kosong _No workflow activity yet._
- **Visibilitas dan delegasi Kepala HR** — karena Kepala HR memegang `hris.workflow.config` dan `hris.audit.read`, `getWorkflowInstance` mengizinkan pembacaan instans alur kerja mana pun di tenant berdasarkan ID; formulir keputusan tetap muncul hanya bila Kepala HR memegang tugas tertunda pada instans tersebut (langsung atau lewat delegasi aktif) dan token yang sesuai. Langkah saat ini `hr_head` berlabel **HR Head**; keputusan terdelegasi menyimpan pemberi delegasi di metadata action.

### Notifikasi (`/notifications`) {#hr-head-notifications}

- **Aksi header** — filter **All** / **Unread only** dan **Mark all read** (nonaktif bila jumlah belum dibaca 0).
- **Daftar notifikasi** — tiap item menampilkan judul (atau _Notification_), badge Unread/Read, isi (atau _No message content._), waktu, dan **Mark read** untuk item belum dibaca. Item belum dibaca mendapat garis kiri dan latar redup.
- **Paginasi** — 20 per halaman dengan Previous/Next dan riwayat kursor.
- **Keadaan kosong** — _No notifications_ dengan **Back to dashboard**, atau _No unread notifications_ dengan **Show all notifications**.
- **Aksi** — `markNotificationReadAction` dan `markAllNotificationsReadAction` (terautentikasi, hanya notifikasi sendiri). Konflik mengembalikan `conflictState` (_This notification is no longer unread._).

::: figure {#fig-hr-head-notifications src="assets/id/desktop/notifications.webp" alt="Halaman notifikasi dengan filter All dan Unread only, tombol Mark all read nonaktif, dan keadaan kosong" caption="Halaman notifikasi pada keadaan demo hasil seed"}
:::

## Modul Payroll {#hr-head-payroll-screens}

### Daftar slip gaji (`/payroll/payslips`) {#hr-head-payroll-payslips}

Memerlukan `hris.payroll.payslip.read`. Kepala HR dapat mendaftar slip gaji dalam cakupan dengan kolom Payslip, Employee, Period, Company, Status, Gross, Net, Actions (View/Print). Nominal disamarkan bila `maskedFields` menyertakannya. Keadaan kosong: _No payslips yet_ dengan bantuan _Payslips are generated when a payroll run is finalized._ Data demo hasil seed belum memiliki run final atau slip gaji, sehingga daftar kosong sampai run payroll difinalisasi oleh peran payroll.

::: figure {#fig-hr-head-payroll-payslips src="assets/id/desktop/payroll-payslips.webp" alt="Halaman slip gaji payroll dengan keadaan kosong yang menjelaskan slip dihasilkan saat run difinalisasi" caption="Daftar slip gaji payroll pada keadaan demo hasil seed"}
:::

### Detail slip gaji (`/payroll/payslips/[id]`) {#hr-head-payslip-detail}

- **Header** — _Payslip {number atau id}_, deskripsi `{employee} · {period}`, aksi **Back to payslips**, **Printable view** (`/payslips/[id]`), dan **Download document** (bila dokumen tertaut, slip tidak disamarkan, dan `hris.document.read` ada).
- **Kartu ringkasan** — Employee, Period, Payslip number, Status, Gross, Net, Issued at, Paid at. Nominal menampilkan `••••` dan pemberitahuan tersamar bila disamarkan.
- **Kartu Deductions** — baris Component dan Amount; _No deductions recorded._ bila kosong; pemberitahuan tersamar bila disembunyikan. `notFound` untuk slip yang tidak ada; galat cakupan/tenant ke `/403`.

### Slip gaji cetak (`/payslips/[id]`) {#hr-head-payslip-print}

Halaman cetak mandiri dengan nama perusahaan, periode, nomor slip, karyawan, status, gross, baris potongan (atau baris tersamar), net, dan catatan hasil generate. Aksi header **Back to payslip** dan **Print** (disembunyikan saat mencetak). Aturan izin dan penyamaran sama dengan halaman detail.

## Modul Kinerja {#hr-head-performance-screens}

Semua halaman kinerja dapat dijangkau Kepala HR karena peran memiliki `hris.performance.cycle.read` ditambah izin manajemen, kalibrasi, penilaian, sasaran, kompetensi, rencana pengembangan, dan jalur karier. Data seed belum memiliki siklus, kerangka, rencana, atau jalur, sehingga layar awal berupa keadaan kosong.

### Siklus kinerja (`/performance`) {#hr-head-performance-cycles}

- **Aksi header** — **New cycle** (`hris.performance.cycle.manage`).
- **Filter status** — All statuses, Draft, Published, In progress, Calibration, Finalized, Closed.
- **Kolom tabel** — Cycle (tautan ke detail), Company, Period, Frequency (Live/Weekly/Monthly/Quarterly/Semester/Annual), Scale, Calibration (Enabled/Disabled), Status, Actions (View cycle, Edit/Publish untuk Draft, Close untuk In progress atau Calibration).
- **Dialog siklus** — Cycle name, Company, Period start, Period end, Frequency, Rating scale, KPI weight (%), Competency weight (%), indikator total bobot (harus 100), Enable 360 peer reviews, Enable calibration. Draft hanya dapat diedit; publish mengambil snapshot peserta dan mengirim notifikasi; close memerlukan waiver review tertunda.
- **Dialog close** — daftar review tertunda dengan checkbox **Waive {name} ({type})** dan alasan waiver opsional; _All reviews are resolved._ bila tidak ada.
- **Keadaan kosong** — _No performance cycles yet_ dengan **New cycle**.

::: figure {#fig-hr-head-performance-cycles src="assets/id/desktop/performance-cycles.webp" alt="Halaman siklus kinerja dengan filter status dan panel siklus kosong dengan aksi New cycle" caption="Halaman siklus kinerja pada keadaan demo hasil seed"}
:::

### Detail siklus (`/performance/cycles/[id]`) {#hr-head-performance-cycle-detail}

- **Header** — nama siklus, deskripsi periode, **All cycles**, Edit/Publish opsional untuk Draft, **Close cycle** untuk In progress/Calibration.
- **Konfigurasi siklus** — Status, Frequency, Rating scale, jumlah Participants, KPI weight, Competency weight, 360 enabled, Calibration enabled, nama perusahaan.
- **Review progress** — jumlah Total, Draft, Submitted, In review, Calibrated, Final.
- **Rating distribution** — band Outstanding, Exceeds expectations, Meets expectations, Needs improvement, Unsatisfactory dengan bar jumlah.
- **Participants** — Employee, Position, Employment status; keadaan kosong bila tidak ada.
- **Tabel kalibrasi** — Employee, Type, Status, Scores ({count} criteria atau tersamar), Weighted score, Overall rating, Calibrated rating, Calibration notes; aksi **Aggregate** (Submitted/In review) dan **Calibrate** (bila kalibrasi aktif dan status Submitted/In review/Calibrated). Dialog kalibrasi mewajibkan rating antara 1 dan skala.
- **Goals** — Employee, Goal title, Weight, Target value, Goal status, Versions.

### Kinerja saya (`/performance/my`) {#hr-head-performance-my}

- **Pemilih siklus** — siklus terpublikasi (nama + periode); bawaan siklus aktif terbaru; `cycleId` tidak dikenal mengalihkan ke `/403`.
- **Tab** — Goals, Self assessment, Peer reviews, Result. Keempat tab tersedia karena izin self, peer, dan cycle-read diberikan.
- **Goals** — tabel judul sasaran, bobot, target, status sasaran, dan riwayat versi (`effectiveFrom: targetValue (reason)`).
- **Self assessment** — daftar kriteria sasaran dengan dialog skor saat jendela terbuka; catatan terkunci setelah dikirim; komentar.
- **Peer reviews** — daftar penugasan peer, kirim skor saat jendela terbuka, umpan balik anonim; keadaan kosong bila tidak ada.
- **Result** — rating final/kalibrasi/agregat, band, status self/manager, jumlah peer; _Result not available yet_ sampai agregasi; skor manajer disamarkan dengan catatan agregat saja.
- **Keadaan tanpa siklus/karyawan** — panel kosong eksplisit dengan panduan dasbor/HR.

::: figure {#fig-hr-head-performance-my src="assets/id/desktop/performance-my.webp" alt="Halaman kinerja saya menampilkan keadaan kosong tanpa siklus terpublikasi" caption="Kinerja saya pada keadaan demo hasil seed tanpa siklus terpublikasi"}
:::

### Tinjauan tim (`/performance/team`) {#hr-head-performance-team}

- **Pemilih siklus** dan aksi **Set goals** saat siklus Published atau In progress (`hris.performance.goal.manage`).
- **Tabel Team reports** — Employee, Goals (`{count} goals · {total}%`), status Self assessment, status Manager assessment, badge Peers, Actions: **Set goals** bila belum ada sasaran dan siklus dapat diedit; **Assess** bila jendela penilaian terbuka, sasaran ada, dan review manajer belum ada atau Draft; **Assign peers** bila 360 aktif dan siklus Published/In progress.
- **Dialog Set goals** — Goal title, Goal description, Weight (%), Target value, Unit, Measurement method, definisi perilaku per skor; bobot total 100; minimal satu sasaran; tambah/hapus sasaran.
- **Dialog Change goal target** — menambah versi: Effective from, Reason, target value; versi sebelumnya dipertahankan.
- **Dialog Assign peer reviewers** — pilih reviewer untuk karyawan; anonim secara bawaan; butuh izin cycle-manager atau manager-assessment.
- **Keadaan kosong** — _No team members in scope_ atau _No published cycles_.

::: figure {#fig-hr-head-performance-team src="assets/id/desktop/performance-team.webp" alt="Halaman tinjauan tim dengan pemilih siklus dan keadaan kosong tanpa siklus terpublikasi" caption="Tinjauan tim pada keadaan demo hasil seed"}
:::

### Kompetensi (`/performance/competency`) {#hr-head-performance-competency}

Halaman memakai tab pertama yang dapat dilihat peran; Kepala HR dapat melihat ketiga tab via `?tab=gaps`, `?tab=frameworks`, `?tab=mappings`.

- **Gap results** — tabel Employee, Competency (`code — name`), Expected, Current, Gap (atau badge Incomplete bila null), Status (Open/Acknowledged/Resolved), Computed; dialog **Compute gaps** memilih Cycle (Any cycle), Employee (All in scope), Position (All positions), lalu menjalankan `computeGapsAction`.
- **Frameworks** — kartu per kerangka dengan nama, badge status (Active/Inactive/Archived), **Edit framework**, **Add competency**, dan tabel Code, Name, Category, Levels (jumlah), Description, Edit. Dialog **New competency framework** berisi Name, Status, dan toggle **Clone SHINE template**. Dialog **Add competency** berisi Framework, Code, Name, Category, Description, dan placeholder JSON Levels.
- **Mappings** — tabel Position, Framework, Competency, Expected level, Required (Required/Optional); dialog **New competency mapping** memilih Position, Framework, Competency, Expected level, toggle Required; mapping opsional bersifat informasional.

::: figure {#fig-hr-head-performance-competency src="assets/id/desktop/performance-competency-gaps.webp" alt="Halaman kompetensi tab gap results dengan aksi Compute gaps dan keadaan kosong" caption="Tab hasil celah kompetensi pada keadaan demo hasil seed"}
:::

::: figure {#fig-hr-head-performance-frameworks src="assets/id/desktop/performance-competency-frameworks.webp" alt="Tab kerangka kompetensi dengan aksi New framework dan panel kerangka kosong" caption="Tab kerangka kompetensi"}
:::

::: figure {#fig-hr-head-performance-mappings src="assets/id/desktop/performance-competency-mappings.webp" alt="Tab pemetaan kompetensi dengan aksi New mapping dan tabel pemetaan kosong" caption="Tab pemetaan kompetensi"}
:::

### Rencana pengembangan (`/performance/development`) {#hr-head-performance-development}

- **Aksi header** — **New plan** (`hris.developmentplan.manage`).
- **Kolom tabel** — Employee, badge Status (Draft/Active/Completed/Closed) plus badge Pending approval bila draft memiliki workflow instance, Items (action · type · target date), Cycle (atau `—`), Actions.
- **Dialog rencana** — Employee, Cycle (opsional; _No cycle_), daftar item: Action, Type, Target date (minimal satu item harus punya target date), Success measure, Competency (opsional; _No competency_); tambah/hapus item. Buat, edit draft, kirim persetujuan (`submitDevelopmentPlanAction`, memulai workflow), dan tutup (`closeDevelopmentPlanAction`) dengan evaluation note.
- **Keadaan** — kirim hanya pada Draft; tutup hanya Active atau Completed; keadaan kosong _No development plans yet_.

::: figure {#fig-hr-head-performance-development src="assets/id/desktop/performance-development.webp" alt="Halaman rencana pengembangan dengan aksi New plan dan tabel rencana kosong" caption="Halaman rencana pengembangan pada keadaan demo hasil seed"}
:::

### Karier (`/performance/career`) {#hr-head-performance-career}

- **Aksi header** — **New career path** (`hris.careerpath.manage`).
- **Pemilih karyawan** — tombol karyawan; pilihan disimpan di `?employeeId=`.
- **Kartu promotion readiness** — badge Ready/Not ready/Insufficient data, catatan deskriptif (_tidak pernah memicu promosi_), Position, Performance rating (dengan sumber), Tenure (years) atau _Insufficient data_, Open development plans, chip kriteria kesiapan, daftar kriteria gagal, daftar data hilang, dan tabel competency gaps (Competency, Expected, Current, Gap/Incomplete, Status).
- **Tabel Career paths** — From position, Job family, Next roles (position + notes), Criteria, Active (Active/Inactive), Edit. Dialog **Career path** berisi From position, Job family, baris next-role (Role, Notes; tambah/hapus), kriteria kesiapan (minPerformanceRating, maxCompetencyGap, minTenureYears, maxOpenDevelopmentPlans), toggle Active.

::: figure {#fig-hr-head-performance-career src="assets/id/desktop/performance-career.webp" alt="Halaman karier menampilkan pemilih karyawan, kartu kesiapan promosi, dan tabel jalur karier kosong" caption="Halaman karier dengan kesiapan promosi dan jalur karier"}
:::

## Laporan dan ekspor {#hr-head-reports-screens}

### Katalog laporan (`/reports`) {#hr-head-reports}

Memerlukan `hris.report.view`. Katalog mengelompokkan laporan yang dapat diakses per modul (People, Attendance & leave, Payroll, Hiring, Performance, Identity, Audit). Tiap kartu menampilkan judul laporan, kunci laporan, jumlah filter, dan **Open report**.

Kepala HR dapat melihat laporan: `employee.directory`, `employee.headcount`, `attendance.recap`, `leave.balances`, `leave.recap`, `performance.rating_distribution`, `performance.competency_gap`, `identity.access_review` (via `hris.audit.read`), dan `audit.events`. `payroll.summary`, `payroll.variance`, `hiring.pipeline`, dan `hiring.candidates` tidak ada di katalog karena izin tampilnya tidak diberikan; membuka URL langsung mengalihkan ke `/403`.

::: figure {#fig-hr-head-reports src="assets/id/desktop/reports.webp" alt="Katalog laporan dikelompokkan per modul dengan kartu laporan dan tombol Open report" caption="Katalog laporan dengan laporan yang terlihat oleh Kepala HR"}
:::

### Detail laporan (`/reports/[key]`) {#hr-head-report-detail}

- **Aksi header** — **Back to reports**, **Save view** (bila hasil ada), **Export** (nonaktif dengan alasan bila filter tidak valid, izin ekspor tidak ada, atau laporan sensitif dan `hris.export` tidak ada).
- **Kartu filter** — hanya filter yang dideklarasikan laporan yang dikirim; filter tidak valid/tidak diizinkan/rentang terlalu besar menampilkan alert galat dengan kode terjemahan (`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE`).
- **Ringkasan hasil** — jumlah baris, `As of {time}`, badge tampilan tersimpan yang diterapkan dengan **Clear view**, banner field tersamar bila kolom disembunyikan.
- **Kartu Saved views** — daftar dengan badge visibilitas (Private, Shared, Shared by another user), badge Applied, waktu pembaruan, **Apply**, **Edit**, **Delete** untuk pemilik; dialog buat/edit berisi View name dan Visibility (Private/Shared; berbagi memerlukan `hris.report.catalog.manage`); konfirmasi hapus memerlukan nama view. Aksi: `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`.
- **Tabel hasil** — kolom sesuai laporan, sel tersamar, dan keadaan kosong _No rows match these filters_ dengan tombol hapus filter.
- **Dialog ekspor** — Report (tetap bila dibuka dari laporan), Format (CSV/HTML), **Request export**; toast _Export requested. Track progress in Exports._; galat seperti `RANGE_TOO_LARGE`, `FILTER_NOT_ALLOWED`, `EXPORT_FORMAT_UNSUPPORTED`, `IDEMPOTENCY_CONFLICT` tampil di dialog.

::: figure {#fig-hr-head-report-employee-directory src="assets/id/desktop/report-employee-directory.webp" alt="Halaman laporan direktori karyawan dengan filter, bagian tampilan tersimpan, dan baris karyawan hasil seed" caption="Laporan direktori karyawan dengan filter, tampilan tersimpan, dan tabel hasil"}
:::

::: figure {#fig-hr-head-report-leave-balances src="assets/id/desktop/report-leave-balances.webp" alt="Halaman laporan saldo cuti dengan filter dan baris saldo cuti hasil seed" caption="Laporan saldo cuti dengan baris saldo hasil seed"}
:::

### Ekspor (`/exports`) {#hr-head-exports}

Memerlukan `hris.report.view` dan salah satu `hris.report.export` atau `hris.audit.read`; Kepala HR memiliki keduanya.

- **Aksi header** — **Back to reports** dan **Request export** (nonaktif dengan alasan _You need permission to request exports._ atau _No reports are available for export._).
- **Dialog Request export** — pemilih laporan, Format CSV/HTML, kirim; hanya laporan yang dapat dilihat dan diekspor aktor (termasuk laporan sensitif bila `hris.export` ada) yang ditawarkan.
- **Tabel jobs** — Report (judul + kunci), Format, Status (Queued/Running/Ready/Failed/Expired), Rows, Requested, Expires, Actions (Download). Download nonaktif dengan _The export artifact is not ready yet._ atau _This export artifact has expired._; aksi token `createExportDownloadTokenAction` menerbitkan URL bertanda tangan.
- **Paginasi** — job lebih baru/lama dengan riwayat kursor (50 per halaman); keadaan kosong _No export jobs yet_ dengan **Browse reports**.

::: figure {#fig-hr-head-exports src="assets/id/desktop/exports.webp" alt="Halaman ekspor dengan aksi Request export dan keadaan job ekspor kosong" caption="Halaman ekspor pada keadaan demo hasil seed"}
:::

## Administrasi dan audit {#hr-head-audit-screens}

### Log audit (`/admin/audit`) {#hr-head-audit}

Memerlukan `hris.audit.read`. Halaman hanya baca dengan catatan eksplisit: _Audit records are append-only and cannot be edited or deleted._

- **Filter** — dropdown Actor (hanya terisi bila `hris.identity.user.read` ada; Kepala HR melihat input aktor yang tersedia di komponen filter), Action, Entity type, Entity ID, From, To, dengan **Apply filters** dan **Clear**.
- **Kolom tabel** — Occurred, Actor (nama · email atau ID), Action, Entity (`type` + id), Details (expand/collapse menampilkan Before, After, Reason, Request ID, IP address, Sensitive Yes/No; _No snapshot_ bila kosong).
- **Paginasi** — 50 per halaman dengan riwayat kursor; kursor tidak valid menampilkan alert _The pagination cursor expired; showing the first page._
- **Keadaan kosong** — _No audit events match these filters._ dengan bantuan menyesuaikan/menghapus filter.

::: figure {#fig-hr-head-audit src="assets/id/desktop/audit.webp" alt="Halaman log audit dengan catatan hanya baca, filter, dan tabel audit kosong" caption="Log audit dengan catatan hanya baca dan filter"}
:::

## Pengaturan {#hr-head-settings-screens}

Halaman pengaturan memakai tata letak dua kolom dengan nav Settings vertikal (Profile, Password, Appearance, Security) dan dapat dijangkau dari menu akun atau langsung `/settings/*`. `/settings` mengalihkan ke `/settings/profile`.

### Pengaturan profil (`/settings/profile`) {#hr-head-settings-profile}

Field formulir: Name (wajib, 2–120), Email (wajib, email valid; petunjuk perubahan email mungkin perlu verifikasi), Phone, Job title. **Save profile** menampilkan keadaan sibuk dan toast _Profile updated._ Galat tingkat formulir mengikuti kunci galat server (misalnya `EMAIL_IN_USE`). Ini adalah profil akun, terpisah dari profil karyawan (`/me/profile`).

::: figure {#fig-hr-head-settings-profile src="assets/id/desktop/settings-profile.webp" alt="Halaman pengaturan profil dengan field nama, email, telepon, jabatan, dan tombol Save profile" caption="Pengaturan profil akun"}
:::

### Pengaturan kata sandi (`/settings/password`) {#hr-head-settings-password}

Field: Current password (wajib), New password (8–128 karakter), Confirm new password (harus cocok). **Update password** memanggil change-password Better Auth dengan pencabutan sesi lain; toast _Password updated._ Kata sandi saat ini salah menampilkan _Your password is incorrect._

::: figure {#fig-hr-head-settings-password src="assets/id/desktop/settings-password.webp" alt="Halaman pengaturan kata sandi dengan field kata sandi saat ini, baru, dan konfirmasi" caption="Pengaturan kata sandi"}
:::

### Pengaturan tampilan (`/settings/appearance`) {#hr-head-settings-appearance}

- Toggle **Theme** — Light, Dark, System.
- Select **Language** — English / Bahasa Indonesia; mengganti bahasa memanggil `setLocale` dan menyegarkan komponen server.
- Grid **Color theme** — palet hasil generate yang diekspor `src/lib/theme/theme-options.ts` (dihasilkan dari `src/lib/theme/opencode-themes.json` oleh `npm run themes:generate`); bawaan adalah palet terinspirasi Stripe. Pilihan disimpan di cookie `color-theme`.

::: figure {#fig-hr-head-settings-appearance src="assets/id/desktop/settings-appearance.webp" alt="Halaman pengaturan tampilan dengan toggle tema, pilihan bahasa, dan kartu tema warna" caption="Pengaturan tampilan dengan tema, bahasa, dan palet warna"}
:::

### Pengaturan keamanan (`/settings/security`) {#hr-head-settings-security}

- Kartu **Two-factor authentication** menampilkan badge Enabled/Disabled dan tombol **Enable 2FA** atau **Disable 2FA**.
- **Dialog Enable** — langkah 1 meminta kata sandi _Confirm your password._; langkah 2 menampilkan QR code, backup codes (sekali pakai), dan field kode 6 digit. Galat: _Your password is incorrect._ atau pesan kode tidak valid.
- **Dialog Disable** — meminta kata sandi sebelum menonaktifkan; toast _Two-factor authentication disabled._
- Perubahan sesi menyegarkan halaman dan kartu statistik Security di dasbor.

::: figure {#fig-hr-head-settings-security src="assets/id/desktop/settings-security.webp" alt="Halaman pengaturan keamanan dengan status autentikasi dua faktor dan tombol Enable 2FA" caption="Kartu autentikasi dua faktor di pengaturan keamanan"}
:::

## Rute portal karier publik {#hr-head-careers-portal}

Portal karier adalah permukaan tenant terpisah di luar kerangka `(app)`. Tidak ada penjaga izin HRIS, sehingga `hr.head@example.com` dapat membuka daftar publik dan, dengan sesinya, rute profil kandidat. Rute ini diaudit karena mengembalikan HTTP 200 untuk akun Kepala HR.

### Daftar portal karier (`/careers/[tenant]`) {#hr-head-careers-portal-list}

- **Akses** — halaman publik; segmen `tenant` diresolve oleh `resolvePublicTenant`. Kode seed `STC` dikenali; tenant tidak dikenal mengembalikan tidak ditemukan (404).
- **Header** — judul _Open positions_, deskripsi _Explore current job openings and apply as a candidate._, dan tombol **Candidate area** menuju `/careers/[tenant]/me/profile`.
- **Konten** — kartu per lowongan terpublikasi (judul, perusahaan · jenis employment opsional, cuplikan deskripsi, tautan **View details**) atau kartu kosong:
  - Judul kosong _No open positions_ dan deskripsi _There are no published vacancies right now. Please check back later._
- **Keadaan seed** — belum ada lowongan terpublikasi di seed, jadi `/careers/STC` merender kartu kosong dengan HTTP 200.
- **Tanpa app shell** — tidak ada sidebar, lonceng notifikasi, atau menu akun; ini layout portal publik.

::: callout {type="note" title="Didokumentasikan tekstual, bukan di manifes tangkapan layar"}
Rute portal karier publik berada di luar halaman terjangkau `coverage.mjs` untuk peran Kepala HR, sehingga dikecualikan dari `screenshots.json` dan didokumentasikan secara tekstual di sini serta di [audit rute dan API](#hr-head-route-api-audit).
:::

### Detail lowongan karier (`/careers/[tenant]/jobs/[id]`) {#hr-head-careers-job-detail}

- **Akses** — publik untuk kode tenant valid dan ID lowongan terpublikasi; tenant/lowongan tidak dikenal mengembalikan tidak ditemukan (404). Database seed tidak memiliki lowongan terpublikasi, jadi tidak ada ID seed valid untuk dibuka.
- **Header** — judul lowongan, nama perusahaan, dan **Back to jobs** (`/careers/[tenant]`).
- **Kartu lowongan** — _Job description_, _Requirements_ opsional, dan metadata footer: _Company_, _Openings_ (headcount), serta _Employment type_ opsional.
- **Kartu lamaran** — judul _Apply for this role_; bila sesi adalah `CANDIDATE` dari tenant sama, halaman merender `ApplyForm`; selain itu menampilkan _Sign in with a candidate account to apply for this position._ dengan tombol **Sign in to apply** (ke `/login?next=...`) dan **Candidate area**.
- **Galat** — tenant/lowongan tidak dikenal adalah tidak ditemukan (404); ketidakcocokan `resolvePublicTenant` ditangani jalur not-found.

### Area profil kandidat (`/careers/[tenant]/me/profile`) {#hr-head-careers-profile}

- **Akses** — memerlukan sesi; pengunjung tanpa sesi dialihkan ke `/login?next=%2Fcareers%2FSTC%2Fme%2Fprofile`. Dengan sesi `hr.head@example.com` (`HRD`), halaman mengembalikan HTTP 200 dan merender kartu khusus kandidat.
- **Keadaan non-kandidat** — judul halaman _Candidate profile_ / deskripsi _Your profile is reused for every application._; judul kartu _Candidate account required_ dengan deskripsi _This area is only available to candidate accounts of this career portal._ Tidak ada daftar lamaran atau formulir edit yang ditampilkan ke Kepala HR.
- **Keadaan kandidat** — ringkasan profil (nama lengkap, email, telepon atau _Not provided_), formulir _Update profile_ (`CandidateProfileForm`: Full name, Phone), dan daftar _My applications_ (judul lowongan, tanggal melamar, tahap) atau _You have not applied to any vacancies yet._; ketidakcocokan tenant menampilkan _Wrong career portal_ dengan deskripsinya; profil hilang menampilkan _Profile not found_.
- **Aksi header** — **Browse open jobs** menuju kembali `/careers/[tenant]`.

::: callout {type="note" title="Tidak ada tangkapan layar akun kandidat"}
Dengan sesi `hr.head@example.com`, halaman mengembalikan HTTP 200 dan menampilkan kartu khusus kandidat; halaman ini didokumentasikan secara tekstual karena `/careers/[tenant]/me/profile` bukan rute yang terdaftar di cakupan `screenshots.json`.
:::

## Layar di luar cakupan dan halaman batas {#hr-head-boundary-screens}

Tidak ada tangkapan layar untuk layar berikut karena Kepala HR tidak pernah merendernya; penjaga mengalihkan ke `/403` sebelum isi halaman berjalan.

::: table {#hr-head-boundary-routes caption="Rute yang mengalihkan ke 403 untuk Kepala HR dan izin yang hilang"}

| Pola rute                                                                                                                                                     | Layar                    | Izin yang hilang                                               | Hasil           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------- | --------------- |
| `/admin/users`                                                                                                                                                | Identity users           | `hris.identity.user.read`                                      | `/403`          |
| `/admin/roles`, `/admin/roles/[id]`                                                                                                                           | Roles                    | `hris.identity.role.read`                                      | `/403`          |
| `/admin/access`                                                                                                                                               | Access scopes            | `hris.identity.access.manage`                                  | `/403`          |
| `/hiring/vacancies`, `/hiring/vacancies/[id]`                                                                                                                 | Vacancy admin            | `hris.hiring.vacancy.read`                                     | `/403`          |
| `/hiring/pipeline`                                                                                                                                            | Hiring pipeline          | `hris.hiring.vacancy.read`                                     | `/403`          |
| `/hiring/candidates`, `/hiring/candidates/[id]`                                                                                                               | Candidates / UI konversi | `hris.hiring.candidate.read`                                   | `/403`          |
| `/hiring/interviews`                                                                                                                                          | Interviews               | `hris.hiring.candidate.read`, `hris.hiring.application.manage` | `/403`          |
| `/hiring/offers`                                                                                                                                              | Offers                   | `hris.hiring.offer.manage`, `hris.hiring.candidate.read`       | `/403`          |
| `/payroll`                                                                                                                                                    | Periods and runs         | `hris.payroll.period.read`, `hris.payroll.run.read`            | `/403`          |
| `/payroll/adjustments`                                                                                                                                        | Adjustments              | `hris.payroll.adjustment.read`, `hris.payroll.adjust`          | `/403`          |
| `/payroll/runs/[id]`                                                                                                                                          | Payroll run detail       | `hris.payroll.run.read`, `hris.payroll.run.execute`            | `/403`          |
| `/me/leave/new`                                                                                                                                               | New leave request        | `hris.leave.request`                                           | `/403`          |
| `/reports/payroll.summary`, `/reports/payroll.variance`                                                                                                       | Payroll reports          | `hris.payroll.run.read`                                        | `/403`          |
| `/reports/hiring.pipeline`, `/reports/hiring.candidates`                                                                                                      | Hiring reports           | `hris.hiring.vacancy.read` / `hris.hiring.candidate.read`      | `/403`          |
| `/reports/unknown-report`                                                                                                                                     | Unknown report           | —                                                              | not found (404) |
| `/people/[unknown-id]`, `/payroll/payslips/[unknown-id]`, `/approvals/[unknown-id]`, `/performance/cycles/[unknown-id]`, `/corrections/[unknown-id]/decision` | Unknown record           | —                                                              | not found (404) |

:::

Halaman 403 sendiri berupa kartu terpusat dengan `403` besar, judul _Access denied_, deskripsi _You do not have permission to view this page._ dan tombol **Back to dashboard**. Karena harness menolak render pengalihan ke `/403`, halaman ini didokumentasikan dalam teks, bukan tangkapan layar.

::: callout {type="warning" title="403 bukan bug"}
Bila tautan yang diharapkan tidak muncul, pastikan akun yang masuk adalah `hr.head@example.com` (`HRIS-ROLE-003` + `LEAVE_HR_HEAD`) dan buka rute dari peta navigasi di [halaman dan tindakan](#hr-head-pages-and-actions). Peran ini sengaja berhenti pada cakupan `COMPANY` dan tidak mencakup izin baca identitas, rekrutmen, atau administrasi payroll.
:::
