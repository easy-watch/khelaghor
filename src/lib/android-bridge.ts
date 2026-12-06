export interface KhelaghorAndroidBridge {
  printPage(): boolean;
  shareText(title: string, text: string, url: string): boolean;
  saveDataUrl(filename: string, dataUrl: string): boolean;
  shareImageDataUrl(title: string, text: string, filename: string, dataUrl: string): boolean;
}

declare global {
  interface Window {
    KhelaghorAndroid?: KhelaghorAndroidBridge;
    __KHELAGHOR_ANDROID__?: boolean;
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not encode file for Android"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file for Android"));
    reader.readAsDataURL(blob);
  });
}

export async function saveBlobToAndroid(blob: Blob, filename: string): Promise<boolean> {
  if (typeof window === "undefined" || !window.KhelaghorAndroid) return false;
  const dataUrl = await blobToDataUrl(blob);
  return window.KhelaghorAndroid.saveDataUrl(filename, dataUrl);
}
