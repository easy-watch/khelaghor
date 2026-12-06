package com.khelaghor.app.ui

internal fun isValidTournamentDateInput(value: String): Boolean {
    if (value.isBlank()) return true
    if (!Regex("""\d{4}-\d{2}-\d{2}""").matches(value)) return false
    val (year, month, day) = value.split("-").map { it.toInt() }
    if (year !in 1900..9999 || month !in 1..12) return false
    val daysInMonth = when (month) {
        2 -> if (year % 400 == 0 || (year % 4 == 0 && year % 100 != 0)) 29 else 28
        4, 6, 9, 11 -> 30
        else -> 31
    }
    return day in 1..daysInMonth
}
