import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { getCurrentAdmin } from "@/lib/server/admin";

export const runtime = "nodejs";

interface AuditLogRow extends Record<string, unknown> {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
  adminName: string;
  adminEmail: string;
}

export async function GET(request: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const requestedLimit = Number(new URL(request.url).searchParams.get("limit") ?? 50);
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(100, Math.max(1, requestedLimit))
      : 50;

    const sql = getDb();
    const logs = await queryRows<AuditLogRow>(sql`
      SELECT
        log.id,
        log.action,
        log.target_type AS "targetType",
        log.target_id AS "targetId",
        log.details,
        log.created_at AS "createdAt",
        admin.display_name AS "adminName",
        admin.email AS "adminEmail"
      FROM admin_audit_logs log
      JOIN app_users admin ON admin.id = log.admin_user_id
      ORDER BY log.created_at DESC
      LIMIT ${limit}
    `);

    return NextResponse.json({ logs });
  } catch (error) {
    console.error("Admin audit log read failed", error);
    return NextResponse.json({ error: "Riwayat aktivitas Admin tidak dapat dimuat." }, { status: 500 });
  }
}
