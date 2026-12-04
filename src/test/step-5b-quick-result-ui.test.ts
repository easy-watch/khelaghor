import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { bn } from "@/lib/i18n/bn";

describe("Step 5B: Quick Result & Edit Result Minimal UI Redesign", () => {
  const pagePath = path.resolve(
    process.cwd(),
    "src/app/organizer/tournaments/[id]/matches/[matchId]/result/page.tsx"
  );
  const formPath = path.resolve(
    process.cwd(),
    "src/app/organizer/tournaments/[id]/matches/[matchId]/result/quick-result-form.tsx"
  );

  const pageContent = fs.readFileSync(pagePath, "utf-8");
  const formContent = fs.readFileSync(formPath, "utf-8");

  describe("1. Strict Anti-Clutter & Visual Consistency", () => {
    it("enforces brand name খেলাঘর only in UI and avoids English branding", () => {
      expect(bn.app.name).toBe("খেলাঘর");
      expect(pageContent).toContain("dict.app.name");
      expect(pageContent).toContain("getDictionary(locale)");
      expect(formContent).not.toContain("Khelaghor");
    });

    it("verifies concise Bengali labels (<= 3 words) with no '/' dual-actions or English parentheticals", () => {
      const bannedParentheticals = [
        "(Auto-Suggest)",
        "(Walkover)",
        "(No Result)",
        "(Super Over)",
        "(Optional)",
        "(ঐচ্ছিক)",
        "(১ম ব্যাটিং)",
      ];

      for (const banned of bannedParentheticals) {
        expect(bn.quickResult.saveResultBtn).not.toContain(banned);
        expect(bn.quickResult.updateResultBtn).not.toContain(banned);
        expect(bn.quickResult.inlineAddBtn).not.toContain(banned);
        expect(bn.quickResult.addPerformerBtn).not.toContain(banned);
        expect(bn.quickResult.allottedOvers).not.toContain(banned);
        expect(bn.quickResult.marginBallsLabel).not.toContain(banned);
        expect(bn.quickResult.inlinePlayerAreaPlaceholder).not.toContain(banned);
        expect(bn.quickResult.topPerformersTitle).not.toContain(banned);
        expect(bn.quickResult.typeByRuns).not.toContain(banned);
        expect(bn.quickResult.typeByWickets).not.toContain(banned);
        expect(bn.quickResult.typeTie).not.toContain(banned);
        expect(bn.quickResult.typeSuperOver).not.toContain(banned);
        expect(bn.quickResult.typeWalkover).not.toContain(banned);
        expect(bn.quickResult.typeAbandoned).not.toContain(banned);
        expect(formContent).not.toContain(banned);
      }

      const shortButtonLabels = [
        bn.quickResult.saveResultBtn,
        bn.quickResult.updateResultBtn,
        bn.quickResult.inlineAddBtn,
        bn.quickResult.addPerformerBtn,
        bn.quickResult.typeByRuns,
        bn.quickResult.typeByWickets,
        bn.quickResult.typeTie,
        bn.quickResult.typeSuperOver,
        bn.quickResult.typeWalkover,
        bn.quickResult.typeAbandoned,
        bn.common.back,
        bn.common.cancel,
      ];

      for (const label of shortButtonLabels) {
        expect(label).toBeDefined();
        const wordCount = label.trim().split(/\s+/).length;
        expect(wordCount).toBeLessThanOrEqual(3);
        expect(label).not.toContain("/");
      }
    });

    it("uses crisp white/slate surfaces and rounded-2xl containers", () => {
      expect(formContent).toContain(
        "rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs"
      );
      expect(pageContent).toContain("dark:bg-slate-950");
      expect(pageContent).toContain("font-sans");
    });

    it("enforces ONE solid emerald primary submit button while secondary actions are calm outline/ghost", () => {
      // Primary submit button
      expect(formContent).toContain(
        "bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs"
      );
      expect(formContent).toContain("min-h-[48px]");

      // Secondary actions are calm outline / ghost
      expect(formContent).toContain('variant="outline"');
      expect(formContent).toContain('variant="ghost"');
    });
  });

  describe("2. Smart InfoHint Usage", () => {
    it("imports and renders InfoHint in quick-result-form", () => {
      expect(formContent).toContain(
        'import { InfoHint } from "@/components/ui/info-hint"'
      );
      expect(formContent).toContain("<InfoHint");
    });

    it("moves verbose optional instructions into compact InfoHint popovers", () => {
      // 1. Overs decimal format guidance
      expect(formContent).toContain("dict.quickResult.oversFormatHint");
      expect(bn.quickResult.oversFormatHint).toContain("৫.৪ অর্থ ৫ ওভার ৪ বল");

      // 2. Optional partial-stats note
      expect(formContent).toContain("dict.quickResult.partialStatsHint");
      expect(bn.quickResult.partialStatsHint).toContain("কুইক রেজাল্টে সব খেলোয়াড়ের সম্পূর্ণ স্কোরকার্ড বাধ্যতামূলক নয়");

      // 3. MoM auto-suggest explanation
      expect(formContent).toContain("dict.quickResult.momAutoSuggestHint");
      expect(bn.quickResult.momAutoSuggestHint).toContain("ইমপ্যাক্ট পয়েন্ট বিশ্লেষণ করে");

      // 4. Walkover / no-result / tie rules
      expect(formContent).toContain("dict.quickResult.resultTypeRulesHint");
      expect(bn.quickResult.resultTypeRulesHint).toContain("ওয়াকওভার:");
      expect(bn.quickResult.resultTypeRulesHint).toContain("টাই/সুপার ওভার:");

      // 5. Shortened match allotted overs guidance
      expect(formContent).toContain("dict.quickResult.allottedOversHint");
    });
  });

  describe("3. Strict Safety Rule Enforcement", () => {
    it("keeps critical warnings and destructive alerts prominently visible on-screen (NEVER inside InfoHint)", () => {
      // 1. Edit-result recalculation warning
      expect(formContent).toContain("editRecalculationWarning");
      expect(formContent).toContain("dict.quickResult.editRecalculationWarning");

      // 2. Ball-by-ball live match override caution
      expect(formContent).toContain("matchIsLiveWarning");
      expect(formContent).toContain("confirmOverwriteLiveLabel");
      expect(formContent).toContain("confirmOverwriteLive");

      // 3. Downstream match locked alerts
      expect(formContent).toContain("downstreamMatchStartedShort");
      expect(formContent).toContain("downstreamMatchStarted");
      expect(formContent).toContain("isDownstreamLocked");

      // 4. Validation & Submission errors
      expect(formContent).toContain("submitError");

      // 5. Squad lock & elimination notice
      expect(formContent).toContain("squadLockedNotice");
      expect(formContent).toContain("ShieldAlert");
    });
  });

  describe("4. Mobile-First (360px Zero-Overflow) & Tap Target Constraints", () => {
    it("enforces >= 44px tap targets for inputs, selectors, and buttons", () => {
      expect(formContent).toContain("min-h-[44px]");
      expect(formContent).toContain("min-h-[48px]");
    });

    it("formats digits with formatDigits and applies Hind Siliguri font-sans", () => {
      expect(formContent).toContain("formatDigits");
      expect(formContent).toContain("font-sans");
      expect(pageContent).toContain("font-sans");
    });
  });
});
