import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, queryRows } from "@/lib/server/db";
import { isSameOriginJsonRequest, jsonError, readJsonObject } from "@/lib/server/http";
import { getCurrentUser } from "@/lib/server/session";

export const runtime = "nodejs";

interface TransactionRow extends Record<string, unknown> {
  id: string;
  direction: "income" | "expense" | "neutral";
  amount: string;
  currency: string;
  title: string;
  category: string;
  notes: string | null;
  occurredAt: string;
  createdAt: string;
  status: string | null;
  source: "deposit" | "withdrawal" | "withdrawal_refund" | "note";
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return jsonError("Unauthorized", 401);

    const requestedLimit = Number(new URL(request.url).searchParams.get("limit") ?? 50);
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(100, Math.max(1, requestedLimit))
      : 50;

    const sql = getDb();
    const rows = await queryRows<TransactionRow>(sql`
      SELECT id,direction,amount,currency,title,category,notes,
        "occurredAt","createdAt",status,source
      FROM (
        SELECT
          'deposit:' || p.id::text AS id,
          CASE WHEN p.status='paid' THEN 'income'::text ELSE 'neutral'::text END AS direction,
          p.amount::text AS amount,
          p.currency,
          'Deposit QRIS'::text AS title,
          'QRIS'::text AS category,
          NULL::text AS notes,
          CASE
            WHEN p.status='pending' AND p.expires_at IS NOT NULL AND p.expires_at<=NOW()
              THEN p.expires_at
            ELSE COALESCE(p.paid_at,p.created_at)
          END AS "occurredAt",
          p.created_at AS "createdAt",
          CASE
            WHEN p.status='pending' AND p.provider_reference IS NULL
              THEN 'creating'
            WHEN p.status='pending' AND p.expires_at IS NOT NULL AND p.expires_at<=NOW()
              THEN 'expired'
            ELSE p.status
          END AS status,
          'deposit'::text AS source
        FROM payment_intents p
        WHERE p.user_id=${user.id} AND p.provider='dipayuk'

        UNION ALL

        SELECT
          'withdrawal:' || w.id::text AS id,
          CASE WHEN w.status='settled' THEN 'expense'::text ELSE 'neutral'::text END AS direction,
          w.amount::text AS amount,
          w.currency,
          'Penarikan dana'::text AS title,
          COALESCE(NULLIF(w.destination_bank,''),'Penarikan')::text AS category,
          w.reference_note::text AS notes,
          w.created_at AS "occurredAt",
          w.created_at AS "createdAt",
          w.status,
          'withdrawal'::text AS source
        FROM cash_movement_requests w
        WHERE w.user_id=${user.id} AND w.direction='withdrawal'

        UNION ALL

        SELECT
          'withdrawal-refund:' || w.id::text AS id,
          'income'::text AS direction,
          w.amount::text AS amount,
          w.currency,
          'Pengembalian dana penarikan'::text AS title,
          COALESCE(NULLIF(w.destination_bank,''),'Penarikan')::text AS category,
          w.review_note::text AS notes,
          COALESCE(w.reviewed_at,w.updated_at) AS "occurredAt",
          w.created_at AS "createdAt",
          'returned'::text AS status,
          'withdrawal_refund'::text AS source
        FROM cash_movement_requests w
        WHERE w.user_id=${user.id}
          AND w.direction='withdrawal'
          AND w.status='rejected'
          AND w.release_journal_id IS NOT NULL

        UNION ALL

        SELECT
          'note:' || t.id::text AS id,
          t.direction,
          t.amount::text AS amount,
          t.currency,
          t.title,
          t.category,
          t.notes,
          t.occurred_at AS "occurredAt",
          t.created_at AS "createdAt",
          NULL::text AS status,
          'note'::text AS source
        FROM finance_transactions t
        WHERE t.user_id=${user.id}
      ) activity
      ORDER BY "occurredAt" DESC,"createdAt" DESC
      LIMIT ${limit}
    `);

