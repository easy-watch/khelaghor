/**
 * User-Agent detection utility for in-app WebViews (Facebook, Messenger, WhatsApp, Instagram).
 * In-app WebViews frequently block or break Google OAuth flows on Android.
 */

export interface WebViewDetectionResult {
  isWebView: boolean;
  appName?: "Facebook" | "Messenger" | "WhatsApp" | "Instagram" | "Generic WebView";
}

export interface WebViewBannerVisibilityOptions {
  isNativePlatform: boolean;
  isWebView: boolean;
  forceVisible?: boolean;
  dismissed?: boolean;
}

export function shouldShowWebViewBanner({
  isNativePlatform,
  isWebView,
  forceVisible = false,
  dismissed = false,
}: WebViewBannerVisibilityOptions): boolean {
  return !isNativePlatform && (forceVisible || isWebView) && !dismissed;
}

export function detectEmbeddedWebView(
  userAgent: string | null | undefined
): WebViewDetectionResult {
  if (!userAgent || typeof userAgent !== "string") {
    return { isWebView: false };
  }

  const ua = userAgent;

  // The first-party Android app owns this WebView and does not need the browser fallback banner.
  if (/\bKhelaghorAndroid\/\d+(?:\.\d+)*\b/i.test(ua)) {
    return { isWebView: false };
  }

  // Facebook App
  if (/\bFBAN\b|\bFBAV\b/i.test(ua)) {
    return { isWebView: true, appName: "Facebook" };
  }

  // Facebook Messenger
  if (/\bFB_IAB\b|\bFB4A\b|\bMessenger\b/i.test(ua)) {
    return { isWebView: true, appName: "Messenger" };
  }

  // Instagram
  if (/\bInstagram\b/i.test(ua)) {
    return { isWebView: true, appName: "Instagram" };
  }

  // WhatsApp
  if (/\bWhatsApp\b/i.test(ua)) {
    return { isWebView: true, appName: "WhatsApp" };
  }

  // Android WebView indicators (Version/4.0 or ; wv)
  if (/Android.*(wv|Version\/[0-9.]+\s+Chrome)/i.test(ua)) {
    return { isWebView: true, appName: "Generic WebView" };
  }

  // iOS in-app WebView indicator (Safari absent while Mobile Safari webkit present)
  if (/iPhone|iPad|iPod/i.test(ua) && /WebKit/i.test(ua) && !/Safari/i.test(ua)) {
    return { isWebView: true, appName: "Generic WebView" };
  }

  return { isWebView: false };
}

/**
 * Builds an Android intent URI to force Android OS to open the link directly in Chrome.
 * Falls back gracefully to standard https URL if intent is not supported.
 */
export function getAndroidChromeIntentUrl(url: string): string {
  if (!url) return "";
  const cleanUrl = url.replace(/^https?:\/\//i, "");
  return `intent://${cleanUrl}#Intent;scheme=https;package=com.android.chrome;end`;
}
