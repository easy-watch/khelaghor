package com.khelaghor.app.ui

import com.khelaghor.app.data.QuickResultContext

internal fun resultInputsValid(
    resultType: String,
    runs1: Int?,
    runs2: Int?,
    wickets2: Int?,
    winnerTeamId: String?,
    match: QuickResultContext,
    firstBattingId: String?,
): Boolean {
    if (runs1 == null || runs2 == null || wickets2 == null ||
        (firstBattingId != match.teamA.id && firstBattingId != match.teamB.id)
    ) return false
    val battingSecondId = if (firstBattingId == match.teamA.id) match.teamB.id else match.teamA.id
    val maxWickets = if (match.rules.lastManStands) {
        match.rules.playersPerTeam
    } else {
        (match.rules.playersPerTeam - 1).coerceAtLeast(1)
    }
    val scoreValid = when (resultType) {
        "BY_RUNS" -> runs1 > runs2
        "BY_WICKETS" -> runs2 > runs1 && wickets2 < maxWickets
        "TIE" -> runs1 == runs2 && (match.tournamentFormat != "KNOCKOUT" || winnerTeamId != null)
        "SUPER_OVER" -> runs1 == runs2 && winnerTeamId != null
        "WALKOVER" -> winnerTeamId != null
        "ABANDONED" -> match.tournamentFormat != "KNOCKOUT" || winnerTeamId != null
        else -> false
    }
    val winnerValid = when (resultType) {
        "BY_RUNS" -> winnerTeamId == null || winnerTeamId == firstBattingId
        "BY_WICKETS" -> winnerTeamId == null || winnerTeamId == battingSecondId
        else -> winnerTeamId == null || winnerTeamId == match.teamA.id || winnerTeamId == match.teamB.id
    }
    return scoreValid && winnerValid
}
