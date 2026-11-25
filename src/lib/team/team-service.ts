import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import { generateKhelaghorId, parseKhelaghorId } from "@/lib/security/khelaghor-id";
import { normalizePhone, hashPhoneHmac } from "@/lib/security/phone-hmac";
import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { slugifyTitle } from "@/lib/tournament/slug";
import crypto from "crypto";
import { Prisma, TeamApprovalStatus } from "@prisma/client";
import {
  BulkAddTeamsSchema,
  CaptainSquadSubmitSchema,
  PublicTeamRegisterSchema,
  IndividualPlayerJoinSchema,
} from "./team-schema";

export class TeamServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 429 | 500;
  readonly code: string;

  constructor(
    message: string,
    status: 400 | 401 | 403 | 404 | 429 | 500,
    code: string
  ) {
    super(message);
    this.name = "TeamServiceError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Common cricket keywords mapped to 3-letter English short names.
 */
const CRICKET_KEYWORD_SHORT_MAP: Record<string, string> = {
  টাইটান্স: "TTN",
  ডায়নামাইটস: "DMD",
  গ্ল্যাডিয়েটর্স: "GLG",
  ওয়ারিয়র্স: "WAR",
  রাইডার্স: "RDR",
  ফাইটার্স: "FTR",
  ব্লাস্টার্স: "BLS",
  কিংস: "KNG",
  লায়ন্স: "LNS",
  উইজার্ডস: "WZD",
  জাগুয়ার্স: "JGR",
  মেটিওরস: "MTR",
  থান্ডার্স: "THN",
  পাইওনিয়ার্স: "PNR",
  রয়্যালস: "RYL",
  বুলস: "BLS",
  মার্ভেলস: "MVL",
  ক্রুসেডার্স: "CRS",
  ফ্যালকনস: "FLC",
  নাইটস: "KNT",
  স্ট্রাইকার্স: "STR",
  চ্যালেঞ্জার্স: "CHL",
  মিরপুর: "MIR",
  ধানমন্ডি: "DMD",
  গুলশান: "GLS",
  উত্তরা: "UTR",
  মতিঝিল: "MTJ",
  মোহাম্মদপুর: "MHP",
  বাড্ডা: "BDA",
  বনশ্রী: "BNS",
  লালবাগ: "LBG",
  ওয়ারী: "WAR",
  খিলগাঁও: "KHG",
  যাত্রাবাড়ী: "JTB",
  মহাখালী: "MHK",
  তেজগাঁও: "TJG",
  পল্টন: "PLT",
  রামপুরা: "RMP",
  বাসাবো: "BSB",
  মালিবাগ: "MLB",
  কমলাপুর: "KML",
  ফার্মগেট: "FMG",
  কাফরুল: "KFR",
  শ্যামলী: "SYM",
  চকবাজার: "CKB",
  কেরানীগঞ্জ: "KRG",
};

/**
 * Derives a clean 3-5 character shortName for a team (Bengali or English).
 */
export function generateTeamShortName(teamName: string, index?: number): string {
  const trimmed = teamName.trim();

  // If contains ASCII letters, extract uppercase initials or leading letters
  const asciiWords = trimmed.match(/[a-zA-Z]+/g);
  if (asciiWords && asciiWords.length > 0) {
    if (asciiWords.length >= 2) {
      const initials = asciiWords.map((w) => w[0].toUpperCase()).join("");
      return initials.slice(0, 5);
    }
    return asciiWords[0].slice(0, 4).toUpperCase();
  }

  // Check known Bengali cricket keywords
  const words = trimmed.split(/\s+/);
  if (words.length >= 2) {
    const firstWordShort = CRICKET_KEYWORD_SHORT_MAP[words[0]];
    const secondWordShort = CRICKET_KEYWORD_SHORT_MAP[words[1]];
    if (firstWordShort && secondWordShort) {
      return (firstWordShort.slice(0, 2) + secondWordShort.slice(0, 2)).toUpperCase();
    }
    if (secondWordShort) {
      return secondWordShort;
    }
    if (firstWordShort) {
      return firstWordShort;
    }
  } else if (words.length === 1 && CRICKET_KEYWORD_SHORT_MAP[words[0]]) {
    return CRICKET_KEYWORD_SHORT_MAP[words[0]];
  }

  // Fallback: take first letter of each Bengali word up to 4 chars
  const banglaInitials = words
    .map((w) => Array.from(w)[0])
    .filter(Boolean)
    .join("");

  if (banglaInitials.length >= 2) {
    return banglaInitials.slice(0, 4);
  }

  return `T-${index ?? 1}`;
}

/**
 * Generates a URL-safe random-suffix joinCode for Captain Squad Links.
 * Safely handles Bangla-only team names (never falling back to "tournament-2026-...").
 * Example: "mirpur-titans-7k2m9f1a" or "bns-7k2m9f1a" or "team-7k2m9f1a"
 */
export function generateJoinCode(teamName: string): string {
  const rawSlug = slugifyTitle(teamName);
  let baseSlug =
    rawSlug && !rawSlug.startsWith("tournament-")
      ? rawSlug.slice(0, 20).replace(/-+$/g, "")
      : "";

  if (!baseSlug) {
    const shortAscii = generateTeamShortName(teamName)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    baseSlug = shortAscii.length >= 2 ? shortAscii : "team";
  }

  const randomSuffix = crypto.randomBytes(4).toString("hex");
  return `${baseSlug}-${randomSuffix}`;
}

/**
 * Bulk adds multiple teams from newline-separated text.
 * Batch inserts teams with sequential registrationOrder and unique joinCodes.
 * Speed requirement: 24 teams added in <10 seconds.
 */
export async function bulkAddTeams(
  tournamentId: string,
  teamNamesText: string,
  userId: string | null | undefined
) {
  // 1. Check authority
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new TeamServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  // 2. Validate input
  const parsed = BulkAddTeamsSchema.safeParse({ tournamentId, teamNamesText });
  if (!parsed.success) {
    throw new TeamServiceError(
      parsed.error.issues[0]?.message || "Invalid input",
      400,
      "VALIDATION_ERROR"
    );
  }

  const rawLines = teamNamesText.split(/\r?\n/);
  const teamNames = rawLines
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (teamNames.length === 0) {
    throw new TeamServiceError(
      "কমপক্ষে একটি দলের নাম লিখুন",
      400,
      "EMPTY_TEAM_NAMES"
    );
  }

  // 3. Check tournament existence
  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, deletedAt: true },
  });
  if (!tournament || tournament.deletedAt) {
    throw new TeamServiceError(
      bn.squad.tournamentNotFound,
      404,
      "TOURNAMENT_NOT_FOUND"
    );
  }

  // 4. Determine starting registrationOrder
  const maxOrderResult = await db.tournamentTeam.aggregate({
    where: { tournamentId, deletedAt: null },
    _max: { registrationOrder: true },
  });
  const startingOrder = (maxOrderResult._max.registrationOrder ?? 0) + 1;

  const buildBatch = () => {
    let nextOrder = startingOrder;
    const usedJoinCodes = new Set<string>();
    return teamNames.map((name) => {
      const regOrder = nextOrder++;
      const shortName = generateTeamShortName(name, regOrder);
      let joinCode = generateJoinCode(name);
      while (usedJoinCodes.has(joinCode)) {
        joinCode = generateJoinCode(name);
      }
      usedJoinCodes.add(joinCode);
      return {
        tournamentId,
        name,
        shortName,
        joinCode,
        registrationOrder: regOrder,
        approvalStatus: TeamApprovalStatus.APPROVED,
        registrationOpen: true,
        squadLocked: false,
      };
    });
  };

  // 5. Fast batch insert via createMany with joinCode collision retry
  let teamsToCreate = buildBatch();
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await db.$transaction(async (tx) => {
        await tx.tournamentTeam.createMany({
          data: teamsToCreate,
        });
      });
      break;
    } catch (err: unknown) {
      const isJoinCodeCollision =
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002" &&
        String(err.meta?.target || "").includes("joinCode");
      if (isJoinCodeCollision && attempt < 4) {
        teamsToCreate = buildBatch();
        continue;
      }
      throw err;
    }
  }

  // Return the newly created teams
  const createdTeams = await db.tournamentTeam.findMany({
    where: {
      tournamentId,
      joinCode: { in: teamsToCreate.map((t) => t.joinCode) },
    },
    orderBy: { registrationOrder: "asc" },
  });

  return createdTeams;
}

