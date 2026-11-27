import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { bn } from "@/lib/i18n/bn";

describe("Step 5A: Field Scorer Experience Minimal UI Redesign", () => {
  const loginPath = path.resolve(
    process.cwd(),
    "src/app/scorer/[matchId]/scorer-pin-login.tsx"
  );
  const shellPath = path.resolve(
    process.cwd(),
    "src/app/scorer/[matchId]/scorer-offline-shell.tsx"
  );
  const pinManagerPath = path.resolve(
    process.cwd(),
    "src/components/scorer/scorer-pin-manager.tsx"
  );
  const modalsPath = path.resolve(
    process.cwd(),
    "src/components/scorer/scorer-modals.tsx"
  );

  const loginContent = fs.readFileSync(loginPath, "utf-8");
  const shellContent = fs.readFileSync(shellPath, "utf-8");
  const pinManagerContent = fs.readFileSync(pinManagerPath, "utf-8");
  const modalsContent = fs.readFileSync(modalsPath, "utf-8");

  describe("1. Strict Anti-Clutter & Outdoor Readability", () => {
    it("enforces brand name খেলাঘর only in Field Scorer UI and avoids English branding", () => {
      expect(bn.app.name).toBe("খেলাঘর");
      expect(loginContent).toContain("dict.app.name");
      expect(shellContent).toContain("dict.app.name");
    });

    it("verifies concise Bengali labels (<= 3 words) with no '/' dual-actions or English parentheticals", () => {
      const bannedParentheticals = [
        "(PIN-লিঙ্ক)",
        "(Wide)",
        "(No-Ball)",
        "(BATTER_IN)",
        "(BOWLER_CHANGE)",
        "(RETIRED)",
        "(runsRan)",
      ];

      for (const banned of bannedParentheticals) {
        expect(bn.scorerPin.loginSubtitle).not.toContain(banned);
        expect(bn.scorerPin.openManagerBtn).not.toContain(banned);
        expect(bn.scorer.startMatchBtn).not.toContain(banned);
        expect(bn.scorer.optionsBtn).not.toContain(banned);
        expect(bn.scorer.quickResultFallbackBtn).not.toContain(banned);
      }

      const shortScorerButtons = [
        bn.scorer.startMatchBtn,
        bn.scorer.startSecondInningsBtn,
        bn.scorer.startSuperOverBtn,
        bn.scorer.selectBowlerBtn,
        bn.scorer.selectNextBatterBtn,
        bn.scorer.optionsBtn,
        bn.scorer.takeoverBtn,
        bn.scorer.quickResultFallbackBtn,
        bn.scorer.endInningsBtn,
        bn.scorer.retiredBtn,
        bn.scorer.undoBtn,
        bn.scorer.wideBtn,
        bn.scorer.noBallBtn,
        bn.scorer.byeLegByeBtn,
        bn.scorer.wicketBtn,
        bn.offline.syncNowBtn,
        bn.offline.exportCopyBtn,
        bn.offline.exportDownloadBtn,
        bn.scorerPin.openManagerBtn,
        bn.scorerPin.generateBtn,
        bn.scorerPin.copyPinLinkBtn,
        bn.scorerPin.shareWhatsAppBtn,
        bn.scorerPin.revokeBtn,
        bn.scorerPin.verifyPinBtn,
        bn.scorerPin.enterWithTokenBtn,
        bn.scorerPin.logoutPinBtn,
      ];

      for (const label of shortScorerButtons) {
        expect(label).toBeDefined();
        const wordCount = label.trim().split(/\s+/).length;
        expect(wordCount).toBeLessThanOrEqual(3);
        expect(label).not.toContain("/");
      }
    });

    it("uses crisp white/slate surfaces and rounded-2xl containers", () => {
      expect(loginContent).toContain("rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800");
      expect(shellContent).toContain("rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800");
      expect(pinManagerContent).toContain("bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100");
      expect(pinManagerContent).toContain("rounded-2xl");
      expect(modalsContent).toContain("bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100");
      expect(modalsContent).toContain("rounded-t-2xl sm:rounded-2xl");
    });

    it("enforces solid emerald primary actions in PIN login, PIN manager, and scoring modals", () => {
      // PIN login submit
      expect(loginContent).toContain("bg-emerald-600 hover:bg-emerald-700 text-white");
      expect(loginContent).toContain("min-h-[48px]");
      expect(loginContent).toContain("rounded-xl");

      // PIN manager generate button
      expect(pinManagerContent).toContain("bg-emerald-600 hover:bg-emerald-700 text-white");
      expect(pinManagerContent).toContain("min-h-[48px]");
      expect(pinManagerContent).toContain("rounded-xl");

      // Scoring modals confirm buttons
      expect(modalsContent).toContain("bg-emerald-600 hover:bg-emerald-700 text-white");
      expect(modalsContent).toContain("min-h-[48px]");
      expect(modalsContent).toContain("rounded-xl");

      // Secondary buttons are calm outline / ghost
      expect(pinManagerContent).toContain('variant="outline"');
      expect(shellContent).toContain('variant="outline"');
    });

    it("provides >= 48px tap targets for outdoor thumb-zone keypad scoring buttons", () => {
      expect(shellContent).toContain("min-h-[56px]"); // Run keypad numbers (0, 1, 2, 3, 4, 6)
      expect(shellContent).toContain("min-h-[48px]"); // Extras, Wicket, Undo, Options
      expect(loginContent).toContain("min-h-[48px]"); // PIN login input & buttons
    });
  });

  describe("2. Smart InfoHint Usage", () => {
    it("imports and renders InfoHint across scorer-pin-manager, scorer-offline-shell, and scorer-modals", () => {
      expect(pinManagerContent).toContain('import { InfoHint } from "@/components/ui/info-hint"');
      expect(pinManagerContent).toContain("<InfoHint");

      expect(shellContent).toContain('import { InfoHint } from "@/components/ui/info-hint"');
      expect(shellContent).toContain("<InfoHint");

      expect(modalsContent).toContain('import { InfoHint } from "@/components/ui/info-hint"');
      expect(modalsContent).toContain("<InfoHint");
    });

    it("uses InfoHint for optional instructions (magic link vs pin, storage/sync, backup, rules)", () => {
      // PIN Manager: magic link vs pin explanation
      expect(pinManagerContent).toContain("dict.scorerPin.managerHintContent");
      // Scorer Offline Shell: backup section description in InfoHint
      expect(shellContent).toContain("dict.offline.backupSectionDesc");
      // Scorer Offline Shell: sync/storage explanation
      expect(shellContent).toContain("dict.scorer.storageSyncHintLabel");
      // Scorer Modals: allotted overs & wicket crossing explanation
      expect(modalsContent).toContain("dict.scorer.shortenedMatchHintLabel");
      expect(modalsContent).toContain("dict.scorer.crossedEndsHintLabel");
      expect(modalsContent).toContain("dict.scorer.retiredHintLabel");
      expect(modalsContent).toContain("dict.scorer.extrasHintLabel");
    });
  });

  describe("3. Strict Safety Rule Enforcement", () => {
    it("keeps critical warnings and destructive alerts prominently visible on-screen (NEVER inside InfoHint)", () => {
      // 1. PIN Manager: One-time creation warning must stay on-screen
      expect(pinManagerContent).toContain("createdOnceWarning");
      expect(pinManagerContent).toContain("ShieldAlert");

      // 2. PIN Login: Error messages must stay on-screen
      expect(loginContent).toContain("errorMsg");
      expect(loginContent).toContain("bg-rose-50");

      // 3. Scorer Offline Shell: Stale epoch lockout & takeover must be prominent
      expect(shellContent).toContain("staleEpochTitle");
      expect(shellContent).toContain("staleEpochDesc");
      expect(shellContent).toContain("takeoverBtn");
      expect(shellContent).toContain("syncErrorBanner");

      // 4. Scorer Modals: Takeover confirmation warning must stay prominently on-screen
      expect(modalsContent).toContain("takeoverConfirmTitle");
      expect(modalsContent).toContain("takeoverConfirmDesc");
      expect(modalsContent).toContain("ShieldAlert");

      // 5. Bowler quota exceeded and consecutive over blocked badges must be on-screen
      expect(modalsContent).toContain("bowlerQuotaExceededTag");
      expect(modalsContent).toContain("consecutiveOverBlockedTag");
    });
  });
});
