"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDate, formatIDR } from "@/lib/format";

type Direction = "deposit" | "withdrawal";
type ReviewAction = "approve" | "reject";

interface CashRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  direction: Direction;
  amount: string;
  currency: string;
  paymentMethod: string | null;
  referenceNote: string | null;
  status: string;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewerName: string | null;
}

interface AuditEvent {
  id: string;
  action: string;
  createdAt: string;
  adminName: string;
  details: {
    direction?: Direction;
    amount?: string;
    status?: string;
    reviewNote?: string | null;
  };
}

interface Props {
  adminName: string;
}

function statusLabel(status: string) {
  switch (status) {
    case "pending_review": return "Menunggu review";
    case "approved": return "Disetujui · menunggu settlement";
    case "rejected": return "Ditolak";
    case "settled": return "Selesai";
    case "cancelled": return "Dibatalkan";
    default: return status;
  }
}

export function AdminCashMovementsScreen({ adminName }: Props) {
  const [requests, setRequests] = useState<CashRequest[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/admin/cash-movements", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Data review tidak dapat dimuat.");
      setRequests(payload.requests as CashRequest[]);
      setAuditEvents(payload.auditEvents as AuditEvent[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const pendingCount = useMemo(
    () => requests.filter((item) => item.status === "pending_review").length,
    [requests],
  );
  const depositCount = useMemo(
    () => requests.filter((item) => item.direction === "deposit" && item.status === "pending_review").length,
    [requests],
  );
  const withdrawalCount = useMemo(
    () => requests.filter((item) => item.direction === "withdrawal" && item.status === "pending_review").length,
    [requests],
  );
  const visibleRequests = filter === "pending"
    ? requests.filter((item) => item.status === "pending_review")
    : requests;

  async function review(id: string, action: ReviewAction) {
    const note = (notes[id] ?? "").trim();
    if (action === "reject" && note.length < 5) {
      setError("Isi alasan penolakan minimal 5 karakter.");
      return;
    }
    const actionText = action === "approve" ? "menyetujui" : "menolak";
    if (!window.confirm("Lanjutkan " + actionText + " permintaan ini?")) return;

    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/cash-movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id, action, note }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Review gagal diproses.");
      setNotice(payload.message ?? "Review berhasil disimpan.");
      setNotes((current) => ({ ...current, [id]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div>
          <p className="eyebrow">AMD QUANTUM · OPERATIONS</p>
          <h1>Panel <span>Admin</span></h1>
          <p className="admin-subtitle">Verifikasi permintaan deposit dan withdrawal.</p>
        </div>
        <div className="admin-identity">
          <span className="admin-avatar">A</span>
          <span><strong>{adminName}</strong><small>Admin</small></span>
        </div>
      </header>

      <section className="admin-summary-grid" aria-label="Ringkasan permintaan">
        <article className="admin-summary-card">
          <span>Menunggu review</span>
          <strong>{pendingCount}</strong>
          <small>Total permintaan pending</small>
        </article>
        <article className="admin-summary-card">
          <span>Deposit</span>
          <strong>{depositCount}</strong>
          <small>Menunggu pemeriksaan</small>
        </article>
        <article className="admin-summary-card">
          <span>Withdrawal</span>
          <strong>{withdrawalCount}</strong>
          <small>Menunggu pemeriksaan</small>
        </article>
      </section>

      <section className="admin-integrity-note">
        <strong>Kontrol pencatatan dana</strong>
        <p>Persetujuan hanya mengubah status review. Saldo dan ledger tidak berubah sampai penerimaan atau pembayaran dana benar-benar diverifikasi dan dicatat melalui proses settlement.</p>
      </section>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}

      <section className="admin-section">
        <div className="admin-section-heading">
          <div>
            <p className="eyebrow">CASH MOVEMENTS</p>
            <h2>Permintaan transaksi</h2>
          </div>
          <button className="text-button" type="button" onClick={() => { setLoading(true); void load(); }}>Muat ulang</button>
        </div>

        <div className="admin-filter" role="group" aria-label="Filter permintaan">
          <button type="button" className={filter === "pending" ? "selected" : ""} onClick={() => setFilter("pending")}>Pending ({pendingCount})</button>
          <button type="button" className={filter === "all" ? "selected" : ""} onClick={() => setFilter("all")}>Semua</button>
        </div>

        {loading ? (
          <div className="loading-panel"><span className="loading-spinner" />Memuat permintaan...</div>
        ) : visibleRequests.length === 0 ? (
          <div className="admin-empty">
            <span>✓</span>
            <strong>{filter === "pending" ? "Tidak ada permintaan pending" : "Belum ada permintaan transaksi"}</strong>
            <p>Permintaan baru dari pengguna akan tampil di sini.</p>
          </div>
        ) : (
          <div className="admin-request-list">
            {visibleRequests.map((item) => (
              <article className="admin-request-card" key={item.id}>
                <div className="admin-request-heading">
                  <div>
                    <p className="eyebrow">{item.direction === "deposit" ? "DEPOSIT" : "WITHDRAWAL"}</p>
                    <h3>{formatIDR(item.amount)}</h3>
                  </div>
                  <span className={"admin-status status-" + item.status}>{statusLabel(item.status)}</span>
                </div>

                <div className="admin-request-user">
                  <strong>{item.userName}</strong>
                  <span>{item.userEmail}</span>
                  <small>ID: {item.id}</small>
                </div>

                <dl className="admin-request-details">
                  <div><dt>Diajukan</dt><dd>{formatDate(item.createdAt)}</dd></div>
                  <div><dt>Metode</dt><dd>{item.paymentMethod || "Belum diisi"}</dd></div>
                  <div className="admin-reference"><dt>Referensi dari pengguna</dt><dd>{item.referenceNote || "Tidak ada referensi"}</dd></div>
                  {item.reviewedAt && <div><dt>Direview</dt><dd>{formatDate(item.reviewedAt)} · {item.reviewerName || "Admin"}</dd></div>}
                  {item.reviewNote && <div className="admin-reference"><dt>Catatan review</dt><dd>{item.reviewNote}</dd></div>}
                </dl>

                {item.status === "pending_review" && (
                  <div className="admin-review-actions">
                    <label className="form-field">
                      <span>Catatan review / alasan penolakan</span>
                      <input
                        value={notes[item.id] ?? ""}
                        maxLength={500}
                        onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                        placeholder="Catatan singkat untuk audit"
                      />
                    </label>
                    <div className="admin-button-row">
                      <button type="button" className="admin-approve-button" disabled={busyId === item.id} onClick={() => void review(item.id, "approve")}>
                        {busyId === item.id ? "Memproses..." : "Setujui"}
                      </button>
                      <button type="button" className="admin-reject-button" disabled={busyId === item.id} onClick={() => void review(item.id, "reject")}>
                        Tolak
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="admin-section">
        <div className="admin-section-heading">
          <div>
            <p className="eyebrow">AUDIT TRAIL</p>
            <h2>Aktivitas review terbaru</h2>
          </div>
        </div>
        <div className="admin-audit-list">
          {auditEvents.length ? auditEvents.map((event) => (
            <div className="admin-audit-row" key={event.id}>
              <div>
                <strong>{event.action === "cash_movement.approve" ? "Menyetujui permintaan" : "Menolak permintaan"}</strong>
                <span>{event.adminName} · {formatDate(event.createdAt)}</span>
              </div>
              <span className="admin-audit-value">{event.details.direction === "deposit" ? "Deposit" : "Withdrawal"} · {event.details.amount ? formatIDR(event.details.amount) : "-"}</span>
            </div>
          )) : <p className="admin-audit-empty">Belum ada aktivitas review.</p>}
        </div>
      </section>

      <footer className="admin-footer">
        <a href="/">Kembali ke dashboard pengguna</a>
        <p>AMD Quantum · Akses terbatas untuk akun dengan role Admin.</p>
      </footer>
    </main>
  );
}
