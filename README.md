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

Deposit ditangani oleh payment gateway. Deposit tidak masuk antrean persetujuan admin. Provider gateway belum dipilih atau dikonfigurasi; endpoint checkout menolak membuat pembayaran sampai adapter provider tersedia.

## Google login dan pendaftaran

Halaman `/masuk` dan `/daftar` menyediakan tombol Google. Kedua alur menggunakan Google OpenID Connect server-side dengan state, nonce, PKCE, verifikasi tanda tangan ID token via Google JWKS, issuer, audience, expiry, dan email terverifikasi.

Pengguna yang sudah memiliki akun dapat menghubungkan identitas Google dengan akun menggunakan email terverifikasi yang sama.

Konfigurasi:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`

Callback URL production:
`https://amd-quantum.my.id/api/auth/google/callback`

Callback URL lokal:
`http://localhost:3000/api/auth/google/callback`

Daftarkan callback yang sesuai di Google Cloud Console pada OAuth Client ID. Kredensial OAuth belum disediakan di repository dan harus ditambahkan melalui environment hosting.

Role admin hanya diberikan kepada email Google terverifikasi yang dicantumkan di `ADMIN_EMAILS` (pisahkan dengan koma). Pendaftaran email/password biasa tidak dapat memberikan role admin. Contoh:

```env
ADMIN_EMAILS=admin@example.com
```

Jangan masukkan secret ke repository.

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
- `POST /api/payments/deposit`: jalur checkout gateway; belum aktif sampai adapter provider disiapkan.
- `GET/POST /api/cash-movements`: riwayat dan pengajuan penarikan pengguna.
- `GET /api/admin/withdrawals`
- `PATCH /api/admin/withdrawals/{requestId}`: approve, reject, atau tandai settled setelah referensi transfer dimasukkan.

Kontrol pengguna:
- `GET /api/admin/users`
- `PATCH /api/admin/users/{userId}`: aktifkan/nonaktifkan akun.
- Endpoint admin memerlukan role admin di server. Nonaktifkan akun akan mencabut semua sesi pengguna.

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

Data demo disimpan di tabel `demo_*` dan membawa label `CONTOH DEMO`. Data ini tidak digunakan dalam perhitungan saldo atau portofolio aktual.

## Ledger dan status operasional

Fungsi `post_ledger_journal` memeriksa keseimbangan debit/kredit, kepemilikan akun, dan idempotensi. Permintaan subscription dan penarikan tidak otomatis memindahkan dana atau memposting jurnal. Penarikan yang disetujui baru bisa ditandai selesai setelah transfer aktual dilakukan dan referensinya dimasukkan admin.

## Environment

`.env.example` mencantumkan semua nama variabel:
- `DATABASE_URL`
- `SESSION_SECRET`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `ADMIN_EMAILS`
- `PAYMENT_GATEWAY_PROVIDER`

## Status yang belum aktif

- Google OAuth: kode sudah ada, tetapi kredensial OAuth belum diatur.
- Panel admin: kode dan API sudah ada, tetapi admin pertama belum ditetapkan di `ADMIN_EMAILS`.
- Deposit: skema payment intent dan endpoint handoff sudah disiapkan, tetapi provider/adapter checkout dan webhook belum ditentukan.
- Penyelesaian transfer withdrawal: admin dapat mencatat referensi transfer; bank transfer otomatis belum terintegrasi.
- Valuasi: hanya angka dengan status published dan persetujuan admin sistem yang akan masuk portofolio. Data pasar dan proses penerbitan valuasi aktual belum dikonfigurasi.
- Deployment production dan domain custom belum dilakukan.

## Tampilan

- Mobile-first, satu kolom, lebar fokus 320–480 CSS px.
- Navy `#001F3F`, silver `#C0C7D1`, neon cyan `#00E5FF`.
- Navigasi bawah: Beranda, Aktivitas, Profil.
