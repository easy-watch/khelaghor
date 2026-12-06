import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const androidDir = path.resolve(process.cwd(), "android");

describe("Native Android Gradle project configuration", () => {
  it("builds a standalone Jetpack Compose app without a Capacitor WebView dependency", () => {
    const rootSettings = readFileSync(path.join(androidDir, "settings.gradle"), "utf8");
    const appBuild = readFileSync(path.join(androidDir, "app/build.gradle"), "utf8");
    const appManifest = readFileSync(
      path.join(androidDir, "app/src/main/AndroidManifest.xml"),
      "utf8"
    );

    expect(rootSettings).toContain("include ':app'");
    expect(rootSettings).not.toContain("capacitor.settings.gradle");
    expect(appBuild).toContain("org.jetbrains.kotlin.plugin.compose");
    expect(appBuild).toContain("androidx.compose.material3:material3");
    expect(appBuild).toContain("API_BASE_URL");
    expect(appBuild).not.toContain("project(':capacitor-android')");
    expect(appManifest).toContain("android.permission.INTERNET");
    expect(appManifest).not.toContain("<provider");
  });
});
