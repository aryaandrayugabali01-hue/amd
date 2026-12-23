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
  sandbox:boolean|null;
  total?:string|null;
  qrImage?:string|null;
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

function providerQrImageUrl(value:unknown):string|null {
  if(typeof value!=="string")return null;
  try{
    const url=new URL(value);
    if(url.protocol!=="https:"||
      !["www.dipayuk.com","dipayuk.com"].includes(url.hostname.toLowerCase())||
      !url.pathname.startsWith("/qr/"))return null;
    return url.toString();
  }catch{return null;}
}

export async function GET(){
  try{
    const user=await getCurrentUser();
    if(!user)return jsonError("Unauthorized",401);
    const sql=getDb();

    const [payments,balanceRows,pendingRows]=await Promise.all([
      queryRows<PaymentIntentRow>(sql`
        SELECT id,amount::text AS amount,
          CASE
            WHEN status='pending' AND provider_reference IS NULL
              THEN 'creating'
            WHEN status='pending' AND expires_at IS NOT NULL AND expires_at<=NOW()
              THEN 'expired'
            ELSE status
          END AS status,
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
      `),
      queryRows<{
        id:string;amount:string;total:string;status:string;expiresAt:string|null;qrImage:string|null
      }>(sql`
        SELECT id,amount::text AS amount,
          COALESCE(NULLIF(provider_payload->>'total',''),amount::text) AS total,
          status,expires_at AS "expiresAt",
          provider_payload->>'qris_image' AS "qrImage"
        FROM payment_intents
        WHERE user_id=${user.id} AND provider='dipayuk' AND status='pending'
          AND (expires_at IS NULL OR expires_at>NOW())
          AND COALESCE(provider_payload->>'qris_image','')<>''
        ORDER BY created_at DESC LIMIT 1
      `)
    ]);
    const pending=pendingRows[0];
    const qrImage=providerQrImageUrl(pending?.qrImage);

    return NextResponse.json({
      gatewayReady:Boolean(process.env.DIPAYUK_API_KEY?.trim()),
      availableBalance:balanceRows[0]?.balance??"0",
      payments,
      pendingPayment:pending&&qrImage?{
        id:pending.id,amount:pending.amount,total:parseInteger(pending.total)||pending.amount,
        status:pending.status,expiresAt:pending.expiresAt,qrImage
      }:null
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

    const amountInput=parseInteger(body.amount);
    const idempotencyKey=typeof body.idempotencyKey==="string"?body.idempotencyKey:randomUUID();
    if(!/^\d{1,13}$/.test(amountInput)||BigInt(amountInput)<=0n||BigInt(amountInput)>1000000000000n){
      return jsonError("Nominal deposit tidak valid.",400);
    }
    const amount=BigInt(amountInput).toString();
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
        id:string;amount:string;status:string;providerReference:string|null;checkoutUrl:string|null;
        total:string|null;qrImage:string|null;expiresAt:string|null
      }>(sql`
        SELECT id,amount::text AS amount,status,
          provider_reference AS "providerReference",checkout_url AS "checkoutUrl",
          provider_payload->>'total' AS total,
          provider_payload->>'qris_image' AS "qrImage",
          expires_at AS "expiresAt"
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
      if(existing[0].expiresAt){
        const expiresAtMs=Date.parse(existing[0].expiresAt);
        if(Number.isFinite(expiresAtMs)&&expiresAtMs<=Date.now()){
          return jsonError("Invoice QRIS sudah kedaluwarsa. Buat tagihan baru.",409);
        }
      }
      paymentIntentId=existing[0].id;
      if(existing[0].checkoutUrl&&existing[0].providerReference){
        const qrImage=providerQrImageUrl(existing[0].qrImage);
        if(!qrImage)return jsonError("Kode QRIS untuk invoice ini tidak tersedia. Buat tagihan baru.",409);
        return NextResponse.json({
          status:"pending",invoiceId:existing[0].providerReference,paymentIntentId:existing[0].id,
          amount:existing[0].amount,total:parseInteger(existing[0].total)||existing[0].amount,
          expiresAt:existing[0].expiresAt,qrImage,duplicate:true
        });
      }
    }

    const callbackUrl="https://amd-quantum.my.id/api/payments/dipayuk/webhook";
    // A single request may create the gateway invoice for this payment intent.
    // Retries reuse the stored invoice or wait for the current creator instead of
    // issuing a second payable invoice with the same wallet reference.
    const creationClaim=randomUUID();
    const claimed=await queryRows<{id:string}>(sql`
      UPDATE payment_intents
      SET provider_payload=provider_payload || jsonb_build_object(
            'invoice_creation_claim',${creationClaim},
            'invoice_creation_started_at',NOW()
          ),
          updated_at=NOW()
      WHERE id=${paymentIntentId}
        AND user_id=${user.id}
        AND status='pending'
        AND provider_reference IS NULL
        AND (
          provider_payload->>'invoice_creation_claim' IS NULL
          OR COALESCE(
            (provider_payload->>'invoice_creation_started_at')::timestamptz,
            '-infinity'::timestamptz
          ) < NOW()-INTERVAL '90 seconds'
        )
      RETURNING id
    `);
    if(!claimed[0]){
      return NextResponse.json(
        {error:"Tagihan sedang dibuat. Tunggu sebentar lalu perbarui halaman."},
        {status:503}
      );
    }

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
    const invoiceNet=parseInteger(invoice.net);
    const invoiceFee=parseInteger(invoice.fee);
    const invoiceReference=typeof invoice.ref==="string"?invoice.ref:"";
    const checkoutUrl=providerCheckoutUrl(invoice.pay_url);
    const qrImage=providerQrImageUrl(invoice.qris_image);
    const invoiceStatus=typeof invoice.status==="string"?invoice.status:"";
    const settlementAmountsValid=/^\d{1,13}$/.test(invoiceNet)
      &&/^\d{1,13}$/.test(invoiceFee)
      &&BigInt(invoiceNet)+BigInt(invoiceFee)===BigInt(amount);
    if(!invoiceId||invoiceId.length>160||!checkoutUrl||!qrImage||invoiceStatus!=="pending"
      ||invoiceAmount!==amount||invoiceReference!==paymentIntentId||!settlementAmountsValid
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
          provider_payload=(provider_payload - 'invoice_creation_claim' - 'invoice_creation_started_at')
            || ${JSON.stringify(invoice)}::jsonb,
          updated_at=NOW()
      WHERE id=${paymentIntentId}
        AND user_id=${user.id}
        AND status='pending'
        AND provider_reference IS NULL
        AND provider_payload->>'invoice_creation_claim'=${creationClaim}
      RETURNING status,checkout_url AS "checkoutUrl"
    `);

    if(!saved[0]?.checkoutUrl){
      const current=await queryRows<{status:string}>(sql`
        SELECT status FROM payment_intents
        WHERE id=${paymentIntentId} AND user_id=${user.id}
        LIMIT 1
      `);
      if(current[0]?.status==="paid"){
        return NextResponse.json({status:"paid",invoiceId,amount,total:parseInteger(invoice.total)||amount});
      }
      return NextResponse.json(
        {error:"Tagihan sedang disinkronkan. Perbarui halaman sebelum mencoba kembali."},
        {status:503}
      );
    }

    if(saved[0].status==="paid"){
      return NextResponse.json({status:"paid",invoiceId,amount,total:parseInteger(invoice.total)||amount});
    }
    return NextResponse.json({
      status:saved[0].status,
      invoiceId,
      paymentIntentId,
      amount,
      total:parseInteger(invoice.total)||amount,
      expiresAt,
      qrImage
    },{status:201});
  }catch(error){
    console.error("Dipayuk deposit creation failed",error);
    return jsonError("Tagihan deposit tidak dapat dibuat.",500);
  }
}
