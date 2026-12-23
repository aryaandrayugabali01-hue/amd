import type { AppProps } from "next/app";
import Head from "next/head";
import { Providers } from "@/store/Providers";
import "@/styles/theme.css";
import "@/styles/globals.css";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <Providers>
      <div className="mobile-viewport">
        <Head>
          <meta name="theme-color" content="#050a18" />
          <meta name="application-name" content="AMD Quantum" />
        </Head>
        <Component {...pageProps} />
      </div>
    </Providers>
  );
}
