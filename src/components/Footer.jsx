import Link from "next/link";

export default function Footer() {
  return (
    <footer className="corporate-footer">
      <strong>AMD QUANTUM</strong>
      <p>
        Marketplace investasi dan pengelolaan akun. Nilai portofolio mengikuti
        valuasi yang tersedia pada sistem.
      </p>
      <nav className="corporate-footer-links" aria-label="Tautan footer">
        <Link href="/">Beranda</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/deposit">Deposit</Link>
        <Link href="/withdraw">Penarikan</Link>
        <Link href="/login">Login</Link>
      </nav>
      <small>© {new Date().getFullYear()} AMD Quantum</small>
    </footer>
  );
}
