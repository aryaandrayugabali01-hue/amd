import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/session";
import { isSameOriginJsonRequest,jsonError,readJsonObject } from "@/lib/server/http";

export const runtime = "nodejs";

const providerBaseUrl = "https://www.dipayuk.com/api";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface PaymentIntentRow extends Record<string,unknown> {
  id:string;
  amount:string;
  status:string;
  providerReference:string|null;
  checkoutUrl:string|null;
  createdAt:string;
  expiresAt:string|null;
  paidAt:string|null;
  sandbox:boolean;
}

function providerCheckoutUrl(value:unknown):string|null {
  if(typeof value!=="string") return null;
  try{
    const url=new URL(value);
    if(url.protocol!=="https:"||!["www.dipayuk.com","dipayuk.com"].includes(url.hostname.toLowerCase())) return null;
    return url.toString();
  }catch{return null;}
}

function parseInteger(value:unknown):string {
  if(typeof value==="number"&&Number.isSafeInteger(value)) return String(value);
  if(typeof value==="string") return value;
  return "";
}

export async function GET(){
  try{
    const user=await getCurrentUser();
    if(!user)return jsonError("Unauthorized",401);
    const sql=getDb();

    const [payments,balanceRows]=await Promise.all([
      queryRows<PaymentIntentRow>(sql`
        SELECT id,amount::text AS amount,status,
          provider_reference AS "providerReference",
          checkout_url AS "checkoutUrl",
          created_at AS "createdAt",expires_at AS "expiresAt",paid_at AS "paidAt",
          (provider_payload->>'sandbox'='true') AS sandbox
        FROM payment_intents
        WHERE user_id=${user.id} AND provider='dipayuk'
        ORDER BY created_at DESC LIMIT 30
      `),
      queryRows<{balance:string}>(sql`
        SELECT COALESCE(SUM(entry.credit-entry.debit),0)::text AS balance
        FROM ledger_accounts account
        JOIN ledger_entries entry ON entry.account_id=account.id
        JOIN ledger_journals journal ON journal.id=entry.journal_id AND journal.status='posted'
        WHERE account.owner_user_id=${user.id} AND account.code='wallet_available'
      `)
    ]);

    return NextResponse.json({
      provider:"dipayuk",
      gatewayReady:Boolean(process.env.DIPAYUK_API_KEY?.trim()),
      availableBalance:balanceRows[0]?.balance??"0",
      payments
    });
  }catch(error){
    console.error("Dipayuk deposit history failed",error);
    return jsonError("Riwayat deposit tidak dapat dimuat.",500);
  }
}

