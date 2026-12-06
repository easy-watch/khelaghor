"use client";

import { useState } from "react";
import { useDict } from "@/components/i18n/locale-provider";

export function RequestAccessButton() {
  const dict = useDict();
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
        {dict.requestAccess.sentMessage}
      </p>
    );
  }

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={handleRequest}
        disabled={status === "loading"}
        className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-5 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/60"
      >
        {status === "loading" ? dict.requestAccess.sending : dict.requestAccess.buttonLabel}
      </button>
      {status === "error" && (
        <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
          {dict.requestAccess.errorMessage}
        </p>
      )}
    </div>
  );
}
