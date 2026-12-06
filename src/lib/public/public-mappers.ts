/**
 * Centralized public data serialization mappers.
 *
 * STRICT SECURITY & PRIVACY GUARDS:
 * 1. Sensitive credentials and PII (joinCode, captainPhoneHmac, scorerPinHash,
 *    pinTokenHash, phoneHmac, deletedAt, userId) MUST NEVER be serialized.
 * 2. Child Protection Guard: Any player where `isMinor === true` or
 *    `hidePhotoPublicly === true` MUST have `photoUrl` masked to `null`.
 */

export interface RawPlayerIdentityInput {
  name?: string | null;
  khelaghorId?: string | null;
  photoUrl?: string | null;
  isMinor?: boolean | null;
  hidePhotoPublicly?: boolean | null;
  isPublic?: boolean | null;
}

export interface PublicPlayerIdentityDto {
  name: string;
  khelaghorId: string | null;
  photoUrl: string | null;
  isPublic: boolean;
}

/**
 * Single choke point for player public identity & child protection.
 *
 * Rules:
 * 1. isMinor is kept strictly server-side for masking decisions and is NEVER
 *    included in any public DTO or public API JSON response.
 * 2. If isMinor === true:
 *    - name masked to first name only (first whitespace-delimited token)
 *    - khelaghorId set to null
 *    - photoUrl set to null
 *    - isPublic set to false (non-linkable)
 * 3. For non-minors:
 *    - photoUrl is masked to null if !isPublic or hidePhotoPublicly is true
 *    - isPublic is preserved as boolean (defaults to true if null/undefined)
 */
export function toPublicPlayerIdentity(
  player: RawPlayerIdentityInput
): PublicPlayerIdentityDto {
  const isMinor = Boolean(player.isMinor);
  const rawName = (player.name ?? "").trim();

  if (isMinor) {
    const firstName = rawName.split(/\s+/)[0] || "";
    return {
      name: firstName,
      khelaghorId: null,
      photoUrl: null,
      isPublic: false,
    };
  }

  const isPublic =
    player.isPublic !== undefined && player.isPublic !== null
      ? Boolean(player.isPublic)
      : true;
  const hidePhotoPublicly = Boolean(player.hidePhotoPublicly);
  const maskPhoto = hidePhotoPublicly || !isPublic;

  return {
    name: rawName,
    khelaghorId: player.khelaghorId ?? null,
    photoUrl: maskPhoto ? null : player.photoUrl ?? null,
    isPublic,
  };
}

export interface PublicPlayerMetaDto {
  id: string;
  name: string;
  khelaghorId: string | null;
  photoUrl: string | null;
}

export interface PublicTeamSummaryDto {
  id: string;
  name: string;
  shortName: string;
  themeColor: string | null;
}

export interface PublicStaffDto {
  id: string;
  role: string;
  label: string | null;
}

export interface PublicSquadMemberDto {
  id: string;
  name: string;
  khelaghorId: string | null;
  role: string;
  jerseyNo: number | null;
  isCaptain: boolean;
  photoUrl: string | null;
  isPublic: boolean;
}

export interface PublicApiTournamentDto {
  id: string;
  slug: string;
  name: string;
  venue: string | null;
  district: string | null;
  upazila: string | null;
  startDate: Date | string | null;
  pitchType: string;
  format: string;
  status: string;
  publicRegistrationOpen: boolean;
  ogImageUrl: string | null;
  ogVersion: number;
  rulesJson: unknown;
  staff?: PublicStaffDto[];
  teams: Array<{
    id: string;
    name: string;
    shortName: string;
    themeColor: string | null;
    isEliminated: boolean;
    registrationOrder: number | null;
    squad: PublicSquadMemberDto[];
  }>;
  matches: Array<{
    id: string;
    matchNo: number;
    roundNumber: number;
    roundName: string;
    groundName: string | null;
    scheduledAt: Date | string | null;
    status: string;
    winnerTeamId: string | null;
    resultType: string | null;
    marginRuns: number | null;
    marginWickets: number | null;
    ogImageUrl: string | null;
    ogVersion: number;
  }>;
}

