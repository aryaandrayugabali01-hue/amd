"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type AuthMode = "login" | "register";

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isRegister = mode === "register";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          ...(isRegister ? { displayName } : {}),
          email,
          password,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Permintaan gagal.");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi dan konfigurasi backend.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-brand">
        <div className="brand-mark">AQ</div>
        <div className="brand-copy">
          <strong>AMD Quantum</strong>
          <span>QUANTUM FINANCE</span>
        </div>
      </div>

      <section className="auth-card">
        <p className="eyebrow">{isRegister ? "BUAT AKUN" : "SELAMAT DATANG KEMBALI"}</p>
        <h1>{isRegister ? "Mulai catatan keuangan" : "Masuk ke akun"}</h1>
        <p className="auth-intro">
          {isRegister
            ? "Buat akun pribadi untuk menyimpan catatan pemasukan dan pengeluaran."
            : "Masuk untuk melihat saldo tercatat dan aktivitas keuangan Anda."}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegister && (
            <label className="form-field">
              <span>Nama lengkap</span>
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoComplete="name"
                minLength={2}
                maxLength={100}
                required
                placeholder="Nama Anda"
              />
            </label>
          )}

          <label className="form-field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              maxLength={254}
              required
              placeholder="nama@email.com"
            />
          </label>

          <label className="form-field">
            <span>Kata sandi</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isRegister ? "new-password" : "current-password"}
              minLength={isRegister ? 12 : 1}
              maxLength={128}
              required
              placeholder={isRegister ? "Minimal 12 karakter" : "Masukkan kata sandi"}
            />
            {isRegister && <small>Gunakan minimal 12 karakter.</small>}
          </label>

          {error && <p className="form-error" role="alert">{error}</p>}

          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? "Memproses..." : isRegister ? "Buat akun" : "Masuk"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister ? "Sudah memiliki akun?" : "Belum memiliki akun?"}{" "}
          <Link href={isRegister ? "/masuk" : "/daftar"}>
            {isRegister ? "Masuk" : "Daftar"}
          </Link>
        </p>
      </section>

      <p className="auth-footnote">
        Data keuangan disimpan sebagai catatan pribadi. Fitur ini bukan rekening bank atau layanan investasi.
      </p>
    </div>
  );
}
