"use client";

import Link from "next/link";
import { useEffect,useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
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

const riskLabel:Record<string,string>={low:"Rendah",moderate:"Sedang",high:"Tinggi"};

export function InvestmentsScreen(){
 const [products,setProducts]=useState<Product[]>([]);
 const [demo,setDemo]=useState<DemoPayload|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");

 useEffect(()=>{
  let active=true;
  Promise.all([
    fetch("/api/investments/products",{cache:"no-store"}),
    fetch("/api/investments/demo",{cache:"no-store"})
  ]).then(async([actualResponse,demoResponse])=>{
    if(!actualResponse.ok||!demoResponse.ok) throw new Error("Katalog investasi belum dapat dimuat.");
    const [actual,demoPayload]=await Promise.all([actualResponse.json(),demoResponse.json()]);
    if(active){setProducts(actual.products as Product[]);setDemo(demoPayload as DemoPayload);}
  }).catch((err)=>{if(active)setError(err instanceof Error?err.message:"Terjadi kesalahan.");})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[]);

 return <AppShell>
  <section className="page-heading-block">
   <p className="eyebrow">INVESTMENT MARKETPLACE</p>
   <h1>Peluang <span>investasi</span></h1>
   <p>Produk aktual dan contoh visual ditampilkan terpisah.</p>
  </section>

  <div className="investment-actions">
   <Link href="/profil-risiko" className="action-link">Profil risiko <span>→</span></Link>
   <Link href="/dana" className="action-link">Deposit / penarikan <span>→</span></Link>
  </div>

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
      <div className="product-card-head"><div><p className="eyebrow">{product.assetClass}</p><h3>{product.name}</h3></div><span className="risk-pill">{riskLabel[product.riskLevel]??product.riskLevel}</span></div>
      <p>{product.description}</p>
      <div className="product-metrics"><div><span>Minimal investasi</span><strong>{formatIDR(product.minimumAmount)}</strong></div><div><span>Valuasi terakhir</span><strong>{product.latestNav??"Belum tersedia"}</strong></div></div>
      <small>{product.riskDisclosure}</small>
     </article>)}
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
  <p className="bottom-disclaimer">Data contoh tidak menggambarkan investor, permintaan, valuasi, kinerja, atau hasil investasi nyata. Produk demo tidak dapat dibeli atau disubscribe.</p>
 </AppShell>;
}
