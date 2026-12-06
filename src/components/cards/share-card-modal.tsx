"use client";

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  FixtureCardData,
  DayFixtureListCardData,
  ResultCardData,
  ChampionCardData,
  PointsTableCardData,
  PlayerOfficialCardData,
  renderFixtureCardToCanvas,
  renderDayFixtureListCardToCanvas,
  renderResultCardToCanvas,
  renderChampionCardToCanvas,
  renderPointsTableCardToCanvas,
  renderPlayerCardToCanvas,
  exportCanvasToWebp,
  exportCanvasToDataUrl,
  downloadWebpBlob,
} from "@/lib/cards/canvas-card";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { InfoHint } from "@/components/ui/info-hint";
import {
  Download,
  Share2,
  Send,
  UploadCloud,
  CheckCircle2,
  X,
  Loader2,
  Sparkles,
  RotateCcw,
} from "lucide-react";
import { trackPublicEvent } from "@/lib/analytics/analytics-client";
import { blobToDataUrl } from "@/lib/android-bridge";

export type CardType = "FIXTURE" | "DAY_FIXTURES" | "RESULT" | "CHAMPION" | "POINTS_TABLE" | "PLAYER";

export interface ShareCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultType?: CardType;
  tournamentId?: string;
  tournamentSlug?: string;
  matchId?: string;
  isStaff?: boolean;
  fixtureData?: FixtureCardData;
  dayFixturesData?: DayFixtureListCardData;
  resultData?: ResultCardData;
  championData?: ChampionCardData;
  pointsTableData?: PointsTableCardData;
  playerData?: PlayerOfficialCardData;
}

