"use client";

import React, { useState, useSyncExternalStore, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import {
  Shield,
  UserCheck,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  Lock,
  Users,
  ChevronRight,
  ArrowRight,
  Sparkles,
  Trophy,
  Download,
  Share2,
  Send,
  CreditCard,
  Loader2,
} from "lucide-react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { formatDigits } from "@/lib/i18n/config";
import { detectEmbeddedWebView, getAndroidChromeIntentUrl } from "@/lib/webview";
import { TeamJoinDetails } from "@/lib/team/team-service";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InfoHint } from "@/components/ui/info-hint";
import { cn } from "@/lib/utils";
import { PlayerPhotoUploader } from "@/components/player/player-photo-uploader";
import {
  PlayerOfficialCardData,
  renderPlayerCardToCanvas,
  exportCanvasToWebp,
  exportCanvasToDataUrl,
  downloadWebpBlob,
} from "@/lib/cards/canvas-card";
import { ShareCardModal } from "@/components/cards/share-card-modal";
import { trackPublicEvent } from "@/lib/analytics/analytics-client";

interface UserPlayerProfile {
  id: string;
  name: string;
  khelaghorId: string;
  playingRole: string;
  photoUrl: string | null;
  area: string | null;
}

interface PlayerJoinShellProps {
  joinCode: string;
  teamData: TeamJoinDetails;
  initialUserAgent?: string;
  userPlayer: UserPlayerProfile | null;
  isLoggedIn: boolean;
}

const PLAYING_ROLES = [
  { value: "ALL_ROUNDER", label: "অলরাউন্ডার" },
  { value: "BATTER", label: "ব্যাটার" },
  { value: "BOWLER", label: "বোলার" },
  { value: "WICKET_KEEPER", label: "উইকেটকিপার" },
] as const;

const BATTING_STYLES = [
  { value: "RIGHT_HAND", label: "ডানহাতি" },
  { value: "LEFT_HAND", label: "বাঁহাতি" },
] as const;

const BOWLING_STYLES = [
  { value: "FAST", label: "পেস / ফাস্ট" },
  { value: "MEDIUM", label: "মিডিয়াম পেস" },
  { value: "SPIN", label: "স্পিন" },
  { value: "UNDERARM", label: "আন্ডারআর্ম" },
] as const;

