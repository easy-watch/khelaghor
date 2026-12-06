package com.khelaghor.app.ui

import com.khelaghor.app.data.PlayerJoinContext

internal data class PlayerJoinInput(
    val joinCode: String,
    val name: String,
    val area: String,
    val khelaghorId: String,
    val jerseyNo: String,
    val battingStyle: String,
    val bowlingStyle: String,
    val playingRole: String,
)

internal fun isPlayerJoinValid(input: PlayerJoinInput, context: PlayerJoinContext?): Boolean {
    val jersey = input.jerseyNo.toIntOrNull()
    return input.joinCode.trim().isNotBlank() &&
        input.joinCode.trim().length <= 100 &&
        input.name.trim().length in 2..60 &&
        input.area.length <= 60 &&
        input.khelaghorId.length <= 20 &&
        input.battingStyle.length <= 30 &&
        input.bowlingStyle.length <= 30 &&
        (input.jerseyNo.isBlank() || jersey in 0..999) &&
        input.playingRole in setOf("BATTER", "BOWLER", "ALL_ROUNDER", "WICKET_KEEPER") &&
        context != null &&
        context.registrationOpen &&
        !context.isLocked &&
        context.approvalStatus == "APPROVED" &&
        context.squadCount < context.maxPlayers
}
