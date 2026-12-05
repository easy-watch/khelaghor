"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, RefreshCw } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";
import {
  getPullToRefreshProgress,
  isVerticalPullDownGesture,
  PULL_TO_REFRESH_THRESHOLD,
  shouldTriggerPullToRefresh,
} from "@/lib/ui/pull-to-refresh";

const NON_REFRESHABLE_TARGETS =
  "input, textarea, select, button, a, [role='button'], [contenteditable='true'], [data-disable-pull-to-refresh]";

function canStartPullToRefresh(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || target.closest(NON_REFRESHABLE_TARGETS)) {
    return false;
  }

  let element: Element | null = target;
  while (element && element !== document.documentElement) {
    if (element instanceof HTMLElement) {
      const { overflowY } = window.getComputedStyle(element);
      if (
        (overflowY === "auto" || overflowY === "scroll") &&
        element.scrollHeight > element.clientHeight
      ) {
        return false;
      }
    }
    element = element.parentElement;
  }

  return true;
}

export function PullToRefresh() {
  const dict = useDict();
  const router = useRouter();
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, startRefresh] = useTransition();
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const triggered = useRef(false);

  useEffect(() => {
    const handleTouchStart = (event: TouchEvent) => {
      if (
        event.touches.length !== 1 ||
        window.scrollY > 0 ||
        !canStartPullToRefresh(event.target)
      ) {
        startPoint.current = null;
        return;
      }
      const touch = event.touches[0];
      startPoint.current = { x: touch.clientX, y: touch.clientY };
      triggered.current = false;
    };

    const handleTouchMove = (event: TouchEvent) => {
      const origin = startPoint.current;
      if (!origin || event.touches.length !== 1 || triggered.current) return;

      const touch = event.touches[0];
      const deltaX = touch.clientX - origin.x;
      const deltaY = touch.clientY - origin.y;
      if (!isVerticalPullDownGesture(deltaX, deltaY, window.scrollY)) {
        startPoint.current = null;
        setPullDistance(0);
        return;
      }

      if (event.cancelable) event.preventDefault();
      setPullDistance(Math.min(deltaY, PULL_TO_REFRESH_THRESHOLD));

      if (shouldTriggerPullToRefresh(deltaY)) {
        triggered.current = true;
        startPoint.current = null;
        startRefresh(() => router.refresh());
      }
    };

    const resetGesture = () => {
      startPoint.current = null;
      setPullDistance(0);
    };

    document.addEventListener("touchstart", handleTouchStart, {
      capture: true,
      passive: true,
    });
    document.addEventListener("touchmove", handleTouchMove, {
      capture: true,
      passive: false,
    });
    document.addEventListener("touchend", resetGesture, { capture: true });
    document.addEventListener("touchcancel", resetGesture, { capture: true });

    return () => {
      document.removeEventListener("touchstart", handleTouchStart, true);
      document.removeEventListener("touchmove", handleTouchMove, true);
      document.removeEventListener("touchend", resetGesture, true);
      document.removeEventListener("touchcancel", resetGesture, true);
    };
  }, [router]);

  if (!pullDistance && !isRefreshing) return null;

  const progress = getPullToRefreshProgress(pullDistance);
  return (
    <div
      role={isRefreshing ? "status" : undefined}
      aria-live={isRefreshing ? "polite" : undefined}
      aria-hidden={!isRefreshing}
      className="pointer-events-none fixed left-1/2 top-14 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-100 bg-white/95 px-3 py-2 text-xs font-semibold text-emerald-800 shadow-md backdrop-blur transition-opacity dark:border-emerald-900 dark:bg-slate-900/95 dark:text-emerald-200"
      style={{
        opacity: isRefreshing ? 1 : progress,
        transform: `translate(-50%, ${isRefreshing ? "0px" : `${Math.min(pullDistance, PULL_TO_REFRESH_THRESHOLD)}px`})`,
      }}
    >
      {isRefreshing ? (
        <>
          <RefreshCw className="size-4 animate-spin" />
          <span>{dict.common.loading}</span>
        </>
      ) : (
        <ArrowDown className="size-4" />
      )}
    </div>
  );
}
