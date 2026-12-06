package com.khelaghor.app.ui

import com.khelaghor.app.data.ScoringPlayer
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScoringValidationTest {
    private val lineup = listOf(
        ScoringPlayer("bat-1", "batting", "Batter One"),
        ScoringPlayer("bat-2", "batting", "Batter Two"),
        ScoringPlayer("bowl-1", "bowling", "Bowler One"),
    )

    @Test
    fun `accepts two different batters and a bowler from the opposing team`() {
        assertTrue(isScoringLineupValid(lineup, "batting", "bat-1", "bat-2", "bowl-1"))
    }

    @Test
    fun `rejects duplicate or wrong-team players`() {
        assertFalse(isScoringLineupValid(lineup, "batting", "bat-1", "bat-1", "bowl-1"))
        assertFalse(isScoringLineupValid(lineup, "batting", "bat-1", "bowl-1", "bat-2"))
    }

    @Test
    fun `rejects missing player selections`() {
        assertFalse(isScoringLineupValid(lineup, "batting", "bat-1", null, "bowl-1"))
        assertFalse(isScoringLineupValid(lineup, "batting", "bat-1", "bat-2", null))
    }
}
