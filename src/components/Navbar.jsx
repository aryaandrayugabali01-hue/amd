import Link from "next/link";
import Image from "next/image";

export default function Navbar() {
  return (
    <header className="app-topbar">
      <Link href="/dashboard" className="brand-lockup" aria-label="AMD Quantum dashboard">
        <Image
          src="/assets/amd-logo.svg"
          alt="AMD Quantum"
          width={175}
          height={53}
          priority
          className="h-10 w-auto"
        />
        <span className="assignment-tag">TUGAS UJIAN</span>
      </Link>
    </header>
  );
}
