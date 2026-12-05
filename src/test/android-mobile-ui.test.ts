import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const readSource = (filePath: string) =>
  readFileSync(path.resolve(process.cwd(), filePath), "utf8");

describe("Android-focused mobile UI", () => {
  it("detects Capacitor native mode before showing the embedded-browser banner", () => {
    const source = readSource("src/components/webview-banner.tsx");

    expect(source).toContain("@capacitor/core");
    expect(source).toContain("Capacitor.isNativePlatform()");
    expect(source).toContain("shouldShowWebViewBanner");
  });

  it("top-aligns scorer PIN content on phones while preserving desktop centering", () => {
    const source = readSource(
      "src/app/scorer/[matchId]/scorer-pin-login.tsx"
    );

    expect(source).toContain("min-h-dvh");
    expect(source).toContain("items-start sm:items-center");
    expect(source).toContain(
      "pt-[max(1rem,env(safe-area-inset-top))]"
    );
    expect(source).toContain(
      "pb-[max(1rem,env(safe-area-inset-bottom))]"
    );
    expect(source).toContain("safe-area-inset-top");
    expect(source).toContain("safe-area-inset-bottom");
  });

  it("uses readable text colors for both rendered and fallback header login links", () => {
    const source = readSource("src/components/public/public-top-header.tsx");

    expect(source).toContain(
      "text-white hover:text-amber-300 text-xs sm:text-sm font-medium px-1.5 sm:px-3 min-h-[44px]"
    );
    expect(source).toContain(
      "text-white text-xs sm:text-sm font-medium px-1.5 sm:px-3 min-h-[44px]"
    );
  });

  it("mounts the pull-to-refresh gesture globally inside the locale provider", () => {
    const layout = readSource("src/app/layout.tsx");
    const gesture = readSource("src/components/pull-to-refresh.tsx");

    expect(layout).toContain('import { PullToRefresh } from "@/components/pull-to-refresh"');
    expect(layout.match(/<PullToRefresh \/>/g)).toHaveLength(2);
    expect(gesture).toContain("router.refresh()");
    expect(gesture).toContain("NON_REFRESHABLE_TARGETS");
    expect(gesture).toContain('document.addEventListener("touchmove"');
    expect(gesture).toContain("passive: false");
  });
});
