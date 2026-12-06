package com.khelaghor.app.data

internal fun formatCricketOvers(legalBalls: Int): String {
    val safeBalls = legalBalls.coerceAtLeast(0)
    return "${safeBalls / 6}.${safeBalls % 6}"
}

internal fun formatInningsScore(runs: Int, wickets: Int, legalBalls: Int): String =
    "$runs/$wickets (${formatCricketOvers(legalBalls)})"
