package com.khelaghor.app.ui

import com.khelaghor.app.data.CaptainSquadPlayer

internal fun isCaptainSquadValid(players: List<CaptainSquadPlayer>, maxPlayers: Int): Boolean =
    players.isNotEmpty() &&
        players.size <= maxPlayers.coerceAtMost(20) &&
        players.count { it.isCaptain } <= 1 &&
        players.all {
            it.name.trim().length in 2..60 &&
                it.area.length <= 60 &&
                (it.khelaghorId == null || it.khelaghorId.length <= 20) &&
                (it.jerseyNo == null || it.jerseyNo in 0..999)
        }
