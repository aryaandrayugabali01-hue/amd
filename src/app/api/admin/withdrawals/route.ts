import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";
import { getCurrentAdmin } from "@/lib/server/admin";

export const runtime="nodejs";

export async function GET(){
  try{
    const admin=await getCurrentAdmin();
    if(!admin)return NextResponse.json({error:"Forbidden"},{status:403});
    const sql=getDb();
    const requests=await queryRows<Record<string,unknown>>(sql`
      SELECT
        w.id,w.user_id AS "userId",u.display_name AS "displayName",u.email,
        w.amount::text AS amount,w.currency,w.status,w.destination_bank AS "destinationBank",
        w.destination_account_name AS "destinationAccountName",
        w.destination_account_number AS "destinationAccountNumber",
        w.reference_note AS "referenceNote",w.review_note AS "reviewNote",
        w.reviewed_at AS "reviewedAt",w.settlement_reference AS "settlementReference",
        w.settled_at AS "settledAt",w.created_at AS "createdAt"
      FROM cash_movement_requests w
      JOIN app_users u ON u.id=w.user_id
      WHERE w.direction='withdrawal'
      ORDER BY CASE w.status WHEN 'pending_review' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
        w.created_at DESC
      LIMIT 200
    `);
    return NextResponse.json({requests});
  }catch(error){
    console.error("Admin withdrawal queue failed",error);
    return NextResponse.json({error:"Antrean penarikan tidak dapat dimuat."},{status:500});
  }
}
