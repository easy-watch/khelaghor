package com.khelaghor.app.ui

import com.khelaghor.app.data.ScoringPlayer
import com.khelaghor.app.data.ScoringEventRef
import com.khelaghor.app.data.ScoringRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScoringValidationTest {
    private val rules = ScoringRules(
        ballsPerOver = 6,
        oversPerInnings = 8,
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

    @Test
    fun `next regular innings reverses batting and bowling teams`() {
        assertEquals(
            NextInningsTeams("team-b", "team-a"),
            nextInningsTeams("team-a", "team-a", "team-b", isSuperOverBreak = false),
        )
    }

    @Test
    fun `next regular innings alternates back when the second team ends batting`() {
        assertEquals(
            NextInningsTeams("team-a", "team-b"),
            nextInningsTeams("team-b", "team-a", "team-b", isSuperOverBreak = false),
        )
    }

    @Test
    fun `first super over innings keeps the team that batted second in the main match batting`() {
        assertEquals(
            NextInningsTeams("team-b", "team-a"),
            nextInningsTeams("team-b", "team-a", "team-b", isSuperOverBreak = true),
        )
    }

    @Test
    fun `undo selects latest active event in current innings only`() {
        val events = listOf(
            ScoringEventRef("start", "MATCH_START", 1, null),
            ScoringEventRef("first-ball", "BALL", 2, 1),
            ScoringEventRef("second-ball", "BALL", 3, 1),
            ScoringEventRef("undo-second", "UNDO", 4, 1),
            ScoringEventRef("third-ball", "BALL", 5, 1),
            ScoringEventRef("other-innings", "BALL", 6, 2),
        )

        assertEquals(
            "third-ball",
            lastUndoableScoringEvent(events, setOf("second-ball"), currentInningsNo = 1)?.clientUuid,
        )
    }

    @Test
    fun `undo is unavailable when current innings has no active undoable events`() {
        val events = listOf(
            ScoringEventRef("start", "MATCH_START", 1, null),
            ScoringEventRef("innings-start", "INNINGS_START", 2, 1),
        )

        assertEquals(
            null,
            lastUndoableScoringEvent(events, setOf("innings-start"), currentInningsNo = 1),
        )
    }
}
