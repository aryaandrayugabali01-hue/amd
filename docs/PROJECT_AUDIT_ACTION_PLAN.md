# AMD Quantum — Audit dan daftar kerja perbaikan

**Snapshot audit:** 23 Desember 2026  
**Identitas akademik:** TUGAS UJIAN  
**Produk tugas:** aplikasi investasi AMD Quantum  
**Repo:** `aryaandrayugabali01-hue/amd`  
**Database yang diperiksa:** Neon project `twilight-unit-26412198`, database `amd_quantum`, branch `main`  
**Deployment yang diperiksa:** Vercel project `amd-quantum`, target production commit `bb1c6bc8a6eaea1e5bab8cfe9aa5542bf749f8ae`

## 1. Kesimpulan utama

Gejala perubahan A merusak B, lalu perbaikan B menghidupkan A dan C, bukan disebabkan satu bug tunggal. Akar masalah yang terkonfirmasi adalah kombinasi:

1. Perubahan fitur tidak dibatasi berdasarkan domain. Satu rangkaian PR menyentuh transaksi, database, layout, autentikasi, Admin, dan CI sekaligus.
2. Kontrak antar-router dan styling global belum diperlakukan sebagai kontrak wajib. App Router dan Pages Router memakai dua root layout yang berbeda, sementara keduanya mengimpor CSS global yang sama.
3. CI berisi banyak pencarian teks yang rapuh dan bahkan mewajibkan halaman demo tetap tersedia. Typecheck dan build dapat lulus walau alur bisnis nyata belum diuji.
4. Versi skema database tidak dicatat dalam tabel migration registry. Kode dapat berganti lebih cepat daripada fungsi SQL di database.
5. Tes concurrency untuk alur withdrawal belum dipaksa berjalan sebelum perubahan diterima.

Perbaikan harus dilakukan bertahap per domain dan setiap perubahan harus menjalankan tes terhadap domain yang disentuh serta domain tetangganya.

## 2. Temuan terkonfirmasi

| ID | Area | Bukti saat audit | Dampak |
|---|---|---|---|
| A-01 | Demo aplikasi | Route `/demo`, API `/api/investments/demo`, simulator saldo acak, Redux slice, service, dan komponen demo masih ada sebelum patch ini. | UI simulasi dapat disalahartikan sebagai fungsi produk. |
| A-02 | Data demo | Database memiliki `demo_investment_products` (3 baris), `demo_investment_valuations` (9 baris), dan `demo_investor_activity` (3 baris). | Data demo tetap ada di database sampai migrasi 0010 diterapkan. |
| A-03 | Withdrawal lock | Definisi `create_withdrawal_request` di Neon main masih mengunci wallet sebelum request row. Migrasi 0009 di branch memperbaiki urutan lock. | Retry bersamaan dengan review Admin dapat mengalami deadlock. |
| A-04 | CI | Pada PR #21, typecheck dan build lulus, tetapi step smoke test berhenti setelah pemeriksaan halaman awal. Workflow sebelumnya juga mengharuskan `/demo` HTTP 200. | Build hijau tidak membuktikan alur pengguna dan pemeriksaan source bisa gagal tanpa diagnosis tepat. |
| A-05 | Router | Landing memakai Pages Router; dashboard, auth, Admin, dan API memakai App Router. Kedua root memasang mobile viewport masing-masing. | Perubahan layout hanya pada satu router dapat menghasilkan layar berbeda. |
| A-06 | CSS | `globals.css` dipakai lintas router dan sebelumnya berisi banyak selector khusus layar demo. | Perubahan selector global dapat mengubah halaman lain. |
| A-07 | Katalog investasi | Tiga produk aktual ada di tabel `investment_products`, seluruhnya `draft`; valuasi published yang disetujui berjumlah 0. | Katalog publik belum memiliki produk yang siap ditawarkan. |
| A-08 | Migration tracking | Database tidak memiliki tabel registry versi migrasi. | Sulit memastikan migrasi mana yang sudah diterapkan dan mencegah replay. |
| A-09 | Versi Node | Vercel project tercatat memakai Node `26.x`; dokumentasi dan CI memakai Node 22. | Hasil build lokal/CI dan runtime/deployment dapat berbeda. |
| A-10 | Data operasional | Tabel audit Admin tersedia tetapi belum memiliki baris pada snapshot. Tidak ada withdrawal request atau subscription pada snapshot. | Belum ada bukti operasional untuk membuktikan alur review dan portfolio sudah berjalan dari ujung ke ujung. |

