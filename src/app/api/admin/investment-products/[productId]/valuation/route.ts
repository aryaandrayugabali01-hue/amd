import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { getCurrentAdmin } from "@/lib/server/admin";
import {
  isSameOriginJsonRequest,
  jsonError,
  readJsonObject,
} from "@/lib/server/http";

export const runtime = "nodejs";

const MAX_BIGINT = 9223372036854775807n;
const NAV_PATTERN = /^\d{1,16}(?:\.\d{1,8})?$/;

export async function POST(
  request: Request,
  context: { params: Promise<{ productId: string }> },
) {
  if (!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.", 403);

  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError("Forbidden", 403);

    const { productId } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) {
      return jsonError("Produk tidak valid.", 400);
    }

    const body = await readJsonObject(request);
    if (!body) return jsonError("Format permintaan tidak valid.", 400);

    const valuationDate = typeof body.valuationDate === "string" ? body.valuationDate : "";
    const navPerUnit = typeof body.navPerUnit === "string" ? body.navPerUnit.trim() : "";
    const totalAssetValue = typeof body.totalAssetValue === "string" ? body.totalAssetValue.trim() : "";
    const methodology = typeof body.methodology === "string" ? body.methodology.trim() : "";
    const sourceReference = typeof body.sourceReference === "string" ? body.sourceReference.trim() : "";

    const jakartaToday = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    if (!/^\d{4}-\d{2}-\d{2}$/.test(valuationDate)
      || Number.isNaN(Date.parse(`${valuationDate}T00:00:00.000Z`))
      || new Date(`${valuationDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== valuationDate
      || valuationDate > jakartaToday) {
      return jsonError("Tanggal valuasi tidak valid.", 400);
    }

    if (!NAV_PATTERN.test(navPerUnit)) return jsonError("NAV per unit harus berupa angka positif dengan maksimal 8 desimal.", 400);
    const [navWhole, navFraction = ""] = navPerUnit.split(".");
    const navScaled = BigInt(navWhole) * 100000000n + BigInt(navFraction.padEnd(8, "0"));
    if (navScaled <= 0n) return jsonError("NAV per unit harus lebih besar dari nol.", 400);

    if (!/^\d{1,19}$/.test(totalAssetValue) || BigInt(totalAssetValue) > MAX_BIGINT) {
      return jsonError("Nilai total aset harus berupa angka Rupiah bulat yang valid.", 400);
    }
    if (methodology.length < 12 || methodology.length > 1000) {
      return jsonError("Metodologi valuasi wajib diisi (12 sampai 1.000 karakter).", 400);
    }
    if (sourceReference.length > 255) return jsonError("Referensi sumber maksimal 255 karakter.", 400);

    const sql = getDb();
    const eligibility = await queryRows<{ status: string; dateExists: boolean }>(sql`
      SELECT p.status,
        EXISTS (
          SELECT 1 FROM investment_valuations v
          WHERE v.product_id = p.id AND v.valuation_date = ${valuationDate}::date
        ) AS "dateExists"
      FROM investment_products p
      WHERE p.id = ${productId}::uuid
        AND p.code IN ('QUANTUM_BASIC', 'QUANTUM_PRO', 'QUANTUM_VIP')
      LIMIT 1
    `);
    if (!eligibility[0]) return jsonError("Produk tidak ditemukan dalam katalog yang disetujui.", 404);
    if (!["draft", "open"].includes(eligibility[0].status)) {
      return jsonError("Status produk saat ini tidak mengizinkan penerbitan valuasi.", 409);
    }
    if (eligibility[0].dateExists) {
      return jsonError("Tanggal valuasi ini sudah tercatat. Gunakan tanggal valuasi yang berbeda.", 409);
    }

    const rows = await queryRows<{ valuationId: string | null }>(sql`
      SELECT publish_investment_valuation(
        ${productId}::uuid,
        ${admin.id}::uuid,
        ${valuationDate}::date,
        ${navPerUnit}::numeric,
        ${totalAssetValue}::bigint,
        ${methodology},
        ${sourceReference || null}
      )::text AS "valuationId"
    `);
    if (!rows[0]?.valuationId) {
      return jsonError("Valuasi gagal diterbitkan karena status produk berubah. Muat ulang katalog Admin.", 409);
    }

    return NextResponse.json({
      valuationId: rows[0].valuationId,
      status: "published",
      productStatus: "open",
      message: "Valuasi diterbitkan. Produk berstatus tersedia di katalog.",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "VALUATION_DATE_EXISTS") return jsonError("Tanggal valuasi ini sudah tercatat. Gunakan tanggal valuasi yang berbeda.", 409);
    if (code === "VALUATION_PRODUCT_NOT_FOUND") return jsonError("Produk tidak ditemukan dalam katalog yang disetujui.", 404);
    if (code === "VALUATION_PRODUCT_NOT_PUBLISHABLE") return jsonError("Status produk saat ini tidak mengizinkan penerbitan valuasi.", 409);
    if (code === "VALUATION_ADMIN_NOT_AUTHORIZED") return jsonError("Akun Admin tidak aktif atau tidak memiliki izin.", 403);
    if (code === "VALUATION_NAV_INVALID" || code === "VALUATION_ASSET_VALUE_INVALID"
      || code === "VALUATION_DATE_INVALID" || code === "VALUATION_METHODOLOGY_REQUIRED") {
      return jsonError("Data valuasi tidak memenuhi ketentuan penerbitan.", 400);
    }
    console.error("Admin valuation publication failed", error);
    return jsonError("Valuasi tidak dapat diterbitkan.", 500);
  }
}
