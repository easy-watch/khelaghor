package com.khelaghor.app.data

import org.junit.Assert.assertEquals
import org.junit.Test

class ScorecardFormattingTest {
    @Test
    fun `formats legal balls as cricket overs and balls`() {
        assertEquals("0.0", formatCricketOvers(0))
        assertEquals("1.0", formatCricketOvers(6))
        assertEquals("8.5", formatCricketOvers(53))
    }

    @Test
    fun `formats innings score and treats negative balls as zero`() {
        assertEquals("120/4 (10.2)", formatInningsScore(120, 4, 62))
        assertEquals("0/0 (0.0)", formatInningsScore(0, 0, -1))
    }
}