/**
 * Retrieves team details, tournament rules, existing squad, and locked status for /squad/[joinCode].
 * Zero-OAuth friendly.
 */
export async function getTeamByJoinCode(joinCode: string) {
  if (!joinCode || typeof joinCode !== "string") {
    throw new TeamServiceError(bn.squad.teamNotFound, 404, "INVALID_JOIN_CODE");
  }

  const cleanCode = joinCode.trim().toLowerCase();

  const team = await db.tournamentTeam.findUnique({
    where: { joinCode: cleanCode },
    include: {
      tournament: {
        select: {
          id: true,
          name: true,
          slug: true,
          pitchType: true,
          rulesJson: true,
          status: true,
          deletedAt: true,
        },
      },
      squad: {
        where: { isActive: true, player: { deletedAt: null } },
        include: {
          player: {
            select: {
              id: true,
              khelaghorId: true,
              name: true,
              area: true,
              playingRole: true,
              isMinor: true,
              photoUrl: true,
              hidePhotoPublicly: true,
              isPublic: true,
              battingStyle: true,
              bowlingStyle: true,
              deletedAt: true,
            },
          },
        },
        orderBy: [{ isCaptain: "desc" }, { createdAt: "asc" }],
      },
      matchesAsTeamA: {
        where: { status: { in: ["LIVE", "COMPLETED"] }, deletedAt: null },
        select: { id: true },
      },
      matchesAsTeamB: {
        where: { status: { in: ["LIVE", "COMPLETED"] }, deletedAt: null },
        select: { id: true },
      },
    },
  });

  if (
    !team ||
    team.deletedAt ||
    !team.tournament ||
    team.tournament.deletedAt !== null ||
    team.tournament.status === "ARCHIVED"
  ) {
    throw new TeamServiceError(bn.squad.teamNotFound, 404, "TEAM_NOT_FOUND");
  }

  if (team.approvalStatus !== TeamApprovalStatus.APPROVED) {
    throw new TeamServiceError(
      "টিমটি এখনও অনুমোদিত হয়নি। আয়োজকের অনুমোদনের জন্য অপেক্ষা করুন।",
      400,
      "TEAM_NOT_APPROVED"
    );
  }

  // A team's squad is locked if manually locked or if either match has started
  const hasStartedMatch =
    team.matchesAsTeamA.length > 0 || team.matchesAsTeamB.length > 0;
  const isLocked = team.squadLocked || hasStartedMatch;

  // Filter soft-deleted squad players and mask minor or private photos
  const sanitizedSquad = team.squad
    .filter((s) => s.player.deletedAt === null)
    .map((s) => ({
      ...s,
      player: {
        ...s.player,
        photoUrl:
          s.player.isMinor || s.player.hidePhotoPublicly || !s.player.isPublic
            ? null
            : s.player.photoUrl,
      },
    }));

  return {
    team: {
      id: team.id,
      name: team.name,
      shortName: team.shortName,
      joinCode: team.joinCode,
      captainName: team.captainName,
      approvalStatus: team.approvalStatus,
      squadLocked: team.squadLocked,
    },
    tournament: team.tournament,
    squad: sanitizedSquad,
    isLocked,
  };
}

