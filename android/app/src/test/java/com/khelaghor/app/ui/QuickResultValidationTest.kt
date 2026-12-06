package com.khelaghor.app.ui

import com.khelaghor.app.data.MatchRules
import com.khelaghor.app.data.QuickResultContext
import com.khelaghor.app.data.QuickResultTeam
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class QuickResultValidationTest {
    private val match = QuickResultContext(
        tournamentFormat = "KNOCKOUT",
        matchId = "match-1",
        matchNo = 1,
        roundName = "Final",
        status = "SCHEDULED",
        ogVersion = 1,
        isDownstreamLocked = false,
        teamA = QuickResultTeam("team-a", "Tigers"),
        teamB = QuickResultTeam("team-b", "Lions"),
        rules = MatchRules(6, 8, 9, true),
    )

    @Test
    fun `accepts a valid first innings run win`() {
        assertTrue(resultInputsValid("BY_RUNS", 50, 40, 4, null, match, "team-a"))
    }

    @Test
    fun `rejects run win when first innings did not score more`() {
        assertFalse(resultInputsValid("BY_RUNS", 40, 50, 4, null, match, "team-a"))
    }

    @Test
    fun `accepts a chase and rejects a chase after all wickets are lost`() {
        assertTrue(resultInputsValid("BY_WICKETS", 40, 41, 8, null, match, "team-a"))
        assertFalse(resultInputsValid("BY_WICKETS", 40, 41, 9, null, match, "team-a"))
    }

    @Test
    fun `requires tie-break winner for knockout tie and super over`() {
        assertFalse(resultInputsValid("TIE", 20, 20, 3, null, match, "team-a"))
        assertTrue(resultInputsValid("TIE", 20, 20, 3, "team-b", match, "team-a"))
        assertTrue(resultInputsValid("SUPER_OVER", 20, 20, 3, "team-b", match, "team-a"))
    }

    @Test
    fun `rejects a winner outside the match`() {
        assertFalse(resultInputsValid("BY_RUNS", 50, 40, 3, "other-team", match, "team-a"))
    }

    @Test
    fun `rejects a first batting team outside the match`() {
        assertFalse(resultInputsValid("BY_RUNS", 50, 40, 3, null, match, "other-team"))
    }
}
