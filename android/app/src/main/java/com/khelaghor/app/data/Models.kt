package com.khelaghor.app.data

data class Tournament(
    val id: String,
    val slug: String,
    val name: String,
    val format: String,
    val status: String,
    val district: String?,
    val upazila: String?,
    val groundName: String?,
    val startDate: String?,
    val teamCount: Int,
    val liveMatchCount: Int,
    val publicRegistrationOpen: Boolean = false,
)

data class LiveMatch(
    val id: String,
    val matchNo: Int,
    val roundName: String,
    val tournamentName: String,
    val tournamentSlug: String,
    val teamA: String?,
    val teamB: String?,
    val score: String,
    val overs: String,
)

data class TournamentDetail(
    val tournament: Tournament,
    val teams: List<TournamentTeam>,
    val fixtures: List<Fixture>,
    val hubStats: TournamentHubStats? = null,
    val hubStatsError: String? = null,
)

data class TournamentTeam(
    val id: String,
    val name: String,
    val shortName: String,
    val squad: List<TournamentSquadMember>,
)

data class TournamentSquadMember(
    val id: String,
    val name: String,
    val khelaghorId: String?,
    val role: String,
    val jerseyNo: Int?,
    val isCaptain: Boolean,
)

data class TournamentHubStats(
    val pointsTable: List<PointsGroup>,
    val leaderboards: List<LeaderboardCategory>,
)

data class PointsGroup(
    val groupName: String,
    val formattedGroupName: String,
    val standings: List<TeamStanding>,
)

data class TeamStanding(
    val rank: Int,
    val teamName: String,
    val shortName: String,
    val played: Int,
    val won: Int,
    val lost: Int,
    val tied: Int,
    val noResult: Int,
    val points: Int,
    val formattedNrr: String,
)

data class LeaderboardCategory(
    val title: String,
    val entries: List<PlayerLeaderboardEntry>,
)

data class PlayerLeaderboardEntry(
    val rank: Int,
    val playerName: String,
    val teamName: String,
    val value: String,
    val detail: String,
    val hasPartialStats: Boolean,
)

data class PublicTeamRegistrationResult(
    val message: String,
    val approvalStatus: String,
)

data class CaptainSquadPlayer(
    val playerId: String?,
    val khelaghorId: String?,
    val name: String,
    val area: String,
    val playingRole: String,
    val jerseyNo: Int?,
    val isCaptain: Boolean,
    val isMinor: Boolean,
)

data class CaptainSquadContext(
    val joinCode: String,
    val teamName: String,
    val tournamentName: String,
    val approvalStatus: String,
    val isLocked: Boolean,
    val maxPlayers: Int,
    val players: List<CaptainSquadPlayer>,
)

data class CaptainSquadSave(val message: String, val count: Int)

data class PlayerJoinContext(
    val teamName: String,
    val tournamentName: String,
    val approvalStatus: String,
    val registrationOpen: Boolean,
    val squadCount: Int,
    val maxPlayers: Int,
    val isLocked: Boolean,
)

data class PlayerJoinResult(
    val playerName: String,
    val khelaghorId: String,
    val teamName: String,
    val tournamentName: String,
)

data class PlayerCareerStats(
    val matchesPlayed: Int,
    val runs: Int,
    val ballsFaced: Int,
    val fours: Int,
    val sixes: Int,
    val highScore: Int,
    val highScoreNotOut: Boolean,
    val wickets: Int,
    val bestBowlingWickets: Int?,
    val bestBowlingRuns: Int?,
    val catches: Int,
    val runOuts: Int,
    val stumpings: Int,
    val momCount: Int,
)

data class PlayerPassportMatch(
    val matchId: String,
    val matchNo: Int,
    val roundName: String,
    val tournamentName: String,
    val tournamentSlug: String,
    val teamName: String,
    val opponentName: String?,
    val runs: Int,
    val ballsFaced: Int,
    val fours: Int,
    val sixes: Int,
    val isOut: Boolean,
    val wickets: Int,
    val runsConceded: Int,
    val ballsBowled: Int,
    val isMom: Boolean,
    val dateIso: String?,
)

data class PlayerPassportTeam(
    val teamName: String,
    val tournamentName: String,
    val tournamentSlug: String,
    val jerseyNo: Int?,
    val isCaptain: Boolean,
)

