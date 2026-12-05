"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { AlertTriangle, Copy, Check, ExternalLink, X } from "lucide-react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import {
  detectEmbeddedWebView,
  getAndroidChromeIntentUrl,
  shouldShowWebViewBanner,
} from "@/lib/webview";

interface WebViewBannerProps {
  /** Optional server-detected user agent */
  initialUserAgent?: string;
  /** Force banner to be visible (useful for testing) */
  forceVisible?: boolean;
}

const emptySubscribe = () => () => {};

export function WebViewBanner({ initialUserAgent, forceVisible = false }: WebViewBannerProps) {
  const dict = useDict();
  const locale = useLocale();
  const [copied, setCopied] = useState<boolean>(false);
  const [dismissed, setDismissed] = useState<boolean>(false);

  const isNativePlatform = useSyncExternalStore(
    emptySubscribe,
    () => Capacitor.isNativePlatform(),
    () => false
  );

  // Read client-side userAgent and location safely without triggering useEffect cascade warnings
  const isWebViewDetected = useSyncExternalStore(
    emptySubscribe,
    () => detectEmbeddedWebView(window.navigator.userAgent).isWebView,
    () => detectEmbeddedWebView(initialUserAgent).isWebView
  );

  const detectedAppName = useSyncExternalStore(
    emptySubscribe,
    () => detectEmbeddedWebView(window.navigator.userAgent).appName,
    () => detectEmbeddedWebView(initialUserAgent).appName
  );

  const currentUrl = useSyncExternalStore(
    emptySubscribe,
    () => window.location.href,
    () => ""
  );

  const shouldShow = shouldShowWebViewBanner({
    isNativePlatform,
    isWebView: isWebViewDetected,
    forceVisible,
    dismissed,
  });

  if (!shouldShow) {
    return null;
  }

  const intentUrl = getAndroidChromeIntentUrl(currentUrl);

  const handleCopy = async () => {
    try {
      if (typeof window !== "undefined" && navigator?.clipboard) {
        await navigator.clipboard.writeText(currentUrl || window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // Fallback if clipboard API is blocked inside WebView
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <aside
      role="alert"
      aria-live="polite"
      className="relative z-50 border-b border-amber-500/40 bg-amber-50 p-3 text-amber-950 shadow-sm dark:bg-amber-950/80 dark:text-amber-100"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 rounded-full bg-amber-500/20 p-1 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              {detectedAppName
                ? locale === "en"
                  ? `In ${detectedAppName}: `
                  : `${detectedAppName}-এ `
                : ""}
              {dict.webview.bannerTitle}
            </p>
            <p className="text-xs text-amber-800/90 dark:text-amber-300/80">
              {dict.webview.bannerDescription}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 sm:pt-0">
          {/* Direct Android Chrome Intent Link */}
          <a
            href={intentUrl || currentUrl || "#"}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700 active:scale-95 dark:bg-amber-500 dark:text-black dark:hover:bg-amber-400"
          >
            <ExternalLink className="size-3.5" />
            <span>{dict.webview.openInChrome}</span>
          </a>

          {/* Copy Link Button */}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-300/80 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-amber-950 dark:text-amber-100 shadow-2xs transition hover:bg-amber-50/50 dark:hover:bg-slate-800 active:scale-95"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">{dict.webview.copied}</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                <span>{dict.webview.copyLink}</span>
              </>
            )}
          </button>

          {/* Dismiss button */}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label={dict.common.close}
            className="ml-auto min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-amber-800/70 hover:bg-amber-200/50 hover:text-amber-950 dark:text-amber-300/70 dark:hover:bg-amber-900 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