## 3. Perubahan yang disiapkan dalam patch ini

- Memasang label **TUGAS UJIAN** pada metadata aplikasi, halaman utama, dan navbar.
- Mempertahankan AMD Quantum sebagai aplikasi investasi.
- Menghapus halaman dashboard saldo simulasi, simulator kenaikan acak, API demo investasi, state Redux demo, dan file service yang hanya dipakai demo.
- Menghapus selector CSS khusus demo; class status withdrawal Admin diganti menjadi `pending-review-tag`.
- Menghapus dependency Redux yang hanya melayani simulator.
- Menambahkan migration 0010 untuk menghapus tiga tabel demo lama.
- Mengganti CI route smoke yang mensyaratkan `/demo` dengan pemeriksaan 404 dan pemeriksaan kontrak arsitektur.
- Memperbarui README dan menyimpan daftar kerja audit ini di repo.

Migration 0003 dipertahankan sebagai riwayat instalasi lama. Migration 0010 menghapus tabel dan datanya saat urutan migrasi dijalankan. Mode sandbox gateway Dipayuk tetap dipertahankan sebagai jalur pengujian pembayaran yang tidak boleh mengkredit wallet.

## 4. Daftar tugas perbaikan terarah

### P0 — Gerbang wajib sebelum menyatakan siap produksi

| ID | Tugas | Langkah terarah | Kriteria selesai |
|---|---|---|---|
| P0-01 | Terapkan migration database yang tertinggal | Terapkan 0009, lalu 0010, pada database target setelah backup/snapshot dan pemeriksaan dependency. | `create_withdrawal_request` menunjukkan lock order baru; tiga tabel `demo_*` tidak ada; saldo dan tabel akun/transaksi tetap utuh. |
| P0-02 | Migration registry | Tambahkan `schema_migrations` berisi version, name, checksum, applied_at dan runner dengan advisory lock. Buat prosedur baseline yang memverifikasi skema existing sebelum menandai migrasi lama. | Migrasi tidak dapat diterapkan dua kali; status database bisa diperiksa; checksum berubah menghasilkan error, bukan replay diam-diam. |
| P0-03 | Validasi katalog investasi | Tetapkan aturan dokumen produk, minimum investasi, risiko, tanggal buka/tutup, sumber valuasi, approval, dan published NAV. | Produk publik hanya muncul ketika seluruh persyaratan terpenuhi; belum ada produk palsu yang dibuat agar katalog tampak penuh. |
| P0-04 | Sinkronisasi runtime | Samakan Node Vercel, CI, dan dokumentasi; gunakan Node 22 untuk semua environment sampai versi package dinaikkan secara terencana. | Versi Node yang dipakai Vercel cocok dengan versi CI; build dan smoke test lulus pada versi yang sama. |
| P0-05 | Rahasia server | Rotasi kredensial yang pernah tersimpan di file environment yang dibagikan; pastikan nilai baru hanya berada pada Vercel/secret store dan tidak pernah masuk bundle browser. | Tidak ada nilai rahasia dalam repo, log, HTML, atau client bundle; OAuth dan gateway memakai credential hasil rotasi. |

### P1 — Keutuhan alur bisnis

