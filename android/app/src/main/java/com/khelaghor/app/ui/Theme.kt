package com.khelaghor.app.ui

import androidx.compose.ui.graphics.Color

/**
 * Shared Khélaghor palette. Declared once here so every screen composable
 * (and the app shell) can reuse the exact same tokens.
 */
internal val forest = Color(0xFF022C22)
internal val green = Color(0xFF059669)
internal val gold = Color(0xFFFBBF24)
internal val canvas = Color(0xFFF5F7F2)
internal val ink = Color(0xFF17231D)
internal val muted = Color(0xFF59645D)
internal val softGreen = Color(0xFFC9EAD5)
internal val softGreenSurface = Color(0xFFE5F3EA)
internal val liveRed = Color(0xFFD83B3B)
internal val liveRedInk = Color(0xFFB42318)
internal val liveRedSurface = Color(0xFFFFEEEE)

private val banglaMonths = listOf(
    "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
    "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
)

/** Human readable Bangla label for the `TournamentFormat` enum values. */
internal fun formatName(format: String): String = when (format.uppercase()) {
    "KNOCKOUT" -> "নকআউট"
    "GROUP_KNOCKOUT" -> "গ্রুপ + নকআউট"
    "SINGLE_LEAGUE" -> "লিগ"
    else -> format.takeIf { it.isNotBlank() } ?: "—"
}

internal fun formatPlayerRole(role: String): String = when (role.uppercase()) {
    "BATTER", "BATSMAN" -> "ব্যাটার"
    "BOWLER" -> "বোলার"
    "WICKET_KEEPER" -> "উইকেটকিপার"
    "ALL_ROUNDER" -> "অলরাউন্ডার"
    else -> role.takeIf { it.isNotBlank() } ?: "খেলোয়াড়"
}

/** Bangla label for the Prisma `MatchStatus` enum values. */
internal fun formatStatus(status: String): String = when (status.uppercase()) {
    "SCHEDULED" -> "নির্ধারিত"
    "LIVE" -> "চলছে"
    "COMPLETED" -> "সম্পন্ন"
    "ABANDONED" -> "পরিত্যক্ত"
    "WALKOVER" -> "ওয়াকওভার"
    else -> status.takeIf { it.isNotBlank() } ?: "—"
}

/**
 * Formats an ISO-8601 timestamp (e.g. `2026-01-05T10:30:00.000Z`) as a short
 * Bangla date. Parsing is done as plain text on purpose so the app works on
 * minSdk 24 without `java.time` core library desugaring.
 */
internal fun formatDate(iso: String?): String? {
    val raw = iso?.takeIf { it.isNotBlank() } ?: return null
    val parts = raw.substringBefore('T').split('-')
    if (parts.size != 3) return raw
    val month = parts[1].toIntOrNull()?.minus(1)?.takeIf { it in banglaMonths.indices } ?: return raw
    val day = parts[2].toIntOrNull() ?: return raw
    return "$day ${banglaMonths[month]} ${parts[0]}"
}
