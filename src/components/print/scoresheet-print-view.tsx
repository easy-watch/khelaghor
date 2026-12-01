"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDigits } from "@/lib/i18n/config";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import type { ScoresheetData } from "@/lib/print/scoresheet-service";
import { Button } from "@/components/ui/button";
import { Printer, ChevronLeft } from "lucide-react";

interface ScoresheetPrintViewProps {
  data: ScoresheetData;
}

export function ScoresheetPrintView({ data }: ScoresheetPrintViewProps) {
  const dict = useDict();
  const locale = useLocale();
  const router = useRouter();
  const { tournament, availableMatches, selectedMatch } = data;
  const { rules } = tournament;

  const handlePrint = () => {
    window.print();
  };

  const handleMatchChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const matchId = e.target.value;
    if (matchId) {
      router.push(`/organizer/tournaments/${tournament.id}/print-sheet?matchId=${matchId}`);
    } else {
      router.push(`/organizer/tournaments/${tournament.id}/print-sheet`);
    }
  };

  const teamAName = selectedMatch?.teamA?.name || "দল ১ (Team A)";
  const teamBName = selectedMatch?.teamB?.name || "দল ২ (Team B)";
  const groundTitle =
    selectedMatch?.groundName ||
    tournament.venue ||
    `${tournament.district || "বাংলাদেশ"} মাঠ`;

  const batterRowsCount = rules.playersPerTeam;
  const bowlerRowsCount = Math.min(Math.max(rules.playersPerTeam - 2, 5), 6);
  const overBoxesCount = rules.oversPerMatch;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 print:bg-white print:text-black">
      {/* ------------------------------------------------------------- */}
      {/* Screen-Only Control Toolbar (Hidden during print)              */}
      {/* ------------------------------------------------------------- */}
      <div className="no-print sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs px-4 py-3">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link
              href={`/organizer/tournaments/${tournament.id}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="size-4" />
              <span>{dict.common.back}</span>
            </Link>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              {dict.scoresheet.title}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Match Selector */}
            <div className="flex items-center gap-1.5 text-xs">
              <label htmlFor="match-select" className="font-medium text-slate-700 dark:text-slate-300">
                {dict.scoresheet.matchLabel}
              </label>
              <select
                id="match-select"
                value={selectedMatch?.id || ""}
                onChange={handleMatchChange}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 shadow-2xs focus:border-emerald-600 focus:outline-hidden"
              >
                <option value="">-- {dict.scoresheet.blankSheetOption} --</option>
                {availableMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    ম্যাচ {m.formattedMatchNo}: {m.teamAName} বনাম {m.teamBName} ({m.roundName})
                  </option>
                ))}
              </select>
            </div>

            {/* Print Trigger: ONE Solid Emerald Primary Button */}
            <Button
              type="button"
              onClick={handlePrint}
              size="sm"
              className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white gap-2 text-xs font-bold shadow-xs active:scale-[0.99]"
            >
              <Printer className="size-4" />
              <span>{dict.scoresheet.printBtn}</span>
            </Button>
          </div>
        </div>

        {/* Print Tip */}
        <div className="mx-auto max-w-[210mm] pt-2">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            💡 {dict.scoresheet.printTips}
          </p>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* Printable A4 Page Container                                   */}
      {/* ------------------------------------------------------------- */}
      <div className="mx-auto my-4 max-w-[210mm] bg-white p-4 shadow-md border border-slate-200 print:m-0 print:border-none print:p-0 print:shadow-none print:w-full">
        {/* Print Stylesheet Injection */}
        <style dangerouslySetInnerHTML={{
          __html: `
            @page {
              size: A4 portrait;
              margin: 6mm 8mm;
            }
            @media print {
              body {
                background: white !important;
                color: black !important;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }
              .no-print {
                display: none !important;
              }
              .page-break-avoid {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
            }
          `,
        }} />

        <div className="font-sans text-black leading-tight space-y-2">
          {/* 1. Header Banner */}
          <div className="border-b-2 border-black pb-1.5 flex items-start justify-between gap-2">
            <div>
              <div className="text-[9px] uppercase tracking-wider font-bold text-slate-700 print:text-black">
                খেলাঘর • অফিসিয়াল ম্যাচ স্কোরশিট
              </div>
              <h1 className="text-base font-extrabold tracking-tight">
                {tournament.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 text-[10px] text-slate-800 print:text-black font-medium">
                <span>মাঠ: <strong>{groundTitle}</strong></span>
                <span>•</span>
                <span>তারিখ: <strong>{selectedMatch?.formattedDate || "____ / ____ / ২০২_"}</strong></span>
                <span>•</span>
                <span>সময়: <strong>{selectedMatch?.formattedTime || "____ : ____"}</strong></span>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="inline-block border border-black px-2 py-0.5 rounded-xs text-[10px] font-bold">
                {selectedMatch?.roundName || "নকআউট পর্ব"}
                {selectedMatch ? ` • ম্যাচ ${selectedMatch.formattedMatchNo}` : ""}
              </div>
              <div className="text-[9px] font-medium pt-0.5">
                {formatDigits(rules.oversPerMatch, locale)} ওভার • {formatDigits(rules.playersPerTeam, locale)} জন খেলোয়াড়
              </div>
              <div className="text-[8px] text-slate-600 print:text-black">
                সর্বোচ্চ বোলার কোটা: {formatDigits(rules.maxBowlerOvers, locale)} ওভার
              </div>
            </div>
          </div>

          {/* 2. Toss & Match Officials Sub-bar */}
          <div className="border border-black bg-slate-50 print:bg-white p-1 text-[9px] flex items-center justify-between gap-2">
            <div>
              <strong>টস জয়ী:</strong> [ &nbsp; {selectedMatch?.teamA?.name || "দল ১"} &nbsp; / &nbsp; {selectedMatch?.teamB?.name || "দল ২"} &nbsp; ]
              &nbsp;&nbsp;•&nbsp;&nbsp;
              <strong>সিদ্ধান্ত:</strong> [ ব্যাট / বল ]
            </div>
            <div className="text-[8.5px]">
              <strong>আম্পায়ার ১:</strong> ________________ &nbsp;
              <strong>আম্পায়ার ২:</strong> ________________ &nbsp;
              <strong>স্কোরার:</strong> ________________
            </div>
          </div>

          {/* 3. Innings 1 Sheet */}
          <InningsScoresheetSection
            inningsNumber={1}
            teamName={teamAName}
            players={selectedMatch?.teamA?.players || []}
            batterRowsCount={batterRowsCount}
            bowlerRowsCount={bowlerRowsCount}
            overBoxesCount={overBoxesCount}
            ballsPerOverCount={rules.ballsPerOver || 6}
          />

          {/* 4. Innings 2 Sheet */}
          <InningsScoresheetSection
            inningsNumber={2}
            teamName={teamBName}
            players={selectedMatch?.teamB?.players || []}
            batterRowsCount={batterRowsCount}
            bowlerRowsCount={bowlerRowsCount}
            overBoxesCount={overBoxesCount}
            ballsPerOverCount={rules.ballsPerOver || 6}
          />

          {/* 5. Match Result & Signatures Verification Bar */}
          <div className="page-break-avoid border-2 border-black p-1.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <div className="flex items-center gap-2">
                <strong>ম্যাচের ফলাফল:</strong>
                <span className="inline-block min-w-[280px] border-b border-black text-center font-bold">
                  {/* Blank space for result entry */}
                  &nbsp;
                </span>
              </div>
              <div className="flex items-center gap-2">
                <strong>ম্যান অব দ্য ম্যাচ:</strong>
                <span className="inline-block min-w-[160px] border-b border-black text-center font-bold">
                  &nbsp;
                </span>
              </div>
            </div>

            {/* Signature Lines */}
            <div className="grid grid-cols-4 gap-4 pt-4 text-center text-[8.5px]">
              <div>
                <div className="border-t border-black pt-0.5">অধিনায়ক ({teamAName})</div>
              </div>
              <div>
                <div className="border-t border-black pt-0.5">অধিনায়ক ({teamBName})</div>
              </div>
              <div>
                <div className="border-t border-black pt-0.5">প্রধান আম্পায়ার</div>
              </div>
              <div>
                <div className="border-t border-black pt-0.5">অফিসিয়াল স্কোরার</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Innings Subcomponent (Batters + Extras + FOW + Bowlers + Over Grid)
// ---------------------------------------------------------------------------
interface InningsSectionProps {
  inningsNumber: 1 | 2;
  teamName: string;
  players: Array<{ name: string; isCaptain?: boolean; playingRole?: string | null; jerseyNo?: number | null }>;
  batterRowsCount: number;
  bowlerRowsCount: number;
  overBoxesCount: number;
  ballsPerOverCount?: number;
}

function InningsScoresheetSection({
  inningsNumber,
  teamName,
  players,
  batterRowsCount,
  bowlerRowsCount,
  overBoxesCount,
  ballsPerOverCount = 6,
}: InningsSectionProps) {
  const locale = useLocale();
  // Pre-fill existing players or render empty slots
  const batterRows = Array.from({ length: batterRowsCount }, (_, idx) => {
    const p = players[idx];
    return {
      index: idx + 1,
      name: p ? `${p.name}${p.isCaptain ? " (C)" : ""}` : "",
    };
  });

  return (
    <div className="page-break-avoid border border-black p-1 space-y-1">
      {/* Innings Title Bar */}
      <div className="flex items-center justify-between bg-black text-white px-1.5 py-0.5 text-[10px] font-bold">
        <span>{formatDigits(inningsNumber, locale)}ম ইনিংস ব্যাটিং: {teamName}</span>
        <span className="text-[9px] font-normal text-slate-200 print:text-white">
          মোট রান: ________ / ____ উইকেট &nbsp; (ওভার: ________)
        </span>
      </div>

      {/* Batting Table */}
      <table className="w-full border-collapse border border-black text-[9px] text-center">
        <thead>
          <tr className="bg-slate-100 print:bg-slate-200 border-b border-black text-[8.5px]">
            <th className="border border-black py-0.5 w-[22px]">নং</th>
            <th className="border border-black py-0.5 text-left px-1">ব্যাটারের নাম (Batter Name)</th>
            <th className="border border-black py-0.5 w-[140px] text-left px-1">আউটের ধরণ ও বোলার/ফিল্ডার</th>
            <th className="border border-black py-0.5 w-[24px]">৪</th>
            <th className="border border-black py-0.5 w-[24px]">৬</th>
            <th className="border border-black py-0.5 w-[30px] font-bold">রান</th>
            <th className="border border-black py-0.5 w-[26px]">বল</th>
            <th className="border border-black py-0.5 w-[34px]">স্ট্রাইক</th>
          </tr>
        </thead>
        <tbody>
          {batterRows.map((row) => (
            <tr key={row.index} className="border-b border-black h-[17px]">
              <td className="border border-black font-semibold text-[8px]">
                {formatDigits(row.index, locale)}
              </td>
              <td className="border border-black text-left px-1 truncate font-medium">
                {row.name ? (
                  row.name
                ) : (
                  <span className="text-slate-300 print:text-slate-400 font-mono text-[8px]">...................................................</span>
                )}
              </td>
              <td className="border border-black text-left px-1 text-[8px] text-slate-400"></td>
              <td className="border border-black"></td>
              <td className="border border-black"></td>
              <td className="border border-black font-bold"></td>
              <td className="border border-black"></td>
              <td className="border border-black"></td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Extras & Fall of Wickets Row */}
      <div className="grid grid-cols-12 gap-1 text-[8.5px]">
        {/* Extras Breakdown */}
        <div className="col-span-5 border border-black p-0.5 flex flex-wrap items-center justify-between px-1">
          <span>ওয়াইড: ____</span>
          <span>নো: ____</span>
          <span>বাই: ____</span>
          <span>লেগ বাই: ____</span>
          <span className="font-bold">মোট অতিরিক্ত: ____</span>
        </div>

        {/* Fall of Wickets (FOW) */}
        <div className="col-span-7 border border-black p-0.5 flex items-center justify-between text-[8px] px-1">
          <span className="font-bold text-[8.5px] mr-1">পতন:</span>
          {Array.from({ length: Math.min(batterRowsCount - 1, 9) }, (_, i) => (
            <span key={i} className="border-r border-slate-300 last:border-none pr-0.5">
              {formatDigits(i + 1, locale)}[ &nbsp; / &nbsp; ]
            </span>
          ))}
        </div>
      </div>

      {/* Bowling Table + Over-by-Over Grid side-by-side */}
      <div className="grid grid-cols-12 gap-1">
        {/* Left: Bowling Table */}
        <div className="col-span-6">
          <table className="w-full border-collapse border border-black text-[8.5px] text-center">
            <thead>
              <tr className="bg-slate-100 print:bg-slate-200 border-b border-black text-[8px]">
                <th className="border border-black py-0.5 text-left px-1">বোলারের নাম (Bowler)</th>
                <th className="border border-black py-0.5 w-[26px]">ওভার</th>
                <th className="border border-black py-0.5 w-[24px]">মেডেন</th>
                <th className="border border-black py-0.5 w-[26px]">রান</th>
                <th className="border border-black py-0.5 w-[26px] font-bold">উইকেট</th>
                <th className="border border-black py-0.5 w-[24px]">ওয়াইড</th>
                <th className="border border-black py-0.5 w-[24px]">নো</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: bowlerRowsCount }, (_, i) => (
                <tr key={i} className="border-b border-black h-[16px]">
                  <td className="border border-black text-left px-1 text-[8px] text-slate-300 print:text-slate-400">
                    ....................................
                  </td>
                  <td className="border border-black"></td>
                  <td className="border border-black"></td>
                  <td className="border border-black"></td>
                  <td className="border border-black font-bold"></td>
                  <td className="border border-black"></td>
                  <td className="border border-black"></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Right: Over-by-Over Ball Grid */}
        <div className="col-span-6 border border-black p-0.5 space-y-0.5">
          <div className="text-[8px] font-bold text-center border-b border-black pb-0.5 bg-slate-50 print:bg-white">
            ওভার বাই ওভার বল গ্রিড (Over-by-Over Ball Boxes)
          </div>
          <div className="space-y-0.5">
            {Array.from({ length: overBoxesCount }, (_, overIdx) => (
              <div key={overIdx} className="flex items-center text-[7.5px] gap-1 justify-between">
                <span className="font-bold w-[28px] text-right">
                  ওভার {formatDigits(overIdx + 1, locale)}:
                </span>
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: ballsPerOverCount }, (_, ballIdx) => (
                    <span
                      key={ballIdx}
                      className="inline-block size-[11px] border border-black text-center"
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1 text-[7.5px]">
                  <span>রান: [ &nbsp; ]</span>
                  <span>মোট: [ &nbsp;&nbsp;&nbsp; ]</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
