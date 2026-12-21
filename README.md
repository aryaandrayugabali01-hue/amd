# AMD Quantum

Aplikasi dashboard keuangan mobile-first untuk domain `amd-quantum.my.id`.

## Menjalankan aplikasi

Persyaratan: Node.js yang kompatibel dengan Next.js 16 dan npm.

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

Pemeriksaan produksi:

```bash
npm run typecheck
npm run build
npm start
```

## Arah produk dan tampilan

- Brand: **AMD Quantum**.
- Aplikasi hanya dirancang untuk layar ponsel (320–480 CSS px). Pada layar desktop, tampilan tetap berupa kanvas ponsel terpusat.
- FinVault Dashboard menjadi referensi visual utama: kartu saldo, ringkasan, grafik, dan daftar aktivitas.
- Palet warna: navy `#001F3F`, silver `#C0C7D1`, neon cyan `#00E5FF`.
- Navigasi bawah: Beranda, Aktivitas, Profil.
- Rupiah digunakan untuk nominal fixture demo. Mata uang dan kontrak backend produksi masih perlu dikonfirmasi dari spesifikasi produk.

## Arsitektur

- Next.js App Router + React + TypeScript.
- Redux Toolkit dan React Redux untuk state lintas layar.
- `src/services/` menjadi batas service layer.
- `src/features/` menampung modul per fitur.
- `src/store/` mengelola state aplikasi.
- `src/components/layout/` berisi shell dan navigasi mobile.
- CSS native digunakan agar konfigurasi dan dependensi tetap sederhana.

## Simulator saldo

File `src/features/demo/demo-balance-simulator.ts` dihubungkan ke Redux melalui `src/services/demoBalanceService.ts` dan `src/store/Providers.tsx`.

- Saldo awal fixture: Rp12.450.000.
- Setiap 5 detik simulator menambahkan angka acak integer Rp10–Rp100.
- Tidak ada API harga pasar.
- Aktivitas dicatat di Redux selama sesi aplikasi dan tidak disimpan sebagai transaksi permanen.
- UI selalu menandai angka dengan label **SIMULASI DEMO**.

**Peringatan:** saldo dan kenaikan adalah data fiktif untuk pengujian antarmuka. Bukan profit investasi, bukan saldo riil, tidak dapat ditarik, dan tidak terhubung dengan ledger produksi.

## Status integrasi

Sudah tersedia: shell mobile, halaman dashboard, aktivitas, profil pratinjau, palet brand, Redux store, service simulator, dan navigasi bawah.

Belum tersedia: autentikasi, backend/API keuangan, penyimpanan database, transaksi deposit/withdrawal, data pasar, pengaturan akun produksi, serta deployment domain. Semua kontrak tersebut belum diketahui dan tidak dibuat-buat dalam frontend demo.
