import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { bn } from "@/lib/i18n/bn";

describe("Step 3 Minimal UI Redesign - Public & Player Passport Views", () => {
  it("enforces anti-clutter glossary rules in bn.ts without redundant English brackets or verbose labels", () => {
    // Badges must be clean Bengali
    expect(bn.leaderboard.orangeCapBadge).toBe("অরেঞ্জ ক্যাপ");
    expect(bn.leaderboard.purpleCapBadge).toBe("পার্পল ক্যাপ");
    expect(bn.publicHub.byeBadge).toBe("বাই");
    expect(bn.playerPassport.shadowBadge).toBe("অদাবীকৃত প্রোফাইল");

    // Button labels must be <= 3 words, crisp Bengali
    expect(bn.playerPassport.openCardBtn).toBe("কার্ড দেখুন");
    expect(bn.playerPassport.claimSubmitBtn).toBe("পাসপোর্ট দাবি করুন");
    expect(bn.playerPassport.shareProfileBtn).toBe("শেয়ার করুন");
    expect(bn.playerPassport.copyLinkBtn).toBe("লিঙ্ক কপি");

    // Footer labels without English brackets
    expect(bn.common.privacy).toBe("গোপনীয়তা");
    expect(bn.common.terms).toBe("শর্তাবলী");

    // No English brackets in these keys
    [
      bn.leaderboard.orangeCapBadge,
      bn.leaderboard.purpleCapBadge,
      bn.publicHub.byeBadge,
      bn.playerPassport.shadowBadge,
      bn.playerPassport.openCardBtn,
      bn.playerPassport.claimSubmitBtn,
      bn.common.privacy,
      bn.common.terms,
    ].forEach((text) => {
      expect(text).not.toMatch(/\([A-Za-z\s]+\)/);
      expect(text).not.toContain("/");
    });
  });

  it("verifies points-table-view.tsx uses InfoHint and has crisp rounded-2xl cards", () => {
    const filePath = resolve(
      process.cwd(),
      "src/components/points-table/points-table-view.tsx"
    );
    const content = readFileSync(filePath, "utf-8");

    // Uses InfoHint for NRR / tiebreaker explanation
    expect(content).toContain("InfoHint");
    expect(content).toContain("rounded-2xl");
    expect(content).toContain("min-h-[44px]");
  });

  it("verifies leaderboard-view.tsx uses InfoHint for quick-result disclaimers and crisp rounded-2xl surfaces", () => {
    const filePath = resolve(
      process.cwd(),
      "src/components/leaderboard/leaderboard-view.tsx"
    );
    const content = readFileSync(filePath, "utf-8");

    expect(content).toContain("InfoHint");
    expect(content).toContain("rounded-2xl");
    expect(content).toContain("min-h-[48px]");
  });

  it("verifies live-scorecard-shell.tsx uses InfoHint and crisp rounded-2xl surfaces", () => {
    const filePath = resolve(
      process.cwd(),
      "src/components/public/live-scorecard-shell.tsx"
    );
    const content = readFileSync(filePath, "utf-8");

    expect(content).toContain("InfoHint");
    expect(content).toContain("rounded-2xl");
    // Polling and live indicators intact
    expect(content).toContain("isMatchLive");
    expect(content).toContain("ETag");
  });

  it("verifies public-hub-view.tsx has clean hero without badge clutter and clickable squad modal", () => {
    const filePath = resolve(
      process.cwd(),
      "src/components/public/public-hub-view.tsx"
    );
    const content = readFileSync(filePath, "utf-8");

    expect(content).toContain("rounded-2xl");
    expect(content).toContain("selectedTeam");
    expect(content).toContain("setSelectedTeam");
    expect(content).toContain("min-h-[44px]");
  });

  it("verifies player-passport-view.tsx strictly keeps critical safety warnings visible on-screen", () => {
    const filePath = resolve(
      process.cwd(),
      "src/components/player/player-passport-view.tsx"
    );
    const content = readFileSync(filePath, "utf-8");

    // InfoHint used for auxiliary info
    expect(content).toContain("InfoHint");
    expect(content).toContain("rounded-2xl");

    // SAFETY RULE: Critical warnings NEVER hidden in InfoHint
    // 1. Photo hidden notice
    expect(content).toContain("photoHiddenNotice");

    // 2. Claim verification errors visible
    expect(content).toContain("claimError");

    // 3. Verifies passport does NOT leak or read isMinor client-side
    expect(content).not.toContain("passport.isMinor");

    // Primary button has >= 48px touch target
    expect(content).toContain("min-h-[48px]");
  });

  it("verifies ShareButton enforces >= 44px touch targets across variants", () => {
    const filePath = resolve(
      process.cwd(),
      "src/components/public/share-button.tsx"
    );
    const content = readFileSync(filePath, "utf-8");

    expect(content).toContain("min-h-[44px]");
  });

  it("enforces clean Bengali copy without English parentheticals or slash dual-labels in tournamentsDirectory", () => {
    Object.values(bn.tournamentsDirectory).forEach((text) => {
      expect(text).not.toMatch(/\([A-Za-z\s]+\)/);
      expect(text).not.toContain("/");
    });
  });

  it("verifies PublicTopHeader is sticky, auth-aware, and globally rendered without page duplicates", () => {
    const headerPath = resolve(
      process.cwd(),
      "src/components/public/public-top-header.tsx"
    );
    const headerContent = readFileSync(headerPath, "utf-8");

    expect(headerContent).toContain("sticky top-0 z-30 relative bg-emerald-950");
    expect(headerContent).toContain("absolute inset-0 overflow-hidden pointer-events-none");
    expect(headerContent).toContain("HeaderCricketBackdrop");
    // Header text colour is applied per element ("text-white hover:text-amber-300")
    // instead of blanket descendant variants such as [&_a]:text-white, which used to
    // leak into the nested profile dropdown and render its labels white-on-white.
    expect(headerContent).toContain("text-white hover:text-amber-300");
    expect(headerContent).not.toContain("[&_a]:text-white");
    expect(headerContent).not.toContain("[&_a:hover]:text-amber-300");
    expect(headerContent).not.toContain("[&_span]:text-white");
    expect(headerContent).toContain("<Suspense");
    expect(headerContent).toContain("auth()");
    expect(headerContent).toContain("getServerLocale()");
    expect(headerContent).toContain("OrganizerProfileMenu");
    expect(headerContent).not.toContain("useState");
    expect(headerContent).not.toContain("onOpenChange");
    expect(headerContent).toContain('<header className="w-full sticky top-0 z-30 relative bg-emerald-950');
    expect(headerContent).not.toContain("overflow-hidden bg-emerald-950");
    expect(headerContent).toContain("LanguageToggle");
    expect(headerContent).toContain("min-h-[44px]");
    expect(headerContent).toContain('href="/tournaments"');
    const headerNav = headerContent.slice(
      headerContent.indexOf("<nav className="),
      headerContent.indexOf("</nav>")
    );
    const authBranchStart = headerNav.indexOf("{session?.user ? (");
    const loginBranchStart = headerNav.indexOf(": (", authBranchStart);
    expect(authBranchStart).toBeGreaterThan(-1);
    expect(loginBranchStart).toBeGreaterThan(authBranchStart);
    expect(headerNav.slice(0, authBranchStart)).not.toContain('href="/organizer/tournaments/new"');
    expect(headerNav.slice(authBranchStart, loginBranchStart)).toContain("OrganizerProfileMenu");
    expect(headerNav.slice(loginBranchStart)).toContain('href="/organizer/login"');

    const rootLayout = readFileSync(
      resolve(process.cwd(), "src/app/layout.tsx"),
      "utf-8"
    );
    expect(rootLayout).toContain('import { PublicTopHeader } from "@/components/public/public-top-header"');
    expect(rootLayout.match(/<PublicTopHeader \/>/g)).toHaveLength(2);
    expect(rootLayout).toContain("<LocaleProvider initialLocale={locale}>");
    expect(rootLayout).toContain("<LocaleProvider>");

    const homePath = resolve(process.cwd(), "src/app/page.tsx");
    const homeContent = readFileSync(homePath, "utf-8");
    const landingSectionsPath = resolve(
      process.cwd(),
      "src/components/public/landing-sections.tsx"
    );
    const landingSectionsContent = readFileSync(landingSectionsPath, "utf-8");
    expect(homeContent).not.toContain("PublicTopHeader");
    expect(homeContent).toContain("max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8");
    expect(homeContent).toContain("LandingHero");
    expect(landingSectionsContent).toContain('<h1 className="sr-only">');
    expect(homeContent).toContain("bg-slate-50");
    expect(homeContent).not.toContain("heroTitle");
    expect(homeContent).not.toContain("heroSubtitle");
    expect(homeContent).not.toContain("ctaStartTournament");
    expect(homeContent).not.toContain("viewAllLink");
    expect(homeContent).toContain("grid-cols-1 md:grid-cols-2 lg:grid-cols-3");

    const dirPath = resolve(process.cwd(), "src/app/tournaments/page.tsx");
    const dirContent = readFileSync(dirPath, "utf-8");
    expect(dirContent).not.toContain("PublicTopHeader");
    expect(dirContent).toContain("max-w-6xl");

    const matchContent = readFileSync(
      resolve(process.cwd(), "src/app/m/[id]/page.tsx"),
      "utf-8"
    );
    expect(matchContent).not.toContain("PublicTopHeader");

    const pinLoginContent = readFileSync(
      resolve(process.cwd(), "src/app/scorer/[matchId]/scorer-pin-login.tsx"),
      "utf-8"
    );
    expect(pinLoginContent).not.toContain("LanguageToggle");
  });
});
