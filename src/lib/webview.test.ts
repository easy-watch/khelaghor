import { describe, it, expect } from "vitest";
import {
  detectEmbeddedWebView,
  getAndroidChromeIntentUrl,
  shouldShowWebViewBanner,
} from "./webview";

describe("detectEmbeddedWebView", () => {
  it("detects Facebook Android app (FBAN / FBAV)", () => {
    const fbUa =
      "Mozilla/5.0 (Linux; Android 13; SM-A536B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/445.0.0.34.118;]";
    const res = detectEmbeddedWebView(fbUa);
    expect(res.isWebView).toBe(true);
    expect(res.appName).toBe("Facebook");
  });

  it("detects Facebook Messenger app", () => {
    const messengerUa =
      "Mozilla/5.0 (Linux; Android 12; Pixel 6 Build/SQ3A.220705.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/103.0.5060.71 Mobile Safari/537.36 [FB_IAB/MESSENGER;FBAV/370.0.0.12.108;]";
    const res = detectEmbeddedWebView(messengerUa);
    expect(res.isWebView).toBe(true);
  });

  it("detects WhatsApp in-app browser", () => {
    const whatsAppUa =
      "Mozilla/5.0 (Linux; Android 11; Redmi Note 9S Build/RKQ1.200826.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/87.0.4280.141 Mobile Safari/537.36 WhatsApp/2.21.14.24 A";
    const res = detectEmbeddedWebView(whatsAppUa);
    expect(res.isWebView).toBe(true);
    expect(res.appName).toBe("WhatsApp");
  });

  it("detects Instagram in-app browser", () => {
    const instaUa =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/20F66 Instagram 288.0.0.19.61";
    const res = detectEmbeddedWebView(instaUa);
    expect(res.isWebView).toBe(true);
    expect(res.appName).toBe("Instagram");
  });

  it("detects generic Android WebView with Version/4.0 and wv token", () => {
    const genericWvUa =
      "Mozilla/5.0 (Linux; U; Android 10; SM-G960F Build/QP1A.190711.020; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/78.0.3904.108 Mobile Safari/537.36";
    const res = detectEmbeddedWebView(genericWvUa);
    expect(res.isWebView).toBe(true);
  });

  it("does not classify the first-party Khelaghor Android WebView as a third-party embedded browser", () => {
    const result = detectEmbeddedWebView(
      "Mozilla/5.0 (Linux; Android 14; Pixel) wv Version/4.0 Chrome/122.0.0.0 KhelaghorAndroid/3.0"
    );
    expect(result.isWebView).toBe(false);
  });

  it("returns false for standard mobile Chrome browser (clean Android Chrome)", () => {
    const chromeAndroidUa =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.90 Mobile Safari/537.36";
    const res = detectEmbeddedWebView(chromeAndroidUa);
    expect(res.isWebView).toBe(false);
  });

  it("returns false for standard desktop browser or empty input", () => {
    expect(detectEmbeddedWebView("").isWebView).toBe(false);
    expect(detectEmbeddedWebView(null).isWebView).toBe(false);
    expect(
      detectEmbeddedWebView(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      ).isWebView).toBe(false);
  });

  it("does not show the browser warning inside the native app", () => {
    expect(
      shouldShowWebViewBanner({
        isNativePlatform: true,
        isWebView: true,
      })
    ).toBe(false);
  });

  it("continues showing the warning in third-party embedded browsers", () => {
    expect(
      shouldShowWebViewBanner({
        isNativePlatform: false,
        isWebView: true,
      })
    ).toBe(true);
  });

  it("honors forced visibility in a regular browser but not in the native app", () => {
    expect(
      shouldShowWebViewBanner({
        isNativePlatform: false,
        isWebView: false,
        forceVisible: true,
      })
    ).toBe(true);
    expect(
      shouldShowWebViewBanner({
        isNativePlatform: true,
        isWebView: true,
        forceVisible: true,
      })
    ).toBe(false);
  });

  it("keeps a dismissed warning hidden", () => {
    expect(
      shouldShowWebViewBanner({
        isNativePlatform: false,
        isWebView: true,
        dismissed: true,
      })
    ).toBe(false);
  });

  it("builds correct Android Chrome intent URL", () => {
    const intent = getAndroidChromeIntentUrl("https://khelaghor.app/organizer");
    expect(intent).toBe(
      "intent://khelaghor.app/organizer#Intent;scheme=https;package=com.android.chrome;end"
    );
  });
});
