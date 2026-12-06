import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const androidDir = path.resolve(process.cwd(), "android");

describe("Native Android Gradle project configuration", () => {
  it("keeps the launched app on native Compose without a WebView navigation route", () => {
    const rootSettings = readFileSync(path.join(androidDir, "settings.gradle"), "utf8");
    const appBuild = readFileSync(path.join(androidDir, "app/build.gradle"), "utf8");
    const appManifest = readFileSync(
      path.join(androidDir, "app/src/main/AndroidManifest.xml"),
      "utf8"
    );
    const mainActivity = readFileSync(
      path.join(androidDir, "app/src/main/java/com/khelaghor/app/MainActivity.kt"),
      "utf8"
    );
    const nativeApp = readFileSync(
      path.join(androidDir, "app/src/main/java/com/khelaghor/app/ui/KhelaghorApp.kt"),
      "utf8"
    );
    const nativeComponents = readFileSync(
      path.join(androidDir, "app/src/main/java/com/khelaghor/app/ui/NativeComponents.kt"),
      "utf8"
    );

    expect(rootSettings).toContain("include ':app'");
    expect(rootSettings).not.toContain("capacitor.settings.gradle");
    expect(appBuild).toContain("org.jetbrains.kotlin.plugin.compose");
    expect(appBuild).toContain("androidx.compose.material3:material3");
    expect(appBuild).toContain("API_BASE_URL");
    expect(appBuild).not.toContain("project(':capacitor-android')");
    expect(appManifest).toContain("android.permission.INTERNET");
    expect(appManifest).toContain('android:usesCleartextTraffic="false"');
    expect(appManifest).toContain("androidx.core.content.FileProvider");
    expect(appManifest).not.toContain("android.intent.action.VIEW");
    expect(appManifest).not.toContain("appLinkHost");
    expect(mainActivity).toContain("KhelaghorApp(");
    expect(appBuild).not.toContain("appLinkHost");
    expect(nativeApp).toContain("KhelaghorApp(baseUrl:");
    expect(nativeApp).toContain("OrganizerScreen(");
    expect(nativeApp).not.toContain("WebsiteApp(");
    expect(nativeApp).not.toContain("websiteUrl");
    expect(nativeComponents).not.toContain("ওয়েবের সব ফিচার");
    expect(existsSync(path.join(androidDir, "app/src/main/java/com/khelaghor/app/ui/WebsiteApp.kt"))).toBe(false);
    expect(existsSync(path.join(androidDir, "app/src/main/java/com/khelaghor/app/ui/AndroidWebBridge.kt"))).toBe(false);
  });
});