export interface PublicApiMatchDto {
  id: string;
  tournamentId: string;
  matchNo: number;
  roundNumber: number;
  roundName: string;
  groundName: string | null;
  scheduledAt: Date | string | null;
  completedAt: Date | string | null;
  status: string;
  scoringMode: string;
  winnerTeamId: string | null;
  resultType: string | null;
  marginRuns: number | null;
  marginWickets: number | null;
  marginBallsRemaining: number | null;
  ogImageUrl: string | null;
  ogVersion: number;
  tournament: {
    id: string;
    slug: string;
    name: string;
    status: string;
  };
  teamA: PublicTeamSummaryDto | null;
  teamB: PublicTeamSummaryDto | null;
  winnerTeam: {
    id: string;
    name: string;
    shortName: string;
  } | null;
  momPlayer: {
    id: string;
    name: string;
    khelaghorId: string | null;
    photoUrl?: string | null;
  } | null;
}

/**
 * Maps player details to public player meta, strictly enforcing child protection
 * via toPublicPlayerIdentity.
 */
export function toPublicPlayerMeta(player: {
  id: string;
  name: string;
  khelaghorId?: string | null;
  photoUrl?: string | null;
  isMinor?: boolean | null;
  hidePhotoPublicly?: boolean | null;
  isPublic?: boolean | null;
}): PublicPlayerMetaDto {
  const identity = toPublicPlayerIdentity(player);
  return {
    id: player.id,
    name: identity.name,
    khelaghorId: identity.khelaghorId,
    photoUrl: identity.photoUrl,
  };
}

/**
 * Maps team details to public summary, strictly omitting joinCode, captainPhoneHmac, and scorerPinHash.
 */
/**
 * Sorts squad members: captain first, then jersey number ascending, then name ascending in Bengali.
 */
export function sortSquadMembers<
  T extends {
    isCaptain?: boolean | null;
    jerseyNo?: number | null;
    player?: { name?: string | null; deletedAt?: Date | string | null } | null;
    name?: string | null;
  }
>(members: T[]): T[] {
  return [...members].sort((a, b) => {
    const capA = Boolean(a.isCaptain);
    const capB = Boolean(b.isCaptain);
    if (capA !== capB) return capA ? -1 : 1;

    const jA = a.jerseyNo ?? null;
    const jB = b.jerseyNo ?? null;
    if (jA !== null && jB !== null && jA !== jB) return jA - jB;
    if (jA !== null && jB === null) return -1;
    if (jA === null && jB !== null) return 1;

    const nameA = a.player?.name ?? a.name ?? "";
    const nameB = b.player?.name ?? b.name ?? "";
    return nameA.localeCompare(nameB, "bn");
  });
}

/**
 * Maps squad member to public DTO, strictly enforcing privacy:
 * - Omits phoneHmac, joinCode, userId, deletedAt, isMinor
 * - Routes player identity through toPublicPlayerIdentity for child protection
 */
export function toPublicSquadMember(member: {
  id?: string;
  isCaptain?: boolean | null;
  jerseyNo?: number | null;
  player?: {
    id: string;
    name: string;
    khelaghorId?: string | null;
    playingRole?: string | null;
    role?: string | null;
    photoUrl?: string | null;
    isMinor?: boolean | null;
    hidePhotoPublicly?: boolean | null;
    isPublic?: boolean | null;
    deletedAt?: Date | string | null;
  } | null;
  name?: string | null;
  khelaghorId?: string | null;
  role?: string | null;
  playingRole?: string | null;
  photoUrl?: string | null;
  isMinor?: boolean | null;
  hidePhotoPublicly?: boolean | null;
  isPublic?: boolean | null;
}): PublicSquadMemberDto {
  const p = member.player ?? member;
  const identity = toPublicPlayerIdentity(p);

  return {
    id: p.id!,
    name: identity.name,
    khelaghorId: identity.khelaghorId,
    role: p.playingRole ?? p.role ?? "ALL_ROUNDER",
    jerseyNo: member.jerseyNo ?? null,
    isCaptain: Boolean(member.isCaptain),
    photoUrl: identity.photoUrl,
    isPublic: identity.isPublic,
  };
}

