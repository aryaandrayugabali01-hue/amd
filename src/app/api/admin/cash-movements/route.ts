import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/session";
import { isSameOriginJsonRequest, jsonError, readJsonObject } from "@/lib/server/http";

export const runtime = "nodejs";

type ReviewAction = "approve" | "reject";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return jsonError("Unauthorized", 401);
    if (user.role !== "admin") return jsonError("Akses Admin diperlukan.", 403);

    const sql = getDb();
    const requests = await queryRows<Record<string, unknown>>(sql`
      SELECT
        r.id,
        r.user_id AS "userId",
        u.display_name AS "userName",
        u.email AS "userEmail",
        r.direction,
        r.amount::text AS amount,
        r.currency,
        r.payment_method AS "paymentMethod",
        r.reference_note AS "referenceNote",
        r.status,
        r.review_note AS "reviewNote",
        r.created_at AS "createdAt",
        r.reviewed_at AS "reviewedAt",
        reviewer.display_name AS "reviewerName"
      FROM cash_movement_requests r
      JOIN app_users u ON u.id = r.user_id
      LEFT JOIN app_users reviewer ON reviewer.id = r.reviewed_by
      ORDER BY
        CASE WHEN r.status = 'pending_review' THEN 0 ELSE 1 END,
        r.created_at DESC
      LIMIT 150
    `);

    const auditEvents = await queryRows<Record<string, unknown>>(sql`
      SELECT
        e.id,
        e.action,
        e.entity_type AS "entityType",
        e.entity_id AS "entityId",
        e.details,
        e.created_at AS "createdAt",
        admin.display_name AS "adminName"
      FROM admin_audit_events e
      JOIN app_users admin ON admin.id = e.admin_user_id
      WHERE e.entity_type = 'cash_movement_request'
      ORDER BY e.created_at DESC
      LIMIT 30
    `);

    return NextResponse.json({ requests, auditEvents });
  } catch (error) {
    console.error("Admin cash movement list failed", error);
    return jsonError("Daftar permintaan belum dapat dimuat. Pastikan migrasi Admin sudah dijalankan.", 500);
  }
}

export async function POST(request: Request) {
  if (!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.", 403);

  try {
    const user = await getCurrentUser();
    if (!user) return jsonError("Unauthorized", 401);
    if (user.role !== "admin") return jsonError("Akses Admin diperlukan.", 403);

    const body = await readJsonObject(request);
    if (!body) return jsonError("Format permintaan tidak valid.", 400);

    const id = typeof body.id === "string" ? body.id : "";
    const action = body.action;
    const note = typeof body.note === "string" ? body.note.trim() : "";

    if (!uuidPattern.test(id)) return jsonError("ID permintaan tidak valid.", 400);
    if (action !== "approve" && action !== "reject") return jsonError("Tindakan review tidak valid.", 400);
    if (note.length > 500) return jsonError("Catatan maksimal 500 karakter.", 400);
    if (action === "reject" && note.length < 5) {
      return jsonError("Catatan alasan penolakan wajib diisi (minimal 5 karakter).", 400);
    }

    const nextStatus = action === "approve" ? "approved" : "rejected";
    const sql = getDb();
    const reviewed = await queryRows<Record<string, unknown>>(sql`
      WITH changed AS (
        UPDATE cash_movement_requests
        SET
          status = ${nextStatus},
          reviewed_by = ${user.id},
          reviewed_at = NOW(),
          review_note = NULLIF(${note}, ''),
          updated_at = NOW()
        WHERE id = ${id}
          AND status = 'pending_review'
        RETURNING id, user_id, direction, amount, status, review_note
      ),
      audit AS (
        INSERT INTO admin_audit_events (
          id, admin_user_id, action, entity_type, entity_id, details
        )
        SELECT
          ${randomUUID()},
          ${user.id},
          ${"cash_movement." + action},
          'cash_movement_request',
          changed.id,
          jsonb_build_object(
            'userId', changed.user_id,
            'direction', changed.direction,
            'amount', changed.amount::text,
            'status', changed.status,
            'reviewNote', changed.review_note
          )
        FROM changed
        RETURNING id
      )
      SELECT
        changed.id,
        changed.direction,
        changed.amount::text AS amount,
        changed.status
      FROM changed
      CROSS JOIN audit
    `);

    if (!reviewed[0]) {
      const existing = await queryRows<{ status: string }>(sql`
        SELECT status FROM cash_movement_requests WHERE id = ${id} LIMIT 1
      `);
      if (!existing[0]) return jsonError("Permintaan tidak ditemukan.", 404);
      return jsonError("Permintaan sudah diproses atau tidak lagi menunggu review.", 409);
    }

    const message = action === "approve"
      ? "Permintaan disetujui. Settlement dan perubahan ledger tetap menunggu verifikasi transfer aktual."
      : "Permintaan ditolak. Tidak ada perubahan saldo atau ledger.";

    return NextResponse.json({ request: reviewed[0], message });
  } catch (error) {
    console.error("Admin cash movement review failed", error);
    return jsonError("Review permintaan gagal diproses.", 500);
  }
}
