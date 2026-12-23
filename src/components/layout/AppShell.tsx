import type { ReactNode } from "react";
import { BottomNavigation } from "./BottomNavigation";
import Navbar from "@/components/Navbar";

export function AppShell({ children, minimal = false }: { children: ReactNode; minimal?: boolean }) {
  return (
    <div className={minimal ? "mobile-stage mobile-stage-minimal" : "mobile-stage"}>
      <div className={minimal ? "app-shell app-shell-minimal" : "app-shell"}>
        {!minimal && <Navbar />}
        <main className="app-content">{children}</main>
        {!minimal && <BottomNavigation />}
      </div>
    </div>
  );
}
