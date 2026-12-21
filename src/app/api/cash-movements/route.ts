import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/session";
import { isSameOriginJsonRequest,jsonError,readJsonObject } from "@/lib/server/http";

export const runtime="nodejs";

export async function GET() {
  try {
    const user=await getCurrentUser();
    if(!user) return jsonError("Unauthorized",401);
    const sql=getDb();
    const requests=await queryRows<Record<string,unknown>>(sql`
      SELECT id,direction,amount::text AS amount,currency,payment_method AS "paymentMethod",
        reference_note AS "referenceNote",status,created_at AS "createdAt",
        reviewed_at AS "reviewedAt",review_note AS "reviewNote"
      FROM cash_movement_requests
      WHERE user_id=${user.id}
      ORDER BY created_at DESC LIMIT 100
    `);
    return NextResponse.json({requests});
  } catch(error) {
    console.error("Cash movement list failed",error);
    return jsonError("Permintaan transaksi tidak dapat dimuat.",500);
  }
}

export async function POST(request:Request) {
  if(!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.",403);
  try {
    const user=await getCurrentUser();
    if(!user) return jsonError("Unauthorized",401);
    const body=await readJsonObject(request);
    if(!body) return jsonError("Format permintaan tidak valid.",400);

    const direction=body.direction;
    const amount=typeof body.amount==="number"?String(body.amount):body.amount;
    const paymentMethod=typeof body.paymentMethod==="string"?body.paymentMethod.trim():"";
    const referenceNote=typeof body.referenceNote==="string"?body.referenceNote.trim():"";
    const key=typeof body.idempotencyKey==="string"?body.idempotencyKey:randomUUID();

    if(direction!=="deposit"&&direction!=="withdrawal") return jsonError("Jenis permintaan tidak valid.",400);
    if(typeof amount!=="string"||!/^\d{1,13}$/.test(amount)||BigInt(amount)<=BigInt(0)||BigInt(amount)>BigInt(1000000000000)) return jsonError("Nominal tidak valid.",400);
    if(paymentMethod.length>60||referenceNote.length>255) return jsonError("Informasi pembayaran terlalu panjang.",400);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) return jsonError("Kunci permintaan tidak valid.",400);

    const sql=getDb();
    const id=randomUUID();
    const result=await queryRows<Record<string,unknown>>(sql`
      INSERT INTO cash_movement_requests(
        id,user_id,idempotency_key,direction,amount,payment_method,reference_note,status
      )
      VALUES(${id},${user.id},${key},${direction},${amount},${paymentMethod||null},${referenceNote||null},'pending_review')
      ON CONFLICT(user_id,idempotency_key) DO NOTHING
      RETURNING id,direction,amount::text AS amount,status,created_at AS "createdAt"
    `);
    if(result[0]) return NextResponse.json({request:result[0],message:"Permintaan menunggu pemeriksaan. Saldo belum berubah."},{status:201});

    const existing=await queryRows<Record<string,unknown>>(sql`
      SELECT id,direction,amount::text AS amount,status,created_at AS "createdAt"
      FROM cash_movement_requests
      WHERE user_id=${user.id} AND idempotency_key=${key} LIMIT 1
    `);
    if(existing[0]) return NextResponse.json({request:existing[0],duplicate:true,message:"Permintaan ini sudah pernah dicatat."});
    return jsonError("Permintaan tidak dapat disimpan.",500);
  } catch(error) {
    console.error("Cash movement request failed",error);
    return jsonError("Permintaan tidak dapat disimpan.",500);
  }
}
