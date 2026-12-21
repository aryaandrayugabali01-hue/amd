-- Demo-only examples for AMD Quantum UI preview.
-- All seeded records are isolated in demo_* tables and carry CONTOH DEMO.
-- They are never mixed into real investor products, subscriptions, or ledger.

CREATE TABLE IF NOT EXISTS demo_investment_products (
  id UUID PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  asset_class VARCHAR(60) NOT NULL,
  description VARCHAR(1200) NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low','moderate','high')),
  term_days INTEGER NOT NULL CHECK (term_days > 0),
  minimum_amount BIGINT NOT NULL CHECK (minimum_amount > 0),
  indicative_price BIGINT NOT NULL CHECK (indicative_price > 0),
  data_label TEXT NOT NULL DEFAULT 'CONTOH DEMO' CHECK (data_label = 'CONTOH DEMO'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS demo_investment_valuations (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES demo_investment_products(id) ON DELETE CASCADE,
  valuation_date DATE NOT NULL,
  price_per_unit NUMERIC(20,4) NOT NULL CHECK (price_per_unit > 0),
  change_percent NUMERIC(8,4) NOT NULL,
  data_label TEXT NOT NULL DEFAULT 'CONTOH DEMO' CHECK (data_label = 'CONTOH DEMO'),
  UNIQUE(product_id, valuation_date)
);
CREATE INDEX IF NOT EXISTS demo_investment_valuations_date_idx
  ON demo_investment_valuations(product_id,valuation_date DESC);
CREATE TABLE IF NOT EXISTS demo_investor_activity (
  id UUID PRIMARY KEY,
  display_name VARCHAR(80) NOT NULL,
  activity_label VARCHAR(120) NOT NULL,
  product_name VARCHAR(120) NOT NULL,
  example_amount BIGINT NOT NULL CHECK (example_amount >= 0),
  example_profit BIGINT,
  occurred_at TIMESTAMPTZ NOT NULL,
  data_label TEXT NOT NULL DEFAULT 'CONTOH DEMO' CHECK (data_label = 'CONTOH DEMO')
);
CREATE INDEX IF NOT EXISTS demo_investor_activity_occurred_idx
  ON demo_investor_activity(occurred_at DESC);

INSERT INTO demo_investment_products
  (id,code,name,asset_class,description,risk_level,term_days,minimum_amount,indicative_price)
VALUES
  ('a0000000-0000-4000-8000-000000000001','DEMO-FI-01','Contoh Pendapatan Tetap','Pendapatan tetap','Contoh tampilan produk pendapatan tetap. Seluruh angka dan produk ini fiktif untuk demonstrasi aplikasi.','low',180,100000,1000),
  ('a0000000-0000-4000-8000-000000000002','DEMO-BL-02','Contoh Portofolio Seimbang','Campuran aset','Contoh portofolio campuran untuk memperagakan kartu risiko dan valuasi. Data tidak mewakili penawaran investasi aktual.','moderate',365,250000,1000),
  ('a0000000-0000-4000-8000-000000000003','DEMO-GR-03','Contoh Pertumbuhan','Pertumbuhan','Contoh produk berisiko tinggi untuk memperlihatkan bahwa nilai juga dapat turun. Bukan penawaran investasi aktual.','high',730,500000,1000)
ON CONFLICT (code) DO NOTHING;

INSERT INTO demo_investment_valuations
  (id,product_id,valuation_date,price_per_unit,change_percent)
VALUES
  ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',CURRENT_DATE - 30,1000,0),
  ('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001',CURRENT_DATE - 15,1006,0.6000),
  ('b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001',CURRENT_DATE,1012,1.2000),
  ('b0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000002',CURRENT_DATE - 30,1000,0),
  ('b0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000002',CURRENT_DATE - 15,1015,1.5000),
  ('b0000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-000000000002',CURRENT_DATE,1028,2.8000),
  ('b0000000-0000-4000-8000-000000000007','a0000000-0000-4000-8000-000000000003',CURRENT_DATE - 30,1000,0),
  ('b0000000-0000-4000-8000-000000000008','a0000000-0000-4000-8000-000000000003',CURRENT_DATE - 15,985,-1.5000),
  ('b0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003',CURRENT_DATE,975,-2.5000)
ON CONFLICT (product_id,valuation_date) DO NOTHING;

INSERT INTO demo_investor_activity
  (id,display_name,activity_label,product_name,example_amount,example_profit,occurred_at)
VALUES
  ('c0000000-0000-4000-8000-000000000001','Contoh Investor A','Contoh alokasi','Contoh Pendapatan Tetap',5000000,60000,NOW()-INTERVAL '18 minutes'),
  ('c0000000-0000-4000-8000-000000000002','Contoh Investor B','Contoh pembelian unit','Contoh Portofolio Seimbang',2500000,70000,NOW()-INTERVAL '42 minutes'),
  ('c0000000-0000-4000-8000-000000000003','Contoh Investor C','Contoh evaluasi portofolio','Contoh Pertumbuhan',1000000,-25000,NOW()-INTERVAL '2 hours')
ON CONFLICT (id) DO NOTHING;
