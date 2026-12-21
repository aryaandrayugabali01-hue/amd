import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/session";
import { isSameOriginJsonRequest, jsonError, readJsonObject } from "@/lib/server/http";
import {
  getRiskProfile, saveRiskProfile,
  type RiskProfileInput, type RiskTolerance, type InvestmentExperience, type InvestmentHorizon,
} from "@/services/server/investmentService";

export const runtime = "nodejs";

const riskOptions: RiskTolerance[] = ["conservative","moderate","aggressive"];
const experienceOptions: InvestmentExperience[] = ["beginner","intermediate","experienced"];
const horizonOptions: InvestmentHorizon[] = ["under_1_year","1_to_3_years","over_3_years"];

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return jsonError("Unauthorized",401);
    return NextResponse.json({profile:await getRiskProfile(user.id)});
  } catch (error) {
    console.error("Risk profile read failed",error);
    return jsonError("Profil risiko tidak dapat dimuat.",500);
  }
}

export async function PUT(request:Request) {
  if(!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.",403);
  try {
    const user=await getCurrentUser();
    if(!user) return jsonError("Unauthorized",401);
    const body=await readJsonObject(request);
    if(!body) return jsonError("Format permintaan tidak valid.",400);

    if(!riskOptions.includes(body.riskTolerance as RiskTolerance)
      || !experienceOptions.includes(body.investmentExperience as InvestmentExperience)
      || !horizonOptions.includes(body.investmentHorizon as InvestmentHorizon)
      || body.acknowledged !== true) {
      return jsonError("Lengkapi profil dan konfirmasi pemahaman risiko.",400);
    }
    const profile=await saveRiskProfile(user.id,body as unknown as RiskProfileInput);
    return NextResponse.json({profile});
  } catch(error) {
    console.error("Risk profile update failed",error);
    return jsonError("Profil risiko tidak dapat disimpan.",500);
  }
}
