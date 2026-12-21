import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { isSameOriginJsonRequest, jsonError, readJsonObject } from "@/lib/server/http";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { assertServerSecrets, burnPasswordCheck, verifyPassword } from "@/lib/server/security";
import { createUserSession } from "@/lib/server/session";

export const runtime = "nodejs";

interface LoginRow extends Record<string, unknown> {
  id: string;
  email: string;
  displayName: string;
  password_hash: string;
  is_active: boolean;
  role: "user" | "admin";
}

export async function POST(request: Request) {
  if (!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.", 403);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Format permintaan tidak valid.", 400);

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const normalizedEmail = email.toLowerCase();

  if (email.length < 3 || email.length > 254 || password.length < 1 || password.length > 128) {
    return jsonError("Email atau kata sandi salah.", 401);
  }

  try {
    assertServerSecrets();
    const allowed = await consumeRateLimit("login", normalizedEmail, 8, 900);
    if (!allowed) return jsonError("Terlalu banyak percobaan. Coba kembali dalam 15 menit.", 429);

    const sql = getDb();
    const rows = await queryRows<LoginRow>(sql`
      SELECT
        id,
        email,
        display_name AS "displayName",
        password_hash,
        is_active,
        role
      FROM app_users
      WHERE normalized_email = ${normalizedEmail}
      LIMIT 1
    `);
    const user = rows[0];

    if (!user) {
      await burnPasswordCheck(password);
      return jsonError("Email atau kata sandi salah.", 401);
    }

    const validPassword = await verifyPassword(password, user.password_hash);
    if (!validPassword || !user.is_active) {
      return jsonError("Email atau kata sandi salah.", 401);
    }

    await createUserSession(user.id);
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login failed", error);
    return jsonError("Login gagal. Periksa konfigurasi server.", 500);
  }
}
