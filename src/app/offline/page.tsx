import React from "react";
import type { Metadata } from "next";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";
import { OfflineFallbackContent } from "./offline-content";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  return {
    title: `${dict.offline.offlineFallbackTitle} | ${dict.app.name}`,
    robots: { index: false, follow: false },
  };
}

export default function OfflineFallbackPage() {
  return <OfflineFallbackContent />;
}
