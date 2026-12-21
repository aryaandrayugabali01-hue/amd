import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";
import { getCurrentAdmin } from "@/lib/server/admin";
import { isSameOriginJsonRequest,jsonError,readJsonObject } from "@/lib/server/http";

export const runtime="nodejs";

export async function PATCH(request:Request,context:{params:Promise<{requestId:string}>}){
  if(!isSameOriginJsonRequest(request))return jsonError("Permintaan tidak valid.",403);
  try{
    const admin=await getCurrentAdmin();
    if(!admin)return jsonError("Forbidden",403);
    const {requestId}=await context.params;
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))
      return jsonError("ID permintaan tidak valid.",400);
    const body=await readJsonObject(request);
    if(!body)return jsonError("Format permintaan tidak valid.",400);
    const action=body.action;
    const note=typeof body.note==="string"?body.note.trim():"";
    const payoutReference=typeof body.payoutReference==="string"?body.payoutReference.trim():"";
    const sql=getDb();
    let rows:Record<string,unknown>[]=[];

    if(action==="approve"){
      rows=await queryRows<Record<string,unknown>>(sql`
        UPDATE cash_movement_requests
        SET status='approved',reviewed_by=${admin.id},reviewed_at=NOW(),
          review_note=${note||null},updated_at=NOW()
        WHERE id=${requestId} AND direction='withdrawal' AND status='pending_review'
        RETURNING id,status,user_id AS "userId"
      `);
    }else if(action==="reject"){
      rows=await queryRows<Record<string,unknown>>(sql`
        UPDATE cash_movement_requests
        SET status='rejected',reviewed_by=${admin.id},reviewed_at=NOW(),
          review_note=${note||"Ditolak oleh admin"},updated_at=NOW()
        WHERE id=${requestId} AND direction='withdrawal' AND status='pending_review'
        RETURNING id,status,user_id AS "userId"
      `);
    }else if(action==="settle"){
      if(payoutReference.length<3||payoutReference.length>160)
        return jsonError("Referensi transfer wajib diisi (3–160 karakter).",400);
      rows=await queryRows<Record<string,unknown>>(sql`
        UPDATE cash_movement_requests
        SET status='settled',settlement_reference=${payoutReference},settled_at=NOW(),updated_at=NOW()
        WHERE id=${requestId} AND direction='withdrawal' AND status='approved'
        RETURNING id,status,user_id AS "userId"
      `);
    }else return jsonError("Aksi tidak dikenal.",400);

    if(!rows[0])return jsonError("Status permintaan berubah atau aksi tidak diizinkan.",409);
    await sql`
      INSERT INTO admin_audit_logs(id,admin_user_id,action,target_type,target_id,details)
      VALUES(
        ${randomUUID()},${admin.id},${String(action)}_withdrawal,'withdrawal',${requestId},
        ${JSON.stringify({note,payoutReference})}::jsonb
      )
    `;
    return NextResponse.json({request:rows[0],message:"Status penarikan diperbarui."});
  }catch(error){
    console.error("Admin withdrawal review failed",error);
    return jsonError("Penanganan penarikan gagal.",500);
  }
}