export async function POST(request:Request){
  if(!isSameOriginJsonRequest(request))return jsonError("Permintaan tidak valid.",403);

  try{
    const user=await getCurrentUser();
    if(!user)return jsonError("Unauthorized",401);

    const apiKey=process.env.DIPAYUK_API_KEY?.trim();
    if(!apiKey){
      return NextResponse.json({error:"Deposit QRIS belum dikonfigurasi oleh pengelola."},{status:503});
    }

    const body=await readJsonObject(request);
    if(!body)return jsonError("Format permintaan tidak valid.",400);

    const amount=parseInteger(body.amount);
    const idempotencyKey=typeof body.idempotencyKey==="string"?body.idempotencyKey:randomUUID();
    if(!/^\d{1,13}$/.test(amount)||BigInt(amount)<=0n||BigInt(amount)>1000000000000n){
      return jsonError("Nominal deposit tidak valid.",400);
    }
    if(!uuidPattern.test(idempotencyKey))return jsonError("Kunci permintaan tidak valid.",400);

    const sql=getDb();
    const intentId=randomUUID();
    const inserted=await queryRows<{id:string}>(sql`
      INSERT INTO payment_intents(
        id,user_id,idempotency_key,provider,amount,currency,status
      )
      VALUES(${intentId},${user.id},${idempotencyKey},'dipayuk',${amount},'IDR','pending')
      ON CONFLICT(user_id,idempotency_key) DO NOTHING
      RETURNING id
    `);

    let paymentIntentId=inserted[0]?.id??null;
    if(!paymentIntentId){
      const existing=await queryRows<{
        id:string;amount:string;status:string;providerReference:string|null;checkoutUrl:string|null
      }>(sql`
        SELECT id,amount::text AS amount,status,
          provider_reference AS "providerReference",checkout_url AS "checkoutUrl"
        FROM payment_intents
        WHERE user_id=${user.id} AND idempotency_key=${idempotencyKey} AND provider='dipayuk'
        LIMIT 1
      `);
      if(!existing[0])return jsonError("Permintaan deposit tidak dapat disimpan.",500);
      if(existing[0].amount!==amount)return jsonError("Kunci permintaan sudah digunakan untuk nominal lain.",409);
      if(existing[0].status==="paid"){
        return NextResponse.json({status:"paid",message:"Deposit sudah dikonfirmasi sebelumnya."});
      }
      if(existing[0].status!=="pending")return jsonError("Permintaan deposit ini sudah ditutup. Buat permintaan baru.",409);
      paymentIntentId=existing[0].id;
      if(existing[0].checkoutUrl&&existing[0].providerReference){
        return NextResponse.json({
          status:"pending",invoiceId:existing[0].providerReference,
          checkoutUrl:existing[0].checkoutUrl,duplicate:true
        });
      }
    }

    const callbackUrl=new URL("/api/payments/dipayuk/webhook",new URL(request.url).origin).toString();
    const parameters=new URLSearchParams({
      apikey:apiKey,
      amount,
      ref:paymentIntentId,
      note:"Deposit AMD Quantum",
      callback_url:callbackUrl
    });

    let providerResponse:Response;
    try{
      providerResponse=await fetch(`${providerBaseUrl}/create?${parameters.toString()}`,{
        method:"GET",cache:"no-store",signal:AbortSignal.timeout(15000),
        headers:{Accept:"application/json"}
      });
    }catch(error){
      console.error("Dipayuk invoice request failed",error instanceof Error?error.name:"unknown");
      return NextResponse.json({error:"Gateway belum dapat dihubungi. Permintaan deposit dapat dicoba kembali."},{status:502});
    }

    const invoice=await providerResponse.json().catch(()=>null) as Record<string,unknown>|null;
    if(!providerResponse.ok||!invoice){
      return NextResponse.json({error:"Gateway menolak pembuatan tagihan. Periksa konfigurasi merchant."},{status:502});
    }

    const invoiceId=typeof invoice.id==="string"?invoice.id:"";
    const invoiceAmount=parseInteger(invoice.amount);
    const invoiceReference=typeof invoice.ref==="string"?invoice.ref:"";
    const checkoutUrl=providerCheckoutUrl(invoice.pay_url);
    const invoiceStatus=typeof invoice.status==="string"?invoice.status:"";
    if(!invoiceId||invoiceId.length>160||!checkoutUrl||invoiceStatus!=="pending"
      ||invoiceAmount!==amount||invoiceReference!==paymentIntentId
      ||typeof invoice.sandbox!=="boolean"){
      return NextResponse.json({error:"Respons tagihan gateway tidak cocok dengan permintaan."},{status:502});
    }

    const expiresAt=typeof invoice.expires_at==="string"&&!Number.isNaN(Date.parse(invoice.expires_at))
      ?new Date(invoice.expires_at).toISOString():null;
    const saved=await queryRows<{status:string;checkoutUrl:string|null}>(sql`
      UPDATE payment_intents
      SET provider_reference=${invoiceId},
          checkout_url=${checkoutUrl},
          expires_at=${expiresAt},
          provider_payload=provider_payload || ${JSON.stringify(invoice)}::jsonb,
          updated_at=NOW()
      WHERE id=${paymentIntentId} AND user_id=${user.id}
      RETURNING status,checkout_url AS "checkoutUrl"
    `);

    if(!saved[0]?.checkoutUrl){
      return jsonError("Tagihan dibuat, tetapi belum dapat ditautkan ke akun. Hubungi pengelola.",500);
    }

    return NextResponse.json({
      status:saved[0].status,
      invoiceId,
      checkoutUrl:saved[0].checkoutUrl,
      amount,
      total:parseInteger(invoice.total)||amount,
      expiresAt
    },{status:201});
  }catch(error){
    console.error("Dipayuk deposit creation failed",error);
    return jsonError("Tagihan deposit tidak dapat dibuat.",500);
  }
}
