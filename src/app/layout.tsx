import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { I18nProvider } from "@/components/i18n-provider";
import { SiteHeader } from "@/components/site-header";
import { getDictionary } from "@/lib/i18n";
import { getLocale, getTheme } from "@/lib/i18n/server";
import { serverEnv } from "@/lib/env";
import { explorerContractUrl } from "@/lib/stellar/network";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = getDictionary(await getLocale());
  return {
    title: meta.title,
    description: meta.description,
    other: { "theme-color": "#0b0f14" },
  };
}

// Typed by hand instead of Next's generated `LayoutProps`, which only exists
// after a build and would make `tsc` fail in a fresh clone (CI runs on one).
export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  const isEs = locale === "es";
  const contractId = serverEnv.sorobanContractId();
  const dictionary = getDictionary(locale);

  return (
    <html
      lang={locale}
      data-theme={theme}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-bg text-fg">
        <I18nProvider locale={locale} dictionary={dictionary}>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-accent-fg"
          >
            {isEs ? "Saltar al contenido" : "Skip to content"}
          </a>
          <SiteHeader theme={theme} />
          <main
            id="main-content"
            className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12"
          >
            {children}
          </main>
          <footer className="border-t border-line/60 bg-surface/50 py-6 text-xs text-muted">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
              <span>Safexy · Non-custodial rental guarantees on Stellar (Soroban + USDC)</span>
              <div className="flex items-center gap-4">
                <Link
                  href="/docs"
                  className="font-semibold hover:text-fg hover:underline"
                >
                  API {isEs ? "para partners" : "for partners"} →
                </Link>
                {contractId && (
                  <a
                    href={explorerContractUrl(contractId)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono hover:text-fg hover:underline"
                  >
                    Contract {contractId.slice(0, 8)}…{contractId.slice(-4)} ↗
                  </a>
                )}
              </div>
            </div>
          </footer>
        </I18nProvider>
      </body>
    </html>
  );
}