/**
 * Submits squad players for a team via zero-login Captain Squad Link.
 * Rate-limited via RATE_LIMIT_PRESETS.CAPTAIN_SQUAD_SUBMIT.
 * Rejects edits if squad is locked.
 * Enforces tournament-wide single player enrollment via @@unique([tournamentId, playerId]).
 */
export async function submitCaptainSquad(
  joinCode: string,
  rawInput: unknown,
  clientIp: string
) {
  // 1a. IP burst rate-limit check (prevents bot spray across many joinCodes from 1 IP)
  const ipBurst = await rateLimiter.checkAsync(
    `squad-submit-ip:${clientIp}`,
    RATE_LIMIT_PRESETS.SQUAD_SUBMIT_IP_BURST
  );
  if (!ipBurst.success) {
    throw new TeamServiceError(
      bn.rateLimit.tooManyRequests,
      429,
      "RATE_LIMITED"
    );
  }

  // 1b. Per-joinCode+IP rate-limit check (10 submits per 15 mins for the captain)
  const rl = await rateLimiter.checkAsync(
    `squad-submit:${joinCode}:${clientIp}`,
    RATE_LIMIT_PRESETS.CAPTAIN_SQUAD_SUBMIT
  );
  if (!rl.success) {
    throw new TeamServiceError(
      bn.rateLimit.tooManyRequests,
      429,
      "RATE_LIMITED"
    );
  }

  // 2. Validate payload
  const parsed = CaptainSquadSubmitSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new TeamServiceError(
      firstIssue?.message || "Invalid squad data",
      400,
      "VALIDATION_ERROR"
    );
  }

  const { players } = parsed.data;

  // 3. Verify exactly 0 or 1 captain designated
  const captainCount = players.filter((p) => p.isCaptain).length;
  if (captainCount > 1) {
    throw new TeamServiceError(
      bn.squad.singleCaptainRequired,
      400,
      "MULTIPLE_CAPTAINS"
    );
  }

  // 4. Fetch team & verify lock state
  const teamData = await getTeamByJoinCode(joinCode);
  if (teamData.isLocked) {
    throw new TeamServiceError(
      bn.squad.squadLockedDesc,
      400,
      "SQUAD_LOCKED"
    );
  }

  if (teamData.team.approvalStatus !== TeamApprovalStatus.APPROVED) {
    throw new TeamServiceError(
      "দলটি এখনো অনুমোদিত নয়",
      400,
      "TEAM_NOT_APPROVED"
    );
  }

  const tournamentId = teamData.tournament.id;
  const teamId = teamData.team.id;

  // 5. Enforce playersPerTeam ceiling if specified
  const rules = teamData.tournament.rulesJson as { playersPerTeam?: number };
  const maxPlayers = rules?.playersPerTeam ?? 9;
  if (players.length > maxPlayers) {
    throw new TeamServiceError(
      `${bn.squad.maxPlayersReached} (${maxPlayers})`,
      400,
      "MAX_PLAYERS_EXCEEDED"
    );
  }

  // 6. Execute atomic squad synchronization inside transaction (Diff-Sync)
  try {
    const result = await db.$transaction(async (tx) => {
      // Fetch current squad members for this team to support non-destructive diff sync
      const existingSquad = await tx.squadMember.findMany({
        where: { teamId },
        include: { player: true },
      });

      const matchedSquadMemberIds = new Set<string>();
      const resolvedPlayerIds: Array<{
        playerId: string;
        jerseyNo: number | null;
        isCaptain: boolean;
      }> = [];

      for (const p of players) {
        let resolvedPlayerId: string;

        // Case A: If player provided Khelaghor ID, lookup and verify
        if (p.khelaghorId) {
          const parsedId = parseKhelaghorId(p.khelaghorId);
          if (!parsedId) {
            throw new TeamServiceError(
              bn.squad.playerLookupFailed,
              400,
              "INVALID_KHELAGHOR_ID"
            );
          }

          const existingPlayer = await tx.player.findUnique({
            where: { khelaghorId: p.khelaghorId.toUpperCase() },
          });

          if (!existingPlayer || existingPlayer.deletedAt) {
            throw new TeamServiceError(
              bn.squad.playerLookupFailed,
              404,
              "PLAYER_NOT_FOUND"
            );
          }

          // Check if already in another team in this tournament
          const otherEnrollment = await tx.squadMember.findFirst({
            where: {
              tournamentId,
              playerId: existingPlayer.id,
              teamId: { not: teamId },
              isActive: true,
            },
          });

          if (otherEnrollment) {
            throw new TeamServiceError(
              bn.squad.duplicatePlayerInTournament,
              400,
              "DUPLICATE_PLAYER_IN_TOURNAMENT"
            );
          }

          // Scope isMinor updates safely: never overwrite real claimed user accounts
          if (!existingPlayer.isClaimed && !existingPlayer.userId) {
            if (p.isMinor && (!existingPlayer.isMinor || !existingPlayer.hidePhotoPublicly || existingPlayer.isPublic)) {
              await tx.player.update({
                where: { id: existingPlayer.id },
                data: {
                  isMinor: true,
                  hidePhotoPublicly: true,
                  isPublic: false,
                },
              });
            }
          }

          const foundInSquad = existingSquad.find((s) => s.playerId === existingPlayer.id);
          if (foundInSquad) {
            matchedSquadMemberIds.add(foundInSquad.id);
          }

          resolvedPlayerId = existingPlayer.id;
        } else {
          // Case B: Match an existing squad member on this team by id or unmatched shadow name
          const matchedMember = p.id
            ? existingSquad.find(
                (s) => s.player.id === p.id && !matchedSquadMemberIds.has(s.id)
              )
            : existingSquad.find(
                (s) =>
                  !matchedSquadMemberIds.has(s.id) &&
                  !s.player.isClaimed &&
                  !s.player.userId &&
                  s.player.name.trim().toLowerCase() === p.name.trim().toLowerCase()
              );

          if (matchedMember) {
            matchedSquadMemberIds.add(matchedMember.id);
            resolvedPlayerId = matchedMember.player.id;

            // Update existing shadow player details in-place without creating duplicate shadow player
            if (!matchedMember.player.isClaimed && !matchedMember.player.userId) {
              const isMinor = Boolean(p.isMinor);
              await tx.player.update({
                where: { id: resolvedPlayerId },
                data: {
                  name: p.name.trim(),
                  area: p.area?.trim() || null,
                  playingRole: p.playingRole,
                  isMinor,
                  hidePhotoPublicly: isMinor ? true : matchedMember.player.hidePhotoPublicly,
                  isPublic: isMinor ? false : matchedMember.player.isPublic,
                },
              });
            }
          } else {
            // Case C: Create brand new shadow player profile (Default minors to isPublic: false)
            const isMinor = Boolean(p.isMinor);
            const tempId = `TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const shadow = await tx.player.create({
              data: {
                name: p.name.trim(),
                area: p.area?.trim() || null,
                playingRole: p.playingRole,
                isMinor,
                hidePhotoPublicly: isMinor,
                khelaghorId: tempId,
                isClaimed: false,
                isPublic: isMinor ? false : true,
              },
            });

            let seq = shadow.seqNo;
            let finalKhelaghorId = generateKhelaghorId(seq);
            let attempts = 0;
            while (attempts < 50) {
              const collision = await tx.player.findUnique({
                where: { khelaghorId: finalKhelaghorId },
                select: { id: true },
              });
              if (!collision || collision.id === shadow.id) {
                break;
              }
              const nextSeqRes = await tx.$queryRaw<Array<{ nextval: bigint }>>`
                SELECT nextval('"Player_seqNo_seq"')
              `;
              seq = Number(nextSeqRes[0].nextval);
              finalKhelaghorId = generateKhelaghorId(seq);
              attempts++;
            }

            await tx.player.update({
              where: { id: shadow.id },
              data: { khelaghorId: finalKhelaghorId },
            });

            resolvedPlayerId = shadow.id;
          }
        }

        resolvedPlayerIds.push({
          playerId: resolvedPlayerId,
          jerseyNo: p.jerseyNo ?? null,
          isCaptain: p.isCaptain ?? false,
        });
      }

      // Check for internal duplicates within the submitted array
      const idSet = new Set<string>();
      for (const item of resolvedPlayerIds) {
        if (idSet.has(item.playerId)) {
          throw new TeamServiceError(
            bn.squad.duplicatePlayerInTournament,
            400,
            "DUPLICATE_PLAYER_IN_SUBMISSION"
          );
        }
        idSet.add(item.playerId);
      }

      // Diff-sync squad members: update existing or insert new members
      for (const item of resolvedPlayerIds) {
        const existingMember = existingSquad.find((s) => s.playerId === item.playerId);
        if (existingMember) {
          await tx.squadMember.update({
            where: { id: existingMember.id },
            data: {
              jerseyNo: item.jerseyNo,
              isCaptain: item.isCaptain,
              isApproved: true,
              isActive: true,
            },
          });
        } else {
          await tx.squadMember.create({
            data: {
              tournamentId,
              teamId,
              playerId: item.playerId,
              jerseyNo: item.jerseyNo,
              isCaptain: item.isCaptain,
              joinedVia: "CAPTAIN_LINK",
              isApproved: true,
              isActive: true,
            },
          });
        }
      }

      // Safe deletion: only delete squad members that were added via CAPTAIN_LINK and not re-submitted.
      // Avoid wiping unrelated squad members (e.g. joinedVia: INVITE_LINK, ORGANIZER, INLINE_MATCH, PUBLIC_REGISTRATION).
      const resolvedIdSet = new Set(resolvedPlayerIds.map((r) => r.playerId));
      for (const existingMember of existingSquad) {
        if (
          !resolvedIdSet.has(existingMember.playerId) &&
          existingMember.joinedVia === "CAPTAIN_LINK"
        ) {
          await tx.squadMember.delete({
            where: { id: existingMember.id },
          });
        }
      }

      // Update captainName on team if designated
      const captainItem = players.find((p) => p.isCaptain);
      await tx.tournamentTeam.update({
        where: { id: teamId },
        data: { captainName: captainItem ? captainItem.name.trim() : null },
      });

      return { count: resolvedPlayerIds.length };
    });

    return {
      success: true,
      message: bn.squad.squadSubmitted,
      count: result.count,
    };
  } catch (err: unknown) {
    if (err instanceof TeamServiceError) {
      throw err;
    }
    // Handle Prisma unique constraint violation for [tournamentId, playerId]
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new TeamServiceError(
        bn.squad.duplicatePlayerInTournament,
        400,
        "DUPLICATE_PLAYER_IN_TOURNAMENT"
      );
    }
    throw err;
  }
}

/**
 * Registers a team publicly via Facebook/social link (/register/[slug]).
 * Landed in approvalStatus: PENDING.
 * Rate-limited via RATE_LIMIT_PRESETS.PUBLIC_REGISTRATION.
 * Hides phone number with HMAC-SHA256.
 */
export async function registerPublicTeam(
  tournamentSlug: string,
  rawInput: unknown,
  clientIp: string
) {
  // 1. Validate input first so we can scope rate limiting without falsely blocking shared ground Wi-Fi/CGNAT
  const parsed = PublicTeamRegisterSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new TeamServiceError(
      firstIssue?.message || "Invalid registration data",
      400,
      "VALIDATION_ERROR"
    );
  }

  const { teamName, captainName, captainPhone, players } = parsed.data;

  // 2. CGNAT-safe rate-limit checks:
  // (a) Per-IP+tournament burst cap (allows multiple teams on shared ground Wi-Fi)
  const ipBurstRl = await rateLimiter.checkAsync(
    `public-reg-ip:${tournamentSlug}:${clientIp}`,
    RATE_LIMIT_PRESETS.PUBLIC_REGISTRATION_IP_BURST
  );
  if (!ipBurstRl.success) {
    throw new TeamServiceError(
      bn.rateLimit.tooManyRequests,
      429,
      "RATE_LIMITED"
    );
  }

  // (b) Strict per-phone/team+IP limit (3 per hour) to stop spam retries
  const normalizedPhone = normalizePhone(captainPhone);
  let phoneSecret = process.env.PHONE_HMAC_SECRET;
  if (!phoneSecret) {
    if (process.env.NODE_ENV === "production") {
      throw new TeamServiceError(
        "সার্ভার কনফিগারেশন ত্রুটি: PHONE_HMAC_SECRET সেট করা নেই",
        500,
        "CONFIG_ERROR"
      );
    }
    phoneSecret = "59e94d704ba247b0464ac5f8ecc9c35035cc38432b55ca9b1c4ae1c9adf9ca18";
  }
  const captainPhoneHmac = hashPhoneHmac(normalizedPhone, phoneSecret);

  const rl = await rateLimiter.checkAsync(
    `public-reg:${tournamentSlug}:${clientIp}:${captainPhoneHmac}`,
    RATE_LIMIT_PRESETS.PUBLIC_REGISTRATION
  );
  if (!rl.success) {
    throw new TeamServiceError(
      bn.rateLimit.tooManyRequests,
      429,
      "RATE_LIMITED"
    );
  }

  // 3. Find tournament & check public registration open
  const tournament = await db.tournament.findUnique({
    where: { slug: tournamentSlug },
    select: {
      id: true,
      publicRegistrationOpen: true,
      deletedAt: true,
      rulesJson: true,
    },
  });

  if (!tournament || tournament.deletedAt) {
    throw new TeamServiceError(
      bn.squad.tournamentNotFound,
      404,
      "TOURNAMENT_NOT_FOUND"
    );
  }

  if (!tournament.publicRegistrationOpen) {
    throw new TeamServiceError(
      bn.registration.registrationClosed,
      400,
      "REGISTRATION_CLOSED"
    );
  }

  // 4. Generate identifiers
  const shortName = generateTeamShortName(teamName);

  // 5. Transactionally create team with PENDING status and unapproved squad members
  try {
    let createdTeam = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const joinCode = generateJoinCode(teamName);
      try {
        createdTeam = await db.$transaction(async (tx) => {
          const team = await tx.tournamentTeam.create({
            data: {
              tournamentId: tournament.id,
              name: teamName,
              shortName,
              joinCode,
              captainName,
              captainPhoneHmac,
              approvalStatus: TeamApprovalStatus.PENDING,
              registrationOrder: null, // Assigned upon approval
              registrationOpen: true,
              squadLocked: false,
            },
          });

          // Create shadow players and unapproved squad members
          for (let i = 0; i < players.length; i++) {
            const p = players[i] as (typeof players)[number] & { isMinor?: boolean };
            const isMinor = Boolean(p.isMinor);
            const tempId = `TEMP-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
            const shadow = await tx.player.create({
              data: {
                name: p.name,
                area: p.area || null,
                playingRole: p.playingRole,
                isMinor,
                hidePhotoPublicly: isMinor ? true : false,
                khelaghorId: tempId,
                isClaimed: false,
                isPublic: isMinor ? false : true,
              },
            });

            let seq = shadow.seqNo;
            let finalKhelaghorId = generateKhelaghorId(seq);
            let khelaghorAttempts = 0;
            while (khelaghorAttempts < 50) {
              const collision = await tx.player.findUnique({
                where: { khelaghorId: finalKhelaghorId },
                select: { id: true },
              });
              if (!collision || collision.id === shadow.id) {
                break;
              }
              const nextSeqRes = await tx.$queryRaw<Array<{ nextval: bigint }>>`
                SELECT nextval('"Player_seqNo_seq"')
              `;
              seq = Number(nextSeqRes[0].nextval);
              finalKhelaghorId = generateKhelaghorId(seq);
              khelaghorAttempts++;
            }

            await tx.player.update({
              where: { id: shadow.id },
              data: { khelaghorId: finalKhelaghorId },
            });

            await tx.squadMember.create({
              data: {
                tournamentId: tournament.id,
                teamId: team.id,
                playerId: shadow.id,
                isCaptain: i === 0,
                joinedVia: "PUBLIC_REGISTRATION",
                isApproved: false, // Hidden until organizer approves team
              },
            });
          }

          return team;
        });
        break;
      } catch (innerErr: unknown) {
        const isJoinCodeCollision =
          innerErr instanceof Prisma.PrismaClientKnownRequestError &&
          innerErr.code === "P2002" &&
          String(innerErr.meta?.target || "").includes("joinCode");
        if (isJoinCodeCollision && attempt < 4) {
          continue;
        }
        throw innerErr;
      }
    }

    if (!createdTeam) {
      throw new TeamServiceError(
        "টিম নিবন্ধন সম্পন্ন করা যায়নি, আবার চেষ্টা করুন",
        400,
        "REGISTRATION_FAILED"
      );
    }

    return {
      success: true,
      message: bn.registration.regSuccessPendingTitle,
      teamId: createdTeam.id,
      approvalStatus: TeamApprovalStatus.PENDING,
    };
  } catch (err: unknown) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const target = String(err.meta?.target || "");
      if (target.includes("tournamentId") && target.includes("playerId")) {
        throw new TeamServiceError(
          bn.squad.duplicatePlayerInTournament,
          400,
          "DUPLICATE_PLAYER_IN_TOURNAMENT"
        );
      }
    }
    throw err;
  }
}

