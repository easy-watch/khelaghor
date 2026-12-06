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
    val teams: List<String>,
    val fixtures: List<Fixture>,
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
)

data class ManagedFixture(
    val matchNo: Int,
    val roundNumber: Int,
    val roundName: String,
    val teamA: String?,
    val teamB: String?,
    val status: String,
    val isBye: Boolean,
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
