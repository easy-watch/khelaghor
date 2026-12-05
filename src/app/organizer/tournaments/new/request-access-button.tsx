"use client";

import { useState } from "react";

interface RequestAccessButtonProps {
  locale: "bn" | "en";
}

export function RequestAccessButton({ locale }: RequestAccessButtonProps) {
  const [status, setStatus] = useState<"idle" | "loading" | "sent" | "error">("idle");

  async function handleRequest() {
    setStatus("loading");
    try {
      const res = await fetch("/api/organizer/request-access", { method: "POST" });
      if (!res.ok) {
        setStatus("error");
        return;
      }
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
        {locale === "bn"
          ? "আপনার অনুরোধ ফাউন্ডারের কাছে পাঠানো হয়েছে। অনুমোদনের পর আপনি টুর্নামেন্ট তৈরি করতে পারবেন।"
          : "Your request has been sent to the founder. Once approved, you can create tournaments."}
      </p>
    );
  }

  return (
    <div className="mt-5">
      <button
        type="button"
        onClick={handleRequest}
        disabled={status === "loading"}
        className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-5 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/60"
      >
        {status === "loading"
          ? locale === "bn"
            ? "পাঠানো হচ্ছে..."
            : "Sending..."
          : locale === "bn"
            ? "অনুমতির জন্য অনুরোধ করুন"
            : "Request Access"}
      </button>
      {status === "error" && (
        <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
          {locale === "bn" ? "অনুরোধ পাঠানো যায়নি, আবার চেষ্টা করুন।" : "Failed to send request. Please try again."}
        </p>
      )}
    </div>
  );
}
