import type { ReactNode } from "react";
import { BRAND } from "@/config/brand";
import { BottomNavigation } from "./BottomNavigation";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="mobile-stage">
      <div className="app-shell">
        <header className="app-topbar">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">AQ</div>
            <div className="brand-copy">
              <strong>{BRAND.name}</strong>
              <span>QUANTUM FINANCE</span>
            </div>
          </div>
          <div className="connection-indicator">
            <span className="connection-dot" />
            DEMO
          </div>
        </header>

        <div className="demo-notice" role="status">
          <span className="demo-notice-dot" />
          <span><strong>SIMULASI DEMO</strong> · Semua angka adalah data fiktif.</span>
        </div>

        <main className="app-content">{children}</main>
        <BottomNavigation />
      </div>
    </div>
  );
}
