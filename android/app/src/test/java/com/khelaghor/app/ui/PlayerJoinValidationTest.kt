package com.khelaghor.app.ui

import com.khelaghor.app.data.PlayerJoinContext
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlayerJoinValidationTest {
    private val openTeam = PlayerJoinContext(
        teamName = "Tigers",
        tournamentName = "Local Cup",
        approvalStatus = "APPROVED",
        registrationOpen = true,
        squadCount = 1,
        maxPlayers = 9,
        isLocked = false,
    )

    private fun input(
        joinCode: String = "tigers-join-code",
        name: String = "Rahim",
        jerseyNo: String = "",
    ) = PlayerJoinInput(
        joinCode = joinCode,
        name = name,
        area = "",
        khelaghorId = "",
        jerseyNo = jerseyNo,
        battingStyle = "",
        bowlingStyle = "",
        playingRole = "ALL_ROUNDER",
    )

    @Test
    fun `accepts a valid player for an open team`() {
        assertTrue(isPlayerJoinValid(input(), openTeam))
    }

    @Test
    fun `rejects invalid name join code jersey and missing team context`() {
        assertFalse(isPlayerJoinValid(input(name = "A"), openTeam))
        assertFalse(isPlayerJoinValid(input(joinCode = ""), openTeam))
        assertFalse(isPlayerJoinValid(input(jerseyNo = "1000"), openTeam))
        assertFalse(isPlayerJoinValid(input(), null))
    }

    @Test
    fun `blocks locked closed unapproved or full teams`() {
        assertFalse(isPlayerJoinValid(input(), openTeam.copy(isLocked = true)))
        assertFalse(isPlayerJoinValid(input(), openTeam.copy(registrationOpen = false)))
        assertFalse(isPlayerJoinValid(input(), openTeam.copy(approvalStatus = "PENDING")))
        assertFalse(isPlayerJoinValid(input(), openTeam.copy(squadCount = 9)))
    }
}
