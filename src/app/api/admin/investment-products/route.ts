import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { getCurrentAdmin } from "@/lib/server/admin";

export const runtime = "nodejs";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const sql = getDb();
    const products = await queryRows<Record<string, unknown>>(sql`
      SELECT
        p.id, p.code, p.name, p.description, p.minimum_amount::text AS "minimumAmount",
        p.term_days AS "termDays", p.risk_level AS "riskLevel", p.status,
        p.catalog_visible AS "catalogVisible",
        latest.id AS "valuationId",
        latest.valuation_date::text AS "valuationDate",
        latest.nav_per_unit::text AS "navPerUnit",
        latest.total_asset_value::text AS "totalAssetValue",
        latest.methodology, latest.source_reference AS "sourceReference",
        latest.published_at AS "publishedAt"
      FROM investment_products p
      LEFT JOIN LATERAL (
        SELECT id, valuation_date, nav_per_unit, total_asset_value,
          methodology, source_reference, published_at
        FROM investment_valuations
        WHERE product_id = p.id AND status = 'published' AND approved_by IS NOT NULL
        ORDER BY valuation_date DESC, published_at DESC
        LIMIT 1
      ) latest ON TRUE
      WHERE p.code IN ('QUANTUM_BASIC', 'QUANTUM_PRO', 'QUANTUM_VIP')
      ORDER BY CASE p.code
        WHEN 'QUANTUM_BASIC' THEN 1
        WHEN 'QUANTUM_PRO' THEN 2
        WHEN 'QUANTUM_VIP' THEN 3
        ELSE 4 END
    `);

    return NextResponse.json({ products, source: "approved_valuation_records" }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Admin investment catalogue load failed", error);
    return NextResponse.json({ error: "Katalog investasi Admin tidak dapat dimuat." }, { status: 500 });
  }
}
