import type { AppProps } from "next/app";
import Head from "next/head";
import { MobileViewport } from "@/components/layout/MobileViewport";
import "@/styles/theme.css";
import "@/styles/globals.css";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <MobileViewport>
      <Head>
        <meta name="theme-color" content="#050a18" />
        <meta name="application-name" content="AMD Quantum" />
      </Head>
      <Component {...pageProps} />
    </MobileViewport>
  );
}
