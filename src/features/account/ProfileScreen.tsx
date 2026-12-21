import { AppShell } from "@/components/layout/AppShell";
import { BRAND } from "@/config/brand";

export function ProfileScreen() {
  return (
    <AppShell>
      <section className="page-heading-block">
        <p className="eyebrow">PENGATURAN AKUN</p>
        <h1>Profil <span>pengguna</span></h1>
        <p>Informasi lingkungan pratinjau AMD Quantum.</p>
      </section>

      <section className="profile-card">
        <div className="profile-avatar">AQ</div>
        <div>
          <strong>{BRAND.name}</strong>
          <span>Demo account</span>
        </div>
        <span className="profile-status">PREVIEW</span>
      </section>

      <section className="settings-list">
        <div className="settings-row">
          <div className="settings-row-icon">◎</div>
          <div><strong>Status akun</strong><span>Mode pratinjau lokal</span></div>
          <span className="settings-value">Demo</span>
        </div>
        <div className="settings-row">
          <div className="settings-row-icon">◈</div>
          <div><strong>Nama aplikasi</strong><span>{BRAND.name}</span></div>
        </div>
        <div className="settings-row">
          <div className="settings-row-icon">⌘</div>
          <div><strong>Platform</strong><span>Mobile web application</span></div>
        </div>
        <div className="settings-row">
          <div className="settings-row-icon">◷</div>
          <div><strong>Simulator saldo</strong><span>Berjalan setiap 5 detik selama halaman aktif</span></div>
        </div>
      </section>

      <div className="profile-notice">
        <strong>Autentikasi belum diaktifkan</strong>
        <p>Halaman ini adalah profil pratinjau. Login, data identitas, dan pengaturan akun memerlukan kontrak backend resmi.</p>
      </div>

      <p className="bottom-disclaimer">Profil dan status di halaman ini bukan data akun produksi.</p>
    </AppShell>
  );
}
