package com.khelaghor.app.ui

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ManualFixturePairingTest {
    @Test
    fun `accepts complete distinct pairs`() {
        val pairs = listOf(ManualFixturePair("a", "b"), ManualFixturePair("c", "d"))

        assertTrue(manualFixturePairingCoversTeams(setOf("a", "b", "c", "d"), pairs, emptySet()))
    }

    @Test
    fun `accepts an odd team count when remaining team is marked bye`() {
        val pairs = listOf(ManualFixturePair("a", "b"))

        assertTrue(manualFixturePairingCoversTeams(setOf("a", "b", "c"), pairs, setOf("c")))
    }

    @Test
    fun `rejects missing teams and duplicate teams`() {
        assertFalse(
            manualFixturePairingCoversTeams(
                setOf("a", "b", "c", "d"),
                listOf(ManualFixturePair("a", "b")),
                emptySet(),
            ),
        )
        assertFalse(
            manualFixturePairingCoversTeams(
                setOf("a", "b", "c"),
                listOf(ManualFixturePair("a", "b"), ManualFixturePair("a", "c")),
                emptySet(),
            ),
        )
    }

    @Test
    fun `rejects self pairs and a bye team assigned to a match`() {
        assertFalse(
            manualFixturePairingCoversTeams(
                setOf("a", "b"),
                listOf(ManualFixturePair("a", "a")),
                emptySet(),
            ),
        )
        assertFalse(
            manualFixturePairingCoversTeams(
                setOf("a", "b", "c"),
                listOf(ManualFixturePair("a", "b")),
                setOf("a", "c"),
            ),
        )
    }
}
