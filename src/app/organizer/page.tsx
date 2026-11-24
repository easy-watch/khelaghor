import React, { Suspense } from "react";
import { auth, signIn, signOut } from "@/auth";
import { bn } from "@/lib/i18n/bn";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, LogIn, LogOut, Trophy } from "lucide-react";

async function OrganizerAuthSection() {
  const session = await auth();

  if (session?.user) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            {session.user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={session.user.image}
                alt={session.user.name || "User Avatar"}
                className="h-12 w-12 rounded-full border border-slate-300 object-cover dark:border-slate-700"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <ShieldCheck className="h-6 w-6" />
              </div>
            )}
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                {session.user.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {session.user.email}
              </p>
              <Badge variant="outline" className="mt-1 text-xs">
                আইডি: {session.user.id}
              </Badge>
            </div>
          </div>
        </div>

        <form
          action={async () => {
            "use server";
            await signOut();
          }}
        >
          <Button variant="outline" type="submit" className="w-full gap-2 text-rose-600 hover:text-rose-700">
            <LogOut className="h-4 w-4" />
            {bn.auth.signOut}
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        টুর্নামেন্ট তৈরি, দল অনুমোদন ও ফলাফল লিপিবদ্ধ করতে Google অ্যাকাউন্টে প্রবেশ করুন।
      </p>

      <form
        action={async () => {
          "use server";
          await signIn("google");
        }}
      >
        <Button type="submit" className="w-full gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
          <LogIn className="h-4 w-4" />
          {bn.auth.signInWithGoogle}
        </Button>
      </form>
    </div>
  );
}

export default function OrganizerPage() {
  return (
    <div className="mx-auto max-w-xl py-6">
      <Card className="border-emerald-200/60 shadow-md dark:border-emerald-900/60">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            <Trophy className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {bn.auth.organizerPanel}
          </CardTitle>
          <CardDescription>
            {bn.app.tagline}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <Suspense fallback={<div className="text-center py-4 text-sm text-slate-500">{bn.common.loading}</div>}>
            <OrganizerAuthSection />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