/**
 * Approves or rejects a pending team in the organizer approval queue.
 * On APPROVE: assigns next sequential registrationOrder and marks squad members approved.
 */
export async function approveOrRejectTeam(
  tournamentId: string,
  teamId: string,
  action: "APPROVE" | "REJECT",
  userId: string | null | undefined
) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new TeamServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const team = await db.tournamentTeam.findFirst({
    where: { id: teamId, tournamentId, deletedAt: null },
  });

  if (!team) {
    throw new TeamServiceError(bn.squad.teamNotFound, 404, "TEAM_NOT_FOUND");
  }

  if (action === "APPROVE") {
    return await db.$transaction(async (tx) => {
      // Find next registrationOrder
      const maxOrderResult = await tx.tournamentTeam.aggregate({
        where: {
          tournamentId,
          approvalStatus: TeamApprovalStatus.APPROVED,
          deletedAt: null,
        },
        _max: { registrationOrder: true },
      });
      const nextOrder = (maxOrderResult._max.registrationOrder ?? 0) + 1;

      const updated = await tx.tournamentTeam.update({
        where: { id: teamId },
        data: {
          approvalStatus: TeamApprovalStatus.APPROVED,
          registrationOrder: team.registrationOrder ?? nextOrder,
        },
      });

      await tx.squadMember.updateMany({
        where: { teamId },
        data: { isApproved: true },
      });

      return updated;
    });
  } else {
    return await db.$transaction(async (tx) => {
      const updated = await tx.tournamentTeam.update({
        where: { id: teamId },
        data: {
          approvalStatus: TeamApprovalStatus.REJECTED,
        },
      });

      await tx.squadMember.updateMany({
        where: { teamId },
        data: { isApproved: false },
      });

      return updated;
    });
  }
}

