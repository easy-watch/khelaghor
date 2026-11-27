"use client";

import React, { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import {
  KeyRound,
  Copy,
  Check,
  Trash2,
  Share2,
  X,
  PlusCircle,
  ShieldAlert,
  Clock,
  Lock,
} from "lucide-react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits, formatLocalizedDateTime } from "@/lib/i18n/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { InfoHint } from "@/components/ui/info-hint";

export interface ScorerPinLinkItem {
  id: string;
  tournamentId: string;
  label: string;
  role: string;
  scopedMatchId: string | null;
  pinExpiresAt: string | null;
  isActive: boolean;
  createdAt: string;
  /** Pre-computed at fetch time — never use Date.now() during render */
  isExpired?: boolean;
}

export interface MatchOptionItem {
  id: string;
  matchNo: number;
  roundName: string;
  teamAName: string;
  teamBName: string;
}

interface ScorerPinManagerProps {
  tournamentId: string;
  tournamentName: string;
  matches: MatchOptionItem[];
  defaultMatchId?: string | null;
  onClose: () => void;
}

type FetchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ok"; links: ScorerPinLinkItem[] }
  | { status: "error"; message: string };

type FetchAction =
  | { type: "fetch" }
  | { type: "ok"; links: ScorerPinLinkItem[] }
  | { type: "err"; message: string };

function fetchReducer(_prev: FetchState, action: FetchAction): FetchState {
  switch (action.type) {
    case "fetch":
      return { status: "loading" };
    case "ok":
      return { status: "ok", links: action.links };
    case "err":
      return { status: "error", message: action.message };
  }
}

export function ScorerPinManager({
  tournamentId,
  tournamentName,
  matches,
  defaultMatchId = null,
  onClose,
}: ScorerPinManagerProps) {
  const dict = useDict();
  const locale = useLocale();
  const [fetchState, dispatch] = useReducer(fetchReducer, { status: "idle" });

  const links: ScorerPinLinkItem[] =
    fetchState.status === "ok" ? fetchState.links : [];
  const loading = fetchState.status === "loading" || fetchState.status === "idle";
  const errorMsg: string | null =
    fetchState.status === "error" ? fetchState.message : null;

  const [label, setLabel] = useState("");
  const [scopedMatchId, setScopedMatchId] = useState<string>(defaultMatchId || "");
  const [expiresInHours, setExpiresInHours] = useState<string>("24");
  const [customPin, setCustomPin] = useState("");
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [createdSecret, setCreatedSecret] = useState<{
    staff: ScorerPinLinkItem;
    pin: string;
    linkToken: string;
    matchIdForUrl: string | null;
  } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);


  const fetchLinks = useCallback(async () => {
    dispatch({ type: "fetch" });
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/scorer-links`);
      const data = (await res.json()) as { links?: ScorerPinLinkItem[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? dict.common.error);
      const fetchedAt = Date.now();
      const enriched = (data.links ?? []).map((item) => ({
        ...item,
        isExpired: Boolean(item.pinExpiresAt && new Date(item.pinExpiresAt).getTime() <= fetchedAt),
      }));
      dispatch({ type: "ok", links: enriched });
    } catch (err) {
      dispatch({ type: "err", message: err instanceof Error ? err.message : dict.common.error });
    }
  }, [tournamentId, dict.common.error]);

  useEffect(() => {
    void fetchLinks();
  }, [fetchLinks]);

  const [mutationError, setMutationError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;

    setCreating(true);
    setMutationError(null);
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/scorer-links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim(),
          scopedMatchId: scopedMatchId || null,
          expiresInHours: expiresInHours ? Number(expiresInHours) : null,
          customPin: customPin.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || dict.common.error);
      }

      setCreatedSecret({
        staff: data.staff,
        pin: data.pin,
        linkToken: data.linkToken,
        matchIdForUrl: data.staff?.scopedMatchId || matches[0]?.id || null,
      });
      setLabel("");
      setCustomPin("");
      await fetchLinks();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : dict.common.error);
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (staffId: string) => {
    setRevokingId(staffId);
    setMutationError(null);
    try {
      const res = await fetch(
        `/api/tournaments/${tournamentId}/scorer-links/${staffId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || dict.common.error);
      }
      await fetchLinks();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : dict.common.error);
    } finally {
      setRevokingId(null);
    }
  };

  const buildShareText = () => {
    if (!createdSecret) return "";
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://khelaghor.app";
    const targetMatchId = createdSecret.matchIdForUrl;
    const url = targetMatchId
      ? `${origin}/scorer/${targetMatchId}?token=${encodeURIComponent(createdSecret.linkToken)}`
      : `${origin}/scorer/<MATCH_ID>?token=${encodeURIComponent(createdSecret.linkToken)}`;

    return `${tournamentName} — ${createdSecret.staff.label}\n${dict.scorerPin.pinCodeLabel} ${createdSecret.pin}\n${url}`;
  };

  const handleCopySecret = async () => {
    const text = buildShareText();
    if (!text || typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(text);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2500);
  };

  const handleShareWhatsApp = () => {
    const text = buildShareText();
    if (!text) return;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const matchLookup = useMemo(
    () => new Map(matches.map((m) => [m.id, m])),
    [matches]
  );

  const displayError = errorMsg ?? mutationError;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 w-full max-w-xl rounded-2xl shadow-xl p-4 sm:p-5 space-y-4 my-8">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <KeyRound className="size-5 text-emerald-600 shrink-0" />
              <span>{dict.scorerPin.managerTitle}</span>
              <InfoHint
                label={dict.scorerPin.managerHintLabel}
                content={dict.scorerPin.managerHintContent}
              />
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">{dict.scorerPin.managerDesc}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] p-0 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-xl"
          >
            <X className="size-5" />
          </Button>
        </div>

        {displayError && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <ShieldAlert className="size-4 text-rose-600 shrink-0" />
            <span>{displayError}</span>
          </div>
        )}

        {/* Newly Created Secret Box (Shown ONCE) */}
        {createdSecret && (
          <div className="rounded-xl border-2 border-emerald-500/80 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-emerald-950 dark:text-emerald-100">
                {dict.scorerPin.createdSuccessTitle}
              </span>
              <Badge className="bg-emerald-600 text-white text-xs">
                {createdSecret.staff.label}
              </Badge>
            </div>
            <p className="text-xs text-amber-900 dark:text-amber-200 bg-amber-100/80 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 rounded-lg px-2.5 py-1.5 font-medium">
              {dict.scorerPin.createdOnceWarning}
            </p>
            <div className="rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 p-3 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {dict.scorerPin.pinCodeLabel}
              </span>
              <span className="text-2xl font-black tracking-widest text-slate-900 dark:text-slate-100 font-mono">
                {createdSecret.pin}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleCopySecret}
                className="min-h-[44px] flex-1 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold gap-1.5 rounded-xl transition-colors"
              >
                {copiedSecret ? (
                  <Check className="size-4 text-emerald-500" />
                ) : (
                  <Copy className="size-4" />
                )}
                <span>{copiedSecret ? dict.scorerPin.copiedSuccess : dict.scorerPin.copyPinLinkBtn}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleShareWhatsApp}
                className="min-h-[44px] flex-1 border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-bold gap-1.5 rounded-xl transition-colors"
              >
                <Share2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                <span>{dict.scorerPin.shareWhatsAppBtn}</span>
              </Button>
            </div>
          </div>
        )}

        {/* Create New Scorer PIN-Link Form */}
        <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {dict.scorerPin.labelInput}
            </label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={dict.scorerPin.labelPlaceholder}
              required
              maxLength={60}
              className="min-h-[44px] bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {dict.scorerPin.scopeLabel}
                </label>
                <InfoHint
                  label={dict.scorerPin.scopeHintLabel}
                  content={dict.scorerPin.scopeHintContent}
                />
              </div>
              <select
                value={scopedMatchId}
                onChange={(e) => setScopedMatchId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                <option value="">{dict.scorerPin.scopeAllMatches}</option>
                {matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {dict.fixtures.matchNumber} {formatDigits(m.matchNo, locale)} ({m.teamAName} vs{" "}
                    {m.teamBName})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {dict.scorerPin.expiryLabel}
              </label>
              <select
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                <option value="6">{dict.scorerPin.expiry6h}</option>
                <option value="12">{dict.scorerPin.expiry12h}</option>
                <option value="24">{dict.scorerPin.expiry24h}</option>
                <option value="48">{dict.scorerPin.expiry48h}</option>
                <option value="">{dict.scorerPin.expiryNone}</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {dict.scorerPin.customPinLabel}
              </label>
              <InfoHint
                label={dict.scorerPin.customPinHintLabel}
                content={dict.scorerPin.customPinHintContent}
              />
            </div>
            <Input
              value={customPin}
              onChange={(e) => setCustomPin(e.target.value)}
              placeholder={dict.scorerPin.customPinPlaceholder}
              inputMode="numeric"
              maxLength={8}
              className="min-h-[44px] bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            />
          </div>

          <Button
            type="submit"
            disabled={creating || !label.trim()}
            className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 rounded-xl shadow-xs transition-colors"
          >
            <PlusCircle className="size-4" />
            {creating ? dict.scorerPin.generating : dict.scorerPin.generateBtn}
          </Button>
        </form>

        {/* Active & Revoked PIN-Links List */}
        <div className="space-y-2">
          <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
            {dict.scorerPin.activeLinksTitle}
          </h4>

          {loading ? (
            <div className="py-4 text-center text-xs text-slate-500">
              {dict.common.loading}
            </div>
          ) : links.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-5 text-center text-xs text-slate-500">
              {dict.scorerPin.noLinksYet}
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {links.map((item) => {
                const isExpired = item.isExpired ?? false;
                const scopedMatch = item.scopedMatchId
                  ? matchLookup.get(item.scopedMatchId)
                  : null;

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {item.label}
                        </span>
                        {!item.isActive ? (
                          <Badge className="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px]">
                            {dict.scorerPin.statusRevoked}
                          </Badge>
                        ) : isExpired ? (
                          <Badge className="bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[10px]">
                            {dict.scorerPin.statusExpired}
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 text-[10px]">
                            {dict.scorerPin.statusActive}
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Lock className="size-3 text-slate-400" />
                          {scopedMatch
                            ? `${dict.scorerPin.scopeMatchPrefix} ${dict.fixtures.matchNumber} ${formatDigits(scopedMatch.matchNo, locale)}`
                            : dict.scorerPin.scopeAllMatches}
                        </span>
                        {item.pinExpiresAt && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3 text-slate-400" />
                            {dict.scorerPin.expiresAtPrefix}{" "}
                            {formatLocalizedDateTime(item.pinExpiresAt, locale)}
                          </span>
                        )}
                      </div>
                    </div>

                    {item.isActive && !isExpired && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={revokingId === item.id}
                        onClick={() => handleRevoke(item.id)}
                        className="min-h-[40px] border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold gap-1 shrink-0 rounded-xl"
                      >
                        <Trash2 className="size-3.5" />
                        <span>
                          {revokingId === item.id
                            ? dict.scorerPin.revoking
                            : dict.scorerPin.revokeBtn}
                        </span>
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
