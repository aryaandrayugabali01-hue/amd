import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "../styles/theme.css";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: "TUGAS UJIAN | AMD Quantum",
  description: "Proyek tugas ujian sekolah: aplikasi investasi AMD Quantum untuk pembelajaran alur produk, akun, dan portofolio.",
  applicationName: "TUGAS UJIAN",
  appleWebApp: {
    capable: true,
    title: "TUGAS UJIAN",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#050a18",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>
        <div className="mobile-viewport">{children}</div>
      </body>
    </html>
  );
}
