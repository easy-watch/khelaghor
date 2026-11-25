import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { bn } from "@/lib/i18n/bn";

describe("Step 4A Minimal UI Redesign - Organizer & Player Merge", () => {
  it("enforces anti-clutter rules on tournament and team glossary entries in bn.ts", () => {
    // 2-3 words max, no English brackets or '/' dual-action button labels
    expect(bn.tournament.createTournament).toBe("নতুন টুর্নামেন্ট");
    expect(bn.tournament.manageTournament).toBe("পরিচালনা করুন");
    expect(bn.tournament.shortPitchDefault).not.toContain("(");
    expect(bn.tournament.fullPitchDefault).not.toContain("(");

    expect(bn.teams.bulkAddBtn).toBe("সবগুলো দল যোগ");
    expect(bn.teams.sendWhatsAppLink).toBe("হোয়াটসঅ্যাপ");
    expect(bn.teams.copyJoinLink).toBe("লিঙ্ক কপি");
    expect(bn.teams.lockSquad).toBe("স্কোয়াড লক");
    expect(bn.teams.unlockSquad).toBe("স্কোয়াড আনলক");
    expect(bn.teams.viewSquad).toBe("খেলোয়াড় তালিকা");

    // playerMerge keys without verbose brackets
    expect(bn.playerMerge.modalTitle).toBe("প্লেয়ার মার্জ");
    expect(bn.playerMerge.primaryPlayerLabel).not.toContain("(");
    expect(bn.playerMerge.duplicatePlayerLabel).not.toContain("(");
    expect(bn.playerMerge.selectPrimaryBtn).toBe("মূল নির্বাচন");
    expect(bn.playerMerge.selectDuplicateBtn).toBe("ডুপ্লিকেট নির্বাচন");
    expect(bn.playerMerge.statusMerged).not.toContain("(");
  });

  it("verifies InfoHint is imported and used in tournaments/new/page.tsx and teams-dashboard.tsx", () => {
    const wizardContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/tournaments/new/page.tsx"),
      "utf-8"
    );
    expect(wizardContent).toContain('import { InfoHint } from "@/components/ui/info-hint"');
    expect(wizardContent).toContain("<InfoHint");

    const teamsContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/app/organizer/tournaments/[id]/teams-dashboard.tsx"
      ),
      "utf-8"
    );
    expect(teamsContent).toContain('import { InfoHint } from "@/components/ui/info-hint"');
    expect(teamsContent).toContain("<InfoHint");
  });

  it("satisfies the Safety Rule: keeps critical warnings on-screen and never hides them in InfoHint", () => {
    // 1. Bowler quota feasibility alert in new tournament wizard
    const wizardContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/tournaments/new/page.tsx"),
      "utf-8"
    );
    expect(wizardContent).toContain("!isBowlerQuotaFeasible");
    expect(wizardContent).toContain("infeasibleBowlerQuota");

    // 2. Irreversible player merge warnings in player-merge-view and player-merge-modal
    const mergeViewContent = fs.readFileSync(
      path.join(process.cwd(), "src/components/player/player-merge-view.tsx"),
      "utf-8"
    );
    expect(mergeViewContent).toContain("bn.playerMerge.warningTitle");
    expect(mergeViewContent).toContain("bn.playerMerge.warningText");

    const mergeModalContent = fs.readFileSync(
      path.join(process.cwd(), "src/components/player/player-merge-modal.tsx"),
      "utf-8"
    );
    expect(mergeModalContent).toContain("bn.playerMerge.warningTitle");
    expect(mergeModalContent).toContain("bn.playerMerge.warningText");

    // 3. U18 minor badges displayed on-screen
    const teamsContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/app/organizer/tournaments/[id]/teams-dashboard.tsx"
      ),
      "utf-8"
    );
    expect(teamsContent).toContain("member.player.isMinor");
    expect(teamsContent).toContain("bn.squad.isMinor");
  });

  it("verifies mobile-first >=44px tap targets across organizer views", () => {
    const organizerContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/page.tsx"),
      "utf-8"
    );
    expect(organizerContent).toContain("min-h-[44px]");

    const tabsContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/app/organizer/tournaments/[id]/tournament-management-tabs.tsx"
      ),
      "utf-8"
    );
    expect(tabsContent).toContain("min-h-[44px]");

    const wizardContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/tournaments/new/page.tsx"),
      "utf-8"
    );
    expect(wizardContent).toContain("min-h-[44px]");
  });
});
