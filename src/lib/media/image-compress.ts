import { toBengaliDigits } from "@/lib/format/bangla";
import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_INPUT_FILE_BYTES,
} from "@/lib/player/player-photo-schema";
import { bn } from "@/lib/i18n/bn";

/**
 * Formats byte size into human-readable Bengali text.
 * e.g. 1048576 -> "১.০ MB", 85000 -> "৮৩ KB"
 */
export function formatByteSize(bytes: number): string {
  if (bytes <= 0) return `${toBengaliDigits(0)} B`;
  if (bytes < 1024) {
    return `${toBengaliDigits(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    const kb = Math.round(bytes / 1024);
    return `${toBengaliDigits(kb)} KB`;
  }
  const mb = (bytes / (1024 * 1024)).toFixed(1);
  return `${toBengaliDigits(mb)} MB`;
}

/**
 * Computes percentage size reduction between original and compressed files.
 */
export function calculateSizeReductionPercent(
  originalBytes: number,
  compressedBytes: number
): number {
  if (!originalBytes || originalBytes <= 0) return 0;
  if (compressedBytes >= originalBytes) return 0;
  return Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100));
}

/**
 * Validates selected raw image file before cropping and compression.
 */
export function validateRawImageFile(file: {
  type: string;
  size: number;
}): { valid: boolean; error?: string } {
  // Validate MIME type
  const isAllowedMime = ALLOWED_PHOTO_MIME_TYPES.some(
    (allowed) => allowed === file.type.toLowerCase()
  );
  if (!isAllowedMime) {
    return {
      valid: false,
      error: bn.photoUpload.invalidMimeError,
    };
  }

  // Validate maximum input size (5 MB)
  if (file.size > MAX_INPUT_FILE_BYTES) {
    return {
      valid: false,
      error: bn.photoUpload.fileTooLargeError,
    };
  }

  return { valid: true };
}

export interface CropArea {
  /** Top-left X in source image pixels */
  x: number;
  /** Top-left Y in source image pixels */
  y: number;
  /** Width in source image pixels */
  width: number;
  /** Height in source image pixels */
  height: number;
}

export interface CompressCropOptions {
  /** Target square canvas width & height (e.g. 512 or 400) */
  targetDimension?: number;
  /** Quality target in bytes (default 150 KB) */
  targetMaxBytes?: number;
  /** Preferred mime type (defaults to image/webp with fallback) */
  preferredMimeType?: "image/webp" | "image/jpeg";
  /** Initial compression quality (0.0 to 1.0) */
  initialQuality?: number;
}

export interface CompressCropResult {
  blob: Blob;
  dataUrl: string;
  mimeType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Reads a File or Blob into a base64 Data URL.
 */
export function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Loads an HTMLImageElement safely from a data URL or object URL.
 */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = src;
  });
}

/**
 * Pure calculation helper: clamps and centers an initial 1:1 crop window
 * from any arbitrary rectangular image.
 */
export function calculateDefaultSquareCrop(
  naturalWidth: number,
  naturalHeight: number
): CropArea {
  const side = Math.min(naturalWidth, naturalHeight);
  const x = Math.round((naturalWidth - side) / 2);
  const y = Math.round((naturalHeight - side) / 2);
  return { x, y, width: side, height: side };
}

/**
 * Converts canvas to Blob with quality fallbacks.
 */
async function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(
        (blob) => resolve(blob),
        mimeType,
        quality
      );
    } else {
      // Fallback for older environments without toBlob
      try {
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const parts = dataUrl.split(",");
        const byteString = atob(parts[1]);
        const mimeString = parts[0].split(":")[1].split(";")[0];
        const ab = new ArrayBuffer(byteString.length);
        const ia = new Uint8Array(ab);
        for (let i = 0; i < byteString.length; i++) {
          ia[i] = byteString.charCodeAt(i);
        }
        resolve(new Blob([ab], { type: mimeString }));
      } catch {
        resolve(null);
      }
    }
  });
}

/**
 * Crops an HTMLImageElement to a 1:1 square canvas and compresses
 * to lightweight image/webp (<= 150 KB target) with JPEG fallback.
 */
export async function cropAndCompressAvatar(
  image: HTMLImageElement,
  cropArea: CropArea,
  options: CompressCropOptions = {}
): Promise<CompressCropResult> {
  const {
    targetDimension = 512,
    targetMaxBytes = 150 * 1024,
    preferredMimeType = "image/webp",
    initialQuality = 0.85,
  } = options;

  if (typeof document === "undefined") {
    throw new Error("cropAndCompressAvatar can only be run in a browser environment");
  }

  // 1. Create off-screen canvas
  const canvas = document.createElement("canvas");
  canvas.width = targetDimension;
  canvas.height = targetDimension;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to create canvas 2D rendering context");
  }

  // Enable high-quality image smoothing
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // 2. Draw cropped area onto 1:1 square canvas
  ctx.drawImage(
    image,
    cropArea.x,
    cropArea.y,
    cropArea.width,
    cropArea.height,
    0,
    0,
    targetDimension,
    targetDimension
  );

  // 3. Compress with quality stepping to hit <= targetMaxBytes (150 KB)
  let chosenMime: "image/webp" | "image/jpeg" = preferredMimeType;
  let chosenQuality = initialQuality;
  let blob = await canvasToBlobAsync(canvas, chosenMime, chosenQuality);

  // Fallback to JPEG if WebP produced null or unexpected PNG fallback
  if (!blob || (preferredMimeType === "image/webp" && blob.type !== "image/webp")) {
    chosenMime = "image/jpeg";
    blob = await canvasToBlobAsync(canvas, chosenMime, chosenQuality);
  }

  if (!blob) {
    throw new Error("Failed to export canvas blob");
  }

  // Step down quality if over targetMaxBytes (down to quality 0.55)
  const qualitySteps = [0.75, 0.65, 0.55];
  for (const q of qualitySteps) {
    if (blob.size <= targetMaxBytes) break;
    const nextBlob = await canvasToBlobAsync(canvas, chosenMime, q);
    if (nextBlob && nextBlob.size < blob.size) {
      blob = nextBlob;
      chosenQuality = q;
    }
  }

  // 4. Generate dataUrl for instant client preview
  const dataUrl = canvas.toDataURL(chosenMime, chosenQuality);

  return {
    blob,
    dataUrl,
    mimeType: chosenMime,
    width: targetDimension,
    height: targetDimension,
    sizeBytes: blob.size,
  };
}
