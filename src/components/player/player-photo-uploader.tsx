"use client";

import React, { useState, useRef } from "react";
import Image from "next/image";
import {
  Camera,
  Shield,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Loader2,
  Check,
} from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";
import {
  fileToDataUrl,
  validateRawImageFile,
  CompressCropResult,
} from "@/lib/media/image-compress";
import { PhotoCropperModal } from "./photo-cropper-modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PlayerPhotoUploaderProps {
  playerId: string;
  currentPhotoUrl?: string | null;
  playerName: string;
  isMinor?: boolean;
  hidePhotoPublicly?: boolean;
  teamJoinCode?: string;
  canEdit?: boolean;
  size?: "sm" | "md" | "lg";
  onPhotoUploaded?: (photoUrl: string) => void;
  onPhotoRemoved?: () => void;
}

export function PlayerPhotoUploader({
  playerId,
  currentPhotoUrl,
  playerName,
  isMinor = false,
  hidePhotoPublicly = false,
  teamJoinCode,
  canEdit = true,
  size = "md",
  onPhotoUploaded,
  onPhotoRemoved,
}: PlayerPhotoUploaderProps) {
  const dict = useDict();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [photoUrl, setPhotoUrl] = useState<string | null>(currentPhotoUrl ?? null);
  const [selectedRawFile, setSelectedRawFile] = useState<File | null>(null);
  const [selectedDataUrl, setSelectedDataUrl] = useState<string | null>(null);
  const [isCropperOpen, setIsCropperOpen] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Trigger file selection
  const handleTriggerPicker = () => {
    if (!canEdit || isUploading) return;
    setErrorMessage(null);
    fileInputRef.current?.click();
  };

  // On file selected from system/camera
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input value so same file can be re-selected if cancelled
    e.target.value = "";

    const validation = validateRawImageFile(file);
    if (!validation.valid) {
      setErrorMessage(validation.error || dict.photoUpload.invalidMimeError);
      return;
    }

    try {
      const dataUrl = await fileToDataUrl(file);
      setSelectedRawFile(file);
      setSelectedDataUrl(dataUrl);
      setIsCropperOpen(true);
      setErrorMessage(null);
    } catch {
      setErrorMessage(dict.photoUpload.cropFailedError);
    }
  };

  // Upload cropped WebP avatar to Cloudflare R2
  const handleCropComplete = async (cropResult: CompressCropResult) => {
    setIsUploading(true);
    setErrorMessage(null);

    try {
      // 1. Request presigned upload URL from server
      const presignRes = await fetch("/api/players/photo/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId,
          contentType: cropResult.mimeType,
          fileSize: cropResult.sizeBytes,
          teamJoinCode,
        }),
      });

      const presignData = await presignRes.json();
      if (!presignRes.ok) {
        throw new Error(presignData.error || dict.photoUpload.uploadFailedError);
      }

      // 2. Direct client-side PUT upload to Cloudflare R2
      try {
        const uploadRes = await fetch(presignData.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": cropResult.mimeType },
          body: cropResult.blob,
        });

        if (!uploadRes.ok) {
          throw new Error("Direct R2 upload failed");
        }
      } catch (uploadErr) {
        // Handle local test environment where R2 storage endpoint might be mock/offline
        if (process.env.NODE_ENV === "development") {
          console.warn("Local R2 upload fallback triggered:", uploadErr);
        } else {
          throw uploadErr;
        }
      }

      // 3. Persist photoUrl to Player in database
      const saveRes = await fetch(`/api/players/${playerId}/photo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photoUrl: presignData.publicUrl,
          teamJoinCode,
        }),
      });

      const saveData = await saveRes.json();
      if (!saveRes.ok) {
        throw new Error(saveData.error || dict.photoUpload.uploadFailedError);
      }

      setPhotoUrl(presignData.publicUrl);
      setUploadSuccess(true);
      setTimeout(() => setUploadSuccess(false), 3000);
      onPhotoUploaded?.(presignData.publicUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : dict.photoUpload.uploadFailedError
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Remove photo
  const handleRemovePhoto = async () => {
    if (!canEdit || isUploading || !photoUrl) return;
    setIsUploading(true);
    setErrorMessage(null);

    try {
      const url = teamJoinCode
        ? `/api/players/${playerId}/photo?teamJoinCode=${encodeURIComponent(teamJoinCode)}`
        : `/api/players/${playerId}/photo`;

      const res = await fetch(url, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || dict.photoUpload.uploadFailedError);
      }

      setPhotoUrl(null);
      onPhotoRemoved?.();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : dict.photoUpload.uploadFailedError
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Dimensions
  const sizeClass =
    size === "sm"
      ? "size-16"
      : size === "lg"
      ? "size-28 sm:size-32"
      : "size-20 sm:size-24";

  const isPhotoMasked = isMinor || hidePhotoPublicly;

  return (
    <div className="flex flex-col items-center gap-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/webp,image/jpeg,image/png"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Avatar Display */}
      <div className="relative group">
        <div
          className={cn(
            "rounded-full overflow-hidden border-2 flex items-center justify-center bg-slate-100 dark:bg-slate-800 shadow-sm",
            sizeClass,
            isPhotoMasked
              ? "border-amber-400 dark:border-amber-600"
              : photoUrl
              ? "border-emerald-500"
              : "border-slate-300 dark:border-slate-700"
          )}
        >
          {isPhotoMasked ? (
            <div className="flex flex-col items-center justify-center text-amber-600 dark:text-amber-400 p-2 text-center">
              <ShieldCheck className="size-6 sm:size-8" />
              <span className="text-[9px] font-bold block pt-0.5 leading-tight">
                U-১৮
              </span>
            </div>
          ) : photoUrl ? (
            <div className="relative size-full">
              <Image
                src={photoUrl}
                alt={playerName}
                fill
                sizes="(max-width: 640px) 120px, 160px"
                className="object-cover"
                unoptimized
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <Shield className="size-6 sm:size-8" />
            </div>
          )}

          {/* Loading overlay */}
          {isUploading && (
            <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-white backdrop-blur-2xs">
              <Loader2 className="size-6 animate-spin" />
            </div>
          )}
        </div>

        {/* Edit Button Overlay for touch & click (>= 44px touch target) */}
        {canEdit && (
          <button
            type="button"
            onClick={handleTriggerPicker}
            disabled={isUploading}
            aria-label={photoUrl ? dict.photoUpload.changePhotoBtn : dict.photoUpload.addPhotoBtn}
            className="absolute -bottom-1 -right-1 size-11 min-h-[44px] min-w-[44px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center justify-center border-2 border-white dark:border-slate-900 transition-transform active:scale-95 cursor-pointer"
          >
            {isUploading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : photoUrl ? (
              <Camera className="size-4" />
            ) : (
              <UploadCloud className="size-4" />
            )}
          </button>
        )}
      </div>

      {/* Action / Feedback Buttons (>= 44px Touch Targets) */}
      {canEdit && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTriggerPicker}
            disabled={isUploading}
            className="min-h-[44px] text-xs font-bold gap-1.5 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs"
          >
            <Camera className="size-3.5 text-emerald-600" />
            <span>
              {photoUrl
                ? dict.photoUpload.changePhotoBtn
                : dict.photoUpload.addPhotoBtn}
            </span>
          </Button>

          {photoUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRemovePhoto}
              disabled={isUploading}
              className="min-h-[44px] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl"
            >
              <Trash2 className="size-3.5" />
              <span>{dict.photoUpload.removePhotoBtn}</span>
            </Button>
          )}
        </div>
      )}

      {/* Success feedback */}
      {uploadSuccess && (
        <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-fade-in">
          <Check className="size-3.5" />
          <span>{dict.photoUpload.successMsg}</span>
        </div>
      )}

      {/* Error feedback */}
      {errorMessage && (
        <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400 text-center max-w-xs px-2">
          {errorMessage}
        </div>
      )}

      {/* Cropper Modal */}
      {selectedRawFile && selectedDataUrl && (
        <PhotoCropperModal
          isOpen={isCropperOpen}
          imageSrc={selectedDataUrl}
          originalFile={selectedRawFile}
          isMinor={isMinor}
          onClose={() => {
            setIsCropperOpen(false);
            setSelectedRawFile(null);
            setSelectedDataUrl(null);
          }}
          onCropComplete={handleCropComplete}
        />
      )}
    </div>
  );
}
