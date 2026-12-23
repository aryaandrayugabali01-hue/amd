"use client";

import { useEffect,useRef,useState,type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { GoogleAuthLink } from "@/components/GoogleAuthLink";
import { formatDate,formatIDR } from "@/lib/format";

type Direction = "deposit" | "withdrawal";

interface WithdrawalRequest {
  id:string;
  amount:string;
  status:string;
  createdAt:string;
  destinationBank?:string;
  destinationAccountName?:string;
  destinationAccountNumber?:string;
  settlementReference?:string|null;
}
interface DepositInvoice {
  id:string;
  amount:string;
  status:string;
  createdAt:string;
  expiresAt:string|null;
  paidAt:string|null;
  sandbox:boolean|null;
}
interface PendingQrPayment {
  id:string;
  amount:string;
  total:string;
  status:"pending";
  expiresAt:string|null;
  qrImage:string;
}
const withdrawalStatusLabel:Record<string,string>={
  pending_review:"Menunggu pemeriksaan",
  approved:"Disetujui admin",
  rejected:"Ditolak",
  settled:"Transfer selesai"
};
const depositStatusLabel:Record<string,string>={
  creating:"Menunggu pembuatan invoice",
  pending:"Menunggu pembayaran",
  paid:"Pembayaran diterima",
  failed:"Gagal",
  expired:"Kedaluwarsa",
  cancelled:"Dibatalkan"
};
const depositSuggestions=[100000,500000,1000000];

export function CashMovementScreen({
  initialDirection="deposit"
}:{
  initialDirection?:Direction
}={}){
  const direction=initialDirection;
  const isDeposit=direction==="deposit";
  const idempotencyKeysRef=useRef<Map<string,string>>(new Map());

  function getIdempotencyKey(signature:string):string {
    let key=idempotencyKeysRef.current.get(signature);
    if(!key){
      key=globalThis.crypto.randomUUID();
      idempotencyKeysRef.current.set(signature,key);
    }
    return key;
  }
  const [amount,setAmount]=useState("");
  const [destinationBank,setDestinationBank]=useState("");
  const [destinationAccountName,setDestinationAccountName]=useState("");
  const [destinationAccountNumber,setDestinationAccountNumber]=useState("");
  const [referenceNote,setReferenceNote]=useState("");
  const [requests,setRequests]=useState<WithdrawalRequest[]>([]);
  const [deposits,setDeposits]=useState<DepositInvoice[]>([]);
  const [availableBalance,setAvailableBalance]=useState("0");
  const [gatewayReady,setGatewayReady]=useState(false);
  const [pendingPayment,setPendingPayment]=useState<PendingQrPayment|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [guest,setGuest]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  async function load(){
    setLoading(true);
    setError("");
    try{
      const [withdrawalResponse,depositResponse]=await Promise.all([
        fetch("/api/cash-movements",{cache:"no-store"}),
        fetch("/api/payments/deposit",{cache:"no-store"})
      ]);
      if(withdrawalResponse.status===401||depositResponse.status===401){
        setGuest(true);
        return;
      }
      if(!withdrawalResponse.ok)throw new Error("Riwayat penarikan tidak dapat dimuat.");
      const withdrawalPayload=await withdrawalResponse.json();
      setRequests((withdrawalPayload.requests??[]) as WithdrawalRequest[]);

      if(depositResponse.ok){
        const depositPayload=await depositResponse.json();
        setDeposits((depositPayload.payments??[]) as DepositInvoice[]);
        setAvailableBalance(String(depositPayload.availableBalance??"0"));
        setGatewayReady(depositPayload.gatewayReady===true);
        setPendingPayment((depositPayload.pendingPayment??null) as PendingQrPayment|null);
      }else{
        setGatewayReady(false);
      }
    }catch(err){
      setError(err instanceof Error?err.message:"Terjadi kesalahan saat memuat data.");
    }finally{
      setLoading(false);
    }
  }

  useEffect(()=>{void load();},[]);

  useEffect(()=>{
    if(!isDeposit||!pendingPayment)return;
    let active=true;
    const interval=window.setInterval(async()=>{
      try{
        const response=await fetch("/api/payments/deposit",{cache:"no-store"});
        if(!response.ok)return;
        const payload=await response.json();
        const current=(payload.pendingPayment??null) as PendingQrPayment|null;
        const history=(payload.payments??[]) as DepositInvoice[];
        if(current?.id===pendingPayment.id){
          if(active)setPendingPayment(current);
          return;
        }
        const completed=history.find(item=>item.id===pendingPayment.id);
        if(active){
          setPendingPayment(null);
          setDeposits(history);
          setAvailableBalance(String(payload.availableBalance??"0"));
          setNotice(completed?.status==="paid"
            ?"Pembayaran diterima. Saldo wallet telah diperbarui."
            :"Tagihan QRIS telah kedaluwarsa atau ditutup. Silakan buat tagihan baru.");
        }
      }catch{
        // The displayed QR remains available while the status check is retried.
      }
    },5000);
    return()=>{
      active=false;
      window.clearInterval(interval);
    };
  },[isDeposit,pendingPayment?.id]);

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try{
      if(!/^\d{1,13}$/.test(amount)||BigInt(amount)<=0n){
        throw new Error("Masukkan nominal dalam Rupiah dengan angka bulat.");
      }
      const normalizedAmount=BigInt(amount).toString();
      const depositSignature=JSON.stringify(["deposit",normalizedAmount]);
      const withdrawalSignature=JSON.stringify(["withdrawal",normalizedAmount,destinationBank.trim(),destinationAccountName.trim(),destinationAccountNumber.trim(),referenceNote.trim()]);

      if(!isDeposit){
        const duplicateWithdrawal=requests.find(item=>
          ["pending_review","approved"].includes(item.status)
          &&item.amount===normalizedAmount
          &&(item.destinationBank??"").trim().toLowerCase()===destinationBank.trim().toLowerCase()
          &&(item.destinationAccountName??"").trim().toLowerCase()===destinationAccountName.trim().toLowerCase()
          &&(item.destinationAccountNumber??"").trim()===destinationAccountNumber.trim()
        );
        if(duplicateWithdrawal){
          throw new Error("Permintaan penarikan dengan nominal dan rekening yang sama masih menunggu proses.");
        }
      }

      if(isDeposit){
        if(!gatewayReady)throw new Error("Gateway Dipayuk belum dikonfigurasi.");
        const response=await fetch("/api/payments/deposit",{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          credentials:"same-origin",
          body:JSON.stringify({
            amount:normalizedAmount,
            idempotencyKey:getIdempotencyKey(depositSignature)
          })
        });
        const payload=await response.json().catch(()=>({}));
        if(!response.ok){
          if(response.status<500)idempotencyKeysRef.current.delete(depositSignature);
          throw new Error(payload.error??"Tagihan QRIS belum dapat dibuat.");
        }
        if(payload.status==="paid"){
          idempotencyKeysRef.current.delete(depositSignature);
          setNotice("Pembayaran sudah dikonfirmasi dan tercatat pada saldo wallet.");
          await load();
          return;
        }
        let qrImage="";
        try{
          const candidate=new URL(typeof payload.qrImage==="string"?payload.qrImage:"");
          if(candidate.protocol==="https:"&&["www.dipayuk.com","dipayuk.com"].includes(candidate.hostname.toLowerCase())){
            qrImage=candidate.toString();
          }
        }catch{
          qrImage="";
        }
        if(payload.status==="pending"&&qrImage&&typeof payload.paymentIntentId==="string"){
          setPendingPayment({
            id:payload.paymentIntentId,
            amount:String(payload.amount??amount),
            total:String(payload.total??payload.amount??amount),
            status:"pending",
            expiresAt:typeof payload.expiresAt==="string"?payload.expiresAt:null,
            qrImage
          });
          idempotencyKeysRef.current.delete(depositSignature);
          return;
        }
        throw new Error("Kode QRIS belum tersedia untuk tagihan ini. Coba buat tagihan baru.");
      }

      const response=await fetch("/api/cash-movements",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        credentials:"same-origin",
        body:JSON.stringify({
          direction:"withdrawal",
          amount:normalizedAmount,
          destinationBank,
          destinationAccountName,
          destinationAccountNumber,
          referenceNote,
          idempotencyKey:getIdempotencyKey(withdrawalSignature)
        })
      });
      const payload=await response.json().catch(()=>({}));
      if(!response.ok){
        if(response.status<500)idempotencyKeysRef.current.delete(withdrawalSignature);
        throw new Error(payload.error??"Permintaan penarikan gagal disimpan.");
      }
      idempotencyKeysRef.current.delete(withdrawalSignature);
      setAmount("");
      setReferenceNote("");
      setNotice(payload.message??"Permintaan penarikan berhasil dicatat.");
      await load();
    }catch(err){
      setError(err instanceof Error?err.message:"Transaksi belum dapat diproses.");
    }finally{
      setBusy(false);
    }
  }

  const heading=isDeposit
    ?{eyebrow:"PAYMENT CENTER",title:"Deposit",accent:"Saldo",description:"Buat tagihan QRIS melalui Dipayuk dan selesaikan pembayaran pada halaman gateway."}
    :{eyebrow:"FUNDS MANAGEMENT",title:"Penarikan",accent:"Dana",description:"Ajukan penarikan ke rekening tujuan. Admin akan memeriksa permintaan dan memperbarui statusnya."};

  return <AppShell minimal={isDeposit&&pendingPayment!==null}>
    {isDeposit&&pendingPayment?(
      <section className="cash-qr-screen" aria-label="Pembayaran QRIS">
        <div className="cash-qr-total">
          <span>Total yang harus dibayar</span>
          <strong>{formatIDR(pendingPayment.total||pendingPayment.amount)}</strong>
        </div>
        <img
          className="cash-qr-image"
          src={pendingPayment.qrImage}
          alt="Kode QRIS pembayaran"
          referrerPolicy="no-referrer"
          draggable={false}
        />
      </section>
    ):<>
    <section className="cash-page-heading">
      <div>
        <p className="eyebrow">{heading.eyebrow}</p>
        <h1>{heading.title} <span>{heading.accent}</span></h1>
        <p>{heading.description}</p>
      </div>
      <span className="cash-secure-label"><span/> AMD QUANTUM</span>
    </section>

    {guest?(
      <section className="cash-login-card">
        <div className="cash-login-icon">↗</div>
        <h2>Masuk untuk melanjutkan</h2>
        <p>Riwayat transaksi dan permintaan dana hanya tersedia untuk akun yang sudah terautentikasi.</p>
        <GoogleAuthLink className="cash-primary-button" />
      </section>
    ):<>
      <section className="cash-summary-card">
        <div className="cash-summary-top">
          <span>{isDeposit?"SALDO TERSEDIA":"SALDO WALLET"}</span>
          <span className="cash-live-pill">DATA SERVER</span>
        </div>
        <strong>{loading?"Memuat saldo...":formatIDR(availableBalance)}</strong>
        <p>{isDeposit?"Saldo diperbarui setelah Dipayuk mengirim callback pembayaran yang terverifikasi.":"Saldo diambil dari ledger wallet. Permintaan penarikan akan ditinjau Admin."}</p>
      </section>

      <section className="cash-form-card">
        <div className="cash-card-heading">
          <div>
            <p className="eyebrow">{isDeposit?"DIPAYUK · QRIS":"WITHDRAWAL REQUEST"}</p>
            <h2>{isDeposit?"Buat deposit":"Ajukan penarikan"}</h2>
          </div>
          <span className="cash-provider-mark">{isDeposit?"QRIS":"BANK"}</span>
        </div>

        {isDeposit?(
          <div className={gatewayReady?"cash-gateway-status ready":"cash-gateway-status pending"}>
            <span className="cash-gateway-indicator"/>
            <div>
              <strong>{gatewayReady?"Dipayuk siap menerima pembayaran":"Gateway menunggu konfigurasi"}</strong>
              <p>{gatewayReady?"Invoice dibuat melalui Dipayuk. Pembayaran dikreditkan setelah callback valid diverifikasi.":"Pengelola perlu menyelesaikan konfigurasi DIPAYUK_API_KEY pada environment server."}</p>
            </div>
          </div>
        ):(
          <div className="cash-process-note">
            <strong>Proses penarikan</strong>
            <p>Permintaan masuk ke antrean pemeriksaan Admin. Status “Disetujui” belum berarti transfer selesai; referensi transfer dicatat saat pembayaran benar-benar dikirim.</p>
          </div>
        )}

        <form className="cash-transaction-form" onSubmit={submit}>
          <label className="cash-field">
            <span>{isDeposit?"Jumlah deposit (IDR)":"Jumlah penarikan (IDR)"}</span>
            <div className="cash-amount-input">
              <span>Rp</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="1000000000000"
                step="1"
                required
                value={amount}
                onChange={event=>setAmount(event.target.value)}
                placeholder="0"
                aria-label="Nominal dalam Rupiah"
              />
            </div>
          </label>

          {isDeposit?(
            <>
              <div className="cash-amount-presets" aria-label="Pilihan nominal deposit">
                {depositSuggestions.map(value=>(
                  <button
                    key={value}
                    type="button"
                    className={amount===String(value)?"selected":""}
                    onClick={()=>setAmount(String(value))}
                  >
                    {formatIDR(value)}
                  </button>
                ))}
              </div>
              <div className="cash-checkout-detail">
                <div><span>Metode pembayaran</span><strong>QRIS · Dipayuk</strong></div>
                <div><span>Mata uang</span><strong>IDR · Rupiah</strong></div>
                <div><span>Konfirmasi saldo</span><strong>Callback terverifikasi</strong></div>
              </div>
            </>
          ):(
            <>
              <div className="cash-withdrawal-fields">
                <label className="cash-field">
                  <span>Bank / e-wallet tujuan</span>
                  <input required maxLength={80} value={destinationBank} onChange={event=>setDestinationBank(event.target.value)} placeholder="Contoh: BCA, Mandiri, DANA"/>
                </label>
                <label className="cash-field">
                  <span>Nama pemilik rekening</span>
                  <input required maxLength={120} value={destinationAccountName} onChange={event=>setDestinationAccountName(event.target.value)} placeholder="Nama sesuai rekening"/>
                </label>
                <label className="cash-field">
                  <span>Nomor rekening / akun</span>
                  <input required maxLength={80} value={destinationAccountNumber} onChange={event=>setDestinationAccountNumber(event.target.value)} placeholder="Masukkan nomor tujuan"/>
                </label>
                <label className="cash-field">
                  <span>Catatan untuk Admin <small>Opsional</small></span>
                  <input maxLength={255} value={referenceNote} onChange={event=>setReferenceNote(event.target.value)} placeholder="Catatan tambahan"/>
                </label>
              </div>
              <button
                type="button"
                className="cash-use-balance"
                disabled={loading||BigInt(availableBalance||"0")<=0n}
                onClick={()=>setAmount(availableBalance)}
              >
                Gunakan saldo tersedia
              </button>
            </>
          )}

          {error&&<p className="cash-form-error" role="alert">{error}</p>}
          {notice&&<p className="cash-form-success" role="status">{notice}</p>}

          <button
            type="submit"
            className="cash-submit-button"
            disabled={busy||loading||(isDeposit&&!gatewayReady)}
          >
            {busy?"Memproses...":isDeposit?"Lanjutkan ke Pembayaran QRIS":"Kirim Permintaan Penarikan"}
            <span aria-hidden="true">→</span>
          </button>
        </form>

        <p className="cash-security-footnote">
          {isDeposit
            ?"Kunci idempotensi mencegah tagihan ganda. Saldo hanya dikreditkan oleh callback Dipayuk yang lolos verifikasi."
            :"Data rekening digunakan untuk memproses permintaan ini. Simpan nomor rekening tujuan dengan benar."}
        </p>
      </section>

      {isDeposit?(
        <section className="cash-history-section">
          <div className="cash-history-heading">
            <div><p className="eyebrow">PAYMENT ACTIVITY</p><h2>Riwayat deposit</h2></div>
            <button type="button" onClick={()=>void load()} disabled={loading}>Perbarui</button>
          </div>
          <div className="cash-history-card">
            {loading?<div className="cash-empty-state">Memuat riwayat deposit...</div>
              :deposits.length?deposits.map(item=>(
                <div className="cash-history-row" key={item.id}>
                  <span className="cash-history-icon deposit">↓</span>
                  <div className="cash-history-main">
                    <strong>{formatIDR(item.amount)}</strong>
                    <span>{formatDate(item.createdAt)}</span>
                    {item.expiresAt&&item.status==="pending"&&<small>Batas pembayaran: {formatDate(item.expiresAt)}</small>}
                  </div>
                  <span className={item.sandbox?"cash-status sandbox":"cash-status "+item.status}>
                    {item.sandbox?"SANDBOX":depositStatusLabel[item.status]??item.status}
                  </span>
                </div>
              ))
              :<div className="cash-empty-state"><strong>Belum ada deposit</strong><span>Invoice pembayaran akan tercatat di bagian ini.</span></div>}
          </div>
        </section>
      ):(
        <section className="cash-history-section">
          <div className="cash-history-heading">
            <div><p className="eyebrow">WITHDRAWAL ACTIVITY</p><h2>Riwayat penarikan</h2></div>
            <button type="button" onClick={()=>void load()} disabled={loading}>Perbarui</button>
          </div>
          <div className="cash-history-card">
            {loading?<div className="cash-empty-state">Memuat riwayat penarikan...</div>
              :requests.length?requests.map(item=>(
                <div className="cash-history-row" key={item.id}>
                  <span className="cash-history-icon withdrawal">↑</span>
                  <div className="cash-history-main">
                    <strong>{formatIDR(item.amount)}</strong>
                    <span>{formatDate(item.createdAt)} · {item.destinationBank??"Rekening tujuan"}</span>
                    {item.settlementReference&&<small>Referensi transfer: {item.settlementReference}</small>}
                  </div>
                  <span className={"cash-status "+item.status}>{withdrawalStatusLabel[item.status]??item.status}</span>
                </div>
              ))
              :<div className="cash-empty-state"><strong>Belum ada permintaan penarikan</strong><span>Permintaan yang Anda kirim akan muncul di sini.</span></div>}
          </div>
        </section>
      )}
    </>}

    <p className="cash-bottom-note">
      {isDeposit
        ?"Pembayaran dilakukan di halaman checkout Dipayuk. Pastikan nominal dan status invoice sesuai sebelum menyelesaikan pembayaran."
        :"Penarikan diproses melalui pemeriksaan Admin. Tidak ada biaya deposit verifikasi untuk membuka penarikan."}
    </p>
    </>}
  </AppShell>;
}
