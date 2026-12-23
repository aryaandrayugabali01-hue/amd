import type { AppProps } from "next/app";
import Head from "next/head";
import "@/styles/theme.css";
import "@/styles/globals.css";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <div className="mobile-viewport">
      <Head>
        <meta name="theme-color" content="#050a18" />
        <meta name="application-name" content="TUGAS UJIAN" />
        <meta name="description" content="Tugas ujian sekolah: aplikasi investasi AMD Quantum." />
      </Head>
      <Component {...pageProps} />
    </div>
  );
}
