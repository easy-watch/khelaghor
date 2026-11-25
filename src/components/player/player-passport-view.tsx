"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import {
  Shield,
  ShieldCheck,
  Award,
  MapPin,
  CreditCard,
  Trophy,
  UserCheck,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import type { PublicPlayerPassport } from "@/lib/player/player-passport-service";
import type { PlayerOfficialCardData } from "@/lib/cards/canvas-card";
import { ShareCardModal } from "@/components/cards/share-card-modal";
import { ShareButton } from "@/components/public/share-button";
import { WebViewBanner } from "@/components/webview-banner";
import { InfoHint } from "@/components/ui/info-hint";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits, formatBanglaDate } from "@/lib/format/bangla";

export interface PassportAuthState {
  isLoggedIn: boolean;
  isOwnProfile: boolean;
  userHasOtherPlayer: boolean;
}

interface PlayerPassportViewProps {
  passport: PublicPlayerPassport;
  authState: PassportAuthState;
  initialUserAgent?: string;
}

function getRoleLabel(role: string): string {
  switch (role) {
    case "BATTER":
      return bn.playerCard.roleBatter;
    case "BOWLER":
      return bn.playerCard.roleBowler;
    case "WICKET_KEEPER":
      return bn.playerCard.roleWicketKeeper;
    case "ALL_ROUNDER":
    default:
      return bn.playerCard.roleAllRounder;
  }
}

function getBattingStyleLabel(style: string | null): string | null {
  if (style === "RIGHT_HAND") return bn.playerCard.rightHandBat;
  if (style === "LEFT_HAND") return bn.playerCard.leftHandBat;
  return null;
}

function getBowlingStyleLabel(style: string | null): string | null {
  if (style === "FAST") return bn.playerCard.fastBowl;
  if (style === "MEDIUM") return bn.playerCard.mediumBowl;
  if (style === "SPIN") return bn.playerCard.spinBowl;
  if (style === "UNDERARM") return bn.playerCard.underarmBowl;
  return null;
}