export function ShareCardModal({
  isOpen,
  onClose,
  defaultType = "RESULT",
  tournamentId,
  tournamentSlug,
  matchId,
  isStaff = false,
  fixtureData,
  dayFixturesData,
  resultData,
  championData,
  pointsTableData,
  playerData,
}: ShareCardModalProps) {
  const dict = useDict();
  const locale = useLocale();
  // Determine available types
  const availableTypes = useMemo<CardType[]>(() => {
    const list: CardType[] = [];
    if (fixtureData) list.push("FIXTURE");
    if (dayFixturesData) list.push("DAY_FIXTURES");
    if (resultData) list.push("RESULT");
    if (championData) list.push("CHAMPION");
    if (pointsTableData) list.push("POINTS_TABLE");
    if (playerData) list.push("PLAYER");
    return list;
  }, [fixtureData, dayFixturesData, resultData, championData, pointsTableData, playerData]);

  const [selectedType, setSelectedType] = useState<CardType | null>(null);

  const activeType =
    selectedType && availableTypes.includes(selectedType)
      ? selectedType
      : availableTypes.includes(defaultType)
      ? defaultType
      : availableTypes[0] || "RESULT";

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [isSettingOg, setIsSettingOg] = useState<boolean>(false);
  const [ogSuccess, setOgSuccess] = useState<boolean>(false);
  const [hasOgError, setHasOgError] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Render card onto canvas when activeType or data changes
  const renderCard = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsRendering(true);
    setDataUrl(null);
    setOgSuccess(false);
    setHasOgError(false);
    setStatusMessage(null);

    try {
      if (activeType === "FIXTURE" && fixtureData) {
        await renderFixtureCardToCanvas(canvas, fixtureData, locale);
      } else if (activeType === "DAY_FIXTURES" && dayFixturesData) {
        await renderDayFixtureListCardToCanvas(canvas, dayFixturesData, locale);
      } else if (activeType === "RESULT" && resultData) {
        await renderResultCardToCanvas(canvas, resultData, locale);
      } else if (activeType === "CHAMPION" && championData) {
        await renderChampionCardToCanvas(canvas, championData, locale);
      } else if (activeType === "POINTS_TABLE" && pointsTableData) {
        await renderPointsTableCardToCanvas(canvas, pointsTableData, locale);
      } else if (activeType === "PLAYER" && playerData) {
        await renderPlayerCardToCanvas(canvas, playerData, locale);
      } else if (playerData) {
        await renderPlayerCardToCanvas(canvas, playerData, locale);
      } else if (resultData) {
        await renderResultCardToCanvas(canvas, resultData, locale);
      } else if (dayFixturesData) {
        await renderDayFixtureListCardToCanvas(canvas, dayFixturesData, locale);
      } else if (fixtureData) {
        await renderFixtureCardToCanvas(canvas, fixtureData, locale);
      }

      const previewUrl = exportCanvasToDataUrl(canvas, 0.88);
      setDataUrl(previewUrl);
    } catch (err) {
      console.error("Failed to render card:", err);
    } finally {
      setIsRendering(false);
    }
  }, [activeType, fixtureData, dayFixturesData, resultData, championData, pointsTableData, playerData, locale]);

  useEffect(() => {
    if (isOpen) {
      renderCard();
    }
  }, [isOpen, renderCard]);

  if (!isOpen) return null;

  // 1-Tap Download WebP (<200 KB)
  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Fire-and-forget public analytics tracking (silently ignores 429/errors)
    trackPublicEvent({
      eventName: "card_downloaded",
      tournamentId,
      matchId,
      cardType: activeType,
    });

    setIsDownloading(true);
    try {
      const blob = await exportCanvasToWebp(canvas, 0.85);
      const filename =
        activeType === "PLAYER" && playerData
          ? `khelaghor-player-${playerData.khelaghorId || "card"}`
          : `khelaghor-${matchId || tournamentSlug || "card"}-${activeType.toLowerCase()}`;
      downloadWebpBlob(blob, filename);
      setStatusMessage(dict.cards.downloadSuccess);
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      console.error("Failed to download card:", err);
    } finally {
      setIsDownloading(false);
    }
  };

  // WhatsApp / Native Share
  const handleShare = async (forceWhatsApp: boolean = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Fire-and-forget public analytics tracking (silently ignores 429/errors)
    trackPublicEvent({
      eventName: "share_tapped",
      tournamentId,
      matchId,
      cardType: activeType,
      shareTarget: forceWhatsApp ? "whatsapp" : "native",
    });

    let shareUrl = typeof window !== "undefined" ? window.location.href : "";
    if (activeType === "PLAYER" && playerData) {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      shareUrl = `${origin}/p/${playerData.khelaghorId}`;
    }

    let shareText: string = dict.cards.watermark;

    if (activeType === "FIXTURE" && fixtureData) {
      shareText = `🏏 ${fixtureData.tournamentName}\n${fixtureData.teamAName} বনাম ${fixtureData.teamBName}\nসময়: ${fixtureData.matchTime} • ${fixtureData.groundName}\nলাইভ স্কোর দেখুন:`;
    } else if (activeType === "RESULT" && resultData) {
      shareText = `🏆 ${resultData.tournamentName}\n${resultData.teamAName} (${resultData.teamAScore}) বনাম ${resultData.teamBName} (${resultData.teamBScore})\nফলাফল: ${resultData.resultText}\nস্কোরকার্ড:`;
    } else if (activeType === "CHAMPION" && championData) {
      shareText = `🎉 ${championData.tournamentName} চ্যাম্পিয়ন: ${championData.championTeamName}!\nটুর্নামেন্ট ফাইনাল স্কোর ও সেরা খেলোয়াড়দের তালিকা:`;
    } else if (activeType === "PLAYER" && playerData) {
      shareText = dict.playerCard.shareTemplate(
        playerData.playerName,
        playerData.khelaghorId,
        playerData.playingRole,
        playerData.teamName || undefined
      );
    }

    try {
      const blob = await exportCanvasToWebp(canvas, 0.85);
      const file = new File([blob], "khelaghor-card.webp", {
        type: "image/webp",
      });

      if (window.KhelaghorAndroid) {
        if (forceWhatsApp) {
          if (window.KhelaghorAndroid.shareText("WhatsApp", shareText, shareUrl)) return;
        } else {
          const dataUrl = await blobToDataUrl(blob);
          if (window.KhelaghorAndroid.shareImageDataUrl("খেলাঘর কার্ড", `${shareText} ${shareUrl}`, file.name, dataUrl)) {
            return;
          }
        }
      }

      // Try native file sharing first if supported
      if (!forceWhatsApp && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "খেলাঘর কার্ড",
          text: `${shareText} ${shareUrl}`,
        });
        return;
      }
    } catch {
      // Fallback to text share
    }

    // Direct WhatsApp share intent
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(
      `${shareText}\n${shareUrl}`
    )}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  // Staff-Only R2 OG Upload
  const handleSetAsOgImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !tournamentId) return;

    setIsSettingOg(true);
    setHasOgError(false);
    setStatusMessage(dict.cards.settingOg);

    try {
      const blob = await exportCanvasToWebp(canvas, 0.85);

      if (matchId && activeType !== "CHAMPION") {
        // 1. Get Match Presigned URL
        const presignRes = await fetch(
          `/api/tournaments/${tournamentId}/matches/${matchId}/og-presign`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
          }
        );

        if (!presignRes.ok) {
          throw new Error("Presign request failed");
        }

        const presignData = await presignRes.json();
        const { uploadUrl, publicUrl } = presignData;

        // 2. Upload WebP to Cloudflare R2
        const uploadRes = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": "image/webp" },
          body: blob,
        });

        if (!uploadRes.ok) {
          throw new Error("R2 upload failed");
        }

        // 3. Save CDN URL to Match.ogImageUrl
        const saveRes = await fetch(
          `/api/tournaments/${tournamentId}/matches/${matchId}/og-image`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ogImageUrl: publicUrl }),
          }
        );

        if (!saveRes.ok) {
          throw new Error("Saving OG image URL failed");
        }

        setOgSuccess(true);
        setStatusMessage(dict.cards.ogSetSuccess);
      } else {
        // Tournament-level OG upload (Champion card or tournament banner)
        const presignRes = await fetch(
          `/api/tournaments/${tournamentId}/og-presign`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
          }
        );

        if (!presignRes.ok) {
          throw new Error("Tournament presign failed");
        }

        const { uploadUrl, publicUrl } = await presignRes.json();

        const uploadRes = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": "image/webp" },
          body: blob,
        });

        if (!uploadRes.ok) {
          throw new Error("R2 upload failed");
        }

        const saveRes = await fetch(`/api/tournaments/${tournamentId}/og-image`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ogImageUrl: publicUrl }),
        });

        if (!saveRes.ok) {
          throw new Error("Saving Tournament OG image URL failed");
        }

        setOgSuccess(true);
        setStatusMessage(dict.cards.ogSetSuccess);
      }
    } catch (err) {
      console.error("Failed to set OG image:", err);
      setHasOgError(true);
      setStatusMessage("সোশ্যাল প্রিভিউ আপলোড করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setIsSettingOg(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150">
      {/* Hidden 1200x630 HTML5 Canvas */}
      <canvas
        ref={canvasRef}
        width={1200}
        height={630}
        className="hidden"
        style={{ display: "none" }}
      />

      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Sparkles className="size-5 text-emerald-600" />
            <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-slate-100">
              {activeType === "FIXTURE" && dict.cards.fixtureCardTitle}
              {activeType === "DAY_FIXTURES" && dict.cards.dayFixtureListTitle}
              {activeType === "RESULT" && dict.cards.resultCardTitle}
              {activeType === "CHAMPION" && dict.cards.championCardTitle}
              {activeType === "POINTS_TABLE" && (dict.pointsTable.title || "পয়েন্টস টেবিল")}
              {activeType === "PLAYER" && dict.playerCard.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 min-h-[44px] min-w-[44px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center"
            aria-label={dict.common.close}
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Type Switcher Tabs (if multiple card types available) */}
        {availableTypes.length > 1 && (
          <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 px-4 pt-2 gap-2 overflow-x-auto">
            {fixtureData && (
              <button
                type="button"
                onClick={() => setSelectedType("FIXTURE")}
                className={`min-h-[44px] px-3 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 whitespace-nowrap ${
                  activeType === "FIXTURE"
                    ? "border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {dict.cards.fixtureCardBtn}
              </button>
            )}
            {resultData && (
              <button
                type="button"
                onClick={() => setSelectedType("RESULT")}
                className={`min-h-[44px] px-3 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 whitespace-nowrap ${
                  activeType === "RESULT"
                    ? "border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {dict.cards.resultCardBtn}
              </button>
            )}
            {championData && (
              <button
                type="button"
                onClick={() => setSelectedType("CHAMPION")}
                className={`min-h-[44px] px-3 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 whitespace-nowrap ${
                  activeType === "CHAMPION"
                    ? "border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {dict.cards.championCardBtn}
              </button>
            )}
            {pointsTableData && (
              <button
                type="button"
                onClick={() => setSelectedType("POINTS_TABLE")}
                className={`min-h-[44px] px-3 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 whitespace-nowrap ${
                  activeType === "POINTS_TABLE"
                    ? "border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {dict.pointsTable.pointsCardBtn || "পয়েন্টস টেবিল কার্ড"}
              </button>
            )}
            {playerData && (
              <button
                type="button"
                onClick={() => setSelectedType("PLAYER")}
                className={`min-h-[44px] px-3 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 whitespace-nowrap ${
                  activeType === "PLAYER"
                    ? "border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {dict.playerCard.tabTitle}
              </button>
            )}
          </div>
        )}

        {/* Card Canvas Visual Preview Container */}
        <div className="p-4 sm:p-5 flex-1 overflow-y-auto flex flex-col items-center justify-center bg-slate-950/60">
          <div className="w-full aspect-[1200/630] rounded-xl overflow-hidden border border-slate-800 shadow-lg relative bg-neutral-900 flex items-center justify-center">
            {isRendering || !dataUrl ? (
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Loader2 className="size-8 animate-spin text-emerald-500" />
                <span className="text-xs font-semibold">{dict.cards.generatingCard}</span>
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dataUrl}
                alt="Bangla Share Card"
                className="w-full h-full object-contain"
              />
            )}
          </div>

          {statusMessage && (
            <div
              className={`mt-3 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5 border ${
                ogSuccess
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800"
              }`}
            >
              {ogSuccess && <CheckCircle2 className="size-3.5" />}
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {/* Action Buttons Toolbar */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {/* ONE Solid Emerald Primary Submit Button: 1-Tap Download */}
            <button
              type="button"
              onClick={handleDownload}
              disabled={isRendering || isDownloading}
              className="flex min-h-[44px] items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-xs transition-colors disabled:opacity-50 active:scale-[0.99]"
            >
              {isDownloading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              <span>{dict.cards.downloadCard}</span>
            </button>

            {/* Direct WhatsApp Share (Calm Outline) */}
            <button
              type="button"
              onClick={() => handleShare(true)}
              disabled={isRendering}
              className="flex min-h-[44px] items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-colors disabled:opacity-50"
            >
              <Send className="size-4 text-emerald-600" />
              <span>{dict.cards.shareWhatsApp}</span>
            </button>

            {/* Native Web Share (Calm Outline) */}
            <button
              type="button"
              onClick={() => handleShare(false)}
              disabled={isRendering}
              className="col-span-2 sm:col-span-1 flex min-h-[44px] items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-colors disabled:opacity-50"
            >
              <Share2 className="size-4 text-slate-600 dark:text-slate-400" />
              <span>{dict.cards.shareNative}</span>
            </button>
          </div>

          {/* Staff-Only R2 OG Upload Button with InfoHint */}
          {isStaff && tournamentId && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <button
                type="button"
                onClick={handleSetAsOgImage}
                disabled={isRendering || isSettingOg}
                className="flex-1 flex min-h-[44px] items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm shadow-2xs transition-colors disabled:opacity-50"
              >
                {isSettingOg ? (
                  <Loader2 className="size-4 animate-spin text-emerald-600" />
                ) : hasOgError ? (
                  <RotateCcw className="size-4 text-amber-600" />
                ) : (
                  <UploadCloud className="size-4 text-emerald-600" />
                )}
                <span>{hasOgError ? dict.common.retry : dict.cards.setAsOg}</span>
              </button>
              <InfoHint content={dict.cards.socialPreviewHint} label={dict.cards.socialPreviewInfoLabel} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
