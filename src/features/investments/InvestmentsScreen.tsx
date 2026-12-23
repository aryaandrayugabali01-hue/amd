"use client";

import Link from "next/link";
import { useEffect,useRef,useState,type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { GoogleAuthLink } from "@/components/GoogleAuthLink";
import { ProfitTicker } from "@/components/ProfitTicker";
import { formatIDR,formatDate } from "@/lib/format";

interface Product {
  id:string;code:string;name:string;assetClass:string;description:string;
  riskLevel:string;termDays:number|null;minimumAmount:string;targetAmount:string|null;
  riskDisclosure:string;latestNav:string|null;latestValuationDate:string|null;
}
interface PortfolioHolding {
  subscriptionId:string;productId:string;productName:string;status:string;
  investedAmount:string;units:string|null;entryNav:string|null;latestNav:string|null;
  currentValue:string|null;valuationDate:string|null;activatedAt:string|null;
}
interface Portfolio {
  currency:string;investedAmount:string;currentValue:string|null;unrealizedProfit:string|null;
  unvaluedPositions:number;holdings:PortfolioHolding[];
}
const riskLabel:Record<string,string>={low:"Rendah",moderate:"Sedang",high:"Tinggi"};
const statusLabel:Record<string,string>={
  pending_review:"Menunggu pemeriksaan",awaiting_funding:"Menunggu pendanaan",
  active:"Aktif",rejected:"Ditolak",cancelled:"Dibatalkan",redeemed:"Dicairkan"
};

export function InvestmentsScreen(){
 const [products,setProducts]=useState<Product[]>([]);
 const [upcomingProducts,setUpcomingProducts]=useState<Product[]>([]);
 const [portfolio,setPortfolio]=useState<Portfolio|null>(null);
 const [portfolioGuest,setPortfolioGuest]=useState(false);
 const [portfolioError,setPortfolioError]=useState("");
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [activeProductId,setActiveProductId]=useState("");
 const [amount,setAmount]=useState("");
 const [riskAcknowledged,setRiskAcknowledged]=useState(false);
 const [submitting,setSubmitting]=useState(false);
 const [submitMessage,setSubmitMessage]=useState("");
 const [submitError,setSubmitError]=useState("");
 const [pendingSubscriptions,setPendingSubscriptions]=useState<Array<{productId:string;amount:string}>>([]);
 const subscriptionRequestKeysRef=useRef<Map<string,string>>(new Map());

 useEffect(()=>{
  let active=true;
  Promise.all([
    fetch("/api/investments/products",{cache:"no-store"}),
    fetch("/api/investments/portfolio",{cache:"no-store"})
  ]).then(async([actualResponse,portfolioResponse])=>{
    if(!actualResponse.ok) throw new Error("Katalog produk belum dapat dimuat.");
    const actual=await actualResponse.json();
    let portfolioPayload:Portfolio|null=null;
    const guest=portfolioResponse.status===401;
    if(portfolioResponse.ok){
      const response=await portfolioResponse.json();
      portfolioPayload=response.portfolio as Portfolio;
    }
    if(active){
      setProducts((actual.products??[]) as Product[]);
      setUpcomingProducts((actual.upcomingProducts??[]) as Product[]);
      setPortfolio(portfolioPayload);
      setPortfolioGuest(guest);
      if(!guest&&!portfolioResponse.ok)setPortfolioError("Portofolio aktual belum dapat dimuat.");
    }
  }).catch((err)=>{if(active)setError(err instanceof Error?err.message:"Terjadi kesalahan.");})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[]);

 function openSubscription(product:Product){
  setActiveProductId(product.id);
  setAmount(product.minimumAmount);
  setRiskAcknowledged(false);
  setSubmitMessage("");
  setSubmitError("");
 }

 async function submitSubscription(event:FormEvent<HTMLFormElement>,product:Product){
  event.preventDefault();
  setSubmitting(true);setSubmitError("");setSubmitMessage("");
  let requestSignature="";
  let requestKey="";
  try{
    if(portfolioGuest)throw new Error("Masuk kembali untuk memeriksa portofolio akun.");
    if(portfolioError)throw new Error("Portofolio belum dapat diverifikasi. Muat ulang halaman sebelum mengajukan investasi.");
    const normalizedAmount=BigInt(amount).toString();
    const alreadyPendingInPortfolio=(portfolio?.holdings??[]).some(holding=>
      holding.productId===product.id
      &&holding.investedAmount===normalizedAmount
      &&["pending_review","awaiting_funding"].includes(holding.status)
    );
    const alreadyPendingInSession=pendingSubscriptions.some(item=>
      item.productId===product.id&&item.amount===normalizedAmount
    );
    if(alreadyPendingInPortfolio||alreadyPendingInSession){
      throw new Error("Pengajuan untuk produk dan nominal ini masih menunggu pemeriksaan atau pendanaan.");
    }
    requestSignature=JSON.stringify([product.id,normalizedAmount]);
    requestKey=subscriptionRequestKeysRef.current.get(requestSignature)??"";
    if(!requestKey){
      requestKey=globalThis.crypto.randomUUID();
      subscriptionRequestKeysRef.current.set(requestSignature,requestKey);
    }
    const response=await fetch("/api/investments/subscriptions",{
      method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",
      body:JSON.stringify({
        productId:product.id,amount:normalizedAmount,
        productRiskAcknowledged:riskAcknowledged,
        idempotencyKey:requestKey
      })
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok){
      if(response.status<500)subscriptionRequestKeysRef.current.delete(requestSignature);
      throw new Error(payload.error??"Permintaan investasi gagal.");
    }
    subscriptionRequestKeysRef.current.delete(requestSignature);
    setPendingSubscriptions(previous=>[...previous,{productId:product.id,amount:normalizedAmount}]);
    setSubmitMessage("Permintaan tercatat dan menunggu pemeriksaan. Dana belum dipindahkan.");
    setActiveProductId("");
  }catch(err){setSubmitError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setSubmitting(false);}
 }

 return <AppShell>
  <section className="dashboard-heading">
   <div>
    <p className="eyebrow">AMD QUANTUM · MEMBER AREA</p>
    <h1>Dashboard <span>Utama</span></h1>
    <p>Ringkasan saldo, portofolio, dan produk yang tersedia untuk akun Anda.</p>
   </div>
   <span className="chart-tag">DATA AKUN</span>
  </section>

  <ProfitTicker />

  <div className="dashboard-actions">
   <Link href="/deposit" className="dashboard-action dashboard-action-primary">
    <span className="dashboard-action-symbol" aria-hidden="true">＋</span>
    <span><strong>Deposit Saldo</strong><small>Isi saldo melalui QRIS</small></span>
   </Link>
   <Link href="/withdraw" className="dashboard-action dashboard-action-secondary">
    <span className="dashboard-action-symbol" aria-hidden="true">↗</span>
    <span><strong>Penarikan</strong><small>Ajukan penarikan dana</small></span>
   </Link>
  </div>

  <section className="content-section dashboard-section">
   <div className="section-heading">
    <div><p className="eyebrow">PORTOFOLIO INVESTOR</p><h2>Ringkasan Aset</h2></div>
    <span className="chart-tag">VALUASI SERVER</span>
   </div>
   {portfolioGuest?<div className="activity-card empty-activity">
      <strong>Masuk untuk melihat portofolio</strong>
      <p>Informasi investasi dan valuasi ditampilkan berdasarkan akun Anda.</p>
      <GoogleAuthLink className="outline-link" />
    </div>
    :portfolioError?<div className="inline-error" role="alert">{portfolioError}</div>
    :portfolio?<div className="portfolio-overview-card">
      <div className="portfolio-summary-card dashboard-portfolio-card">
       <div><span>Modal posisi aktif</span><strong>{formatIDR(portfolio.investedAmount)}</strong></div>
       <div><span>Nilai valuasi terakhir</span><strong>{portfolio.currentValue===null?"Menunggu valuasi":formatIDR(portfolio.currentValue)}</strong></div>
       <div><span>Perubahan belum terealisasi</span><strong className={portfolio.unrealizedProfit===null?"":Number(portfolio.unrealizedProfit)>=0?"positive-value":"negative-value"}>{portfolio.unrealizedProfit===null?"Menunggu valuasi":(Number(portfolio.unrealizedProfit)>0?"+":"")+formatIDR(portfolio.unrealizedProfit)}</strong></div>
       {portfolio.unvaluedPositions>0&&<p>{portfolio.unvaluedPositions} posisi belum memiliki valuasi yang disetujui.</p>}
      </div>
      {portfolio.holdings.length>0?<div className="portfolio-holdings">
       {portfolio.holdings.map(holding=><div className="activity-row" key={holding.subscriptionId}>
        <div className="activity-icon">◈</div>
        <div className="activity-description"><strong>{holding.productName}</strong><span>{statusLabel[holding.status]??holding.status}</span></div>
        <strong className="activity-amount">{formatIDR(holding.investedAmount)}</strong>
       </div>)}
      </div>:<div className="portfolio-empty-inline">
        <span className="portfolio-empty-icon" aria-hidden="true">◈</span>
        <div><strong>Belum ada posisi investasi aktif</strong><p>Posisi akan muncul setelah pengajuan, pendanaan, dan aktivasi selesai diverifikasi.</p></div>
      </div>}
    </div>:<div className="loading-panel"><span className="loading-spinner"/>Memuat portofolio...</div>}
  </section>

  <section className="content-section dashboard-section">
   <div className="section-heading">
    <div><p className="eyebrow">KATALOG TERSEDIA</p><h2>Produk Quantum</h2></div>
    <span className="chart-tag">KATALOG AKTUAL</span>
   </div>
   <p className="dashboard-section-intro">Pilih produk berdasarkan informasi, jangka waktu, valuasi, dan profil risikonya.</p>
   {loading?<div className="loading-panel"><span className="loading-spinner"/>Memuat produk...</div>
    :error?<div className="inline-error" role="alert">{error}</div>
    :products.length===0?<div className="activity-card empty-activity">
      <span className="empty-activity-icon">◈</span>
      <strong>Belum ada produk yang siap dibuka</strong>
      <p>Produk pra-peluncuran tersedia di bawah. Pengajuan baru dibuka setelah informasi dan dokumen resminya lengkap.</p>
     </div>
    :<div className="dashboard-product-grid">
     {products.map(product=><article className="dashboard-plan-card" key={product.id}>
      <div className="dashboard-plan-heading">
       <div><p className="eyebrow">{product.assetClass}</p><h3>{product.name}</h3></div>
       <span className="risk-pill">Risiko {riskLabel[product.riskLevel]??product.riskLevel}</span>
      </div>
      <p className="dashboard-plan-description">{product.description}</p>
      <div className="dashboard-plan-metrics">
       <div><span>Minimal investasi</span><strong>{formatIDR(product.minimumAmount)}</strong></div>
       <div><span>Jangka waktu</span><strong>{product.termDays===null?"Belum ditentukan":`${product.termDays} hari`}</strong></div>
       <div><span>Valuasi terakhir</span><strong>{product.latestNav??"Belum tersedia"}</strong></div>
      </div>
      <p className="dashboard-plan-risk">{product.riskDisclosure}</p>
      <button className="dashboard-plan-button" type="button" onClick={()=>openSubscription(product)}>Pilih Produk</button>
      {activeProductId===product.id&&<form className="transaction-form subscription-form" onSubmit={event=>submitSubscription(event,product)}>
        <label className="form-field"><span>Nominal pengajuan (IDR)</span><input type="number" inputMode="numeric" min={product.minimumAmount} max="1000000000000" step="1" required value={amount} onChange={event=>setAmount(event.target.value)}/></label>
        <label className="risk-ack"><input type="checkbox" checked={riskAcknowledged} onChange={event=>setRiskAcknowledged(event.target.checked)}/><span>Saya telah membaca dan memahami informasi risiko produk.</span></label>
        {submitError&&<p className="form-error" role="alert">{submitError}</p>}
        <button className="auth-submit" disabled={submitting||!riskAcknowledged}>{submitting?"Mengirim...":"Kirim Permintaan"}</button>
       </form>}
     </article>)}
    </div>}
   {upcomingProducts.length>0&&<section className="content-section dashboard-section prelaunch-section">
    <div className="section-heading">
     <div><p className="eyebrow">DALAM PERSIAPAN</p><h2>Segera Hadir</h2></div>
     <span className="chart-tag">PRA-PELUNCURAN</span>
    </div>
    <div className="dashboard-product-grid">
     {upcomingProducts.map(product=><article className="dashboard-plan-card prelaunch-plan-card" key={product.id}>
      <div className="dashboard-plan-heading">
       <div><p className="eyebrow">{product.assetClass}</p><h3>{product.name}</h3></div>
       <span className="chart-tag">SEGERA HADIR</span>
      </div>
      <p className="dashboard-plan-description">{product.description}</p>
      <p className="dashboard-plan-risk">{product.riskDisclosure}</p>
     </article>)}
    </div>
   </section>}
   {submitMessage&&<p className="form-success" role="status">{submitMessage}</p>}
  </section>
  <p className="bottom-disclaimer">Saldo berasal dari ledger wallet. Perubahan portofolio hanya ditampilkan berdasarkan valuasi yang tersedia; tidak ada imbal hasil harian yang dijanjikan.</p>
 </AppShell>;
}
