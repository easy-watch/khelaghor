import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { bn } from "@/lib/i18n/bn";

describe("Step 4A Minimal UI Redesign - Organizer & Player Merge", () => {

  it("requires a logged-in user before the create-tournament wizard renders", () => {
    const wizardServerPage = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/tournaments/new/page.tsx"),
      "utf-8"
    );
    expect(wizardServerPage).toContain('import { auth } from "@/auth"');
    expect(wizardServerPage).toContain('import { redirect } from "next/navigation"');
    expect(wizardServerPage).toContain("auth()");
    expect(wizardServerPage).toContain('redirect("/organizer/login?callbackUrl=/organizer/tournaments/new")');
    expect(wizardServerPage).toContain("CreateTournamentWizardPage");
    const wizardClientPage = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/tournaments/new/wizard.tsx"),
      "utf-8"
    );
    expect(wizardClientPage).toContain('import { InfoHint } from "@/components/ui/info-hint"');
    expect(wizardClientPage).toContain("<InfoHint");
    expect(wizardClientPage).toContain("!isBowlerQuotaFeasible");
    expect(wizardClientPage).toContain("infeasibleBowlerQuota");
    expect(wizardClientPage).toContain("min-h-[44px]");
  });

  it("sends logged-out organizer dashboard visits to the public homepage", () => {
    const dashboardContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/page.tsx"),
      "utf-8"
    );
    const unauthenticatedBranch = dashboardContent.slice(
      dashboardContent.indexOf("if (!session?.user?.id)"),
      dashboardContent.indexOf("const rawTournaments")
    );
    expect(unauthenticatedBranch).toContain('redirect("/")');
  });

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
      path.join(process.cwd(), "src/app/organizer/tournaments/new/wizard.tsx"),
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
      path.join(process.cwd(), "src/app/organizer/tournaments/new/wizard.tsx"),
      "utf-8"
    );
    expect(wizardContent).toContain("!isBowlerQuotaFeasible");
    expect(wizardContent).toContain("infeasibleBowlerQuota");

    // 2. Irreversible player merge warnings in player-merge-view and player-merge-modal
    const mergeViewContent = fs.readFileSync(
      path.join(process.cwd(), "src/components/player/player-merge-view.tsx"),
      "utf-8"
    );
    expect(mergeViewContent).toContain("dict.playerMerge.warningTitle");
    expect(mergeViewContent).toContain("dict.playerMerge.warningText");

    const mergeModalContent = fs.readFileSync(
      path.join(process.cwd(), "src/components/player/player-merge-modal.tsx"),
      "utf-8"
    );
    expect(mergeModalContent).toContain("dict.playerMerge.warningTitle");
    expect(mergeModalContent).toContain("dict.playerMerge.warningText");

    // 3. U18 minor badges displayed on-screen
    const teamsContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/app/organizer/tournaments/[id]/teams-dashboard.tsx"
      ),
      "utf-8"
    );
    expect(teamsContent).toContain("member.player.isMinor");
    expect(teamsContent).toContain("dict.squad.isMinor");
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
    const renderButtonsStart = tabsContent.indexOf("const renderTabButtons");
    expect(renderButtonsStart).toBeGreaterThanOrEqual(0);
    const componentReturn = tabsContent.indexOf("return (", renderButtonsStart);
    const stickyHeaderStart = tabsContent.indexOf('<header className="sticky top-0 z-30', componentReturn);
    const mainContentStart = tabsContent.indexOf("Main Content Area", stickyHeaderStart);
    expect(stickyHeaderStart).toBeGreaterThanOrEqual(0);
    expect(mainContentStart).toBeGreaterThan(stickyHeaderStart);
    expect(tabsContent.slice(stickyHeaderStart, mainContentStart)).toContain("bg-emerald-950");
    expect(tabsContent.slice(stickyHeaderStart, mainContentStart)).toContain("border-b border-emerald-800/60");

    const wizardContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/tournaments/new/wizard.tsx"),
      "utf-8"
    );
    expect(wizardContent).toContain("min-h-[44px]");
  });
});

