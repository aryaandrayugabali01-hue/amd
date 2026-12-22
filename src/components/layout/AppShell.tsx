import type { ReactNode } from "react";
import { BRAND } from "@/config/brand";
import { BottomNavigation } from "./BottomNavigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="mobile-stage">
      <div className="app-shell">
        <Navbar />

        <main className="app-content">{children}</main>
        <Footer />
        <BottomNavigation />
      </div>
    </div>
  );
}
