import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { createUserSession, getCurrentUser } from "@/lib/server/session";
import { findOrCreateGoogleUser, verifyGoogleIdToken } from "@/lib/server/google-oauth";
import { clearLegacyOAuthCookies, preventOAuthCaching } from "@/lib/server/google-oauth-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type GoogleTokenPayload = {
  id_token?: string;
  error?: string;
  error_description?: string;
};

type OAuthTransaction = {
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
};

type OAuthStateRow = {
  status: "pending" | "processing" | "completed" | "failed";
  completedUserId: string | null;
  failureCode: string | null;
  expired: boolean;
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

async function claimOAuthTransaction(
  sql: ReturnType<typeof getDb>,
  stateHash: string,
): Promise<OAuthTransaction | null> {
  const rows = await queryRows<OAuthTransaction>(sql`
    UPDATE google_oauth_transactions
    SET status = 'processing',
        processing_started_at = NOW(),
        failure_code = NULL
    WHERE state_hash = ${stateHash}
      AND expires_at > NOW()
      AND status = 'pending'
    RETURNING
      nonce,
      code_verifier AS "codeVerifier",
      redirect_uri AS "redirectUri"
  `);
  return rows[0] ?? null;
}

async function markOAuthFailed(
  sql: ReturnType<typeof getDb>,
  stateHash: string,
  failureCode: string,
): Promise<void> {
  await sql`
    UPDATE google_oauth_transactions
    SET status = 'failed',
        failure_code = ${failureCode},
        processing_started_at = NULL,
        nonce = '',
        code_verifier = '',
        redirect_uri = ''
    WHERE state_hash = ${stateHash}
      AND status = 'processing'
  `;
}

async function resolveCompletedCallback(
  request: Request,
  sql: ReturnType<typeof getDb>,
  userId: string,
): Promise<NextResponse> {
  const activeUsers = await queryRows<{ id: string }>(sql`
    SELECT id
    FROM app_users
    WHERE id = ${userId}
      AND is_active = TRUE
    LIMIT 1
  `);

  if (!activeUsers[0]) return failure(request, "account_disabled");

  const response = dashboardRedirect(request);
  const currentUser = await getCurrentUser();
  if (currentUser?.id !== userId) {
    await createUserSession(userId, response);
  }
  return response;
}

async function resolveDuplicateCallback(
  request: Request,
  sql: ReturnType<typeof getDb>,
  stateHash: string,
): Promise<{ response: NextResponse } | { transaction: OAuthTransaction }> {
  // A second callback may arrive while the first request is exchanging the
  // authorization code. Poll the durable result instead of rejecting its state.
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const rows = await queryRows<OAuthStateRow>(sql`
      SELECT
        status,
        completed_user_id AS "completedUserId",
        failure_code AS "failureCode",
        expires_at <= NOW() AS expired
      FROM google_oauth_transactions
      WHERE state_hash = ${stateHash}
      LIMIT 1
    `);

    const stateRow = rows[0];
    if (!stateRow) {
      return { response: failure(request, "google_state_invalid") };
    }

    if (stateRow.status === "completed") {
      if (!stateRow.completedUserId) {
        return { response: failure(request, "google_auth_failed") };
      }
      return {
        response: await resolveCompletedCallback(
          request,
          sql,
          stateRow.completedUserId,
        ),
      };
    }

    if (stateRow.status === "failed") {
      return {
        response: failure(
          request,
          stateRow.failureCode || "google_auth_failed",
        ),
      };
    }

    if (stateRow.status === "pending") {
      if (stateRow.expired) {
        return { response: failure(request, "google_state_invalid") };
      }
      const claimed = await claimOAuthTransaction(sql, stateHash);
      if (claimed) return { transaction: claimed };
    }

    if (stateRow.status === "processing") {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  return {
    response: failure(request, "google_callback_in_progress"),
  };
}

function mapGoogleIdentityError(error: unknown): string {
  const code = error instanceof Error ? error.message : "";
  if (code === "ACCOUNT_DISABLED") return "account_disabled";
  if (code === "GOOGLE_EMAIL_ALREADY_REGISTERED") {
    return "google_email_already_registered";
  }
  if (
    code === "GOOGLE_EMAIL_NOT_VERIFIED" ||
    code === "GOOGLE_NONCE_INVALID" ||
    code === "GOOGLE_ACCOUNT_MISMATCH"
  ) {
    return "google_identity_invalid";
  }
  return "google_auth_failed";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    if (state) {
      const stateHash = createHash("sha256").update(state).digest("hex");
      try {
        const sql = getDb();
        await sql`
          UPDATE google_oauth_transactions
          SET status = 'failed',
              failure_code = 'google_cancelled',
              processing_started_at = NULL,
              nonce = '',
              code_verifier = '',
              redirect_uri = ''
          WHERE state_hash = ${stateHash}
            AND status = 'pending'
        `;
      } catch (error) {
        console.error("Google OAuth cancellation state could not be saved", {
          stateHashPrefix: stateHash.slice(0, 12),
          error: error instanceof Error ? error.message : "unknown",
        });
      }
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

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const configuredRedirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !configuredRedirectUri) {
    return failure(request, "google_not_configured");
  }

  const stateHash = createHash("sha256").update(state).digest("hex");
  const sql = getDb();

  try {
    let oauthTransaction = await claimOAuthTransaction(sql, stateHash);

    if (!oauthTransaction) {
      const duplicate = await resolveDuplicateCallback(
        request,
        sql,
        stateHash,
      );
      if ("response" in duplicate) return duplicate.response;
      oauthTransaction = duplicate.transaction;
    }

    if (oauthTransaction.redirectUri !== configuredRedirectUri) {
      await markOAuthFailed(sql, stateHash, "google_redirect_mismatch");
      return failure(request, "google_redirect_mismatch");
    }

    console.info("Google OAuth state claimed", {
      stateHashPrefix: stateHash.slice(0, 12),
    });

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

      const failureCode = providerError === "redirect_uri_mismatch"
        ? "google_redirect_mismatch"
        : providerError === "invalid_grant"
          ? "google_authorization_code_invalid"
          : providerError === "invalid_client"
            ? "google_not_configured"
            : "google_token_exchange_failed";

      await markOAuthFailed(sql, stateHash, failureCode);
      return failure(request, failureCode);
    }

    const identity = await verifyGoogleIdToken(
      tokenPayload.id_token,
      oauthTransaction.nonce,
    );
    const user = await findOrCreateGoogleUser(identity);

    const completed = await queryRows<{ stateHash: string }>(sql`
      UPDATE google_oauth_transactions
      SET status = 'completed',
          completed_user_id = ${user.id},
          failure_code = NULL,
          completed_at = NOW(),
          processing_started_at = NULL,
          nonce = '',
          code_verifier = '',
          redirect_uri = ''
      WHERE state_hash = ${stateHash}
        AND status = 'processing'
      RETURNING state_hash AS "stateHash"
    `);

    if (!completed[0]) {
      throw new Error("GOOGLE_CALLBACK_RESULT_SAVE_FAILED");
    }

    const response = dashboardRedirect(request);
    await createUserSession(user.id, response);
    return response;
  } catch (error) {
    const failureCode = mapGoogleIdentityError(error);
    try {
      await markOAuthFailed(sql, stateHash, failureCode);
    } catch (stateSaveError) {
      console.error("Google OAuth failure status could not be saved", stateSaveError);
    }

    console.error("Google OAuth callback failed", {
      stateHashPrefix: stateHash.slice(0, 12),
      failureCode,
      error: error instanceof Error ? error.message : "unknown",
    });
    return failure(request, failureCode);
  }
}
