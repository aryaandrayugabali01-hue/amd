import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/session";
import { isSameOriginJsonRequest, jsonError, readJsonObject } from "@/lib/server/http";

export const runtime = "nodejs";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET() {
  try {
    const admin = await getCurrentUser();
    if (!admin) return jsonError("Unauthorized", 401);
    if (admin.role !== "admin") return jsonError("Akses Admin diperlukan.", 403);

    const sql = getDb();
    const users = await queryRows<Record<string, unknown>>(sql`
      SELECT
        u.id,
        u.display_name AS "displayName",
        u.email,
        u.is_active AS "isActive",
        u.created_at AS "createdAt",
        (
          SELECT COUNT(*)::int
          FROM cash_movement_requests r
          WHERE r.user_id = u.id AND r.status = 'pending_review'
        ) AS "pendingRequests"
      FROM app_users u
      WHERE u.role = 'user'
      ORDER BY u.created_at DESC
      LIMIT 300
    `);

    return NextResponse.json({ users });
  } catch (error) {
    console.error("Admin user list failed", error);
    return jsonError("Daftar pengguna belum dapat dimuat.", 500);
  }
}

export async function POST(request: Request) {
  if (!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.", 403);

  try {
    const admin = await getCurrentUser();
    if (!admin) return jsonError("Unauthorized", 401);
    if (admin.role !== "admin") return jsonError("Akses Admin diperlukan.", 403);

    const body = await readJsonObject(request);
    if (!body) return jsonError("Format permintaan tidak valid.", 400);

    const id = typeof body.id === "string" ? body.id : "";
    const active = body.active;
    const note = typeof body.note === "string" ? body.note.trim() : "";

    if (!uuidPattern.test(id)) return jsonError("ID pengguna tidak valid.", 400);
    if (typeof active !== "boolean") return jsonError("Status akun tidak valid.", 400);
    if (note.length > 500) return jsonError("Catatan maksimal 500 karakter.", 400);
    if (active === true && note.length < 3) return jsonError("Catatan pengaktifan minimal 3 karakter.", 400);
    if (id === admin.id) return jsonError("Admin tidak dapat menonaktifkan akunnya sendiri melalui menu ini.", 403);

    const sql = getDb();
    const changed = await queryRows<Record<string, unknown>>(sql`
      WITH target AS (
        UPDATE app_users
        SET is_active = ${active}, updated_at = NOW()
        WHERE id = ${id} AND role = 'user'
        RETURNING id, email, display_name, is_active
      ),
      audit AS (
        INSERT INTO admin_audit_events (
          id, admin_user_id, action, entity_type, entity_id, details
        )
        SELECT
          ${randomUUID()},
          ${admin.id},
          ${active ? "user.activate" : "user.deactivate"},
          'app_user',
          target.id,
          jsonb_build_object(
            'email', target.email,
            'displayName', target.display_name,
            'isActive', target.is_active,
            'note', NULLIF(${note}, '')
          )
        FROM target
        RETURNING id
      ),
      revoked AS (
        UPDATE app_sessions
        SET revoked_at = NOW()
        FROM target
        WHERE app_sessions.user_id = target.id
          AND ${active} = FALSE
          AND app_sessions.revoked_at IS NULL
        RETURNING app_sessions.id
      )
      SELECT
        target.id,
        target.email,
        target.display_name AS "displayName",
        target.is_active AS "isActive"
      FROM target
      CROSS JOIN audit
    `);

    if (!changed[0]) {
      const exists = await queryRows<{ role: string }>(sql`
        SELECT role FROM app_users WHERE id = ${id} LIMIT 1
      `);
      if (!exists[0]) return jsonError("Pengguna tidak ditemukan.", 404);
      return jsonError("Admin hanya dapat mengelola akun dengan role user.", 403);
    }

    return NextResponse.json({
      user: changed[0],
      message: active
        ? "Akses pengguna diaktifkan kembali."
        : "Akses pengguna dinonaktifkan dan sesi aktif dicabut.",
    });
  } catch (error) {
    console.error("Admin user status update failed", error);
    return jsonError("Perubahan status pengguna gagal disimpan.", 500);
  }
}
