"use client";

import Link from "next/link";
import { useEffect,useState,type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";

export function RiskProfileScreen(){
 const [riskTolerance,setRiskTolerance]=useState("moderate");
 const [investmentExperience,setInvestmentExperience]=useState("beginner");
 const [investmentHorizon,setInvestmentHorizon]=useState("1_to_3_years");
 const [acknowledged,setAcknowledged]=useState(false);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");

 useEffect(()=>{
  let active=true;
  fetch("/api/investments/profile",{cache:"no-store"}).then(async response=>{
    if(response.status===401)throw new Error("Masuk terlebih dahulu untuk mengatur profil risiko.");
    if(!response.ok)throw new Error("Profil risiko belum dapat dimuat.");
    const payload=await response.json();
    return payload.profile;
  }).then(profile=>{
    if(active&&profile){
      setRiskTolerance(profile.riskTolerance);
      setInvestmentExperience(profile.investmentExperience);
      setInvestmentHorizon(profile.investmentHorizon);
      setAcknowledged(Boolean(profile.riskAcknowledgedAt));
    }
  }).catch(err=>{if(active)setError(err instanceof Error?err.message:"Terjadi kesalahan.");})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[]);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");setNotice("");
  try{
    const response=await fetch("/api/investments/profile",{
      method:"PUT",headers:{"Content-Type":"application/json"},credentials:"same-origin",
      body:JSON.stringify({riskTolerance,investmentExperience,investmentHorizon,acknowledged})
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.error??"Profil risiko gagal disimpan.");
    setNotice("Profil risiko berhasil disimpan.");
  }catch(err){setError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setBusy(false);}
 }

 return <AppShell>
  <section className="page-heading-block"><p className="eyebrow">INVESTOR ONBOARDING</p><h1>Profil <span>risiko</span></h1><p>Jawaban ini membantu mendokumentasikan preferensi dan pemahaman risiko Anda.</p></section>
  {loading?<div className="loading-panel"><span className="loading-spinner"/>Memuat profil...</div>:<form className="transaction-form risk-profile-form" onSubmit={submit}>
   <label className="form-field"><span>Toleransi risiko</span><select value={riskTolerance} onChange={e=>setRiskTolerance(e.target.value)}><option value="conservative">Konservatif</option><option value="moderate">Moderat</option><option value="aggressive">Agresif</option></select></label>
   <label className="form-field"><span>Pengalaman investasi</span><select value={investmentExperience} onChange={e=>setInvestmentExperience(e.target.value)}><option value="beginner">Pemula</option><option value="intermediate">Menengah</option><option value="experienced">Berpengalaman</option></select></label>
   <label className="form-field"><span>Jangka waktu investasi</span><select value={investmentHorizon} onChange={e=>setInvestmentHorizon(e.target.value)}><option value="under_1_year">Kurang dari 1 tahun</option><option value="1_to_3_years">1 sampai 3 tahun</option><option value="over_3_years">Lebih dari 3 tahun</option></select></label>
   <label className="risk-ack"><input type="checkbox" checked={acknowledged} onChange={e=>setAcknowledged(e.target.checked)}/><span>Saya memahami bahwa investasi memiliki risiko kehilangan sebagian atau seluruh modal. Nilai investasi dapat naik maupun turun.</span></label>
   {error&&<p className="form-error" role="alert">{error}</p>}
   {notice&&<p className="form-success" role="status">{notice}</p>}
   <button className="auth-submit" disabled={busy||!acknowledged}>{busy?"Menyimpan...":"Simpan profil risiko"}</button>
  </form>}
  <Link className="outline-link risk-back-link" href="/investasi">Kembali ke investasi</Link>
  <p className="bottom-disclaimer">Profil risiko merupakan dokumentasi preferensi, bukan rekomendasi atau jaminan kesesuaian suatu produk.</p>
 </AppShell>;
}
