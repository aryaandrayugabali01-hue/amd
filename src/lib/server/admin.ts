import { getDb } from "./db";
import { getCurrentUser } from "./session";

export function isAllowlistedAdminEmail(email:string):boolean {
  const allowlist=(process.env.ADMIN_EMAILS??"")
    .split(",").map(value=>value.trim().toLowerCase()).filter(Boolean);
  return allowlist.includes(email.trim().toLowerCase());
}

export async function grantAllowlistedAdminRole(userId:string,email:string):Promise<void> {
  if(!isAllowlistedAdminEmail(email)) return;
  const sql=getDb();
  await sql`UPDATE app_users SET role='admin',updated_at=NOW() WHERE id=${userId}`;
}

export async function getCurrentAdmin(){
  const user=await getCurrentUser();
  if(!user||user.role!=="admin") return null;
  return user;
}
