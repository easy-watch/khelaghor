"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bn } from "@/lib/i18n/bn";

export function RetryConnectionButton() {
  return (
    <Button
      type="button"
      onClick={() => window.location.reload()}
      className="min-h-[48px] w-full sm:w-auto gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
    >
      <RefreshCw className="w-4 h-4" />
      {bn.offline.retryConnection}
    </Button>
  );
}