describe("Live Match Center Tab & Panel (লাইভ কেন্দ্র)", () => {
  it("enforces anti-clutter Bengali copy rules on bn.liveCenter", () => {
    const entries = Object.values(bn.liveCenter);
    for (const text of entries) {
      expect(text).not.toContain("(");
      expect(text).not.toContain("/");
    }

    const buttonLabels = [
      bn.liveCenter.tabTitle,
      bn.liveCenter.openScorerBtn,
      bn.liveCenter.liveScorecardBtn,
      bn.liveCenter.copyLinkBtn,
      bn.liveCenter.linkCopiedBtn,
      bn.liveCenter.managePinBtn,
      bn.liveCenter.quickResultBtn,
      bn.liveCenter.viewFullScheduleBtn,
    ];
    for (const label of buttonLabels) {
      const wordCount = label.trim().split(/\s+/).length;
      expect(wordCount).toBeLessThanOrEqual(3);
    }
  });

  it("wires লাইভ কেন্দ্র tab with live pulse count badge into tournament-management-tabs.tsx", () => {
    const tabsContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/app/organizer/tournaments/[id]/tournament-management-tabs.tsx"
      ),
      "utf-8"
    );
    expect(tabsContent).toContain("dict.liveCenter.tabTitle");
    expect(tabsContent).toContain("liveMatchCount");
    expect(tabsContent).toContain("animate-ping");
    expect(tabsContent).toContain("<LiveMatchCenterPanel");
  });

  it("verifies live-match-center-panel.tsx implements visibility-gated 3500ms polling, ScorerPinManager, InfoHint, and >=44px tap targets", () => {
    const panelContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/app/organizer/tournaments/[id]/live-match-center-panel.tsx"
      ),
      "utf-8"
    );
    expect(panelContent).toContain("3500");
    expect(panelContent).toContain('document.visibilityState === "visible"');
    expect(panelContent).toContain("visibilitychange");
    expect(panelContent).toContain("/api/public/matches/");
    expect(panelContent).toContain("formatDigits");
    expect(panelContent).toContain("InfoHint");
    expect(panelContent).toContain("ScorerPinManager");
    expect(panelContent).toContain("min-h-[44px]");
    expect(panelContent).toContain("bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs");
    expect(panelContent).toContain("/scorer/");
    expect(panelContent).toContain("/m/");
    expect(panelContent).toContain("/result");
  });

  it("verifies authenticated OWNER/SCORER staff can enter /scorer/[matchId] without a PIN wall", () => {
    const scorerPageContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/scorer/[matchId]/page.tsx"),
      "utf-8"
    );
    expect(scorerPageContent).toContain("resolveScorerAuth");

    const scorerPinServiceContent = fs.readFileSync(
      path.join(process.cwd(), "src/lib/auth/scorer-pin-service.ts"),
      "utf-8"
    );
    expect(scorerPinServiceContent).toContain('requiredRole: "SCORER"');
    expect(scorerPinServiceContent).toContain("verifyPinStaffForMatch");
  });
});

