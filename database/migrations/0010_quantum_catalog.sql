-- Initial AMD Quantum catalogue: visible product definitions, not enabled offers.
-- Products remain draft until their asset mandate and official valuation are reviewed.
ALTER TABLE investment_products
  ADD COLUMN IF NOT EXISTS catalog_visible BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO investment_products (
  id,code,name,description,asset_class,currency,minimum_amount,
  target_amount,risk_level,term_days,status,risk_disclosure,catalog_visible
) VALUES
(
  '10000000-0000-4000-8000-000000000001',
  'QUANTUM_BASIC','Quantum Basic',
  'Paket pengenalan untuk investor pemula dengan akses laporan portofolio dan ringkasan valuasi.',
  'Mandat aset menunggu persetujuan','IDR',100000,
  NULL,'low',30,'draft',
  'Belum aktif. Mandat aset, sumber valuasi, kustodian, biaya, likuiditas, dan dokumen penawaran harus ditetapkan serta disetujui sebelum pengajuan dibuka. Nilai investasi dapat turun maupun naik.',
  TRUE
),
(
  '10000000-0000-4000-8000-000000000002',
  'QUANTUM_PRO','Quantum Pro',
  'Paket analitik lanjutan dengan laporan berkala dan dukungan prioritas.',
  'Mandat aset menunggu persetujuan','IDR',1000000,
  NULL,'moderate',90,'draft',
  'Belum aktif. Mandat aset, sumber valuasi, kustodian, biaya, likuiditas, dan dokumen penawaran harus ditetapkan serta disetujui sebelum pengajuan dibuka. Risiko dan nilai investasi dapat berubah.',
  TRUE
),
(
  '10000000-0000-4000-8000-000000000003',
  'QUANTUM_VIP','Quantum VIP',
  'Paket layanan premium dengan analitik portofolio mendalam dan dukungan prioritas VIP.',
  'Mandat aset menunggu persetujuan','IDR',10000000,
  NULL,'high',180,'draft',
  'Belum aktif. Produk ini memiliki klasifikasi risiko tinggi. Mandat aset, sumber valuasi, kustodian, biaya, likuiditas, dan dokumen penawaran harus ditetapkan serta disetujui sebelum pengajuan dibuka. Kerugian modal dapat terjadi.',
  TRUE
)
ON CONFLICT (code) DO UPDATE SET
  catalog_visible = TRUE,
  updated_at = NOW();
