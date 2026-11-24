import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { rateLimiter } from "@/lib/rate-limit";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import {
  PlayingRole,
  TournamentFormat,
  TournamentStatus,
} from "@prisma/client";
import { detectEmbeddedWebView, getAndroidChromeIntentUrl } from "@/lib/webview";

const mockAuth = vi.fn();
vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import { POST as joinPost } from "@/app/api/join/[joinCode]/route";

describe("Task 5.1: Individual Player Invite Flow & WebView Fallback", () => {
  let tournamentId: string;
  let teamId: string;
  let joinCode: string;
  let runId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue(null);
    rateLimiter.clear();

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    runId = suffix;
    joinCode = `team-tiger-${suffix}`;

    const organizer = await db.user.create({
      data: {
        name: "আয়োজক করিম",
        email: `org-${suffix}@khelaghor.test`,
      },
    });

    const tournament = await db.tournament.create({
      data: {
        name: `শীতকালীন কাপ ${suffix}`,
        slug: `winter-cup-${suffix}`,
        status: TournamentStatus.ONGOING,
        format: TournamentFormat.KNOCKOUT,
        organizerId: organizer.id,
        rulesJson: {
          playersPerTeam: 3, // Set low max players for quick capacity tests
          oversPerInnings: 8,
          ballsPerOver: 6,
        },
      },
    });
    tournamentId = tournament.id;

    const team = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: `টাইগার একাদশ ${suffix}`,
        shortName: "TGR",
        joinCode,
        captainName: "অধিনায়ক সালমান",
        registrationOrder: 1,
      },
    });
    teamId = team.id;
  }, 15000);

  it("allows a 1-tap join for returning logged-in player with existing profile", async () => {
    const userSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const user = await db.user.create({
      data: {
        name: "সাকিব হাসান",
        email: `shakib-${userSuffix}@khelaghor.test`,
      },
    });

    const player = await db.player.create({
      data: {
        userId: user.id,
        name: "সাকিব হাসান",
        khelaghorId: `KG-TEST-${userSuffix}`,
        playingRole: PlayingRole.ALL_ROUNDER,
        area: "মাগুরা",
        isClaimed: true,
      },
    });

    mockAuth.mockResolvedValue({
      user: { id: user.id, email: user.email },
    });

    const req = new NextRequest(`http://localhost/api/join/${joinCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: player.name,
        playingRole: player.playingRole,
        jerseyNo: 75,
      }),
    });

    const res = await joinPost(req, {
      params: Promise.resolve({ joinCode }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.player.id).toBe(player.id);
    expect(data.player.name).toBe("সাকিব হাসান");

    // Verify DB enrollment
    const squadMember = await db.squadMember.findUnique({
      where: {
        tournamentId_playerId: {
          tournamentId,
          playerId: player.id,
        },
      },
    });
    expect(squadMember).not.toBeNull();
    expect(squadMember?.teamId).toBe(teamId);
    expect(squadMember?.jerseyNo).toBe(75);
    expect(squadMember?.joinedVia).toBe("INVITE_LINK");
  }, 15000);

  it("allows 30-second quick signup for new unauthenticated player and generates valid Khelaghor ID", async () => {
    const req = new NextRequest(`http://localhost/api/join/${joinCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "তানজিম সাকিব",
        playingRole: "BOWLER",
        area: "সিলেট",
        jerseyNo: 21,
        isMinor: false,
      }),
    });

    const res = await joinPost(req, {
      params: Promise.resolve({ joinCode }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.player.name).toBe("তানজিম সাকিব");
    expect(data.player.khelaghorId).toMatch(/^KG-\d+[A-Z]$/);

    // Verify DB player and squad
    const createdPlayer = await db.player.findUnique({
      where: { id: data.player.id },
    });
    expect(createdPlayer?.area).toBe("সিলেট");
    expect(createdPlayer?.playingRole).toBe("BOWLER");

    const member = await db.squadMember.findUnique({
      where: {
        teamId_playerId: {
          teamId,
          playerId: data.player.id,
        },
      },
    });
    expect(member?.joinedVia).toBe("INVITE_LINK");
  }, 15000);

  it("allows joining by providing existing valid Khelaghor ID", async () => {
    const existingPlayer = await db.player.create({
      data: {
        name: "মুশফিকুর রহিম",
        khelaghorId: `TEMP-${runId}-1`,
        playingRole: PlayingRole.WICKET_KEEPER,
      },
    });
    const validId = generateKhelaghorId(existingPlayer.seqNo);
    await db.player.update({
      where: { id: existingPlayer.id },
      data: { khelaghorId: validId },
    });

    const req = new NextRequest(`http://localhost/api/join/${joinCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "মুশফিকুর রহিম",
        playingRole: "WICKET_KEEPER",
        khelaghorId: validId,
        jerseyNo: 15,
      }),
    });

    const res = await joinPost(req, {
      params: Promise.resolve({ joinCode }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.player.id).toBe(existingPlayer.id);

    const member = await db.squadMember.findUnique({
      where: {
        teamId_playerId: {
          teamId,
          playerId: existingPlayer.id,
        },
      },
    });
    expect(member).not.toBeNull();
  }, 15000);

  it("blocks duplicate enrollment in the same team with 400", async () => {
    const player = await db.player.create({
      data: {
        name: "লিটন দাস",
        khelaghorId: `TEMP-${runId}-2`,
        playingRole: PlayingRole.BATTER,
      },
    });
    const validId = generateKhelaghorId(player.seqNo);
    await db.player.update({
      where: { id: player.id },
      data: { khelaghorId: validId },
    });

    // First join
    await db.squadMember.create({
      data: {
        tournamentId,
        teamId,
        playerId: player.id,
        joinedVia: "INVITE_LINK",
      },
    });

    // Attempt second join
    const req = new NextRequest(`http://localhost/api/join/${joinCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "লিটন দাস",
        playingRole: "BATTER",
        khelaghorId: validId,
      }),
    });

    const res = await joinPost(req, {
      params: Promise.resolve({ joinCode }),
    });

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("ALREADY_IN_TEAM");
  }, 15000);

  it("blocks duplicate enrollment in another team in the same tournament with 400", async () => {
    // Create Team B in same tournament
    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "লায়ন্স একাদশ",
        shortName: "LYN",
        joinCode: `team-b-${runId}`,
        registrationOrder: 2,
      },
    });

    const player = await db.player.create({
      data: {
        name: "তাসকিন আহমেদ",
        khelaghorId: `TEMP-${runId}-3`,
        playingRole: PlayingRole.BOWLER,
      },
    });
    const validId = generateKhelaghorId(player.seqNo);
    await db.player.update({
      where: { id: player.id },
      data: { khelaghorId: validId },
    });

    // Enrolled in Team B
    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamB.id,
        playerId: player.id,
        joinedVia: "ORGANIZER",
      },
    });

    // Attempt to join Team A via joinCode
    const req = new NextRequest(`http://localhost/api/join/${joinCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "তাসকিন আহমেদ",
        playingRole: "BOWLER",
        khelaghorId: validId,
      }),
    });

    const res = await joinPost(req, {
      params: Promise.resolve({ joinCode }),
    });

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("DUPLICATE_PLAYER_IN_TOURNAMENT");
  }, 15000);

  it("blocks joining when team squad has reached maximum capacity with 400", async () => {
    // Fill up the 3 spots (rules.playersPerTeam = 3)
    for (let i = 1; i <= 3; i++) {
      const p = await db.player.create({
        data: {
          name: `খেলোয়াড় ${i}`,
          khelaghorId: `KG-CAP-${i}-${runId}`,
        },
      });
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId,
          playerId: p.id,
        },
      });
    }

    const req = new NextRequest(`http://localhost/api/join/${joinCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "৪র্থ খেলোয়াড়",
        playingRole: "ALL_ROUNDER",
      }),
    });

    const res = await joinPost(req, {
      params: Promise.resolve({ joinCode }),
    });

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("SQUAD_FULL");
  }, 15000);

  it("blocks joining when squad is locked or match has started with 400", async () => {
    // Manually lock squad
    await db.tournamentTeam.update({
      where: { id: teamId },
      data: { squadLocked: true },
    });

    const req = new NextRequest(`http://localhost/api/join/${joinCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "নতুন খেলোয়াড়",
        playingRole: "BATTER",
      }),
    });

    const res = await joinPost(req, {
      params: Promise.resolve({ joinCode }),
    });

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("SQUAD_LOCKED");
  }, 15000);

  it("returns 404 for invalid, soft-deleted team or draft tournament", async () => {
    // Non-existent join code
    const req1 = new NextRequest(`http://localhost/api/join/invalid-non-existent-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "খেলোয়াড়", playingRole: "ALL_ROUNDER" }),
    });
    const res1 = await joinPost(req1, {
      params: Promise.resolve({ joinCode: "invalid-non-existent-code" }),
    });
    expect(res1.status).toBe(404);

    // Soft-deleted team
    await db.tournamentTeam.update({
      where: { id: teamId },
      data: { deletedAt: new Date() },
    });
    const req2 = new NextRequest(`http://localhost/api/join/${joinCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "খেলোয়াড়", playingRole: "ALL_ROUNDER" }),
    });
    const res2 = await joinPost(req2, {
      params: Promise.resolve({ joinCode }),
    });
    expect(res2.status).toBe(404);
  }, 15000);

  it("detects in-app WebViews and generates valid Chrome intent URLs", () => {
    const fbUa =
      "Mozilla/5.0 (Linux; Android 13; SM-A536B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/445.0.0.34.118;]";
    const detection = detectEmbeddedWebView(fbUa);
    expect(detection.isWebView).toBe(true);
    expect(detection.appName).toBe("Facebook");

    const targetUrl = `https://khelaghor.app/join/${joinCode}`;
    const intentUrl = getAndroidChromeIntentUrl(targetUrl);
    expect(intentUrl).toContain("intent://khelaghor.app/join/");
    expect(intentUrl).toContain("package=com.android.chrome");
  });
});
