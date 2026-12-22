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
    const action=typeof body.action==="string"?body.action:"";
    const note=typeof body.note==="string"?body.note.trim():"";
    const payoutReference=typeof body.payoutReference==="string"?body.payoutReference.trim():"";

    if(!["approve","reject","settle"].includes(action))
      return jsonError("Aksi penarikan tidak dikenal.",400);
    if(note.length>500)return jsonError("Catatan Admin maksimal 500 karakter.",400);
    if(action==="settle"&&(payoutReference.length<3||payoutReference.length>160))
      return jsonError("Referensi transfer wajib diisi (3–160 karakter).",400);

    const sql=getDb();
    const rows=await queryRows<Record<string,unknown>>(sql\`
      SELECT * FROM review_withdrawal_request(
        \${requestId}::uuid,
        \${admin.id}::uuid,
        \${action}::text,
        \${note||null}::text,
        \${payoutReference||null}::varchar(160)
      )
    \`);
    const result=rows[0];
    if(!result)return jsonError("Permintaan penarikan tidak ditemukan.",404);

    return NextResponse.json({
      request:{
        id:String(result.request_id),
        status:String(result.request_status),
        userId:String(result.target_user_id)
      },
      duplicate:result.duplicate===true,
      message:result.duplicate===true
        ?"Status permintaan sudah tercatat sebelumnya."
        :action==="settle"
          ?"Penarikan ditandai selesai dan jurnal ledger telah dicatat."
          :action==="reject"
            ?"Permintaan ditolak dan dana dikembalikan ke saldo tersedia."
            :"Permintaan disetujui. Dana tetap dicadangkan sampai transfer selesai."
    });
  }catch(error){
    const message=error instanceof Error?error.message:"";
    console.error("Admin withdrawal review failed",error);
    if(/WITHDRAWAL_(NOT_APPROVABLE|NOT_REJECTABLE|NOT_SETTLEABLE|RESERVED_FUNDS_MISSING|SETTLEMENT_REFERENCE_CONFLICT)/.test(message)){
      return jsonError("Status berubah atau saldo cadangan tidak cocok. Muat ulang antrean Admin.",409);
    }
    if(/WITHDRAWAL_REQUEST_NOT_FOUND/.test(message)){
      return jsonError("Permintaan penarikan tidak ditemukan.",404);
    }
    return jsonError("Penanganan penarikan gagal.",500);
  }
}
