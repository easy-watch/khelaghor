import type { Metadata, Viewport } from "next";
import { Hind_Siliguri } from "next/font/google";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-hind-siliguri",
});

export const viewport: Viewport = {
  themeColor: "#16a34a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: {
    default: "Khelaghor (খেলাঘর) — Grassroots Cricket Tournament Platform",
    template: "%s | Khelaghor",
  },
  description:
    "Khelaghor (খেলাঘর) is a grassroots cricket tournament management platform for creating knockout and group-stage fixtures, calculating ICC-accurate NRR points tables, and managing live scores.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
  },
  verification: {
    google: "googleca28fa3f12ab6abe",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" className={`${hindSiliguri.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
