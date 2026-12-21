# AMD Quantum

Aplikasi dashboard keuangan mobile-first untuk domain `amd-quantum.my.id`.

## Menjalankan aplikasi

Persyaratan: Node.js 22 atau lebih baru dan npm.

1. Salin `.env.example` menjadi `.env.local`.
2. Isi `DATABASE_URL` dari database Neon AMD Quantum dan buat `SESSION_SECRET` acak minimal 32 byte.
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

## Database

Database PostgreSQL AMD Quantum tersimpan pada project Neon tersendiri:
- Project: `AMD Quantum`
- Project ID: `twilight-unit-26412198`
- Database: `amd_quantum`
- Branch: `main`
- Region: `aws-ap-southeast-1`
- PostgreSQL: 17

Skema ada pada `database/migrations/0001_initial_finance.sql` dan sudah diterapkan:
- `app_users`: akun dan password hash.
- `app_sessions`: sesi server-side, token hanya disimpan dalam bentuk hash.
- `auth_rate_limits`: pembatas percobaan login dan pendaftaran.
- `finance_transactions`: catatan pemasukan/pengeluaran yang dimiliki per akun.

## Autentikasi

Endpoint:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Password di-hash dengan Node.js scrypt. Sesi memakai token acak, hash token disimpan di PostgreSQL, dan browser menerima cookie HttpOnly, SameSite=Lax. Pendaftaran dan login memiliki pembatas percobaan. Operasi mutasi memeriksa Origin dan Content-Type JSON.

## Backend keuangan

Endpoint:
- `GET /api/finance/summary`
- `GET /api/finance/transactions`
- `POST /api/finance/transactions`

Catatan memakai unit rupiah integer dan setiap transaksi terikat pada user yang sedang login. Ringkasan saldo dihitung dari total pemasukan dikurangi total pengeluaran. Kunci idempotensi mencegah request yang sama tercatat dua kali.

**Definisi produk tahap ini:** buku kas pribadi. Catatan pemasukan/pengeluaran tidak memindahkan uang, tidak tersambung dengan rekening bank, bukan deposit/withdrawal, dan bukan bukti dana tersedia.

## Simulator demo

Halaman simulasi dipisah ke `/demo`. Simulator hanya aktif di halaman demo, tidak dijalankan pada dashboard akun, tidak memanggil API pasar, dan tidak menulis transaksi ke PostgreSQL.

## Tampilan

- Brand: AMD Quantum.
- Mobile-only: satu kolom, lebar fokus 320–480 CSS px.
- Warna: navy `#001F3F`, silver `#C0C7D1`, neon cyan `#00E5FF`.
- Navigasi bawah: Beranda, Aktivitas, Profil.

## Environment

`.env.example` memuat nama variabel yang diperlukan. Jangan memasukkan nilai rahasia ke repository.

Di hosting, atur:
- `DATABASE_URL`: connection string PostgreSQL Neon untuk database `amd_quantum`.
- `SESSION_SECRET`: nilai acak rahasia minimal 32 byte.

Contoh membuat secret:

```bash
openssl rand -hex 32
```

Domain custom `amd-quantum.my.id` akan disambungkan setelah penyiapan aplikasi dan backend selesai.

## Hal yang belum tersedia

- Verifikasi email dan pemulihan kata sandi karena provider email belum ditentukan.
- MFA dan pengelolaan perangkat/sesi dari UI.
- Integrasi rekening bank, payment gateway, deposit/withdrawal, dan rekonsiliasi.
- Peran admin dan moderasi akun.
- Deployment production dan domain custom.
