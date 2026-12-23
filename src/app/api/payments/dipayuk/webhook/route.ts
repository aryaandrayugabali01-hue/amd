import { createHmac,timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb,queryRows } from "@/lib/server/db";

export const runtime = "nodejs";

function isSignatureValid(rawBody:string,signature:string,apiKey:string):boolean {
  if(!/^[a-f0-9]{64}$/i.test(signature))return false;
  const expected=createHmac("sha256",apiKey).update(rawBody,"utf8").digest();
  const received=Buffer.from(signature,"hex");
  return received.length===expected.length&&timingSafeEqual(received,expected);
}

function integer(value:unknown):string {
  if(typeof value==="number"&&Number.isSafeInteger(value))return String(value);
  if(typeof value==="string")return value;
  return "";
}

export async function POST(request:Request){
  const apiKey=process.env.DIPAYUK_API_KEY?.trim();
  if(!apiKey)return NextResponse.json({error:"Webhook gateway belum dikonfigurasi."},{status:503});

  try{
    const rawBody=await request.text();
    if(rawBody.length===0||rawBody.length>65536)return NextResponse.json({error:"Payload tidak valid."},{status:400});

    const signature=request.headers.get("x-dipay-signature")??"";
    if(!isSignatureValid(rawBody,signature,apiKey)){
      return NextResponse.json({error:"Tanda tangan webhook tidak valid."},{status:401});
    }

    let payload:Record<string,unknown>;
    try{
      const parsed:unknown=JSON.parse(rawBody);
      if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("invalid");
      payload=parsed as Record<string,unknown>;
    }catch{
      return NextResponse.json({error:"Payload webhook bukan JSON object."},{status:400});
    }

    if(payload.event!=="invoice.paid"||payload.status!=="paid"){
      return NextResponse.json({ok:true,ignored:true});
    }

    const invoiceId=typeof payload.id==="string"?payload.id:"";
    const reference=typeof payload.ref==="string"?payload.ref:"";
    const amount=integer(payload.amount);
    const net=integer(payload.net);
    const fee=integer(payload.fee);
    const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if(!invoiceId||invoiceId.length>160||!uuidPattern.test(reference)
      ||!/^\d{1,13}$/.test(amount)||!/^\d{1,13}$/.test(net)||!/^\d{1,13}$/.test(fee)){
      return NextResponse.json({error:"Data pembayaran webhook tidak lengkap."},{status:400});
    }

    const sql=getDb();

    // Use the environment recorded when the invoice was created as the
    // authority. Callback payloads must never turn a sandbox invoice into live credit.
    const intents=await queryRows<{
      storedSandbox:string|null;
      providerReference:string|null;
    }>(sql`
      SELECT
        provider_payload->>'sandbox' AS "storedSandbox",
        provider_reference AS "providerReference"
      FROM payment_intents
      WHERE id=${reference}::uuid AND provider='dipayuk'
      LIMIT 1
    `);
    const intent=intents[0];
    if(!intent)return NextResponse.json({error:"Tagihan tidak ditemukan."},{status:404});
    if(intent.storedSandbox!=="true"&&intent.storedSandbox!=="false"){
      return NextResponse.json({error:"Mode tagihan belum tersimpan. Gateway perlu mengirim ulang callback."},{status:409});
    }
    const sandbox=intent.storedSandbox==="true";
    if(intent.providerReference&&intent.providerReference!==invoiceId){
      return NextResponse.json({error:"Referensi invoice tidak cocok."},{status:409});
    }
    if(typeof payload.sandbox==="boolean"&&payload.sandbox!==sandbox){
      return NextResponse.json({error:"Mode callback tidak sesuai dengan invoice."},{status:409});
    }

    const rows=await queryRows<{result:string}>(sql`
      SELECT process_dipayuk_invoice_paid(
        ${invoiceId},${reference}::uuid,${amount}::bigint,
        ${net}::bigint,${fee}::bigint,
        ${JSON.stringify(payload)}::jsonb,
        ${sandbox}
      ) AS result
    `);

    return NextResponse.json({ok:true,result:rows[0]?.result??"accepted"});
  }catch(error){
    console.error("Dipayuk webhook processing failed",error);
    return NextResponse.json({error:"Webhook belum dapat diproses."},{status:500});
  }
}
