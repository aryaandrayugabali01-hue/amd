import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";
import { getCurrentAdmin } from "@/lib/server/admin";

export const runtime="nodejs";

export async function GET(){
  try{
    const admin=await getCurrentAdmin();
    if(!admin)return NextResponse.json({error:"Forbidden"},{status:403});
    const sql=getDb();
    const users=await queryRows<Record<string,unknown>>(sql`
      SELECT id,email,display_name AS "displayName",is_active AS "isActive",
        created_at AS "createdAt"
      FROM app_users WHERE role='user'
      ORDER BY created_at DESC LIMIT 200
    `);
    return NextResponse.json({users});
  }catch(error){
    console.error("Admin user list failed",error);
    return NextResponse.json({error:"Daftar pengguna tidak dapat dimuat."},{status:500});
  }
}
