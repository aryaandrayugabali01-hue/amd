import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/store/Providers";
import { MobileViewport } from "@/components/layout/MobileViewport";
import "../styles/theme.css";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: "AMD Quantum",
  description: "AMD Quantum investment marketplace and investor dashboard.",
  applicationName: "AMD Quantum",
  appleWebApp: {
    capable: true,
    title: "AMD Quantum",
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
        <Providers>
          <MobileViewport>{children}</MobileViewport>
        </Providers>
      </body>
    </html>
  );
}