export function PlayerPassportView({
  passport,
  authState,
  initialUserAgent,
}: PlayerPassportViewProps) {
  const router = useRouter();
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);

  // Shadow Claiming State
  const [phoneInput, setPhoneInput] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [claimCodeInput, setClaimCodeInput] = useState("");
  const [claimMethod, setClaimMethod] = useState<"team" | "code">("team");
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState(false);

  const isPhotoHidden = passport.isMinor || passport.hidePhotoPublicly;
  const displayPhotoUrl = isPhotoHidden ? null : passport.photoUrl;

  const roleLabel = getRoleLabel(passport.playingRole);
  const battingLabel = getBattingStyleLabel(passport.battingStyle);
  const bowlingLabel = getBowlingStyleLabel(passport.bowlingStyle);

  const locationParts = [passport.area, passport.upazila, passport.district].filter(
    (part): part is string => Boolean(part && part.trim())
  );
  const locationText = locationParts.join(", ");

  const primaryTeam = passport.teams[0] ?? null;

  const bestBowlingText =
    passport.careerStats.bestBowlingWickets !== null &&
    passport.careerStats.bestBowlingRuns !== null
      ? `${toBengaliDigits(passport.careerStats.bestBowlingWickets)}/${toBengaliDigits(passport.careerStats.bestBowlingRuns)}`
      : "-";

  const highScoreText =
    passport.careerStats.highScore > 0
      ? `${toBengaliDigits(passport.careerStats.highScore)}${passport.careerStats.highScoreNotOut ? "*" : ""}`
      : toBengaliDigits(0);

  const playerCardData = useMemo<PlayerOfficialCardData>(() => {
    return {
      playerName: passport.name,
      khelaghorId: passport.khelaghorId,
      photoUrl: displayPhotoUrl,
      isMinor: passport.isMinor,
      hidePhotoPublicly: passport.hidePhotoPublicly,
      playingRole: roleLabel,
      battingStyle: battingLabel,
      bowlingStyle: bowlingLabel,
      jerseyNo: primaryTeam?.jerseyNo ?? null,
      teamName: primaryTeam?.teamName ?? null,
      tournamentName: primaryTeam?.tournamentName ?? null,
      area: passport.area,
      location: locationText || null,
      district: passport.district,
      stats: {
        matches: passport.careerStats.matchesPlayed,
        runs: passport.careerStats.runs,
        wickets: passport.careerStats.wickets,
        highScore: highScoreText,
        momCount: passport.careerStats.momCount,
      },
      badgeText: passport.isClaimed
        ? bn.playerPassport.verifiedBadge
        : bn.playerCard.cardBadge,
    };
  }, [
    passport,
    displayPhotoUrl,
    roleLabel,
    battingLabel,
    bowlingLabel,
    primaryTeam,
    locationText,
    highScoreText,
  ]);

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setIsClaiming(true);

    try {
      const payload = passport.requiresPhoneVerification
        ? { phone: phoneInput.trim() }
        : claimMethod === "code"
          ? { claimCode: claimCodeInput.trim() }
          : { teamJoinCode: joinCodeInput.trim(), phone: phoneInput.trim() };

      const res = await fetch(
        `/api/players/${encodeURIComponent(passport.khelaghorId)}/claim`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        setClaimError(data?.error || bn.playerPassport.verificationRequiredError);
        return;
      }

      setClaimSuccess(true);
      router.refresh();
    } catch {
      setClaimError(bn.playerPassport.verificationRequiredError);
    } finally {
      setIsClaiming(false);
    }
  };

  const showClaimBox =
    !passport.isClaimed &&
    !passport.isMinor &&
    !authState.userHasOtherPlayer &&
    !claimSuccess;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 overflow-x-hidden pb-12">
      <WebViewBanner initialUserAgent={initialUserAgent} />

      {/* Hero Passport Card */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
          {/* Avatar / U-18 Shield */}
          <div className="relative mx-auto flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-emerald-500/20 bg-emerald-50/50 shadow-inner dark:border-emerald-500/30 dark:bg-emerald-950/40 sm:mx-0 sm:h-28 sm:w-28">
            {displayPhotoUrl ? (
              <Image
                src={displayPhotoUrl}
                alt={passport.name}
                width={112}
                height={112}
                unoptimized
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Shield className="h-10 w-10" />
                {passport.isMinor && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                    {bn.playerCard.u18Tag}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Identity Info */}
          <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-50 px-3 py-1 font-mono text-xs font-bold tracking-wider text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                {passport.khelaghorId}
              </span>

              {passport.isClaimed || claimSuccess ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {bn.playerPassport.verifiedBadge}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  {bn.playerPassport.shadowBadge}
                </span>
              )}

              {authState.isOwnProfile && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800 dark:bg-sky-950/30 dark:text-sky-300">
                  <UserCheck className="h-3.5 w-3.5" />
                  {bn.playerPassport.ownProfileBadge}
                </span>
              )}
            </div>

            <h1 className="break-words text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {passport.name}
            </h1>

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground sm:justify-start">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">{roleLabel}</span>
              {battingLabel && (
                <>
                  <span className="text-muted-foreground/40">•</span>
                  <span>{battingLabel}</span>
                </>
              )}
              {bowlingLabel && (
                <>
                  <span className="text-muted-foreground/40">•</span>
                  <span>{bowlingLabel}</span>
                </>
              )}
            </div>

            {locationText && (
              <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground sm:justify-start">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="break-words">{locationText}</span>
              </p>
            )}
          </div>
        </div>

        {/* U-18 / Hidden Photo Privacy Notice */}
        {isPhotoHidden && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
            <Shield className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {passport.isMinor
                ? bn.playerPassport.u18PhotoHiddenNotice
                : bn.playerPassport.photoHiddenNotice}
            </span>
          </div>
        )}

        {/* Primary Action Buttons (>= 48px touch targets) */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setIsCardModalOpen(true)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-500 active:scale-[0.99]"
          >
            <CreditCard className="h-4 w-4 shrink-0" />
            <span>{bn.playerPassport.openCardBtn}</span>
          </button>

          <ShareButton
            title={`${passport.name} (${passport.khelaghorId}) — ${bn.playerPassport.pageTitle}`}
            text={bn.playerCard.shareTemplate(
              passport.name,
              passport.khelaghorId,
              roleLabel,
              primaryTeam?.teamName
            )}
            variant="outline"
            className="min-h-[48px] w-full justify-center border-slate-200 bg-white text-foreground hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
          />
        </div>
      </section>

      {/* Claim Success Banner */}
      {claimSuccess && (
        <section className="rounded-2xl border border-emerald-500/30 bg-emerald-50 p-4 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="font-bold">{bn.playerPassport.claimSuccessTitle}</h2>
              <p className="mt-0.5 text-sm opacity-90">
                {bn.playerPassport.claimSuccessDesc}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Minor Child Protection Notice */}
      {passport.isMinor && !passport.isClaimed && (
        <section className="rounded-2xl border border-sky-500/30 bg-sky-50/70 p-4 dark:bg-sky-950/20 sm:p-5">
          <div className="flex items-start gap-2.5">
            <Shield className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div>
              <h2 className="text-base font-bold text-foreground">
                {bn.playerPassport.u18ProtectedBadge}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {bn.playerPassport.minorClaimBlockedError}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Shadow Profile Claiming Box */}
      {showClaimBox && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="space-y-3">
            <div className="flex items-start gap-2.5">
              <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold text-foreground">
                  {bn.playerPassport.claimTitle}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {passport.requiresPhoneVerification
                    ? bn.playerPassport.claimDescPhone
                    : bn.playerPassport.claimDescJoinCode}
                </p>
              </div>
            </div>

            {!authState.isLoggedIn ? (
              <button
                type="button"
                onClick={() => signIn("google")}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-foreground shadow-xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 active:scale-[0.99]"
              >
                <UserCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{bn.playerPassport.claimLoginBtn}</span>
              </button>
            ) : (
              <form onSubmit={handleClaimSubmit} className="space-y-3">
                {passport.requiresPhoneVerification ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="claim-phone"
                      className="block text-sm font-medium text-foreground"
                    >
                      {bn.playerPassport.claimPhoneLabel}
                    </label>
                    <input
                      id="claim-phone"
                      type="tel"
                      inputMode="tel"
                      required
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder={bn.playerPassport.claimPhonePlaceholder}
                      className="min-h-[48px] w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setClaimMethod("team")}
                        className={`flex-1 rounded-lg py-2 text-xs font-semibold transition min-h-[36px] ${
                          claimMethod === "team"
                            ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        দলের কোড ও ফোন
                      </button>
                      <button
                        type="button"
                        onClick={() => setClaimMethod("code")}
                        className={`flex-1 rounded-lg py-2 text-xs font-semibold transition min-h-[36px] ${
                          claimMethod === "code"
                            ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {bn.playerPassport.claimCodeLabel}
                      </button>
                    </div>

                    {claimMethod === "team" ? (
                      <>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="claim-join-code"
                            className="block text-sm font-medium text-foreground"
                          >
                            {bn.playerPassport.claimJoinCodeLabel}
                          </label>
                          <input
                            id="claim-join-code"
                            type="text"
                            required
                            value={joinCodeInput}
                            onChange={(e) => setJoinCodeInput(e.target.value)}
                            placeholder={bn.playerPassport.claimJoinCodePlaceholder}
                            className="min-h-[48px] w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="claim-phone-bind"
                            className="block text-sm font-medium text-foreground"
                          >
                            {bn.playerPassport.claimPhoneLabel}
                          </label>
                          <input
                            id="claim-phone-bind"
                            type="tel"
                            inputMode="tel"
                            required
                            value={phoneInput}
                            onChange={(e) => setPhoneInput(e.target.value)}
                            placeholder={bn.playerPassport.claimPhonePlaceholder}
                            className="min-h-[48px] w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="claim-code"
                          className="block text-sm font-medium text-foreground"
                        >
                          {bn.playerPassport.claimCodeLabel}
                        </label>
                        <input
                          id="claim-code"
                          type="text"
                          required
                          value={claimCodeInput}
                          onChange={(e) => setClaimCodeInput(e.target.value)}
                          placeholder={bn.playerPassport.claimCodePlaceholder}
                          className="min-h-[48px] w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                        />
                      </div>
                    )}
                  </>
                )}

                {claimError && (
                  <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{claimError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isClaiming}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-500 disabled:opacity-60"
                >
                  {isClaiming ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{bn.playerPassport.claiming}</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>{bn.playerPassport.claimSubmitBtn}</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </section>
      )}

      {/* Aggregated Career Stats */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
            <Trophy className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>{bn.playerPassport.careerStatsTitle}</span>
          </h2>
          <InfoHint content="সকল টুর্নামেন্ট ও ম্যাচের সমন্বিত ক্যারিয়ার পারফরম্যান্স।" />
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <StatTile
            label={bn.playerPassport.statMatches}
            value={toBengaliDigits(passport.careerStats.matchesPlayed)}
          />
          <StatTile
            label={bn.playerPassport.statRuns}
            value={toBengaliDigits(passport.careerStats.runs)}
          />
          <StatTile
            label={bn.playerPassport.statHighScore}
            value={highScoreText}
          />
          <StatTile
            label={bn.playerPassport.statWickets}
            value={toBengaliDigits(passport.careerStats.wickets)}
          />
          <StatTile
            label={bn.playerPassport.statBestBowling}
            value={bestBowlingText}
          />
          <StatTile
            label={bn.playerPassport.statMom}
            value={toBengaliDigits(passport.careerStats.momCount)}
            highlight={passport.careerStats.momCount > 0}
          />
        </div>
      </section>

      {/* Recent Match Performances */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-foreground">
          <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span>{bn.playerPassport.recentMatchesTitle}</span>
        </h2>

        {passport.recentMatches.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {bn.playerPassport.noMatchesYet}
          </p>
        ) : (
          <div className="space-y-2.5">
            {passport.recentMatches.map((m) => (
              <Link
                key={m.matchId}
                href={`/m/${m.matchId}`}
                className="block min-h-[48px] rounded-xl border border-slate-200 bg-slate-50/50 p-3 transition hover:border-emerald-500/40 hover:bg-emerald-50/20 dark:border-slate-800 dark:bg-slate-800/30 dark:hover:bg-slate-800/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-muted-foreground">
                      {m.tournamentName} • {m.roundName}
                    </p>
                    <p className="truncate text-sm font-semibold text-foreground">
                      {m.teamName}
                      {m.opponentName ? ` vs ${m.opponentName}` : ""}
                    </p>
                  </div>

                  {m.isMom && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      <Award className="h-3 w-3" />
                      {bn.playerPassport.momTag}
                    </span>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {m.ballsFaced > 0 || m.runs > 0 ? (
                    <span>
                      {bn.playerPassport.battingLabel}{" "}
                      <strong className="text-foreground">
                        {toBengaliDigits(m.runs)}
                        {!m.isOut && m.ballsFaced > 0 ? "*" : ""}
                      </strong>{" "}
                      ({toBengaliDigits(m.ballsFaced)})
                    </span>
                  ) : null}

                  {m.ballsBowled > 0 || m.wickets > 0 ? (
                    <span>
                      {bn.playerPassport.bowlingLabel}{" "}
                      <strong className="text-foreground">
                        {toBengaliDigits(m.wickets)}/{toBengaliDigits(m.runsConceded)}
                      </strong>
                    </span>
                  ) : null}

                  {m.dateIso && (
                    <span className="ml-auto text-[11px]">
                      {formatBanglaDate(m.dateIso)}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Enrolled Teams / Tournaments */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <h2 className="mb-3 text-base font-bold text-foreground">
          {bn.playerPassport.teamsTitle}
        </h2>

        {passport.teams.length === 0 ? (
          <p className="py-3 text-center text-sm text-muted-foreground">
            {bn.playerPassport.noTeamsYet}
          </p>
        ) : (
          <div className="space-y-2">
            {passport.teams.map((t, idx) => (
              <Link
                key={`${t.tournamentSlug}-${idx}`}
                href={`/t/${t.tournamentSlug}`}
                className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 transition hover:border-emerald-500/40 hover:bg-emerald-50/20 dark:border-slate-800 dark:bg-slate-800/30 dark:hover:bg-slate-800/60"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {t.teamName}
                    {t.jerseyNo !== null && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        #{toBengaliDigits(t.jerseyNo)}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.tournamentName}
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        )}
      </section>

      <ShareCardModal
        isOpen={isCardModalOpen}
        onClose={() => setIsCardModalOpen(false)}
        defaultType="PLAYER"
        playerData={playerCardData}
      />
    </div>
  );
}

function StatTile({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-3 text-center ${
        highlight
          ? "border-emerald-500/30 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30"
          : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40"
      }`}
    >
      <p
        className={`text-lg font-bold tracking-tight sm:text-xl ${
          highlight ? "text-emerald-700 dark:text-emerald-400" : "text-foreground"
        }`}
      >
        {value}
      </p>
      <p className="mt-0.5 text-xs font-medium text-muted-foreground">{label}</p>
    </div>
  );
}
