import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb, queryRows } from "./db";
import { createSessionToken, hashSessionToken } from "./security";

export const SESSION_COOKIE_NAME = "amd_q_session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30;

export interface AuthenticatedUser extends Record<string, unknown> {
  id: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
}

export async function createUserSession(userId: string, response?: NextResponse): Promise<void> {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000);
  const sql = getDb();

  await sql`
    INSERT INTO app_sessions (id, user_id, token_hash, expires_at)
    VALUES (${randomUUID()}, ${userId}, ${hashSessionToken(token)}, ${expiresAt.toISOString()})
  `;

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_DURATION_SECONDS,
  };

  // Attach the session cookie to the exact response returned by the Route Handler.
  // This is important for OAuth callbacks that also set/clear other cookies and redirect.
  if (response) {
    response.cookies.set(SESSION_COOKIE_NAME, token, cookieOptions);
    return;
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, cookieOptions);
}

export async function getSessionToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const token = await getSessionToken();
  if (!token) return null;

  const sql = getDb();
  const rows = await queryRows<AuthenticatedUser>(sql`
    SELECT u.id, u.email, u.display_name AS "displayName", u.role
    FROM app_sessions s
    JOIN app_users u ON u.id = s.user_id
    WHERE s.token_hash = ${hashSessionToken(token)}
      AND s.revoked_at IS NULL
      AND s.expires_at > NOW()
      AND u.is_active = TRUE
    LIMIT 1
  `);

  return rows[0] ?? null;
}

export async function revokeCurrentSession(): Promise<void> {
  const token = await getSessionToken();
  if (token) {
    const sql = getDb();
    await sql`
      UPDATE app_sessions
      SET revoked_at = NOW()
      WHERE token_hash = ${hashSessionToken(token)}
        AND revoked_at IS NULL
    `;
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
}
