import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/session";

export const runtime = "nodejs";

interface WalletBalanceRow extends Record<string, unknown> {
  balance: string;
}
interface PersonalNotesRow extends Record<string, unknown> {
  income: string;
  expense: string;
  transactionCount: number;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const sql = getDb();
    const [walletRows, noteRows] = await Promise.all([
      queryRows<WalletBalanceRow>(sql`
        SELECT COALESCE(SUM(entry.credit-entry.debit),0)::text AS balance
        FROM ledger_accounts account
        LEFT JOIN ledger_entries entry ON entry.account_id=account.id
        LEFT JOIN ledger_journals journal ON journal.id=entry.journal_id AND journal.status='posted'
        WHERE account.owner_user_id=${user.id}
          AND account.code='wallet_available'
          AND (entry.id IS NULL OR journal.id IS NOT NULL)
      `),
      queryRows<PersonalNotesRow>(sql`
        SELECT
          COALESCE(SUM(amount) FILTER (WHERE direction='income'),0)::text AS income,
          COALESCE(SUM(amount) FILTER (WHERE direction='expense'),0)::text AS expense,
          COUNT(*)::int AS "transactionCount"
        FROM finance_transactions
        WHERE user_id=${user.id}
      `)
    ]);

    const walletBalance = walletRows[0]?.balance ?? "0";
    const notes = noteRows[0];
    if (!notes) throw new Error("Missing personal notes summary row.");

    return NextResponse.json({
      currency: "IDR",
      balance: walletBalance,
      balanceSource: "wallet_ledger",
      personalNotes: {
        income: notes.income,
        expense: notes.expense,
        transactionCount: notes.transactionCount
      }
    });
  } catch (error) {
    console.error("Finance summary failed", error);
    return NextResponse.json({ error: "Ringkasan keuangan tidak dapat dimuat." }, { status: 500 });
  }
}