    return NextResponse.json({ transactions: rows });
  } catch (error) {
    console.error("Finance transactions list failed", error);
    return jsonError("Riwayat keuangan tidak dapat dimuat.", 500);
  }
}

export async function POST(request: Request) {
  if (!isSameOriginJsonRequest(request)) return jsonError("Permintaan tidak valid.", 403);

  try {
    const user = await getCurrentUser();
    if (!user) return jsonError("Unauthorized", 401);

    const body = await readJsonObject(request);
    if (!body) return jsonError("Format permintaan tidak valid.", 400);

    const direction = body.direction;
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const category = typeof body.category === "string" ? body.category.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : null;
    const amountInput = typeof body.amount === "number" ? String(body.amount) : body.amount;
    const occurredAtInput = typeof body.occurredAt === "string" ? body.occurredAt : "";

    if (direction !== "income" && direction !== "expense") {
      return jsonError("Jenis transaksi tidak valid.", 400);
    }
    if (title.length < 2 || title.length > 100) {
      return jsonError("Deskripsi harus berisi 2–100 karakter.", 400);
    }
    if (category.length < 2 || category.length > 50) {
      return jsonError("Kategori harus berisi 2–50 karakter.", 400);
    }
    if (notes !== null && notes.length > 500) {
      return jsonError("Catatan maksimal 500 karakter.", 400);
    }
    if (typeof amountInput !== "string" || !/^\d{1,13}$/.test(amountInput)) {
      return jsonError("Nominal harus berupa bilangan bulat positif.", 400);
    }

    const amount = BigInt(amountInput);
    if (amount <= BigInt(0) || amount > BigInt(1_000_000_000_000)) {
      return jsonError("Nominal berada di luar batas yang diizinkan.", 400);
    }

    const amountText = amount.toString();
    const occurredAt = occurredAtInput ? new Date(occurredAtInput) : new Date();
    if (Number.isNaN(occurredAt.getTime())) {
      return jsonError("Tanggal transaksi tidak valid.", 400);
    }

    const idempotencyKey = typeof body.idempotencyKey === "string"
      ? body.idempotencyKey
      : randomUUID();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      return jsonError("Kunci permintaan tidak valid.", 400);
    }

    const sql = getDb();
    const id = randomUUID();
    const inserted = await queryRows<TransactionRow>(sql`
      INSERT INTO finance_transactions (
        id, user_id, idempotency_key, direction, amount,
        title, category, notes, occurred_at
      )
      VALUES (
        ${id}, ${user.id}, ${idempotencyKey}, ${direction}, ${amountText},
        ${title}, ${category}, ${notes}, ${occurredAt.toISOString()}
      )
      ON CONFLICT (user_id, idempotency_key) DO NOTHING
      RETURNING
        id, direction, amount::text AS amount, currency, title, category,
        notes, occurred_at AS "occurredAt", created_at AS "createdAt"
    `);

    if (inserted.length > 0) {
      return NextResponse.json({ transaction: inserted[0] }, { status: 201 });
    }

    const existing = await queryRows<TransactionRow>(sql`
      SELECT
        id, direction, amount::text AS amount, currency, title, category,
        notes, occurred_at AS "occurredAt", created_at AS "createdAt"
      FROM finance_transactions
      WHERE user_id = ${user.id} AND idempotency_key = ${idempotencyKey}
      LIMIT 1
    `);
    if (existing.length > 0) {
      const previous = existing[0];
      const sameTransaction =
        previous.direction === direction &&
        previous.amount === amountText &&
        previous.title === title &&
        previous.category === category &&
        previous.notes === notes &&
        (!occurredAtInput || new Date(previous.occurredAt).getTime() === occurredAt.getTime());

      if (!sameTransaction) {
        return jsonError("Kunci permintaan sudah digunakan untuk data transaksi lain.", 409);
      }

      return NextResponse.json({ transaction: previous, duplicate: true });
    }

    return jsonError("Transaksi tidak dapat disimpan.", 500);
  } catch (error) {
    console.error("Finance transaction create failed", error);
    return jsonError("Transaksi tidak dapat disimpan.", 500);
  }
}