| ID | Tugas | Langkah terarah | Kriteria selesai |
|---|---|---|---|
| P1-01 | Google OAuth end-to-end | Uji akun Google baru, akun Google lama, akun password yang sudah terverifikasi, email belum terverifikasi, pembatalan, state replay, nonce salah, redirect mismatch, akun nonaktif, dan session persistence. | Satu klik Google menghasilkan daftar atau login sesuai keadaan akun; dashboard tetap dalam viewport mobile; tidak ada sesi ganda/invalid. |
| P1-02 | Email/password dan session | Uji register, login, logout, rate limit, session expiry/revoke, dan halaman protected route dengan DB test. | Cookie hanya HttpOnly, session tersimpan, revoke berlaku, dan semua API private menolak guest. |
| P1-03 | Deposit QRIS | Uji invoice baru, retry response hilang, idempotency key sama, invoice kedaluwarsa, signature salah, nominal salah, reference salah, callback duplikat, sandbox, dan live. | Satu pembayaran valid menghasilkan satu jurnal; sandbox tidak pernah menambah saldo; callback invalid tidak mengubah ledger. |
| P1-04 | Ledger wallet | Uji jurnal debit/credit seimbang, saldo tersedia/reserved, replay, settlement, dan rekonsiliasi nominal gateway. | Saldo berasal hanya dari jurnal posted; tidak ada perubahan saldo dari input browser atau status pending. |
| P1-05 | Withdrawal dan concurrency | Jalankan dua withdrawal paralel, retry dengan key sama, Admin approve/reject/settle paralel, dan simulasi deadlock. | Tidak ada saldo negatif atau reservasi ganda; reject mengembalikan dana satu kali; settle mencatat jurnal satu kali. |
| P1-06 | Riwayat transaksi | Cocokkan sumber deposit, withdrawal, refund, dan finance note dengan state ledger serta urutan waktu. | Riwayat tidak menandai pending sebagai dana masuk/keluar; nominal dan status sama dengan endpoint sumber. |
| P1-07 | Subscription investasi | Uji profil risiko, minimum amount, product open/closed, retry idempotent, duplikasi pending, approval, funding, aktivasi, dan valuasi. | Subscription tercatat sekali; produk yang ditutup tidak menerima request baru; replay request lama mengembalikan hasil yang sama. |
| P1-08 | Admin dan audit trail | Uji role server-side, user disable/re-enable, review withdrawal, audit log untuk setiap mutasi, dan akses non-admin. | Non-admin selalu ditolak; semua mutasi penting tercatat dengan actor, target, action, timestamp, dan detail aman. |

### P2 — Pencegahan regresi dan konsistensi UI

| ID | Tugas | Langkah terarah | Kriteria selesai |
|---|---|---|---|
| P2-01 | Konsolidasi router | Pindahkan landing ke App Router atau tetapkan batas kepemilikan route tertulis; jangan membuat path yang sama pada dua router. | Satu sumber route per URL; semua redirect dan metadata diuji. |
| P2-02 | Kontrak viewport | Pertahankan satu aturan viewport untuk App Router dan Pages Router hingga migrasi selesai; uji lebar 320, 360, 390, dan 430 CSS px. | Tidak ada desktop canvas, horizontal scroll, header/footer keluar layar, atau perubahan lebar saat login. |
| P2-03 | CSS isolation | Pindahkan selector khusus fitur ke stylesheet fitur atau CSS module; larang aturan global untuk class generik yang dipakai banyak fitur. | Perubahan satu komponen tidak mengubah halaman lain tanpa snapshot/regression test yang memperlihatkan dampaknya. |
| P2-04 | Test pyramid | Tambahkan unit test untuk helper/idempotency, integration test DB pada branch terisolasi, lalu browser test untuk auth dan transaksi. | CI menguji perilaku, bukan hanya string source; failure melaporkan test dan assertion yang tepat. |
| P2-05 | Batas PR | Batasi satu PR pada satu domain utama. Perubahan lintas domain harus menyertakan impact matrix dan tes untuk setiap domain. | Perbaikan A tidak menyentuh B/C tanpa bukti; PR mudah di-review dan di-rollback. |
| P2-06 | Dokumentasi & status | Perbarui README setelah setiap migrasi, route, environment, atau perubahan status rilis. | Dokumentasi sesuai code, DB, dan konfigurasi Vercel; tidak ada instruksi migrasi yang kedaluwarsa. |

## 5. Prosedur wajib setiap kali ada perbaikan

