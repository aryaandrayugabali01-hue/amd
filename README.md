# AMD Quantum

Marketplace investasi dan dashboard akun mobile-first untuk domain `amd-quantum.my.id`.

## Menjalankan aplikasi

Persyaratan: Node.js 22 atau lebih baru dan npm.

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
npm run build
npm start
```

## Arsitektur produk

Halaman utama `/` langsung menampilkan marketplace:
- Produk investasi dan informasi risiko.
- Valuasi yang telah dipublikasikan dan disetujui.
- Portofolio serta subscription milik investor.
- Data contoh terpisah dengan label CONTOH DEMO.

Produk, valuasi, dan subscription tidak dikelola dari panel admin.

Panel admin `/admin` hanya untuk:
- Memeriksa permintaan penarikan.
- Menyetujui atau menolak permintaan penarikan.
- Mencatat referensi transfer untuk menandai penarikan selesai.
- Mengaktifkan atau menonaktifkan akun pengguna.

## Login Google

Halaman `/masuk` dan `/daftar` menyediakan Google OpenID Connect server-side dengan state, nonce, PKCE, verifikasi tanda tangan ID token via Google JWKS, issuer, audience, expiry, dan email terverifikasi.

Konfigurasi:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `ADMIN_EMAILS`

Callback production:
`https://amd-quantum.my.id/api/auth/google/callback`

Callback lokal:
`http://localhost:3000/api/auth/google/callback`

Role admin hanya diberikan kepada email Google terverifikasi yang dicantumkan di `ADMIN_EMAILS` (pisahkan dengan koma). Pendaftaran email/password biasa tidak dapat memberikan role admin. Jangan masukkan secret ke repository.

Akun Google yang belum pernah masuk dibuat otomatis setelah verifikasi token. Akun email/password yang belum memiliki `email_verified_at` tidak ditautkan otomatis hanya berdasarkan kecocokan alamat email; pengguna tetap dapat masuk dengan kata sandi. Penautan akun terverifikasi saja yang diizinkan.

## Deposit QRIS Dipayuk

Deposit memakai API resmi yang didokumentasikan Dipayuk:
- API base: `https://www.dipayuk.com/api`
- Create invoice: `GET /create` dengan amount, ref, callback_url dan API key.
- Layar checkout internal hanya menampilkan QRIS dari `qris_image` dan total tagihan dari `total`; checkout tidak menampilkan branding atau tombol gateway.
- Webhook: `POST /api/payments/dipayuk/webhook`.
- Header callback: `X-Dipay-Signature`, diverifikasi sebagai HMAC-SHA256 dari raw request body menggunakan API key merchant.
- Hanya event `invoice.paid` dengan status paid, reference dan nominal yang cocok yang diproses.
- Callback duplikat ditolak secara idempoten.
- Pembayaran sandbox disimpan sebagai simulasi dan tidak mengkredit saldo.
- Saldo tersedia dibukukan melalui double-entry ledger. Biaya gateway dicatat sebagai expense ketika hasil settlement gateway lebih rendah dari nominal yang dikreditkan.

Environment wajib:
- `DIPAYUK_API_KEY` (server-only, jangan gunakan prefix `NEXT_PUBLIC_`).

Callback URL yang dikirim saat membuat tagihan mengikuti origin aplikasi yang menerima permintaan, sehingga preview dan production memiliki callback masing-masing.

Skema payment intent, event gateway dan fungsi settlement ditambahkan pada migrasi `0005_dipayuk_qris.sql`. Migrasi `0008_dipayuk_settlement_validation.sql` mewajibkan `net + fee` sama persis dengan nominal pokok deposit sebelum wallet dikreditkan.

Panel admin tetap tidak menangani deposit. Penarikan tetap melalui alur admin yang sudah ada; persetujuan dan pencatatan referensi transfer bukan transfer bank otomatis.

## Urutan rilis database dan aplikasi

1. Pastikan migrasi `0001` sampai `0006` telah diterapkan, termasuk `0006_google_oauth_transactions.sql`.
2. Terapkan `0007_withdrawal_reservation_ledger.sql` untuk alur reservasi dan settlement penarikan.
3. Terapkan `0008_dipayuk_settlement_validation.sql` untuk rekonsiliasi deposit.
4. Terapkan `0009_withdrawal_request_lock_order.sql` untuk konsistensi lock pengajuan penarikan dan review Admin.
5. Setelah migrasi berhasil, verifikasi environment Vercel lalu deploy commit `main`.
6. Jalankan smoke test: login, saldo wallet, invoice QRIS, callback live/sandbox, riwayat deposit, penarikan tidak melebihi saldo, penolakan mengembalikan saldo, dan settlement Admin.

## Endpoint utama

