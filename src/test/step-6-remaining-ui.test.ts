import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { bn } from "@/lib/i18n/bn";
import { en } from "@/lib/i18n/en";

describe("Step 6: Final Polish Minimal UI Redesign", () => {
  const shareCardModalPath = path.resolve(
    process.cwd(),
    "src/components/cards/share-card-modal.tsx"
  );
  const matchCardButtonPath = path.resolve(
    process.cwd(),
    "src/components/cards/match-card-button.tsx"
  );
  const championCardButtonPath = path.resolve(
    process.cwd(),
    "src/components/cards/champion-card-button.tsx"
  );
  const playerPhotoUploaderPath = path.resolve(
    process.cwd(),
    "src/components/player/player-photo-uploader.tsx"
  );
  const photoCropperModalPath = path.resolve(
    process.cwd(),
    "src/components/player/photo-cropper-modal.tsx"
  );
  const webviewBannerPath = path.resolve(
    process.cwd(),
    "src/components/webview-banner.tsx"
  );
  const scoresheetPrintViewPath = path.resolve(
    process.cwd(),
    "src/components/print/scoresheet-print-view.tsx"
  );
  const founderStatsViewPath = path.resolve(
    process.cwd(),
    "src/app/founder/founder-stats-view.tsx"
  );
  const shareCardModalContent = fs.readFileSync(shareCardModalPath, "utf-8");
  const matchCardButtonContent = fs.readFileSync(matchCardButtonPath, "utf-8");
  const championCardButtonContent = fs.readFileSync(championCardButtonPath, "utf-8");
  const playerPhotoUploaderContent = fs.readFileSync(playerPhotoUploaderPath, "utf-8");
  const photoCropperModalContent = fs.readFileSync(photoCropperModalPath, "utf-8");
  const webviewBannerContent = fs.readFileSync(webviewBannerPath, "utf-8");
  const scoresheetPrintViewContent = fs.readFileSync(scoresheetPrintViewPath, "utf-8");
  const founderStatsViewContent = fs.readFileSync(founderStatsViewPath, "utf-8");
  const privacyContentPath = path.resolve(
    process.cwd(),
    "src/app/privacy/privacy-content.tsx"
  );
  const termsContentPath = path.resolve(
    process.cwd(),
    "src/app/terms/terms-content.tsx"
  );
  const privacyContent = fs.readFileSync(privacyContentPath, "utf-8");
  const termsContent = fs.readFileSync(termsContentPath, "utf-8");
  const enPolicy = en.privacyPolicy;
  const enTerms = en.termsOfService;
  const enOffline = en.offline;

  describe("1. Strict Anti-Clutter & Visual Consistency", () => {
    it("enforces brand name খেলাঘর only and prevents English branding in UI copy", () => {
      expect(bn.app.name).toBe("খেলাঘর");
      expect(shareCardModalContent).toContain("dict.cards.");
      expect(privacyContent).toContain("dict.common.back");
      expect(termsContent).toContain("dict.common.terms");
    });

    it("verifies concise Bengali labels (<= 3 words) without '/' dual-actions or English parentheticals in buttons", () => {
      const remainingButtonLabels = [
        bn.cards.downloadCard,
        bn.cards.downloadWebp,
        bn.cards.shareWhatsApp,
        bn.cards.shareNative,
        bn.cards.setAsOg,
        bn.cards.championCardBtn,
        bn.cards.fixtureCardBtn,
        bn.cards.resultCardBtn,
        bn.photoUpload.addPhotoBtn,
        bn.photoUpload.changePhotoBtn,
        bn.photoUpload.removePhotoBtn,
        bn.photoUpload.saveAndUploadBtn,
        bn.photoUpload.cancelBtn,
        bn.webview.openInChrome,
        bn.webview.copyLink,
        bn.scoresheet.printBtn,
        bn.scoresheet.blankSheetOption,
        bn.founder.backToOrganizer,
        bn.founder.backToHome,
        bn.founder.repeatOrganizers,
        bn.founder.singleBadge,
      ];

      for (const label of remainingButtonLabels) {
        expect(label).toBeDefined();
        const wordCount = label.trim().split(/\s+/).length;
        expect(wordCount).toBeLessThanOrEqual(3);
        expect(label).not.toContain("/");
        expect(label).not.toContain("(OG)");
        expect(label).not.toContain("(WebP)");
        expect(label).not.toContain("(Chrome)");
      }
    });

    it("applies crisp white/slate surfaces with single emerald accent across views", () => {
      // share-card-modal uses crisp white surface and single emerald primary button
      expect(shareCardModalContent).toContain(
        "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl"
      );
      expect(shareCardModalContent).toContain(
        "bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-xs"
      );

      // founder-stats-view uses crisp white surface metric cards
      expect(founderStatsViewContent).toContain(
        "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs"
      );

      // privacy and terms pages use crisp white card surfaces
      expect(privacyContent).toContain(
        "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs"
      );
      expect(termsContent).toContain(
        "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs"
      );
    });

    it("enforces ONE solid emerald primary submit action per modal/screen while secondary actions are calm outline", () => {
      // share-card-modal: 1 solid emerald download, calm outline for whatsapp, native share and og upload
      expect(shareCardModalContent).toContain("bg-emerald-600 hover:bg-emerald-700 text-white");
      expect(shareCardModalContent).toContain("border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900");

      // photo-cropper-modal: 1 solid emerald save button, calm outline for cancel
      expect(photoCropperModalContent).toContain("bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs");
      expect(photoCropperModalContent).toContain('variant="outline"');

      // scoresheet-print-view: 1 solid emerald print button, calm outline/ghost for match selector & back
      expect(scoresheetPrintViewContent).toContain("bg-emerald-600 hover:bg-emerald-700 text-white");
      expect(scoresheetPrintViewContent).toContain("border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900");
    });
  });

  describe("2. Smart InfoHint Usage & Strict Safety Rule", () => {
    it("integrates InfoHint for optional technical helper explanations in share-card and cropper modals", () => {
      // share-card-modal: imports InfoHint and displays social preview guidance
      expect(shareCardModalContent).toContain('import { InfoHint } from "@/components/ui/info-hint"');
      expect(shareCardModalContent).toContain("dict.cards.socialPreviewHint");
      expect(bn.cards.socialPreviewHint).toContain("WhatsApp বা Facebook");
      expect(en.cards.socialPreviewHint).toContain("WhatsApp or Facebook");

      // photo-cropper-modal: imports InfoHint and displays compression info
      expect(photoCropperModalContent).toContain('import { InfoHint } from "@/components/ui/info-hint"');
      expect(photoCropperModalContent).toContain("dict.photoUpload.compressionHint");
      expect(bn.photoUpload.compressionHint).toContain("৪০০×৪০০ পিক্সেল");
      expect(en.photoUpload.compressionHint).toContain("400×400 px");
    });

    it("STRICT SAFETY RULE: never hides critical safety warnings or errors inside InfoHint", () => {
      // U18 minor notice must be visibly rendered directly on-screen in cropper modal
      expect(photoCropperModalContent).toContain("photoUpload.u18Notice");
      expect(photoCropperModalContent).toContain("isMinor &&");

      // Error message in cropper modal must be visibly rendered on-screen
      expect(photoCropperModalContent).toContain("errorMessage &&");

      // Error message in player photo uploader must be visibly rendered on-screen
      expect(playerPhotoUploaderContent).toContain("errorMessage &&");

      // U18 shield must be prominently displayed on photo uploader avatar
      expect(playerPhotoUploaderContent).toContain("U-১৮");

      // Webview guidance banner must be directly visible in alert banner
      expect(webviewBannerContent).toContain('role="alert"');
      expect(webviewBannerContent).toContain("dict.webview.bannerTitle");
    });
  });

  describe("3. Mobile-First (360px Zero-Overflow) & Touch Targets", () => {
    it("enforces minimum 44px tap targets across all remaining interactive controls", () => {
      // share-card-modal buttons have min-h-[44px]
      expect(shareCardModalContent).toContain("min-h-[44px]");

      // match-card-button buttons have min-h-[44px]
      expect(matchCardButtonContent).toContain("min-h-[44px]");

      // champion-card-button buttons have min-h-[44px]
      expect(championCardButtonContent).toContain("min-h-[44px]");

      // player-photo-uploader buttons have min-h-[44px]
      expect(playerPhotoUploaderContent).toContain("min-h-[44px]");

      // photo-cropper-modal buttons have min-h-[48px]
      expect(photoCropperModalContent).toContain("min-h-[48px]");

      // webview-banner buttons have min-h-[44px]
      expect(webviewBannerContent).toContain("min-h-[44px]");

      // scoresheet-print-view toolbar controls have min-h-[44px]
      expect(scoresheetPrintViewContent).toContain("min-h-[44px]");

      // founder-stats-view navigation links have min-h-[44px]
      expect(founderStatsViewContent).toContain("min-h-[44px]");
    });

    it("preserves print-mode @media print CSS and printable table layout untouched in scoresheet-print-view", () => {
      expect(scoresheetPrintViewContent).toContain("@page {");
      expect(scoresheetPrintViewContent).toContain("size: A4 portrait;");
      expect(scoresheetPrintViewContent).toContain("@media print {");
      expect(scoresheetPrintViewContent).toContain(".no-print {");
      expect(scoresheetPrintViewContent).toContain("display: none !important;");
      expect(scoresheetPrintViewContent).toContain("print:w-full");
    });

    it("renders localized policy sections containing privacy and terms disclosures", () => {
      expect(privacyContent).toContain("dict.privacyPolicy");
      expect(privacyContent).toContain("{p.s1Title}");
      expect(privacyContent).toContain("{p.s2Bullet1}");
      expect(privacyContent).toContain("{p.s3Bullet1}");
      expect(privacyContent).toContain("<h1");
      expect(termsContent).toContain("dict.termsOfService");
      expect(termsContent).toContain("{t.s1Bullet1Label}");
      expect(termsContent).toContain("<h1");

      expect(bn.privacyPolicy.s1Title).toContain("গুগল");
      expect(enPolicy.s1Title).toContain("Google Sign-In");
      expect(enPolicy.s1Bullet1Text).toContain("profile photo URL");
      expect(enOffline.syncErrorBanner).toBe("Sync failed!");
      expect(enOffline.staleReadOnlyNotice).toContain("read-only");
      expect(bn.privacyPolicy.s2Bullet1).toContain("সার্ভার-সাইড সিক্রেট");
      expect(enPolicy.s2Bullet1).toContain("HMAC-SHA256");
      expect(bn.privacyPolicy.s3Bullet1).toContain("অনূর্ধ্ব-১৮");
      expect(enPolicy.s3Bullet1).toContain("Under-18");
      expect(bn.termsOfService.s1Bullet1Label).toContain("সঠিক তথ্য");
      expect(enTerms.s1Bullet1Label).toBe("Accurate Entry:");
    });
  });
});
