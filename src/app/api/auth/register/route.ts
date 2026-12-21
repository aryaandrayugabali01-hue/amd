import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { isSameOriginJsonRequest, jsonError, readJsonObject } from "@/lib/server/http";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { assertServerSecrets, hashPassword } from "@/lib/server/security";
import { createUserSession } from "@/lib/server/session";
import { grantAllowlistedAdminRole } from "@/lib/server/admin";

export const runtime = "nodejs";

interface NewUserRow extends Record<string, unknown> {
  id: string;
  email: string;
  displayName: string;
}

export async function POST(request: Request) {
  if (!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.", 403);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Format permintaan tidak valid.", 400);

  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const normalizedEmail = email.toLowerCase();

  if (displayName.length < 2 || displayName.length > 100) {
    return jsonError("Nama harus berisi 2–100 karakter.", 400);
  }
  if (email.length < 3 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError("Alamat email tidak valid.", 400);
  }
  if (Array.from(password).length < 12 || Array.from(password).length > 128) {
    return jsonError("Kata sandi harus berisi 12–128 karakter.", 400);
  }

  try {
    assertServerSecrets();
    const allowed = await consumeRateLimit("register", normalizedEmail, 3, 3600);
    if (!allowed) return jsonError("Batas pendaftaran tercapai. Coba kembali nanti.", 429);

    const passwordHash = await hashPassword(password);
    const userId = randomUUID();
    const sql = getDb();
    const rows = await queryRows<NewUserRow>(sql`
      INSERT INTO app_users (id, email, normalized_email, display_name, password_hash)
      VALUES (${userId}, ${email}, ${normalizedEmail}, ${displayName}, ${passwordHash})
      RETURNING id, email, display_name AS "displayName"
    `);

    const user = rows[0];
    if (!user) return jsonError("Akun tidak dapat dibuat.", 500);

    await grantAllowlistedAdminRole(user.id,user.email);
    await createUserSession(user.id);
    return NextResponse.json({ user, emailVerified: false }, { status: 201 });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "23505") return jsonError("Email sudah terdaftar.", 409);
    console.error("Registration failed", error);
    return jsonError("Pendaftaran gagal. Periksa konfigurasi server.", 500);
  }
}
