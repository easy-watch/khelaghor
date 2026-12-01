import type { Metadata } from "next";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";
import { TermsOfServiceContent } from "./terms-content";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  return {
    title: `${dict.termsOfService.title} | ${dict.app.name}`,
    description: `${dict.app.name} — ${dict.termsOfService.s1Desc}`,
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default function TermsOfServicePage() {
  return <TermsOfServiceContent />;
}
