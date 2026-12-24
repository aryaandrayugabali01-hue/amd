import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/session";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const sql = getDb();
    const rows = await queryRows<{ availableBalance: string }>(sql`
      SELECT COALESCE(SUM(entry.credit - entry.debit), 0)::text AS "availableBalance"
      FROM ledger_accounts account
      JOIN ledger_entries entry ON entry.account_id = account.id
      JOIN ledger_journals journal
        ON journal.id = entry.journal_id
       AND journal.status = 'posted'
      WHERE account.owner_user_id = ${user.id}
        AND account.code = 'wallet_available'
    `);

    return NextResponse.json({
      currency: "IDR",
      availableBalance: rows[0]?.availableBalance ?? "0",
      source: "posted_wallet_ledger",
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Wallet balance read failed", error);
    return NextResponse.json({ error: "Saldo wallet tidak dapat dimuat." }, { status: 500 });
  }
}
