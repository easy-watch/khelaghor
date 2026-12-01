"use client";

import Link from "next/link";
import { useDict } from "@/components/i18n/locale-provider";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Lock, UserCheck, Cookie, Mail, ChevronLeft, EyeOff } from "lucide-react";

export function PrivacyPolicyContent() {
  const dict = useDict();
  const p = dict.privacyPolicy;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center justify-between border-b border-border pb-3 gap-2">
        <Link
          href="/"
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 font-medium transition-colors"
        >
          <ChevronLeft className="size-4" />
          <span>{dict.common.back}</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Badge variant="outline" className="border-emerald-300 text-emerald-800 bg-emerald-50 text-[11px] rounded-full px-2.5 py-0.5">
            {p.badge}
          </Badge>
        </div>
      </div>

      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-6 text-emerald-600 shrink-0" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {p.title}
          </h1>
        </div>
        <p className="text-xs text-muted-foreground">
          {p.lastUpdatedLabel} {p.lastUpdatedDate}
        </p>
      </div>

      {/* Introduction */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardContent className="pt-6 space-y-3 text-sm text-foreground/90 leading-relaxed">
          <p>{p.intro}</p>
        </CardContent>
      </Card>

      {/* Section 1: Google OAuth */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Lock className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">{p.s1Title}</CardTitle>
          </div>
          <CardDescription className="text-xs">{p.s1Desc}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <p>{p.s1Intro}</p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-muted-foreground">
            <li>
              <strong>{p.s1Bullet1Label}</strong> {p.s1Bullet1Text}
            </li>
            <li>
              <strong>{p.s1Bullet2Label}</strong> {p.s1Bullet2Text}
            </li>
            <li>
              <strong>{p.s1Bullet3Label}</strong> {p.s1Bullet3Text}
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Section 2: Phone Privacy & Cryptographic Hashing */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <EyeOff className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">{p.s2Title}</CardTitle>
          </div>
          <CardDescription className="text-xs">{p.s2Desc}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <p>{p.s2Intro}</p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-muted-foreground">
            <li>{p.s2Bullet1}</li>
            <li>{p.s2Bullet2}</li>
            <li>{p.s2Bullet3}</li>
          </ul>
        </CardContent>
      </Card>

      {/* Section 3: Under-18 Minor Protection */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <UserCheck className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">{p.s3Title}</CardTitle>
          </div>
          <CardDescription className="text-xs">{p.s3Desc}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <p>{p.s3Intro}</p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-muted-foreground">
            <li>{p.s3Bullet1}</li>
            <li>{p.s3Bullet2}</li>
            <li>{p.s3Bullet3}</li>
          </ul>
        </CardContent>
      </Card>

      {/* Section 4: Cookies & Session */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Cookie className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">{p.s4Title}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <p className="text-xs text-muted-foreground">{p.s4Body}</p>
        </CardContent>
      </Card>

      {/* Section 5: Contact & Inquiries */}
      <Card className="border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/20 rounded-2xl shadow-xs">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <Mail className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">{p.s5Title}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <p className="text-xs text-muted-foreground">{p.s5Body}</p>
          <div className="pt-1">
            <a
              href="mailto:gamingalon123@gmail.com"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              <Mail className="size-3.5" />
              <span>gamingalon123@gmail.com</span>
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Footer Navigation */}
      <div className="pt-4 text-center">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center text-xs font-medium text-emerald-600 hover:underline"
        >
          ← {dict.common.back}
        </Link>
      </div>
    </div>
  );
}