/**
 * Toggles squad lock for a team.
 */
export async function toggleSquadLock(
  tournamentId: string,
  teamId: string,
  locked: boolean,
  userId: string | null | undefined
) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new TeamServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const team = await db.tournamentTeam.findFirst({
    where: { id: teamId, tournamentId, deletedAt: null },
  });

  if (!team) {
    throw new TeamServiceError(bn.squad.teamNotFound, 404, "TEAM_NOT_FOUND");
  }

  const updated = await db.tournamentTeam.update({
    where: { id: teamId },
    data: { squadLocked: locked },
  });

  return updated;
}

/**
 * Fetches all teams for a tournament (categorized into Approved, Pending, Rejected) for the Organizer Dashboard.
 */
export async function getTournamentTeams(
  tournamentId: string,
  userId: string | null | undefined
) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new TeamServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const teams = await db.tournamentTeam.findMany({
    where: { tournamentId, deletedAt: null },
    include: {
      squad: {
        where: { isActive: true, player: { deletedAt: null } },
        include: {
          player: {
            select: {
              id: true,
              khelaghorId: true,
              name: true,
              area: true,
              playingRole: true,
              isMinor: true,
              isClaimed: true,
            },
          },
        },
        orderBy: [{ isCaptain: "desc" }, { createdAt: "asc" }],
      },
      _count: {
        select: {
          squad: { where: { isActive: true, player: { deletedAt: null } } },
          matchesAsTeamA: { where: { deletedAt: null } },
          matchesAsTeamB: { where: { deletedAt: null } },
        },
      },
    },
    orderBy: [
      { registrationOrder: "asc" },
      { createdAt: "asc" },
    ],
  });

  return teams;
}

