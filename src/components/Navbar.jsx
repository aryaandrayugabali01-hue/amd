import Link from "next/link";

export default function Navbar() {
  return (
    <header className="app-topbar">
      <Link href="/" className="brand-lockup" aria-label="AMD Quantum beranda">
        <span className="brand-mark" aria-hidden="true">AQ</span>
        <span className="brand-copy">
          <strong>AMD Quantum</strong>
          <span>INVESTMENT MARKETPLACE</span>
        </span>
      </Link>
      <nav className="navbar-links" aria-label="Navigasi halaman">
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/deposit">Deposit</Link>
        <Link href="/withdraw">Penarikan</Link>
      </nav>
    </header>
  );
}
