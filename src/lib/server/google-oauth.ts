import { randomBytes,randomUUID } from "node:crypto";
import { createRemoteJWKSet,jwtVerify } from "jose";
import { getDb,queryRows } from "./db";
import { hashPassword } from "./security";
import { isAllowlistedAdminEmail } from "./admin";

const GOOGLE_JWKS=createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export interface GoogleIdentity {
  sub:string;
  email:string;
  name:string;
  emailVerified:boolean;
}

function requiredEnv(name:string):string {
  const value=process.env[name];
  if(!value) throw new Error(`${name} is not configured.`);
  return value;
}

export async function verifyGoogleIdToken(idToken:string,expectedNonce:string):Promise<GoogleIdentity>{
  const clientId=requiredEnv("GOOGLE_CLIENT_ID");
  const {payload}=await jwtVerify(idToken,GOOGLE_JWKS,{
    issuer:["https://accounts.google.com","accounts.google.com"],
    audience:clientId,
    algorithms:["RS256"]
  });
  if(typeof payload.sub!=="string"||!payload.sub) throw new Error("GOOGLE_SUB_MISSING");
  if(typeof payload.nonce!=="string"||payload.nonce!==expectedNonce) throw new Error("GOOGLE_NONCE_INVALID");
  if(typeof payload.email!=="string"||!payload.email_verified) throw new Error("GOOGLE_EMAIL_NOT_VERIFIED");
  const email=payload.email.trim();
  if(email.length<3||email.length>254||!/^\S+@\S+\.\S+$/.test(email)) throw new Error("GOOGLE_EMAIL_INVALID");
  const name=(typeof payload.name==="string"&&payload.name.trim()?payload.name.trim():email.split("@")[0]).slice(0,100);
  return {sub:payload.sub,email,name,emailVerified:true};
}

interface UserRow extends Record<string,unknown>{
  id:string;email:string;displayName:string;role:"user"|"admin";isActive:boolean;
}

export async function findOrCreateGoogleUser(identity:GoogleIdentity):Promise<UserRow>{
  const sql=getDb();
  const normalizedEmail=identity.email.toLowerCase();
  const existingGoogle=await queryRows<UserRow>(sql`
    SELECT id,email,display_name AS "displayName",role,is_active AS "isActive"
    FROM app_users WHERE google_sub=${identity.sub} LIMIT 1
  `);
  if(existingGoogle[0]){
    if(!existingGoogle[0].isActive) throw new Error("ACCOUNT_DISABLED");
    if(isAllowlistedAdminEmail(identity.email)&&existingGoogle[0].role!=="admin"){
      await sql`UPDATE app_users SET role='admin',updated_at=NOW() WHERE id=${existingGoogle[0].id}`;
      existingGoogle[0].role="admin";
    }
    return existingGoogle[0];
  }

  const existingEmail=await queryRows<UserRow & {googleSub:string|null;emailVerified:boolean}>(sql`
    SELECT id,email,display_name AS "displayName",role,is_active AS "isActive",
      google_sub AS "googleSub",(email_verified_at IS NOT NULL) AS "emailVerified"
    FROM app_users WHERE normalized_email=${normalizedEmail} LIMIT 1
  `);
  if(existingEmail[0]){
    if(!existingEmail[0].isActive) throw new Error("ACCOUNT_DISABLED");
    if(existingEmail[0].googleSub&&existingEmail[0].googleSub!==identity.sub) throw new Error("GOOGLE_ACCOUNT_MISMATCH");
    // Matching an unverified email is not enough to take over a password account.
    if(!existingEmail[0].emailVerified) throw new Error("GOOGLE_EMAIL_ALREADY_REGISTERED");
    const role=isAllowlistedAdminEmail(identity.email)?"admin":existingEmail[0].role;
    const linked=await queryRows<UserRow>(sql`
      UPDATE app_users SET
        google_sub=${identity.sub},
        email_verified_at=COALESCE(email_verified_at,NOW()),
        role=${role},
        updated_at=NOW()
      WHERE id=${existingEmail[0].id}
      RETURNING id,email,display_name AS "displayName",role,is_active AS "isActive"
    `);
    if(!linked[0]) throw new Error("GOOGLE_ACCOUNT_LINK_FAILED");
    return linked[0];
  }

  const id=randomUUID();
  const randomPassword= randomBytes(48).toString("base64url");
  const passwordHash=await hashPassword(randomPassword);
  const role=isAllowlistedAdminEmail(identity.email)?"admin":"user";
  try{
    const created=await queryRows<UserRow>(sql`
      INSERT INTO app_users(
        id,email,normalized_email,display_name,password_hash,email_verified_at,google_sub,role
      )
      VALUES(
        ${id},${identity.email},${normalizedEmail},${identity.name},${passwordHash},
        NOW(),${identity.sub},${role}
      )
      RETURNING id,email,display_name AS "displayName",role,is_active AS "isActive"
    `);
    if(!created[0]) throw new Error("GOOGLE_USER_CREATE_FAILED");
    return created[0];
  }catch(error){
    const raced=await queryRows<UserRow>(sql`
      SELECT id,email,display_name AS "displayName",role,is_active AS "isActive"
      FROM app_users WHERE google_sub=${identity.sub} LIMIT 1
    `);
    if(raced[0]&&raced[0].isActive) return raced[0];
    throw error;
  }
}
