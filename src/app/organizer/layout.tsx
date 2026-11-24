import React from "react";
import { WebViewBanner } from "@/components/webview-banner";

export default function OrganizerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <WebViewBanner />
      <main className="container mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
