"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";

export function CapacitorBridge() {
  const router = useRouter();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    StatusBar.setBackgroundColor({ color: "#0a0a0a" }).catch(() => {});

    const backListener = App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack && window.location.pathname !== "/") {
        window.history.back();
      } else {
        App.exitApp();
      }
    });

    const urlListener = App.addListener("appUrlOpen", (event) => {
      try {
        const url = new URL(event.url);
        const path = url.pathname + url.search + url.hash;
        if (path && path !== "/") {
          router.push(path);
        }
      } catch {
        // Ignore malformed URLs
      }
    });

    return () => {
      backListener.then((h) => h.remove()).catch(() => {});
      urlListener.then((h) => h.remove()).catch(() => {});
    };
  }, [router]);

  return null;
}