/**
 * Maps team details to public summary, strictly omitting joinCode, captainPhoneHmac, and scorerPinHash.
 */
export function toPublicTeamSummary(team: {
  id: string;
  name: string;
  shortName: string;
  themeColor?: string | null;
}): PublicTeamSummaryDto {
  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    themeColor: team.themeColor ?? null,
  };
}

/**
 * Serializes tournament database record for public API route (/api/public/tournaments/[slug]).
 * Guarantees zero sensitive fields (joinCode, captainPhoneHmac, scorerPinHash, deletedAt).
 */
export function toPublicTournamentApi(raw: {
  id: string;
  slug: string;
  name: string;
  venue?: string | null;
  district?: string | null;
  upazila?: string | null;
  startDate?: Date | string | null;
  pitchType: string;
  format: string;
  status: string;
  publicRegistrationOpen?: boolean;
  ogImageUrl?: string | null;
  ogVersion: number;
  rulesJson?: unknown;
  staff?: Array<{
    id: string;
    role: string;
    label?: string | null;
  }>;
  teams?: Array<{
    id: string;
    name: string;
    shortName: string;
    themeColor?: string | null;
    isEliminated: boolean;
    registrationOrder?: number | null;
    approvalStatus?: string | null;
    squad?: Array<{
      id?: string;
      isCaptain?: boolean | null;
      jerseyNo?: number | null;
      player?: {
        id: string;
        name: string;
        khelaghorId: string;
        playingRole?: string | null;
        role?: string | null;
        photoUrl?: string | null;
        isMinor?: boolean | null;
        hidePhotoPublicly?: boolean | null;
        isPublic?: boolean | null;
        deletedAt?: Date | string | null;
      } | null;
      name?: string | null;
      khelaghorId?: string | null;
      role?: string | null;
      playingRole?: string | null;
      photoUrl?: string | null;
      isMinor?: boolean | null;
      hidePhotoPublicly?: boolean | null;
      isPublic?: boolean | null;
    }>;
  }>;
  matches?: Array<{
    id: string;
    matchNo: number;
    roundNumber: number;
    roundName: string;
    groundName?: string | null;
    scheduledAt?: Date | string | null;
    status: string;
    winnerTeamId?: string | null;
    resultType?: string | null;
    marginRuns?: number | null;
    marginWickets?: number | null;
    ogImageUrl?: string | null;
    ogVersion: number;
  }>;
}): PublicApiTournamentDto {
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    venue: raw.venue ?? null,
    district: raw.district ?? null,
    upazila: raw.upazila ?? null,
    startDate: raw.startDate ?? null,
    pitchType: raw.pitchType,
    format: raw.format,
    status: raw.status,
    publicRegistrationOpen: raw.publicRegistrationOpen ?? false,
    ogImageUrl: raw.ogImageUrl ?? null,
    ogVersion: raw.ogVersion,
    rulesJson: raw.rulesJson ?? null,
    staff: raw.staff
      ? raw.staff.map((s) => ({
          id: s.id,
          role: s.role,
          label: s.label ?? null,
        }))
      : undefined,
    teams: (raw.teams ?? [])
      .filter((t) => !t.approvalStatus || t.approvalStatus === "APPROVED")
      .map((t) => {
        const activeSquad = (t.squad ?? []).filter((s) =>
          s.player ? !s.player.deletedAt : true
        );
        return {
          id: t.id,
          name: t.name,
          shortName: t.shortName,
          themeColor: t.themeColor ?? null,
          isEliminated: Boolean(t.isEliminated),
          registrationOrder: t.registrationOrder ?? null,
          squad: sortSquadMembers(activeSquad).map(toPublicSquadMember),
        };
      }),
    matches: (raw.matches ?? []).map((m) => ({
      id: m.id,
      matchNo: m.matchNo,
      roundNumber: m.roundNumber,
      roundName: m.roundName,
      groundName: m.groundName ?? null,
      scheduledAt: m.scheduledAt ?? null,
      status: m.status,
      winnerTeamId: m.winnerTeamId ?? null,
      resultType: m.resultType ?? null,
      marginRuns: m.marginRuns ?? null,
      marginWickets: m.marginWickets ?? null,
      ogImageUrl: m.ogImageUrl ?? null,
      ogVersion: m.ogVersion,
    })),
  };
}

