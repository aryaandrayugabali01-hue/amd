import { randomBytes,createHash } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime="nodejs";

const cookieOptions={
  httpOnly:true,
  secure:process.env.NODE_ENV==="production",
  sameSite:"lax" as const,
  path:"/api/auth/google",
  maxAge:600
};

export async function GET(request:Request){
  const clientId=process.env.GOOGLE_CLIENT_ID;
  const redirectUri=process.env.GOOGLE_REDIRECT_URI;
  if(!clientId||!process.env.GOOGLE_CLIENT_SECRET||!redirectUri){
    return NextResponse.redirect(new URL("/masuk?error=google_not_configured",request.url));
  }

  const state=randomBytes(32).toString("base64url");
  const nonce=randomBytes(32).toString("base64url");
  const verifier=randomBytes(48).toString("base64url");
  const challenge=createHash("sha256").update(verifier).digest("base64url");
  const url=new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id",clientId);
  url.searchParams.set("redirect_uri",redirectUri);
  url.searchParams.set("response_type","code");
  url.searchParams.set("scope","openid email profile");
  url.searchParams.set("state",state);
  url.searchParams.set("nonce",nonce);
  url.searchParams.set("code_challenge",challenge);
  url.searchParams.set("code_challenge_method","S256");
  url.searchParams.set("prompt","select_account");

  const response=NextResponse.redirect(url);
  response.cookies.set("amd_google_state",state,cookieOptions);
  response.cookies.set("amd_google_nonce",nonce,cookieOptions);
  response.cookies.set("amd_google_verifier",verifier,cookieOptions);
  return response;
}
