# TUGAS UJIAN | AMD Quantum

**TUGAS UJIAN** adalah penanda akademik proyek ini. Hasil tugasnya adalah membangun **aplikasi investasi AMD Quantum**, bukan aplikasi administrasi sekolah.

AMD Quantum merupakan marketplace investasi dan dashboard akun mobile-first untuk domain `amd-quantum.my.id`. Kode proyek memuat autentikasi, katalog produk investasi, profil risiko, portfolio/subscription, wallet ledger, deposit QRIS Dipayuk, penarikan, dan panel Admin.

## Menjalankan aplikasi

Persyaratan lokal: Node.js 22 atau lebih baru dan npm.

1. Salin `.env.example` menjadi `.env.local`.
2. Isi database dan konfigurasi keamanan.
3. Jalankan:

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

Pemeriksaan:

```bash
npm run typecheck
npm run check:architecture
npm run build
npm start
```

## Ruang lingkup aplikasi investasi

- **Marketplace:** katalog produk dan informasi risiko yang berasal dari tabel produk aktual.
- **Member:** profil risiko, portfolio, permintaan subscription, saldo wallet aktual, riwayat aktivitas, deposit QRIS, dan pengajuan penarikan.
- **Admin:** review penarikan, pengaktifan/nonaktifkan akun, serta audit log tindakan Admin.
- **Pembukuan:** saldo berasal dari jurnal ledger server, bukan angka yang dihitung di browser.
- **Tampilan:** mobile-first; viewport perangkat dipakai oleh App Router dan Pages Router.

Produk, valuasi, dan subscription bukan data demo. Katalog publik hanya boleh menampilkan produk yang statusnya dibuka dan valuasinya sudah dipublikasikan serta disetujui.

## Penanda akademik

Identitas **TUGAS UJIAN** tampil pada metadata aplikasi, halaman utama, dan navbar halaman member/Admin. Nama produk tetap **AMD Quantum**.

## Autentikasi Google

Halaman `/masuk` dan `/daftar` memakai Google OpenID Connect server-side dengan state, nonce, PKCE, verifikasi tanda tangan ID token melalui Google JWKS, issuer, audience, expiry, serta email terverifikasi.

Variabel server:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `ADMIN_EMAILS`

Callback production: `https://amd-quantum.my.id/api/auth/google/callback`.

Role Admin hanya diberikan kepada email Google terverifikasi yang dimasukkan ke `ADMIN_EMAILS`. Pembuatan akun melalui Google dilakukan setelah token valid. Penautan Google ke akun email/password mensyaratkan email akun tersebut telah terverifikasi.

## Deposit QRIS Dipayuk

- API base: `https://www.dipayuk.com/api`.
- Pembuatan invoice menggunakan nominal, reference, callback URL, dan API key merchant.
- Checkout aplikasi menampilkan QRIS dan total tagihan.
- Webhook `POST /api/payments/dipayuk/webhook` memeriksa HMAC-SHA256 dari raw body melalui header `X-Dipay-Signature`.
- Hanya event `invoice.paid` dengan status, referensi, dan nominal yang cocok diproses.
- Callback diproses idempoten; saldo dicatat melalui double-entry ledger.
- Mode sandbox gateway tetap tersedia sebagai jalur uji pembayaran. Pembayaran sandbox tidak pernah mengkredit wallet produksi.

Variabel wajib: `DIPAYUK_API_KEY` (server-only; jangan gunakan prefix `NEXT_PUBLIC_`).

## Penarikan

Permintaan penarikan mencadangkan saldo melalui ledger. Admin dapat menyetujui, menolak, atau mencatat transfer selesai dengan referensi transfer. Status disetujui bukan bukti bahwa transfer bank telah dilakukan; transfer bank otomatis belum terintegrasi.

## Endpoint utama

