import React, { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Hind_Siliguri } from "next/font/google";
import { bn } from "@/lib/i18n/bn";
import { getServerLocale } from "@/lib/i18n/server";
import { LocaleProvider } from "@/components/i18n/locale-provider";
import { CapacitorBridge } from "@/components/capacitor-bridge";
import { PublicTopHeader } from "@/components/public/public-top-header";
import { PullToRefresh } from "@/components/pull-to-refresh";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-hind-siliguri",
});

function getMetadataBase(): URL {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (appUrl) {
    const normalized = appUrl.startsWith("http") ? appUrl : `https://${appUrl}`;
    return new URL(normalized);
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const normalized = vercelUrl.startsWith("http")
      ? vercelUrl
      : `https://${vercelUrl}`;
    return new URL(normalized);
  }
  return new URL("https://khelaghor-zeta.vercel.app");
}

export const viewport: Viewport = {
  themeColor: "#16a34a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: {
    default: `${bn.app.name} (Khelaghor) — ${bn.app.tagline}`,
    template: `%s | ${bn.app.name}`,
  },
  description: bn.app.description,
  openGraph: {
    type: "website",
    locale: "bn_BD",
    siteName: bn.app.name,
    title: `${bn.app.name} — ${bn.app.tagline}`,
    description: bn.app.description,
    images: [
      {
        url: "/og-fallback.webp",
        width: 1200,
        height: 630,
        alt: bn.app.name,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${bn.app.name} — ${bn.app.tagline}`,
    description: bn.app.description,
    images: ["/og-fallback.webp"],
  },
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
  },
  verification: {
    google: "googleca28fa3f12ab6abe",
  },
};

async function LocaleWrapper({ children }: { children: React.ReactNode }) {
  const locale = await getServerLocale();
  return (
    <LocaleProvider initialLocale={locale}>
      <PublicTopHeader />
      <PullToRefresh />
      {children}
    </LocaleProvider>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" className={`${hindSiliguri.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans bg-background text-foreground">
        <Suspense
          fallback={
            <LocaleProvider>
              <PublicTopHeader />
              <PullToRefresh />
              {children}
            </LocaleProvider>
          }
        >
          <LocaleWrapper>{children}</LocaleWrapper>
          <CapacitorBridge />
        </Suspense>
      </body>
    </html>
  );
}
