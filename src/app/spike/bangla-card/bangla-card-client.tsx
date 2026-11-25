"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { bn } from "@/lib/i18n/bn";
import {
  renderBanglaCardToCanvas,
  exportCanvasToWebp,
  TEST_CONJUNCTS,
  DEFAULT_CARD_DATA,
} from "@/lib/cards/canvas-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Download,
  CloudUpload,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Zap,
} from "lucide-react";
import Link from "next/link";

export default function BanglaCardSpikeClient() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [blobSizeKb, setBlobSizeKb] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{
    success: boolean;
    publicUrl?: string;
    key?: string;
    error?: string;
  } | null>(null);

  const [tournamentMeta, setTournamentMeta] = useState<{
    tournamentId: string;
    matchId: string;
  } | null>(null);

  // Load seeded tournament meta for real R2 presigned upload
  useEffect(() => {
    async function fetchMeta() {
      try {
        const res = await fetch("/api/public/tournaments/bijoy-dibosh-night-cup-2026");
        if (res.ok) {
          const data = await res.json();
          if (data.id && data.matches?.[0]?.id) {
            setTournamentMeta({
              tournamentId: data.id,
              matchId: data.matches[0].id,
            });
          }
        }
      } catch (err) {
        console.warn("Could not fetch tournament meta for presign test:", err);
      }
    }
    fetchMeta();
  }, []);

  // Render card onto canvas after fonts are ready
  const renderCard = useCallback(async () => {
    if (!canvasRef.current) return;
    try {
      if (typeof document !== "undefined" && "fonts" in document) {
        await document.fonts.ready;
        setFontsReady(true);
      }

      await renderBanglaCardToCanvas(canvasRef.current, DEFAULT_CARD_DATA);

      const blob = await exportCanvasToWebp(canvasRef.current, 0.85);
      const sizeKb = Number((blob.size / 1024).toFixed(1));
      setBlobSizeKb(sizeKb);
    } catch (err) {
      console.error("Card rendering error:", err);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function setupCanvas() {
      if (typeof document !== "undefined" && "fonts" in document) {
        await document.fonts.ready;
        if (!cancelled) setFontsReady(true);
      }
      if (canvasRef.current && !cancelled) {
        await renderBanglaCardToCanvas(canvasRef.current, DEFAULT_CARD_DATA);
        const blob = await exportCanvasToWebp(canvasRef.current, 0.85);
        if (!cancelled) {
          setBlobSizeKb(Number((blob.size / 1024).toFixed(1)));
        }
      }
    }
    setupCanvas();
    return () => {
      cancelled = true;
    };
  }, []);

  // Download WebP directly to user's device
  const handleDownload = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await exportCanvasToWebp(canvasRef.current, 0.85);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `khelaghor-match-card-spike-${Date.now()}.webp`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Download failed:", err);
    }
  };

  // Upload to Cloudflare R2 via Task 1.4 presigned endpoint
  const handleR2Upload = async () => {
    if (!canvasRef.current || !tournamentMeta) {
      setUploadResult({
        success: false,
        error: "টুর্নামেন্ট বা ম্যাচ আইডি পাওয়া যায়নি।",
      });
      return;
    }

    setUploading(true);
    setUploadResult(null);

    try {
      const blob = await exportCanvasToWebp(canvasRef.current, 0.85);

      // 1. Request staff presigned upload URL
      const presignRes = await fetch("/api/upload/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tournamentId: tournamentMeta.tournamentId,
          matchId: tournamentMeta.matchId,
          contentType: "image/webp",
        }),
      });

      if (!presignRes.ok) {
        const errorData = await presignRes.json().catch(() => ({}));
        if (presignRes.status === 401) {
          throw new Error("R2-তে আপলোড করতে আয়োজক হিসেবে লগইন করুন (401 UNAUTHENTICATED)।");
        }
        if (presignRes.status === 403) {
          throw new Error("আপনার এই টুর্নামেন্টের আর২ আপলোড অনুমতি নেই (403 FORBIDDEN)।");
        }
        throw new Error(errorData.error || `HTTP ${presignRes.status}`);
      }

      const presignData = await presignRes.json();

      // 2. Direct HTTP PUT upload to presigned Cloudflare R2 URL
      const uploadRes = await fetch(presignData.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/webp" },
        body: blob,
      });

      if (!uploadRes.ok) {
        throw new Error(`R2 PUT Failed: HTTP ${uploadRes.status}`);
      }

      setUploadResult({
        success: true,
        publicUrl: presignData.publicUrl,
        key: presignData.key,
      });
    } catch (err) {
      setUploadResult({
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-950 via-background to-muted/20 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="text-sm font-medium text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
          >
            ← {bn.common.back} ({bn.app.name})
          </Link>

          <Badge variant="default" className="bg-emerald-600 text-white gap-1.5">
            <Zap className="size-3.5" />
            {bn.spike.badgeLabel}
          </Badge>
        </div>

        {/* Header */}
        <header className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            {bn.spike.title}
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            {bn.spike.subtitle}
          </p>
        </header>

        {/* Status Pills */}
        <div className="flex flex-wrap items-center gap-3">
          <Badge
            variant={fontsReady ? "default" : "outline"}
            className={fontsReady ? "bg-emerald-600 text-white gap-1" : "gap-1 text-amber-700 border-amber-300"}
          >
            <CheckCircle2 className="size-3.5" />
            {fontsReady ? bn.spike.fontsReady : bn.spike.fontsLoading}
          </Badge>

          {blobSizeKb !== null && (
            <Badge
              variant="outline"
              className={
                blobSizeKb < 200
                  ? "border-emerald-500 text-emerald-800 bg-emerald-50 font-semibold"
                  : "border-destructive text-destructive font-semibold"
              }
            >
              {bn.spike.fileSizeLabel} {blobSizeKb} KB ({blobSizeKb < 200 ? "✓ < 200 KB Passed" : "Exceeds 200 KB"})
            </Badge>
          )}

          <Badge variant="secondary" className="text-xs">
            রেজোলিউশন: ১২০০ × ৬৩০ px
          </Badge>
        </div>

        {/* Live Canvas Card Container */}
        <Card className="overflow-hidden border-emerald-800/40 shadow-xl bg-card">
          <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                  <Sparkles className="size-4 text-emerald-500" />
                  {bn.spike.cardTitle}
                </CardTitle>
                <CardDescription className="text-xs">
                  {bn.spike.doneCriteriaNotice}
                </CardDescription>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={renderCard}
                className="gap-1.5 text-xs"
              >
                <RefreshCw className="size-3.5" />
                {bn.spike.testAgain}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 flex flex-col items-center">
            {/* 1200x630 HTML5 Canvas — Scaled smoothly via responsive CSS */}
            <div className="w-full max-w-4xl overflow-hidden rounded-xl border border-emerald-700/50 shadow-2xl bg-black">
              <canvas
                ref={canvasRef}
                width={1200}
                height={630}
                className="w-full h-auto block aspect-[1200/630]"
              />
            </div>

            {/* Action Buttons */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4 w-full">
              <Button
                onClick={handleDownload}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 px-5"
              >
                <Download className="size-4" />
                {bn.spike.downloadWebp}
              </Button>

              <Button
                onClick={handleR2Upload}
                disabled={uploading}
                variant="outline"
                className="border-emerald-600 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 gap-2 px-5"
              >
                <CloudUpload className="size-4" />
                {uploading ? bn.spike.uploading : bn.spike.uploadToR2}
              </Button>
            </div>

            {/* R2 Upload Result Banner */}
            {uploadResult && (
              <div
                className={`mt-4 w-full max-w-2xl rounded-lg p-4 border text-sm ${
                  uploadResult.success
                    ? "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
                    : "bg-destructive/10 text-destructive border-destructive/20"
                }`}
              >
                {uploadResult.success ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>{bn.spike.uploadSuccess}</span>
                    </div>
                    <div className="text-xs break-all space-y-1">
                      <p>
                        <span className="font-semibold">Key:</span> {uploadResult.key}
                      </p>
                      <p>
                        <span className="font-semibold">Public CDN:</span>{" "}
                        <a
                          href={uploadResult.publicUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="underline text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 inline-flex items-center gap-1"
                        >
                          {uploadResult.publicUrl}
                          <ExternalLink className="size-3" />
                        </a>
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="font-medium">❌ {uploadResult.error}</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Complex Bengali Conjuncts Checklist */}
        <Card className="border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base sm:text-lg flex items-center gap-2 text-foreground">
              <ShieldCheck className="size-5 text-emerald-600" />
              {bn.spike.testConjunctsTitle}
            </CardTitle>
            <CardDescription className="text-xs">
              {bn.spike.allConjunctsPass}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {TEST_CONJUNCTS.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-emerald-100 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      {item.label}
                    </span>
                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-emerald-900 dark:text-emerald-200">
                    {item.text}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
