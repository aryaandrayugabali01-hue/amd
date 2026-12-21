import { getDb,queryRows } from "./db";

export interface LedgerLine {
  accountId:string;
  debit:string;
  credit:string;
}

/**
 * Posts a server-side balanced journal after an authorized operational event.
 * Never call this for pending requests, demo rows, or client-submitted balances.
 */
export async function postBalancedLedgerJournal(input:{
  userId:string|null;
  reference:string;
  sourceType:string;
  sourceId:string|null;
  idempotencyKey:string;
  description:string;
  recordedBy:string|null;
  entries:LedgerLine[];
}):Promise<string>{
  if(input.entries.length<2) throw new Error("LEDGER_NEEDS_TWO_LINES");
  let debit=BigInt(0),credit=BigInt(0);
  for(const entry of input.entries){
    const lineDebit=BigInt(entry.debit),lineCredit=BigInt(entry.credit);
    if(lineDebit<0n||lineCredit<0n||(lineDebit===BigInt(0)&&lineCredit===BigInt(0))
      ||(lineDebit>BigInt(0)&&lineCredit>BigInt(0))) throw new Error("LEDGER_INVALID_LINE");
    debit+=lineDebit;credit+=lineCredit;
  }
  if(debit===BigInt(0)||debit!==credit) throw new Error("LEDGER_UNBALANCED");

  const sql=getDb();
  const rows=await queryRows<{journalId:string}>(sql`
    SELECT post_ledger_journal(
      ${input.userId}::uuid,
      ${input.reference},
      ${input.sourceType},
      ${input.sourceId}::uuid,
      ${input.idempotencyKey}::uuid,
      ${input.description},
      ${input.recordedBy}::uuid,
      ${JSON.stringify(input.entries.map(entry=>({
        account_id:entry.accountId,
        debit:entry.debit,
        credit:entry.credit
      })))}::jsonb
    )::text AS "journalId"
  `);
  if(!rows[0]?.journalId) throw new Error("LEDGER_POST_FAILED");
  return rows[0].journalId;
}
