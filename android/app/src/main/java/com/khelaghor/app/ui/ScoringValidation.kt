package com.khelaghor.app.ui

import com.khelaghor.app.data.ScoringPlayer

internal fun isScoringLineupValid(
    lineup: List<ScoringPlayer>,
    battingTeamId: String,
    strikerId: String?,
    nonStrikerId: String?,
    bowlerId: String?,
): Boolean {
    val battingPlayers = lineup.filter { it.teamId == battingTeamId }
    val bowlingPlayers = lineup.filter { it.teamId != battingTeamId }
    return strikerId != null &&
        nonStrikerId != null &&
        bowlerId != null &&
        strikerId != nonStrikerId &&
        battingPlayers.any { it.id == strikerId } &&
        battingPlayers.any { it.id == nonStrikerId } &&
        bowlingPlayers.any { it.id == bowlerId }
}
