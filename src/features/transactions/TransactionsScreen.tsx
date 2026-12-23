"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { GoogleAuthLink } from "@/components/GoogleAuthLink";
import { formatDate, formatIDR } from "@/lib/format";

interface FinanceTransaction {
  id: string;
  direction: "income" | "expense" | "neutral";
  amount: string;
  title: string;
  category: string;
  notes: string | null;
  occurredAt: string;
  status: string | null;
  source: "deposit" | "withdrawal" | "withdrawal_refund" | "note";
}

const transactionStatusLabel: Record<string, string> = {
  creating: "Menunggu pembuatan invoice",
  pending: "Menunggu pembayaran",
  paid: "Pembayaran diterima",
  failed: "Pembayaran gagal",
  expired: "Invoice kedaluwarsa",
  cancelled: "Dibatalkan",
  pending_review: "Menunggu pemeriksaan Admin",
  approved: "Disetujui · dana dicadangkan",
  rejected: "Ditolak · dana dikembalikan",
  settled: "Transfer selesai",
  returned: "Saldo dikembalikan",
};

export function TransactionsScreen() {
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [guest, setGuest] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/finance/transactions?limit=100", { cache: "no-store" });
        if (response.status === 401) {
          if (active) setGuest(true);
          return;
        }
        if (!response.ok) throw new Error("Riwayat transaksi belum tersedia.");
        const payload = await response.json();
        if (active) setTransactions(payload.transactions as FinanceTransaction[]);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <AppShell>
      <section className="page-heading-block">
        <p className="eyebrow">RIWAYAT AKUN</p>
        <h1>Aktivitas <span>keuangan</span></h1>
        <p>Deposit QRIS, penarikan, pengembalian dana, dan catatan pribadi.</p>
      </section>

      {guest ? (
        <div className="activity-card empty-activity large-empty">
          <strong>Masuk untuk melihat transaksi</strong>
          <p>Catatan keuangan tersimpan secara terpisah untuk setiap akun.</p>
          <GoogleAuthLink className="outline-link" />
        </div>
      ) : loading ? (
        <div className="loading-panel"><span className="loading-spinner" />Memuat transaksi...</div>
      ) : error ? (
        <div className="inline-error" role="alert">{error}</div>
      ) : (
        <>
          <section className="activity-summary-card">
            <div><span className="summary-card-label">TOTAL AKTIVITAS</span><strong>{transactions.length}</strong></div>
            <div className="summary-card-symbol">◷</div>
            <p>Riwayat digabung dari invoice QRIS, permintaan penarikan, dan catatan akun.</p>
          </section>
          <section className="content-section transactions-section">
            <div className="section-heading"><div><p className="eyebrow">HISTORY</p><h2>Semua transaksi</h2></div><span className="chart-tag">IDR</span></div>
            <div className="activity-card full-activity-card">
              {transactions.length > 0 ? transactions.map((item) => (
                <div className="activity-row" key={item.id}>
                  <div className={item.direction === "income" ? "activity-icon" : item.direction === "expense" ? "activity-icon expense-icon" : "activity-icon pending-transaction-icon"}>{item.direction === "income" ? "↗" : item.direction === "expense" ? "↘" : "◷"}</div>
                  <div className="activity-description">
                    <strong>{item.title}</strong>
                    <span>{item.category} · {formatDate(item.occurredAt)}</span>
                    {item.source === "note"
                      ? <small className="cash-status">Catatan pribadi · tidak mengubah saldo wallet</small>
                      : item.status
                        ? <small className={"cash-status " + item.status}>{transactionStatusLabel[item.status] ?? item.status}</small>
                        : null}
                  </div>
                  <strong className={item.direction === "income" ? "activity-amount" : item.direction === "expense" ? "activity-amount expense-amount" : "activity-amount"}>{item.direction === "income" ? "+" : item.direction === "expense" ? "−" : ""}{formatIDR(item.amount)}</strong>
                </div>
              )) : <div className="empty-activity large-empty"><span className="empty-activity-icon">◷</span><strong>Belum ada transaksi</strong><p>Aktivitas deposit dan penarikan akan muncul di sini setelah tercatat pada server.</p><Link href="/dashboard" className="outline-link">Kembali ke dashboard</Link></div>}
            </div>
          </section>
        </>
      )}
      <p className="bottom-disclaimer">Riwayat ini adalah catatan pembukuan pribadi, bukan mutasi rekening bank.</p>
    </AppShell>
  );
}
