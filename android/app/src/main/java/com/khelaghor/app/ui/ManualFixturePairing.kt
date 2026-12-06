package com.khelaghor.app.ui

internal data class ManualFixturePair(val teamAId: String, val teamBId: String)

internal fun manualFixturePairingCoversTeams(
    eligibleTeamIds: Set<String>,
    pairs: List<ManualFixturePair>,
    byeTeamIds: Set<String>,
): Boolean {
    if (pairs.isEmpty()) return false
    val assignedTeamIds = mutableSetOf<String>()
    for (pair in pairs) {
        if (pair.teamAId == pair.teamBId) return false
        if (pair.teamAId !in eligibleTeamIds || pair.teamBId !in eligibleTeamIds) return false
        if (pair.teamAId in byeTeamIds || pair.teamBId in byeTeamIds) return false
        if (!assignedTeamIds.add(pair.teamAId) || !assignedTeamIds.add(pair.teamBId)) return false
    }
    if (byeTeamIds.any { it !in eligibleTeamIds || it in assignedTeamIds }) return false
    assignedTeamIds += byeTeamIds
    return assignedTeamIds == eligibleTeamIds
}
