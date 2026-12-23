"use client";

import { useCallback,useEffect,useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { formatDate,formatIDR } from "@/lib/format";

interface Withdrawal {
 id:string;userId:string;displayName:string;email:string;amount:string;status:string;
 destinationBank:string|null;destinationAccountName:string|null;destinationAccountNumber:string|null;
 referenceNote:string|null;reviewNote:string|null;settlementReference:string|null;
 createdAt:string;settledAt:string|null;
}
interface AdminUser {
 id:string;email:string;displayName:string;isActive:boolean;createdAt:string;
}
interface AdminAuditLog {
 id:string;action:string;targetType:string;targetId:string|null;
 details:Record<string,unknown>;createdAt:string;adminName:string;adminEmail:string;
}
const auditActionLabel:Record<string,string>={
 approve_withdrawal:"Menyetujui penarikan",
 reject_withdrawal:"Menolak penarikan",
 settle_withdrawal:"Mencatat transfer selesai",
 activate_user:"Mengaktifkan akun pengguna",
 deactivate_user:"Menonaktifkan akun pengguna"
};
const statusLabel:Record<string,string>={
 pending_review:"Menunggu pemeriksaan",approved:"Disetujui, menunggu transfer",
 rejected:"Ditolak",settled:"Selesai"
};

export function AdminConsoleScreen(){
 const [withdrawals,setWithdrawals]=useState<Withdrawal[]>([]);
 const [users,setUsers]=useState<AdminUser[]>([]);
 const [auditLogs,setAuditLogs]=useState<AdminAuditLog[]>([]);
 const [loading,setLoading]=useState(true);
 const [forbidden,setForbidden]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [busyId,setBusyId]=useState("");
 const [payoutRefs,setPayoutRefs]=useState<Record<string,string>>({});
 const [activeTab,setActiveTab]=useState<"withdrawals"|"users"|"audit">("withdrawals");

 const load=useCallback(async()=>{
  setLoading(true);setError("");setForbidden(false);
  try{
   const [withdrawalResponse,userResponse,auditResponse]=await Promise.all([
    fetch("/api/admin/withdrawals",{cache:"no-store"}),
    fetch("/api/admin/users",{cache:"no-store"}),
    fetch("/api/admin/audit-logs?limit=100",{cache:"no-store"})
   ]);
   if(withdrawalResponse.status===403||userResponse.status===403||auditResponse.status===403){setForbidden(true);return;}
   if(!withdrawalResponse.ok||!userResponse.ok||!auditResponse.ok)throw new Error("Data panel admin tidak dapat dimuat.");
   const [w,u,a]=await Promise.all([withdrawalResponse.json(),userResponse.json(),auditResponse.json()]);
   setWithdrawals(w.requests as Withdrawal[]);
   setUsers(u.users as AdminUser[]);
   setAuditLogs(a.logs as AdminAuditLog[]);
  }catch(err){setError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setLoading(false);}
 },[]);

 useEffect(()=>{void load();},[load]);

 async function withdrawalAction(item:Withdrawal,action:"approve"|"reject"|"settle"){
  setBusyId(item.id);setError("");setNotice("");
  try{
   const payoutReference=payoutRefs[item.id]??"";
   const response=await fetch(`/api/admin/withdrawals/${item.id}`,{
    method:"PATCH",headers:{"Content-Type":"application/json"},credentials:"same-origin",
    body:JSON.stringify({action,payoutReference,note:action==="reject"?"Ditolak setelah pemeriksaan admin":""})
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(payload.error??"Aksi penarikan gagal.");
   setNotice(payload.message??"Status penarikan diperbarui.");
   await load();
  }catch(err){setError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setBusyId("");}
 }

 async function toggleUser(user:AdminUser){
  const nextStatus=!user.isActive;
  const action=nextStatus?"mengaktifkan":"menonaktifkan";
  if(!window.confirm(`Yakin ${action} akun ${user.email}?`))return;
  setBusyId(user.id);setError("");setNotice("");
  try{
   const response=await fetch(`/api/admin/users/${user.id}`,{
    method:"PATCH",headers:{"Content-Type":"application/json"},credentials:"same-origin",
    body:JSON.stringify({isActive:nextStatus})
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(payload.error??"Status pengguna gagal diubah.");
   setNotice(payload.message??"Status pengguna diperbarui.");
   await load();
  }catch(err){setError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setBusyId("");}
 }

 return <AppShell>
  <section className="page-heading-block">
   <p className="eyebrow">TUGAS UJIAN / AMD QUANTUM / OPERATIONS</p>
   <h1>Panel <span>admin</span></h1>
   <p>Penarikan, kontrol akun, dan riwayat tindakan Admin.</p>
  </section>
  {forbidden?<div className="activity-card empty-activity large-empty"><strong>Akses admin diperlukan</strong><p>Akun ini tidak memiliki role admin. Panel ini hanya dapat dibuka oleh email yang diizinkan di konfigurasi server.</p></div>:<>
   <div className="admin-summary-grid">
    <div className="admin-summary-card"><span>Penarikan tertunda</span><strong>{withdrawals.filter(item=>item.status==="pending_review").length}</strong></div>
    <div className="admin-summary-card"><span>Menunggu transfer</span><strong>{withdrawals.filter(item=>item.status==="approved").length}</strong></div>
    <div className="admin-summary-card"><span>Pengguna aktif</span><strong>{users.filter(user=>user.isActive).length}</strong></div>
   </div>
   <div className="direction-switch admin-tabs">
    <button className={activeTab==="withdrawals"?"direction-option selected income-selected":"direction-option"} onClick={()=>setActiveTab("withdrawals")}>Penarikan</button>
    <button className={activeTab==="users"?"direction-option selected income-selected":"direction-option"} onClick={()=>setActiveTab("users")}>Pengguna</button>
    <button className={activeTab==="audit"?"direction-option selected income-selected":"direction-option"} onClick={()=>setActiveTab("audit")}>Aktivitas Admin</button>
   </div>
   {error&&<p className="form-error" role="alert">{error}</p>}
   {notice&&<p className="form-success" role="status">{notice}</p>}
   {loading?<div className="loading-panel"><span className="loading-spinner"/>Memuat panel admin...</div>
   :activeTab==="withdrawals"?<section className="content-section">
    <div className="section-heading"><div><p className="eyebrow">WITHDRAWAL REVIEW</p><h2>Permintaan penarikan</h2></div><button className="text-button" onClick={()=>void load()}>Muat ulang</button></div>
    {withdrawals.length===0?<div className="activity-card empty-activity"><strong>Belum ada permintaan penarikan</strong><p>Permintaan dari pengguna akan muncul di sini.</p></div>
    :withdrawals.map(item=><article className="admin-record-card" key={item.id}>
      <div className="admin-record-head"><div><strong>{item.displayName}</strong><span>{item.email}</span></div><span className={item.status==="pending_review"?"pending-review-tag":item.status==="rejected"?"risk-pill":"chart-tag"}>{statusLabel[item.status]??item.status}</span></div>
      <strong className="admin-record-amount">{formatIDR(item.amount)}</strong>
      <div className="admin-detail-grid">
       <span>Bank / e-wallet</span><strong>{item.destinationBank??"Belum ada"}</strong>
       <span>Nama rekening</span><strong>{item.destinationAccountName??"Belum ada"}</strong>
       <span>Nomor tujuan</span><strong>{item.destinationAccountNumber??"Belum ada"}</strong>
       <span>Diajukan</span><strong>{formatDate(item.createdAt)}</strong>
       {item.referenceNote&&<><span>Catatan</span><strong>{item.referenceNote}</strong></>}
       {item.settlementReference&&<><span>Referensi transfer</span><strong>{item.settlementReference}</strong></>}
      </div>
      {item.status==="pending_review"&&<div className="admin-action-row">
       <button className="admin-danger-button" disabled={busyId===item.id} onClick={()=>void withdrawalAction(item,"reject")}>Tolak</button>
       <button className="auth-submit" disabled={busyId===item.id} onClick={()=>void withdrawalAction(item,"approve")}>{busyId===item.id?"Memproses...":"Setujui"}</button>
      </div>}
      {item.status==="approved"&&<div className="admin-settle-form">
       <label className="form-field"><span>Referensi transfer / bukti pencairan</span><input value={payoutRefs[item.id]??""} onChange={event=>setPayoutRefs(previous=>({...previous,[item.id]:event.target.value}))} maxLength={160} placeholder="Nomor referensi transfer"/></label>
       <button className="auth-submit" disabled={busyId===item.id||!(payoutRefs[item.id]??"").trim()} onClick={()=>void withdrawalAction(item,"settle")}>{busyId===item.id?"Memproses...":"Tandai transfer selesai"}</button>
      </div>}
    </article>)}
   </section>:activeTab==="users"?<section className="content-section">
    <div className="section-heading"><div><p className="eyebrow">USER MANAGEMENT</p><h2>Kontrol pengguna</h2></div><button className="text-button" onClick={()=>void load()}>Muat ulang</button></div>
    {users.length===0?<div className="activity-card empty-activity"><strong>Belum ada akun pengguna</strong><p>Pengguna terdaftar akan ditampilkan di sini.</p></div>
    :<div className="activity-card">{users.map(user=><div className="admin-user-row" key={user.id}>
      <div className="admin-user-details"><strong>{user.displayName}</strong><span>{user.email}</span><span>Terdaftar {formatDate(user.createdAt)}</span></div>
      <div className="admin-user-actions"><span className={user.isActive?"user-active-label":"user-disabled-label"}>{user.isActive?"Aktif":"Nonaktif"}</span><button className={user.isActive?"admin-danger-button":"admin-small-button"} disabled={busyId===user.id} onClick={()=>void toggleUser(user)}>{user.isActive?"Nonaktifkan":"Aktifkan"}</button></div>
    </div>)}</div>}
   </section>:<section className="content-section">
    <div className="section-heading"><div><p className="eyebrow">ADMIN AUDIT TRAIL</p><h2>Aktivitas Admin</h2></div><button className="text-button" onClick={()=>void load()}>Muat ulang</button></div>
    <div className="activity-card">
     {auditLogs.length===0
      ?<div className="empty-activity"><strong>Belum ada aktivitas Admin</strong><p>Perubahan akun dan tindakan penarikan akan tercatat di sini.</p></div>
      :auditLogs.map(log=><div className="activity-row" key={log.id}>
        <div className="activity-icon">⌁</div>
        <div className="activity-description">
         <strong>{auditActionLabel[log.action]??log.action}</strong>
         <span>{log.adminName} · {log.adminEmail} · {formatDate(log.createdAt)}</span>
         <small>Target: {log.targetType}{log.targetId?" · "+log.targetId.slice(0,8):""}</small>
         {typeof log.details.amount==="string"&&<small>Nominal: {formatIDR(log.details.amount)}</small>}
         {typeof log.details.payoutReference==="string"&&<small>Referensi: {log.details.payoutReference}</small>}
         {typeof log.details.isActive==="boolean"&&<small>Status akun: {log.details.isActive?"Aktif":"Nonaktif"}</small>}
        </div>
       </div>)}
    </div>
   </section>}
  </>}
  <p className="bottom-disclaimer">Admin tidak mengelola produk, valuasi, subscription, atau deposit. Riwayat tindakan Admin tersimpan di audit log.</p>
 </AppShell>;
}
