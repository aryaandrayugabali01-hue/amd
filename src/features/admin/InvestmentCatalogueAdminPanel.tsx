"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatIDR, formatDate } from "@/lib/format";

interface Product {
  id: string;
  code: string;
  name: string;
  description: string;
  minimumAmount: string;
  termDays: number | null;
  riskLevel: string;
  status: string;
  catalogVisible: boolean;
  valuationId: string | null;
  valuationDate: string | null;
  navPerUnit: string | null;
  totalAssetValue: string | null;
  methodology: string | null;
  sourceReference: string | null;
  publishedAt: string | null;
}

interface ValuationDraft {
  valuationDate: string;
  navPerUnit: string;
  totalAssetValue: string;
  methodology: string;
  sourceReference: string;
}

const riskLabel: Record<string, string> = {
  low: "Rendah",
  moderate: "Sedang",
  high: "Tinggi",
};

function localDate(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function emptyDraft(): ValuationDraft {
  return {
    valuationDate: localDate(),
    navPerUnit: "",
    totalAssetValue: "",
    methodology: "",
    sourceReference: "",
  };
}

export function InvestmentCatalogueAdminPanel() {
  const [products, setProducts] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ValuationDraft>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/investment-products", { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Data produk tidak dapat dimuat.");
      setProducts(payload.products as Product[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Data produk tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function updateDraft(productId: string, field: keyof ValuationDraft, value: string) {
    setDrafts((previous) => ({
      ...previous,
      [productId]: { ...(previous[productId] ?? emptyDraft()), [field]: value },
    }));
  }

  async function publishValuation(event: FormEvent<HTMLFormElement>, product: Product) {
    event.preventDefault();
    const draft = drafts[product.id] ?? emptyDraft();
    if (!window.confirm(
      `Terbitkan valuasi ${product.name} dan aktifkan penawaran setelah data disetujui?`,
    )) return;

    setBusyId(product.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/investment-products/${product.id}/valuation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(draft),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Penerbitan valuasi gagal.");
      setNotice(`${product.name}: valuasi diterbitkan dan status produk diperbarui.`);
      setDrafts((previous) => ({ ...previous, [product.id]: emptyDraft() }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Penerbitan valuasi gagal.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="content-section admin-investment-products">
      <div className="section-heading">
        <div>
          <p className="eyebrow">PRODUCT & VALUATION CONTROL</p>
          <h2>Produk & valuasi resmi</h2>
        </div>
        <button className="text-button" type="button" onClick={() => void load()}>Muat ulang</button>
      </div>
      <p className="admin-product-intro">
        Masukkan NAV per unit dan nilai aset sesuai dokumen valuasi yang disetujui.
        Penerbitan menyimpan identitas Admin, sumber, tanggal, dan riwayat perubahan.
      </p>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {loading ? <div className="loading-panel"><span className="loading-spinner" />Memuat produk...</div>
        : products.length === 0 ? <div className="activity-card empty-activity"><strong>Produk katalog tidak ditemukan</strong></div>
        : products.map((product) => {
          const draft = drafts[product.id] ?? emptyDraft();
          const published = product.valuationId !== null;
          return (
            <article className="admin-product-card" key={product.id}>
              <div className="admin-product-card-head">
                <div>
                  <p className="eyebrow">{product.code}</p>
                  <h3>{product.name}</h3>
                </div>
                <span className={product.status === "open" ? "product-status-pill product-status-open" : "product-status-pill"}>
                  {product.status === "open" ? "TERSEDIA" : product.status.toUpperCase()}
                </span>
              </div>
              <p className="admin-product-description">{product.description}</p>
              <div className="admin-product-facts">
                <div><span>Modal minimum</span><strong>{formatIDR(product.minimumAmount)}</strong></div>
                <div><span>Tenor</span><strong>{product.termDays ? `${product.termDays} hari` : "Belum ditentukan"}</strong></div>
                <div><span>Risiko</span><strong>{riskLabel[product.riskLevel] ?? product.riskLevel}</strong></div>
              </div>

              {published ? (
                <div className="admin-published-valuation">
                  <div className="admin-published-title">
                    <span>VALUASI TERBIT TERAKHIR</span>
                    <strong>{product.valuationDate ? formatDate(product.valuationDate) : "Tanggal tidak tersedia"}</strong>
                  </div>
                  <div className="admin-published-metrics">
                    <div><span>NAV / unit</span><strong>{product.navPerUnit}</strong></div>
                    <div><span>Total nilai aset</span><strong>{product.totalAssetValue ? formatIDR(product.totalAssetValue) : "Rp0"}</strong></div>
                  </div>
                  {product.sourceReference && <p>Sumber: {product.sourceReference}</p>}
                </div>
              ) : (
                <div className="admin-valuation-pending">
                  <strong>Belum ada valuasi resmi terbit</strong>
                  <span>Produk belum dapat menerima pengajuan investasi.</span>
                </div>
              )}

              <form className="admin-valuation-form" onSubmit={(event) => void publishValuation(event, product)}>
                <div className="admin-valuation-form-heading">
                  <strong>{published ? "Terbitkan valuasi berikutnya" : "Terbitkan valuasi dan buka penawaran"}</strong>
                  <span>Nilai harus sama dengan dokumen persetujuan.</span>
                </div>
                <label className="form-field">
                  <span>Tanggal valuasi</span>
                  <input type="date" required value={draft.valuationDate} onChange={(event) => updateDraft(product.id, "valuationDate", event.target.value)} />
                </label>
                <label className="form-field">
                  <span>NAV per unit (IDR)</span>
                  <input type="text" inputMode="decimal" autoComplete="off" required maxLength={25} placeholder="Contoh format: 1.025,50000000" value={draft.navPerUnit} onChange={(event) => updateDraft(product.id, "navPerUnit", event.target.value.replace(",", "."))} />
                </label>
                <label className="form-field">
                  <span>Total nilai aset (IDR)</span>
                  <input type="text" inputMode="numeric" autoComplete="off" required maxLength={19} placeholder="Angka Rupiah tanpa pemisah" value={draft.totalAssetValue} onChange={(event) => updateDraft(product.id, "totalAssetValue", event.target.value.replace(/[^0-9]/g, ""))} />
                </label>
                <label className="form-field">
                  <span>Metodologi valuasi</span>
                  <textarea required minLength={12} maxLength={1000} rows={3} value={draft.methodology} onChange={(event) => updateDraft(product.id, "methodology", event.target.value)} placeholder="Sumber data, metode perhitungan, dan dasar valuasi..." />
                </label>
                <label className="form-field">
                  <span>Referensi dokumen / sumber (opsional)</span>
                  <input type="text" maxLength={255} value={draft.sourceReference} onChange={(event) => updateDraft(product.id, "sourceReference", event.target.value)} placeholder="Nomor dokumen atau URL sumber resmi" />
                </label>
                <button className="auth-submit" disabled={busyId === product.id}>
                  {busyId === product.id ? "Menerbitkan..." : published ? "Terbitkan Valuasi Baru" : "Terbitkan & Aktifkan Produk"}
                </button>
              </form>
            </article>
          );
        })}
      <p className="bottom-disclaimer">
        Produk aktif menampilkan NAV terakhir yang diterbitkan. Valuasi bukan jaminan keuntungan
        dan perlu diperbarui berdasarkan dokumen penilaian resmi.
      </p>
    </section>
  );
}
