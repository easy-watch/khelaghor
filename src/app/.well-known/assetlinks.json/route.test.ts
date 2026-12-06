import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("Android App Links association file", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("publishes the package association for unique valid signing fingerprints", async () => {
    const fingerprint = "AA:".repeat(31) + "AA";
    vi.stubEnv("ANDROID_APP_LINK_SHA256_CERTS", `${fingerprint}, ${fingerprint.toLowerCase()}, invalid`);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toContain("public");
    await expect(response.json()).resolves.toEqual([{
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.khelaghor.app",
        sha256_cert_fingerprints: [fingerprint],
      },
    }]);
  });

  it("returns an empty association list until a signing fingerprint is configured", async () => {
    vi.stubEnv("ANDROID_APP_LINK_SHA256_CERTS", "");

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual([]);
  });
});
