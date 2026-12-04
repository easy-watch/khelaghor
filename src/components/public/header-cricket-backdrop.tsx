"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { getCricketHeaderForPath } from "@/lib/cricket-headers";

export function HeaderCricketBackdrop() {
  const pathname = usePathname() || "/";
  const imageUrl = getCricketHeaderForPath(pathname);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35 transition-opacity duration-500"
        style={{ backgroundImage: `url('${imageUrl}')` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-950/90 via-emerald-900/75 to-slate-900/90"
      />
    </>
  );
}
