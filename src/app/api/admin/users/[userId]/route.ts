import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";
import { getCurrentAdmin } from "@/lib/server/admin";
import { isSameOriginJsonRequest,jsonError,readJsonObject } from "@/lib/server/http";

export const runtime="nodejs";

export async function PATCH(request:Request,context:{params:Promise<{userId:string}>}){
  if(!isSameOriginJsonRequest(request))return jsonError("Permintaan tidak valid.",403);
  try{
    const admin=await getCurrentAdmin();
    if(!admin)return jsonError("Forbidden",403);
    const {userId}=await context.params;
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId))
      return jsonError("ID pengguna tidak valid.",400);
    if(userId===admin.id)return jsonError("Admin tidak dapat menonaktifkan akunnya sendiri.",409);
    const body=await readJsonObject(request);
    if(!body||typeof body.isActive!=="boolean")return jsonError("Status akun tidak valid.",400);

    const sql=getDb();
    // User state, session revocation, and audit record commit atomically.
    const users=await queryRows<Record<string,unknown>>(sql`
      WITH updated_user AS (
        UPDATE app_users
        SET is_active=${body.isActive},updated_at=NOW()
        WHERE id=${userId} AND role='user'
        RETURNING id,email,display_name AS "displayName",is_active AS "isActive"
      ),
      revoked_sessions AS (
        UPDATE app_sessions
        SET revoked_at=NOW()
        WHERE user_id=(SELECT id FROM updated_user)
          AND revoked_at IS NULL
          AND ${body.isActive===false}
        RETURNING id
      ),
      audit_log AS (
        INSERT INTO admin_audit_logs(
          id,admin_user_id,action,target_type,target_id,details
        )
        SELECT
          gen_random_uuid(),
          ${admin.id},
          CASE WHEN ${body.isActive} THEN 'activate_user' ELSE 'deactivate_user' END,
          'user',
          updated_user.id,
          jsonb_build_object('isActive',updated_user."isActive")
        FROM updated_user
        RETURNING id
      )
      SELECT id,email,"displayName","isActive" FROM updated_user
    `);
    if(!users[0])return jsonError("Pengguna tidak ditemukan atau bukan akun user.",404);
    return NextResponse.json({user:users[0],message:"Status akun diperbarui."});
  }catch(error){
    console.error("Admin user status update failed",error);
    return jsonError("Kontrol akun pengguna gagal.",500);
  }
}
