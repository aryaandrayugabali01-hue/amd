"use client";

import { useEffect,useState,type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { formatDate,formatIDR } from "@/lib/format";

interface CashRequest{
 id:string;direction:"deposit"|"withdrawal";amount:string;status:string;
 createdAt:string;paymentMethod:string|null;referenceNote:string|null;
}

export function CashMovementScreen(){
 const [direction,setDirection]=useState<"deposit"|"withdrawal">("deposit");
 const [amount,setAmount]=useState("");
 const [paymentMethod,setPaymentMethod]=useState("bank_transfer");
 const [referenceNote,setReferenceNote]=useState("");
 const [requests,setRequests]=useState<CashRequest[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [guest,setGuest]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 async function load(){
  try{
   const response=await fetch("/api/cash-movements",{cache:"no-store"});
   if(response.status===401){setGuest(true);return;}
   if(!response.ok)throw new Error("Riwayat permintaan tidak dapat dimuat.");
   const payload=await response.json();setRequests(payload.requests as CashRequest[]);
  }catch(err){setError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   const response=await fetch("/api/cash-movements",{
    method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",
    body:JSON.stringify({direction,amount,paymentMethod,referenceNote,idempotencyKey:globalThis.crypto.randomUUID()})
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(payload.error??"Permintaan gagal disimpan.");
   setAmount("");setReferenceNote("");
   setNotice(payload.message??"Permintaan berhasil dicatat.");
   await load();
  }catch(err){setError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setBusy(false);}
 }

 return <AppShell>
  <section className="page-heading-block"><p className="eyebrow">CASH MOVEMENT</p><h1>Deposit & <span>penarikan</span></h1><p>Ajukan permintaan untuk ditinjau sesuai prosedur operasional.</p></section>
  {guest?<div className="activity-card empty-activity large-empty"><strong>Masuk untuk melanjutkan</strong><p>Permintaan deposit dan penarikan disimpan secara pribadi untuk akun Anda.</p></div>:<>
   <div className="pending-notice"><strong>Catatan penting</strong><p>Form ini hanya mencatat permintaan. Status awal adalah menunggu pemeriksaan dan tidak mengubah saldo ataupun ledger.</p></div>
   <form className="transaction-form" onSubmit={submit}>
    <div className="direction-switch">
     <button type="button" className={direction==="deposit"?"direction-option selected income-selected":"direction-option"} onClick={()=>setDirection("deposit")}>Deposit</button>
     <button type="button" className={direction==="withdrawal"?"direction-option selected expense-selected":"direction-option"} onClick={()=>setDirection("withdrawal")}>Penarikan</button>
    </div>
    <label className="form-field"><span>Nominal (IDR)</span><input type="number" inputMode="numeric" min="1" max="1000000000000" step="1" required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Masukkan nominal"/></label>
    <label className="form-field"><span>Metode (pilihan)</span><select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}><option value="bank_transfer">Transfer bank</option><option value="qris">QRIS</option><option value="other">Lainnya</option></select></label>
    <label className="form-field"><span>Referensi / catatan (pilihan)</span><input value={referenceNote} maxLength={255} onChange={e=>setReferenceNote(e.target.value)} placeholder="Nomor referensi atau keterangan"/></label>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {notice&&<p className="form-success" role="status">{notice}</p>}
    <button className="auth-submit" type="submit" disabled={busy}>{busy?"Mengirim...":direction==="deposit"?"Ajukan permintaan deposit":"Ajukan permintaan penarikan"}</button>
   </form>
   <section className="content-section"><div className="section-heading"><div><p className="eyebrow">REQUEST HISTORY</p><h2>Permintaan sebelumnya</h2></div></div>
    {loading?<div className="loading-panel"><span className="loading-spinner"/>Memuat...</div>:<div className="activity-card">
     {requests.length?requests.map(item=><div className="activity-row" key={item.id}><div className="activity-icon">{item.direction==="deposit"?"↓":"↑"}</div><div className="activity-description"><strong>{item.direction==="deposit"?"Deposit":"Penarikan"}</strong><span>{formatDate(item.createdAt)} · {item.status}</span></div><strong className="activity-amount">{formatIDR(item.amount)}</strong></div>):<div className="empty-activity"><strong>Belum ada permintaan</strong><p>Permintaan Anda akan tercatat di sini.</p></div>}
    </div>}
   </section>
  </>}
  <p className="bottom-disclaimer">Permintaan yang berstatus pending belum menjadi dana masuk, dana keluar, atau saldo tersedia. Penyelesaian memerlukan verifikasi dan pencatatan ledger.</p>
 </AppShell>;
}