describe("Unified Sticky Header & OrganizerProfileMenu", () => {
  it("enforces anti-clutter Bengali copy rules on bn.organizerHeader", () => {
    const entries = Object.values(bn.organizerHeader);
    for (const text of entries) {
      expect(text).not.toContain("(");
      expect(text).not.toContain("/");
    }

    expect(bn.organizerHeader.backToTournaments).toBe("টুর্নামেন্টসমূহ");
    expect(bn.organizerHeader.tabFixtures).toBe("ম্যাচ সূচি");
    expect(bn.organizerHeader.tabTeams).toBe("দলসমূহ");
    expect(bn.organizerHeader.tabSettings).toBe("সেটিংস");
    expect(bn.organizerHeader.organizerBadge).toBe("আয়োজক");
    expect(bn.organizerHeader.registrationForm).toBe("নিবন্ধন ফর্ম");
    expect(bn.organizerHeader.printScoresheet).toBe("স্কোরশিট প্রিন্ট");
    expect(bn.organizerHeader.publicHub).toBe("পাবলিক হাব");
  });

  it("verifies unified sticky header in tournament-management-tabs.tsx with desktop & mobile tiers", () => {
    const tabsContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/app/organizer/tournaments/[id]/tournament-management-tabs.tsx"
      ),
      "utf-8"
    );
    expect(tabsContent).toContain("bg-emerald-950");
    expect(tabsContent).toContain("hidden lg:flex");
    expect(tabsContent).toContain("lg:hidden");
    expect(tabsContent).toContain("overflow-x-auto");
    expect(tabsContent).toContain("OrganizerProfileMenu");
    expect(tabsContent).toContain("Unified Sticky Top Header");
    const componentStart = tabsContent.indexOf("export function TournamentManagementTabs");
    expect(componentStart).toBeGreaterThanOrEqual(0);
    const renderButtonsStart = tabsContent.indexOf("const renderTabButtons", componentStart);
    const renderButtonsEnd = tabsContent.indexOf("\n  };", renderButtonsStart);
    const componentReturn = tabsContent.indexOf("return (", renderButtonsEnd);
    expect(componentReturn).toBeGreaterThan(renderButtonsEnd);
    const stickyHeaderStart = tabsContent.indexOf('<header className="sticky top-0 z-30', componentReturn);
    const stickyHeaderEnd = tabsContent.indexOf("Main Content Area", stickyHeaderStart);
    expect(stickyHeaderStart).toBeGreaterThanOrEqual(0);
    expect(stickyHeaderEnd).toBeGreaterThan(stickyHeaderStart);
    const stickyHeader = tabsContent.slice(stickyHeaderStart, stickyHeaderEnd);
    expect(stickyHeader).toContain("sticky top-0 z-30");
    expect(stickyHeader).toContain("bg-emerald-950");
    expect(stickyHeader).toContain("border-b border-emerald-800/60");
    expect(tabsContent).toContain("dict.organizerHeader.tabFixtures");
    expect(tabsContent).toContain("dict.organizerHeader.tabTeams");
    expect(tabsContent).toContain("dict.organizerHeader.tabSettings");
    expect(tabsContent).toContain("tournamentSummary");
    expect(tabsContent).toContain("aria-label={dict.organizerHeader.myTournaments}");
    expect(tabsContent).not.toContain("backToTournaments");
    expect(tabsContent).not.toContain("ChevronLeft");
  });

  it("verifies OrganizerProfileMenu component accessibility, links, and sign-out", () => {
    const menuContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/components/organizer/organizer-profile-menu.tsx"
      ),
      "utf-8"
    );
    expect(menuContent).toContain("min-h-[44px]");
    expect(menuContent).toContain('event.key === "Escape"');
    expect(menuContent).toContain("mousedown");
    expect(menuContent).toContain("aria-expanded");
    expect(menuContent).toContain('href="/organizer"');
    expect(menuContent).toContain('href="/organizer/tournaments/new"');
    expect(menuContent).toContain("organizerSignOutAction");
    expect(menuContent).toContain("dict.auth.signOut");
    expect(menuContent).toContain("dict.organizerHeader.organizerBadge");
  });

  it("verifies tournaments/[id]/page.tsx passes organizerUser and relocates quick actions into summary card", () => {
    const pageContent = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/app/organizer/tournaments/[id]/page.tsx"
      ),
      "utf-8"
    );
    expect(pageContent).toContain("organizerUser={{");
    expect(pageContent).toContain("tournamentSummary={tournamentSummaryCard}");
    expect(pageContent).toContain("dict.organizerHeader.registrationForm");
    expect(pageContent).toContain("dict.organizerHeader.printScoresheet");
    expect(pageContent).toContain("dict.organizerHeader.publicHub");

    const organizerPageContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/page.tsx"),
      "utf-8"
    );
    expect(organizerPageContent).toContain("OrganizerProfileMenu");
    expect(organizerPageContent).toContain("OrganizerTopHeader");
    const organizerHeaderStart = organizerPageContent.indexOf("function OrganizerTopHeader");
    const organizerHeaderEnd = organizerPageContent.indexOf("async function OrganizerDashboardContent");
    expect(organizerHeaderStart).toBeGreaterThanOrEqual(0);
    expect(organizerHeaderEnd).toBeGreaterThan(organizerHeaderStart);
    const organizerHeader = organizerPageContent.slice(organizerHeaderStart, organizerHeaderEnd);
    expect(organizerHeader).toContain("sticky top-0 z-30");
    expect(organizerHeader).toContain("bg-emerald-950");
    expect(organizerHeader).toContain("border-b border-emerald-800/60");
    expect(organizerHeader).toContain("dict.organizerDashboard.publicHomeLink");
    expect(organizerHeader).toContain("OrganizerProfileMenu");
  });
});


describe("Header dropdown text contrast", () => {
  const headerFiles = [
    "src/components/public/public-top-header.tsx",
    "src/app/organizer/page.tsx",
    "src/app/organizer/tournaments/[id]/tournament-management-tabs.tsx",
  ];

  it("does not force descendant link/span colors that would swallow profile-menu text", () => {
    for (const relativePath of headerFiles) {
      const headerContent = fs.readFileSync(
        path.join(process.cwd(), relativePath),
        "utf-8"
      );

      expect(headerContent, relativePath).not.toContain("[&_a]:text-white");
      expect(headerContent, relativePath).not.toContain(
        "[&_a:hover]:text-amber-300"
      );
      expect(headerContent, relativePath).not.toContain("[&_span]:text-white");
    }
  });

  it("keeps the public header marking its own text white explicitly", () => {
    const headerContent = fs.readFileSync(
      path.join(process.cwd(), "src/components/public/public-top-header.tsx"),
      "utf-8"
    );

    expect(headerContent).toContain("text-white");
  });

  it("keeps sticky headers from clipping the absolutely positioned profile dropdown", () => {
    for (const relativePath of headerFiles) {
      const headerContent = fs.readFileSync(
        path.join(process.cwd(), relativePath),
        "utf-8"
      );

      const headerTag = headerContent.match(/<header[\s\S]*?>/);
      expect(headerTag, relativePath).not.toBeNull();
      expect(headerTag![0], relativePath).not.toContain("overflow-hidden");
    }
  });
});


