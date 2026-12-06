package com.khelaghor.app.ui

import com.khelaghor.app.data.ScoringPlayer
import com.khelaghor.app.data.ScoringEventRef
import com.khelaghor.app.data.ScoringRules

internal data class ScoringBallDetails(
    val runsOffBat: Int,
    val runsRan: Int,
    val extraType: String,
    val extraRuns: Int,
    val isLegalDelivery: Boolean,
    val isBoundary: Boolean,
    val isWicket: Boolean,
    val wicketType: String?,
)

internal fun buildScoringBallDetails(
    extraType: String,
    wicketType: String? = null,
    runsOffBat: Int = 0,
    runsRan: Int = 0,
    rules: ScoringRules,
): ScoringBallDetails {
    val isRunOut = wicketType == "RUN_OUT"
    val hasWicket = wicketType != null
    val scoredOffBat = when {
        extraType == "NO_BALL" && (!hasWicket || isRunOut) -> runsOffBat.takeIf { !hasWicket } ?: runsRan
        extraType == "NONE" && isRunOut -> runsRan
        else -> 0
    }
    val extraRuns = when (extraType) {
        "WIDE" -> rules.wideRuns + runsRan
        "NO_BALL" -> rules.noBallRuns
        "BYE", "LEG_BYE" -> runsRan
        else -> 0
    }
    val legal = when (extraType) {
        "WIDE" -> !rules.wideRebowl
        "NO_BALL" -> !rules.noBallRebowl
        else -> true
    }
    return ScoringBallDetails(
        runsOffBat = scoredOffBat,
        runsRan = runsRan,
        extraType = extraType,
        extraRuns = extraRuns,
        isLegalDelivery = legal,
        isBoundary = !hasWicket &&
            extraType in setOf("NONE", "NO_BALL") &&
            runsOffBat in setOf(4, 6),
        isWicket = hasWicket,
        wicketType = wicketType,
    )
}

internal fun allowedWicketTypes(extraType: String): List<String> = when (extraType) {
    "WIDE" -> listOf("STUMPED", "RUN_OUT", "HIT_WICKET", "OTHER")
    "NO_BALL", "BYE", "LEG_BYE" -> listOf("RUN_OUT", "OTHER")
    else -> listOf("BOWLED", "CAUGHT", "RUN_OUT", "STUMPED", "LBW", "HIT_WICKET", "OTHER")
}

internal fun isStrikerOnlyWicket(wicketType: String): Boolean =
    wicketType in setOf("BOWLED", "CAUGHT", "STUMPED", "LBW", "HIT_WICKET")

internal data class NextInningsTeams(
    val battingTeamId: String,
    val bowlingTeamId: String,
)

internal fun lastUndoableScoringEvent(
    events: List<ScoringEventRef>,
    undoneClientUuids: Set<String>,
    currentInningsNo: Int,
): ScoringEventRef? = events
    .asSequence()
    .filter { it.eventKind != "MATCH_START" && it.eventKind != "UNDO" }
    .filter { it.inningsNo == currentInningsNo }
    .filterNot { it.clientUuid in undoneClientUuids }
    .maxByOrNull { it.sequenceNo }

internal fun nextInningsTeams(
    currentBattingTeamId: String,
    teamAId: String,
    teamBId: String,
    isSuperOverBreak: Boolean,
): NextInningsTeams {
    val battingTeamId = if (isSuperOverBreak) {
        currentBattingTeamId
    } else if (currentBattingTeamId == teamAId) {
        teamBId
    } else {
        teamAId
    }
    val bowlingTeamId = if (battingTeamId == teamAId) teamBId else teamAId
    return NextInningsTeams(battingTeamId, bowlingTeamId)
}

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
