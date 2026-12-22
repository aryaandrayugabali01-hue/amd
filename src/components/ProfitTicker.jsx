"use client";

import { useEffect, useState } from "react";
import { formatIDR } from "@/lib/format";

export function ProfitTicker() {
  const [balance, setBalance] = useState(null);
  const [state, setState] = useState("loading");

  useEffect(() => {
    let active = true;

    async function refreshBalance() {
      try {
        const response = await fetch("/api/payments/deposit", { cache: "no-store" });
        if (response.status === 401) {
          if (active) setState("guest");
          return;
        }
        if (!response.ok) throw new Error("Saldo belum tersedia");
        const payload = await response.json();
        if (active) {
          setBalance(String(payload.availableBalance ?? "0"));
          setState("ready");
        }
      } catch {
        if (active) setState("error");
      }
    }

    void refreshBalance();
    const interval = window.setInterval(() => void refreshBalance(), 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  if (state === "guest") return null;

  return (
    <section className="profit-ticker dashboard-balance-card" aria-live="polite" aria-label="Saldo wallet aktual">
      <div className="profit-ticker-copy">
        <span className="profit-ticker-label">TOTAL SALDO WALLET</span>
        <strong className="profit-ticker-value">
          {state === "ready" && balance !== null
            ? formatIDR(balance)
            : state === "loading"
              ? "Memuat saldo..."
              : "Saldo belum tersedia"}
        </strong>
        <span className="profit-ticker-note">
          Saldo tersedia berdasarkan ledger wallet server. Pembaruan otomatis setiap 30 detik.
        </span>
      </div>
      <span className="profit-ticker-status">
        {state === "ready" ? "DATA AKTUAL" : state === "loading" ? "MEMUAT" : "PERIKSA"}
      </span>
    </section>
  );
}