data class PlayerPassport(
    val id: String,
    val khelaghorId: String,
    val name: String,
    val username: String?,
    val photoUrl: String?,
    val district: String?,
    val upazila: String?,
    val area: String?,
    val playingRole: String,
    val battingStyle: String?,
    val bowlingStyle: String?,
    val isClaimed: Boolean,
    val isAvailableForHire: Boolean,
    val requiresPhoneVerification: Boolean,
    val careerStats: PlayerCareerStats,
    val recentMatches: List<PlayerPassportMatch>,
    val teams: List<PlayerPassportTeam>,
)

sealed interface PlayerPassportResult {
    data class Found(val passport: PlayerPassport) : PlayerPassportResult
    data class Merged(val canonicalKhelaghorId: String) : PlayerPassportResult
}

data class PlayerClaimResult(
    val khelaghorId: String,
    val playerName: String,
)

data class Fixture(
    val id: String,
    val matchNo: Int,
    val roundName: String,
    val teamA: String?,
    val teamB: String?,
    val status: String,
    val groundName: String?,
    val scheduledAt: String?,
)

data class LiveScore(
    val matchId: String,
    val tournamentName: String,
    val roundName: String,
    val teamA: String,
    val teamB: String,
    val scoreA: String,
    val scoreB: String,
    val status: String,
    val updatedAt: String,
    val venue: String?,
    val resultText: String?,
    val momPlayerName: String?,
    val innings: List<MatchInningsScorecard>,
    val liveOver: LiveOver?,
    val recentBalls: List<LiveBall>,
    val chase: MatchChase?,
    val currentBatters: CurrentBatters?,
    val currentBowler: CurrentBowler?,
)

data class ScorecardTeam(
    val id: String,
    val name: String,
    val shortName: String,
)

data class InningsSummary(
    val inningsNo: Int,
    val battingTeamId: String,
    val bowlingTeamId: String,
    val runs: Int,
    val wickets: Int,
    val legalBalls: Int,
    val formattedScore: String,
    val isCompleted: Boolean,
)

data class BatterScore(
    val playerId: String,
    val playerName: String,
    val khelaghorId: String?,
    val runs: Int,
    val ballsFaced: Int,
    val fours: Int,
    val sixes: Int,
    val strikeRate: Double,
    val isOut: Boolean,
    val dismissalText: String?,
)

data class BowlerScore(
    val playerId: String,
    val playerName: String,
    val khelaghorId: String?,
    val ballsBowled: Int,
    val overs: String,
    val maidens: Int,
    val runsConceded: Int,
    val wickets: Int,
    val economy: Double,
)

data class MatchInningsScorecard(
    val summary: InningsSummary?,
    val battingTeam: ScorecardTeam?,
    val bowlingTeam: ScorecardTeam?,
    val batters: List<BatterScore>,
    val bowlers: List<BowlerScore>,
)

data class LiveBall(
    val sequenceNo: Int,
    val overNo: Int,
    val label: String,
    val runs: Int,
    val isWicket: Boolean,
    val isBoundary: Boolean,
    val isExtra: Boolean,
)

data class LiveOver(
    val overNo: Int,
    val balls: List<LiveBall>,
)

data class MatchChase(
    val target: Int,
    val requiredRuns: Int,
    val ballsRemaining: Int,
    val requiredRunRate: Double?,
)

data class LiveBatter(
    val name: String,
    val runs: Int,
    val balls: Int,
)

data class CurrentBatters(
    val striker: LiveBatter?,
    val nonStriker: LiveBatter?,
)

data class CurrentBowler(
    val name: String,
    val overs: String,
    val runsConceded: Int,
    val wickets: Int,
)

data class MobileUser(val id: String, val name: String, val email: String?, val avatarUrl: String?)

data class OrganizerTournament(
    val id: String,
    val slug: String,
    val name: String,
    val format: String,
    val status: String,
    val district: String?,
    val upazila: String?,
    val groundName: String?,
    val startDate: String?,
    val teamCount: Int,
    val matchCount: Int,
    val liveMatchCount: Int,
    val publicRegistrationOpen: Boolean = false,
)

data class ManagedTeam(
    val id: String,
    val name: String,
    val approvalStatus: String,
    val squadLocked: Boolean,
    val squadCount: Int,
    val registrationOrder: Int?,
    val groupName: String? = null,
)

data class OrganizerGroupStanding(
    val teamId: String,
    val teamName: String,
    val shortName: String,
    val played: Int,
    val won: Int,
    val lost: Int,
    val tied: Int,
    val noResult: Int,
    val points: Int,
    val formattedNrr: String,
    val rank: Int,
)

