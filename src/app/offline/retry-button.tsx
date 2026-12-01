"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDict } from "@/components/i18n/locale-provider";

export function RetryConnectionButton() {
  const dict = useDict();
  return (
    <Button
      type="button"
      onClick={() => window.location.reload()}
      className="min-h-[48px] w-full sm:w-auto gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
    >
      <RefreshCw className="w-4 h-4" />
      {dict.offline.retryConnection}
    </Button>
  );
}
