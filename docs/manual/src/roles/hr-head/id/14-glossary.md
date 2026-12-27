# Glosarium peran Kepala HR {#hr-head-glossary}

Istilah khusus peran Kepala HR dan layar yang dipakainya. Istilah bersama ada di [glosarium bersama](#glossary).

::: glossary
Cakupan COMPANY :: Batas akses yang membatasi data ke perusahaan pengguna yang masuk; data dari perusahaan/tenant lain mengembalikan `/403` atau tidak ditemukan.
Profil karyawan :: Data person + employment yang dilihat di `/people/[id]` pada tab Profile, Timeline, Documents, Onboarding; field yang dikendalikan employment berubah melalui peristiwa bertanggal efektif.
Peristiwa employment :: Perubahan bertanggal efektif (promosi, transfer, perubahan manajer, kontrak, status, resignasi, dan sejenisnya) yang dicatat di timeline dan diterapkan langsung, terjadwal, atau lewat persetujuan.
Gerbang aktivasi onboarding :: Aturan yang memblokir aktivasi preboarding selama tugas onboarding wajib belum selesai atau di-waive.
Dokumen karyawan :: File berversi (kontrak, SK, sertifikat) yang dilampirkan ke karyawan; dokumen sensitif memiliki badge Sensitive dan unduhan memakai token bertanda tangan.
Situs kerja :: Lokasi perusahaan dengan timezone dan geofence opsional (latitude, longitude, radius) untuk memvalidasi absen.
Shift :: Jendela waktu kerja bernama (`HH:MM` mulai/selesai, lintas tengah malam opsional, istirahat, dan toleransi terlambat) yang direferensikan jadwal.
Jadwal kerja :: Penugasan karyawan bertanggal efektif ke shift dan hari kerja.
Hari kehadiran :: Catatan kehadiran harian terhitung dengan clock-in/out, menit kerja, menit terlambat, dan status hari (Present, Late, Absent, Leave, Holiday, Exception, Pending).
Pengecualian kehadiran :: Missing check-in atau missing check-out yang terdeteksi dan perlu ditinjau.
Koreksi kehadiran :: Pengajuan perbaikan absen hilang/salah; berstatus Pending, Approved/Rejected/Returned/Cancelled dan dapat dibuat massal dengan `hris.attendance.correction.admin`.
Saldo cuti :: Total entitlement/used/pending/available per karyawan, jenis cuti, dan tahun yang tampil di `/me/leave`, laporan, dan API cuti.
Override cuti :: Izin (`hris.leave.override`) yang memungkinkan approver membatalkan/meng-override pengajuan cuti dengan alasan, melewati batas pemohon biasa.
Jenis cuti :: Kategori cuti terkonfigurasi (Annual, Sick, Unpaid di seed) dengan unit, flag paid, akrual, kuota, carry-forward, lampiran, dan dampak payroll; dikelola lewat `/api/v1/leave/types`.
Penyesuaian saldo cuti :: Koreksi saldo manual (`hris.leave.balance.adjust`) lewat `/api/v1/leave/adjustments`; tanpa layar UI di build ini.
Pusat persetujuan :: Antrean kerja `/approvals` yang menampilkan tugas workflow cuti dan koreksi kehadiran milik aktor, dengan filter pending/completed dan halaman detail/keputusan.
Workflow instance :: Proses persetujuan tahan lama dengan tugas, aksi, dan status (`IN_REVIEW`, `APPROVED`, `REJECTED`, `RETURNED`, `COMPLETED`, `CANCELLED`) yang tampil di `/approvals/[id]`.
Siklus kinerja :: Periode review terkonfigurasi dengan perusahaan, tanggal, frekuensi, skala rating, bobot KPI/kompetensi, dan switch 360/kalibrasi; bergerak Draft → Published → In progress → Calibration → Finalized → Closed.
Sasaran (goal) :: Tujuan karyawan dengan bobot, target, unit, metode pengukuran, dan definisi perilaku, berversi saat target berubah.
Penilaian (assessment) :: Review self, manager, atau peer yang menilai sasaran; skor mentah terkunci setelah dikirim.
Kalibrasi :: Penyesuaian rating kalibrasi dan catatan review sambil mempertahankan skor mentah (`hris.performance.calibrate`).
Kerangka kompetensi :: Kumpulan kompetensi bernama dengan level opsional; dapat dikloning dari template SHINE.
Pemetaan kompetensi :: Level yang diharapkan dan flag required yang menghubungkan kompetensi ke posisi; diperlukan untuk menghitung celah.
Celah kompetensi :: Selisih antara level yang diharapkan dan level saat ini; data tidak lengkap ditandai Incomplete, bukan nilai karangan.
Rencana pengembangan :: Rencana pertumbuhan karyawan berisi item aksi dengan target date, success measure, dan kompetensi opsional; Draft → Submitted (workflow) → Active → Completed/Closed.
Jalur karier :: Kumpulan peran berikutnya dan kriteria kesiapan terkonfigurasi dari posisi atau job family; hanya deskriptif.
Kesiapan promosi :: Tampilan deskriptif (tidak pernah otomatis) atas rating kinerja, masa kerja, rencana pengembangan terbuka, dan celah kompetensi terhadap jalur karier.
Slip gaji :: Pernyataan gaji yang dihasilkan dengan gross, potongan, net, status, dan dokumen opsional; hanya baca bagi Kepala HR.
Tampilan tersimpan :: Kombinasi filter laporan bernama, pribadi atau shared, yang disimpan per pengguna dan laporan.
Job ekspor :: Ekstrak CSV atau HTML asinkron yang diminta dari laporan atau `/exports`; queued, running, ready, failed, atau expired; unduhan memakai URL bertanda tangan yang kedaluwarsa.
Field tersamar :: Field yang disembunyikan untuk peran/cakupan aktor dan dirender `••••` dengan pemberitahuan field tersamar.
Event audit :: Catatan immutable append-only atas aktivitas sensitif yang dilihat di `/admin/audit` atau laporan `audit.events`.
Kemampuan API-only :: Operasi berbasis izin tanpa layar di build ini (jenis cuti, penyesuaian saldo, definisi workflow, reporting assignment, konversi hiring), dapat dijangkau lewat `/api/v1`.
Kepala HR (HRD) :: Akun operasi SDM bercakupan perusahaan yang didokumentasikan di sini; menggabungkan peran sistem Admin HR `HRIS-ROLE-003` dengan peran tenant `LEAVE_HR_HEAD` (55 token izin unik) dan memakai akun demo hasil seed `hr.head@example.com`.
LEAVE_HR_HEAD :: Peran khusus tenant (`Leave HR Head`) yang hanya berisi `hris.leave.approve`; dipegang `hr.head@example.com` bersama `HRIS-ROLE-003` dan diselesaikan sebagai tingkat persetujuan cuti `HR_HEAD`.
Tingkat HR_HEAD :: Langkah persetujuan cuti opsional ketiga dari `LEAVE.approval_tiers = [..., "HR_HEAD"]`; pencarian perannya menyelesaikan pemegang aktif `LEAVE_HR_HEAD`. Tingkat bawaan hasil seed adalah `MANAGER` dan `HRD`.
Aktor LEAVE_HR_HEAD khusus persetujuan :: Pengguna hipotetis yang hanya ditugaskan `LEAVE_HR_HEAD` (1 token izin, `hris.leave.approve`); berbeda dari Kepala HR hasil seed, akun ini tidak dapat membaca cuti/kehadiran, memutuskan koreksi kehadiran, atau memakai layar Admin HR.
Delegasi persetujuan :: Penugasan tugas penyetuju ke pengguna tenant aktif lain untuk jendela waktu tertentu (`workflow_delegations`); delegasi melihat tugas tertunda pemberi delegasi dan keputusan mencatat `delegatedFromUserId`. Kepala HR dapat menerima delegasi tetapi tidak dapat membuat atau mengakhiri (`hris.workflow.delegate` tidak ada).
Keputusan koreksi kehadiran :: Menyetujui/menolak/mengembalikan koreksi kehadiran tertunda melalui `/corrections/[correctionId]/decision` (`hris.attendance.correction.approve`); Kepala HR hasil seed memegang token ini dan `.admin`.
