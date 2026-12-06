package com.khelaghor.app.ui

internal enum class PlayerClaimMethod {
    TEAM,
    CODE,
}

internal data class PlayerClaimInput(
    val method: PlayerClaimMethod = PlayerClaimMethod.TEAM,
    val phone: String = "",
    val teamJoinCode: String = "",
    val claimCode: String = "",
)

internal fun isPlayerClaimValid(
    input: PlayerClaimInput,
    requiresPhoneVerification: Boolean,
): Boolean {
    val phoneValid = input.phone.trim().length in 1..30
    return if (requiresPhoneVerification) {
        phoneValid
    } else {
        when (input.method) {
            PlayerClaimMethod.TEAM -> phoneValid && input.teamJoinCode.trim().length in 1..100
            PlayerClaimMethod.CODE -> input.claimCode.trim().length in 1..50
        }
    }
}
