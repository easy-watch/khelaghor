package com.khelaghor.app.ui

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TournamentSettingsValidationTest {
    @Test
    fun `accepts blank and valid ISO calendar dates`() {
        assertTrue(isValidTournamentDateInput(""))
        assertTrue(isValidTournamentDateInput("2024-02-29"))
        assertTrue(isValidTournamentDateInput("2025-12-31"))
    }

    @Test
    fun `rejects invalid format and impossible dates`() {
        assertFalse(isValidTournamentDateInput("2025-2-03"))
        assertFalse(isValidTournamentDateInput("2025-02-29"))
        assertFalse(isValidTournamentDateInput("2025-04-31"))
        assertFalse(isValidTournamentDateInput("0000-01-01"))
    }
}
