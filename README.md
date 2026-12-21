# AMD Quantum

Fondasi frontend aplikasi AMD Quantum untuk domain `amd-quantum.my.id`.

## Arah produk dan batas tampilan

- Aplikasi dirancang **khusus untuk layar ponsel**. Acuan layout utama: lebar 320–480 CSS px, satu kolom, kontrol ramah sentuhan, dan penggunaan ruang yang mengutamakan konten.
- Pada layar desktop, preview aplikasi tetap ditampilkan sebagai kanvas ponsel terpusat. Tidak dibuat dashboard desktop atau layout multi-kolom desktop.
- **FinVault Dashboard** menjadi referensi utama visual dashboard keuangan: hierarki saldo/overview, ringkasan pemasukan dan pengeluaran, grafik arus kas, kategori, kartu informasi, dan daftar transaksi.
- FinVault hanya menjadi referensi visual dan pola penyajian informasi. Mock data, klaim AI, hasil prediksi, dan simulasi aksi dari repo referensi tidak dianggap sebagai data atau fitur AMD Quantum.
- Brand aplikasi ditetapkan sebagai **AMD Quantum** melalui satu sumber konfigurasi di `src/config/brand.ts`.
- Palet dominan ditetapkan: navy `#001F3F`, silver `#C0C7D1`, dan neon cyan `#00E5FF`; token global berada di `src/styles/theme.css`.
- Mata uang, satuan saldo, dan daftar modul final AMD Quantum belum ditetapkan dalam repo.

## Pola arsitektur

Pola pemisahan aplikasi mengikuti pendekatan **3D Bharat Investment Dashboard**: App Router, state terpusat, domain types, hooks, dan service layer terpisah.

Rencana stack:
- Next.js App Router
- React + TypeScript
- Redux Toolkit untuk state lintas halaman dan status async
- Tailwind CSS dan komponen UI yang konsisten untuk implementasi mobile
- Recharts hanya untuk grafik yang benar-benar didukung oleh data aplikasi

Versi paket akan dipilih dan dikunci saat scaffold aplikasi dibuat, berdasarkan kompatibilitas runtime/deployment AMD Quantum.

## Struktur frontend yang dituju

```text
src/
  app/
    (mobile)/
      dashboard/
      transactions/
      profile/
    layout.tsx
    globals.css
  components/
    layout/
    navigation/
    dashboard/
    transactions/
    ui/
  features/
    dashboard/
    transactions/
    account/
  hooks/
  services/
    base.ts
    dashboardService.ts
    transactionService.ts
    accountService.ts
  store/
    index.ts
    hooks.ts
    slices/
  types/
  lib/
  mocks/
```

Struktur halaman dan nama modul di atas adalah kerangka awal. Modul yang tidak sesuai dengan kebutuhan produk final akan disesuaikan sebelum implementasi fiturnya.

## Kontrak pemisahan frontend dan service layer

1. Komponen halaman hanya menangani tampilan, interaksi, dan pemanggilan hooks. Komponen tidak memuat URL API atau logika akses database.
2. Hooks menghubungkan halaman dengan Redux Toolkit dan service. State async memiliki status `idle/loading/succeeded/failed`, pesan error yang aman ditampilkan, dan penanganan request yang lebih baru agar hasil request lama tidak menimpa state terbaru.
3. Service layer menjadi satu-satunya lapisan yang mengakses API. `base.ts` menangani konfigurasi request, serialisasi, parsing respons, dan normalisasi error.
4. Types mendefinisikan kontrak request/response. Perubahan kontrak backend dilakukan pada service/types, bukan disebar ke komponen.
5. Mock adapter, bila diperlukan untuk preview UI, ditempatkan terpisah di `mocks/` dan tidak boleh disamarkan sebagai transaksi atau saldo produksi.
6. Simulasi kenaikan saldo hanya untuk preview/demo, wajib menampilkan label `SIMULASI DEMO`, dan tidak boleh terhubung ke akun atau ledger produksi.
6. Semua tindakan yang mengubah saldo atau transaksi harus menunggu kontrak backend, validasi server, dan mekanisme otorisasi yang resmi.

## Brand dan tema visual

- Nama brand antarmuka: **AMD Quantum**. Komponen mengambil nama dari `src/config/brand.ts`.
- Warna utama: navy `#001F3F`.
- Aksen silver: `#C0C7D1`.
- Aksen neon cyan: `#00E5FF`.
- Token CSS disediakan di `src/styles/theme.css`; stylesheet aplikasi global harus mengimpornya saat scaffold Next.js dibuat.

## Simulator saldo demo

File `src/features/demo/demo-balance-simulator.ts` menyediakan simulator lokal:
- Setiap 5 detik menambahkan bilangan acak integer 10–100 ke saldo demo.
- Tidak memakai API harga pasar, tidak menyimpan saldo, dan tidak menulis ledger.
- Setiap update membawa mode `SIMULATED_DEMO` dan label `SIMULASI DEMO`.
- Fungsi mengembalikan callback untuk menghentikan timer.
- Output hanya boleh ditampilkan sebagai simulasi, bukan profit nyata, saldo tersedia, atau dana yang dapat ditarik.

Contoh pemakaian pada komponen client:

```ts
const stop = startDemoBalanceSimulation(demoBalance, (update) => {
  setDemoBalance(update.balance);
  setDemoLabel(update.label);
});

// Panggil stop saat komponen dilepas.
```

## Prinsip UI mobile

- Konten utama satu kolom dengan urutan informasi yang jelas.
- Ringkasan saldo dan arus kas menjadi fokus dashboard.
- Grafik harus terbaca pada lebar ponsel dan tetap memiliki ringkasan angka yang dapat dibaca tanpa grafik.
- Daftar transaksi menggunakan baris ringkas dengan nominal, deskripsi, tanggal, dan status bila status tersebut tersedia dari sumber data.
- Komponen mempunyai state loading, empty, error, dan success yang konsisten.
- Perhatikan safe area perangkat, ukuran teks, kontras, keyboard, serta target sentuh.
- Tidak membuat variasi desktop, sidebar desktop, atau tabel lebar.

## Batas fakta dan hal yang belum diketahui

**Sudah dipastikan dari repo:** belum ada `package.json`, halaman aplikasi, service API, atau pengujian. Fondasi konfigurasi brand, token tema, dan simulator saldo demo sudah ditambahkan sebagai source module; aplikasi belum dapat dijalankan sampai scaffold frontend tersedia.

**Belum diketahui:** tujuan operasional lengkap AMD Quantum, backend dan base URL API, skema akun dan saldo, jenis transaksi, autentikasi, role/permission, sumber kurs/harga, aturan perhitungan keuangan, penyimpanan data, dan target deployment. Semua hal tersebut harus mengikuti kontrak proyek yang sah ketika tersedia.

## Tahapan implementasi

1. Scaffold Next.js + TypeScript + Redux Toolkit dan shell ponsel.
2. Bangun dashboard visual mengacu FinVault menggunakan data fixture yang diberi label simulasi.
3. Implementasikan service contracts dan adapter sesuai dokumentasi backend AMD Quantum.
4. Integrasikan autentikasi dan data keuangan hanya setelah kontrak backend tersedia.
5. Audit mobile layout, loading/error states, isolasi data, validasi, dan pengujian service/UI.

Dokumen ini menetapkan arah visual dan arsitektur awal. Dokumen ini bukan klaim bahwa fitur keuangan atau integrasi backend sudah berjalan.
