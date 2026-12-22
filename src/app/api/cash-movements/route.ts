import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/session";
import { isSameOriginJsonRequest,jsonError,readJsonObject } from "@/lib/server/http";

export const runtime="nodejs";

export async function GET(){
  try{
    const user=await getCurrentUser();
    if(!user)return jsonError("Unauthorized",401);
    const sql=getDb();
    const requests=await queryRows<Record<string,unknown>>(sql`
      SELECT id,direction,amount::text AS amount,currency,
        destination_bank AS "destinationBank",destination_account_name AS "destinationAccountName",
        destination_account_number AS "destinationAccountNumber",
        reference_note AS "referenceNote",status,created_at AS "createdAt",
        reviewed_at AS "reviewedAt",review_note AS "reviewNote",
        settlement_reference AS "settlementReference",settled_at AS "settledAt"
      FROM cash_movement_requests
      WHERE user_id=${user.id} AND direction='withdrawal'
      ORDER BY created_at DESC LIMIT 100
    `);
    return NextResponse.json({requests});
  }catch(error){
    console.error("Withdrawal request list failed",error);
    return jsonError("Riwayat penarikan tidak dapat dimuat.",500);
  }
}

export async function POST(request:Request){
  if(!isSameOriginJsonRequest(request))return jsonError("Permintaan tidak valid.",403);
  try{
    const user=await getCurrentUser();
    if(!user)return jsonError("Unauthorized",401);
    const body=await readJsonObject(request);
    if(!body)return jsonError("Format permintaan tidak valid.",400);

    if(body.direction!=="withdrawal"){
      return jsonError("Deposit diproses melalui payment gateway, bukan permintaan admin.",400);
    }

    const amount=typeof body.amount==="number"?String(body.amount):body.amount;
    const destinationBank=typeof body.destinationBank==="string"?body.destinationBank.trim():"";
    const destinationAccountName=typeof body.destinationAccountName==="string"?body.destinationAccountName.trim():"";
    const destinationAccountNumber=typeof body.destinationAccountNumber==="string"?body.destinationAccountNumber.trim():"";
    const referenceNote=typeof body.referenceNote==="string"?body.referenceNote.trim():"";
    const key=typeof body.idempotencyKey==="string"?body.idempotencyKey:randomUUID();

    if(typeof amount!=="string"||!/^\d{1,13}$/.test(amount)||BigInt(amount)<=BigInt(0)||BigInt(amount)>BigInt(1000000000000))
      return jsonError("Nominal penarikan tidak valid.",400);
    if(destinationBank.length<2||destinationBank.length>80
      ||destinationAccountName.length<2||destinationAccountName.length>120
      ||destinationAccountNumber.length<4||destinationAccountNumber.length>80)
      return jsonError("Lengkapi nama bank, pemilik, dan nomor rekening tujuan.",400);
    if(referenceNote.length>255)return jsonError("Catatan terlalu panjang.",400);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key))
      return jsonError("Kunci permintaan tidak valid.",400);

    const sql=getDb();
    const requestId=randomUUID();
    const rows=await queryRows<Record<string,unknown>>(sql`
      SELECT * FROM create_withdrawal_request(
        ${requestId}::uuid,
        ${user.id}::uuid,
        ${key}::uuid,
        ${amount}::bigint,
        ${destinationBank}::varchar(80),
        ${destinationAccountName}::varchar(120),
        ${destinationAccountNumber}::varchar(80),
        ${referenceNote||null}::varchar(255)
      )
    `);

    const result=rows[0];
    if(!result)return jsonError("Permintaan penarikan tidak dapat diproses.",500);
    if(result.request_status==="insufficient_funds"){
      return NextResponse.json({
        error:"Saldo tersedia tidak mencukupi untuk nominal penarikan.",
        availableBalance:String(result.available_balance??"0")
      },{status:409});
    }

    const requestRecord={
      id:String(result.request_id),
      direction:"withdrawal",
      amount,
      status:String(result.request_status)
    };
    return NextResponse.json({
      request:requestRecord,
      duplicate:result.duplicate===true,
      availableBalance:String(result.available_balance??"0"),
      message:result.duplicate===true
        ?"Permintaan penarikan ini sudah tercatat sebelumnya."
        :"Permintaan dicatat dan dananya telah dicadangkan dari saldo tersedia."
    },{status:result.duplicate===true?200:201});
  }catch(error){
    console.error("Withdrawal request create failed",error);
    return jsonError("Permintaan penarikan tidak dapat disimpan.",500);
  }
}
