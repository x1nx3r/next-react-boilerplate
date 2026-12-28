# Alur kerja dan serah terima lintas modul {#hr-head-workflows}

Bab ini mengubah referensi layar menjadi tugas harian yang dapat diulang untuk Kepala HR. Setiap alur dimulai dari akun `hr.head@example.com` yang sudah masuk dan mencantumkan izin, keadaan yang diharapkan, serta serah terima audit/notifikasi ke modul lain. Gunakan [Masuk ke aplikasi](#login) dan [Navigasi dan model izin](#navigation-and-permissions) untuk perilaku bersama.

## Sebelum mulai {#hr-head-workflow-start}

1. Masuk di `/login` dengan `hr.head@example.com` / `password`. Badge peran harus `HRD / HR Admin` (utama `HRIS-ROLE-003`; akun juga memegang tenant `LEAVE_HR_HEAD`); locale bawaan mengikuti cookie `locale` aktif.
2. Pastikan grup sidebar: Home, People, Me, Work, Payroll (hanya Payslips), Performance, Reports, dan Administration (hanya Audit log). Tidak adanya Hiring, Payroll periods/runs, dan Admin users/roles adalah hal yang diharapkan.
3. Gunakan pengalih bahasa header atau **Settings → Appearance** untuk `EN` / `ID`; gunakan pengalih tema untuk terang/gelap/sistem.
4. Setiap mutasi yang diterima memunculkan toast Sonner; kegagalan tampil di `FormAlert`. Catat kode persisnya saat melaporkan masalah.

::: callout {type="tip" title="Bekerja dalam cakupan perusahaan"}
Setiap daftar difilter ke cakupan `COMPANY` milik `hr.head@example.com`. Bila karyawan hasil seed tidak muncul, periksa filter status dan teks pencarian sebelum menyimpulkan masalah izin; data dari perusahaan/tenant lain sengaja di luar cakupan dan mengembalikan `/403` atau tidak ditemukan.
:::

## WF-01 — Cari atau buat karyawan {#hr-head-wf-employee}

1. Buka **People → Directory** (`/people`).
2. Cari berdasarkan kode, nama, atau email dan filter opsional unit organisasi dan status; tekan **Apply**. Gunakan **Clear** untuk reset.
3. Untuk membuat, tekan **New employee** (`hris.employee.create`) dan lengkapi [formulir karyawan baru](#hr-head-people-new):
   - Identitas: Legal name wajib; isi preferred name, personal email, phone, tanggal lahir, dan gender bila tersedia.
   - Statutory dan bank: opsional; NIK tepat 16 digit, NPWP 15–16 digit atau berformat, rekening hanya angka.
   - Employment: pilih Employment type, Organization unit, Position, isi Start date (wajib) dan Probation end date opsional.
4. Kirim **Create employee**. Sukses menampilkan _Employee created._ dan karyawan tersedia di direktori; template kode seed mengalokasikan kode `STC-######` berikutnya.
5. Buka karyawan baru dari tautan nama di direktori untuk melanjutkan profil, timeline, dokumen, dan onboarding.

Lihat [formulir karyawan baru](#fig-hr-head-people-new).
::: callout {type="warning" title="Kontak dan kode duplikat"}
Kontak duplikat mengembalikan `EMPLOYEE_DUPLICATE`; kegagalan alokasi kode mengembalikan `EMPLOYEE_CODE_CONFLICT` dan dapat dicoba ulang. Perbaiki field yang ditandai, jangan membuat data person kedua.
:::

## WF-02 — Memelihara profil, timeline, dan dokumen {#hr-head-wf-profile}

1. Buka `/people/[id]?tab=profile`. Periksa banner field tersamar; nilai tersamar sengaja `••••` untuk peran/cakupan.
2. Tekan **Edit** (`hris.employee.update`) untuk memperbarui field person (identitas, kontak, statutori, bank, kontak darurat, pendidikan). Field yang dikendalikan employment tidak ada di dialog ini; simpan dengan **Save changes**.
3. Beralih ke **Timeline** (`?tab=timeline`):
   - Tekan **Create event** (`hris.event.create`), pilih jenis, effective date, dan reason.
   - Isi nilai sesuai jenis: Promotion butuh New position; Transfer butuh New organization unit; Manager change butuh New manager; Company change butuh Target company, unit, position; Contract change butuh tanggal kontrak; Status change butuh status berikutnya yang valid; status Resignation harus Notice period atau Terminated.
   - Promotion, Transfer, dan Company change mewajibkan Supporting document; unggah di tab Documents terlebih dahulu. Effective date lebih dari 30 hari ke belakang mengembalikan `EFFECTIVE_DATE_INVALID`.
   - Kirim **Create event**. Peristiwa tampil sebagai Pending approval atau Scheduled; batalkan peristiwa Pending/Scheduled dengan **Cancel event** dan alasan opsional.
4. Beralih ke **Documents** (`?tab=documents`):
   - Tekan **Upload document**, pilih file (PDF, PNG, JPEG, DOCX, XLSX), Document type, Title opsional, lalu **Upload**.
   - Unduh dokumen dengan **Download**; tombol memakai alur token bertanda tangan.
5. Beralih ke **Onboarding** (`?tab=onboarding`):
   - Tinjau kartu progress dan activation gate. Bila tugas belum ada, tekan **Generate tasks** (`hris.onboarding.manage`).
   - Tekan **Complete** pada tugas, lampirkan dokumen bukti bila tugas menyatakan _Evidence required_, lalu **Complete task**.
   - Tekan **Waive** bila tugas tidak diperlukan, isi alasan waiver, dan **Waive task**.
   - Activation gate menampilkan Blocked dengan kode tugas wajib terbuka sampai semua tugas wajib selesai atau di-waive pada preboarding.

::: callout {type="note" title="Dokumen adalah sumber bukti"}
Peristiwa timeline dan tugas onboarding mereferensikan dokumen karyawan berdasarkan ID dokumen. Bila pemilih dokumen menampilkan _No employee documents available_, unggah bukti di tab Documents terlebih dahulu dan muat ulang tab.
:::

## WF-03 — Memelihara organisasi dan data master {#hr-head-wf-organization}

1. Buka **People → Organization** (`/organization`).
2. Tab **Organization tree** (`?tab=tree`):
   - Tekan **New unit** (`hris.org.manage`) dan isi Company, Type (Division/Department/Team), Code, Name, Parent unit opsional.
   - Edit atau Archive unit. Arsip diblokir dengan `MASTER_IN_USE` atau galat dependensi lain bila unit masih diperlukan.
   - Cegah siklus dan kedalaman berlebih; hasilnya `ORG_CYCLE_DETECTED` dan `ORG_DEPTH_EXCEEDED`.
3. Tab **Positions** (`?tab=positions`):
   - Tekan **New position** (`hris.position.manage`), isi Title, Organization unit opsional, Job family, Level, Grade, Status.
   - Edit atau Archive baris; posisi terarsip tersembunyi dari pemilihan aktif di formulir karyawan.
4. Tab **Master data** (`?tab=masters`):
   - Pilih tipe master di filter (Job family, Role category, Level, Grade, Employment type, Employment status).
   - Tekan **New value** (`hris.master.manage`), isi Code, Name, Rank opsional (bilangan bulat), Description, Parent value, Active.
   - Edit atau Archive nilai; mengarsip nilai yang dipakai mengembalikan `MASTER_IN_USE`.

Lihat [tab posisi](#fig-hr-head-organization-positions).

## WF-04 — Administrasi kehadiran, koreksi, dan batch massal {#hr-head-wf-attendance}

1. Buka **People → Attendance** (`/attendance`).
2. Tab **Sites**: buat/edit situs kerja dengan Company, Name, Address, Timezone, Latitude/Longitude berpasangan, Radius; arsipkan situs aktif bila tidak dipakai. `SITE_IN_USE` mencegah arsip situs yang direferensikan.
3. Tab **Shifts**: buat/edit shift dengan Code, Name, Company opsional, Start/End time, Crosses midnight, Break minutes, Late tolerance; kode duplikat `SHIFT_CODE_CONFLICT`; jadwal tumpang tindih `SCHEDULE_OVERLAP`.
4. Tab **Schedules**: tetapkan Employee, Shift opsional, Effective from/to, minimal satu Work day, lalu simpan. Gunakan **Archive** untuk mengakhiri jadwal tanpa menghapus riwayat.
5. Buka **Attendance days** (`/attendance/days`) dari header; filter Employee ID, From/To, Status. Waktu ditampilkan dalam timezone karyawan; filter tidak valid menampilkan `VALIDATION_FAILED`.
6. Buka **Attendance exceptions** (`/attendance/exceptions`); filter karyawan, tanggal kerja, status untuk meninjau pengecualian check-in/check-out.
7. Buka **Correction requests** (`/attendance/corrections`):
   - Kirim koreksi dari formulir inline (Work date, Correction type, Proposed punch time, Reason) saat menguji alur; sukses menampilkan _Correction request submitted._
   - Tinjau baris pending; dengan `hris.attendance.correction.approve`, tekan **Review** pada baris Pending untuk membuka `/corrections/[correctionId]/decision`.
   - Di halaman keputusan, setujui, tolak, atau kembalikan. Reject dan Return mewajibkan komentar; halaman menampilkan _Decision recorded._ saat sukses. Persetujuan diri mengembalikan `SELF_APPROVAL_FORBIDDEN`.
8. Dengan `hris.attendance.correction.admin`, tekan **Bulk corrections** (`/corrections/bulk`):
   - Isi Batch reason dan array JSON baris berisi `employeeId`, `workDate`, `correctionType`, `proposedTime`, dan `reason` opsional.
   - Centang **Dry run only** untuk memvalidasi tanpa menerapkan; kirim. Dry-run menampilkan jumlah valid/tidak valid; run nyata menampilkan batch ID dan jumlah applied/failed. Maksimal 200 baris; JSON tidak valid mengembalikan `VALIDATION_FAILED`.

Lihat [halaman koreksi kehadiran](#fig-hr-head-attendance-corrections).
::: callout {type="danger" title="Koreksi massal memengaruhi kehadiran nyata"}
Batch non-dry-run menulis koreksi admin dan catatan audit. Validasi JSON dengan **Dry run only** terlebih dahulu, jaga batch di bawah 200 baris, dan gunakan alasan jelas agar jejak audit dapat dipertanggungjawabkan.
:::

## WF-05 — Kehadiran, koreksi, dan pembatalan cuti sendiri {#hr-head-wf-self-service}

1. Buka **Me → My attendance** (`/me/attendance`).
2. Di kartu **Today** pilih Work mode (WFO/WFH), lampirkan foto kehadiran bila wajib, isi Latitude/Longitude manual opsional, lalu tekan **Check-in** atau **Check-out**. Galat seperti `CAMERA_PERMISSION_REQUIRED`, `OUTSIDE_GEOFENCE`, `NO_OPEN_CHECK_IN` menjelaskan absen yang diblokir.
3. Tinjau **Attendance history** dan kartu **Leave quota**. Gunakan **Correction requests** untuk membuka `/me/attendance/corrections` dan mengirim koreksi dengan Work date, Type, Proposed punch time, Reason.
4. Buka **Me → My leave** (`/me/leave`):
   - Tinjau saldo dan daftar pengajuan sendiri.
   - Karena `hris.leave.request` tidak diberikan, tidak ada tombol **Request leave**; `/me/leave/new` adalah batas 403.
   - Untuk membatalkan pengajuan sendiri, tekan **Cancel request**. Dialog menjelaskan pengajuan dibatalkan dan saldo yang dipesan dilepas. Isi alasan bila status Approved atau Completed; konfirmasi **Cancel leave**. Pembatalan memakai `hris.leave.override` dan mencatat alasan.
5. Buka **Me → My profile** (`/me/profile`) untuk memperbarui hanya field layanan mandiri yang diaktifkan konfigurasi organisasi; gunakan menu akun untuk profil akun, kata sandi, tampilan, dan 2FA.

Lihat [halaman cuti saya](#fig-hr-head-my-leave).

## WF-06 — Menyelesaikan pusat persetujuan {#hr-head-wf-approvals}

1. Buka **Work → Approvals** (`/approvals`). Filter bawaan **Pending**; **Completed** menampilkan pekerjaan yang sudah diputuskan. Nilai `status` tidak valid menampilkan `VALIDATION_FAILED`.
2. Tinjau kartu untuk pengajuan cuti atau koreksi kehadiran. Kartu menampilkan jenis, due date, status workflow, nilai yang diajukan, dan alasan.
3. Tekan **Review** untuk membuka `/approvals/[id]`.
4. Baca kartu Workflow, Request details, Approval tasks, dan Decision history. Formulir keputusan hanya tampil bila workflow `IN_REVIEW` dan Anda memiliki tugas pending dengan izin yang cocok.
5. Pilih **Approve**, **Reject**, atau **Return**. Tambahkan komentar; reject dan return mewajibkan komentar (`COMMENT_REQUIRED` bila kosong). Halaman menampilkan _Decision recorded._ dan tugas hilang dari daftar pending Anda.
6. Bila halaman menampilkan _No pending task is assigned to you for this request_, approver lain memegang langkah saat ini; jangan mengakali workflow.
7. Persetujuan rencana pengembangan termasuk set izin persetujuan tetapi tidak dirender di daftar persetujuan cuti/koreksi ini; gunakan API/permukaan workflow yang didokumentasikan di [audit rute dan API](#hr-head-route-api-audit) bila integrasi menangani tugas tersebut.

::: callout {type="warning" title="Pemisahan tugas dan status"}
Persetujuan menegakkan larangan persetujuan diri dan pemeriksaan status di layanan workflow. Bila pengajuan sudah diputuskan, kedaluwarsa, atau dikembalikan, panggilan keputusan gagal dengan `CONFLICT_STATE`; muat ulang dan tinjau langkah saat ini, jangan mengulang buta.
:::

## WF-06A — Tingkat cuti Kepala HR, delegasi, dan keputusan koreksi {#hr-head-wf-leave-tier}

Alur kerja ini khusus untuk gabungan penugasan peran Kepala HR (`HRIS-ROLE-003` + `LEAVE_HR_HEAD`) dan mencakup tingkat cuti, delegasi, serta batas koreksi yang berbeda dari daftar periksa Admin HR umum.

1. Masuk di `/login` dengan `hr.head@example.com` / `password`. Lencana kerangka berbunyi `HRD / HR Admin` karena peran sistem utamanya `HRIS-ROLE-003`; akun juga memegang peran tenant `LEAVE_HR_HEAD`. Pastikan himpunan izin efektif di [matriks izin](#hr-head-permission-matrix) adalah 55 token.
2. Periksa tingkat cuti tenant: nilai `LEAVE.approval_tiers` hasil seed adalah `["MANAGER", "HRD"]` dan definisi alur kerja `LEAVE_REQUEST` aktif memiliki langkah berurutan `manager` dan `hrd` (`allowSelfApproval: false`). Untuk menambahkan tingkat Kepala HR, Admin Tenant atau Admin Platform yang memegang `hris.config.manage` mengirim `{"area":"LEAVE","key":"approval_tiers","value":["MANAGER","HRD","HR_HEAD"]}` ke `POST /api/v1/config` (wajib kunci idempotensi). Kepala HR tidak dapat mengubah konfigurasi ini.
3. Minta pengguna yang memegang `hris.leave.request` (misalnya `employee@example.com`) mengajukan cuti, atau gunakan API cuti. Saat pengajuan, definisi `LEAVE_REQUEST` aktif disinkronkan ke tingkat yang dikonfigurasi (audit `WORKFLOW_DEFINITION_UPDATED` dengan alasan `leave_approval_tiers_sync` ditulis bila berubah) dan notifikasi `leave.submitted` dikirim ke pemohon serta penerima tugas tertunda.
4. Buka **Pekerjaan → Persetujuan** (`/approvals`). Daftar tertunda memuat tugas yang ditugaskan ke pengguna Kepala HR atau ke pemberi delegasi yang memiliki delegasi aktif kepada Kepala HR. Data seed tidak memiliki instans alur kerja, jadi daftar kosong sampai langkah 3. Daftar menampilkan tipe alur kerja cuti dan koreksi kehadiran saja.
5. Tekan **Review** pada tugas untuk membuka `/approvals/[id]`. Baca Workflow, Request details, Approval tasks, dan Decision history. Bila langkah saat ini `hrd` atau `hr_head` dan Kepala HR memiliki tugas tertunda, formulir keputusan muncul karena `hris.leave.approve` dipegang. Pilih **Approve**, **Reject**, atau **Return**; Reject/Return mewajibkan komentar (`COMMENT_REQUIRED`), sukses menampilkan _Decision recorded._, dan tugas keluar dari daftar tertunda. Persetujuan diri gagal dengan `SELF_APPROVAL_FORBIDDEN`; tugas basi atau sudah diputuskan gagal dengan `CONFLICT_STATE`.
6. Cakupan delegasi: Kepala HR tidak dapat membuat atau mengakhiri delegasi karena `hris.workflow.delegate` tidak ada (`POST/DELETE /api/v1/delegations*` mengembalikan `/403`). Penyetuju yang memegang izin delegasi dapat mendelegasikan ke pengguna Kepala HR untuk jendela aktif (`startsAt <= now < endsAt`). Tugas terdelegasi lalu muncul di daftar tertunda, halaman detail dapat dibaca, dan keputusan mencatat `delegatedFromUserId`; jika lebih dari satu tugas cuti tertunda terdelegasi cocok tanpa penugasan langsung, keputusan cuti gagal dengan `CONFLICT_STATE` (`taskId: "ambiguous"`). Pembuatan/pengakhiran delegasi menulis `WORKFLOW_DELEGATION_CREATED` / `WORKFLOW_DELEGATION_ENDED` pada sesi pemberi delegasi.
7. Koreksi kehadiran **termasuk cakupan** Kepala HR hasil seed: buka **People → Attendance → Correction requests** (`/attendance/corrections`), tekan **Review** pada baris tertunda untuk membuka `/corrections/[correctionId]/decision`, atau gunakan **Bulk corrections** (`/corrections/bulk`) dengan dry run lebih dulu (maksimum 200 baris). `hris.attendance.correction.approve` dan `hris.attendance.correction.admin` keduanya dipegang. Pengguna hipotetis yang satu-satunya peran `LEAVE_HR_HEAD` tidak memiliki token tersebut.
8. Permukaan layanan mandiri: gunakan `/me/attendance` untuk check-in/out, riwayat, dan kuota; `/me/attendance/corrections` untuk mengajukan koreksi sendiri; `/me/leave` untuk meninjau saldo dan membatalkan pengajuan sendiri (alasan wajib untuk Approved/Completed, memakai `hris.leave.override`); `/me/profile` untuk field layanan mandiri yang dikonfigurasi; `/me/payslips` untuk slip gaji sendiri. `/me/leave/new` mengalihkan ke `/403` karena `hris.leave.request` tidak dipegang.
9. Konfirmasi hasil di lonceng notifikasi/`/notifications` dan di **Administrasi → Log audit** (`/admin/audit`), atau melalui laporan `audit.events`. Keputusan persetujuan menulis event audit alur kerja/cuti (`WORKFLOW_TRANSITIONED`, `LEAVE_APPROVED`/`LEAVE_REJECTED`/`LEAVE_RETURNED`, `ATTENDANCE_CORRECTION_*`) dan template notifikasi menggerakkan pesan dalam aplikasi.

::: callout {type="warning" title="Jangan berasumsi Kepala HR hanya penyetuju"}
Kepala HR hasil seed memiliki himpunan izin Admin HR penuh 55 token ditambah peran tenant `LEAVE_HR_HEAD`. Akun ini dapat memutuskan koreksi kehadiran, mengelola people/kehadiran/kinerja, dan memakai API Admin HR; hanya pembuatan delegasi, pembatalan alur kerja setelah disetujui untuk tipe non-cuti, dan persetujuan run payroll yang di luar tokennya. Bila organisasi Anda membutuhkan penyetuju khusus cuti, tetapkan hanya `LEAVE_HR_HEAD` ke pengguna terpisah — jangan mengharapkan `hr.head@example.com` berperilaku demikian.
:::

## WF-07 — Menjalankan siklus kinerja {#hr-head-wf-performance}

1. Buka **Performance → Cycles** (`/performance`).
2. Tekan **New cycle** (`hris.performance.cycle.manage`), isi Cycle name, Company, Period start/end, Frequency, Rating scale, KPI weight (%), Competency weight (%), toggle 360/kalibrasi. Bobot harus total 100 (`WEIGHT_CONFIG_INVALID`). Simpan; siklus mulai sebagai Draft.
3. Edit Draft bila perlu; tekan **Publish** untuk mengambil snapshot peserta dan mengirim notifikasi. Publish mengubah status dan mengunci konfigurasi.
4. Buka **My performance** (`/performance/my`) dan **Team reviews** (`/performance/team`) untuk memverifikasi pemilih siklus.
5. Di **Team reviews**, pilih siklus:
   - Dengan `hris.performance.goal.manage`, tekan **Set goals** untuk karyawan saat siklus Published atau In progress. Tambah minimal satu sasaran; bobot total 100; berikan definisi perilaku untuk setiap skor. Simpan.
   - Gunakan **Change target** untuk menambah versi dengan effective date dan reason; versi sebelumnya tetap di riwayat.
   - Dengan `hris.performance.goal.manage` atau manager assessment, tekan **Assign peers** bila 360 aktif.
   - Tekan **Assess** untuk mengirim penilaian manajer saat jendela penilaian terbuka dan review belum ada atau Draft.
6. Di **My performance**, gunakan tab untuk mengelola sasaran sendiri, mengirim penilaian diri, menyelesaikan penilaian peer, dan melihat hasil setelah agregasi. Skor diri yang sudah dikirim terkunci.
7. Di halaman detail siklus (`/performance/cycles/[id]`):
   - Gunakan **Aggregate** pada review Submitted/In review (`hris.performance.cycle.manage`).
   - Gunakan **Calibrate** pada review yang memenuhi syarat saat kalibrasi aktif (`hris.performance.calibrate`); isi rating kalibrasi antara 1 dan skala serta catatan opsional.
   - Tinjau penghitung progress dan distribusi rating.
8. Tekan **Close cycle** saat siklus In progress atau Calibration. Selesaikan atau waive semua review tertunda di dialog; close memfinalisasi siklus.

Lihat [halaman siklus kinerja](#fig-hr-head-performance-cycles).

## WF-08 — Kompetensi, rencana pengembangan, dan jalur karier {#hr-head-wf-talent}

1. Buka **Performance → Competency** (`/performance/competency`).
2. Tab **Frameworks**: tekan **New framework**, biarkan **Clone SHINE template** aktif bila perlu, simpan. Tambah kompetensi dengan Code, Name, Category, Description, dan JSON Levels opsional. Edit kerangka/kompetensi bila perlu.
3. Tab **Mappings**: tekan **New mapping**, pilih Position, Framework, Competency, Expected level opsional, Required; simpan. Mapping opsional bersifat informasional.
4. Tab **Gap results**: tekan **Compute gaps** (butuh mapping management atau manager assessment), pilih filter Any cycle/employee/position dan **Run computation**. Celah tanpa data menampilkan _Incomplete_, bukan nilai karangan.
5. Buka **Performance → Development** (`/performance/development`):
   - Tekan **New plan**, pilih Employee dan Cycle opsional, tambah minimal satu item dengan Action, Type, Target date (wajib untuk minimal satu item), Success measure dan Competency opsional; simpan sebagai Draft.
   - Edit Draft; tekan **Submit** untuk memulai workflow persetujuan. **Close plan** hanya aktif untuk rencana Active atau Completed dan meminta evaluation note.
6. Buka **Performance → Career** (`/performance/career`):
   - Pilih karyawan; tinjau kartu kesiapan promosi deskriptif (tidak pernah memicu promosi).
   - Tekan **New career path** (`hris.careerpath.manage`), isi From position, Job family, baris next-role, kriteria kesiapan, Active; simpan. Edit jalur yang ada dari tabel.

## WF-09 — Membaca dan mencetak slip gaji {#hr-head-wf-payslips}

1. Buka **Payroll → Payslips** (`/payroll/payslips`) untuk daftar slip gaji dalam cakupan `COMPANY`. Kolom: Payslip, Employee, Period, Company, Status, Gross, Net, Actions. Kepala HR memiliki `hris.salary.view`, jadi nominal tampil kecuali disamarkan aturan lain.
2. Tekan **View** untuk membuka `/payroll/payslips/[id]` (ringkasan dan potongan); tekan **Printable view** untuk `/payslips/[id]` dengan tombol **Print**.
3. Bila slip memiliki dokumen tertaut dan Anda memiliki `hris.document.read`, tekan **Download document**. Slip tersamar menampilkan `••••` dan menyembunyikan detail potongan.
4. Buka **Me → My payslips** (`/me/payslips`) untuk data karyawan sendiri. Data seed belum memiliki slip final, jadi daftar awal kosong.
5. Periode, run, detail run, penyesuaian, dan laporan payroll berada di luar peran ini dan mengalihkan ke `/403`.

## WF-10 — Laporan, tampilan tersimpan, dan ekspor {#hr-head-wf-reports}

1. Buka **Reports → Reports** (`/reports`). Hanya sembilan laporan yang terlihat Kepala HR: Employee directory, Employee headcount, Attendance recap, Leave balances, Leave recap, Performance rating distribution, Competency gap, Identity access review (via audit read), dan Audit events.
2. Tekan **Open report** dan isi filter yang dideklarasikan; tekan **Apply filters** atau **Reset**. Filter tidak valid, tidak diizinkan, atau terlalu besar menampilkan alert galat terjemahan (`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE`).
3. Tinjau ringkasan hasil (`{count} rows`, `As of`), banner field tersamar, dan tabel hasil. Tekan **Clear filters** dari keadaan kosong bila tidak ada baris cocok.
4. Tekan **Save view** untuk menyimpan filter saat ini dengan View name dan Visibility Private; berbagi memerlukan `hris.report.catalog.manage` yang tidak diberikan, jadi simpan pribadi. Terapkan, edit, atau hapus view milik sendiri dari kartu Saved views; view bersama milik orang lain dapat dibaca dan mengevaluasi cakupan Anda saat diterapkan.
5. Tekan **Export** (aktif bila `hris.report.export` ada dan, untuk laporan sensitif, `hris.export` ada) lalu pilih CSV atau HTML; **Request export** menampilkan _Export requested. Track progress in Exports._
6. Buka **Reports → Exports** (`/exports`) untuk melacak status Queued, Running, Ready, Failed, Expired. Tekan **Download** hanya saat Ready dan belum kedaluwarsa; unduhan memanggil `createExportDownloadTokenAction` untuk menerbitkan URL bertanda tangan. Gunakan **Request export** di sini untuk memilih laporan apa pun yang dapat diakses.
7. Job ekspor asinkron; bila status masih Queued/Running, muat ulang nanti. Job gagal menampilkan galat terjemahan dari catatan job; artefak kedaluwarsa memerlukan permintaan baru.

Lihat [laporan direktori karyawan](#fig-hr-head-report-employee-directory).
::: callout {type="warning" title="Data sensitif pada laporan dan ekspor"}
`employee.directory`, `performance.rating_distribution`, dan `audit.events` ditandai sensitif. Ekspor laporan sensitif memerlukan `hris.export` (dimiliki Kepala HR), tetapi proyek atau audiens tanpa izin itu melihat ekspor nonaktif. Hanya data demo hasil seed yang muncul di panduan ini.
:::

## WF-11 — Tindak lanjut notifikasi, persetujuan, dan audit {#hr-head-wf-notifications-audit}

1. Gunakan lonceng header atau **Work → Notifications** (`/notifications`) untuk meninjau pengumuman dan peringatan workflow. Filter **All** atau **Unread only**; gunakan **Mark read** pada item atau **Mark all read**. Jumlah belum dibaca diperbarui di badge lonceng.
2. Bila **Mark all read** nonaktif, tidak ada item belum dibaca; bila notifikasi berubah bersamaan, action mengembalikan _This notification is no longer unread._ Muat ulang.
3. Buka **Administration → Audit log** (`/admin/audit`) untuk memeriksa aktivitas tenant append-only. Filter berdasarkan Actor (dropdown hanya bila identity user read tersedia; selain itu komponen filter menampilkan input yang tersedia), Action, Entity type, Entity ID, From, To.
4. Perluas **Show details** pada peristiwa untuk membaca Before, After, Reason, Request ID, IP address, dan Sensitive. Catatan audit tidak dapat diedit atau dihapus.
5. Cocokkan keputusan workflow, koreksi massal, permintaan ekspor, atau perubahan profil di log audit; jejak audit adalah sumber kebenaran untuk tindakan sensitif.

Lihat [halaman notifikasi](#fig-hr-head-notifications).

## WF-12 — Pengaturan akun dan autentikasi dua faktor {#hr-head-wf-settings}

1. Buka menu akun di bawah sidebar dan pilih **Profile** (`/settings/profile`). Perbarui Name, Email, Phone, atau Job title lalu tekan **Save profile**. Perubahan email mungkin memerlukan verifikasi; input tidak valid menampilkan galat field.
2. Pilih **Password** (`/settings/password`) untuk mengatur kata sandi baru (8–128 karakter, dikonfirmasi dua kali). Sesi lain dicabut setelah perubahan berhasil.
3. Pilih **Appearance** (`/settings/appearance`) untuk mengganti tema (Light/Dark/System), bahasa (English/Bahasa Indonesia), dan tema warna.
4. Pilih **Security** (`/settings/security`) untuk mengaktifkan 2FA: konfirmasi kata sandi, pindai QR code dengan aplikasi authenticator, simpan backup codes, dan masukkan kode 6 digit. Untuk menonaktifkan, konfirmasi kata sandi di dialog disable.
5. Keluar dari menu akun setelah selesai; sesi dicabut di sisi server.

Lihat [halaman pengaturan keamanan](#fig-hr-head-settings-security).

## Serah terima lintas modul {#hr-head-handoffs}

Tabel berikut mendaftar perubahan di modul lain setelah tindakan Kepala HR. Kolom "Biaya aktor" mencatat bahwa sebagian workflow memerlukan aktor kedua (pemisahan tugas) atau peran lain.

::: table {#hr-head-handoffs-table caption="Serah terima lintas modul dari tindakan Kepala HR"}

| Tindakan                                   | Efek langsung                                                                                              | Efek lintas modul / notifikasi                                                                                             | Catatan                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Buat karyawan                              | Person, karyawan, employment preboarding, dan penugasan awal dibuat                                        | Direktori dan laporan diperbarui; tugas onboarding dapat dibuat; audit ditulis                                             | Kode dialokasikan template aktif; duplikat mengembalikan `EMPLOYEE_DUPLICATE` |
| Perbarui profil karyawan                   | Field person/kontak/statutori diperbarui                                                                   | Field direktori/laporan berubah; audit ditulis                                                                             | Field employment tidak berubah secara desain                                  |
| Buat peristiwa employment                  | Peristiwa dibuat sebagai Pending approval atau Scheduled (atau langsung diterapkan bila tanpa persetujuan) | Timeline diperbarui; tugas persetujuan atau job terjadwal dapat menerapkan nanti; notifikasi dan audit ditulis             | Dokumen pendukung bisa wajib; tanggal efektif maks 30 hari ke belakang        |
| Unggah dokumen                             | Dokumen + versi terkini dibuat                                                                             | Pemilih timeline/onboarding dan daftar dokumen diperbarui; audit ditulis                                                   | Didukung PDF/PNG/JPEG/DOCX/XLSX                                               |
| Selesaikan/waive tugas onboarding          | Status tugas berubah; activation gate dihitung ulang                                                       | Aktivasi karyawan dapat terbuka; notifikasi/audit ditulis                                                                  | Waiver butuh alasan; bukti wajib untuk tugas evidence                         |
| Kelola unit/posisi/master                  | Data organisasi/master dibuat, diedit, atau diarsip                                                        | Formulir karyawan, laporan, dan direktori memakai label baru; audit ditulis                                                | Arsip diblokir bila dipakai                                                   |
| Buat situs/shift/jadwal                    | Konfigurasi kehadiran berubah                                                                              | Validasi absen dan resolusi jadwal memakainya; audit ditulis                                                               | Galat overlap/duplikat eksplisit                                              |
| Kirim atau putuskan koreksi                | Koreksi masuk/selesai workflow                                                                             | Hari/pengecualian kehadiran dihitung ulang setelah persetujuan; daftar persetujuan diperbarui; notifikasi/audit ditulis    | Koreksi massal membuat batch dan audit                                        |
| Batalkan cuti sendiri                      | Pengajuan menjadi Cancelled; saldo dipesan dilepas                                                         | Saldo cuti dan laporan diperbarui; tugas persetujuan dilewati; audit ditulis                                               | Alasan wajib untuk approved/completed; izin override dipakai                  |
| Putuskan tugas cuti/koreksi                | Aksi workflow dicatat; tugas selesai                                                                       | Status entitas berubah (approved/rejected/returned); tugas approver berikutnya atau penyelesaian; notifikasi/audit ditulis | Komentar wajib untuk reject/return; self-approval diblokir                    |
| Publish siklus kinerja                     | Peserta diambil snapshot; status Published                                                                 | Sasaran/penilaian terbuka; notifikasi ke peserta; audit ditulis                                                            | Konfigurasi Draft terkunci                                                    |
| Kirim penilaian/agregasi/kalibrasi         | Status review/field rating berubah                                                                         | Progress/distribusi siklus dan hasil diperbarui; laporan berubah; audit ditulis                                            | Skor mentah terkunci setelah dikirim                                          |
| Buat rencana pengembangan / submit / close | Siklus hidup rencana berubah                                                                               | Workflow persetujuan mulai saat submit; notifikasi/audit ditulis                                                           | Edit hanya Draft; close butuh evaluation note                                 |
| Minta ekspor                               | Job ekspor diantrikan                                                                                      | Job tampil di `/exports`; saat siap token unduhan tersedia; notifikasi/audit ditulis                                       | Laporan sensitif butuh `hris.export`                                          |
| Buat/ubah/hapus tampilan tersimpan         | Tampilan disimpan untuk laporan                                                                            | Pengguna lain dengan akses dapat melihat tampilan shared (Kepala HR tidak dapat membagikan)                                | Tampilan shared mengevaluasi cakupan penonton                                 |
| Jalankan laporan atau lihat slip           | Data baca-saja ditampilkan                                                                                 | Field tersamar menghormati peran; tanpa mutasi                                                                             | Audit read terpisah                                                           |
| Ubah profil/kata sandi/2FA                 | Akun diperbarui; sesi dapat dicabut                                                                        | Kartu statistik Security dasbor diperbarui; peristiwa keamanan/audit dicatat                                               | Ganti kata sandi mencabut sesi lain                                           |
| Baca notifikasi                            | Status notifikasi READ                                                                                     | Badge belum dibaca berkurang                                                                                               | Hanya notifikasi sendiri                                                      |

:::

## Referensi audit dan notifikasi {#hr-head-audit-notifications-reference}

::: table {#hr-head-audit-notifications-table caption="Tempat Kepala HR melihat hasil audit dan notifikasi"}

| Pemicu                                                                                          | Permukaan notifikasi                                                        | Permukaan audit                                       |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------- |
| Karyawan dibuat/diubah, peristiwa dibuat/dibatalkan, dokumen diunggah, tugas onboarding berubah | Notifikasi in-app bila template dikonfigurasi; lonceng dan `/notifications` | `/admin/audit`, laporan `audit.events`                |
| Perubahan organisasi, posisi, master                                                            | Tidak ada secara bawaan; toast UI                                           | `/admin/audit` dengan entity type/id dan before/after |
| Keputusan situs/shift/jadwal kehadiran dan koreksi                                              | Notifikasi workflow ke pemohon/approver bila dikonfigurasi                  | `/admin/audit`, catatan koreksi kehadiran             |
| Keputusan/pembatalan cuti                                                                       | Notifikasi workflow ke pemohon                                              | `/admin/audit`, riwayat pengajuan cuti                |
| Publish siklus kinerja, penilaian, kalibrasi, penutupan                                         | Notifikasi siklus dipublikasikan ke peserta; notifikasi workflow            | `/admin/audit`                                        |
| Ekspor diminta/siap/gagal                                                                       | Notifikasi bila dikonfigurasi; status di `/exports`                         | Peristiwa `/admin/audit` `/api/v1/exports`            |
| Perubahan profil/kata sandi/2FA                                                                 | Toast sukses; status keamanan diperbarui                                    | Peristiwa audit keamanan                              |
| Baca notifikasi                                                                                 | Jumlah badge lonceng berubah                                                | Tidak diharapkan peristiwa audit untuk status baca    |

:::

::: callout {type="note" title="Notifikasi berbasis template"}
Teks notifikasi berasal dari template tenant (`notification_templates`) dan template seed memakai locale `en` dan `id`. Bila tidak ada template aktif untuk kanal/locale, action tetap berhasil dan log audit tetap menjadi bukti. Jangan menganggap notifikasi yang tidak muncul sebagai mutasi gagal; periksa `/admin/audit` dan layar entitas.
:::
