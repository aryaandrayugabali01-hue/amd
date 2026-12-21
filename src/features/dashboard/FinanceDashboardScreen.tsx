"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { formatDate, formatIDR } from "@/lib/format";

interface User {
  id: string;
  email: string;
  displayName: string;
}

interface Summary {
  income: string;
  expense: string;
  balance: string;
  transactionCount: number;
}

interface FinanceTransaction {
  id: string;
  direction: "income" | "expense";
  amount: string;
  title: string;
  category: string;
  occurredAt: string;
}

export function FinanceDashboardScreen() {
  const [user, setUser] = useState<User | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [direction, setDirection] = useState<"income" | "expense">("income");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Lainnya");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  async function loadFinance() {
    setLoading(true);
    setError("");

    try {
      const meResponse = await fetch("/api/auth/me", { cache: "no-store" });
      if (meResponse.status === 401) {
        setUser(null);
        setLoading(false);
        return;
      }
      if (!meResponse.ok) throw new Error("Layanan akun belum siap.");

      const mePayload = await meResponse.json();
      setUser(mePayload.user as User);

      const [summaryResponse, transactionsResponse] = await Promise.all([
        fetch("/api/finance/summary", { cache: "no-store" }),
        fetch("/api/finance/transactions?limit=8", { cache: "no-store" }),
      ]);

      if (!summaryResponse.ok || !transactionsResponse.ok) {
        throw new Error("Data keuangan tidak dapat dimuat.");
      }

      const [summaryPayload, transactionsPayload] = await Promise.all([
        summaryResponse.json(),
        transactionsResponse.json(),
      ]);

      setSummary(summaryPayload as Summary);
      setTransactions(transactionsPayload.transactions as FinanceTransaction[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadFinance();
  }, []);

  async function handleAddTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveError("");

    try {
      const response = await fetch("/api/finance/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          direction,
          title,
          category,
          amount,
          idempotencyKey: globalThis.crypto.randomUUID(),
          occurredAt: new Date().toISOString(),
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setSaveError(typeof payload.error === "string" ? payload.error : "Transaksi gagal disimpan.");
        return;
      }

      setTitle("");
      setAmount("");
      setCategory("Lainnya");
      setFormOpen(false);
      await loadFinance();
    } catch {
      setSaveError("Tidak dapat terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="loading-panel"><span className="loading-spinner" />Memuat akun dan data keuangan...</div>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <section className="welcome-block">
          <div>
            <p className="eyebrow">AMD QUANTUM FINANCE</p>
            <h1>Kelola <span>keuangan</span></h1>
            <p className="welcome-subtitle">Catat pemasukan, pengeluaran, dan pantau saldo tercatat Anda.</p>
          </div>
          <div className="avatar-chip">AQ</div>
        </section>
        <div className="balance-card guest-balance-card">
          <p className="balance-label">DASHBOARD KEUANGAN PRIBADI</p>
          <h2>Semua catatan dalam satu tempat.</h2>
          <p className="guest-copy">Buat akun atau masuk untuk menyimpan transaksi di database pribadi Anda.</p>
          <div className="guest-actions">
            <Link className="auth-submit guest-primary" href="/daftar">Buat akun</Link>
            <Link className="guest-secondary" href="/masuk">Masuk</Link>
          </div>
        </div>
        <div className="quick-stats">
          <article className="stat-card"><span className="stat-icon cyan-icon">↗</span><p className="stat-label">Pemasukan</p><strong>Catat</strong><span className="stat-footnote">Per akun</span></article>
          <article className="stat-card"><span className="stat-icon silver-icon">↘</span><p className="stat-label">Pengeluaran</p><strong>Pantau</strong><span className="stat-footnote">Riwayat pribadi</span></article>
        </div>
        <p className="bottom-disclaimer">Perlu melihat tampilan simulasi? <Link href="/demo" className="text-link">Buka demo dashboard</Link>. Data demo terpisah dari catatan keuangan akun.</p>
      </AppShell>
    );
  }

  const maxAmount = Math.max(
    1,
    ...transactions.slice(0, 6).map((item) => Number(item.amount)),
  );

  return (
    <AppShell>
      <section className="welcome-block">
        <div>
          <p className="eyebrow">DASHBOARD PERSONAL</p>
          <h1>Halo, <span>{user.displayName.split(" ")[0]}</span></h1>
          <p className="welcome-subtitle">Ringkasan catatan keuangan Anda.</p>
        </div>
        <div className="avatar-chip">{user.displayName.slice(0, 1).toUpperCase()}</div>
      </section>

      {error && <div className="inline-error" role="alert">{error}</div>}

      <section className="balance-card" aria-label="Saldo tercatat">
        <div className="balance-card-top">
          <div>
            <p className="balance-label">SALDO TERCATAT</p>
            <span className="balance-caption">Pemasukan dikurangi pengeluaran</span>
          </div>
          <span className="simulation-pill real-data-pill">DATA AKUN</span>
        </div>
        <p className="balance-value">{formatIDR(summary?.balance ?? "0")}</p>
        <div className="balance-card-footer">
          <span>{summary?.transactionCount ?? 0} catatan tersimpan</span>
          <span>IDR</span>
        </div>
        <div className="balance-orb balance-orb-one" />
        <div className="balance-orb balance-orb-two" />
      </section>

      <section className="quick-stats" aria-label="Ringkasan pemasukan dan pengeluaran">
        <article className="stat-card">
          <span className="stat-icon cyan-icon">↗</span>
          <p className="stat-label">Total pemasukan</p>
          <strong className="stat-money">{formatIDR(summary?.income ?? "0")}</strong>
          <span className="stat-footnote">Catatan pribadi</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon silver-icon">↘</span>
          <p className="stat-label">Total pengeluaran</p>
          <strong className="stat-money">{formatIDR(summary?.expense ?? "0")}</strong>
          <span className="stat-footnote">Catatan pribadi</span>
        </article>
      </section>

      <section className="content-section">
        <div className="section-heading">
          <div><p className="eyebrow">PENCATATAN</p><h2>Tambah transaksi</h2></div>
          <button className="text-button" onClick={() => setFormOpen((open) => !open)}>{formOpen ? "Tutup" : "+ Tambah"}</button>
        </div>

        {formOpen && (
          <form className="transaction-form" onSubmit={handleAddTransaction}>
            <div className="direction-switch">
              <button type="button" className={direction === "income" ? "direction-option selected income-selected" : "direction-option"} onClick={() => setDirection("income")}>Pemasukan</button>
              <button type="button" className={direction === "expense" ? "direction-option selected expense-selected" : "direction-option"} onClick={() => setDirection("expense")}>Pengeluaran</button>
            </div>
            <label className="form-field"><span>Deskripsi</span><input required minLength={2} maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Contoh: Gaji bulanan" /></label>
            <label className="form-field"><span>Kategori</span><input required minLength={2} maxLength={50} value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Contoh: Gaji" /></label>
            <label className="form-field"><span>Nominal (IDR)</span><input required type="number" inputMode="numeric" min="1" max="1000000000000" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Masukkan nominal" /></label>
            {saveError && <p className="form-error" role="alert">{saveError}</p>}
            <button className="auth-submit" type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan catatan"}</button>
            <p className="form-hint">Catatan ini adalah pembukuan pribadi dan tidak memindahkan uang.</p>
          </form>
        )}
      </section>

      <section className="content-section">
        <div className="section-heading">
          <div><p className="eyebrow">TERBARU</p><h2>Aktivitas keuangan</h2></div>
          <Link href="/aktivitas" className="text-link">Lihat semua →</Link>
        </div>

        <div className="chart-card">
          <div className="chart-header"><div><strong>Transaksi terbaru</strong><p>Ringkasan enam catatan terakhir.</p></div><span className="chart-tag">IDR</span></div>
          <div className="chart-bars">
            {transactions.slice(0, 6).length > 0 ? transactions.slice(0, 6).reverse().map((item) => (
              <div className="chart-column" key={item.id}>
                <div className={item.direction === "income" ? "chart-bar" : "chart-bar expense-bar"} style={{ height: Math.max(10, Math.min(100, Number(item.amount) / maxAmount * 100)) + "%" }} title={formatIDR(item.amount)} />
                <span>{item.direction === "income" ? "Masuk" : "Keluar"}</span>
              </div>
            )) : <div className="chart-empty"><span className="chart-empty-line" /><span>Grafik terisi setelah transaksi dibuat.</span></div>}
          </div>
          <div className="chart-footer"><span><i className="legend-dot" /> Pemasukan</span><span><i className="legend-dot expense-legend" /> Pengeluaran</span></div>
        </div>
      </section>

      <section className="content-section recent-section">
        <div className="section-heading"><div><p className="eyebrow">RIWAYAT</p><h2>Catatan terakhir</h2></div></div>
        <div className="activity-card">
          {transactions.slice(0, 4).length > 0 ? transactions.slice(0, 4).map((item) => (
            <div className="activity-row" key={item.id}>
              <div className={item.direction === "income" ? "activity-icon" : "activity-icon expense-icon"}>{item.direction === "income" ? "↗" : "↘"}</div>
              <div className="activity-description"><strong>{item.title}</strong><span>{item.category} · {formatDate(item.occurredAt)}</span></div>
              <strong className={item.direction === "income" ? "activity-amount" : "activity-amount expense-amount"}>{item.direction === "income" ? "+" : "−"}{formatIDR(item.amount)}</strong>
            </div>
          )) : <div className="empty-activity"><span className="empty-activity-icon">◷</span><strong>Belum ada transaksi</strong><p>Tambahkan pemasukan atau pengeluaran pertama Anda.</p></div>}
        </div>
      </section>

      <p className="bottom-disclaimer">Saldo dihitung dari transaksi pribadi yang Anda masukkan. Bukan saldo rekening bank atau bukti dana tersedia.</p>
    </AppShell>
  );
}
