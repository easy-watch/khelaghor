import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const androidDir = path.resolve(process.cwd(), "android");

function getIncludedModules(contents: string): Set<string> {
  return new Set(
    Array.from(contents.matchAll(/include\s+['"]:(.*?)['"]/g), (match) => match[1])
  );
}

describe("Android Gradle project configuration", () => {
  it("only depends on modules declared by Capacitor sync", () => {
    const rootSettings = readFileSync(
      path.join(androidDir, "settings.gradle"),
      "utf8"
    );
    const capacitorSettings = readFileSync(
      path.join(androidDir, "capacitor.settings.gradle"),
      "utf8"
    );
    const appBuild = readFileSync(
      path.join(androidDir, "app/build.gradle"),
      "utf8"
    );
    const includedModules = new Set([
      ...getIncludedModules(rootSettings),
      ...getIncludedModules(capacitorSettings),
    ]);
    const appDependencies = Array.from(
      appBuild.matchAll(/implementation\s+project\(['"]:(.*?)['"]\)/g),
      (match) => match[1]
    );

    expect(appDependencies).not.toHaveLength(0);
    for (const dependency of appDependencies) {
      expect(includedModules, `${dependency} must be included in Gradle settings`)
        .toContain(dependency);
    }

    if (includedModules.has("capacitor-cordova-android-plugins")) {
      const cordovaVariablesPath = path.join(
        androidDir,
        "capacitor-cordova-android-plugins/cordova.variables.gradle"
      );
      expect(existsSync(cordovaVariablesPath)).toBe(true);
      expect(readFileSync(cordovaVariablesPath, "utf8")).toContain(
        "cdvPluginPostBuildExtras = []"
      );
    }
  });
});