/**
 * Serializes match database record for public API route (/api/public/matches/[id]).
 * Guarantees zero sensitive fields (deletedAt, scorerPinHash, etc.) and masks minor photo.
 */
export function toPublicMatchApi(raw: {
  id: string;
  tournamentId: string;
  matchNo: number;
  roundNumber: number;
  roundName: string;
  groundName?: string | null;
  scheduledAt?: Date | string | null;
  completedAt?: Date | string | null;
  status: string;
  scoringMode: string;
  winnerTeamId?: string | null;
  resultType?: string | null;
  marginRuns?: number | null;
  marginWickets?: number | null;
  marginBallsRemaining?: number | null;
  ogImageUrl?: string | null;
  ogVersion: number;
  tournament: {
    id: string;
    slug: string;
    name: string;
    status: string;
  };
  teamA?: {
    id: string;
    name: string;
    shortName: string;
    themeColor?: string | null;
  } | null;
  teamB?: {
    id: string;
    name: string;
    shortName: string;
    themeColor?: string | null;
  } | null;
  winnerTeam?: {
    id: string;
    name: string;
    shortName: string;
  } | null;
  momPlayer?: {
    id: string;
    name: string;
    khelaghorId: string;
    photoUrl?: string | null;
    isMinor?: boolean | null;
    hidePhotoPublicly?: boolean | null;
    isPublic?: boolean | null;
  } | null;
}): PublicApiMatchDto {
  return {
    id: raw.id,
    tournamentId: raw.tournamentId,
    matchNo: raw.matchNo,
    roundNumber: raw.roundNumber,
    roundName: raw.roundName,
    groundName: raw.groundName ?? null,
    scheduledAt: raw.scheduledAt ?? null,
    completedAt: raw.completedAt ?? null,
    status: raw.status,
    scoringMode: raw.scoringMode,
    winnerTeamId: raw.winnerTeamId ?? null,
    resultType: raw.resultType ?? null,
    marginRuns: raw.marginRuns ?? null,
    marginWickets: raw.marginWickets ?? null,
    marginBallsRemaining: raw.marginBallsRemaining ?? null,
    ogImageUrl: raw.ogImageUrl ?? null,
    ogVersion: raw.ogVersion,
    tournament: {
      id: raw.tournament.id,
      slug: raw.tournament.slug,
      name: raw.tournament.name,
      status: raw.tournament.status,
    },
    teamA: raw.teamA ? toPublicTeamSummary(raw.teamA) : null,
    teamB: raw.teamB ? toPublicTeamSummary(raw.teamB) : null,
    winnerTeam: raw.winnerTeam
      ? {
          id: raw.winnerTeam.id,
          name: raw.winnerTeam.name,
          shortName: raw.winnerTeam.shortName,
        }
      : null,
    momPlayer: raw.momPlayer
      ? (() => {
          const identity = toPublicPlayerIdentity(raw.momPlayer);
          return {
            id: raw.momPlayer.id,
            name: identity.name,
            khelaghorId: identity.khelaghorId,
            photoUrl: identity.photoUrl,
          };
        })()
      : null,
  };
}
