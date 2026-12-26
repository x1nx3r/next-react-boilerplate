# Indeks Auditor {#auditor-index}

Pencarian cepat panduan Auditor: rute, key laporan, aksi, token izin, kode
error dan konsep utama dengan tautan ke bagian rincian.

## Indeks halaman dan rute {#auditor-index-routes}

- **`/admin/audit`** — log audit; lihat [Layar log audit](#auditor-screen-audit) dan [Alur log audit](#auditor-wf-audit-log).
- **`/admin/roles`**, **`/admin/roles/[id]`** — katalog dan detail peran; lihat [Alur identitas](#auditor-wf-identity).
- **`/admin/users`** — akun identitas; lihat [Field Pengguna](#auditor-screen-users).
- **`/admin/access`** — terlarang (403); lihat [Rute terlarang](#auditor-forbidden-routes).
- **`/approvals`**, **`/approvals/[id]`** — terlarang (403/404).
- **`/attendance`**, **`/attendance/days`**, **`/attendance/corrections`**, **`/attendance/exceptions`** — konteks kehadiran; lihat [Layar kehadiran](#auditor-screen-attendance).
- **`/dashboard`** — dasbor; lihat [Field dasbor](#auditor-screen-dashboard).
- **`/exports`** — pusat job ekspor; lihat [Field Ekspor](#auditor-screen-exports).
- **`/hiring/vacancies`**, **`/hiring/vacancies/[id]`**, **`/hiring/pipeline`**, **`/hiring/candidates`**, **`/hiring/candidates/[id]`**, **`/hiring/interviews`**, **`/hiring/offers`** — baca rekrutmen; lihat [Layar rekrutmen](#auditor-screen-hiring).
- **`/me/attendance`**, **`/me/attendance/corrections`**, **`/me/leave`**, **`/me/payslips`**, **`/me/profile`** — swalayan; lihat [Field kehadiran saya](#tbl-screen-me-attendance).
- **`/notifications`** — notifikasi sendiri; lihat [Field notifikasi](#auditor-screen-notifications).
- **`/organization`** — pohon organisasi, posisi, master; lihat [Layar organisasi](#auditor-screen-org).
- **`/payroll`**, **`/payroll/runs/[id]`**, **`/payroll/adjustments`**, **`/payroll/payslips`**, **`/payroll/payslips/[id]`**, **`/payslips/[id]`** — baca penggajian; lihat [Layar penggajian](#auditor-screen-payroll).
- **`/people`**, **`/people/[id]`** — direktori dan profil bermasker; lihat [Alur direktori](#auditor-wf-directory).
- **`/performance/my`**, **`/performance/competency`**, **`/performance/career`** — baca kinerja; lihat [Layar kinerja](#auditor-screen-performance).
- **`/performance`**, **`/performance/cycles/[id]`**, **`/performance/team`**, **`/performance/development`**, **`/performance/competency?tab=frameworks`**, **`/performance/my?tab=self`** — terlarang (403).
- **`/reports`**, **`/reports/[key]`** — katalog dan detail laporan; lihat [Field detail laporan](#auditor-screen-report-detail).
- **`/settings`** (redirect), **`/settings/profile`**, **`/settings/password`**, **`/settings/appearance`**, **`/settings/security`** — pengaturan akun; lihat [Layar pengaturan](#auditor-screen-settings).

## Indeks key laporan {#auditor-index-reports}

- **`audit.events`** — laporan ekspor audit; [Alur ekspor audit](#auditor-wf-audit-export).
- **`attendance.recap`** — rekap kehadiran; [Referensi laporan](#auditor-wf-report-reference).
- **`employee.directory`** — laporan direktori bermasker; [Gambar direktori](#fig-auditor-report-directory).
- **`employee.headcount`** — agregat headcount bulanan; [Gambar headcount](#fig-auditor-report-headcount).
- **`hiring.candidates`** — daftar kandidat dengan kolom kontak; [Kolom laporan](#auditor-screen-report-detail).
- **`hiring.pipeline`** — jumlah pipeline rekrutmen.
- **`identity.access_review`** — pengguna, peran dan cakupan; [Gambar tinjauan akses](#fig-auditor-report-identity).
- **`leave.balances`** — saldo cuti; [Gambar saldo cuti](#fig-auditor-report-leave-balances).
- **`leave.recap`** — rekap permintaan cuti.
- **`payroll.summary`** — ringkasan penggajian dengan kolom gaji dihilangkan; [Gambar ringkasan penggajian](#fig-auditor-report-payroll-summary).
- **`payroll.variance`** — varians penggajian dengan kolom nominal dihilangkan.
- **`performance.competency_gap`** — laporan gap kompetensi.
- **`performance.rating_distribution`** — laporan distribusi rating.

## Indeks aksi dan izin {#auditor-index-actions}

- **`createExportDownloadTokenAction`** — token unduhan 5 menit; [Aksi](#auditor-action-matrix).
- **`createSavedViewAction`**, **`updateSavedViewAction`**, **`deleteSavedViewAction`** — tampilan tersimpan; [Tampilan tersimpan](#auditor-wf-views).
- **`markNotificationReadAction`**, **`markAllNotificationsReadAction`** — notifikasi; [Alur notifikasi](#auditor-wf-notifications).
- **`refreshIdentityUsersAction`** — segarkan daftar Pengguna; [Alur identitas](#auditor-wf-identity).
- **`requestExportAction`** — antre job ekspor; [Alur ekspor](#auditor-wf-exports).
- **`setLocale`** — simpan cookie `locale`; [Masuk dan orientasi](#auditor-wf-start).
- **`updateProfileAction`** — profil akun sendiri; [Alur pengaturan](#auditor-wf-settings).
- **`hris.audit.read`** — log audit dan daftar ekspor; [Token izin](#auditor-permission-tokens).
- **`hris.report.export`** + **`hris.export`** — ekspor dan ekspor sensitif; [Referensi laporan](#auditor-wf-report-reference).
- **`hris.statutory.view`**, **`hris.salary.view`** — field yang tidak dimiliki Auditor; [Masking](#auditor-ts-masking).

## Indeks error dan konsep {#auditor-index-concepts}

- **403 Access denied** — [Pemecahan masalah 403](#auditor-ts-403).
- **`EXPORT_EXPIRED`**, **`EXPORT_NOT_READY`**, **`URL_EXPIRED`** — [Error ekspor](#tbl-ts-error-codes-2).
- **`FILTER_NOT_ALLOWED`**, **`RANGE_TOO_LARGE`**, **`REPORT_NOT_FOUND`** — [Error validasi](#tbl-ts-error-codes-1).
- **`FORBIDDEN_SCOPE`**, **`TENANT_SCOPE_VIOLATION`** — [Cakupan 403](#auditor-ts-403).
- **Masking**, **grup field**, **statutori**, **bank**, **gaji** — [Glosarium](#auditor-glossary) dan [Masking](#auditor-ts-masking).
- **Kode peran `HRIS-ROLE-011`**, **akun demo**, **cakupan TENANT** — [Fakta peran](#auditor-facts).
- **Audit event**, **job ekspor**, **tampilan tersimpan**, **token unduhan** — [Glosarium Auditor](#auditor-glossary) dan [glosarium bersama](#glossary).
