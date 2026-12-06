"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { organizerSignOutAction } from "@/app/organizer/actions";
import {
  ChevronDown,
  LogOut,
  PlusCircle,
  ShieldCheck,
  Trophy,
  User,
} from "lucide-react";

export interface OrganizerProfileUser {
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

interface OrganizerProfileMenuProps {
  user: OrganizerProfileUser;
  isFounder?: boolean;
}

function getInitials(name?: string | null, fallback = "আ"): string {
  const trimmed = name?.trim();
  if (!trimmed) return fallback;
  return trimmed.charAt(0).toUpperCase();
}

function getFirstName(name: string | null | undefined, fallback: string): string {
  const trimmed = name?.trim();
  if (!trimmed) return fallback;
  return trimmed.split(/\s+/)[0] || trimmed;
}

/**
 * Accessible organizer profile dropdown menu with Escape & outside-click dismissal,
 * quick organizer navigation links, and server-action sign-out.
 */
export function OrganizerProfileMenu({ user, isFounder = false }: OrganizerProfileMenuProps) {
  const dict = useDict();
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const displayName = user.name?.trim() || dict.organizerHeader.organizerBadge;
  const firstName = getFirstName(user.name, dict.organizerHeader.organizerBadge);
  const initials = getInitials(user.name, locale === "en" ? "O" : "আ");

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={dict.organizerHeader.profileMenuLabel}
        className="min-h-[44px] inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-1.5 pr-2.5 sm:pr-3 py-1 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.image}
            alt={displayName}
            className="h-7 w-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold shrink-0">
            {initials}
          </span>
        )}
        <span className="hidden sm:inline-block max-w-[110px] truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
          {firstName}
        </span>
        <ChevronDown
          className={`size-3.5 text-slate-500 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm z-50 overflow-hidden"
        >
          {/* Header Block */}
          <div className="px-3.5 py-3 border-b border-slate-100 dark:border-slate-800 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {displayName}
              </p>
              <span className="shrink-0 inline-flex items-center rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                {dict.organizerHeader.organizerBadge}
              </span>
            </div>
            {user.email && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            )}
          </div>

          {/* Navigation Links */}
          <div className="p-1.5 space-y-0.5">
            <Link
              href="/profile"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <User className="size-4 text-emerald-600 shrink-0" />
              <span className="truncate">{dict.organizerHeader.profile}</span>
            </Link>
            {isFounder && (
              <Link
                href="/profile?tab=provider"
                role="menuitem"
                onClick={() => setIsOpen(false)}
                className="min-h-[44px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
                <span className="truncate">{dict.organizerHeader.provider}</span>
              </Link>
            )}
            <Link
              href="/organizer"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Trophy className="size-4 text-emerald-600 shrink-0" />
              <span className="truncate">{dict.organizerHeader.myTournaments}</span>
            </Link>
            <Link
              href="/organizer/tournaments/new"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <PlusCircle className="size-4 text-emerald-600 shrink-0" />
              <span className="truncate">{dict.organizerHeader.newTournament}</span>
            </Link>
          </div>

          {/* Sign Out Action */}
          <div className="p-1.5 border-t border-slate-100 dark:border-slate-800">
            <form action={organizerSignOutAction}>
              <button
                type="submit"
                role="menuitem"
                className="w-full min-h-[44px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <LogOut className="size-4 shrink-0" />
                <span>{dict.auth.signOut}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