1. Catat gejala, halaman/endpoint, expected behavior, actual behavior, dan langkah reproduksi.
2. Tentukan domain pemilik perubahan serta daftar dependensi yang terdampak: auth, UI, API, DB, payment, ledger, Admin, atau deployment.
3. Buat patch minimal pada branch terpisah; jangan mengubah domain lain tanpa kebutuhan yang tercatat.
4. Jalankan typecheck, architecture contracts, build, unit/integration yang relevan, lalu smoke test rute yang terdampak.
5. Uji halaman tetangga dan alur sebelumnya, bukan hanya halaman yang diperbaiki.
6. Jika skema berubah, gunakan migrasi append-only; uji pada database branch/snapshot dan catat version/checksum.
7. Merge/deploy hanya setelah seluruh CI lulus; setelah deploy jalankan smoke test live dan pantau error.
8. Jika test gagal, perbaiki sumber kegagalan. Jangan menghapus assertion hanya supaya pipeline hijau.

## 6. Matriks dampak minimum

| Domain yang diubah | Domain yang wajib diuji ulang |
|---|---|
| CSS, layout, navbar | Landing, login, daftar, dashboard, deposit, withdrawal, aktivitas, profil, Admin, semua viewport. |
| Auth/session | Google OAuth baru/lama, password login, logout, protected pages, API private, Admin guard. |
| Deposit/webhook | QRIS, callback, ledger, saldo, riwayat transaksi, sandbox/live, retry. |
| Withdrawal/ledger | saldo, reserved balance, duplicate retry, reject/refund, approve, settle, Admin audit, riwayat. |
| Produk/valuasi/subscription | katalog, risiko, minimum amount, pending request, approval, portfolio, valuasi. |
| Migrasi database | fungsi SQL, constraints, indexes, API yang menggunakan tabel/fungsi, migration status, rollback. |
| Runtime/deployment | build, environment variables, OAuth callback domain, domain custom, smoke test live. |

## 7. Gerbang rilis

Aplikasi belum boleh diberi status stabil sampai seluruh syarat berikut terpenuhi:

- Halaman dan API demo mengembalikan 404; tiga tabel demo tidak ada setelah migration 0010.
- Produk publik hanya berasal dari katalog aktual yang telah diotorisasi dan memiliki valuasi approved/published.
- Google auth, email/password, session, deposit QRIS, webhook, ledger, withdrawal, subscription, Admin, dan riwayat lulus tes alur lengkap.
- Mobile viewport konsisten pada seluruh route App Router dan Pages Router.
- Migration registry menunjukkan status database secara tepat; migrasi 0009 dan 0010 tercatat.
- CI lulus dari branch yang akan dirilis; deployment produksi menunjukkan commit yang sama; live smoke test lulus.

**Status:** perubahan label dan penghapusan modul demo sedang disiapkan dalam branch pemeriksaan. Migrasi database 0009/0010 dan tugas P0–P2 di atas tetap memerlukan validasi masing-masing sebelum aplikasi dinyatakan stabil.


## 8. Eksekusi Tahap 1 — 23 Desember 2026

### Implementasi yang masuk ke branch PR #21

