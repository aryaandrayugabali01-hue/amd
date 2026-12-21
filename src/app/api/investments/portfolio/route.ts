import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/session";
import { getInvestorPortfolio } from "@/services/server/investmentService";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user=await getCurrentUser();
    if(!user) return NextResponse.json({error:"Unauthorized"},{status:401});
    return NextResponse.json({portfolio:await getInvestorPortfolio(user.id)});
  } catch(error) {
    console.error("Investor portfolio read failed",error);
    return NextResponse.json({error:"Portofolio tidak dapat dimuat."},{status:500});
  }
}