export interface TeamJoinDetails {
  team: {
    id: string;
    name: string;
    shortName: string;
    joinCode: string;
    themeColor: string | null;
    captainName: string | null;
    approvalStatus: string;
    registrationOpen: boolean;
    squadLocked: boolean;
  };
  tournament: {
    id: string;
    name: string;
    slug: string;
    venue: string | null;
    pitchType: string;
    status: string;
    rulesJson: unknown;
  };
  squad: Array<{
    id: string;
    jerseyNo: number | null;
    isCaptain: boolean;
    player: {
      id: string;
      name: string;
      khelaghorId: string;
      photoUrl: string | null;
      playingRole: string;
      isMinor: boolean;
      hidePhotoPublicly: boolean;
      battingStyle?: string | null;
      bowlingStyle?: string | null;
    };
  }>;
  isLocked: boolean;
  maxPlayers: number;
}

/**
 * Retrieves public team invite details for /join/[joinCode].
 * Strictly returns 404 for soft-deleted teams/tournaments or DRAFT/ARCHIVED tournaments.
 */
export async function getTeamJoinDetails(
  joinCode: string
): Promise<TeamJoinDetails> {
  const team = await db.tournamentTeam.findUnique({
    where: { joinCode },
    include: {
      tournament: {
        select: {
          id: true,
          name: true,
          slug: true,
          venue: true,
          pitchType: true,
          status: true,
          rulesJson: true,
          deletedAt: true,
        },
      },
      squad: {
        where: { isActive: true, player: { deletedAt: null } },
        include: {
          player: {
            select: {
              id: true,
              name: true,
              khelaghorId: true,
              photoUrl: true,
              playingRole: true,
              isMinor: true,
              hidePhotoPublicly: true,
              isPublic: true,
              battingStyle: true,
              bowlingStyle: true,
              deletedAt: true,
            },
          },
        },
        orderBy: [{ isCaptain: "desc" }, { createdAt: "asc" }],
      },
      matchesAsTeamA: {
        where: { status: { in: ["LIVE", "COMPLETED"] }, deletedAt: null },
        select: { id: true },
      },
      matchesAsTeamB: {
        where: { status: { in: ["LIVE", "COMPLETED"] }, deletedAt: null },
        select: { id: true },
      },
    },
  });

  if (
    !team ||
    team.deletedAt !== null ||
    !team.tournament ||
    team.tournament.deletedAt !== null ||
    team.tournament.status === "DRAFT" ||
    team.tournament.status === "ARCHIVED"
  ) {
    throw new TeamServiceError(bn.playerJoin.teamNotFound, 404, "TEAM_NOT_FOUND");
  }

  if (team.approvalStatus !== TeamApprovalStatus.APPROVED) {
    throw new TeamServiceError(
      "টিমটি এখনও অনুমোদিত হয়নি। আয়োজকের অনুমোদনের জন্য অপেক্ষা করুন।",
      400,
      "TEAM_NOT_APPROVED"
    );
  }

  const hasStartedMatch =
    team.matchesAsTeamA.length > 0 || team.matchesAsTeamB.length > 0;
  const isLocked = team.squadLocked || hasStartedMatch;

  const rules = team.tournament.rulesJson as { playersPerTeam?: number } | null;
  const maxPlayers = rules?.playersPerTeam ?? 9;

  // Filter out any soft-deleted squad players and enforce Under-18 / privacy photo masking
  const activeSquad = team.squad
    .filter((s) => s.player.deletedAt === null)
    .map((s) => ({
      ...s,
      player: {
        ...s.player,
        photoUrl:
          s.player.isMinor || s.player.hidePhotoPublicly || !s.player.isPublic
            ? null
            : s.player.photoUrl,
      },
    }));

  return {
    team: {
      id: team.id,
      name: team.name,
      shortName: team.shortName,
      joinCode: team.joinCode,
      themeColor: team.themeColor,
      captainName: team.captainName,
      approvalStatus: team.approvalStatus,
      registrationOpen: team.registrationOpen,
      squadLocked: team.squadLocked,
    },
    tournament: {
      id: team.tournament.id,
      name: team.tournament.name,
      slug: team.tournament.slug,
      venue: team.tournament.venue,
      pitchType: String(team.tournament.pitchType),
      status: String(team.tournament.status),
      rulesJson: team.tournament.rulesJson,
    },
    squad: activeSquad,
    isLocked,
    maxPlayers,
  };
}

