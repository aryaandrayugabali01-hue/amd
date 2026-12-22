import Link from "next/link";

const features = [
  {
    number: "01",
    title: "Informasi produk",
    description: "Tinjau deskripsi, minimum investasi, jangka waktu, dan informasi risiko sebelum mengajukan.",
  },
  {
    number: "02",
    title: "Alur dana tercatat",
    description: "Deposit diproses melalui gateway pembayaran. Status pembayaran dicatat setelah callback terverifikasi.",
  },
  {
    number: "03",
    title: "Pantau portofolio",
    description: "Lihat subscription dan valuasi yang tersedia pada akun Anda, beserta tanggal pembaruannya.",
  },
];

export default function LandingPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-quantum-dark text-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[680px] bg-[radial-gradient(ellipse_at_top,rgba(0,242,255,0.13),transparent_58%)]" />

      <nav className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between border-b border-white/10 px-5 py-5 sm:px-8 lg:px-12">
        <Link href="/" className="flex items-center gap-3" aria-label="AMD Quantum beranda">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-quantum-neon/40 bg-quantum-blue text-sm font-black tracking-tight text-quantum-neon shadow-[0_0_24px_rgba(0,242,255,0.12)]">
            AQ
          </span>
          <span className="grid gap-1">
            <strong className="text-base font-extrabold tracking-[0.12em] sm:text-lg">AMD QUANTUM</strong>
            <span className="text-[9px] font-semibold tracking-[0.23em] text-slate-400">INVESTMENT MARKETPLACE</span>
          </span>
        </Link>

        <div className="flex items-center gap-3 sm:gap-6">
          <Link href="/login" className="hidden text-sm font-semibold text-slate-300 transition hover:text-quantum-neon sm:inline">
            Masuk
          </Link>
          <Link href="/login" className="rounded-full bg-quantum-neon px-5 py-2.5 text-xs font-extrabold text-quantum-dark shadow-[0_0_24px_rgba(0,242,255,0.2)] transition hover:bg-white sm:px-6 sm:text-sm">
            Mulai
          </Link>
        </div>
      </nav>

      <section className="relative z-10 mx-auto grid min-h-[590px] w-full max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:px-12 lg:py-28">
        <div className="max-w-3xl">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-quantum-neon/25 bg-quantum-neon/5 px-4 py-2 text-[10px] font-bold tracking-[0.18em] text-quantum-neon">
            <span className="h-1.5 w-1.5 rounded-full bg-quantum-neon shadow-[0_0_12px_rgba(0,242,255,0.9)]" />
            INVESTASI DENGAN INFORMASI YANG JELAS
          </div>

          <h1 className="max-w-3xl text-4xl font-black leading-[1.08] tracking-[-0.045em] sm:text-5xl md:text-6xl lg:text-7xl">
            Kelola keputusan investasi dengan
            <span className="mt-2 block text-quantum-neon">lebih terarah.</span>
          </h1>

          <p className="mt-7 max-w-2xl text-base leading-8 text-slate-300 sm:text-lg">
            Jelajahi informasi produk, tinjau risiko dan valuasi yang tersedia,
            lalu pantau portofolio Anda dalam satu platform AMD Quantum.
          </p>

          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link href="/login" className="inline-flex min-h-14 items-center justify-center rounded-xl bg-quantum-neon px-8 text-sm font-extrabold text-quantum-dark shadow-[0_0_28px_rgba(0,242,255,0.2)] transition hover:-translate-y-0.5 hover:bg-white">
              Masuk ke AMD Quantum
              <span className="ml-3 text-lg" aria-hidden="true">→</span>
            </Link>
            <Link href="/daftar" className="inline-flex min-h-14 items-center justify-center rounded-xl border border-white/15 bg-white/[0.03] px-8 text-sm font-bold text-white transition hover:border-quantum-neon/40 hover:text-quantum-neon">
              Buat akun
            </Link>
          </div>

          <p className="mt-6 max-w-xl text-xs leading-6 text-slate-500">
            Informasi pada platform bukan jaminan hasil investasi. Pelajari seluruh
            ketentuan dan risiko produk sebelum membuat keputusan.
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -inset-8 rounded-[2.5rem] bg-quantum-neon/10 blur-3xl" />
          <div className="relative rounded-[2rem] border border-white/10 bg-gradient-to-br from-quantum-blue via-[#0b1d38] to-quantum-dark p-6 shadow-2xl shadow-black/40 sm:p-8">
            <div className="flex items-center justify-between border-b border-white/10 pb-5">
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] text-slate-400">AMD QUANTUM</p>
                <h2 className="mt-2 text-lg font-bold">Investor workspace</h2>
              </div>
              <span className="rounded-full border border-quantum-gold/35 bg-quantum-gold/10 px-3 py-1.5 text-[9px] font-bold tracking-wider text-quantum-gold">
                PLATFORM
              </span>
            </div>

            <div className="mt-6 rounded-2xl border border-quantum-neon/20 bg-quantum-dark/70 p-5">
              <p className="text-[10px] font-bold tracking-[0.16em] text-slate-400">PORTOFOLIO</p>
              <p className="mt-3 text-2xl font-black tracking-tight text-white">Data akun Anda</p>
              <p className="mt-2 text-xs leading-6 text-slate-400">
                Saldo dan nilai portofolio mengikuti catatan ledger serta valuasi yang tersedia.
              </p>
              <div className="mt-5 h-px bg-gradient-to-r from-quantum-neon/50 via-white/10 to-transparent" />
              <div className="mt-4 flex items-center justify-between text-xs">
                <span className="text-slate-400">Sumber data</span>
                <span className="font-bold text-quantum-neon">SERVER</span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
                <span className="text-[9px] font-bold tracking-wider text-slate-500">PEMBAYARAN</span>
                <strong className="mt-2 block text-sm text-white">Dipayuk QRIS</strong>
                <span className="mt-1 block text-[10px] text-slate-500">Invoice gateway</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
                <span className="text-[9px] font-bold tracking-wider text-slate-500">PENARIKAN</span>
                <strong className="mt-2 block text-sm text-white">Review Admin</strong>
                <span className="mt-1 block text-[10px] text-slate-500">Status dapat dilacak</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="relative z-10 border-y border-white/10 bg-quantum-blue/80">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-5 px-5 py-7 text-center sm:grid-cols-4 sm:px-8 lg:px-12">
          {["Informasi produk", "Pengungkapan risiko", "Valuasi portofolio", "Riwayat transaksi"].map((item) => (
            <div key={item} className="text-xs font-semibold tracking-wide text-slate-300 sm:text-sm">
              <span className="mr-2 text-quantum-neon" aria-hidden="true">✦</span>{item}
            </div>
          ))}
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="max-w-2xl">
          <p className="text-[10px] font-extrabold tracking-[0.22em] text-quantum-neon">ALUR PLATFORM</p>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Informasi, transaksi, dan portofolio dalam satu alur.
          </h2>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {features.map((feature) => (
            <article key={feature.number} className="rounded-2xl border border-white/10 bg-white/[0.035] p-6 transition hover:border-quantum-neon/30 hover:bg-quantum-blue/70">
              <span className="text-xs font-black tracking-[0.2em] text-quantum-gold">{feature.number}</span>
              <h3 className="mt-5 text-lg font-bold">{feature.title}</h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-7xl px-5 pb-20 sm:px-8 lg:px-12">
        <div className="rounded-2xl border border-quantum-neon/20 bg-gradient-to-r from-quantum-blue to-[#0a2038] px-6 py-8 sm:flex sm:items-center sm:justify-between sm:px-10">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-quantum-neon">MULAI DARI INFORMASI</p>
            <h2 className="mt-3 text-2xl font-extrabold">Tinjau produk sebelum berinvestasi.</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">Masuk untuk melihat katalog dan fitur akun investor.</p>
          </div>
          <Link href="/login" className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-quantum-neon px-6 text-sm font-extrabold text-quantum-dark transition hover:bg-white sm:mt-0">
            Masuk sekarang
          </Link>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/10 px-5 py-8 text-center sm:px-8">
        <p className="text-sm font-extrabold tracking-[0.18em] text-white">AMD QUANTUM</p>
        <p className="mx-auto mt-3 max-w-2xl text-xs leading-6 text-slate-500">
          Seluruh investasi memiliki risiko. Nilai dapat berubah dan hasil tidak dijamin.
          Data contoh yang muncul dalam platform diberi label contoh/demo dan terpisah dari saldo aktual.
        </p>
        <p className="mt-4 text-[10px] text-slate-600">© {new Date().getFullYear()} AMD Quantum</p>
      </footer>
    </main>
  );
}
