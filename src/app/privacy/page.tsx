import type { Metadata } from "next";
import Link from "next/link";
import { bn } from "@/lib/i18n/bn";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Lock, UserCheck, Cookie, Mail, ChevronLeft, EyeOff } from "lucide-react";

export const metadata: Metadata = {
  title: `গোপনীয়তা নীতি (Privacy Policy) | ${bn.app.name}`,
  description: "খেলাঘর (Khelaghor) প্ল্যাটফর্মের ডেটা নিরাপত্তা, Google OAuth ও খেলোয়াড়দের গোপনীয়তা নীতি।",
  robots: {
    index: true,
    follow: true,
  },
};

export default function PrivacyPolicyPage() {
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
          নীতিমালা
        </Badge>
      </div>

      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-6 text-emerald-600 shrink-0" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            গোপনীয়তা নীতি (Privacy Policy)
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
            খেলাঘর (<strong>Khelaghor</strong>, &quot;আমরা&quot; বা &quot;আমাদের&quot;) বাংলাদেশের তৃণমূল ক্রিকেট টুর্নামেন্ট ও খেলোয়াড়দের ডিজিটাল স্বীকৃতির মঞ্চ। আমরা ব্যবহারকারী, আয়োজক ও খেলোয়াড়দের ব্যক্তিগত গোপনীয়তা ও তথ্যের নিরাপত্তাকে সর্বোচ্চ অগ্রাধিকার দিই। এই গোপনীয়তা নীতিমালায় আমরা স্পষ্ট করেছি কীভাবে আমরা আপনার তথ্য সংগ্রহ, ব্যবহার ও সুরক্ষিত রাখি।
          </p>
          <p className="text-xs text-muted-foreground italic">
            This Privacy Policy explains how Khelaghor collects, uses, and safeguards information when you use our platform, including through Google OAuth, Captain Squad links, and public match views.
          </p>
        </CardContent>
      </Card>

      {/* Section 1: Google OAuth */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Lock className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ১. Google OAuth ও অ্যাকাউন্ট ডেটা (Google Authentication)
            </CardTitle>
          </div>
          <CardDescription className="text-xs">
            আয়োজকদের পরিচয় নিশ্চিতকরণ সংক্রান্ত নীতিমালা
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <p>
            খেলাঘর প্ল্যাটফর্মে টুর্নামেন্ট তৈরি ও পরিচালনা করার জন্য আয়োজকগণ <strong>Google Sign-In</strong> ব্যবহার করেন।
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-muted-foreground">
            <li>
              <strong>সংগৃহীত তথ্য (Collected Data):</strong> আপনার Google অ্যাকাউন্টের নাম (Name), ইমেইল ঠিকানা (Email), এবং প্রোফাইল ছবি (Avatar URL)।
            </li>
            <li>
              <strong>ব্যবহারের উদ্দেশ্য (Purpose):</strong> কেবলমাত্র আয়োজকের টুর্নামেন্ট ও ম্যাচ পরিচালনার বৈধতা যাচাইকরণ এবং অ্যাকাউন্টে নিরাপদ লগইনের উদ্দেশ্যে এই তথ্য ব্যবহৃত হয়।
            </li>
            <li>
              <strong>তথ্য সুরক্ষা (Data Protection):</strong> আমরা কোনো বাণিজ্যিক তৃতীয় পক্ষের কাছে আপনার Google ডেটা বিক্রি বা বিনিময় করি না এবং অপ্রয়োজনীয় কোনো Google পারমিশন (Scopes) চাই না।
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Section 2: Phone Privacy & Cryptographic Hashing */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <EyeOff className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ২. ফোন নম্বরের ক্রিপ্টোগ্রাফিক সুরক্ষা (Phone Number Security)
            </CardTitle>
          </div>
          <CardDescription className="text-xs">
            কাঁচা ফোন নম্বর ডাটাবেজে সংরক্ষণ বা জনসমক্ষে প্রকাশ করা হয় না
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <p>
            অধিনায়ক বা আয়োজকদের দেওয়া ফোন নম্বর কখনো সাধারণ টেক্সট (Plain Text) আকারে সংরক্ষণ বা পাবলিক এপিআইতে পাঠানো হয় না:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-muted-foreground">
            <li>
              ফোন নম্বরগুলোকে সার্ভার-সাইড সিক্রেট কি (Server Secret) সহ <strong>HMAC-SHA256</strong> ক্রিপ্টোগ্রাফিক অ্যালগরিদমে হ্যাশ করে রাখা হয়।
            </li>
            <li>
              পাবলিক স্কোরকার্ড, শেয়ার কার্ড বা টুর্নামেন্ট হাবে কখনো কোনো ফোন নম্বর প্রদর্শিত হয় না।
            </li>
            <li>
              স্প্যাম ও ক্ষতিকর স্ক্র্যাপিং রোধে নির্দিষ্ট রেট-লিমিট (Rate Limiting) বলবৎ রয়েছে।
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Section 3: Under-18 Minor Protection */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <UserCheck className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ৩. অনূর্ধ্ব-১৮ (Under-18) কিশোরদের ছবি ও তথ্য সুরক্ষা
            </CardTitle>
          </div>
          <CardDescription className="text-xs">
            শিশু ও কিশোর খেলোয়াড়দের জন্য বিশেষ প্রাইভেসি ফিল্টার
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <p>
            তৃণমূল ক্রিকেটে বিপুল সংখ্যক তরুণ খেলোয়াড় অংশগ্রহণ করে। তাদের সুরক্ষার্থে আমাদের বিশেষ নিরাপত্তা বিধান রয়েছে:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-muted-foreground">
            <li>
              অনূর্ধ্ব-১৮ চিহ্নিত (<code>isMinor: true</code>) খেলোয়াড়দের ব্যক্তিগত ছবি জনসমক্ষে গোপন রাখা হয় (<code>hidePhotoPublicly: true</code>)।
            </li>
            <li>
              পাবলিক স্কোরকার্ড ও শেয়ার কার্ডে তাদের ছবির পরিবর্তে স্টাইলাইজড শিল্ড ভেক্টর ব্যাজ প্রদর্শিত হয়।
            </li>
            <li>
              আমরা খেলোয়াড়দের বিস্তারিত বাসার ঠিকানা সংগ্রহ করি না (কেবলমাত্র এলাকা/উপজেলা/জেলা নেওয়া হতে পারে)।
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Section 4: Cookies & Session */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Cookie className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ৪. কুকি ও সেশন ডেটা (Cookies & Session)
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <p className="text-xs text-muted-foreground">
            খেলাঘর শুধুমাত্র লগইন সেশন চালু রাখতে প্রয়োজনীয় এনক্রিপ্টেড এইচটিটিপি কুকি (HTTP-only session cookies) ব্যবহার করে। আমরা কোনো তৃতীয় পক্ষ বিজ্ঞাপনদাতা ট্র্যাকিং কুকি ব্যবহার করি না। সাধারণ দর্শক ও অধিনায়কদের জন্য কোনো কুকি বা লগইন প্রয়োজন হয় না।
          </p>
        </CardContent>
      </Card>

      {/* Section 5: Contact & Inquiries */}
      <Card className="border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/20 rounded-2xl shadow-xs">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <Mail className="size-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              ৫. যোগাযোগ ও তথ্য সংশোধন (Contact Information)
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <p className="text-xs text-muted-foreground">
            এই গোপনীয়তা নীতি সংক্রান্ত কোনো প্রশ্ন, অভিযোগ বা আপনার ডেটা প্রত্যাহারের অনুরোধ জানাতে সরাসরি আমাদের সাথে যোগাযোগ করুন:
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
