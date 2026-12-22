"use client";

import Link from "next/link";
import { useEffect,useState,type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ProfitTicker } from "@/components/ProfitTicker";
import { formatIDR,formatDate } from "@/lib/format";

interface Product {
  id:string;code:string;name:string;assetClass:string;description:string;
  riskLevel:string;termDays:number|null;minimumAmount:string;targetAmount:string|null;
  riskDisclosure:string;latestNav:string|null;latestValuationDate:string|null;
}
interface DemoProduct {
  id:string;code:string;name:string;assetClass:string;description:string;
  riskLevel:string;termDays:number;minimumAmount:string;indicativePrice:string;dataLabel:string;
}
interface DemoValuation {
  productId:string;valuationDate:string;pricePerUnit:string;changePercent:string;dataLabel:string;
}
interface DemoInvestor {
  id:string;displayName:string;activityLabel:string;productName:string;
  exampleAmount:string;exampleProfit:string|null;occurredAt:string;dataLabel:string;
}
interface DemoPayload {
  label:string;disclaimer:string;products:DemoProduct[];
  valuations:DemoValuation[];investors:DemoInvestor[];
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
 const [demo,setDemo]=useState<DemoPayload|null>(null);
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

 useEffect(()=>{
  let active=true;
  Promise.all([
    fetch("/api/investments/products",{cache:"no-store"}),
    fetch("/api/investments/demo",{cache:"no-store"}),
    fetch("/api/investments/portfolio",{cache:"no-store"})
  ]).then(async([actualResponse,demoResponse,portfolioResponse])=>{
    if(!actualResponse.ok||!demoResponse.ok) throw new Error("Katalog investasi belum dapat dimuat.");
    const [actual,demoPayload]=await Promise.all([actualResponse.json(),demoResponse.json()]);
    let portfolioPayload:Portfolio|null=null;
    let guest=portfolioResponse.status===401;
    if(portfolioResponse.ok){
      const response=await portfolioResponse.json();
      portfolioPayload=response.portfolio as Portfolio;
    }
    if(active){
      setProducts(actual.products as Product[]);
      setDemo(demoPayload as DemoPayload);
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
  try{
    const response=await fetch("/api/investments/subscriptions",{
      method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",
      body:JSON.stringify({
        productId:product.id,amount,
        productRiskAcknowledged:riskAcknowledged,
        idempotencyKey:globalThis.crypto.randomUUID()
      })
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.error??"Permintaan investasi gagal.");
    setSubmitMessage("Permintaan tercatat dan menunggu pemeriksaan. Dana belum dipindahkan.");
    setActiveProductId("");
  }catch(err){setSubmitError(err instanceof Error?err.message:"Terjadi kesalahan.");}
  finally{setSubmitting(false);}
 }

 return <AppShell>
  <section className="page-heading-block">
   <p className="eyebrow">INVESTMENT MARKETPLACE</p>
   <h1>Peluang <span>investasi</span></h1>
   <p>Produk aktual, portofolio, dan contoh visual dipisahkan.</p>
  </section>

  <ProfitTicker />

  <div className="investment-actions">
   <Link href="/profil-risiko" className="action-link">Profil risiko <span>→</span></Link>
   <Link href="/dana" className="action-link">Deposit / penarikan <span>→</span></Link>
  </div>

  <section className="content-section">
   <div className="section-heading"><div><p className="eyebrow">INVESTOR PORTFOLIO</p><h2>Portofolio Anda</h2></div><span className="chart-tag">DATA AKUN</span></div>
   {portfolioGuest?<div className="activity-card empty-activity">
      <strong>Masuk untuk melihat portofolio</strong>
      <p>Investasi dan valuasi hanya ditampilkan untuk akun yang bersangkutan.</p>
      <Link href="/masuk" className="outline-link">Masuk</Link>
    </div>
    :portfolioError?<div className="inline-error" role="alert">{portfolioError}</div>
    :portfolio?<>
      <div className="portfolio-summary-card">
       <div><span>Modal posisi aktif</span><strong>{formatIDR(portfolio.investedAmount)}</strong></div>
       <div><span>Nilai valuasi terakhir</span><strong>{portfolio.currentValue===null?"Menunggu valuasi":formatIDR(portfolio.currentValue)}</strong></div>
       <div><span>Perubahan belum terealisasi</span><strong className={portfolio.unrealizedProfit===null?"":Number(portfolio.unrealizedProfit)>=0?"positive-value":"negative-value"}>{portfolio.unrealizedProfit===null?"Menunggu valuasi":(Number(portfolio.unrealizedProfit)>0?"+":"")+formatIDR(portfolio.unrealizedProfit)}</strong></div>
       {portfolio.unvaluedPositions>0&&<p>{portfolio.unvaluedPositions} posisi belum memiliki valuasi yang disetujui.</p>}
      </div>
      {portfolio.holdings.length>0?<div className="activity-card portfolio-holdings">
       {portfolio.holdings.map(holding=><div className="activity-row" key={holding.subscriptionId}>
        <div className="activity-icon">◈</div>
        <div className="activity-description"><strong>{holding.productName}</strong><span>{statusLabel[holding.status]??holding.status}</span></div>
        <strong className="activity-amount">{formatIDR(holding.investedAmount)}</strong>
       </div>)}
      </div>:<div className="activity-card empty-activity"><strong>Belum ada posisi investasi aktif</strong><p>Posisi akan muncul setelah subscription, pendanaan, dan aktivasi selesai diverifikasi.</p></div>}
    </>:<div className="loading-panel"><span className="loading-spinner"/>Memuat portofolio...</div>}
  </section>

  <section className="content-section">
   <div className="section-heading"><div><p className="eyebrow">KATALOG AKTUAL</p><h2>Produk tersedia</h2></div><span className="chart-tag">TERVERIFIKASI</span></div>
   {loading?<div className="loading-panel"><span className="loading-spinner"/>Memuat katalog...</div>
    :error?<div className="inline-error" role="alert">{error}</div>
    :products.length===0?<div className="activity-card empty-activity">
      <span className="empty-activity-icon">◈</span>
      <strong>Belum ada produk aktual</strong>
      <p>Produk akan ditampilkan setelah informasi, dokumen risiko, biaya, valuasi, dan persetujuan publikasinya tersedia.</p>
     </div>
    :products.map(product=><article className="investment-product-card" key={product.id}>
      <div className="product-card-head"><div><p className="eyebrow">{product.assetClass}</p><h3>{product.name}</h3></div><span className="risk-pill">Risiko {riskLabel[product.riskLevel]??product.riskLevel}</span></div>
      <p>{product.description}</p>
      <div className="product-metrics"><div><span>Minimal investasi</span><strong>{formatIDR(product.minimumAmount)}</strong></div><div><span>Valuasi terakhir</span><strong>{product.latestNav??"Belum tersedia"}</strong></div></div>
      <small>{product.riskDisclosure}</small>
      <button className="text-button subscription-open" onClick={()=>openSubscription(product)}>Ajukan investasi</button>
      {activeProductId===product.id&&<form className="transaction-form subscription-form" onSubmit={event=>submitSubscription(event,product)}>
        <label className="form-field"><span>Nominal pengajuan (IDR)</span><input type="number" inputMode="numeric" min={product.minimumAmount} max="1000000000000" step="1" required value={amount} onChange={event=>setAmount(event.target.value)}/></label>
        <label className="risk-ack"><input type="checkbox" checked={riskAcknowledged} onChange={event=>setRiskAcknowledged(event.target.checked)}/><span>Saya telah membaca dan memahami informasi risiko produk di atas.</span></label>
        {submitError&&<p className="form-error" role="alert">{submitError}</p>}
        <button className="auth-submit" disabled={submitting||!riskAcknowledged}>{submitting?"Mengirim...":"Kirim permintaan"}</button>
      </form>}
     </article>)}
   {submitMessage&&<p className="form-success" role="status">{submitMessage}</p>}
  </section>

  <section className="content-section demo-investments-section">
   <div className="section-heading"><div><p className="eyebrow">UI PREVIEW</p><h2>Contoh produk & valuasi</h2></div><span className="demo-tag">CONTOH DEMO</span></div>
   <div className="demo-disclaimer">{demo?.disclaimer??"Seluruh angka dan aktivitas investor adalah data contoh fiktif."}</div>
   {demo?.products.map(product=>{
     const history=demo.valuations.filter(v=>v.productId===product.id).sort((a,b)=>a.valuationDate.localeCompare(b.valuationDate));
     const latest=history[history.length-1];
     return <article className="investment-product-card demo-product-card" key={product.id}>
       <div className="product-card-head"><div><p className="eyebrow">{product.assetClass}</p><h3>{product.name}</h3></div><span className="demo-tag">CONTOH</span></div>
       <p>{product.description}</p>
       <div className="product-metrics"><div><span>Harga indikatif / unit</span><strong>{formatIDR(product.indicativePrice)}</strong></div><div><span>Perubahan contoh</span><strong className={Number(latest?.changePercent??0)>=0?"positive-value":"negative-value"}>{Number(latest?.changePercent??0)>0?"+":""}{latest?.changePercent??"0.0000"}%</strong></div></div>
       <div className="product-foot"><span>Risiko {riskLabel[product.riskLevel]} · {product.termDays} hari</span><span>Min. {formatIDR(product.minimumAmount)}</span></div>
       <div className="demo-history">{history.map(value=><span key={value.valuationDate}>{formatDate(value.valuationDate)} · {formatIDR(value.pricePerUnit)} · {value.dataLabel}</span>)}</div>
     </article>;
   })}
  </section>

  <section className="content-section">
   <div className="section-heading"><div><p className="eyebrow">SOCIAL PROOF PREVIEW</p><h2>Aktivitas investor contoh</h2></div><span className="demo-tag">FIKTIF</span></div>
   <div className="activity-card">
    {demo?.investors.map(investor=><div className="activity-row demo-investor-row" key={investor.id}>
      <div className="activity-icon">◎</div>
      <div className="activity-description"><strong>{investor.displayName}</strong><span>{investor.activityLabel} · {investor.productName}</span><span>{formatDate(investor.occurredAt)} · {investor.dataLabel}</span></div>
      <div className="demo-investor-amount"><strong>{formatIDR(investor.exampleAmount)}</strong><span className={Number(investor.exampleProfit??0)>=0?"positive-value":"negative-value"}>{Number(investor.exampleProfit??0)>0?"+":""}{formatIDR(investor.exampleProfit??"0")}</span></div>
    </div>)}
   </div>
  </section>
  <p className="bottom-disclaimer">Data CONTOH DEMO tidak menggambarkan investor, permintaan, valuasi, kinerja, atau hasil investasi nyata. Produk demo tidak dapat dibeli atau disubscribe.</p>
 </AppShell>;
}
