"use client";

import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { formatIDR, formatDemoTime } from "@/lib/format";
import { useAppSelector } from "@/store/hooks";

export function DashboardScreen() {
  const { balance, latestIncrement, transactions } = useAppSelector(
    (state) => state.demoBalance,
  );
  const chartItems = transactions.slice(0, 7).reverse();
  const maxValue = Math.max(100, ...chartItems.map((item) => item.increment));

  return (
    <AppShell>
      <section className="welcome-block">
        <div>
          <p className="eyebrow">DASHBOARD PERSONAL</p>
          <h1>Ringkasan <span>keuangan</span></h1>
          <p className="welcome-subtitle">Pantau simulasi saldo AMD Quantum.</p>
        </div>
        <div className="avatar-chip" aria-label="Akun demo">AQ</div>
      </section>

      <section className="balance-card" aria-labelledby="balance-title">
        <div className="balance-card-top">
          <div>
            <p className="balance-label" id="balance-title">TOTAL SALDO SIMULASI</p>
            <span className="balance-caption">Akun pratinjau AMD Quantum</span>
          </div>
          <span className="simulation-pill">SIMULASI</span>
        </div>

        <p className="balance-value">{formatIDR(balance)}</p>

        <div className="balance-change-row">
          <span className="change-value">↗ {latestIncrement > 0 ? "+" + formatIDR(latestIncrement) : "Menunggu update"}</span>
          <span className="change-caption">perubahan demo terakhir</span>
        </div>

        <div className="balance-card-footer">
          <span><i className="tiny-pulse" /> Pembaruan otomatis setiap 5 detik</span>
          <span>IDR · DEMO</span>
        </div>
        <div className="balance-orb balance-orb-one" />
        <div className="balance-orb balance-orb-two" />
      </section>

      <section className="quick-stats" aria-label="Ringkasan simulasi">
        <article className="stat-card">
          <span className="stat-icon cyan-icon">↗</span>
          <p className="stat-label">Total update</p>
          <strong>{transactions.length}</strong>
          <span className="stat-footnote">siklus simulasi</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon silver-icon">◷</span>
          <p className="stat-label">Interval</p>
          <strong>5 detik</strong>
          <span className="stat-footnote">simulator lokal</span>
        </article>
      </section>

      <section className="content-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">RIWAYAT PERUBAHAN</p>
            <h2>Aktivitas simulasi</h2>
          </div>
          <Link href="/aktivitas" className="text-link">Lihat semua <span>→</span></Link>
        </div>

        <div className="chart-card">
          <div className="chart-header">
            <div>
              <strong>Update saldo</strong>
              <p>Setiap kenaikan berasal dari angka acak demo.</p>
            </div>
            <span className="chart-tag">DEMO</span>
          </div>

          <div className="chart-bars" aria-label="Grafik kenaikan simulasi terakhir">
            {chartItems.length > 0 ? chartItems.map((item) => (
              <div className="chart-column" key={item.id}>
                <div
                  className="chart-bar"
                  style={{ height: Math.max(12, (item.increment / maxValue) * 100) + "%" }}
                  title={formatIDR(item.increment)}
                />
                <span>{formatDemoTime(item.createdAt).slice(3, 5)}</span>
              </div>
            )) : (
              <div className="chart-empty">
                <span className="chart-empty-line" />
                <span>Grafik akan terisi setelah update pertama.</span>
              </div>
            )}
          </div>
          <div className="chart-footer">
            <span><i className="legend-dot" /> Kenaikan saldo simulasi</span>
            <span>{transactions.length} update tercatat</span>
          </div>
        </div>
      </section>

      <section className="content-section recent-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">TERBARU</p>
            <h2>Perubahan saldo</h2>
          </div>
        </div>

        <div className="activity-card">
          {transactions.slice(0, 3).length > 0 ? transactions.slice(0, 3).map((item) => (
            <div className="activity-row" key={item.id}>
              <div className="activity-icon">↗</div>
              <div className="activity-description">
                <strong>Kenaikan simulasi</strong>
                <span>{formatDemoTime(item.createdAt)} · Data demo</span>
              </div>
              <strong className="activity-amount">+{formatIDR(item.increment)}</strong>
            </div>
          )) : (
            <div className="empty-activity">
              <span className="empty-activity-icon">◷</span>
              <strong>Menunggu update pertama</strong>
              <p>Saldo demo akan berubah otomatis dalam 5 detik.</p>
            </div>
          )}
        </div>
      </section>

      <div className="bottom-disclaimer">
        Angka di halaman ini dibuat secara acak untuk demonstrasi antarmuka. Bukan keuntungan investasi, bukan saldo riil, dan tidak dapat ditarik.
      </div>
    </AppShell>
  );
}
