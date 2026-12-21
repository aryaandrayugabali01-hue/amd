# AMD Quantum

Aplikasi investasi dan dashboard keuangan mobile-first untuk domain `amd-quantum.my.id`.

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

## Database AMD Quantum

Database PostgreSQL tersimpan pada project Neon tersendiri:
- Project: `AMD Quantum`
- Project ID: `twilight-unit-26412198`
- Database: `amd_quantum`
- Branch: `main`
- Region: `aws-ap-southeast-1`
- PostgreSQL: 17

Migrasi:
- `0001_initial_finance.sql`: pengguna, sesi, pembatas percobaan auth, dan transaksi pembukuan.
- `0002_investment_ledger.sql`: profil investor, produk, subscription, valuasi, permintaan deposit/withdrawal, akun ledger, jurnal, dan entri double-entry.
- `0003_demo_examples.sql`: tabel terpisah dan seed data contoh untuk UI preview.

Tabel demo menggunakan prefix `demo_` dan label `CONTOH DEMO`. Tabel demo tidak digunakan untuk menghitung saldo akun, portofolio, transaksi, atau ledger aktual.

## Autentikasi

Endpoint:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Password di-hash dengan Node.js scrypt. Sesi menggunakan token acak; hash token disimpan di PostgreSQL, sementara browser menerima cookie HttpOnly dan SameSite=Lax. Pendaftaran dan login memiliki pembatas percobaan. Request mutasi memeriksa Origin dan Content-Type JSON.

## Pembukuan keuangan pribadi

Endpoint:
- `GET /api/finance/summary`
- `GET /api/finance/transactions`
- `POST /api/finance/transactions`

Nominal disimpan sebagai integer rupiah. Semua transaksi terikat pada user yang sedang login. Ringkasan dihitung dari total pemasukan dikurangi pengeluaran.

## Modul investasi

Halaman:
- `/investasi`: katalog produk aktual dan area contoh demo terpisah.
- `/profil-risiko`: preferensi toleransi risiko, pengalaman, horizon, dan pengakuan risiko.
- `/dana`: pengajuan deposit dan penarikan.
- `/demo`: dashboard simulasi lama, terpisah dari data aktual.

Endpoint:
- `GET /api/investments/products`: hanya produk aktual dengan status open.
- `GET /api/investments/portfolio`: portofolio milik pengguna yang login.
- `GET /api/investments/profile` dan `PUT /api/investments/profile`.
- `POST /api/investments/subscriptions`: membuat permintaan subscription, status awal `pending_review`.
- `GET /api/investments/demo`: katalog, valuasi, dan aktivitas investor contoh.
- `GET /api/cash-movements` dan `POST /api/cash-movements`.

Pemeriksaan kesesuaian risiko membatasi produk berdasarkan profil yang tercatat. Permintaan subscription dan perpindahan dana tidak mengubah saldo saat dibuat; keduanya menunggu pemeriksaan operasional.

## Double-entry ledger

`src/lib/server/ledger.ts` menyediakan layanan server-side untuk jurnal seimbang. Fungsi PostgreSQL `post_ledger_journal`:
- menolak jurnal yang tidak seimbang;
- mewajibkan minimal dua entri;
- memvalidasi kepemilikan akun;
- mencegah posting ganda melalui idempotency key.

Ledger hanya digunakan setelah kejadian operasional yang benar-benar terverifikasi. Tidak tersedia endpoint publik untuk posting ledger, persetujuan admin, atau settlement otomatis. Permintaan pending tidak boleh diposting ke ledger.

## Data CONTOH DEMO

Tiga contoh produk, valuasi, dan aktivitas investor disediakan untuk menilai tampilan:
- Contoh Pendapatan Tetap: contoh perubahan unit +1,20%.
- Contoh Portofolio Seimbang: contoh perubahan unit +2,80%.
- Contoh Pertumbuhan: contoh perubahan unit -2,50%.

Angka, investor contoh, profit/loss, produk, dan waktu aktivitas bersifat fiktif dan ditampilkan dengan label `CONTOH DEMO`. Data tersebut bukan produk/penawaran, investor, transaksi, atau kinerja aktual.

## Tampilan

- Brand: AMD Quantum.
- Mobile-only, satu kolom, lebar fokus 320–480 CSS px.
- Warna: navy `#001F3F`, silver `#C0C7D1`, neon cyan `#00E5FF`.
- Navigasi bawah: Beranda, Investasi, Aktivitas, Profil.

## Environment dan deployment

`.env.example` memuat variabel yang diperlukan. Jangan menyimpan secret ke repository.

Atur pada hosting:
- `DATABASE_URL`: connection string Neon untuk database `amd_quantum`.
- `SESSION_SECRET`: nilai acak rahasia minimal 32 byte.

Buat secret dengan:

```bash
openssl rand -hex 32
```

Domain custom `amd-quantum.my.id` akan dihubungkan setelah konfigurasi hosting, variabel rahasia, dan pengujian alur produksi selesai.

## Belum tersedia

- Verifikasi email, reset password, MFA, dan manajemen sesi dari UI.
- Admin console untuk review produk, valuasi, subscription, permintaan deposit/withdrawal, dan jurnal.
- Payment gateway, integrasi rekening, webhook, rekonsiliasi, dan settlement.
- Data valuasi pasar/asset yang sah serta sumber data resmi.
- Deployment production dan domain custom.

Produk aktual tidak ditampilkan sampai melalui proses pengisian data dan persetujuan. Contoh demo tidak dapat dibeli atau disubscribe.


## Admin operations

Panel Admin tersedia pada `/admin` untuk akun dengan role database `admin`.

- Review deposit dan withdrawal: pending, approve/reject, catatan pemeriksaan, dan audit trail.
- Kontrol akun user: daftar hingga 300 akun terbaru, aktifkan/nonaktifkan akses, dan cabut sesi aktif saat akun dinonaktifkan.
- Admin hanya dapat mengelola pengguna dengan role `user`; akun Admin lain tidak ditampilkan/dikelola melalui menu user.

### Migrasi dan pemberian role Admin

1. Jalankan `database/migrations/0004_admin_roles_and_cash_review.sql` pada database AMD Quantum.
2. Daftarkan akun yang akan dijadikan Admin melalui halaman pendaftaran biasa.
3. Jalankan perintah pada lingkungan server/administrasi yang memiliki `DATABASE_URL`:

```bash
npm run admin:grant -- admin@example.com
```

Ganti alamat contoh dengan email akun yang sudah terdaftar. Role diberikan melalui database; tidak ada password default atau kredensial Admin yang ditanam di repository.

Persetujuan permintaan dana tidak sama dengan settlement. Status `approved` belum memposting ledger atau mengubah saldo. Settlement memerlukan verifikasi penerimaan/pembayaran aktual dan pencatatan double-entry yang terpisah.
