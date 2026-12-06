package com.khelaghor.app.ui

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PublicTeamRegistrationValidationTest {
    private val player = RegistrationPlayerInput("রহিম", "ঢাকা", "BATTER")

    @Test
    fun `accepts complete registration and Bengali phone digits`() {
        assertTrue(isPublicRegistrationValid("ঢাকা একাদশ", "রহিম", "০১৭১২৩৪৫৬৭৮", listOf(player)))
    }

    @Test
    fun `accepts country code phone number`() {
        assertTrue(isPublicRegistrationValid("ঢাকা একাদশ", "রহিম", "+8801712345678", listOf(player)))
    }

    @Test
    fun `rejects invalid phone or missing player`() {
        assertFalse(isPublicRegistrationValid("ঢাকা একাদশ", "রহিম", "123", listOf(player)))
        assertFalse(isPublicRegistrationValid("ঢাকা একাদশ", "রহিম", "01712345678", emptyList()))
    }

    @Test
    fun `rejects too many players and short names`() {
        assertFalse(isPublicRegistrationValid("ঢাকা একাদশ", "রহিম", "01712345678", List(21) { player }))
        assertFalse(isPublicRegistrationValid("A", "রহিম", "01712345678", listOf(player)))
        assertFalse(isPublicRegistrationValid("ঢাকা একাদশ", "র", "01712345678", listOf(player)))
    }
}
