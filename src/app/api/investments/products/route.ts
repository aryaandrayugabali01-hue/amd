import { NextResponse } from "next/server";
import { getAvailableProducts } from "@/services/server/investmentService";

export const runtime = "nodejs";

export async function GET() {
  try {
    const products = await getAvailableProducts();
    return NextResponse.json({ products, source: "approved_catalogue" });
  } catch (error) {
    console.error("Investment product catalogue failed", error);
    return NextResponse.json({ error: "Katalog investasi belum tersedia." }, { status: 500 });
  }
}
