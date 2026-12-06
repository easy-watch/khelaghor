package com.khelaghor.app.ui

data class GroupAssignmentInput(val teamId: String, val groupName: String)

internal fun isValidGroupCount(count: Int): Boolean = count in 2..4

internal fun isValidGroupAssignments(
    assignments: List<GroupAssignmentInput>,
    approvedTeamIds: Set<String>,
): Boolean {
    if (assignments.isEmpty() || assignments.size != approvedTeamIds.size) return false
    if (assignments.map { it.teamId }.toSet() != approvedTeamIds) return false
    return assignments.all { it.teamId.isNotBlank() && it.groupName in setOf("A", "B", "C", "D") }
}
