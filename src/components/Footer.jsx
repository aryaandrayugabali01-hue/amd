import Link from "next/link";
import Image from "next/image";

export default function Footer() {
  return (
    <footer className="corporate-footer">
      <Image
        src="/assets/amd-logo.svg"
        alt="AMD Quantum"
        width={175}
        height={53}
        className="mx-auto h-9 w-auto"
      />
      <p>
        Marketplace investasi dan pengelolaan akun. Nilai portofolio mengikuti
        valuasi yang tersedia pada sistem.
      </p>
      <nav className="corporate-footer-links" aria-label="Tautan footer">
        <Link href="/dashboard">Beranda</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/deposit">Deposit</Link>
        <Link href="/withdraw">Penarikan</Link>
        <Link href="/login">Login</Link>
      </nav>
      <small>© {new Date().getFullYear()} AMD Quantum</small>
    </footer>
  );
}
