import { NextResponse } from "next/server";
import { getAvailableProducts,getUpcomingProducts } from "@/services/server/investmentService";

export const runtime = "nodejs";

export async function GET() {
  try {
    const [products,upcomingProducts]=await Promise.all([
      getAvailableProducts(),
      getUpcomingProducts()
    ]);
    return NextResponse.json({products,upcomingProducts,source:"verified_catalogue"});
  } catch(error) {
    console.error("Investment product catalogue failed",error);
    return NextResponse.json({error:"Katalog investasi belum tersedia."},{status:500});
  }
}
