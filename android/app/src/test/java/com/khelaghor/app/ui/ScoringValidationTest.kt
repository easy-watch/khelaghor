package com.khelaghor.app.ui

import com.khelaghor.app.data.ScoringPlayer
import com.khelaghor.app.data.ScoringRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScoringValidationTest {
    private val rules = ScoringRules(
        wideRuns = 1,
        wideRebowl = true,
        noBallRuns = 1,
        noBallRebowl = true,
    )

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

    @Test
    fun `wide records base penalty plus running extras and stays illegal when rebowled`() {
        val details = buildScoringBallDetails("WIDE", runsRan = 2, rules = rules)

        assertEquals(0, details.runsOffBat)
        assertEquals(3, details.extraRuns)
        assertFalse(details.isLegalDelivery)
        assertFalse(details.isWicket)
    }

    @Test
    fun `no ball records bat runs and configured penalty without advancing a legal ball`() {
        val details = buildScoringBallDetails("NO_BALL", runsOffBat = 4, runsRan = 0, rules = rules)

        assertEquals(4, details.runsOffBat)
        assertEquals(1, details.extraRuns)
        assertFalse(details.isLegalDelivery)
        assertTrue(details.isBoundary)
    }

    @Test
    fun `bye extras are all recorded as running extras`() {
        val details = buildScoringBallDetails("LEG_BYE", runsRan = 3, rules = rules)

        assertEquals(0, details.runsOffBat)
        assertEquals(3, details.extraRuns)
        assertTrue(details.isLegalDelivery)
    }

    @Test
    fun `run out on a no ball credits completed runs and records the wicket`() {
        val details = buildScoringBallDetails(
            "NO_BALL",
            wicketType = "RUN_OUT",
            runsRan = 2,
            rules = rules,
        )

        assertEquals(2, details.runsOffBat)
        assertEquals(1, details.extraRuns)
        assertTrue(details.isWicket)
        assertFalse(details.isBoundary)
        assertEquals("RUN_OUT", details.wicketType)
    }

    @Test
    fun `wicket options follow delivery restrictions`() {
        assertEquals(listOf("STUMPED", "RUN_OUT", "HIT_WICKET", "OTHER"), allowedWicketTypes("WIDE"))
        assertEquals(listOf("RUN_OUT", "OTHER"), allowedWicketTypes("NO_BALL"))
        assertTrue(isStrikerOnlyWicket("CAUGHT"))
        assertFalse(isStrikerOnlyWicket("RUN_OUT"))
    }
}
