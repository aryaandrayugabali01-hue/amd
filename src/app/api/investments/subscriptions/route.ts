import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/session";
import { isSameOriginJsonRequest,jsonError,readJsonObject } from "@/lib/server/http";
import { createSubscriptionRequest } from "@/services/server/investmentService";

export const runtime = "nodejs";

export async function POST(request:Request) {
  if(!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.",403);
  try {
    const user=await getCurrentUser();
    if(!user) return jsonError("Unauthorized",401);
    const body=await readJsonObject(request);
    if(!body) return jsonError("Format permintaan tidak valid.",400);

    const productId=typeof body.productId==="string"?body.productId:"";
    const amount=typeof body.amount==="string"?body.amount:typeof body.amount==="number"?String(body.amount):"";
    const key=typeof body.idempotencyKey==="string"?body.idempotencyKey:"";

    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) return jsonError("Produk tidak valid.",400);
    if(!/^\d{1,13}$/.test(amount)||BigInt(amount)<=BigInt(0)||BigInt(amount)>BigInt(1000000000000)) return jsonError("Nominal tidak valid.",400);
    if(body.productRiskAcknowledged!==true) return jsonError("Konfirmasi risiko produk diperlukan.",400);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) return jsonError("Kunci permintaan tidak valid.",400);

    const result=await createSubscriptionRequest({
      userId:user.id,productId,amount,idempotencyKey:key,
      productRiskAcknowledged:true
    });
    return NextResponse.json({subscription:result,message:"Permintaan tercatat dan menunggu peninjauan."},{status:result.duplicate===true?200:201});
  } catch(error) {
    const code=error instanceof Error?error.message:"";
    if(code==="PRODUCT_NOT_AVAILABLE") return jsonError("Produk tidak tersedia.",404);
    if(code==="BELOW_MINIMUM") return jsonError("Nominal di bawah minimum produk.",400);
    if(code==="INSUFFICIENT_WALLET_BALANCE") return jsonError("Saldo tersedia pada ledger wallet tidak mencukupi.",409);
    if(code==="RISK_PROFILE_REQUIRED") return jsonError("Lengkapi profil risiko sebelum melanjutkan.",409);
    if(code==="PRODUCT_RISK_ACK_REQUIRED") return jsonError("Konfirmasi risiko produk diperlukan.",400);
    if(code==="RISK_MISMATCH") return jsonError("Produk ini melampaui toleransi risiko yang tercatat di profil Anda.",409);
    if(code==="IDEMPOTENCY_CONFLICT") return jsonError("Kunci permintaan sudah digunakan untuk pengajuan berbeda.",409);
    console.error("Investment subscription request failed",error);
    return jsonError("Permintaan investasi tidak dapat dibuat.",500);
  }
}