export function PlayerJoinShell({
  joinCode,
  teamData,
  initialUserAgent,
  userPlayer,
  isLoggedIn,
}: PlayerJoinShellProps) {
  const dict = useDict();
  const locale = useLocale();
  const { team, tournament, squad, isLocked, maxPlayers } = teamData;
  const isSquadFull = squad.length >= maxPlayers;

  // Form State
  const [name, setName] = useState(userPlayer?.name ?? "");
  const [playingRole, setPlayingRole] = useState(
    userPlayer?.playingRole ?? "ALL_ROUNDER"
  );
  const [area, setArea] = useState(userPlayer?.area ?? "");
  const [jerseyNo, setJerseyNo] = useState("");
  const [battingStyle, setBattingStyle] = useState("");
  const [bowlingStyle, setBowlingStyle] = useState("");
  const [isMinor, setIsMinor] = useState(false);
  const [khelaghorId, setKhelaghorId] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [joinedResult, setJoinedResult] = useState<{
    memberId: string;
    player: {
      id: string;
      name: string;
      khelaghorId: string;
      photoUrl?: string | null;
      playingRole?: string;
      battingStyle?: string | null;
      bowlingStyle?: string | null;
      isMinor?: boolean;
      hidePhotoPublicly?: boolean;
      area?: string | null;
      jerseyNo?: number | null;
    };
    team?: {
      id: string;
      name: string;
    };
    tournament?: {
      id: string;
      name: string;
      slug: string;
    };
  } | null>(null);

  // Player Card Canvas & Modal State
  const playerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playerCardDataUrl, setPlayerCardDataUrl] = useState<string | null>(null);
  const [isPlayerCardRendering, setIsPlayerCardRendering] = useState(false);
  const [isDownloadingCard, setIsDownloadingCard] = useState(false);
  const [cardStatusMessage, setCardStatusMessage] = useState<string | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [selectedSquadPlayerCard, setSelectedSquadPlayerCard] =
    useState<PlayerOfficialCardData | null>(null);

  // Construct official player card data
  const playerCardData = useMemo<PlayerOfficialCardData | null>(() => {
    if (!joinedResult) return null;
    return {
      playerName: joinedResult.player.name,
      khelaghorId: joinedResult.player.khelaghorId,
      photoUrl: joinedResult.player.photoUrl,
      isMinor: joinedResult.player.isMinor ?? isMinor,
      hidePhotoPublicly: joinedResult.player.hidePhotoPublicly ?? isMinor,
      playingRole: joinedResult.player.playingRole ?? playingRole,
      battingStyle: joinedResult.player.battingStyle ?? battingStyle,
      bowlingStyle: joinedResult.player.bowlingStyle ?? bowlingStyle,
      jerseyNo:
        joinedResult.player.jerseyNo ??
        (jerseyNo ? parseInt(jerseyNo, 10) : undefined),
      teamName: joinedResult.team?.name ?? team.name,
      tournamentName: joinedResult.tournament?.name ?? tournament.name,
      area: joinedResult.player.area ?? area,
    };
  }, [
    joinedResult,
    isMinor,
    playingRole,
    battingStyle,
    bowlingStyle,
    jerseyNo,
    team.name,
    tournament.name,
    area,
  ]);

  // Render player card onto hidden canvas whenever playerCardData changes
  useEffect(() => {
    if (!playerCardData) return;
    const canvas = playerCanvasRef.current;
    if (!canvas) return;

    let isMounted = true;
    setIsPlayerCardRendering(true);

    renderPlayerCardToCanvas(canvas, playerCardData)
      .then(() => {
        if (isMounted) {
          const url = exportCanvasToDataUrl(canvas, 0.88);
          setPlayerCardDataUrl(url);
        }
      })
      .catch((err) => {
        console.error("Player card canvas render error:", err);
      })
      .finally(() => {
        if (isMounted) {
          setIsPlayerCardRendering(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [playerCardData]);

  // 1-Tap Download WebP (<200 KB)
  const handleDownloadPlayerCard = async () => {
    const canvas = playerCanvasRef.current;
    if (!canvas || !playerCardData) return;

    trackPublicEvent({
      eventName: "card_downloaded",
      tournamentId: tournament.id,
      cardType: "PLAYER",
    });

    setIsDownloadingCard(true);
    try {
      const blob = await exportCanvasToWebp(canvas, 0.85);
      const filename = `khelaghor-player-${playerCardData.khelaghorId || "card"}`;
      downloadWebpBlob(blob, filename);
      setCardStatusMessage(dict.playerCard.downloadSuccess);
      setTimeout(() => setCardStatusMessage(null), 3000);
    } catch (err) {
      console.error("Player card download failed:", err);
    } finally {
      setIsDownloadingCard(false);
    }
  };

  // WhatsApp Share Flow
  const handleSharePlayerCardWhatsApp = () => {
    if (!playerCardData) return;

    trackPublicEvent({
      eventName: "share_tapped",
      tournamentId: tournament.id,
      cardType: "PLAYER",
      shareTarget: "whatsapp",
    });

    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    const shareText = dict.playerCard.shareTemplate(
      playerCardData.playerName,
      playerCardData.khelaghorId,
      playerCardData.playingRole,
      playerCardData.teamName || undefined
    );

    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(
      `${shareText}\n${shareUrl}`
    )}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  // WebView detection on client
  const isWebView = useSyncExternalStore(
    () => () => {},
    () =>
      typeof window !== "undefined"
        ? detectEmbeddedWebView(window.navigator.userAgent).isWebView
        : detectEmbeddedWebView(initialUserAgent).isWebView,
    () => detectEmbeddedWebView(initialUserAgent).isWebView
  );

  const detectedAppName = useSyncExternalStore(
    () => () => {},
    () =>
      typeof window !== "undefined"
        ? detectEmbeddedWebView(window.navigator.userAgent).appName
        : detectEmbeddedWebView(initialUserAgent).appName,
    () => detectEmbeddedWebView(initialUserAgent).appName
  );

  // Handle Copy Link
  const handleCopyLink = async () => {
    try {
      const url = typeof window !== "undefined" ? window.location.href : "";
      if (url) {
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
      }
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  // Submit Handler
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loading) return;

    setLoading(true);
    setErrorMessage(null);

    try {
      const payload = userPlayer
        ? {
            name: userPlayer.name,
            playingRole: userPlayer.playingRole,
            jerseyNo: jerseyNo ? parseInt(jerseyNo, 10) : undefined,
          }
        : {
            name: name.trim(),
            playingRole,
            area: area.trim() || undefined,
            jerseyNo: jerseyNo ? parseInt(jerseyNo, 10) : undefined,
            battingStyle: battingStyle || undefined,
            bowlingStyle: bowlingStyle || undefined,
            isMinor,
            khelaghorId: khelaghorId.trim() || undefined,
          };

      const res = await fetch(`/api/join/${joinCode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || dict.common.error);
      }

      setJoinedResult(data);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : dict.common.error
      );
    } finally {
      setLoading(false);
    }
  };

  // Check if current user is already in squad
  const isAlreadyEnrolled = userPlayer
    ? squad.some((s) => s.player.id === userPlayer.id)
    : false;

  const chromeIntentUrl =
    typeof window !== "undefined"
      ? getAndroidChromeIntentUrl(window.location.href)
      : "";

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-slate-950 py-6 px-3 sm:px-4 font-sans">
      <div className="mx-auto max-w-lg space-y-4">
        {/* 1. In-App WebView Detection Banner (Safety Warning kept visible) */}
        {isWebView && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 space-y-3 text-xs text-amber-950 dark:text-amber-200">
            <div className="flex items-center gap-2 font-bold text-sm text-amber-900 dark:text-amber-300">
              <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {dict.playerJoin.webviewWarningTitle(
                  detectedAppName || "In-App"
                )}
              </span>
            </div>
            <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80 leading-relaxed">
              {dict.playerJoin.webviewWarningDesc}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {chromeIntentUrl && (
                <a
                  href={chromeIntentUrl}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "h-9 text-xs font-semibold gap-1.5 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200"
                  )}
                >
                  <ExternalLink className="size-3.5" />
                  <span>{dict.playerJoin.openInExternalBrowser}</span>
                </a>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyLink}
                className="h-9 text-xs font-semibold gap-1.5 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200"
              >
                {copiedLink ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span>{dict.playerJoin.inviteLinkCopied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>{dict.playerJoin.copyInviteLink}</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <LanguageToggle />
        </div>

        {/* 2. Team Branding Card (Crisp white surface, minimal subtle borders) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-xs font-bold border border-emerald-200 dark:border-emerald-800">
            <Trophy className="size-3.5" />
            <span>{tournament.name}</span>
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 flex items-center justify-center gap-2">
              <span
                className="size-4 rounded-full shrink-0"
                style={{ backgroundColor: team.themeColor || "#16a34a" }}
              />
              <span>{team.name}</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {dict.playerJoin.subheading(team.name, tournament.name)}
            </p>
          </div>

          <div className="flex items-center justify-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1">
              <Users className="size-3.5 text-slate-400" />
              <span>
                স্কোয়াড: {formatDigits(squad.length, locale)} /{" "}
                {formatDigits(maxPlayers, locale)} জন
              </span>
            </div>
            {team.captainName && (
              <div className="flex items-center gap-1">
                <Shield className="size-3.5 text-slate-400" />
                <span>অধিনায়ক: {team.captainName}</span>
              </div>
            )}
          </div>
        </div>

        {/* 3. Joined Success View (ONE solid emerald primary button, subtle secondary actions) */}
        {joinedResult ? (
          <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-6 shadow-xs text-center space-y-4">
            <div className="size-14 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-xs">
              <Sparkles className="size-7" />
            </div>

            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {dict.playerJoin.joinSuccessTitle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {dict.playerJoin.joinSuccessDesc(team.name)}
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3 inline-block mx-auto text-center space-y-0.5">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                {dict.playerJoin.khelaghorIdBadge}
              </span>
              <span className="text-base font-black font-mono text-emerald-700 dark:text-emerald-400 tracking-wider">
                {joinedResult.player.khelaghorId}
              </span>
            </div>

            {/* 1:1 Photo Cropper & Direct R2 Uploader */}
            <div className="py-2 flex flex-col items-center border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
                {dict.photoUpload.uploadPhotoTitle}
              </span>
              <PlayerPhotoUploader
                playerId={joinedResult.player.id}
                currentPhotoUrl={joinedResult.player.photoUrl}
                playerName={joinedResult.player.name}
                isMinor={isMinor}
                teamJoinCode={joinCode}
                size="lg"
                onPhotoUploaded={(url) => {
                  setJoinedResult((prev) =>
                    prev
                      ? {
                          ...prev,
                          player: { ...prev.player, photoUrl: url },
                        }
                      : null
                  );
                }}
              />
            </div>

            {/* Hidden 1200x630 HTML5 Canvas for instant player card rendering */}
            <canvas
              ref={playerCanvasRef}
              width={1200}
              height={630}
              className="hidden"
              style={{ display: "none" }}
            />

            {/* Instant Official Bangla Player Card Showcase */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 text-left">
              <div className="space-y-0.5 text-center">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-center gap-1.5">
                  <CreditCard className="size-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{dict.playerCard.previewTitle}</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {dict.playerCard.previewSubtitle}
                </p>
              </div>

              {/* 1200x630 Card Visual Preview */}
              <div className="w-full aspect-[1200/630] rounded-xl overflow-hidden border border-emerald-500/30 bg-neutral-900 shadow-md relative flex items-center justify-center">
                {isPlayerCardRendering || !playerCardDataUrl ? (
                  <div className="flex flex-col items-center gap-2 text-slate-400">
                    <Loader2 className="size-7 animate-spin text-emerald-500" />
                    <span className="text-xs font-semibold">{dict.playerCard.generating}</span>
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={playerCardDataUrl}
                    alt={dict.playerCard.title}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>

              {cardStatusMessage && (
                <div className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-2.5 text-xs font-bold flex items-center justify-center gap-1.5">
                  <Check className="size-3.5 text-emerald-600" />
                  <span>{cardStatusMessage}</span>
                </div>
              )}

              {/* Action Toolbar: ONE solid emerald primary + subtle outline secondary */}
              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  onClick={handleDownloadPlayerCard}
                  disabled={isPlayerCardRendering || isDownloadingCard}
                  className="w-full h-12 text-sm font-bold gap-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs cursor-pointer"
                >
                  {isDownloadingCard ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Download className="size-4" />
                  )}
                  <span>{dict.playerCard.downloadCardBtn}</span>
                </Button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSharePlayerCardWhatsApp}
                    disabled={isPlayerCardRendering}
                    className="w-full h-11 text-xs font-semibold gap-2 rounded-xl border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Send className="size-3.5" />
                    <span>{dict.playerCard.shareCardWhatsApp}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsShareModalOpen(true)}
                    disabled={isPlayerCardRendering}
                    className="w-full h-11 text-xs font-semibold gap-1.5 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Share2 className="size-3.5" />
                    <span>{dict.playerCard.viewModalBtn}</span>
                  </Button>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <Link
                href={`/t/${tournament.slug}`}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "w-full h-11 text-xs font-semibold gap-1.5 border-slate-200 dark:border-slate-700 rounded-xl"
                )}
              >
                <span>{dict.playerJoin.viewTournamentBtn}</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        ) : isAlreadyEnrolled ? (
          /* 4. Already Enrolled State (Zero badge clutter) */
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3 shadow-xs">
            <div className="size-12 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center mx-auto">
              <UserCheck className="size-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {dict.playerJoin.alreadyInSquad}
              </h2>
              <p className="text-xs text-slate-500">
                {dict.playerJoin.alreadyInSquadDesc}
              </p>
            </div>
            <Link
              href="#squad-list"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-10 text-xs font-semibold gap-1.5 border-slate-200 dark:border-slate-700 rounded-xl"
              )}
            >
              <span>{dict.playerJoin.viewSquadBtn}</span>
              <ChevronRight className="size-4" />
            </Link>
          </div>
        ) : isLocked ? (
          /* 5. Squad Locked State (Safety Rule: Notice kept clearly visible) */
          <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/40 rounded-2xl p-6 text-center space-y-3 shadow-xs">
            <div className="size-12 rounded-full bg-rose-50 dark:bg-rose-950 text-rose-600 flex items-center justify-center mx-auto">
              <Lock className="size-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {dict.playerJoin.squadLocked}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {dict.playerJoin.squadLockedDesc}
              </p>
            </div>
            <Link
              href={`/t/${tournament.slug}`}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-10 text-xs font-semibold border-slate-200 dark:border-slate-700 rounded-xl"
              )}
            >
              <span>{dict.playerJoin.viewTournamentBtn}</span>
            </Link>
          </div>
        ) : isSquadFull ? (
          /* 6. Squad Full State (Safety Rule: Notice kept clearly visible) */
          <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/40 rounded-2xl p-6 text-center space-y-3 shadow-xs">
            <div className="size-12 rounded-full bg-amber-50 dark:bg-amber-950 text-amber-600 flex items-center justify-center mx-auto">
              <Users className="size-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {dict.playerJoin.squadFull}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {dict.playerJoin.squadFullDesc(formatDigits(maxPlayers, locale))}
              </p>
            </div>
            <Link
              href="#squad-list"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-10 text-xs font-semibold border-slate-200 dark:border-slate-700 rounded-xl"
              )}
            >
              <span>{dict.playerJoin.viewSquadBtn}</span>
            </Link>
          </div>
        ) : userPlayer ? (
          /* 7. Case A: 1-Tap Join for Returning Player (ONE solid emerald button) */
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <PlayerPhotoUploader
                playerId={userPlayer.id}
                currentPhotoUrl={userPlayer.photoUrl}
                playerName={userPlayer.name}
                teamJoinCode={joinCode}
                canEdit={true}
                size="sm"
              />
              <div className="space-y-0.5 min-w-0">
                <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wide block">
                  {dict.playerJoin.welcomeReturning(userPlayer.name)}
                </span>
                <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">
                  {userPlayer.name}
                </h3>
                <span className="text-xs font-mono text-slate-500 block">
                  {userPlayer.khelaghorId} • {userPlayer.playingRole}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              {dict.playerJoin.returningDesc}
            </p>

            {/* Optional Jersey Number */}
            <div className="space-y-1">
              <label htmlFor="oneTapJersey" className="text-xs font-semibold">
                {dict.playerJoin.jerseyNoLabel}
              </label>
              <Input
                id="oneTapJersey"
                type="number"
                placeholder={dict.playerJoin.jerseyNoPlaceholder}
                value={jerseyNo}
                onChange={(e) => setJerseyNo(e.target.value)}
                min="0"
                max="999"
                className="h-11 text-sm rounded-xl"
              />
            </div>

            {errorMessage && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-800 dark:text-rose-300">
                {errorMessage}
              </div>
            )}

            <Button
              type="button"
              onClick={() => handleSubmit()}
              disabled={loading}
              className="w-full h-12 text-sm font-bold gap-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs cursor-pointer"
            >
              <UserCheck className="size-4" />
              <span>
                {loading
                  ? dict.playerJoin.joining
                  : dict.playerJoin.oneTapJoinBtn}
              </span>
            </Button>
          </div>
        ) : (
          /* 8. Case B: New Player Form (InfoHint, >=44px tap targets, single emerald submit) */
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            {/* Google 1-Tap Sign In prompt if not logged in and not in restricted WebView */}
            {!isLoggedIn && !isWebView && (
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl p-3.5 text-center space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  {dict.playerJoin.loginWithGooglePrompt}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => signIn("google")}
                  className="h-10 w-full font-semibold text-xs gap-2 border-slate-300 dark:border-slate-600 rounded-xl hover:bg-white"
                >
                  <svg className="size-3.5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>{dict.playerJoin.loginWithGoogleBtn}</span>
                </Button>
                <div className="relative flex py-1 items-center">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                  <span className="flex-shrink mx-2 text-[10px] text-slate-400 uppercase">
                    {dict.playerJoin.orFillForm}
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Name */}
              <div className="space-y-1">
                <label htmlFor="playerName" className="text-xs font-semibold text-foreground">
                  {dict.playerJoin.nameLabel}
                </label>
                <Input
                  id="playerName"
                  placeholder={dict.playerJoin.namePlaceholder}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={60}
                  className="h-11 text-sm rounded-xl"
                />
              </div>

              {/* Playing Role */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {dict.playerJoin.roleLabel}
                  </label>
                  <InfoHint
                    content="দলে আপনার প্রধান ভূমিকা নির্বাচন করুন (যেমন: অলরাউন্ডার, ব্যাটার, বোলার অথবা উইকেটকিপার)।"
                    label="খেলোয়াড় ভূমিকা তথ্য"
                    side="top"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PLAYING_ROLES.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setPlayingRole(r.value)}
                      className={cn(
                        "h-11 min-h-[44px] px-3 rounded-xl border text-xs font-semibold transition-all text-left flex items-center justify-between cursor-pointer",
                        playingRole === r.value
                          ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500"
                          : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      )}
                    >
                      <span>{r.label}</span>
                      {playingRole === r.value && (
                        <Check className="size-3.5 text-emerald-600" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Area & Jersey No */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="playerArea" className="text-xs font-semibold text-foreground">
                    {dict.playerJoin.areaLabel}
                  </label>
                  <Input
                    id="playerArea"
                    placeholder={dict.playerJoin.areaPlaceholder}
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    maxLength={60}
                    className="h-11 text-sm rounded-xl"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="playerJersey" className="text-xs font-semibold text-foreground">
                    {dict.playerJoin.jerseyNoLabel}
                  </label>
                  <Input
                    id="playerJersey"
                    type="number"
                    placeholder={dict.playerJoin.jerseyNoPlaceholder}
                    value={jerseyNo}
                    onChange={(e) => setJerseyNo(e.target.value)}
                    min="0"
                    max="999"
                    className="h-11 text-sm rounded-xl"
                  />
                </div>
              </div>

              {/* Batting & Bowling Styles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      {dict.playerJoin.battingStyleLabel}
                    </label>
                    <InfoHint
                      content="ব্যাটিং ও বোলিং স্টাইল ঐচ্ছিক — এগুলো আপনার ডিজিটাল প্লেয়ার কার্ড ও ম্যাচ স্কোরকার্ডে প্রদর্শিত হবে।"
                      label="খেলার ধরন তথ্য"
                      side="top"
                    />
                  </div>
                  <select
                    value={battingStyle}
                    onChange={(e) => setBattingStyle(e.target.value)}
                    className="w-full h-11 rounded-xl border border-input bg-background px-3 text-sm shadow-xs transition-colors"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {BATTING_STYLES.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {dict.playerJoin.bowlingStyleLabel}
                  </label>
                  <select
                    value={bowlingStyle}
                    onChange={(e) => setBowlingStyle(e.target.value)}
                    className="w-full h-11 rounded-xl border border-input bg-background px-3 text-sm shadow-xs transition-colors"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {BOWLING_STYLES.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Under-18 Checkbox (Safety Rule: Critical privacy notice kept clearly visible) */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  checked={isMinor}
                  onChange={(e) => setIsMinor(e.target.checked)}
                  className="mt-0.5 size-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <div className="space-y-0.5 text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    {dict.playerJoin.isMinorLabel}
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    {dict.playerJoin.isMinorDesc}
                  </span>
                  {isMinor && (
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 block">
                      {dict.playerJoin.isMinorNotice}
                    </span>
                  )}
                </div>
              </label>

              {/* Existing Khelaghor ID (Optional with InfoHint) */}
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="existingId"
                    className="text-xs font-semibold text-muted-foreground"
                  >
                    {dict.playerJoin.existingKhelaghorIdLabel}
                  </label>
                  <InfoHint
                    content="পূর্বে ব্যবহৃত খেলাঘর আইডি (যেমন: KG-1042K) থাকলে লিখুন। পূর্বের সব রেকর্ড নতুন দলের সাথে যুক্ত হবে।"
                    label="খেলাঘর আইডি তথ্য"
                    side="top"
                  />
                </div>
                <Input
                  id="existingId"
                  placeholder={dict.playerJoin.existingKhelaghorIdPlaceholder}
                  value={khelaghorId}
                  onChange={(e) => setKhelaghorId(e.target.value.toUpperCase())}
                  maxLength={15}
                  className="h-11 text-sm font-mono uppercase rounded-xl"
                />
              </div>

              {errorMessage && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-800 dark:text-rose-300">
                  {errorMessage}
                </div>
              )}

              {/* ONE solid emerald primary submit button */}
              <Button
                type="submit"
                disabled={loading || !name.trim()}
                className="w-full h-12 text-sm font-bold gap-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs cursor-pointer"
              >
                <span>
                  {loading
                    ? dict.playerJoin.joining
                    : dict.playerJoin.submitJoinBtn}
                </span>
                <ChevronRight className="size-4" />
              </Button>
            </form>
          </div>
        )}

        {/* 9. Current Squad Members preview */}
        {squad.length > 0 && !joinedResult && (
          <div id="squad-list" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs">
            <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
              <span>দলের বর্তমান স্কোয়াড ({formatDigits(squad.length, locale)} জন)</span>
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {squad.map((item, idx) => (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-400 text-[11px] w-4">
                      {formatDigits(idx + 1, locale)}.
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {item.player.name}
                    </span>
                    {item.isCaptain && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        অধিনায়ক
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500">
                      {item.player.playingRole}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSquadPlayerCard({
                          playerName: item.player.name,
                          khelaghorId: item.player.khelaghorId,
                          playingRole: item.player.playingRole,
                          battingStyle: item.player.battingStyle,
                          bowlingStyle: item.player.bowlingStyle,
                          teamName: team.name,
                          tournamentName: tournament.name,
                          jerseyNo: item.jerseyNo,
                          photoUrl: item.player.photoUrl,
                          isMinor: item.player.isMinor,
                          hidePhotoPublicly: item.player.hidePhotoPublicly,
                        });
                      }}
                      title={dict.playerCard.viewSquadCardBtn}
                      className="min-w-[44px] min-h-[44px] rounded-xl text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors inline-flex items-center justify-center gap-1 cursor-pointer"
                      aria-label={dict.playerCard.viewSquadCardBtn}
                    >
                      <CreditCard className="size-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Instant Official Player Card Share Modal for Joined Player */}
      {isShareModalOpen && playerCardData && (
        <ShareCardModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          tournamentSlug={tournament.slug}
          tournamentId={tournament.id}
          defaultType="PLAYER"
          playerData={playerCardData}
        />
      )}

      {/* Squad Member Official Player Card Share Modal */}
      {selectedSquadPlayerCard && (
        <ShareCardModal
          isOpen={Boolean(selectedSquadPlayerCard)}
          onClose={() => setSelectedSquadPlayerCard(null)}
          tournamentSlug={tournament.slug}
          tournamentId={tournament.id}
          defaultType="PLAYER"
          playerData={selectedSquadPlayerCard}
        />
      )}
    </div>
  );
}
