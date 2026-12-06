import { afterEach, describe, expect, it, vi } from "vitest";
import { blobToDataUrl, saveBlobToAndroid } from "./android-bridge";

class TestFileReader {
  result: string | ArrayBuffer | null = null;
  error: DOMException | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString("base64")}`;
      this.onload?.();
    });
  }
}

describe("Android web bridge helpers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("encodes web blobs as data URLs for the Android native bridge", async () => {
    vi.stubGlobal("FileReader", TestFileReader);

    await expect(blobToDataUrl(new Blob(["card"], { type: "image/webp" })))
      .resolves.toBe("data:image/webp;base64,Y2FyZA==");
  });

  it("falls back to browser downloads when the Android bridge is unavailable", async () => {
    vi.stubGlobal("window", {});

    await expect(saveBlobToAndroid(new Blob(["backup"]), "backup.json")).resolves.toBe(false);
  });

  it("passes supported files to Android and returns the bridge result", async () => {
    const saveDataUrl = vi.fn().mockReturnValue(true);
    vi.stubGlobal("FileReader", TestFileReader);
    vi.stubGlobal("window", { KhelaghorAndroid: { saveDataUrl } });

    await expect(saveBlobToAndroid(new Blob(["backup"], { type: "application/json" }), "backup.json"))
      .resolves.toBe(true);
    expect(saveDataUrl).toHaveBeenCalledWith("backup.json", "data:application/json;base64,YmFja3Vw");
  });
});
