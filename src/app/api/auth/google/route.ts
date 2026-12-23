import { randomBytes, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const legacyCookieNames = [
  "amd_google_state",
  "amd_google_nonce",
  "amd_google_verifier",
];

function clearLegacyOAuthCookies(response: NextResponse) {
  for (const name of legacyCookieNames) {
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

function preventOAuthCaching(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

export async function GET(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    return preventOAuthCaching(
      NextResponse.redirect(
        new URL("/masuk?error=google_not_configured", request.url),
      ),
    );
  }

  try {
    const state = randomBytes(32).toString("base64url");
    const nonce = randomBytes(32).toString("base64url");
    const verifier = randomBytes(48).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const stateHash = createHash("sha256").update(state).digest("hex");
    const sql = getDb();

    // OAuth state is held server-side, avoiding mobile browser cookie loss
    // across the accounts.google.com redirect and apex/www host variations.
    await sql`
      DELETE FROM google_oauth_transactions
      WHERE expires_at < NOW() - INTERVAL '1 day'
    `;

    const saved = await queryRows<{ stateHash: string }>(sql`
      INSERT INTO google_oauth_transactions (
        state_hash, nonce, code_verifier, redirect_uri, expires_at
      )
      VALUES (
        ${stateHash}, ${nonce}, ${verifier}, ${redirectUri},
        NOW() + INTERVAL '10 minutes'
      )
      RETURNING state_hash AS "stateHash"
    `);

    if (!saved[0]) {
      throw new Error("GOOGLE_STATE_STORE_FAILED");
    }

    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", state);
    url.searchParams.set("nonce", nonce);
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("prompt", "select_account");

    console.info("Google OAuth state stored", {
      stateHashPrefix: stateHash.slice(0, 12),
      expiresInSeconds: 600,
    });

    return preventOAuthCaching(
      clearLegacyOAuthCookies(NextResponse.redirect(url)),
    );
  } catch (error) {
    console.error("Google OAuth start failed", error);
    return preventOAuthCaching(
      NextResponse.redirect(
        new URL("/masuk?error=google_auth_failed", request.url),
      ),
    );
  }
}