describe("Redesigned /organizer SaaS Dashboard", () => {
  it("enforces anti-clutter Bengali copy rules on bn.organizerDashboard", () => {
    const entries = Object.values(bn.organizerDashboard);
    for (const text of entries) {
      expect(text).not.toContain("(");
      expect(text).not.toContain("/");
    }

    expect(bn.organizerDashboard.formatKnockout).toBe("নকআউট");
    expect(bn.organizerDashboard.formatGroupKnockout).toBe("গ্রুপ পর্ব + নকআউট");
    expect(bn.organizerDashboard.formatSingleLeague).toBe("সিঙ্গেল লিগ");
    expect(bn.organizerDashboard.publicHomeLink).toBe("পাবলিক হোম");
    expect(bn.organizerDashboard.kpiTotalTournaments).toBe("মোট টুর্নামেন্ট");
    expect(bn.organizerDashboard.kpiOngoing).toBe("চলমান");
    expect(bn.organizerDashboard.kpiTotalTeams).toBe("মোট দল");
  });

  it("verifies unified sticky header and soft-delete-safe query in src/app/organizer/page.tsx", () => {
    const pageContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/page.tsx"),
      "utf-8"
    );

    // Unified sticky header
    const headerMarker = "function OrganizerTopHeader";
    expect(pageContent).toContain("OrganizerTopHeader");
    const organizerHeaderStart = pageContent.indexOf(headerMarker);
    const organizerHeaderEnd = pageContent.indexOf("async function OrganizerDashboardContent", organizerHeaderStart);
    expect(organizerHeaderStart).toBeGreaterThanOrEqual(0);
    expect(organizerHeaderEnd).toBeGreaterThan(organizerHeaderStart);
    const organizerHeader = pageContent.slice(organizerHeaderStart, organizerHeaderEnd);
    expect(organizerHeader).toContain("sticky top-0 z-30");
    expect(organizerHeader).toContain("bg-emerald-950");
    expect(organizerHeader).toContain("border-b border-emerald-800/60");
    expect(organizerHeader).toContain("dict.app.name");
    expect(organizerHeader).toContain("dict.organizerDashboard.publicHomeLink");
    expect(organizerHeader).toContain("OrganizerProfileMenu");
    expect(organizerHeader).toContain("min-h-[44px]");

    // Dashboard query remains soft-delete-safe and constrained to active staff.
    expect(pageContent).toContain("deletedAt: null");
    expect(pageContent).toContain('approvalStatus: "APPROVED"');
    expect(pageContent).toContain('status: "LIVE"');
    expect(pageContent).toContain("OrganizerDashboardClient");

    // Removed legacy narrow card container
    expect(pageContent).not.toContain("max-w-3xl");
  });

  it("verifies KPI strip, status filters, 2-col grid, and dynamic format labels in organizer-dashboard-client.tsx", () => {
    const clientContent = fs.readFileSync(
      path.join(process.cwd(), "src/app/organizer/organizer-dashboard-client.tsx"),
      "utf-8"
    );

    expect(clientContent).toContain("max-w-6xl mx-auto");
    expect(clientContent).toContain("grid-cols-2 sm:grid-cols-3");
    expect(clientContent).toContain("col-span-2 sm:col-span-1");
    expect(clientContent).toContain("grid-cols-1 md:grid-cols-2");
    expect(clientContent).toContain("formatDigits");
    expect(clientContent).toContain("formatLocalizedDate");
    expect(clientContent).toContain("min-h-[44px]");

    // Dynamic format mapping (no hardcoded dict.tournament.formatKnockout)
    expect(clientContent).not.toContain("dict.tournament.formatKnockout");
    expect(clientContent).toContain("dict.organizerDashboard.formatKnockout");
    expect(clientContent).toContain("dict.organizerDashboard.formatGroupKnockout");
    expect(clientContent).toContain("dict.organizerDashboard.formatSingleLeague");

    // Status filter tabs
    expect(clientContent).toContain("dict.organizerDashboard.filterAll");
    expect(clientContent).toContain("dict.organizerDashboard.filterOngoing");
    expect(clientContent).toContain("dict.organizerDashboard.filterDraft");
    expect(clientContent).toContain("dict.organizerDashboard.filterCompleted");
    expect(clientContent).toContain("dict.organizerDashboard.filterArchived");

    // Card footer actions
    expect(clientContent).toContain("dict.organizerHeader.publicHub");
    expect(clientContent).toContain("dict.tournament.manageTournament");
  });
});

