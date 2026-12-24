import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { formatIDR } from "@/lib/format";

const riskLabels = { low: "Rendah", moderate: "Sedang", high: "Tinggi" };

export default function LandingPage() {
  const [products, setProducts] = useState([]);
  const [catalogState, setCatalogState] = useState("loading");

  useEffect(() => {
    let active = true;
    async function loadProducts() {
      try {
        const response = await fetch("/api/investments/products", { cache: "no-store" });
        if (!response.ok) throw new Error("Katalog belum dapat dimuat.");
        const payload = await response.json();
        if (active) {
          setProducts(Array.isArray(payload.products) ? payload.products : []);
          setCatalogState("ready");
        }
      } catch {
        if (active) setCatalogState("error");
      }
    }
    void loadProducts();
    return () => { active = false; };
  }, []);

  return (
    <div className="min-h-screen overflow-hidden bg-quantum-dark font-sans text-white selection:bg-quantum-neon selection:text-quantum-dark">
      <div className="pointer-events-none fixed landing-fixed inset-x-0 top-0 -z-0 h-[620px] bg-[radial-gradient(ellipse_at_top,rgba(0,242,255,0.15),transparent_60%)]" />

      <nav className="fixed landing-fixed z-50 flex w-full items-center justify-between border-b border-white/10 bg-quantum-dark/85 px-5 py-4 backdrop-blur-xl">
        <Link href="/" aria-label="AMD Quantum beranda" className="shrink-0">
          <Image src="/assets/amd-logo.svg" alt="AMD Quantum" width={210} height={63} priority className="h-9 w-auto" />
        </Link>
        <div className="hidden items-center gap-8 text-sm font-semibold text-slate-400 md:flex">
          <a href="#about" className="transition hover:text-quantum-neon">Platform</a>
          <a href="#plans" className="transition hover:text-quantum-neon">Produk</a>
          <a href="#faq" className="transition hover:text-quantum-neon">FAQ</a>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/login" className="inline-flex rounded-full px-4 py-2 text-sm font-bold text-slate-300 transition hover:text-quantum-neon">Masuk</Link>
          <Link href="/daftar" className="rounded-full bg-quantum-neon px-4 py-2.5 text-xs font-extrabold text-quantum-dark shadow-[0_0_20px_rgba(0,242,255,0.2)] transition hover:bg-white">Buat Akun</Link>
        </div>
      </nav>

      <section className="relative z-10 mx-auto flex min-h-[690px] max-w-7xl flex-col items-center justify-center px-5 pb-20 pt-36 text-center">
        <div className="absolute left-1/2 top-36 -z-10 h-72 w-[min(88vw,760px)] -translate-x-1/2 rounded-full bg-quantum-neon/10 blur-[110px]" />
        <span className="mb-7 inline-flex items-center gap-2 rounded-full border border-quantum-neon/25 bg-quantum-blue/70 px-4 py-2 text-[9px] font-extrabold uppercase tracking-[0.2em] text-quantum-neon">
          <span className="h-1.5 w-1.5 rounded-full bg-quantum-neon shadow-[0_0_12px_rgba(0,242,255,0.9)]" />
          Investment marketplace · AMD Quantum
        </span>
        <p className="mb-3 text-[10px] font-extrabold uppercase tracking-[0.35em] text-quantum-neon">AMD QUANTUM · FINANCIAL INTELLIGENCE</p>
        <h1 className="max-w-5xl text-5xl font-black leading-[0.98] tracking-[-0.07em] ">
          Quantum
          <span className="mt-2 block bg-gradient-to-r from-quantum-neon via-cyan-300 to-blue-400 bg-clip-text text-transparent">Wealth.</span>
        </h1>
        <p className="mt-7 max-w-xl text-sm leading-7 text-slate-300">
          Satu ruang untuk meninjau produk, mengelola saldo aktual, dan memantau portofolio dengan informasi yang bersumber dari catatan akun.
        </p>
        <div className="mt-10 flex w-full max-w-xl flex-col justify-center gap-3 sm:flex-row">
          <Link href="/daftar" className="inline-flex min-h-14 w-full flex-1 items-center justify-center rounded-xl bg-quantum-neon px-8 text-sm font-extrabold text-quantum-dark shadow-[0_0_28px_rgba(0,242,255,0.2)] transition hover:-translate-y-0.5 hover:bg-white">
            Mulai Sekarang <span className="ml-3 text-lg" aria-hidden="true">→</span>
          </Link>
          <a href="#plans" className="inline-flex min-h-14 w-full flex-1 items-center justify-center rounded-xl border border-white/15 bg-white/[0.035] px-8 text-sm font-bold text-white transition hover:border-quantum-neon/40 hover:text-quantum-neon">Lihat Produk</a>
        </div>
        <p className="mt-7 max-w-xl text-[10px] leading-6 text-slate-500">
          Investasi memiliki risiko. Kinerja masa lalu bukan jaminan hasil mendatang.
          Baca informasi dan ketentuan produk sebelum bertransaksi.
        </p>

        <div className="quantum-hero-visual" aria-label="Ilustrasi chip komputasi AMD Quantum">
          <div className="quantum-visual-glow" />
          <div className="quantum-orbit quantum-orbit-one" />
          <div className="quantum-orbit quantum-orbit-two" />
          <div className="quantum-chip">
            <div className="quantum-chip-top">
              <span>AMD</span><span>Q / 01</span>
            </div>
            <div className="quantum-chip-mark">Q</div>
            <div className="quantum-chip-bottom">QUANTUM CORE</div>
          </div>
          <span className="quantum-float-tag quantum-float-left"><i /> LEDGER VERIFIED</span>
          <span className="quantum-float-tag quantum-float-right">PORTFOLIO INTELLIGENCE</span>
          <span className="quantum-float-tag quantum-float-bottom">SECURE ACCOUNT DATA</span>
        </div>
        <div className="mt-5 grid w-full max-w-3xl grid-cols-3 gap-2 text-left">
          <div className="quantum-proof-card"><span>01</span><strong>Real balance</strong><small>Posted ledger</small></div>
          <div className="quantum-proof-card"><span>02</span><strong>Clear valuation</strong><small>Approved data</small></div>
          <div className="quantum-proof-card"><span>03</span><strong>Account security</strong><small>Server verified</small></div>
        </div>
      </section>

      <section id="about" className="relative z-10 border-y border-white/10 bg-quantum-blue/45 px-5 py-20">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[9px] font-extrabold tracking-[0.22em] text-quantum-neon">PLATFORM CAPABILITIES</p>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight">Semua proses dalam satu alur yang tercatat.</h2>
            <p className="mt-4 text-sm leading-7 text-slate-400">Setiap informasi dan transaksi ditampilkan sesuai data yang tersedia pada sistem.</p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            <article className="rounded-2xl border border-white/10 bg-black/20 p-6 transition hover:border-quantum-neon/30">
              <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl border border-quantum-neon/20 bg-quantum-neon/10 text-2xl text-quantum-neon">⌘</div>
              <h3 className="text-lg font-bold">Informasi produk</h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">Pelajari deskripsi, minimum investasi, jangka waktu, valuasi terakhir, dan tingkat risiko setiap produk.</p>
            </article>
            <article className="rounded-2xl border border-white/10 bg-black/20 p-6 transition hover:border-quantum-neon/30">
              <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl border border-quantum-neon/20 bg-quantum-neon/10 text-2xl text-quantum-neon">▤</div>
              <h3 className="text-lg font-bold">Pembayaran QRIS</h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">Buat invoice deposit melalui Dipayuk. Saldo wallet diperbarui setelah status pembayaran lolos verifikasi callback.</p>
            </article>
            <article className="rounded-2xl border border-white/10 bg-black/20 p-6 transition hover:border-quantum-neon/30">
              <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl border border-quantum-neon/20 bg-quantum-neon/10 text-2xl text-quantum-neon">◫</div>
              <h3 className="text-lg font-bold">Pemantauan akun</h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">Pantau saldo, pengajuan investasi, perubahan valuasi, riwayat transaksi, dan status penarikan melalui dashboard.</p>
            </article>
          </div>
        </div>
      </section>

      <section id="plans" className="relative z-10 mx-auto max-w-7xl px-5 py-20">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-[9px] font-extrabold tracking-[0.22em] text-quantum-neon">AVAILABLE PRODUCTS</p>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight">Produk investasi</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">Daftar ini diambil dari katalog produk aktual. Tidak ada persentase keuntungan harian yang dijanjikan.</p>
          </div>
          <Link href="/login" className="text-sm font-bold text-quantum-neon transition hover:text-white">Buka dashboard <span aria-hidden="true">→</span></Link>
        </div>

        {catalogState === "loading" ? (
          <div className="mt-9 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-slate-400">Memuat katalog produk...</div>
        ) : catalogState === "error" ? (
          <div className="mt-9 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-slate-400">Katalog sementara belum dapat dimuat. Silakan masuk untuk memeriksa ketersediaan produk.</div>
        ) : products.length === 0 ? (
          <div className="mt-9 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
            <strong className="text-sm text-white">Belum ada produk yang dipublikasikan</strong>
            <p className="mt-2 text-xs leading-6 text-slate-400">Produk akan tampil setelah informasi, valuasi, dan dokumen risikonya tersedia.</p>
          </div>
        ) : (
          <div className="mt-9 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => (
              <article key={product.id} className={`landing-product-card landing-product-${product.code.toLowerCase().replace("quantum_", "")}`}>
                <div className={`landing-product-art landing-product-art-${product.code.toLowerCase().replace("quantum_", "")}`}>
                  <span className="landing-product-art-orbit" />
                  <span className="landing-product-art-core">Q</span>
                  <span className="landing-product-art-label">AMD QUANTUM</span>
                </div>
                <div className="landing-product-content">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-[8px] font-extrabold tracking-[0.18em] text-quantum-neon">QUANTUM SERIES</p><h3 className="mt-2 text-xl font-black text-white">{product.name}</h3></div>
                    <span className="landing-product-status">{product.status === "open" ? "TERSEDIA" : product.catalogVisible && product.status === "draft" ? "DITERBITKAN" : "PERSIAPAN"}</span>
                  </div>
                  <p className="mt-4 min-h-[58px] text-xs leading-6 text-slate-400">{product.description}</p>
                  <div className="mt-5 grid grid-cols-2 gap-2">
                    <div className="landing-product-metric"><span>Modal minimum</span><strong>{formatIDR(product.minimumAmount)}</strong></div>
                    <div className="landing-product-metric"><span>Tenor rencana</span><strong>{product.termDays ? String(product.termDays) + " hari" : "Belum ditentukan"}</strong></div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-[9px] font-semibold text-slate-400">Risiko {riskLabels[product.riskLevel] || product.riskLevel}</span>
                    <span className="text-[9px] text-slate-500">{product.latestNav ? "Valuasi tersedia" : "Menunggu valuasi"}</span>
                  </div>
                  <p className="mt-4 text-[9px] leading-5 text-slate-500">{product.riskDisclosure}</p>
                  {product.status === "open"
                    ? <Link href="/masuk" className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-quantum-neon px-4 text-xs font-extrabold text-quantum-dark transition hover:bg-white">Lihat di dashboard</Link>
                    : <div className="landing-product-disabled mt-5">Produk diterbitkan di katalog. Pembukaan penawaran menunggu valuasi unit resmi.</div>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="relative z-10 border-y border-white/10 bg-quantum-blue/35 px-5 py-16">
        <div className="mx-auto grid max-w-7xl gap-8">
          <div>
            <p className="text-[9px] font-extrabold tracking-[0.2em] text-quantum-neon">FUND MANAGEMENT</p>
            <h2 className="mt-3 text-2xl font-extrabold">Alur dana yang mudah ditelusuri.</h2>
            <p className="mt-4 text-sm leading-7 text-slate-400">Deposit dan penarikan memiliki proses serta status masing-masing. Periksa riwayat transaksi pada dashboard untuk melihat perkembangannya.</p>
          </div>
          <div className="grid gap-3">
            <div className="flex items-start gap-4 rounded-xl border border-white/10 bg-black/20 p-4"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-quantum-neon/10 text-xs font-black text-quantum-neon">01</span><div><strong className="text-sm">Deposit melalui Dipayuk</strong><p className="mt-1 text-xs leading-5 text-slate-400">Buat invoice, selesaikan QRIS di gateway, lalu tunggu callback pembayaran terverifikasi.</p></div></div>
            <div className="flex items-start gap-4 rounded-xl border border-white/10 bg-black/20 p-4"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-quantum-neon/10 text-xs font-black text-quantum-neon">02</span><div><strong className="text-sm">Saldo dicatat pada ledger</strong><p className="mt-1 text-xs leading-5 text-slate-400">Saldo tersedia mengikuti jurnal transaksi yang berstatus posted.</p></div></div>
            <div className="flex items-start gap-4 rounded-xl border border-white/10 bg-black/20 p-4"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-quantum-neon/10 text-xs font-black text-quantum-neon">03</span><div><strong className="text-sm">Penarikan ditinjau Admin</strong><p className="mt-1 text-xs leading-5 text-slate-400">Status disetujui berbeda dari transfer selesai. Referensi transfer dicatat setelah pengiriman.</p></div></div>
          </div>
        </div>
      </section>

      <section id="faq" className="relative z-10 mx-auto max-w-4xl px-5 py-20">
        <div className="text-center"><p className="text-[9px] font-extrabold tracking-[0.22em] text-quantum-neon">HELP CENTER</p><h2 className="mt-4 text-3xl font-extrabold tracking-tight">Pertanyaan umum</h2></div>
        <div className="mt-10 space-y-3">
          <details className="group rounded-xl border border-white/10 bg-white/[0.03] p-5"><summary className="cursor-pointer list-none text-sm font-bold text-white">Bagaimana cara melakukan deposit?<span className="float-right text-quantum-neon transition group-open:rotate-45">＋</span></summary><p className="mt-3 text-xs leading-6 text-slate-400">Masuk ke akun, buka halaman Deposit, masukkan nominal IDR, lalu lanjutkan ke checkout QRIS Dipayuk. Saldo diperbarui setelah callback pembayaran berhasil diverifikasi.</p></details>
          <details className="group rounded-xl border border-white/10 bg-white/[0.03] p-5"><summary className="cursor-pointer list-none text-sm font-bold text-white">Berapa lama penarikan diproses?<span className="float-right text-quantum-neon transition group-open:rotate-45">＋</span></summary><p className="mt-3 text-xs leading-6 text-slate-400">Permintaan penarikan masuk ke pemeriksaan Admin. Estimasi waktu penyelesaian belum ditentukan pada informasi platform. Status selesai muncul setelah referensi transfer dicatat.</p></details>
          <details className="group rounded-xl border border-white/10 bg-white/[0.03] p-5"><summary className="cursor-pointer list-none text-sm font-bold text-white">Apakah keuntungan investasi dijamin?<span className="float-right text-quantum-neon transition group-open:rotate-45">＋</span></summary><p className="mt-3 text-xs leading-6 text-slate-400">Tidak. Nilai investasi dapat naik atau turun. Periksa dokumen risiko, valuasi, dan ketentuan produk sebelum mengajukan investasi.</p></details>
          <details className="group rounded-xl border border-white/10 bg-white/[0.03] p-5"><summary className="cursor-pointer list-none text-sm font-bold text-white">Di mana saya dapat melihat saldo dan portofolio?<span className="float-right text-quantum-neon transition group-open:rotate-45">＋</span></summary><p className="mt-3 text-xs leading-6 text-slate-400">Setelah masuk, dashboard menampilkan saldo wallet dari ledger, portofolio akun, produk yang tersedia, dan riwayat aktivitas.</p></details>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/10 bg-black/25 px-5 py-10 text-center">
        <Image src="/assets/amd-logo.svg" alt="AMD Quantum" width={190} height={57} className="mx-auto h-10 w-auto" />
        <p className="mx-auto mt-5 max-w-2xl text-[10px] leading-6 text-slate-500">
          AMD Quantum menyediakan antarmuka informasi produk, pengelolaan saldo, dan pemantauan portofolio.
          Seluruh investasi memiliki risiko dan tidak menjanjikan hasil tertentu. Pastikan Anda memahami produk sebelum bertransaksi.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[10px] font-semibold text-slate-400">
          <Link href="/profil-risiko" className="transition hover:text-quantum-neon">Profil Risiko</Link>
          <Link href="/login" className="transition hover:text-quantum-neon">Masuk</Link>
          <Link href="/daftar" className="transition hover:text-quantum-neon">Buat Akun</Link>
        </div>
        <p className="mt-7 text-[9px] text-slate-600">© {new Date().getFullYear()} AMD Quantum. Informasi dapat berubah mengikuti pembaruan platform.</p>
      </footer>
    </div>
  );
}
