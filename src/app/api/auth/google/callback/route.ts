import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createUserSession } from "@/lib/server/session";
import { findOrCreateGoogleUser,verifyGoogleIdToken } from "@/lib/server/google-oauth";

export const runtime="nodejs";

const cookieNames=["amd_google_state","amd_google_nonce","amd_google_verifier"];

function clearOAuthCookies(response:NextResponse){
  for(const name of cookieNames){
    response.cookies.set(name,"",{
      httpOnly:true,secure:process.env.NODE_ENV==="production",
      sameSite:"lax",path:"/api/auth/google",expires:new Date(0),maxAge:0
    });
  }
  return response;
}

function failure(request:Request,code:string){
  return clearOAuthCookies(NextResponse.redirect(new URL(`/masuk?error=${encodeURIComponent(code)}`,request.url)));
}

export async function GET(request:Request){
  const url=new URL(request.url);
  const code=url.searchParams.get("code");
  const state=url.searchParams.get("state");
  const oauthError=url.searchParams.get("error");
  if(oauthError) return failure(request,"google_cancelled");

  try{
    const store=await cookies();
    const savedState=store.get("amd_google_state")?.value;
    const nonce=store.get("amd_google_nonce")?.value;
    const verifier=store.get("amd_google_verifier")?.value;
    if(!code||!state||!savedState||state!==savedState||!nonce||!verifier) return failure(request,"google_state_invalid");

    const clientId=process.env.GOOGLE_CLIENT_ID;
    const clientSecret=process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri=process.env.GOOGLE_REDIRECT_URI;
    if(!clientId||!clientSecret||!redirectUri) return failure(request,"google_not_configured");

    const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{
      method:"POST",
      headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({
        code,client_id:clientId,client_secret:clientSecret,
        redirect_uri:redirectUri,grant_type:"authorization_code",code_verifier:verifier
      }),
      cache:"no-store"
    });
    const tokenPayload=await tokenResponse.json() as {id_token?:string};
    if(!tokenResponse.ok||!tokenPayload.id_token) return failure(request,"google_token_exchange_failed");

    const identity=await verifyGoogleIdToken(tokenPayload.id_token,nonce);
    const user=await findOrCreateGoogleUser(identity);

    // Build one final redirect response and attach every cookie to that response.
    // The account is created (or found) before the authenticated session is issued.
    // / is the public landing page; /dashboard is the mobile member workspace.
    const response=clearOAuthCookies(NextResponse.redirect(new URL("/dashboard",request.url)));
    await createUserSession(user.id,response);
    return response;
  }catch(error){
    const code=error instanceof Error?error.message:"";
    if(code==="ACCOUNT_DISABLED") return failure(request,"account_disabled");
    if(code==="GOOGLE_EMAIL_NOT_VERIFIED"||code==="GOOGLE_NONCE_INVALID"||code==="GOOGLE_ACCOUNT_MISMATCH") return failure(request,"google_identity_invalid");
    console.error("Google OAuth callback failed",error);
    return failure(request,"google_auth_failed");
  }
}
