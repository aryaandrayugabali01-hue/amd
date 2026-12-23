"use client";

import Image from "next/image";
import { useEffect,useState, type FormEvent } from "react";
import { GoogleAuthLink } from "@/components/GoogleAuthLink";

type AuthMode = "login" | "register";

export function AuthForm({ mode }: { mode: AuthMode }) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isRegister = mode === "register";

  useEffect(()=>{
    const code=new URLSearchParams(window.location.search).get("error");
    const messages:Record<string,string>={
      google_not_configured:"Google login belum dikonfigurasi di server.",
      google_cancelled:"Proses login Google dibatalkan.",
      google_state_invalid:"Sesi Google tidak valid. Silakan ulangi.",
      google_callback_replayed:"Callback Google sudah pernah diproses. Mulai login Google dari tombol kembali.",
      google_authorization_code_invalid:"Kode otorisasi Google sudah kedaluwarsa atau telah digunakan. Mulai login Google kembali.",
      google_redirect_mismatch:"Alamat callback Google tidak cocok dengan konfigurasi server.",
      google_token_exchange_failed:"Google tidak dapat menyelesaikan proses login.",
      google_identity_invalid:"Identitas Google tidak dapat diverifikasi.",
      account_disabled:"Akun ini sedang dinonaktifkan. Hubungi admin.",
      google_email_already_registered:"Email ini sudah memiliki akun kata sandi yang belum terverifikasi. Masuk dengan kata sandi terlebih dahulu.",
      google_auth_failed:"Login Google gagal. Silakan coba kembali.",
      admin_required:"Panel admin hanya dapat dibuka oleh akun admin.",
      session_required:"Sesi login tidak ditemukan. Silakan masuk kembali.",
      session_unavailable:"Sesi akun belum dapat diperiksa. Coba kembali beberapa saat lagi."
    };
    if(code&&messages[code])setError(messages[code]);
  },[]);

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

      // Verify that the browser can read the session cookie before navigating.
      // This prevents a successful API response from looking like a broken
      // post-login page when the session was not actually persisted.
      const sessionResponse = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "same-origin",
      });

      if (!sessionResponse.ok) {
        setError(
          sessionResponse.status === 401
            ? "Akun berhasil diproses, tetapi sesi belum terbentuk. Silakan coba masuk kembali."
            : "Sesi akun belum dapat diverifikasi. Silakan coba kembali.",
        );
        return;
      }

      window.location.replace("/dashboard");
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi dan konfigurasi backend.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-brand">
        <Image
          src="/assets/amd-logo.svg"
          alt="AMD Quantum"
          width={210}
          height={63}
          priority
          className="h-12 w-auto"
        />
        <span className="assignment-tag">TUGAS UJIAN</span>
      </div>

      <section className="auth-card">
        <p className="eyebrow">{isRegister ? "BUAT AKUN" : "SELAMAT DATANG KEMBALI"}</p>
        <h1>{isRegister ? "Buat akun investor" : "Masuk ke AMD Quantum"}</h1>
        <p className="auth-intro">
          {isRegister
            ? "Daftar untuk melihat produk, valuasi, dan mengelola portofolio Anda."
            : "Masuk untuk melihat portofolio, subscription, dan aktivitas akun Anda."}
        </p>

        <GoogleAuthLink
          className="google-auth-button"
          label={isRegister ? "Daftar dengan Google" : "Masuk dengan Google"}
        />
        <div className="auth-divider"><span>atau dengan email</span></div>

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
          Pengguna baru maupun yang sudah memiliki akun dapat menggunakan Google.
        </p>
      </section>

      <p className="auth-footnote">
        Identitas Google diverifikasi di server sebelum akun dibuat atau dihubungkan.
      </p>
    </div>
  );
}
