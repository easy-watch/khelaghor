import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { bn } from "@/lib/i18n/bn";

describe("Step 2: Minimal UI Redesign Across 3 Onboarding Flows", () => {
  const squadFormPath = path.join(process.cwd(), "src/app/squad/[joinCode]/squad-form.tsx");
  const squadPagePath = path.join(process.cwd(), "src/app/squad/[joinCode]/page.tsx");
  const registerFormPath = path.join(process.cwd(), "src/app/register/[slug]/register-form.tsx");
  const registerPagePath = path.join(process.cwd(), "src/app/register/[slug]/page.tsx");
  const playerJoinShellPath = path.join(process.cwd(), "src/app/join/[joinCode]/player-join-shell.tsx");
  const playerJoinPagePath = path.join(process.cwd(), "src/app/join/[joinCode]/page.tsx");

  const squadFormContent = fs.readFileSync(squadFormPath, "utf-8");
  const squadPageContent = fs.readFileSync(squadPagePath, "utf-8");
  const registerFormContent = fs.readFileSync(registerFormPath, "utf-8");
  const registerPageContent = fs.readFileSync(registerPagePath, "utf-8");
  const playerJoinShellContent = fs.readFileSync(playerJoinShellPath, "utf-8");
  const playerJoinPageContent = fs.readFileSync(playerJoinPagePath, "utf-8");

  describe("1. Strict Anti-Clutter Rules & Reusable InfoHint", () => {
    it("uses InfoHint across squad-form, register-form, and player-join-shell", () => {
      expect(squadFormContent).toContain("<InfoHint");
      expect(registerFormContent).toContain("<InfoHint");
      expect(playerJoinShellContent).toContain("<InfoHint");
    });

    it("removes bottom text walls and helper paragraphs into InfoHint", () => {
      // Squad form zero-login explanation moved to InfoHint
      expect(squadFormContent).not.toContain("এই লিঙ্কের মাধ্যমে দলের অধিনায়ক কোনো পাসওয়ার্ড বা লগইন ছাড়াই সরাসরি স্কোয়াড");
      expect(squadFormContent).toContain('content="পাসওয়ার্ড ছাড়াই এই লিঙ্কে স্কোয়াড');

      // Register form explanation moved to InfoHint
      expect(registerFormContent).not.toContain("অনুমোদন পাওয়ার পর অধিনায়কের স্কোয়াড লিঙ্ক থেকে খেলোয়াড় তালিকা পরিবর্তন করা যাবে।");
      expect(registerFormContent).toContain("dict.registration.squadEditHintContent");
    });

    it("keeps critical safety warnings visible on-screen (NEVER inside InfoHint)", () => {
      // Squad form: lock banner, U18 notice, error & success alerts
      expect(squadFormContent).toContain("dict.squad.squadLocked");
      expect(squadFormContent).toContain("dict.squad.squadLockedDesc");
      expect(squadFormContent).toContain("row.isMinor");
      expect(squadFormContent).toContain("(ছবি ও তথ্য সুরক্ষিত থাকবে)");
      expect(bn.squad.isMinorProtectedNote).toBe("ছবি ও তথ্য সুরক্ষিত থাকবে");
      expect(bn.playerJoin.isMinorNotice).toContain("অনূর্ধ্ব-১৮ সুরক্ষা");
      expect(playerJoinShellContent).toContain("dict.playerJoin.isMinorNotice");

      // Register form: closed state, pending approval, errors
      expect(registerFormContent).toContain("dict.registration.registrationClosed");
      expect(registerFormContent).toContain("dict.registration.regSuccessPendingTitle");
      expect(registerFormContent).toContain("dict.registration.regSuccessPendingDesc");

      // Player join: webview warning, locked state, squad full, minor notice
      expect(playerJoinShellContent).toContain("dict.playerJoin.webviewWarningTitle");
      expect(playerJoinShellContent).toContain("dict.playerJoin.squadLocked");
      expect(playerJoinShellContent).toContain("dict.playerJoin.squadFull");
      expect(playerJoinShellContent).toContain("dict.playerJoin.isMinorLabel");
      expect(playerJoinShellContent).toContain("dict.playerJoin.isMinorDesc");
      expect(playerJoinShellContent).toContain("dict.playerJoin.isMinorNotice");
    });

    it("enforces single solid emerald primary submit button per screen and outline secondary buttons", () => {
      // Squad form
      expect(squadFormContent).toMatch(/type="submit"[\s\S]*?bg-emerald-600 hover:bg-emerald-700 text-white/);
      expect(squadFormContent).toMatch(/variant="outline"[\s\S]*?handleAddPlayer/);

      // Register form
      expect(registerFormContent).toMatch(/type="submit"[\s\S]*?bg-emerald-600 hover:bg-emerald-700 text-white/);
      expect(registerFormContent).toMatch(/variant="outline"[\s\S]*?handleAddPlayer/);

      // Player join form
      expect(playerJoinShellContent).toMatch(/type="submit"[\s\S]*?bg-emerald-600 hover:bg-emerald-700 text-white/);
      expect(playerJoinShellContent).toMatch(/type="button"[\s\S]*?variant="outline"[\s\S]*?signIn\("google"\)/);
    });

    it("verifies clean short Bengali button labels (<= 3 words, no dual labels, no brackets)", () => {
      const buttonLabels = [
        bn.squad.submitSquad,
        bn.squad.addPlayer,
        bn.squad.isCaptain,
        bn.squad.removePlayer,
        bn.registration.submitRegistration,
        bn.playerJoin.submitJoinBtn,
        bn.playerJoin.oneTapJoinBtn,
        bn.playerJoin.viewSquadBtn,
        bn.playerJoin.viewTournamentBtn,
        bn.playerJoin.copyInviteLink,
        bn.playerJoin.loginWithGoogleBtn,
        bn.playerCard.viewModalBtn,
      ];

      for (const label of buttonLabels) {
        expect(label).toBeDefined();
        const words = label.trim().split(/\s+/);
        expect(words.length).toBeLessThanOrEqual(3);
        expect(label).not.toContain("/");
        expect(label).not.toContain("(");
        expect(label).not.toContain(")");
      }
    });
  });

  describe("2. Mobile-First Layout (360px Zero-Overflow)", () => {
    it("provides >= 44px tap targets for mobile editing in squad-form", () => {
      expect(squadFormContent).toContain("min-h-[44px]");
      expect(squadFormContent).toContain("min-w-[44px]");
      expect(squadFormContent).toContain("h-11"); // for full-width input
      expect(squadFormContent).toContain("formatDigits");
    });

    it("provides >= 44px tap targets in player-join-shell", () => {
      expect(playerJoinShellContent).toContain("min-h-[44px]");
      expect(playerJoinShellContent).toContain("h-11");
      expect(playerJoinShellContent).toContain("h-12");
      expect(playerJoinShellContent).toContain("formatDigits");
    });

    it("preserves diff-sync (p.id) in squad-form submit payload", () => {
      expect(squadFormContent).toContain("id: r.id || undefined");
    });

    it("renders crisp surface styling and Hind Siliguri font-sans on page wrappers", () => {
      expect(squadPageContent).toContain("font-sans");
      expect(registerPageContent).toContain("font-sans");
      expect(playerJoinPageContent).toContain("font-sans");
    });
  });
});
