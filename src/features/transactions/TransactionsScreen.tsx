"use client";

import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { formatDemoTime, formatIDR } from "@/lib/format";
import { useAppSelector } from "@/store/hooks";

export function TransactionsScreen() {
  const transactions = useAppSelector((state) => state.demoBalance.transactions);

  return (
    <AppShell>
      <section className="page-heading-block">
        <p className="eyebrow">CATATAN LOKAL</p>
        <h1>Aktivitas <span>simulasi</span></h1>
        <p>Riwayat perubahan saldo demo pada perangkat ini.</p>
      </section>

      <section className="activity-summary-card">
        <div>
          <span className="summary-card-label">TOTAL UPDATE</span>
          <strong>{transactions.length}</strong>
        </div>
        <div className="summary-card-symbol">↗</div>
        <p>Setiap catatan merupakan hasil angka acak dari simulator lokal setiap 5 detik.</p>
      </section>

      <section className="content-section transactions-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">HISTORY</p>
            <h2>Riwayat terbaru</h2>
          </div>
          <span className="chart-tag">DEMO</span>
        </div>

        <div className="activity-card full-activity-card">
          {transactions.length > 0 ? transactions.map((item) => (
            <div className="activity-row" key={item.id}>
              <div className="activity-icon">↗</div>
              <div className="activity-description">
                <strong>Penambahan simulasi</strong>
                <span>{formatDemoTime(item.createdAt)} · Lokal</span>
              </div>
              <strong className="activity-amount">+{formatIDR(item.increment)}</strong>
            </div>
          )) : (
            <div className="empty-activity large-empty">
              <span className="empty-activity-icon">◷</span>
              <strong>Belum ada aktivitas</strong>
              <p>Catatan pertama akan muncul otomatis setelah simulator berjalan.</p>
              <Link href="/" className="outline-link">Kembali ke dashboard</Link>
            </div>
          )}
        </div>
      </section>
      <p className="bottom-disclaimer">Riwayat ini hanya tersimpan di state aplikasi selama sesi berjalan dan bukan mutasi rekening atau ledger produksi.</p>
    </AppShell>
  );
}
