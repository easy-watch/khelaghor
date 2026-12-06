package com.khelaghor.app.ui

internal data class RegistrationPlayerInput(
    val name: String,
    val area: String,
    val playingRole: String,
)

internal fun normalizeBengaliDigits(value: String): String = buildString(value.length) {
    value.forEach { char ->
        append(if (char in '০'..'৯') ('0'.code + char.code - '০'.code).toChar() else char)
    }
}

internal fun isPublicRegistrationValid(
    teamName: String,
    captainName: String,
    captainPhone: String,
    players: List<RegistrationPlayerInput>,
): Boolean {
    val normalizedPhone = normalizeBengaliDigits(captainPhone.trim())
    return teamName.trim().length in 2..60 &&
        captainName.trim().length in 2..60 &&
        Regex("""^(\+?880|0)?1[3-9]\d{8}$""").matches(normalizedPhone) &&
        players.size in 1..20 &&
        players.all { it.name.trim().length in 2..60 && it.area.length <= 60 }
}
