# AMD Quantum

Marketplace investasi dan dashboard member mobile-first. Satu-satunya domain aplikasi: **https://amd-quantum.my.id**.

## Menjalankan aplikasi

Persyaratan: Node.js 22.x dan npm.

1. Salin `.env.example` menjadi `.env.local`.
2. Isi konfigurasi database dan layanan server.
3. Jalankan:

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

Pemeriksaan sebelum rilis:

```bash
npm run typecheck
npm run build
npm start
```

## Fitur dan alur

- **Marketplace:** halaman utama menampilkan katalog produk yang berstatus `open` dan mempunyai valuasi berstatus `published` yang telah disetujui.
- **Member:** dashboard, profil risiko, portofolio, pengajuan investasi, saldo wallet, riwayat transaksi, deposit QRIS, dan pengajuan penarikan.
- **Admin:** penerbitan valuasi resmi Basic/Pro/VIP, pembukaan penawaran setelah valuasi published, pemeriksaan penarikan, persetujuan/penolakan, pencatatan referensi transfer, kontrol status akun, dan audit log.
- **Ledger:** saldo wallet dihitung dari jurnal ledger server. Browser tidak menentukan saldo atau settlement.
- **Kalkulator alokasi:** membaca saldo tersedia dari jurnal berstatus `posted`; perhitungan tidak membuat jurnal dan tidak memindahkan dana.
- **Mobile UI:** App Router dan Pages Router memakai wrapper viewport perangkat yang sama. Dashboard member menggunakan layout satu kolom pada handset.

## Autentikasi

Halaman kanonis:
- `/masuk`
- `/daftar`

Google OpenID Connect berjalan di server dengan state, nonce, PKCE, verifikasi ID token, issuer, audience, expiry, dan email terverifikasi. Akun Google baru dibuat otomatis setelah identitas tervalidasi. Callback berhasil diarahkan ke `/dashboard`.

Endpoint:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/google`
- `GET /api/auth/google/callback`

Role Admin diberikan di server berdasarkan email Google terverifikasi yang tercantum pada `ADMIN_EMAILS`.

## Deposit QRIS dan penarikan

Deposit:
- `GET/POST /api/payments/deposit`
- `POST /api/payments/dipayuk/webhook`
- Provider API: `https://www.dipayuk.com/api`
- Webhook memeriksa tanda tangan HMAC-SHA256 dari raw body melalui header `X-Dipay-Signature`.
- Wallet dikreditkan melalui settlement ledger setelah callback valid.
- Kunci idempotensi dipertahankan untuk retry dari operasi yang sama selama sesi halaman tetap aktif.

Penarikan:
- `GET/POST /api/cash-movements`
- `GET /api/admin/withdrawals`
- `PATCH /api/admin/withdrawals/{requestId}`
- Dana dicadangkan melalui ledger. Status persetujuan Admin berbeda dari status transfer selesai. Transfer bank otomatis belum terintegrasi.

## Katalog dan investasi

Endpoint:
- `GET /api/admin/investment-products` (Admin)
- `POST /api/admin/investment-products/{productId}/valuation` (Admin)
- `GET /api/investments/products`
- `GET /api/investments/portfolio`
- `GET /api/wallet/balance` membaca saldo aktual dari akun ledger `wallet_available` dengan jurnal berstatus `posted`.
- `GET/PUT /api/investments/profile`
- `POST /api/investments/subscriptions`

Katalog API menampilkan produk Basic, Pro, dan VIP setelah diterbitkan. Admin memasukkan NAV/unit, nilai aset, tanggal, metodologi, dan referensi dokumen pada tab Produk. Publikasi membuat snapshot valuasi berstatus `published`, menyimpan `approved_by` dan audit log, menandai valuasi sebelumnya `superseded`, lalu mengubah status produk `draft` menjadi `open` secara atomik. Server memeriksa status produk, tanggal penawaran, valuasi yang disetujui, minimum nominal, profil risiko, saldo wallet aktual, dan kunci idempotensi saat menerima pengajuan. Kalkulator memakai saldo wallet dari ledger `posted` dan tidak menulis jurnal. Pengajuan investasi saat ini baru berstatus `pending_review`; debet atau reservasi dana investasi belum dijalankan, sehingga pengajuan bukan bukti dana telah diinvestasikan.

