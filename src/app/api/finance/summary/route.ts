import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/session";

export const runtime = "nodejs";

interface SummaryRow extends Record<string, unknown> {
  income: string;
  expense: string;
  transactionCount: number;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const sql = getDb();
    const rows = await queryRows<SummaryRow>(sql`
      SELECT
        COALESCE(SUM(amount) FILTER (WHERE direction = 'income'), 0)::text AS income,
        COALESCE(SUM(amount) FILTER (WHERE direction = 'expense'), 0)::text AS expense,
        COUNT(*)::int AS "transactionCount"
      FROM finance_transactions
      WHERE user_id = ${user.id}
    `);
    const row = rows[0];
    if (!row) throw new Error("Missing finance summary row.");

    const balance = (BigInt(row.income) - BigInt(row.expense)).toString();
    return NextResponse.json({
      currency: "IDR",
      income: row.income,
      expense: row.expense,
      balance,
      transactionCount: row.transactionCount,
    });
  } catch (error) {
    console.error("Finance summary failed", error);
    return NextResponse.json({ error: "Ringkasan keuangan tidak dapat dimuat." }, { status: 500 });
  }
}
