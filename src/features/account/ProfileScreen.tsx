"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { GoogleAuthLink } from "@/components/GoogleAuthLink";
import { BRAND } from "@/config/brand";

interface User {
  id: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
}

export function ProfileScreen() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) return null;
        if (!response.ok) throw new Error("Informasi akun tidak dapat dimuat.");
        const payload = await response.json();
        return payload.user as User;
      })
      .then((account) => { if (active) setUser(account); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Terjadi kesalahan."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function handleLogout() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: "{}",
      });
      if (!response.ok) throw new Error("Logout gagal.");
      router.replace("/masuk");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logout gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <section className="page-heading-block">
        <p className="eyebrow">PENGATURAN AKUN</p>
        <h1>Profil <span>pengguna</span></h1>
        <p>Informasi akun AMD Quantum Anda.</p>
      </section>

      {loading ? <div className="loading-panel"><span className="loading-spinner" />Memuat akun...</div> : user ? (
        <>
          <section className="profile-membership-panel">
            <div className="profile-membership-glow"/>
            <div className="profile-membership-top">
              <span>AMD QUANTUM · MEMBER IDENTITY</span>
              <span className="profile-status">● ACCOUNT ACTIVE</span>
            </div>
            <div className="profile-membership-main">
              <div className="profile-avatar">{user.displayName.slice(0, 1).toUpperCase()}</div>
              <div className="profile-membership-name">
                <strong>{user.displayName}</strong>
                <span>{user.email}</span>
              </div>
            </div>
            <div className="profile-membership-footer">
              <span className="profile-member-tier">{user.role === "admin" ? "ADMIN ACCOUNT" : "QUANTUM MEMBER"}</span>
              <span className="profile-member-footnote">Identity status follows verified sign-in data</span>
            </div>
          </section>
          <section className="profile-settings-panel">
            <div className="profile-settings-heading">
              <p className="eyebrow">ACCOUNT CONTROL</p>
              <h2>Security & Settings</h2>
              <span>Kelola akses dan informasi akun Anda.</span>
            </div>
            <div className="settings-list">
              <div className="settings-row"><div className="settings-row-icon">◎</div><div><strong>Status akun</strong><span>Akun terdaftar dan dapat digunakan</span></div><span className="settings-value">Aktif</span></div>
              <div className="settings-row"><div className="settings-row-icon">◈</div><div><strong>Nama aplikasi</strong><span>{BRAND.name}</span></div></div>
              <div className="settings-row"><div className="settings-row-icon">⌘</div><div><strong>Penyimpanan data</strong><span>PostgreSQL · per akun</span></div></div>
              <div className="settings-row"><div className="settings-row-icon">▣</div><div><strong>Keamanan sesi</strong><span>Cookie HttpOnly · SameSite Lax</span></div><span className="settings-value">Aktif</span></div>
              {user.role === "admin" && <Link href="/admin" className="settings-row admin-profile-link"><div className="settings-row-icon">⚙</div><div><strong>Panel admin</strong><span>Kelola penarikan dan akun pengguna</span></div><span className="settings-value">Buka →</span></Link>}
            </div>
          </section>
          {error && <p className="form-error">{error}</p>}
          <button className="logout-button" onClick={handleLogout} disabled={busy}>{busy ? "Keluar..." : "Keluar dari akun"}</button>
        </>
      ) : (
        <div className="activity-card empty-activity large-empty">
          <strong>Anda belum masuk</strong>
          <p>Masuk ke akun untuk melihat profil dan catatan keuangan.</p>
          <GoogleAuthLink className="outline-link" />
        </div>
      )}

      <p className="bottom-disclaimer">Pengaturan email, pemulihan kata sandi, dan verifikasi email memerlukan layanan email yang belum dikonfigurasi.</p>
    </AppShell>
  );
}