## Route lama

- `/login` diarahkan ke `/masuk`.
- `/investasi` diarahkan ke halaman utama.
- `/dana` diarahkan ke `/deposit`.
- Halaman dan API saldo simulasi lama sudah dihapus. `/demo` dan `/api/investments/demo` tidak lagi menjadi fitur aplikasi.

Migrasi historis `0003_demo_examples.sql` tetap berada dalam urutan migrasi database. Penghapusan kode aplikasi ini **tidak** menghapus tabel demo yang mungkin masih ada pada database; perubahan database memerlukan audit dan migrasi tersendiri.

## Konfigurasi server

Variabel utama:
- `DATABASE_URL`: pooled connection string Neon PostgreSQL.
- `SESSION_SECRET`: minimal 32 byte acak; gunakan nilai berbeda untuk setiap environment.
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`: production `https://amd-quantum.my.id/api/auth/google/callback`.
- `ADMIN_EMAILS`: email Google terverifikasi yang diberi role Admin, dipisahkan koma.
- `DIPAYUK_API_KEY`: API key merchant Dipayuk.

Semua kredensial bersifat server-only. Jangan menyimpan nilai rahasia dalam repository atau variabel berawalan `NEXT_PUBLIC_`.

Contoh konfigurasi juga tersedia pada:
- `.env.example`
- `deployment/vercel.env.example`

## Database dan migrasi

Database menggunakan Neon PostgreSQL. File migrasi yang tersedia berada di `database/migrations/` dan harus dijalankan berurutan sesuai keadaan schema database.

| Migrasi | Fungsi |
|---|---|
| `0001_initial_finance.sql` | akun, sesi, rate limit, dan transaksi dasar |
| `0002_investment_ledger.sql` | profil investor, produk, valuasi, subscription, penarikan, ledger |
| `0003_demo_examples.sql` | data contoh historis yang terisolasi |
| `0004_google_admin_gateway.sql` | role, Google identity, audit Admin, payment intent, gateway event |
| `0005_dipayuk_qris.sql` | settlement QRIS, wallet, ledger fee |
| `0006_google_oauth_transactions.sql` | state, nonce, dan PKCE Google OAuth tersimpan di server |
| `0007_withdrawal_reservation_ledger.sql` | reservasi saldo dan settlement penarikan |
| `0008_dipayuk_settlement_validation.sql` | validasi net dan fee gateway |
| `0009_google_oauth_callback_idempotency.sql` | status callback OAuth untuk menangani callback berulang |
| `0010_quantum_catalog.sql` | katalog awal Basic, Pro, VIP; produk terlihat tetapi berstatus draft |
| `0011_publish_quantum_catalog.sql` | menerbitkan tiga produk yang disetujui ke katalog tanpa membuka penawaran |
| `0012_valuation_publication.sql` | fungsi publikasi valuasi Admin yang membuka penawaran secara atomik dan mencatat audit log |

Periksa keadaan database dan backup sebelum menjalankan migrasi. Jangan mengulang migrasi historis pada database yang sudah pernah dimigrasikan.

## Struktur kode

- `src/app/`: App Router, halaman member/Admin, dan API route.
- `src/pages/`: landing page serta halaman deposit/withdraw legacy yang memakai komponen fitur bersama.
- `src/features/`: implementasi UI per fitur.
- `src/components/`: komponen UI dan layout bersama.
- `src/lib/`: formatter, idempotency helper, dan helper server.
- `src/services/server/`: aturan bisnis katalog, profil risiko, subscription, dan portofolio.
- `src/styles/`: token tema dan stylesheet global.
- `database/migrations/`: riwayat perubahan schema.
- `.github/workflows/ci.yml`: typecheck, production build, route dan auth smoke test.

`/dashboard` adalah halaman member yang dilindungi sesi dan menggunakan `InvestmentsScreen`. `/deposit` dan `/withdraw` menggunakan `CashMovementScreen` dengan arah transaksi berbeda.
