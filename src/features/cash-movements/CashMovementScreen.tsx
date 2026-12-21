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

const statusLabel:Record<string,string>={
 pending_review:"Menunggu admin",approved:"Disetujui",rejected:"Ditolak",settled:"Selesai"
};

export function CashMovementScreen(){
 const [direction,setDirection]=useState<"deposit"|"withdrawal">("deposit");
 const [amount,setAmount]=useState("");
 const [destinationBank,setDestinationBank]=useState("");
 const [destinationAccountName,setDestinationAccountName]=useState("");
 const [destinationAccountNumber,setDestinationAccountNumber]=useState("");
 const [referenceNote,setReferenceNote]=useState("");
 const [requests,setRequests]=useState<WithdrawalRequest[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [guest,setGuest]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 async function load(){
  try{
   const response=await fetch("/api/cash-movements",{cache:"no-store"});
   if(response.status===401){setGuest(true);return;}
   if(!response.ok)throw new Error("Riwayat penarikan tidak dapat dimuat.");
   const payload=await response.json();setRequests(payload.requests as WithdrawalRequest[]);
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
    if(typeof payload.checkoutUrl==="string"&&payload.checkoutUrl.startsWith("https://")){
      window.location.assign(payload.checkoutUrl);return;
    }
    throw new Error("Payment gateway tidak mengembalikan halaman pembayaran yang valid.");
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
  <section className="page-heading-block"><p className="eyebrow">PAYMENTS & WITHDRAWALS</p><h1>Kelola <span>dana</span></h1><p>Deposit diproses payment gateway. Penarikan diperiksa oleh admin.</p></section>
  {guest?<div className="activity-card empty-activity large-empty"><strong>Masuk untuk melanjutkan</strong><p>Permintaan dana disimpan secara pribadi untuk akun Anda.</p><Link href="/masuk" className="outline-link">Masuk</Link></div>:<>
   <div className="direction-switch">
    <button type="button" className={direction==="deposit"?"direction-option selected income-selected":"direction-option"} onClick={()=>{setDirection("deposit");setError("");setNotice("");}}>Deposit gateway</button>
    <button type="button" className={direction==="withdrawal"?"direction-option selected expense-selected":"direction-option"} onClick={()=>{setDirection("withdrawal");setError("");setNotice("");}}>Penarikan</button>
   </div>
   {direction==="deposit"&&<div className="pending-notice"><strong>Deposit melalui payment gateway</strong><p>Pembayaran akan diverifikasi melalui notifikasi resmi provider. Deposit tidak memerlukan persetujuan admin. Provider belum dikonfigurasi sehingga checkout belum aktif.</p></div>}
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
    <button className="auth-submit" type="submit" disabled={busy}>{busy?"Memproses...":direction==="deposit"?"Lanjut ke payment gateway":"Ajukan penarikan"}</button>
   </form>
   {direction==="withdrawal"&&<section className="content-section"><div className="section-heading"><div><p className="eyebrow">WITHDRAWAL HISTORY</p><h2>Riwayat penarikan</h2></div></div>
    {loading?<div className="loading-panel"><span className="loading-spinner"/>Memuat...</div>:<div className="activity-card">
     {requests.length?requests.map(item=><div className="activity-row" key={item.id}><div className="activity-icon">↑</div><div className="activity-description"><strong>{formatIDR(item.amount)}</strong><span>{formatDate(item.createdAt)} · {statusLabel[item.status]??item.status}</span></div>{item.settlementReference&&<span className="profile-status">{item.settlementReference}</span>}</div>):<div className="empty-activity"><strong>Belum ada permintaan penarikan</strong><p>Riwayat penarikan Anda akan tampil di sini.</p></div>}
    </div>}
   </section>}
  </>}
  <p className="bottom-disclaimer">Penarikan berstatus disetujui belum berarti dana sudah dikirim. Status selesai dicatat setelah admin memasukkan referensi transfer.</p>
 </AppShell>;
}
