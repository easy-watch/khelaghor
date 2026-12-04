"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Check,
  X,
  ShieldAlert,
  Sparkles,
  Camera,
} from "lucide-react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits } from "@/lib/i18n/config";
import {
  CropArea,
  CompressCropResult,
  cropAndCompressAvatar,
  formatByteSize,
  calculateSizeReductionPercent,
} from "@/lib/media/image-compress";
import { Button } from "@/components/ui/button";
import { InfoHint } from "@/components/ui/info-hint";

interface PhotoCropperModalProps {
  imageSrc: string;
  originalFile: File;
  isOpen: boolean;
  isMinor?: boolean;
  onClose: () => void;
  onCropComplete: (result: CompressCropResult) => void;
}

export function PhotoCropperModal({
  imageSrc,
  originalFile,
  isOpen,
  isMinor = false,
  onClose,
  onCropComplete,
}: PhotoCropperModalProps) {
  const dict = useDict();
  const locale = useLocale();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  // Crop / Transform state
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [initialPinchDist, setInitialPinchDist] = useState<number | null>(null);

  // Compression feedback state
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewSize, setPreviewSize] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const CANVAS_SIZE = 280; // 280px display size fits 360px phones without horizontal overflow

  // Load image
  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageRef.current = img;
      setZoom(1.0);
      setPan({ x: 0, y: 0 });
      setErrorMessage(null);
    };
    img.onerror = () => {
      setErrorMessage(dict.photoUpload.cropFailedError);
    };
    img.src = imageSrc;
  }, [isOpen, imageSrc, dict.photoUpload.cropFailedError]);

  // Draw interactive crop frame on canvas
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Calculate base fit (cover square)
    const imgRatio = img.naturalWidth / img.naturalHeight;
    let baseWidth = CANVAS_SIZE;
    let baseHeight = CANVAS_SIZE;

    if (imgRatio > 1) {
      baseWidth = CANVAS_SIZE * imgRatio;
    } else {
      baseHeight = CANVAS_SIZE / imgRatio;
    }

    const currentWidth = baseWidth * zoom;
    const currentHeight = baseHeight * zoom;

    // Draw image centered with pan offset
    const drawX = (CANVAS_SIZE - currentWidth) / 2 + pan.x;
    const drawY = (CANVAS_SIZE - currentHeight) / 2 + pan.y;

    ctx.drawImage(img, drawX, drawY, currentWidth, currentHeight);

    // Draw semi-transparent dark mask outside circular/square framing
    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    ctx.beginPath();
    ctx.rect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Cutout circle in center
    const radius = CANVAS_SIZE * 0.44;
    ctx.arc(CANVAS_SIZE / 2, CANVAS_SIZE / 2, radius, 0, Math.PI * 2, true);
    ctx.fill();

    // Circular guideline border
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#10b981"; // emerald-500
    ctx.beginPath();
    ctx.arc(CANVAS_SIZE / 2, CANVAS_SIZE / 2, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle 1:1 square guide border
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    const squareSide = radius * 2;
    const squareX = (CANVAS_SIZE - squareSide) / 2;
    const squareY = (CANVAS_SIZE - squareSide) / 2;
    ctx.strokeRect(squareX, squareY, squareSide, squareSide);

    ctx.restore();
  }, [zoom, pan]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  // Compute exact crop bounds relative to natural image
  const calculateCurrentCropArea = useCallback((): CropArea | null => {
    const img = imageRef.current;
    if (!img) return null;

    const imgRatio = img.naturalWidth / img.naturalHeight;
    let baseWidth = CANVAS_SIZE;
    let baseHeight = CANVAS_SIZE;

    if (imgRatio > 1) {
      baseWidth = CANVAS_SIZE * imgRatio;
    } else {
      baseHeight = CANVAS_SIZE / imgRatio;
    }

    const currentWidth = baseWidth * zoom;
    const currentHeight = baseHeight * zoom;
    const scaleRatio = img.naturalWidth / currentWidth;

    const drawX = (CANVAS_SIZE - currentWidth) / 2 + pan.x;
    const drawY = (CANVAS_SIZE - currentHeight) / 2 + pan.y;

    // Viewfinder cutout area on canvas
    const radius = CANVAS_SIZE * 0.44;
    const cutoutX = CANVAS_SIZE / 2 - radius;
    const cutoutY = CANVAS_SIZE / 2 - radius;
    const cutoutSide = radius * 2;

    const cropX = Math.max(0, Math.round((cutoutX - drawX) * scaleRatio));
    const cropY = Math.max(0, Math.round((cutoutY - drawY) * scaleRatio));
    const cropWidth = Math.min(img.naturalWidth - cropX, Math.round(cutoutSide * scaleRatio));
    const cropHeight = Math.min(img.naturalHeight - cropY, Math.round(cutoutSide * scaleRatio));

    const finalSide = Math.max(10, Math.min(cropWidth, cropHeight));

    return {
      x: cropX,
      y: cropY,
      width: finalSide,
      height: finalSide,
    };
  }, [zoom, pan]);

  // Debounced live estimate of compressed size
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const img = imageRef.current;
      const cropArea = calculateCurrentCropArea();
      if (!img || !cropArea) return;

      try {
        const preview = await cropAndCompressAvatar(img, cropArea, {
          targetDimension: 400,
          targetMaxBytes: 120 * 1024,
        });
        if (active) {
          setPreviewSize(preview.sizeBytes);
        }
      } catch {
        // Silently ignore preview render error
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [calculateCurrentCropArea]);

  // Touch & Pointer handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setIsDragging(false);
  };

  // Pinch-to-zoom for dual touches
  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

      if (initialPinchDist === null) {
        setInitialPinchDist(dist);
      } else {
        const factor = dist / initialPinchDist;
        setZoom((prev) => Math.min(3.0, Math.max(1.0, prev * (factor > 1 ? 1.03 : 0.97))));
      }
    }
  };

  const handleTouchEnd = () => {
    setInitialPinchDist(null);
  };

  // Zoom helpers
  const handleZoomIn = () => setZoom((z) => Math.min(3.0, Number((z + 0.2).toFixed(1))));
  const handleZoomOut = () => setZoom((z) => Math.max(1.0, Number((z - 0.2).toFixed(1))));
  const handleReset = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  // Save & Complete Crop
  const handleSaveCrop = async () => {
    const img = imageRef.current;
    const cropArea = calculateCurrentCropArea();
    if (!img || !cropArea) {
      setErrorMessage(dict.photoUpload.cropFailedError);
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const result = await cropAndCompressAvatar(img, cropArea, {
        targetDimension: 512,
        targetMaxBytes: 120 * 1024,
      });

      onCropComplete(result);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : dict.photoUpload.cropFailedError
      );
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  const originalSizeText = formatByteSize(originalFile.size);
  const compressedSizeText = previewSize ? formatByteSize(previewSize) : "...";
  const reductionPercent = previewSize
    ? calculateSizeReductionPercent(originalFile.size, previewSize)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cropper-dialog-title"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-sm sm:max-w-md p-4 sm:p-5 shadow-2xl space-y-4 my-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="size-9 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 flex items-center justify-center shrink-0">
              <Camera className="size-4" />
            </div>
            <div>
              <h3
                id="cropper-dialog-title"
                className="text-base font-extrabold text-slate-900 dark:text-slate-100 leading-tight"
              >
                {dict.photoUpload.cropperTitle}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {dict.photoUpload.cropperSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.photoUpload.cancelBtn}
            className="size-10 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Under-18 Privacy Notice */}
        {isMinor && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="size-4 shrink-0 text-amber-600 mt-0.5" />
            <p className="text-[11px] leading-tight font-medium">
              {dict.photoUpload.u18Notice}
            </p>
          </div>
        )}

        {/* Interactive Canvas Viewport */}
        <div className="relative mx-auto rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center shadow-inner touch-none select-none max-w-[280px]">
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="cursor-move block"
          />
          <div className="absolute bottom-2 left-0 right-0 text-center pointer-events-none">
            <span className="text-[10px] bg-slate-900/80 text-slate-300 px-2 py-0.5 rounded-full backdrop-blur-xs font-medium">
              {dict.photoUpload.dragHint}
            </span>
          </div>
        </div>

        {/* Touch Zoom Controls (>= 48px Touch Targets) */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleZoomOut}
              disabled={zoom <= 1.0}
              className="size-12 min-h-[48px] min-w-[48px] rounded-xl shrink-0"
              title={dict.photoUpload.zoomOut}
            >
              <ZoomOut className="size-5" />
            </Button>

            <div className="flex-1 px-1">
              <input
                type="range"
                min="1.0"
                max="3.0"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                aria-label="জুম লেভেল স্লাইডার"
                className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-mono pt-1">
                <span>১.০x</span>
                <span className="font-bold text-emerald-600">
                  {formatDigits(zoom.toFixed(1), locale)}x
                </span>
                <span>৩.০x</span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleZoomIn}
              disabled={zoom >= 3.0}
              className="size-12 min-h-[48px] min-w-[48px] rounded-xl shrink-0"
              title={dict.photoUpload.zoomIn}
            >
              <ZoomIn className="size-5" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleReset}
              className="size-12 min-h-[48px] min-w-[48px] rounded-xl shrink-0 text-slate-500"
              title={dict.photoUpload.reset}
            >
              <RotateCcw className="size-4" />
            </Button>
          </div>
        </div>

        {/* Live File Size Reduction Feedback Badge */}
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center justify-between text-xs">
          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              {dict.photoUpload.originalSizeLabel}{" "}
              <strong className="text-slate-700 dark:text-slate-300 font-mono">
                {originalSizeText}
              </strong>
            </span>
            <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <Sparkles className="size-3 shrink-0" />
              <span>
                {dict.photoUpload.compressedSizeLabel}{" "}
                <strong className="font-mono">{compressedSizeText}</strong>
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {reductionPercent !== null && reductionPercent > 0 && (
              <div className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-extrabold text-[11px] border border-emerald-200 dark:border-emerald-800">
                {formatDigits(reductionPercent, locale)}% ছাড়
              </div>
            )}
            <InfoHint content={dict.photoUpload.compressionHint} label="কম্প্রেশন তথ্য" />
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-2.5 text-xs text-rose-700 dark:text-rose-300">
            {errorMessage}
          </div>
        )}

        {/* Action Buttons (>= 48px touch targets) */}
        <div className="flex items-center gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isProcessing}
            className="flex-1 h-12 min-h-[48px] text-sm font-semibold rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {dict.photoUpload.cancelBtn}
          </Button>

          <Button
            type="button"
            onClick={handleSaveCrop}
            disabled={isProcessing}
            className="flex-1 h-12 min-h-[48px] text-sm font-extrabold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs"
          >
            {isProcessing ? (
              <span>{dict.photoUpload.compressing}</span>
            ) : (
              <>
                <Check className="size-4" />
                <span>{dict.photoUpload.saveAndUploadBtn}</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
