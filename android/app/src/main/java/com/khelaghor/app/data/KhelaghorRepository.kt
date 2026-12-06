package com.khelaghor.app.data

import com.khelaghor.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private class ApiHttpException(val statusCode: Int, message: String) : IllegalStateException(message)

class KhelaghorRepository(
    private val baseUrl: String = BuildConfig.API_BASE_URL,
) {
    suspend fun mobileNonce(): ApiResult<String> = request {
        get("api/mobile/auth/nonce").getString("nonce")
    }

    suspend fun mobileSignIn(idToken: String, nonce: String): ApiResult<Pair<MobileUser, MobileSessionTokens>> = request {
        val root = post("api/mobile/auth/sign-in", JSONObject().put("idToken", idToken).put("nonce", nonce))
        root.getJSONObject("user").toMobileUser() to root.toMobileTokens()
    }

    suspend fun mobileRefresh(refreshToken: String): ApiResult<MobileSessionTokens> = request {
        post("api/mobile/auth/refresh", JSONObject().put("refreshToken", refreshToken)).toMobileTokens()
    }

    suspend fun mobileLogout(refreshToken: String) {
        runCatching { withContext(Dispatchers.IO) { post("api/mobile/auth/logout", JSONObject().put("refreshToken", refreshToken)) } }
    }

    suspend fun mobileAccount(accessToken: String, refreshToken: String, onTokensRotated: (MobileSessionTokens) -> Unit): ApiResult<MobileAccount> = request {
        val root = try {
            getAuthenticated("api/mobile/me", accessToken)
        } catch (error: ApiHttpException) {
            if (error.statusCode != 401) throw error
            val rotated = post("api/mobile/auth/refresh", JSONObject().put("refreshToken", refreshToken)).toMobileTokens()
            onTokensRotated(rotated)
            getAuthenticated("api/mobile/me", rotated.accessToken)
        }
        val rows = root.optJSONArray("tournaments") ?: JSONArray()
        val tournaments = buildList {
            for (index in 0 until rows.length()) {
                val row = rows.getJSONObject(index)
                add(OrganizerTournament(
                    id = row.getString("id"), slug = row.getString("slug"), name = row.getString("name"),
                    format = row.optString("format"), status = row.optString("status"),
                    district = row.nullableString("district"), upazila = row.nullableString("upazila"),
                    groundName = row.nullableString("groundName"), startDate = row.nullableString("startDate"),
                    teamCount = row.optInt("teamCount"), matchCount = row.optInt("matchCount"), liveMatchCount = row.optInt("liveMatchCount"),
                ))
            }
        }
        MobileAccount(root.getJSONObject("user").toMobileUser(), tournaments)
    }

    suspend fun organizerTournaments(accessToken: String): ApiResult<List<OrganizerTournament>> = request {
        val rows = getAuthenticated("api/mobile/organizer/tournaments", accessToken).getJSONArray("tournaments")
        buildList { for (index in 0 until rows.length()) add(rows.getJSONObject(index).toOrganizerTournament()) }
    }

    suspend fun createOrganizerTournament(accessToken: String, payload: JSONObject): ApiResult<OrganizerTournament> = request {
        postAuthenticated("api/mobile/organizer/tournaments", payload, accessToken)
            .getJSONObject("tournament").toOrganizerTournament()
    }

    suspend fun updateOrganizerTournament(accessToken: String, tournamentId: String, payload: JSONObject): ApiResult<OrganizerTournament> = request {
        postPatchAuthenticated("api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}", payload, accessToken)
            .getJSONObject("tournament").toOrganizerTournament()
    }

    suspend fun organizerTeams(accessToken: String, tournamentId: String): ApiResult<List<ManagedTeam>> = request {
        val rows = getAuthenticated("api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/teams", accessToken)
            .getJSONArray("teams")
        buildList {
            for (index in 0 until rows.length()) {
                val row = rows.getJSONObject(index)
                add(ManagedTeam(
                    id = row.getString("id"),
                    name = row.getString("name"),
                    approvalStatus = row.optString("approvalStatus"),
                    squadLocked = row.optBoolean("squadLocked"),
                    squadCount = row.optJSONObject("_count")?.optInt("squad") ?: 0,
                    registrationOrder = if (row.isNull("registrationOrder")) null else row.optInt("registrationOrder"),
                    groupName = row.nullableString("groupName"),
                ))
            }
        }
    }

    suspend fun bulkAddOrganizerTeams(accessToken: String, tournamentId: String, teamNamesText: String): ApiResult<Int> = request {
        postAuthenticated(
            "api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/teams",
            JSONObject().put("teamNamesText", teamNamesText),
            accessToken,
        ).optInt("count")
    }

    suspend fun updateOrganizerTeam(
        accessToken: String,
        tournamentId: String,
        teamId: String,
        payload: JSONObject,
    ): ApiResult<Unit> = request {
        patchAuthenticated(
            "api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/teams/${encodePathSegment(teamId)}",
            payload,
            accessToken,
        )
        Unit
    }

    suspend fun organizerFixtures(accessToken: String, tournamentId: String): ApiResult<TournamentFixtures> = request {
        val root = getAuthenticated("api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/fixtures", accessToken)
        val rounds = root.optJSONArray("rounds") ?: JSONArray()
        val eligibleRows = root.optJSONArray("eligibleTeams") ?: JSONArray()
        val eligibleTeams = buildList {
            for (index in 0 until eligibleRows.length()) {
                val team = eligibleRows.getJSONObject(index)
                add(FixtureTeamOption(team.getString("id"), team.getString("name")))
            }
        }
        val matches = buildList {
            for (roundIndex in 0 until rounds.length()) {
                val round = rounds.getJSONObject(roundIndex)
                val rows = round.optJSONArray("matches") ?: JSONArray()
                for (matchIndex in 0 until rows.length()) {
                    val row = rows.getJSONObject(matchIndex)
                    add(ManagedFixture(
                        id = row.getString("id"),
                        matchNo = row.optInt("matchNo"),
                        roundNumber = row.optInt("roundNumber", round.optInt("roundNumber")),
                        roundName = row.optString("roundName", round.optString("roundName")),
                        teamA = row.optJSONObject("teamA")?.optString("name")?.takeIf(String::isNotBlank),
                        teamB = row.optJSONObject("teamB")?.optString("name")?.takeIf(String::isNotBlank),
                        status = row.optString("status"),
                        isBye = row.optBoolean("isBye"),
                    ))
                }
            }
        }
        TournamentFixtures(root.optInt("maxRoundNumber"), matches, eligibleTeams)
    }

    suspend fun organizerGroups(accessToken: String, tournamentId: String): ApiResult<OrganizerGroupContext> = request {
        val root = getAuthenticated("api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/groups", accessToken)
        val groupRows = root.optJSONArray("groups") ?: JSONArray()
        val groups = buildList {
            for (index in 0 until groupRows.length()) {
                val row = groupRows.getJSONObject(index)
                val standingRows = row.optJSONArray("standings") ?: JSONArray()
                val standings = buildList {
                    for (standingIndex in 0 until standingRows.length()) {
                        val standing = standingRows.getJSONObject(standingIndex)
                        add(OrganizerGroupStanding(
                            teamId = standing.optString("teamId"),
                            teamName = standing.optString("teamName"),
                            shortName = standing.optString("shortName"),
                            played = standing.optInt("played"),
                            won = standing.optInt("won"),
                            lost = standing.optInt("lost"),
                            tied = standing.optInt("tied"),
                            noResult = standing.optInt("noResult"),
                            points = standing.optInt("points"),
                            formattedNrr = standing.optString("formattedNrr"),
                            rank = standing.optInt("rank"),
                        ))
                    }
                }
                add(OrganizerGroup(row.optString("groupName"), row.optString("formattedGroupName"), standings))
            }
        }
        OrganizerGroupContext(
            groups = groups,
            totalApprovedTeams = root.optInt("totalApprovedTeams"),
            totalGroupMatches = root.optInt("totalGroupMatches"),
            completedGroupMatches = root.optInt("completedGroupMatches"),
            hasKnockoutStarted = root.optBoolean("hasKnockoutStarted"),
            canAdvanceKnockout = root.optBoolean("canAdvanceKnockout"),
        )
    }

    suspend fun organizerGroupAction(accessToken: String, tournamentId: String, payload: JSONObject): ApiResult<String> = request {
        postAuthenticated("api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/groups", payload, accessToken)
            .optString("message")
    }

    suspend fun searchPlayersForMerge(
        accessToken: String,
        tournamentId: String,
        query: String,
    ): ApiResult<List<MergePlayerCandidate>> = request {
        val path = "api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/players/merge?q=" +
            java.net.URLEncoder.encode(query.trim(), "UTF-8")
        val rows = getAuthenticated(path, accessToken).getJSONArray("players")
        buildList {
            for (index in 0 until rows.length()) add(rows.getJSONObject(index).toMergePlayerCandidate())
        }
    }

    suspend fun mergePlayers(
        accessToken: String,
        tournamentId: String,
        primaryPlayerId: String,
        duplicatePlayerId: String,
    ): ApiResult<PlayerMergeResult> = request {
        val root = postAuthenticated(
            "api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/players/merge",
            JSONObject()
                .put("primaryPlayerId", primaryPlayerId)
                .put("duplicatePlayerId", duplicatePlayerId),
            accessToken,
        )
        val stats = root.getJSONObject("statsPreserved")
        PlayerMergeResult(
            message = root.optString("message"),
            primaryName = root.getJSONObject("primaryPlayer").optString("name"),
            mergedName = root.getJSONObject("mergedPlayer").optString("name"),
            stats = PlayerMergeStats(
                reassignedSquads = stats.optInt("reassignedSquads"),
                droppedSquadConflicts = stats.optInt("droppedSquadConflicts"),
                reassignedLineups = stats.optInt("reassignedLineups"),
                droppedLineupConflicts = stats.optInt("droppedLineupConflicts"),
                reassignedStats = stats.optInt("reassignedStats"),
                droppedStatConflicts = stats.optInt("droppedStatConflicts"),
                updatedMomMatches = stats.optInt("updatedMomMatches"),
            ),
        )
    }

    suspend fun quickResultContext(accessToken: String, tournamentId: String, matchId: String): ApiResult<QuickResultContext> = request {
        val root = getAuthenticated(
            "api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/matches/${encodePathSegment(matchId)}/result",
            accessToken,
        )
        val match = root.getJSONObject("match")
        val rules = root.optJSONObject("rules") ?: JSONObject()
        val teamA = match.getJSONObject("teamA")
        val teamB = match.getJSONObject("teamB")
        QuickResultContext(
            tournamentFormat = root.getJSONObject("tournament").optString("format"),
            matchId = match.getString("id"),
            matchNo = match.optInt("matchNo"),
            roundName = match.optString("roundName"),
            status = match.optString("status"),
            ogVersion = match.optInt("ogVersion", 1),
            isDownstreamLocked = root.optBoolean("isDownstreamLocked"),
            teamA = QuickResultTeam(teamA.getString("id"), teamA.getString("name")),
            teamB = QuickResultTeam(teamB.getString("id"), teamB.getString("name")),
            rules = MatchRules(
                ballsPerOver = rules.optInt("ballsPerOver", 6),
                oversPerInnings = rules.optInt("oversPerInnings", 8),
                playersPerTeam = rules.optInt("playersPerTeam", 9),
                lastManStands = rules.optBoolean("lastManStands", true),
            ),
        )
    }

    suspend fun saveQuickResult(
        accessToken: String,
        tournamentId: String,
        matchId: String,
        payload: JSONObject,
    ): ApiResult<QuickResultSave> = request {
        val response = postAuthenticated(
            "api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/matches/${encodePathSegment(matchId)}/result",
            payload,
            accessToken,
        )
        QuickResultSave(response.getJSONObject("match").optString("status"))
    }

    suspend fun scoringContext(accessToken: String, matchId: String): ApiResult<ScoringContext> = request {
        val root = getAuthenticated("api/mobile/matches/${encodePathSegment(matchId)}/scoring", accessToken)
        val match = root.getJSONObject("match")
        val teamA = match.getJSONObject("teamA")
        val teamB = match.getJSONObject("teamB")
        val lineupRows = root.optJSONArray("lineup") ?: JSONArray()
        val eventRows = root.optJSONArray("events") ?: JSONArray()
        val state = root.getJSONObject("state")
        val undoneRows = state.optJSONArray("undoneClientUuids") ?: JSONArray()
        val rules = root.optJSONObject("rules") ?: JSONObject()
        val lineup = buildList {
            for (index in 0 until lineupRows.length()) {
                val row = lineupRows.getJSONObject(index)
                add(ScoringPlayer(row.getString("playerId"), row.getString("teamId"), row.optString("playerName")))
            }
        }
        val events = buildList {
            for (index in 0 until eventRows.length()) {
                val row = eventRows.getJSONObject(index)
                add(
                    ScoringEventRef(
                        clientUuid = row.getString("clientUuid"),
                        eventKind = row.optString("eventKind"),
                        sequenceNo = row.optInt("sequenceNo"),
                        inningsNo = if (row.isNull("inningsNo")) null else row.optInt("inningsNo"),
                    ),
                )
            }
        }
        val innings = state.optJSONObject("currentInnings")?.let { row ->
            val battingCard = row.optJSONArray("battingCard") ?: JSONArray()
            val unavailableBatterIds = buildSet {
                for (index in 0 until battingCard.length()) {
                    val batter = battingCard.getJSONObject(index)
                    if (batter.optBoolean("isOut") || batter.optBoolean("isAtCrease")) {
                        add(batter.optString("playerId"))
                    }
                }
            }
            ScoringInnings(
                inningsNo = row.optInt("inningsNo"),
                battingTeamId = row.optString("battingTeamId"),
                bowlingTeamId = row.optString("bowlingTeamId"),
                runs = row.optInt("runs"),
                wickets = row.optInt("wickets"),
                oversFormatted = row.optString("oversFormatted"),
                currentOverNo = row.optInt("currentOverNo"),
                currentBallInOver = row.optInt("currentBallInOver"),
                strikerId = row.nullableString("currentStrikerId"),
                nonStrikerId = row.nullableString("currentNonStrikerId"),
                bowlerId = row.nullableString("currentBowlerId"),
                needsBatterIn = row.optBoolean("needsBatterIn"),
                needsBowlerChange = row.optBoolean("needsBowlerChange"),
                isCompleted = row.optBoolean("isCompleted"),
                availableBatterIds = lineup
                    .asSequence()
                    .filter { it.teamId == row.optString("battingTeamId") && it.id !in unavailableBatterIds }
                    .map { it.id }
                    .toList(),
            )
        }
        ScoringContext(
            matchId = match.getString("id"),
            status = state.optString("status", match.optString("status")),
            scorerEpoch = match.optInt("scorerEpoch"),
            currentInningsNo = state.optInt("currentInningsNo", innings?.inningsNo ?: 0),
            lastSequenceNo = events.maxOfOrNull { it.sequenceNo } ?: 0,
            teamA = ScoringTeam(teamA.getString("id"), teamA.optString("name")),
            teamB = ScoringTeam(teamB.getString("id"), teamB.optString("name")),
            rules = ScoringRules(
                ballsPerOver = rules.optInt("ballsPerOver", 6),
                oversPerInnings = rules.optInt("oversPerInnings", 8),
                wideRuns = rules.optInt("wideRuns", 1),
                wideRebowl = rules.optBoolean("wideRebowl", true),
                noBallRuns = rules.optInt("noBallRuns", 1),
                noBallRebowl = rules.optBoolean("noBallRebowl", true),
            ),
            lineup = lineup,
            events = events,
            undoneClientUuids = buildSet {
                for (index in 0 until undoneRows.length()) add(undoneRows.getString(index))
            },
            innings = innings,
        )
    }

    suspend fun syncScoringEvents(
        accessToken: String,
        matchId: String,
        scorerEpoch: Int,
        events: JSONArray,
    ): ApiResult<Unit> = request {
        postAuthenticated(
            "api/mobile/matches/${encodePathSegment(matchId)}/scoring",
            JSONObject().put("scorerEpoch", scorerEpoch).put("events", events),
            accessToken,
        )
        Unit
    }

    suspend fun generateOrganizerFixtures(
        accessToken: String,
        tournamentId: String,
        payload: JSONObject,
    ): ApiResult<Int> = request {
        postAuthenticated(
            "api/mobile/organizer/tournaments/${encodePathSegment(tournamentId)}/fixtures",
            payload,
            accessToken,
        ).optInt("matchCount")
    }

    suspend fun tournaments(query: String = "", status: String = "ONGOING"): ApiResult<List<Tournament>> = request {
        val path = buildString {
            append("api/public/tournaments?limit=60&status=$status")
            if (query.isNotBlank()) append("&q=${java.net.URLEncoder.encode(query.trim(), "UTF-8")}")
        }
        val rows = get(path).getJSONArray("tournaments")
        buildList { for (index in 0 until rows.length()) add(rows.getJSONObject(index).toTournament()) }
    }

    suspend fun tournament(slug: String): ApiResult<TournamentDetail> = request {
        val root = get("api/public/tournaments/${encodePathSegment(slug)}")
        val hubStatsResult = tournamentHub(slug)
        val tournament = root.toTournament()
        val teamsJson = root.optJSONArray("teams") ?: JSONArray()
        val fixturesJson = root.optJSONArray("matches") ?: JSONArray()
        val teams = buildList {
            for (index in 0 until teamsJson.length()) {
                val team = teamsJson.getJSONObject(index)
                val squadJson = team.optJSONArray("squad") ?: JSONArray()
                val squad = buildList {
                    for (squadIndex in 0 until squadJson.length()) {
                        val player = squadJson.getJSONObject(squadIndex)
                        add(
                            TournamentSquadMember(
                                id = player.optString("id"),
                                name = player.optString("name"),
                                khelaghorId = player.nullableString("khelaghorId"),
                                role = player.optString("role", "ALL_ROUNDER"),
                                jerseyNo = if (player.isNull("jerseyNo")) null else player.optInt("jerseyNo"),
                                isCaptain = player.optBoolean("isCaptain"),
                            ),
                        )
                    }
                }
                add(
                    TournamentTeam(
                        id = team.optString("id"),
                        name = team.optString("name"),
                        shortName = team.optString("shortName"),
                        squad = squad,
                    ),
                )
            }
        }
        val fixtures = buildList {
            for (index in 0 until fixturesJson.length()) {
                val row = fixturesJson.getJSONObject(index)
                add(Fixture(
                    id = row.getString("id"), matchNo = row.optInt("matchNo"),
                    roundName = row.optString("roundName"),
                    teamA = row.nullableString("teamAName"),
                    teamB = row.nullableString("teamBName"),
                    status = row.optString("status"), groundName = row.nullableString("groundName"),
                    scheduledAt = row.nullableString("scheduledAt"),
                ))
            }
        }
        TournamentDetail(
            tournament = tournament.copy(
                teamCount = teams.size,
                liveMatchCount = fixtures.count { it.status == "LIVE" },
            ),
            teams = teams,
            fixtures = fixtures,
            hubStats = hubStatsResult.data,
            hubStatsError = hubStatsResult.error,
        )
    }

    suspend fun tournamentHub(slug: String): ApiResult<TournamentHubStats> = request {
        val root = get("api/public/tournaments/${encodePathSegment(slug)}/hub")
        val groupRows = root.optJSONArray("pointsTable") ?: JSONArray()
        val pointsTable = buildList {
            for (groupIndex in 0 until groupRows.length()) {
                val group = groupRows.getJSONObject(groupIndex)
                val standingRows = group.optJSONArray("standings") ?: JSONArray()
                val standings = buildList {
                    for (standingIndex in 0 until standingRows.length()) {
                        val row = standingRows.getJSONObject(standingIndex)
                        add(
                            TeamStanding(
                                rank = row.optInt("rank"),
                                teamName = row.optString("teamName"),
                                shortName = row.optString("shortName"),
                                played = row.optInt("played"),
                                won = row.optInt("won"),
                                lost = row.optInt("lost"),
                                tied = row.optInt("tied"),
                                noResult = row.optInt("noResult"),
                                points = row.optInt("points"),
                                formattedNrr = row.optString("formattedNrr"),
                            ),
                        )
                    }
                }
                add(
                    PointsGroup(
                        groupName = group.optString("groupName"),
                        formattedGroupName = group.optString("formattedGroupName"),
                        standings = standings,
                    ),
                )
            }
        }

        val leaderboards = root.optJSONObject("leaderboards") ?: JSONObject()
        val categories = listOf(
            "topRuns" to "সর্বোচ্চ রান",
            "topWickets" to "সর্বোচ্চ উইকেট",
            "mostSixes" to "সর্বোচ্চ ছক্কা",
            "mostMom" to "ম্যান অব দ্য ম্যাচ",
        ).map { (key, title) ->
            val rows = leaderboards.optJSONArray(key) ?: JSONArray()
            val entries = buildList {
                for (index in 0 until rows.length()) {
                    val row = rows.getJSONObject(index)
                    val value: String
                    val detail: String
                    when (key) {
                        "topRuns" -> {
                            value = row.optString("runs", "0")
                            detail = "ইনিংস ${row.optString("innings")} • সর্বোচ্চ ${row.optString("highScore")} • SR ${row.optString("strikeRate")}"
                        }
                        "topWickets" -> {
                            value = row.optString("wickets", "0")
                            detail = "${row.optString("overs")} ওভার • ${row.optString("runsConceded")} রান • সেরা ${row.optString("bestBowling")}"
                        }
                        "mostSixes" -> {
                            value = row.optString("sixes", "0")
                            detail = "মোট রান ${row.optString("runs")}"
                        }
                        else -> {
                            value = row.optString("momCount", "0")
                            detail = "${row.optString("matchesPlayed")} ম্যাচ • ইমপ্যাক্ট ${row.optString("impactPoints")}"
                        }
                    }
                    add(
                        PlayerLeaderboardEntry(
                            rank = row.optInt("rank"),
                            playerName = row.optString("playerName"),
                            teamName = row.optString("teamName"),
                            value = value,
                            detail = detail,
                            hasPartialStats = row.optBoolean("hasPartialStats"),
                        ),
                    )
                }
            }
            LeaderboardCategory(title, entries)
        }

        TournamentHubStats(pointsTable, categories)
    }

    suspend fun registerPublicTeam(slug: String, payload: JSONObject): ApiResult<PublicTeamRegistrationResult> = request {
        val root = post("api/public/tournaments/${encodePathSegment(slug)}/register", payload)
        PublicTeamRegistrationResult(
            message = root.optString("message").ifBlank { "নিবন্ধনের অনুরোধ পাঠানো হয়েছে।" },
            approvalStatus = root.optString("approvalStatus"),
        )
    }

    suspend fun captainSquad(joinCode: String): ApiResult<CaptainSquadContext> = request {
        val root = get("api/squad/${encodePathSegment(joinCode.trim())}")
        val team = root.getJSONObject("team")
        val tournament = root.getJSONObject("tournament")
        val rows = root.optJSONArray("squad") ?: JSONArray()
        val players = buildList {
            for (index in 0 until rows.length()) {
                val member = rows.getJSONObject(index)
                val player = member.getJSONObject("player")
                add(
                    CaptainSquadPlayer(
                        playerId = player.nullableString("id"),
                        khelaghorId = player.nullableString("khelaghorId"),
                        name = player.optString("name"),
                        area = player.nullableString("area").orEmpty(),
                        playingRole = player.optString("playingRole", "ALL_ROUNDER"),
                        jerseyNo = if (member.isNull("jerseyNo")) null else member.optInt("jerseyNo"),
                        isCaptain = member.optBoolean("isCaptain"),
                        isMinor = player.optBoolean("isMinor"),
                    ),
                )
            }
        }
        CaptainSquadContext(
            joinCode = team.getString("joinCode"),
            teamName = team.getString("name"),
            tournamentName = tournament.getString("name"),
            approvalStatus = team.optString("approvalStatus"),
            isLocked = root.optBoolean("isLocked"),
            maxPlayers = root.optInt("maxPlayers", 9),
            players = players,
        )
    }

    suspend fun submitCaptainSquad(joinCode: String, payload: JSONObject): ApiResult<CaptainSquadSave> = request {
        val root = post("api/squad/${encodePathSegment(joinCode.trim())}", payload)
        CaptainSquadSave(
            message = root.optString("message").ifBlank { "স্কোয়াড সংরক্ষণ হয়েছে।" },
            count = root.optInt("count"),
        )
    }

    suspend fun playerJoinContext(joinCode: String): ApiResult<PlayerJoinContext> = request {
        val root = get("api/join/${encodePathSegment(joinCode.trim().lowercase())}")
        val team = root.getJSONObject("team")
        val tournament = root.getJSONObject("tournament")
        PlayerJoinContext(
            teamName = team.getString("name"),
            tournamentName = tournament.getString("name"),
            approvalStatus = team.optString("approvalStatus"),
            registrationOpen = team.optBoolean("registrationOpen"),
            squadCount = root.optInt("squadCount"),
            maxPlayers = root.optInt("maxPlayers", 9),
            isLocked = root.optBoolean("isLocked"),
        )
    }

    suspend fun joinTeam(joinCode: String, payload: JSONObject): ApiResult<PlayerJoinResult> = request {
        val root = post("api/join/${encodePathSegment(joinCode.trim().lowercase())}", payload)
        val player = root.getJSONObject("player")
        val team = root.getJSONObject("team")
        val tournament = root.getJSONObject("tournament")
        PlayerJoinResult(
            playerName = player.getString("name"),
            khelaghorId = player.getString("khelaghorId"),
            teamName = team.getString("name"),
            tournamentName = tournament.getString("name"),
        )
    }

    suspend fun playerPassport(khelaghorId: String): ApiResult<PlayerPassportResult> = request {
        val root = get("api/public/players/${encodePathSegment(khelaghorId.trim())}")
        when (root.getString("status")) {
            "MERGED" -> PlayerPassportResult.Merged(root.getString("canonicalKhelaghorId"))
            "FOUND" -> {
                val data = root.getJSONObject("passport")
                val stats = data.getJSONObject("careerStats")
                val matchRows = data.optJSONArray("recentMatches") ?: JSONArray()
                val teamRows = data.optJSONArray("teams") ?: JSONArray()
                val recentMatches = buildList {
                    for (index in 0 until matchRows.length()) {
                        val row = matchRows.getJSONObject(index)
                        add(
                            PlayerPassportMatch(
                                matchId = row.getString("matchId"),
                                matchNo = row.optInt("matchNo"),
                                roundName = row.optString("roundName"),
                                tournamentName = row.optString("tournamentName"),
                                tournamentSlug = row.optString("tournamentSlug"),
                                teamName = row.optString("teamName"),
                                opponentName = row.nullableString("opponentName"),
                                runs = row.optInt("runs"),
                                ballsFaced = row.optInt("ballsFaced"),
                                fours = row.optInt("fours"),
                                sixes = row.optInt("sixes"),
                                isOut = row.optBoolean("isOut"),
                                wickets = row.optInt("wickets"),
                                runsConceded = row.optInt("runsConceded"),
                                ballsBowled = row.optInt("ballsBowled"),
                                isMom = row.optBoolean("isMom"),
                                dateIso = row.nullableString("dateIso"),
                            ),
                        )
                    }
                }

                val teams = buildList {
                    for (index in 0 until teamRows.length()) {
                        val row = teamRows.getJSONObject(index)
                        add(
                            PlayerPassportTeam(
                                teamName = row.optString("teamName"),
                                tournamentName = row.optString("tournamentName"),
                                tournamentSlug = row.optString("tournamentSlug"),
                                jerseyNo = if (row.isNull("jerseyNo")) null else row.optInt("jerseyNo"),
                                isCaptain = row.optBoolean("isCaptain"),
                            ),
                        )
                    }
                }
                PlayerPassportResult.Found(
                    PlayerPassport(
                        id = data.getString("id"),
                        khelaghorId = data.optString("khelaghorId"),
                        name = data.optString("name"),
                        username = data.nullableString("username"),
                        photoUrl = data.nullableString("photoUrl"),
                        district = data.nullableString("district"),
                        upazila = data.nullableString("upazila"),
                        area = data.nullableString("area"),
                        playingRole = data.optString("playingRole"),
                        battingStyle = data.nullableString("battingStyle"),
                        bowlingStyle = data.nullableString("bowlingStyle"),
                        isClaimed = data.optBoolean("isClaimed"),
                        isAvailableForHire = data.optBoolean("isAvailableForHire"),
                        requiresPhoneVerification = data.optBoolean("requiresPhoneVerification"),
                        careerStats = PlayerCareerStats(
                            matchesPlayed = stats.optInt("matchesPlayed"),
                            runs = stats.optInt("runs"),
                            ballsFaced = stats.optInt("ballsFaced"),
                            fours = stats.optInt("fours"),
                            sixes = stats.optInt("sixes"),
                            highScore = stats.optInt("highScore"),
                            highScoreNotOut = stats.optBoolean("highScoreNotOut"),
                            wickets = stats.optInt("wickets"),
                            bestBowlingWickets = if (stats.isNull("bestBowlingWickets")) null else stats.optInt("bestBowlingWickets"),
                            bestBowlingRuns = if (stats.isNull("bestBowlingRuns")) null else stats.optInt("bestBowlingRuns"),
                            catches = stats.optInt("catches"),
                            runOuts = stats.optInt("runOuts"),
                            stumpings = stats.optInt("stumpings"),
                            momCount = stats.optInt("momCount"),
                        ),
                        recentMatches = recentMatches,
                        teams = teams,
                    ),
                )
            }
            else -> throw IllegalStateException("খেলোয়াড়ের পাসপোর্টের উত্তর বোঝা যায়নি")
        }
    }

    suspend fun claimPlayerPassport(
        khelaghorId: String,
        payload: JSONObject,
        tokens: StoredMobileTokens,
        onTokensRotated: (MobileSessionTokens) -> Unit,
    ): ApiResult<PlayerClaimResult> = request {
        val path = "api/mobile/players/${encodePathSegment(khelaghorId)}/claim"
        val root = try {
            postAuthenticated(path, payload, tokens.accessToken)
        } catch (error: ApiHttpException) {
            if (error.statusCode != 401) throw error
            val rotated = post("api/mobile/auth/refresh", JSONObject().put("refreshToken", tokens.refreshToken))
                .toMobileTokens()
            onTokensRotated(rotated)
            postAuthenticated(path, payload, rotated.accessToken)
        }
        val player = root.getJSONObject("player")
        PlayerClaimResult(
            khelaghorId = player.getString("khelaghorId"),
            playerName = player.getString("name"),
        )
    }

    suspend fun liveMatches(): ApiResult<List<LiveMatch>> = request {
        val rows = get("api/public/live-matches?limit=40").getJSONArray("matches")
        buildList { for (index in 0 until rows.length()) add(rows.getJSONObject(index).toLiveMatch()) }
    }

    suspend fun liveScore(matchId: String): ApiResult<LiveScore> = request {
        get("api/public/matches/${encodePathSegment(matchId)}/live").toLiveScore()
    }

    private suspend fun <T> request(block: suspend () -> T): ApiResult<T> = try {
        ApiResult(data = withContext(Dispatchers.IO) { block() })
    } catch (error: Exception) {
        ApiResult(error = error.message?.takeIf(String::isNotBlank) ?: "নেটওয়ার্কে সমস্যা হয়েছে। আবার চেষ্টা করুন।")
    }

    private fun post(path: String, payload: JSONObject): JSONObject = requestJson(path, "POST", payload, null)

    private fun getAuthenticated(path: String, accessToken: String): JSONObject = requestJson(path, "GET", null, accessToken)

    private fun postAuthenticated(path: String, payload: JSONObject, accessToken: String): JSONObject = requestJson(path, "POST", payload, accessToken)
    private fun postPatchAuthenticated(path: String, payload: JSONObject, accessToken: String): JSONObject = requestJson(path, "PATCH", payload, accessToken)
    private fun patchAuthenticated(path: String, payload: JSONObject, accessToken: String): JSONObject = requestJson(path, "PATCH", payload, accessToken)

    private fun requestSetCookie(path: String, method: String, accessToken: String): String {
        val connection = URL(baseUrl.trimEnd('/') + "/" + path).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.connectTimeout = 12_000
        connection.readTimeout = 15_000
        connection.setRequestProperty("Accept", "application/json")
        connection.setRequestProperty("Authorization", "Bearer $accessToken")
        connection.setRequestProperty("User-Agent", "Khelaghor-Android/3.0")
        try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val json = runCatching { JSONObject(body) }.getOrNull()
                val message = json?.optString("error")
                throw ApiHttpException(code, "[$code] ${message?.takeIf(String::isNotBlank) ?: "ওয়েব লগইন সম্পন্ন করা যায়নি"}")
            }
            return connection.getHeaderField("Set-Cookie")
                ?.takeIf(String::isNotBlank)
                ?: throw IllegalStateException("সার্ভার ওয়েব লগইন সেশন পাঠায়নি")
        } finally {
            connection.disconnect()
        }
    }

    private fun requestJson(path: String, method: String, payload: JSONObject?, accessToken: String?): JSONObject {
        val connection = URL(baseUrl.trimEnd('/') + "/" + path).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.connectTimeout = 12_000
        connection.readTimeout = 15_000
        connection.setRequestProperty("Accept", "application/json")
        connection.setRequestProperty("Content-Type", "application/json")
        connection.setRequestProperty("User-Agent", "Khelaghor-Android/2.0")
        accessToken?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
        if (payload != null) {
            connection.doOutput = true
            connection.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(payload.toString()) }
        }
        try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val json = runCatching { JSONObject(body) }.getOrNull()
                val codeKey = json?.optString("code")
                val message = json?.optString("error")
                val detail = if (codeKey == "ACCOUNT_LINK_REQUIRES_WEB_LOGIN") "এই ইমেইল আগে ওয়েব অ্যাকাউন্টে যুক্ত। নিরাপদে লিংক করতে ওয়েবসাইটে একবার লগইন করুন।" else message
                throw ApiHttpException(code, "[$code] ${detail?.takeIf(String::isNotBlank) ?: "সার্ভার থেকে তথ্য পাওয়া যায়নি"}")
            }
            return JSONObject(body)
        } finally {
            connection.disconnect()
        }
    }

    private fun JSONObject.toMobileUser() = MobileUser(
        id = getString("id"), name = optString("name"), email = nullableString("email"), avatarUrl = nullableString("avatarUrl"),
    )

    private fun JSONObject.toMergePlayerCandidate(): MergePlayerCandidate {
        val teamRows = optJSONArray("teams") ?: JSONArray()
        val teams = buildList {
            for (index in 0 until teamRows.length()) {
                val team = teamRows.getJSONObject(index)
                add(
                    MergePlayerTeam(
                        teamName = team.optString("teamName"),
                        tournamentName = team.optString("tournamentName"),
                        isCaptain = team.optBoolean("isCaptain"),
                    ),
                )
            }
        }
        return MergePlayerCandidate(
            id = optString("id"),
            name = optString("name"),
            khelaghorId = optString("khelaghorId"),
            area = nullableString("area"),
            playingRole = optString("playingRole"),
            teams = teams,
            matchesCount = optInt("matchesCount"),
            totalRuns = optInt("totalRuns"),
            totalWickets = optInt("totalWickets"),
            momCount = optInt("momCount"),
        )
    }

    private fun JSONObject.toOrganizerTournament(): OrganizerTournament {
        val count = optJSONObject("_count")
        return OrganizerTournament(
            id = getString("id"),
            slug = getString("slug"),
            name = getString("name"),
            format = optString("format"),
            status = optString("status"),
            district = nullableString("district"),
            upazila = nullableString("upazila"),
            groundName = nullableString("groundName") ?: nullableString("venue"),
            startDate = nullableString("startDate"),
            teamCount = optInt("teamCount", count?.optInt("teams") ?: 0),
            matchCount = optInt("matchCount", count?.optInt("matches") ?: 0),
            liveMatchCount = optInt("liveMatchCount"),
            publicRegistrationOpen = optBoolean("publicRegistrationOpen"),
        )
    }

    private fun JSONObject.toMobileTokens() = MobileSessionTokens(
        accessToken = getString("accessToken"), refreshToken = getString("refreshToken"), expiresIn = optLong("expiresIn", 900),
    )

    private fun get(path: String): JSONObject {
        val connection = URL(baseUrl.trimEnd('/') + "/" + path).openConnection() as HttpURLConnection
        connection.requestMethod = "GET"
        connection.connectTimeout = 12_000
        connection.readTimeout = 15_000
        connection.setRequestProperty("Accept", "application/json")
        connection.setRequestProperty("User-Agent", "Khelaghor-Android/2.0")
        try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val message = runCatching { JSONObject(body).optString("error") }.getOrNull()
                throw IllegalStateException(message?.takeIf(String::isNotBlank) ?: "সার্ভার থেকে তথ্য পাওয়া যায়নি ($code)")
            }
            return JSONObject(body)
        } finally {
            connection.disconnect()
        }
    }

    private fun JSONObject.toTournament(): Tournament {
        val source = optJSONObject("tournament") ?: this
        return Tournament(
        id = getString("id"), slug = getString("slug"), name = getString("name"),
        format = optString("format"), status = optString("status"),
        district = nullableString("district"), upazila = nullableString("upazila"),
        groundName = nullableString("groundName") ?: nullableString("venue"), startDate = nullableString("startDate"),
        teamCount = source.optInt("teamCount"), liveMatchCount = source.optInt("liveMatchCount"),
        publicRegistrationOpen = optBoolean("publicRegistrationOpen"),
        )
    }

    private fun JSONObject.toLiveMatch() = LiveMatch(
        id = getString("id"), matchNo = optInt("matchNo"), roundName = optString("roundName"),
        tournamentName = optString("tournamentName"), tournamentSlug = optString("tournamentSlug"),
        teamA = nullableString("teamA"), teamB = nullableString("teamB"),
        score = optString("score"), overs = optString("overs"),
    )

    private fun JSONObject.toLiveScore(): LiveScore {
        val scorecard = getJSONObject("scorecard")
        val tournament = scorecard.getJSONObject("tournament")
        val match = scorecard.getJSONObject("match")
        val innings = listOfNotNull(
            scorecard.optJSONObject("innings1")?.toMatchInningsScorecard(),
            scorecard.optJSONObject("innings2")?.toMatchInningsScorecard(),
        )
        val innings1 = innings.firstOrNull { it.summary?.inningsNo == 1 }?.summary
        val innings2 = innings.firstOrNull { it.summary?.inningsNo == 2 }?.summary
        val currentBattersJson = optJSONObject("currentBatters")
        val currentBowlerJson = optJSONObject("currentBowler")
        val liveOverJson = optJSONObject("liveOver")
        return LiveScore(
            matchId = optString("matchId"), tournamentName = tournament.optString("name"),
            roundName = match.optString("roundName"),
            teamA = match.optJSONObject("teamA")?.optString("name")?.takeIf(String::isNotBlank) ?: "দল ১",
            teamB = match.optJSONObject("teamB")?.optString("name")?.takeIf(String::isNotBlank) ?: "দল ২",
            scoreA = innings.firstOrNull { it.summary?.battingTeamId == match.optJSONObject("teamA")?.optString("id") }
                ?.summary?.formattedScore ?: "—",
            scoreB = innings.firstOrNull { it.summary?.battingTeamId == match.optJSONObject("teamB")?.optString("id") }
                ?.summary?.formattedScore ?: if (innings1 == null) "ব্যাটিং বাকি" else "—",
            status = optString("status"),
            updatedAt = optString("lastEventSeq"),
            venue = match.nullableString("groundName") ?: tournament.nullableString("venue"),
            resultText = match.nullableString("resultText"),
            momPlayerName = match.optJSONObject("momPlayer")?.nullableString("name"),
            innings = innings,
            liveOver = liveOverJson?.let { row ->
                LiveOver(
                    overNo = row.optInt("overNo"),
                    balls = row.optJSONArray("balls")?.toLiveBalls().orEmpty(),
                )
            },
            recentBalls = optJSONArray("recentBalls")?.toLiveBalls().orEmpty(),
            chase = optJSONObject("chase")?.let { row ->
                MatchChase(
                    target = row.optInt("target"),
                    requiredRuns = row.optInt("requiredRuns"),
                    ballsRemaining = row.optInt("ballsRemaining"),
                    requiredRunRate = if (row.isNull("requiredRunRate")) null else row.optDouble("requiredRunRate"),
                )
            },
            currentBatters = currentBattersJson?.let { row ->
                CurrentBatters(
                    striker = row.optJSONObject("striker")?.toLiveBatter(),
                    nonStriker = row.optJSONObject("nonStriker")?.toLiveBatter(),
                )
            },
            currentBowler = currentBowlerJson?.let { row ->
                CurrentBowler(
                    name = row.optString("name"),
                    overs = row.optString("overs"),
                    runsConceded = row.optInt("runsConceded"),
                    wickets = row.optInt("wickets"),
                )
            },
        )
    }

    private fun JSONObject.toMatchInningsScorecard(): MatchInningsScorecard {
        val summaryJson = optJSONObject("summary")
        val battingJson = optJSONObject("battingTeam")
        val bowlingJson = optJSONObject("bowlingTeam")
        val batterRows = optJSONArray("batters") ?: JSONArray()
        val bowlerRows = optJSONArray("bowlers") ?: JSONArray()
        return MatchInningsScorecard(
            summary = summaryJson?.let {
                InningsSummary(
                    inningsNo = it.optInt("inningsNo"),
                    battingTeamId = it.optString("battingTeamId"),
                    bowlingTeamId = it.optString("bowlingTeamId"),
                    runs = it.optInt("runs"),
                    wickets = it.optInt("wickets"),
                    legalBalls = it.optInt("legalBalls"),
                    formattedScore = it.optString("formattedScore").ifBlank {
                        formatInningsScore(it.optInt("runs"), it.optInt("wickets"), it.optInt("legalBalls"))
                    },
                    isCompleted = it.optBoolean("isCompleted"),
                )
            },
            battingTeam = battingJson?.toScorecardTeam(),
            bowlingTeam = bowlingJson?.toScorecardTeam(),
            batters = buildList {
                for (index in 0 until batterRows.length()) {
                    val row = batterRows.getJSONObject(index)
                    add(
                        BatterScore(
                            playerId = row.optString("playerId"),
                            playerName = row.optString("playerName"),
                            khelaghorId = row.nullableString("khelaghorId"),
                            runs = row.optInt("runs"),
                            ballsFaced = row.optInt("ballsFaced"),
                            fours = row.optInt("fours"),
                            sixes = row.optInt("sixes"),
                            strikeRate = row.optDouble("strikeRate"),
                            isOut = row.optBoolean("isOut"),
                            dismissalText = row.nullableString("dismissalText"),
                        ),
                    )
                }
            },
            bowlers = buildList {
                for (index in 0 until bowlerRows.length()) {
                    val row = bowlerRows.getJSONObject(index)
                    add(
                        BowlerScore(
                            playerId = row.optString("playerId"),
                            playerName = row.optString("playerName"),
                            khelaghorId = row.nullableString("khelaghorId"),
                            ballsBowled = row.optInt("ballsBowled"),
                            overs = row.optString("overs"),
                            maidens = row.optInt("maidens"),
                            runsConceded = row.optInt("runsConceded"),
                            wickets = row.optInt("wickets"),
                            economy = row.optDouble("economy"),
                        ),
                    )
                }
            },
        )
    }

    private fun JSONObject.toScorecardTeam() = ScorecardTeam(
        id = optString("id"),
        name = optString("name"),
        shortName = optString("shortName"),
    )

    private fun JSONArray.toLiveBalls(): List<LiveBall> = buildList {
        for (index in 0 until length()) {
            val row = getJSONObject(index)
            add(
                LiveBall(
                    sequenceNo = row.optInt("sequenceNo"),
                    overNo = row.optInt("overNo"),
                    label = row.optString("label"),
                    runs = row.optInt("runs"),
                    isWicket = row.optBoolean("isWicket"),
                    isBoundary = row.optBoolean("isBoundary"),
                    isExtra = row.optBoolean("isExtra"),
                ),
            )
        }
    }

    private fun JSONObject.toLiveBatter() = LiveBatter(
        name = optString("name"),
        runs = optInt("runs"),
        balls = optInt("balls"),
    )
    private fun JSONObject.nullableString(key: String): String? = optString(key).takeUnless { isNull(key) || it.isBlank() || it == "null" }
    private fun encodePathSegment(value: String) = java.net.URLEncoder.encode(value, "UTF-8").replace("+", "%20")
}