Autentikasi:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/google`
- `GET /api/auth/google/callback`

Investasi:
- `GET /api/investments/products`
- `GET /api/investments/portfolio`
- `GET/PUT /api/investments/profile`
- `POST /api/investments/subscriptions`
- `GET /api/investments/demo`

Deposit dan penarikan:
- `GET/POST /api/payments/deposit`: riwayat/saldo serta pembuatan invoice QRIS.
- `POST /api/payments/dipayuk/webhook`: callback settlement Dipayuk.
- `GET/POST /api/cash-movements`: riwayat dan pengajuan penarikan pengguna.
- `GET /api/admin/withdrawals`
- `PATCH /api/admin/withdrawals/{requestId}`: approve, reject, atau tandai settled setelah referensi transfer dimasukkan.

Kontrol pengguna:
- `GET /api/admin/users`
- `PATCH /api/admin/users/{userId}`: aktifkan/nonaktifkan akun.
- `GET /api/admin/audit-logs`: riwayat tindakan Admin terbaru, hanya untuk role Admin.
- Endpoint admin memerlukan role admin di server. Nonaktifkan akun akan mencabut semua sesi pengguna.

## Konfigurasi Vercel

File referensi variabel produksi tersedia pada `deployment/vercel.env.example`. Isi nilai rahasia di Vercel Project Settings → Environment Variables (Production, Preview hanya bila diperlukan):
- `DATABASE_URL`: pooled connection string dari Neon untuk database `amd_quantum`.
- `SESSION_SECRET`: minimal 32 byte acak; gunakan nilai yang berbeda per environment.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`: OAuth Google. Redirect production harus persis `https://amd-quantum.my.id/api/auth/google/callback` dan didaftarkan pada Google OAuth client.
- `ADMIN_EMAILS`: daftar email Google terverifikasi yang diberi role Admin, dipisahkan koma.
- `DIPAYUK_API_KEY`: API key merchant Dipayuk untuk invoice QRIS dan verifikasi webhook.

`NODE_ENV` disediakan otomatis oleh Vercel. Tidak ada variabel `NEXT_PUBLIC_*` yang dibutuhkan; semua kredensial di atas harus tetap server-only. Jangan commit file `.env` atau mengisi placeholder ke environment produksi.

## Database Neon

Project:
- Project ID: `twilight-unit-26412198`
- Database: `amd_quantum`
- Branch: `main`
- Region: `aws-ap-southeast-1`
- PostgreSQL 17

Migrasi:
- `0001_initial_finance.sql`: akun, sesi, rate limit, dan catatan transaksi.
- `0002_investment_ledger.sql`: profil investor, produk, subscription, valuasi, penarikan, dan double-entry ledger.
- `0003_demo_examples.sql`: contoh produk, valuasi, dan investor yang terisolasi.
- `0004_google_admin_gateway.sql`: role, Google identity, audit admin, payment intent, dan gateway event.
- `0005_dipayuk_qris.sql`: settlement QRIS, saldo wallet, dan ledger fee.
- `0006_google_oauth_transactions.sql`: penyimpanan state, nonce, dan PKCE Google OAuth di server.
- `0007_withdrawal_reservation_ledger.sql`: reservasi saldo withdrawal, pengembalian dana saat ditolak, dan jurnal settlement saat Admin mencatat transfer selesai.
- `0008_dipayuk_settlement_validation.sql`: validasi rekonsiliasi net dan fee gateway sebelum kredit wallet.
- `0009_withdrawal_request_lock_order.sql`: urutan lock konsisten untuk mencegah deadlock saat retry penarikan dan review Admin.

Data demo disimpan di tabel `demo_*` dan membawa label `CONTOH DEMO`. Data ini tidak digunakan dalam perhitungan saldo atau portofolio aktual.

## Status operasional

- Google OAuth: kode sudah ada, tetapi kredensial OAuth harus tersedia di environment.
- Admin: email Google terverifikasi harus dicantumkan di `ADMIN_EMAILS`.
- Deposit: adapter Dipayuk tersedia; API key merchant dan migrasi 0005 serta 0008 diperlukan untuk settlement QRIS.
- Withdrawal: endpoint aplikasi telah memanggil fungsi reservasi dan review ledger; fungsi tersebut tersedia setelah migrasi `0007_withdrawal_reservation_ledger.sql` diterapkan. Migrasi `0009_withdrawal_request_lock_order.sql` memperbaiki urutan lock untuk operasi bersamaan. Penolakan mengembalikan dana ke wallet; Admin hanya menandai selesai setelah transfer manual dilakukan dan referensinya dicatat. Bank transfer otomatis belum terintegrasi.
- Produk dan valuasi aktual: katalog tetap hanya menampilkan produk dan valuasi aktual yang telah dipublikasikan dan disetujui.
- Deployment production dan domain custom harus diverifikasi pada project Vercel.

## Tampilan

- Mobile-first, satu kolom, lebar fokus 320–480 CSS px.
- Navy `#001F3F`, silver `#C0C7D1`, neon cyan `#00E5FF`.
- Navigasi bawah: Beranda, Aktivitas, Profil.


## Struktur aplikasi

Antarmuka halaman menggunakan Next.js Pages Router pada `src/pages/`:
- `index.jsx`: marketplace/landing.
- `login.jsx`: login.
- `dashboard.jsx`: dashboard investor.
- `deposit.jsx`: checkout Dipayuk.
- `withdraw.jsx`: pengajuan penarikan.

Komponen bersama berada di `src/components/` dan stylesheet utama berada di
`src/styles/globals.css`. API, webhook, halaman Admin, dan rute App Router
yang sudah ada tetap berada di `src/app/`. Aplikasi memakai kedua router
Next.js secara berdampingan; jalur halaman tidak diduplikasi.

`ProfitTicker` membaca saldo tersedia dari endpoint wallet aktual
`GET /api/payments/deposit`. Nilainya tidak dibuat dari animasi atau data demo.
