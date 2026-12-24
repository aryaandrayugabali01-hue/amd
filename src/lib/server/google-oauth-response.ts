import { NextResponse } from "next/server";

const LEGACY_OAUTH_COOKIE_NAMES = [
  "amd_google_state",
  "amd_google_nonce",
  "amd_google_verifier",
] as const;

export function clearLegacyOAuthCookies(response: NextResponse): NextResponse {
  for (const name of LEGACY_OAUTH_COOKIE_NAMES) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth/google",
      expires: new Date(0),
      maxAge: 0,
    });
  }
  return response;
}

export function preventOAuthCaching(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}
