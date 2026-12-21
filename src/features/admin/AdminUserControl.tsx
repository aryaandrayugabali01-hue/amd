"use client";

import { useEffect, useState } from "react";
import { formatDate } from "@/lib/format";

interface AdminManagedUser {
  id: string;
  displayName: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  pendingRequests: number;
}

export function AdminUserControl() {
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Daftar pengguna gagal dimuat.");
      setUsers(payload.users as AdminManagedUser[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function toggleUser(user: AdminManagedUser) {
    const nextActive = !user.isActive;
    const reason = (notes[user.id] ?? "").trim();
    if (nextActive && reason.length < 3) {
      setError("Isi catatan pengaktifan minimal 3 karakter.");
      return;
    }
    const verb = nextActive ? "mengaktifkan kembali" : "menonaktifkan";
    if (!window.confirm("Lanjutkan " + verb + " akun " + user.displayName + "?")) return;

    setBusyId(user.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id: user.id, active: nextActive, note: reason }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Status akun gagal diubah.");
      setNotice(payload.message ?? "Status akun berhasil diperbarui.");
      setNotes((current) => ({ ...current, [user.id]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusyId("");
    }
  }

  const activeCount = users.filter((user) => user.isActive).length;
  const disabledCount = users.length - activeCount;

  return (
    <section className="admin-section">
      <div className="admin-section-heading">
        <div>
          <p className="eyebrow">USER ACCESS</p>
          <h2>Kontrol pengguna</h2>
        </div>
        <button className="text-button" type="button" onClick={() => { setLoading(true); void load(); }}>Muat ulang</button>
      </div>
      <div className="admin-user-totals">
        <span>{users.length} akun ditampilkan</span>
        <span>{activeCount} aktif · {disabledCount} nonaktif</span>
      </div>
      <p className="admin-user-policy">Admin dapat mengaktifkan atau menonaktifkan akun pengguna. Akun Admin lain tidak ditampilkan dan hanya dapat dikelola melalui penugasan role oleh pemilik operasional.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {loading ? (
        <div className="loading-panel"><span className="loading-spinner" />Memuat pengguna...</div>
      ) : users.length === 0 ? (
        <div className="admin-empty"><strong>Belum ada akun pengguna</strong><p>Akun yang terdaftar akan tampil di bagian ini.</p></div>
      ) : (
        <div className="admin-user-list">
          {users.map((user) => (
            <article className="admin-user-card" key={user.id}>
              <div className="admin-user-head">
                <div>
                  <strong>{user.displayName}</strong>
                  <span>{user.email}</span>
                </div>
                <span className={"admin-user-status " + (user.isActive ? "active" : "disabled")}>
                  {user.isActive ? "Aktif" : "Nonaktif"}
                </span>
              </div>
              <div className="admin-user-meta">
                <span>Daftar: {formatDate(user.createdAt)}</span>
                <span>{user.pendingRequests} permintaan pending</span>
              </div>
              <label className="form-field">
                <span>Catatan tindakan</span>
                <input
                  maxLength={500}
                  value={notes[user.id] ?? ""}
                  onChange={(event) => setNotes((current) => ({ ...current, [user.id]: event.target.value }))}
                  placeholder="Alasan / referensi kontrol akun"
                />
              </label>
              <button
                className={user.isActive ? "admin-user-disable" : "admin-user-enable"}
                type="button"
                disabled={busyId === user.id}
                onClick={() => void toggleUser(user)}
              >
                {busyId === user.id ? "Memproses..." : user.isActive ? "Nonaktifkan akses" : "Aktifkan kembali"}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
