import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";

export const runtime = "nodejs";

interface DemoProduct extends Record<string,unknown> {
  id:string; code:string; name:string; assetClass:string; description:string;
  riskLevel:string; termDays:number; minimumAmount:string; indicativePrice:string;
  dataLabel:string;
}
interface DemoActivity extends Record<string,unknown> {
  id:string; displayName:string; activityLabel:string; productName:string;
  exampleAmount:string; exampleProfit:string|null; occurredAt:string; dataLabel:string;
}

export async function GET() {
  try {
    const sql=getDb();
    const products=await queryRows<DemoProduct>(sql`
      SELECT p.id,p.code,p.name,p.asset_class AS "assetClass",
        p.description,p.risk_level AS "riskLevel",p.term_days AS "termDays",
        p.minimum_amount::text AS "minimumAmount",
        p.indicative_price::text AS "indicativePrice",
        p.data_label AS "dataLabel"
      FROM demo_investment_products p ORDER BY p.code
    `);
    const valuations=await queryRows<Record<string,unknown>>(sql`
      SELECT product_id AS "productId",valuation_date::text AS "valuationDate",
        ROUND(price_per_unit)::text AS "pricePerUnit",change_percent::text AS "changePercent",
        data_label AS "dataLabel"
      FROM demo_investment_valuations ORDER BY valuation_date
    `);
    const investors=await queryRows<DemoActivity>(sql`
      SELECT id,display_name AS "displayName",activity_label AS "activityLabel",
        product_name AS "productName",example_amount::text AS "exampleAmount",
        example_profit::text AS "exampleProfit",occurred_at AS "occurredAt",
        data_label AS "dataLabel"
      FROM demo_investor_activity ORDER BY occurred_at DESC
    `);
    return NextResponse.json({
      label:"CONTOH DEMO",
      disclaimer:"Seluruh produk, harga, valuasi, aktivitas investor, dan perubahan nilai di bawah ini adalah data fiktif untuk demonstrasi antarmuka. Bukan penawaran, transaksi, investor, atau kinerja aktual.",
      products,valuations,investors
    });
  } catch(error) {
    console.error("Demo investment examples failed",error);
    return NextResponse.json({error:"Data contoh tidak dapat dimuat."},{status:500});
  }
}
