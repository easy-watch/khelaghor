package com.khelaghor.app.ui

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlayerClaimValidationTest {
    @Test
    fun `requires a phone for phone verification claims`() {
        assertTrue(isPlayerClaimValid(PlayerClaimInput(phone = "01712345678"), requiresPhoneVerification = true))
        assertFalse(isPlayerClaimValid(PlayerClaimInput(), requiresPhoneVerification = true))
        assertFalse(isPlayerClaimValid(PlayerClaimInput(phone = "1".repeat(31)), requiresPhoneVerification = true))
    }

    @Test
    fun `requires both team join code and phone for team verification`() {
        assertTrue(
            isPlayerClaimValid(
                PlayerClaimInput(method = PlayerClaimMethod.TEAM, teamJoinCode = "join-code", phone = "01712345678"),
                requiresPhoneVerification = false,
            ),
        )
        assertFalse(
            isPlayerClaimValid(
                PlayerClaimInput(method = PlayerClaimMethod.TEAM, teamJoinCode = "join-code"),
                requiresPhoneVerification = false,
            ),
        )
    }

    @Test
    fun `requires a non-empty organizer claim code within the API limit`() {
        assertTrue(
            isPlayerClaimValid(
                PlayerClaimInput(method = PlayerClaimMethod.CODE, claimCode = "CLAIM-A1B2C3"),
                requiresPhoneVerification = false,
            ),
        )
        assertFalse(
            isPlayerClaimValid(
                PlayerClaimInput(method = PlayerClaimMethod.CODE, claimCode = "C".repeat(51)),
                requiresPhoneVerification = false,
            ),
        )
    }
}
