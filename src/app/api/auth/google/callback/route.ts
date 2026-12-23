import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { createUserSession, getCurrentUser } from "@/lib/server/session";
import { findOrCreateGoogleUser, verifyGoogleIdToken } from "@/lib/server/google-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const legacyCookieNames = [
  "amd_google_state",
  "amd_google_nonce",
  "amd_google_verifier",
];

type GoogleTokenPayload = {
  id_token?: string;
  error?: string;
  error_description?: string;
};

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

function failure(request: Request, code: string) {
  const response = clearLegacyOAuthCookies(
    NextResponse.redirect(
      new URL(`/masuk?error=${encodeURIComponent(code)}`, request.url),
    ),
  );
  return preventOAuthCaching(response);
}

function dashboardRedirect(request: Request): NextResponse {
  return preventOAuthCaching(
    clearLegacyOAuthCookies(
      NextResponse.redirect(new URL("/dashboard", request.url)),
    ),
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    if (state) {
      const stateHash = createHash("sha256").update(state).digest("hex");
      const sql = getDb();
      await sql`DELETE FROM google_oauth_transactions WHERE state_hash = ${stateHash}`;
    }
    return failure(request, "google_cancelled");
  }

  if (!code || !state) {
    console.warn("Google OAuth callback missing parameters", {
      hasCode: Boolean(code),
      hasState: Boolean(state),
    });
    return failure(request, "google_state_invalid");
  }

  try {
    const stateHash = createHash("sha256").update(state).digest("hex");
    const sql = getDb();

    // Consume the state exactly once. Expired or replayed callbacks are rejected.
    const transactions = await queryRows<{
      nonce: string;
      codeVerifier: string;
      redirectUri: string;
    }>(sql`
      DELETE FROM google_oauth_transactions
      WHERE state_hash = ${stateHash}
        AND expires_at > NOW()
      RETURNING
        nonce,
        code_verifier AS "codeVerifier",
        redirect_uri AS "redirectUri"
    `);

    const oauthTransaction = transactions[0];
    if (!oauthTransaction) {
      let stateStatus = "not_found_or_replayed";
      try {
        const priorTransactions = await queryRows<{ expired: boolean }>(sql`
          SELECT expires_at <= NOW() AS expired
          FROM google_oauth_transactions
          WHERE state_hash = ${stateHash}
          LIMIT 1
        `);
        if (priorTransactions[0]?.expired) stateStatus = "expired";
      } catch (diagnosticError) {
        console.error("Google OAuth state diagnostic failed", diagnosticError);
      }

      // Vercel logs showed the same callback state arriving twice: the first
      // request completed login, then the browser retried the callback after
      // the one-time state had already been consumed. Treat that retry as
      // success only when this browser already holds the authenticated session.
      if (stateStatus === "not_found_or_replayed") {
        const currentUser = await getCurrentUser();
        if (currentUser) {
          console.info("Google OAuth duplicate callback resolved by active session");
          return dashboardRedirect(request);
        }
      }

      console.warn("Google OAuth state rejected", {
        stateHashPrefix: stateHash.slice(0, 12),
        stateStatus,
      });
      return failure(request, "google_state_invalid");
    }

    console.info("Google OAuth state accepted", {
      stateHashPrefix: stateHash.slice(0, 12),
    });

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const configuredRedirectUri = process.env.GOOGLE_REDIRECT_URI;
    if (!clientId || !clientSecret || !configuredRedirectUri) {
      return failure(request, "google_not_configured");
    }
    if (oauthTransaction.redirectUri !== configuredRedirectUri) {
      return failure(request, "google_redirect_mismatch");
    }

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: oauthTransaction.redirectUri,
        grant_type: "authorization_code",
        code_verifier: oauthTransaction.codeVerifier,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const tokenPayload = await tokenResponse.json().catch(() => ({})) as GoogleTokenPayload;
    if (!tokenResponse.ok || !tokenPayload.id_token) {
      const providerError = typeof tokenPayload.error === "string"
        ? tokenPayload.error
        : "unknown";
      console.error("Google OAuth token exchange rejected", {
        status: tokenResponse.status,
        providerError,
        providerErrorDescription: typeof tokenPayload.error_description === "string"
          ? tokenPayload.error_description.slice(0, 160)
          : undefined,
      });

      if (providerError === "redirect_uri_mismatch") {
        return failure(request, "google_redirect_mismatch");
      }
      if (providerError === "invalid_grant") {
        return failure(request, "google_authorization_code_invalid");
      }
      return failure(request, "google_token_exchange_failed");
    }

    const identity = await verifyGoogleIdToken(
      tokenPayload.id_token,
      oauthTransaction.nonce,
    );
    const user = await findOrCreateGoogleUser(identity);

    const response = dashboardRedirect(request);
    await createUserSession(user.id, response);
    return response;
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "ACCOUNT_DISABLED") return failure(request, "account_disabled");
    if (code === "GOOGLE_EMAIL_ALREADY_REGISTERED") return failure(request, "google_email_already_registered");
    if (
      code === "GOOGLE_EMAIL_NOT_VERIFIED" ||
      code === "GOOGLE_NONCE_INVALID" ||
      code === "GOOGLE_ACCOUNT_MISMATCH"
    ) {
      return failure(request, "google_identity_invalid");
    }
    console.error("Google OAuth callback failed", error);
    return failure(request, "google_auth_failed");
  }
}