Autentikasi:
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/google`, `GET /api/auth/google/callback`

Investasi:
- `GET /api/investments/products`
- `GET /api/investments/portfolio`
- `GET/PUT /api/investments/profile`
- `POST /api/investments/subscriptions`

Keuangan:
- `GET/POST /api/payments/deposit`
- `POST /api/payments/dipayuk/webhook`
- `GET/POST /api/cash-movements`
- `GET /api/finance/summary`
- `GET/POST /api/finance/transactions`

Admin:
- `GET /api/admin/withdrawals`
- `PATCH /api/admin/withdrawals/{requestId}`
- `GET /api/admin/users`
- `PATCH /api/admin/users/{userId}`
- `GET /api/admin/audit-logs`

Endpoint Admin memerlukan role Admin di server. Penonaktifan akun mencabut sesi pengguna.

## Penghapusan demo

Halaman saldo simulasi, penghasil kenaikan saldo acak, API contoh investasi, Redux demo state, dan tiga tabel `demo_*` dihapus dari produk.

- `/demo` dan `/api/investments/demo` harus menjawab HTTP 404.
- Migrasi `0003_demo_examples.sql` dipertahankan sebagai riwayat migrasi lama. Jangan menjalankannya secara terpisah atau mengulang seluruh migrasi pada database yang sudah terpasang.
- Migrasi `0010_remove_demo_examples.sql` menghapus tabel lama `demo_investor_activity`, `demo_investment_valuations`, dan `demo_investment_products`.
- Mode sandbox Dipayuk bukan simulasi saldo/keuntungan; mode tersebut tetap ditandai dan tidak mengkredit saldo.

## Database dan migrasi

Neon project: `twilight-unit-26412198`, database `amd_quantum`, branch `main`, PostgreSQL 17.

Urutan migrasi:
1. `0001_initial_finance.sql`
2. `0002_investment_ledger.sql`
3. `0003_demo_examples.sql` (legacy migration; dibersihkan oleh 0010)
4. `0004_google_admin_gateway.sql`
5. `0005_dipayuk_qris.sql`
6. `0006_google_oauth_transactions.sql`
7. `0007_withdrawal_reservation_ledger.sql`
8. `0008_dipayuk_settlement_validation.sql`
9. `0009_withdrawal_request_lock_order.sql`
10. `0010_remove_demo_examples.sql`
11. `0011_investment_product_approval.sql`

**Catatan audit 23 Desember 2026:** database Neon `main` yang diperiksa sudah mempunyai struktur sampai settlement QRIS dan withdrawal, tetapi definisi fungsi `create_withdrawal_request` masih memakai lock order lama. Migrasi 0009 belum tercermin di database tersebut. Migrasi 0009 dan 0010 harus diterapkan berurutan setelah validasi rilis. Database yang diperiksa masih memiliki tiga tabel demo hingga migrasi 0010 diterapkan.

Pada snapshot sebelum eksekusi Tahap 1, tabel registry migrasi belum tersedia. Registry dan runner ditambahkan dalam Tahap 1; lihat instruksi operasional di bawah.

## Status katalog pada audit terakhir

Pada pemeriksaan database 23 Desember 2026 terdapat tiga produk investasi di tabel aktual, semuanya berstatus `draft`, dan belum ada valuasi berstatus `published` yang disetujui. Karena itu katalog publik memang belum memiliki produk yang siap ditawarkan. Publikasi produk harus menunggu dokumen produk dan valuasi yang sah; jangan mengganti status hanya agar kartu produk muncul.

## Konfigurasi Vercel

Variabel produksi diatur pada Vercel Project Settings → Environment Variables:
- `DATABASE_URL`
- `SESSION_SECRET` (minimal 32 byte acak, berbeda per environment)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
- `ADMIN_EMAILS`
- `DIPAYUK_API_KEY`

Semua kredensial tetap server-only. Jangan commit file `.env` atau nilai rahasia.

## Struktur aplikasi

- `src/app/`: App Router untuk autentikasi, dashboard, Admin, API, deposit, withdrawal, profil, dan halaman member.
- `src/pages/`: Pages Router untuk landing page dan halaman legacy yang masih dipakai.
- `src/features/`: fitur member, investasi, Admin, dan transaksi.
- `src/components/`: komponen UI bersama.
- `src/lib/server/`: autentikasi, session, database, dan kontrol keamanan.
- `database/migrations/`: perubahan skema database berurutan.

Kedua router masih dipakai. Layout root keduanya wajib mempertahankan kontrak viewport yang sama sampai konsolidasi router selesai.

## Validasi sebelum rilis

1. `npm run typecheck`, `npm run check:architecture`, dan `npm run build` harus lulus.
2. CI harus memastikan halaman demo tidak tersedia dan route investasi/auth/keuangan tetap terjaga.
3. Migrasi 0009 dan 0010 harus diterapkan serta diverifikasi pada Neon sebelum kode yang bergantung padanya dirilis.
4. Google sign-in, invoice QRIS, webhook sandbox/live, saldo ledger, penarikan, review Admin, dan riwayat transaksi harus diuji ujung-ke-ujung.
5. Deployment Vercel harus memakai Node.js yang sama dengan versi CI dan runtime lokal.


## Eksekusi Tahap 1

- Runner \`scripts/migrate.mjs\` mencatat versi, checksum SHA-256, waktu, durasi, dan baseline pada \`schema_migrations\`. Ia memakai advisory lock PostgreSQL, transaksi per migrasi, dan menolak checksum yang berubah.
- Baseline skema lama memverifikasi objek inti migrasi \`0001–0008\` sebelum menandai historinya.
- Jalankan status dengan \`AMD_DATABASE_TARGET=test npm run migrate\`. Terapkan pada database baru dengan \`AMD_DATABASE_TARGET=test npm run migrate -- --apply\`. Pada skema lama gunakan \`AMD_DATABASE_TARGET=test npm run migrate -- --baseline --apply\` setelah memverifikasi branch database.
- Target production memerlukan dua flag eksplisit \`--allow-production --backup-confirmed\`; backup dan persetujuan tetap harus diverifikasi sebelum menjalankan perintah.
- Migration \`0011\` menambah persetujuan produk. Katalog dan endpoint subscription mensyaratkan produk \`open\`, approver, waktu persetujuan, serta valuasi published yang disetujui.
- Produk aktual tetap tersimpan. Pada snapshot uji tidak ada valuasi published, sehingga belum ada produk yang layak dipublikasikan.

Pengujian migrasi Tahap 1 dilakukan pada Neon branch terisolasi. Database \`main\` dan production tidak dimigrasikan dalam pekerjaan ini.