/**
 * Handles individual player self-onboarding via /join/[joinCode].
 * Supports 1-Tap Join for returning logged-in players with existing profiles,
 * Khelaghor ID lookups, and 30-second quick signups for new players.
 */
export async function joinTeamAsPlayer({
  joinCode,
  rawInput,
  userId,
  clientIp,
}: {
  joinCode: string;
  rawInput: unknown;
  userId?: string | null;
  clientIp: string;
}) {
  // 1. Sliding-window rate limit check (scoped by joinCode + IP so a full squad on shared Wi-Fi can join)
  const rl = await rateLimiter.checkAsync(
    `player-join:${joinCode}:${clientIp}`,
    RATE_LIMIT_PRESETS.PLAYER_JOIN
  );
  if (!rl.success) {
    throw new TeamServiceError(
      bn.rateLimit.tooManyRequests,
      429,
      "RATE_LIMITED"
    );
  }

  // 2. Validate input schema
  const parsed = IndividualPlayerJoinSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new TeamServiceError(
      firstIssue?.message || "Invalid player data",
      400,
      "VALIDATION_ERROR"
    );
  }

  const {
    name,
    playingRole,
    area,
    jerseyNo,
    battingStyle,
    bowlingStyle,
    isMinor,
    khelaghorId,
  } = parsed.data;

  // 3. Fetch team and verify state
  const details = await getTeamJoinDetails(joinCode);
  if (details.isLocked) {
    throw new TeamServiceError(
      bn.playerJoin.squadLocked,
      400,
      "SQUAD_LOCKED"
    );
  }

  if (!details.team.registrationOpen) {
    throw new TeamServiceError(
      bn.playerJoin.squadLocked,
      400,
      "REGISTRATION_CLOSED"
    );
  }

  if (details.squad.length >= details.maxPlayers) {
    throw new TeamServiceError(
      bn.playerJoin.squadFull,
      400,
      "SQUAD_FULL"
    );
  }

  const tournamentId = details.tournament.id;
  const teamId = details.team.id;

  // 4. Case A: Logged-in user with an existing Player profile (1-Tap Join)
  if (userId) {
    const existingUserPlayer = await db.player.findUnique({
      where: { userId },
    });

    if (existingUserPlayer && existingUserPlayer.deletedAt === null) {
      // Check if already in this team
      if (details.squad.some((s) => s.player.id === existingUserPlayer.id)) {
        throw new TeamServiceError(
          bn.playerJoin.alreadyInSquad,
          400,
          "ALREADY_IN_TEAM"
        );
      }

      // Check if enrolled in another team in this tournament
      const otherEnrollment = await db.squadMember.findFirst({
        where: {
          tournamentId,
          playerId: existingUserPlayer.id,
          teamId: { not: teamId },
          isActive: true,
        },
      });

      if (otherEnrollment) {
        throw new TeamServiceError(
          bn.playerJoin.duplicateInTournament,
          400,
          "DUPLICATE_PLAYER_IN_TOURNAMENT"
        );
      }

      const member = await db.squadMember.create({
        data: {
          tournamentId,
          teamId,
          playerId: existingUserPlayer.id,
          jerseyNo: jerseyNo ?? null,
          joinedVia: "INVITE_LINK",
          isApproved: true,
        },
      });

      return {
        success: true,
        memberId: member.id,
        player: {
          id: existingUserPlayer.id,
          name: existingUserPlayer.name,
          khelaghorId: existingUserPlayer.khelaghorId,
          playingRole: existingUserPlayer.playingRole,
          battingStyle: existingUserPlayer.battingStyle,
          bowlingStyle: existingUserPlayer.bowlingStyle,
          isMinor: existingUserPlayer.isMinor,
          hidePhotoPublicly: existingUserPlayer.hidePhotoPublicly,
          photoUrl: existingUserPlayer.photoUrl,
          area: existingUserPlayer.area,
          jerseyNo: jerseyNo ?? null,
        },
        team: {
          id: details.team.id,
          name: details.team.name,
        },
        tournament: {
          id: details.tournament.id,
          name: details.tournament.name,
          slug: details.tournament.slug,
        },
      };
    }
  }

  // 5. Case B: Returning player provided an existing Khelaghor ID
  if (khelaghorId) {
    const parsedId = parseKhelaghorId(khelaghorId);
    if (!parsedId) {
      throw new TeamServiceError(
        bn.squad.playerLookupFailed,
        400,
        "INVALID_KHELAGHOR_ID"
      );
    }

    const existingPlayer = await db.player.findUnique({
      where: { khelaghorId: khelaghorId.toUpperCase() },
    });

    if (!existingPlayer || existingPlayer.deletedAt !== null) {
      throw new TeamServiceError(
        bn.squad.playerLookupFailed,
        404,
        "PLAYER_NOT_FOUND"
      );
    }

    if (details.squad.some((s) => s.player.id === existingPlayer.id)) {
      throw new TeamServiceError(
        bn.playerJoin.alreadyInSquad,
        400,
        "ALREADY_IN_TEAM"
      );
    }

    const otherEnrollment = await db.squadMember.findFirst({
      where: {
        tournamentId,
        playerId: existingPlayer.id,
        teamId: { not: teamId },
        isActive: true,
      },
    });

    if (otherEnrollment) {
      throw new TeamServiceError(
        bn.playerJoin.duplicateInTournament,
        400,
        "DUPLICATE_PLAYER_IN_TOURNAMENT"
      );
    }

    const member = await db.squadMember.create({
      data: {
        tournamentId,
        teamId,
        playerId: existingPlayer.id,
        jerseyNo: jerseyNo ?? null,
        joinedVia: "INVITE_LINK",
        isApproved: true,
      },
    });

    return {
      success: true,
      memberId: member.id,
      player: {
        id: existingPlayer.id,
        name: existingPlayer.name,
        khelaghorId: existingPlayer.khelaghorId,
        playingRole: existingPlayer.playingRole,
        battingStyle: existingPlayer.battingStyle,
        bowlingStyle: existingPlayer.bowlingStyle,
        isMinor: existingPlayer.isMinor,
        hidePhotoPublicly: existingPlayer.hidePhotoPublicly,
        photoUrl: existingPlayer.photoUrl,
        area: existingPlayer.area,
        jerseyNo: jerseyNo ?? null,
      },
      team: {
        id: details.team.id,
        name: details.team.name,
      },
      tournament: {
        id: details.tournament.id,
        name: details.tournament.name,
        slug: details.tournament.slug,
      },
    };
  }

  // 6. Case C: New player profile registration (Shadow profile or linked to user)
  return await db.$transaction(async (tx) => {
    const tempId = `TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newPlayer = await tx.player.create({
      data: {
        name,
        area: area || null,
        playingRole,
        battingStyle: battingStyle || null,
        bowlingStyle: bowlingStyle || null,
        isMinor,
        hidePhotoPublicly: isMinor,
        khelaghorId: tempId,
        userId: userId || null,
        isClaimed: Boolean(userId),
        isPublic: isMinor ? false : true,
      },
    });

    const finalKhelaghorId = generateKhelaghorId(newPlayer.seqNo);
    await tx.player.update({
      where: { id: newPlayer.id },
      data: { khelaghorId: finalKhelaghorId },
    });

    const member = await tx.squadMember.create({
      data: {
        tournamentId,
        teamId,
        playerId: newPlayer.id,
        jerseyNo: jerseyNo ?? null,
        joinedVia: "INVITE_LINK",
        isApproved: true,
      },
    });

    return {
      success: true,
      memberId: member.id,
      player: {
        id: newPlayer.id,
        name: newPlayer.name,
        khelaghorId: finalKhelaghorId,
        playingRole: newPlayer.playingRole,
        battingStyle: newPlayer.battingStyle,
        bowlingStyle: newPlayer.bowlingStyle,
        isMinor: newPlayer.isMinor,
        hidePhotoPublicly: newPlayer.hidePhotoPublicly,
        photoUrl: null,
        area: newPlayer.area,
        jerseyNo: jerseyNo ?? null,
      },
      team: {
        id: details.team.id,
        name: details.team.name,
      },
      tournament: {
        id: details.tournament.id,
        name: details.tournament.name,
        slug: details.tournament.slug,
      },
    };
  });
}

