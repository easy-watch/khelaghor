package com.khelaghor.app.ui

import com.khelaghor.app.data.CaptainSquadPlayer
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CaptainSquadValidationTest {
    private fun player(
        name: String = "রহিম",
        isCaptain: Boolean = false,
        jerseyNo: Int? = null,
    ) = CaptainSquadPlayer(
        playerId = null,
        khelaghorId = null,
        name = name,
        area = "",
        playingRole = "ALL_ROUNDER",
        jerseyNo = jerseyNo,
        isCaptain = isCaptain,
        isMinor = false,
    )

    @Test
    fun `accepts a valid squad with one captain`() {
        assertTrue(isCaptainSquadValid(listOf(player(isCaptain = true), player("করিম")), 9))
    }

    @Test
    fun `rejects empty or over-limit squads`() {
        assertFalse(isCaptainSquadValid(emptyList(), 9))
        assertFalse(isCaptainSquadValid(List(10) { player() }, 9))
    }

    @Test
    fun `rejects multiple captains and invalid player fields`() {
        assertFalse(isCaptainSquadValid(listOf(player(isCaptain = true), player("করিম", isCaptain = true)), 9))
        assertFalse(isCaptainSquadValid(listOf(player("A")), 9))
        assertFalse(isCaptainSquadValid(listOf(player(jerseyNo = 1000)), 9))
    }

    @Test
    fun `respects smaller tournament roster limits`() {
        assertFalse(isCaptainSquadValid(listOf(player(), player("করিম")), 1))
    }
}
