import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/session";
import { isSameOriginJsonRequest,jsonError,readJsonObject } from "@/lib/server/http";

export const runtime="nodejs";

/**
 * Provider adapter intentionally remains disabled until a gateway is selected
 * and its signed checkout/webhook adapter is configured.
 */
export async function POST(request:Request){
  if(!isSameOriginJsonRequest(request))return jsonError("Permintaan tidak valid.",403);
  try{
    const user=await getCurrentUser();
    if(!user)return jsonError("Unauthorized",401);
    const body=await readJsonObject(request);
    if(!body)return jsonError("Format permintaan tidak valid.",400);
    const amount=typeof body.amount==="string"?body.amount:typeof body.amount==="number"?String(body.amount):"";
    if(!/^\d{1,13}$/.test(amount)||BigInt(amount)<=BigInt(0)||BigInt(amount)>BigInt(1000000000000))
      return jsonError("Nominal deposit tidak valid.",400);
    if(!process.env.PAYMENT_GATEWAY_PROVIDER){
      return NextResponse.json({error:"Payment gateway belum dikonfigurasi. Deposit belum dapat dibuat."},{status:503});
    }
    return NextResponse.json({
      error:"Adapter provider belum tersedia. Pilih dan konfigurasi provider payment gateway sebelum mengaktifkan deposit.",
      provider:process.env.PAYMENT_GATEWAY_PROVIDER
    },{status:501});
  }catch(error){
    console.error("Payment gateway deposit failed",error);
    return jsonError("Permintaan pembayaran tidak dapat dibuat.",500);
  }
}
