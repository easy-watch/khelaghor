import type { Metadata } from "next";
import Link from "next/link";
import { bn } from "@/lib/i18n/bn";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FileText, Trophy, Scale, ShieldAlert, Mail, ChevronLeft, CheckCircle } from "lucide-react";

export const metadata: Metadata = {
  title: `ব্যবহারের শর্তাবলী (Terms of Service) | ${bn.app.name}`,
  description: "খেলাঘর (Khelaghor) ব্যবহারের শর্তাবলী, আয়োজকদের দায়িত্ব এবং খেলোয়াড়দের আচরণবিধি।",
  robots: {
    index: true,
    follow: true,
  },
};

export default function TermsOfServicePage() {
  const lastUpdated = "২৪ নভেম্বর ২০২৬ (November 24, 2026)";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center justify-between border-b border-border pb-3">
        <Link
          href="/"
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 font-medium transition-colors"
        >
          <ChevronLeft className="size-4" />
          <span>{bn.common.back}</span>
        </Link>
        <Badge variant="outline" className="border-emerald-300 text-emerald-800 bg-emerald-50 text-[11px] rounded-full px-2.5 py-0.5">
          {bn.common.terms}
        </Badge>
      </div>

      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <FileText className="size-6 text-emerald-600 shrink-0" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            ব্যবহারের শর্তাবলী (Terms of Service)
          </h1>
        </div>
        <p className="text-xs text-muted-foreground">
          সর্বশেষ হালনাগাদ (Last Updated): {lastUpdated}
        </p>
      </div>

      {/* Introduction */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardContent className="pt-6 space-y-3 text-sm text-foreground/90 leading-relaxed">
          <p>
            খেলাঘর (<strong>Khelaghor</strong>) প্ল্যাটফর্ম ব্যবহারের মাধ্যমে আপনি এই শর্তাবলীতে সম্মতি জানাচ্ছেন। খেলাঘর একটি ডিজিটাল প্ল্যাটফর্ম যা বাংলাদেশের তৃণমূল ও অপেশাদার ক্রিকেট টুর্নামেন্টের ফলাফল পরিচালনা ও সামাজিক স্বীকৃতি সহজতর করতে নিবেদিত।
          </p>
          <p className="text-xs text-muted-foreground italic">
            By accessing or using Khelaghor, you agree to these Terms of Service. These terms outline the responsibilities of tournament organizers, team captains, and players.
          </p>
        </CardContent>
      </Card>

      {/* Section 1: Organizer Responsibilities */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ১. আয়োজকদের দায়িত্ব ও সততা (Organizer Responsibilities)
            </CardTitle>
          </div>
          <CardDescription className="text-xs">
            টুর্নামেন্ট পরিচালনা ও সঠিক তথ্য পরিবেশন
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-muted-foreground">
            <li>
              <strong>সঠিক তথ্য এন্ট্রি:</strong> আয়োজকগণ মাঠে সংঘটিত ম্যাচের রান, উইকেট ও ওভারের সঠিক এবং নিরপেক্ষ ফলাফল লিপিবদ্ধ করবেন।
            </li>
            <li>
              <strong>অনৈতিক ফলাফল পরিবর্তন নিষিদ্ধ:</strong> পরবর্তী রাউন্ড শুরু হয়ে যাওয়ার পর অসদুপায়ে বিজয়ী পরিবর্তন করা কঠোরভাবে নিষিদ্ধ এবং প্রযুক্তিগতভাবে তা ব্লক করা হয়।
            </li>
            <li>
              <strong>ম্যাচের মাঠ ও নিরাপত্তা:</strong> খেলাঘর কেবল একটি ডিজিটাল সফটওয়্যার প্ল্যাটফর্ম। মাঠের ভৌত নিরাপত্তা, টুর্নামেন্ট ফি লেনদেন বা স্থানীয় সংঘাতের দায়িত্ব সম্পূর্ণ স্থানীয় কমিটির।
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Section 2: Captain Squad Submissions */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <CheckCircle className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ২. অধিনায়ক স্কোয়াড এন্ট্রি (Captain Squad Link Rules)
            </CardTitle>
          </div>
          <CardDescription className="text-xs">
            জিরো-লগইন স্কোয়াড জমার নিয়মাবলী
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-muted-foreground">
            <li>
              দলের অধিনায়কগণ হোয়াটসঅ্যাপে প্রাপ্ত প্রাইভেট লিঙ্কের মাধ্যমে দলের খেলোয়াড়দের নাম জমা দিতে পারবেন।
            </li>
            <li>
              একবার স্কোয়াড লক হয়ে গেলে বা দলের প্রথম ম্যাচ শুরু হয়ে গেলে স্কোয়াড পরিবর্তনযোগ্য নয়।
            </li>
            <li>
              অন্য দলের খেলোয়াড় নকল করে তালিকাভুক্ত করা বা ভুয়া নাম দিয়ে বিভ্রান্তি সৃষ্টি করা যাবে না।
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Section 3: Intellectual Property & Viral Cards */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Scale className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ৩. ডিজিটাল কার্ড ও সামাজিক মাধ্যমের ব্যবহার
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <p className="text-xs text-muted-foreground">
            খেলাঘর থেকে তৈরি কৃত বাংলা ম্যাচ কার্ড ও চ্যাম্পিয়ন কার্ড খেলোয়াড়দের প্রশংসা ও স্থানীয় ক্রিকেটের প্রচারের জন্য বিনামূল্যে শেয়ার করার জন্য উন্মুক্ত। কার্ডে খেলাঘরের লোগো মুছে ফেলা বা বাণিজ্যিকভাবে বিকৃত করা যাবে না।
          </p>
        </CardContent>
      </Card>

      {/* Section 4: Limitation of Liability */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ৪. প্ল্যাটফর্মের সীমাবদ্ধতা (Limitation of Liability)
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <p className="text-xs text-muted-foreground">
            খেলাঘর &quot;যেমন আছে&quot; (as is) ভিত্তিতে সরবরাহ করা হয়। ইন্টারনেট সংযোগের ব্যাঘাত, মোবাইল নেটওয়ার্কের ধীরগতি বা স্থানীয় মাঠের কোনো বিরোধের ক্ষেত্রে খেলাঘর কর্তৃপক্ষ দায়ী থাকবে না।
          </p>
        </CardContent>
      </Card>

      {/* Section 5: Contact */}
      <Card className="border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/20 rounded-2xl shadow-xs">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <Mail className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ৫. যোগাযোগ (Contact Us)
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <p className="text-xs text-muted-foreground">
            ব্যবহারের শর্তাবলী বা টুর্নামেন্ট সম্পর্কিত যে কোনো তথ্যের জন্য যোগাযোগ করুন:
          </p>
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
          ← {bn.common.back}
        </Link>
      </div>
    </div>
  );
}
