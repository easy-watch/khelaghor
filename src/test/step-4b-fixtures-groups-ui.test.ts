import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { bn } from "@/lib/i18n/bn";

describe("Step 4B: Groups Dashboard & Fixtures Dashboard Minimal UI Redesign", () => {
  const fixturesPath = path.resolve(
    process.cwd(),
    "src/app/organizer/tournaments/[id]/fixtures-dashboard.tsx"
  );
  const groupsPath = path.resolve(
    process.cwd(),
    "src/app/organizer/tournaments/[id]/groups-dashboard.tsx"
  );
  const bnPath = path.resolve(process.cwd(), "src/lib/i18n/bn.ts");

  const fixturesContent = fs.readFileSync(fixturesPath, "utf-8");
  const groupsContent = fs.readFileSync(groupsPath, "utf-8");
  const bnContent = fs.readFileSync(bnPath, "utf-8");

  describe("1. Strict Anti-Clutter & Visual Consistency", () => {
    it("should not contain redundant English parentheticals in key labels and options", () => {
      // Banned English bracket patterns
      const bannedParentheticals = [
        "(Bye)",
        "(Lucky Loser)",
        "(Team A)",
        "(Team B)",
        "(Digital Lottery)",
        "(Draw Seed)",
        "(Target Bracket Size)",
        "(A1 vs B2, B1 vs A2)",
      ];

      for (const banned of bannedParentheticals) {
        expect(bnContent).not.toContain(banned);
        expect(fixturesContent).not.toContain(banned);
        expect(groupsContent).not.toContain(banned);
      }
    });

    it("should provide concise 2-3 word Bengali button labels", () => {
      const shortLabels = [
        bn.fixtures.copySeedBtn, // "সিড কপি"
        bn.fixtures.seedCopied, // "কপি হয়েছে"
        bn.fixtures.recreateRoundBtn, // "রাউন্ড পুনর্গঠন"
        bn.fixtures.saveSchedule, // "সংরক্ষণ করুন"
        bn.fixtures.targetSizeApplyByes, // "বাই নির্ধারণ"
        bn.fixtures.targetSizeApplyLuckyLosers, // "লাকি লুজার"
        bn.fixtures.autoPairRemainingBtn, // "স্বয়ংক্রিয় জোড়া"
        bn.fixtures.autoAssignRemainingByesBtn, // "স্বয়ংক্রিয় বাই"
        bn.fixtures.recreateConfirmBtn, // "পুনর্গঠন করুন"
        bn.fixtures.addManualMatch, // "ম্যাচ যোগ করুন"
        bn.scorerPin.openManagerBtn, // "স্কোরার পিন"
        bn.cards.dayFixtureListBtn, // "সূচি কার্ড"
        bn.pointsTable.autoGroupDraw, // "স্বয়ংক্রিয় ড্র"
        bn.pointsTable.generateGroupFixtures, // "ফিক্সচার তৈরি"
        bn.pointsTable.advanceCrossKnockout, // "সেমিফাইনালে পাঠান"
      ];

      for (const label of shortLabels) {
        expect(label).toBeDefined();
        // Word count should be at most 3 words
        const wordCount = label.trim().split(/\s+/).length;
        expect(wordCount).toBeLessThanOrEqual(3);
      }
    });

    it("should use crisp white surfaces (rounded-2xl) across both dashboards", () => {
      expect(fixturesContent).toContain("rounded-2xl");
      expect(fixturesContent).toContain("bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800");

      expect(groupsContent).toContain("rounded-2xl");
      expect(groupsContent).toContain("bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800");
    });
  });

  describe("2. Smart InfoHint Usage & Safety Rules", () => {
    it("should utilize InfoHint in fixtures-dashboard for explanations", () => {
      expect(fixturesContent).toContain("import { InfoHint }");
      // Digital Lottery hint
      expect(fixturesContent).toContain('label="ডিজিটাল লটারি"');
      // Draw Seed audit hint
      expect(fixturesContent).toContain('label="ড্র সিড অডিট"');
      // Target Bracket Size hint
      expect(fixturesContent).toContain('label="লক্ষ্য দল সংখ্যা"');
      // Bye hint
      expect(fixturesContent).toContain('label="বাই নির্বাচন"');
      // Lucky Loser hint
      expect(fixturesContent).toContain('label="লাকি লুজার"');
      // Manual Pairs hint
      expect(fixturesContent).toContain('label="ম্যানুয়াল জোড়া"');
    });

    it("should utilize InfoHint in groups-dashboard for group distribution and cross-knockout", () => {
      expect(groupsContent).toContain("import { InfoHint }");
      expect(groupsContent).toContain('label="গ্রুপ বিন্যাস সংক্রান্ত তথ্য"');
      expect(groupsContent).toContain('label="ক্রস-নকআউট নিয়ম"');
      expect(groupsContent).toContain('label="ড্র পদ্ধতি ব্যাখ্যা"');
    });

    it("SAFETY RULE: critical warnings and confirmation alerts must stay prominently on-screen (not hidden in InfoHint)", () => {
      // Fixtures recreate confirmation warning
      expect(fixturesContent).toContain("recreateConfirmDesc");
      expect(fixturesContent).toContain("বাতিল হবে");

      // Fixtures uncovered teams alert
      expect(fixturesContent).toContain("uncoveredTeamsWarning");
      expect(fixturesContent).toContain("unassignedTeamsTitle");

      // Groups match progress tracker & error banner
      expect(groupsContent).toContain("সব ম্যাচ শেষ, এখন সেমিফাইনালে দল পাঠাতে পারেন");
      expect(groupsContent).toContain("errorMsg");

      // Groups regeneration warning
      expect(groupsContent).toContain("পূর্ববর্তী অপ্রচলিত গ্রুপ ফিক্সচার প্রতিস্থাপিত হবে");
    });
  });

  describe("3. Mobile-First (360px zero-overflow and touch targets)", () => {
    it("should enforce min-h-[44px] touch targets on interactive controls", () => {
      expect(fixturesContent).toContain("min-h-[44px]");
      expect(groupsContent).toContain("min-h-[44px]");
    });

    it("should maintain draw seed visibility and copy capability for audit transparency", () => {
      expect(fixturesContent).toContain("copySeedBtn");
      expect(fixturesContent).toContain("copiedSeed");
      expect(fixturesContent).toContain("drawSeedLabel");
    });
  });
});