data class OrganizerGroup(
    val groupName: String,
    val formattedGroupName: String,
    val standings: List<OrganizerGroupStanding>,
)

data class OrganizerGroupContext(
    val groups: List<OrganizerGroup>,
    val totalApprovedTeams: Int,
    val totalGroupMatches: Int,
    val completedGroupMatches: Int,
    val hasKnockoutStarted: Boolean,
    val canAdvanceKnockout: Boolean,
)

data class ManagedFixture(
    val id: String,
    val matchNo: Int,
    val roundNumber: Int,
    val roundName: String,
    val teamA: String?,
    val teamB: String?,
    val status: String,
    val isBye: Boolean,
)

data class QuickResultTeam(val id: String, val name: String)

data class QuickResultContext(
    val tournamentFormat: String,
    val matchId: String,
    val matchNo: Int,
    val roundName: String,
    val status: String,
    val ogVersion: Int,
    val isDownstreamLocked: Boolean,
    val teamA: QuickResultTeam,
    val teamB: QuickResultTeam,
    val rules: MatchRules,
)

data class MatchRules(
    val ballsPerOver: Int,
    val oversPerInnings: Int,
    val playersPerTeam: Int,
    val lastManStands: Boolean,
)

data class QuickResultSave(
    val status: String,
)

data class ScoringPlayer(
    val id: String,
    val teamId: String,
    val name: String,
)

data class ScoringTeam(
    val id: String,
    val name: String,
)

data class ScoringInnings(
    val inningsNo: Int,
    val battingTeamId: String,
    val bowlingTeamId: String,
    val runs: Int,
    val wickets: Int,
    val oversFormatted: String,
    val currentOverNo: Int,
    val currentBallInOver: Int,
    val strikerId: String?,
    val nonStrikerId: String?,
    val bowlerId: String?,
    val needsBatterIn: Boolean,
    val needsBowlerChange: Boolean,
    val isCompleted: Boolean,
    val availableBatterIds: List<String>,
)

data class ScoringRules(
    val ballsPerOver: Int,
    val oversPerInnings: Int,
    val wideRuns: Int,
    val wideRebowl: Boolean,
    val noBallRuns: Int,
    val noBallRebowl: Boolean,
)

data class ScoringEventRef(
    val clientUuid: String,
    val eventKind: String,
    val sequenceNo: Int,
    val inningsNo: Int?,
)

data class ScoringContext(
    val matchId: String,
    val status: String,
    val scorerEpoch: Int,
    val lastSequenceNo: Int,
    val currentInningsNo: Int,
    val teamA: ScoringTeam,
    val teamB: ScoringTeam,
    val rules: ScoringRules,
    val lineup: List<ScoringPlayer>,
    val events: List<ScoringEventRef>,
    val undoneClientUuids: Set<String>,
    val innings: ScoringInnings?,
)

data class MergePlayerTeam(
    val teamName: String,
    val tournamentName: String,
    val isCaptain: Boolean,
)

data class MergePlayerCandidate(
    val id: String,
    val name: String,
    val khelaghorId: String,
    val area: String?,
    val playingRole: String,
    val teams: List<MergePlayerTeam>,
    val matchesCount: Int,
    val totalRuns: Int,
    val totalWickets: Int,
    val momCount: Int,
)

data class PlayerMergeStats(
    val reassignedSquads: Int,
    val droppedSquadConflicts: Int,
    val reassignedLineups: Int,
    val droppedLineupConflicts: Int,
    val reassignedStats: Int,
    val droppedStatConflicts: Int,
    val updatedMomMatches: Int,
)

data class PlayerMergeResult(
    val message: String,
    val primaryName: String,
    val mergedName: String,
    val stats: PlayerMergeStats,
)

data class FixtureTeamOption(
    val id: String,
    val name: String,
)

data class TournamentFixtures(
    val maxRoundNumber: Int,
    val matches: List<ManagedFixture>,
    val eligibleTeams: List<FixtureTeamOption> = emptyList(),
)

data class MobileAccount(val user: MobileUser, val tournaments: List<OrganizerTournament>)

data class MobileSessionTokens(val accessToken: String, val refreshToken: String, val expiresIn: Long)

data class ApiResult<T>(val data: T? = null, val error: String? = null) {
    val isSuccess: Boolean get() = data != null
}
