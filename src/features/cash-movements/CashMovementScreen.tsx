"use client";

import { useEffect,useState,type FormEvent } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { formatDate,formatIDR } from "@/lib/format";

interface WithdrawalRequest{
 id:string;amount:string;status:string;createdAt:string;destinationBank?:string;
 destinationAccountName?:string;destinationAccountNumber?:string;
 settlementReference?:string|null;
}
interface DepositInvoice{
 id:string;amount:string;status:string;createdAt:string;
 expiresAt:string|null;paidAt:string|null;sandbox:boolean;
}
const withdrawalStatusLabel:Record<string,string>={
 pending_review:"Menunggu admin",approved:"Disetujui",rejected:"Ditolak",settled:"Selesai"
};
const depositStatusLabel:Record<string,string>={
 pending:"Menunggu pembayaran",paid:"Dibayar",failed:"Gagal",expired:"Kedaluwarsa",cancelled:"Dibatalkan"
};

export function CashMovementScreen({initialDirection="deposit"}: {initialDirection?:"deposit"|"withdrawal"} = {}){
 const [direction,setDirection]=useState<"deposit"|"withdrawal">(initialDirection);
 const [amount,setAmount]=useState("");
 const [destinationBank,setDestinationBank]=useState("");
 const [destinationAccountName,setDestinationAccountName]=useState("");
 const [destinationAccountNumber,setDestinationAccountNumber]=useState("");
 const [referenceNote,setReferenceNote]=useState("");
 const [requests,setRequests]=useState<WithdrawalRequest[]>([]);
 const [deposits,setDeposits]=useState<DepositInvoice[]>([]);
 const [availableBalance,setAvailableBalance]=useState("0");
 const [gatewayReady,setGatewayReady]=useState(false);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [guest,setGuest]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 async function load(){
  try{
   const [withdrawalResponse,depositResponse]=await Promise.all([
    fetch("/api/cash-movements",{cache:"no-store"}),
    fetch("/api/payments/deposit",{cache:"no-store"})
   ]);
   if(withdrawalResponse.status===401||depositResponse.status===401){setGuest(true);return;}
   if(!withdrawalResponse.ok)throw new Error("Riwayat penarikan tidak dapat dimuat.");
   const withdrawalPayload=await withdrawalResponse.json();
   setRequests(withdrawalPayload.requests as WithdrawalRequest[]);

   if(depositResponse.ok){
    const depositPayload=await depositResponse.json();
    setDeposits(depositPayload.payments as DepositInvoice[]);
    setAvailableBalance(depositPayload.availableBalance??"0");
    setGatewayReady(depositPayload.gatewayReady===true);
   }
  }catch(err){setError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   if(direction==="deposit"){
    const response=await fetch("/api/payments/deposit",{
     method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",
     body:JSON.stringify({amount,idempotencyKey:globalThis.crypto.randomUUID()})
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.error??"Payment gateway belum tersedia.");
    if(payload.status==="paid"){
     setNotice("Deposit sudah dikonfirmasi dan tercatat pada saldo tersedia.");
     await load();return;
    }
    if(typeof payload.checkoutUrl==="string"){
     const url=new URL(payload.checkoutUrl);
     if(url.protocol==="https:"&&["www.dipayuk.com","dipayuk.com"].includes(url.hostname.toLowerCase())){
      window.location.assign(url.toString());return;
     }
    }
    throw new Error("Gateway tidak mengembalikan halaman pembayaran yang valid.");
   }

   const response=await fetch("/api/cash-movements",{
    method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",
    body:JSON.stringify({
      direction:"withdrawal",amount,destinationBank,destinationAccountName,
      destinationAccountNumber,referenceNote,idempotencyKey:globalThis.crypto.randomUUID()
    })
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(payload.error??"Permintaan penarikan gagal.");
   setAmount("");setReferenceNote("");
   setNotice(payload.message??"Permintaan penarikan dicatat.");
   await load();
  }catch(err){setError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setBusy(false);}
 }

 return <AppShell>
  <section className="page-heading-block"><p className="eyebrow">PAYMENTS & WITHDRAWALS</p><h1>Kelola <span>dana</span></h1><p>Deposit QRIS otomatis. Penarikan diperiksa oleh admin.</p></section>
  {guest?<div className="activity-card empty-activity large-empty"><strong>Masuk untuk melanjutkan</strong><p>Permintaan dana disimpan secara pribadi untuk akun Anda.</p><Link href="/masuk" className="outline-link">Masuk</Link></div>:<>
   <div className="direction-switch">
    <button type="button" className={direction==="deposit"?"direction-option selected income-selected":"direction-option"} onClick={()=>{setDirection("deposit");setError("");setNotice("");}}>Deposit QRIS</button>
    <button type="button" className={direction==="withdrawal"?"direction-option selected expense-selected":"direction-option"} onClick={()=>{setDirection("withdrawal");setError("");setNotice("");}}>Penarikan</button>
   </div>

   {direction==="deposit"&&<>
    <div className="pending-notice">
     <strong>Saldo tersedia · {formatIDR(availableBalance)}</strong>
     <p>Saldo bertambah setelah callback pembayaran terverifikasi. Tagihan QRIS berlaku sesuai batas waktu yang diberikan gateway.</p>
    </div>
    {!gatewayReady&&<div className="pending-notice"><strong>Deposit belum diaktifkan</strong><p>Pengelola perlu memasukkan API key Dipayuk pada environment Vercel. Setelah itu checkout QRIS dapat digunakan.</p></div>}
   </>}

   {direction==="withdrawal"&&<div className="pending-notice"><strong>Permintaan penarikan</strong><p>Admin memeriksa permintaan dan detail rekening tujuan. Status disetujui berbeda dari status transfer selesai.</p></div>}

   <form className="transaction-form" onSubmit={submit}>
    <label className="form-field"><span>Nominal (IDR)</span><input type="number" inputMode="numeric" min="1" max="1000000000000" step="1" required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Masukkan nominal"/></label>
    {direction==="withdrawal"&&<>
     <label className="form-field"><span>Nama bank / e-wallet</span><input required maxLength={80} value={destinationBank} onChange={e=>setDestinationBank(e.target.value)} placeholder="Contoh: BCA"/></label>
     <label className="form-field"><span>Nama pemilik rekening</span><input required maxLength={120} value={destinationAccountName} onChange={e=>setDestinationAccountName(e.target.value)} placeholder="Nama sesuai rekening"/></label>
     <label className="form-field"><span>Nomor rekening / akun</span><input required maxLength={80} value={destinationAccountNumber} onChange={e=>setDestinationAccountNumber(e.target.value)} placeholder="Nomor tujuan"/></label>
     <label className="form-field"><span>Catatan (opsional)</span><input maxLength={255} value={referenceNote} onChange={e=>setReferenceNote(e.target.value)} placeholder="Catatan untuk admin"/></label>
    </>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {notice&&<p className="form-success" role="status">{notice}</p>}
    <button className="auth-submit" type="submit" disabled={busy||(direction==="deposit"&&!gatewayReady)}>{busy?"Memproses...":direction==="deposit"?"Buat tagihan QRIS":"Ajukan penarikan"}</button>
   </form>

   {direction==="deposit"&&<section className="content-section">
    <div className="section-heading"><div><p className="eyebrow">DEPOSIT HISTORY</p><h2>Riwayat deposit</h2></div><button type="button" className="text-button" onClick={()=>void load()}>Perbarui</button></div>
    {loading?<div className="loading-panel"><span className="loading-spinner"/>Memuat...</div>:<div className="activity-card">
     {deposits.length?deposits.map(item=><div className="activity-row" key={item.id}>
      <div className="activity-icon">↓</div>
      <div className="activity-description"><strong>{formatIDR(item.amount)}</strong><span>{formatDate(item.createdAt)} · {item.sandbox?"SIMULASI, tidak dikreditkan":depositStatusLabel[item.status]??item.status}</span>{item.expiresAt&&item.status==="pending"&&<span>Batas bayar: {formatDate(item.expiresAt)}</span>}</div>
     </div>):<div className="empty-activity"><strong>Belum ada deposit</strong><p>Tagihan dan konfirmasi pembayaran Anda akan tampil di sini.</p></div>}
    </div>}
   </section>}

   {direction==="withdrawal"&&<section className="content-section"><div className="section-heading"><div><p className="eyebrow">WITHDRAWAL HISTORY</p><h2>Riwayat penarikan</h2></div></div>
    {loading?<div className="loading-panel"><span className="loading-spinner"/>Memuat...</div>:<div className="activity-card">
     {requests.length?requests.map(item=><div className="activity-row" key={item.id}><div className="activity-icon">↑</div><div className="activity-description"><strong>{formatIDR(item.amount)}</strong><span>{formatDate(item.createdAt)} · {withdrawalStatusLabel[item.status]??item.status}</span></div>{item.settlementReference&&<span className="profile-status">{item.settlementReference}</span>}</div>):<div className="empty-activity"><strong>Belum ada permintaan penarikan</strong><p>Riwayat penarikan Anda akan tampil di sini.</p></div>}
    </div>}
   </section>}
  </>}
  <p className="bottom-disclaimer">Penarikan berstatus disetujui belum berarti dana sudah dikirim. Status selesai dicatat setelah admin memasukkan referensi transfer.</p>
 </AppShell>;
}
