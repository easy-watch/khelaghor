"use client";

import React from "react";
import { useDict } from "@/components/i18n/locale-provider";

export function TournamentsDirectoryHeading() {
  const dict = useDict();
  return (
    <div className="space-y-1.5">
      <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
        {dict.tournamentsDirectory.pageTitle}
      </h1>
      <p className="text-sm text-slate-600">
        {dict.tournamentsDirectory.sectionSubtitle}
      </p>
    </div>
  );
}