- Runner migrasi: registry \`schema_migrations\`, checksum SHA-256, advisory lock, transaksi per migrasi, checksum validation, dan baseline eksplisit untuk skema lama \`0001–0008\`.
- Guard runner menolak penerapan bila \`AMD_DATABASE_TARGET\` belum ditentukan. Target production juga memerlukan \`--allow-production\` dan \`--backup-confirmed\`.
- Migrasi \`0011_investment_product_approval.sql\` menambahkan approver dan waktu persetujuan pada produk; status \`open\` mensyaratkan keduanya.
- Katalog publik dan subscription API hanya menerima produk approved/open dengan valuasi approved/published. Kartu draft/pra-peluncuran tidak lagi ditampilkan di member area; baris produk aktual tidak dihapus.
- Node.js Vercel diselaraskan ke \`22.x\`, sedangkan GitHub Actions mengunci versi melalui \`.nvmrc\`.
- CI menambahkan migration contract tests dan katalog/regression tests. Label **TUGAS UJIAN** dipertahankan.

### Uji Neon branch terisolasi

Branch test: \`amd-stage1-migration-test-20261223\` (\`br-summer-cloud-bihwkjl2\`), dibuat dari snapshot \`main\` sebelum perubahan. Baseline \`0001–0008\` dicatat, kemudian \`0009\`, \`0010\`, dan \`0011\` berhasil diterapkan.

| Pemeriksaan | Sebelum | Sesudah |
|---|---:|---:|
| Akun pengguna | 3 | 3 |
| Produk investasi aktual | 3 | 3 |
| Valuasi investasi aktual | 0 | 0 |
| Subscription investasi | 0 | 0 |
| Ledger accounts | 3 | 3 |
| Ledger entries | 3 | 3 |
| Ledger journals | 1 | 1 |
| Tabel demo produk | 3 baris | tabel tidak ada |
| Tabel demo valuasi | 9 baris | tabel tidak ada |
| Tabel aktivitas demo | 3 baris | tabel tidak ada |

Registry uji berisi 11 versi, dengan 8 baseline dan migrasi 0009–0011 tercatat. Fungsi withdrawal berhasil diperbarui; pemeriksaan urutan lock memastikan row request dikunci sebelum wallet dan guard idempotency tetap ada. Constraint approval berhasil menolak perubahan produk draft ke status open tanpa approver. Jumlah produk yang dapat dipublikasikan saat uji adalah 0 karena tidak ada valuasi approved/published.

Query pembanding setelah migrasi menunjukkan database \`main\` tetap tidak berubah: 3 akun, 3 produk aktual, 0 valuasi, 0 subscription, 3 ledger accounts, 3 ledger entries, 1 journal; registry tetap belum ada dan tiga tabel demo masih ada pada main. Tidak ada perubahan database utama atau production.

### Environment dan tindakan keamanan tersisa

Pemeriksaan Vercel dilakukan tanpa dekripsi secret. Nama key production: \`DATABASE_URL\`, \`SESSION_SECRET\`, \`GOOGLE_CLIENT_ID\`, \`GOOGLE_CLIENT_SECRET\`, \`GOOGLE_REDIRECT_URI\`, \`ADMIN_EMAILS\`, \`DIPAYUK_API_KEY\`. Preview tercatat memiliki \`DATABASE_URL\`, \`SESSION_SECRET\`, \`GOOGLE_CLIENT_ID\`, dan \`GOOGLE_CLIENT_SECRET\`.

Satu entri \`DATABASE_URL\` dan satu entri \`SESSION_SECRET\` tercatat pada target production sekaligus preview. Target URL aktual serta nilai/validitas secret **belum diketahui**, karena nilainya tidak didekripsi. Tindakan lanjutan:

1. Pisahkan \`DATABASE_URL\` dan \`SESSION_SECRET\` untuk preview, lalu arahkan preview ke Neon test branch, bukan database production.
2. Rotasi database credential, session secret, Google client secret, dan Dipayuk API key jika pernah tersimpan di file environment yang dibagikan; koordinasikan sesi, OAuth callback, serta gateway sebelum mencabut key lama.
3. Daftarkan callback Google OAuth khusus preview dan gunakan key Dipayuk sandbox terpisah.
4. Verifikasi credential aktif dan pencabutan credential lama melalui Google Cloud dan Dipayuk.
5. Audit akses least-privilege pada GitHub, Vercel, dan Neon.

### Status rilis

Penerapan database main/production tetap ditahan sampai backup tervalidasi dan persetujuan eksplisit. GitHub Actions CI run #237 (run ID 51368125120) berhasil: typecheck, architecture checks, migration contract tests, catalog regression tests, production build, serta route/security smoke tests semuanya success. Preview deployment Vercel untuk commit perbaikan kode `d4597fa` berstatus READY. Status check Vercel pada head dokumentasi terbaru `308dc89` menunjukkan batas kuota build harian (`build-rate-limit`), bukan kegagalan build. Node runtime Vercel terkonfirmasi `22.x`.
