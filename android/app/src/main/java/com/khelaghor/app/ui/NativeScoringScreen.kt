package com.khelaghor.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.khelaghor.app.data.KhelaghorRepository
import com.khelaghor.app.data.MobileSessionTokens
import com.khelaghor.app.data.ScoringContext
import com.khelaghor.app.data.ScoringInnings
import com.khelaghor.app.data.ScoringPlayer
import com.khelaghor.app.data.StoredMobileTokens
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

@Composable
internal fun NativeScoringScreen(
    matchId: String,
    matchNo: Int,
    tokens: StoredMobileTokens,
    api: KhelaghorRepository,
    onTokensRotated: (MobileSessionTokens) -> Unit,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var context by remember(matchId) { mutableStateOf<ScoringContext?>(null) }
    var loading by remember { mutableStateOf(true) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    var tossWinnerId by remember(matchId) { mutableStateOf<String?>(null) }
    var tossDecision by remember(matchId) { mutableStateOf("BAT") }
    var strikerId by remember(matchId) { mutableStateOf<String?>(null) }
    var nonStrikerId by remember(matchId) { mutableStateOf<String?>(null) }
    var bowlerId by remember(matchId) { mutableStateOf<String?>(null) }
    var extraMode by remember(matchId) { mutableStateOf<String?>(null) }
    var extraRunsRan by remember(matchId) { mutableIntStateOf(0) }
    var extraRunsOffBat by remember(matchId) { mutableIntStateOf(0) }
    var penaltyRuns by remember(matchId) { mutableIntStateOf(1) }
    var wicketMode by remember(matchId) { mutableStateOf(false) }
    var wicketExtraType by remember(matchId) { mutableStateOf("NONE") }
    var wicketType by remember(matchId) { mutableStateOf("BOWLED") }
    var dismissedPlayerId by remember(matchId) { mutableStateOf<String?>(null) }
    var fielderId by remember(matchId) { mutableStateOf<String?>(null) }
    var wicketRunsRan by remember(matchId) { mutableIntStateOf(0) }
    var crossedOnWicket by remember(matchId) { mutableStateOf(false) }
    BackHandler(onBack = onBack)

    suspend fun loadScoringContext() {
        loading = true
        error = null
        var result = api.scoringContext(tokens.accessToken, matchId)
        if (result.data == null && result.error?.startsWith("[401]") == true) {
            val rotated = api.mobileRefresh(tokens.refreshToken).data
            if (rotated != null) {
                onTokensRotated(rotated)
                result = api.scoringContext(rotated.accessToken, matchId)
            }
        }
        context = result.data
        error = result.error
        if (result.data != null && tossWinnerId == null) {
            tossWinnerId = result.data.teamA.id
        }
        loading = false
    }

    LaunchedEffect(matchId, tokens.accessToken, reload) { loadScoringContext() }

    fun submitEvents(events: JSONArray) {
        val current = context ?: return
        scope.launch {
            saving = true
            error = null
            var result = api.syncScoringEvents(
                tokens.accessToken,
                matchId,
                current.scorerEpoch,
                events,
            )
            if (result.data == null && result.error?.startsWith("[401]") == true) {
                val rotated = api.mobileRefresh(tokens.refreshToken).data
                if (rotated != null) {
                    onTokensRotated(rotated)
                    result = api.syncScoringEvents(rotated.accessToken, matchId, current.scorerEpoch, events)
                }
            }
            if (result.error != null) error = result.error
            else reload++
            saving = false
        }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        OutlinedButton(onClick = onBack) { Text("←  ম্যাচ তালিকায় ফিরুন") }
        Text("ম্যাচ $matchNo • লাইভ স্কোর", style = MaterialTheme.typography.headlineSmall, color = forest)
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
        error?.let { InfoPanel("স্কোরিং তথ্য পাওয়া যায়নি", it, false, it) { reload++ } }
        val current = context
        if (current != null) {
            if (current.innings == null) {
                InningsSetup(
                    context = current,
                    tossWinnerId = tossWinnerId ?: current.teamA.id,
                    onTossWinner = { tossWinnerId = it },
                    tossDecision = tossDecision,
                    onTossDecision = { tossDecision = it },
                    strikerId = strikerId,
                    onStriker = { strikerId = it },
                    nonStrikerId = nonStrikerId,
                    onNonStriker = { nonStrikerId = it },
                    bowlerId = bowlerId,
                    onBowler = { bowlerId = it },
                    enabled = !saving && !loading,
                    onStart = {
                        val winner = tossWinnerId ?: current.teamA.id
                        val battingId = if (tossDecision == "BAT") winner else current.opponentId(winner)
                        val bowlingId = current.opponentId(battingId)
                        val events = JSONArray()
                            .put(
                                JSONObject()
                                    .put("clientUuid", UUID.randomUUID().toString())
                                    .put("eventKind", "MATCH_START")
                                    .put("sequenceNo", current.lastSequenceNo + 1)
                                    .put("scorerEpoch", current.scorerEpoch)
                                    .put("teamAId", current.teamA.id)
                                    .put("teamBId", current.teamB.id)
                                    .put("tossWonByTeamId", winner)
                                    .put("tossDecision", tossDecision),
                            )
                            .put(
                                JSONObject()
                                    .put("clientUuid", UUID.randomUUID().toString())
                                    .put("eventKind", "INNINGS_START")
                                    .put("sequenceNo", current.lastSequenceNo + 2)
                                    .put("inningsNo", 1)
                                    .put("battingTeamId", battingId)
                                    .put("bowlingTeamId", bowlingId)
                                    .put(
                                        "allottedBalls",
                                        current.rules.oversPerInnings * current.rules.ballsPerOver,
                                    )
                                    .put("strikerId", strikerId)
                                    .put("nonStrikerId", nonStrikerId)
                                    .put("bowlerId", bowlerId),
                            )
                        submitEvents(events)
                    },
                )
            } else if (current.status == "INNINGS_BREAK" || current.status == "SUPER_OVER_BREAK") {
                val innings = requireNotNull(current.innings)
                val nextInningsNo = current.currentInningsNo + 1
                val isSuperOverBreak = current.status == "SUPER_OVER_BREAK"
                val isSuperOver = isSuperOverBreak || nextInningsNo >= 3
                val teams = nextInningsTeams(
                    currentBattingTeamId = innings.battingTeamId,
                    teamAId = current.teamA.id,
                    teamBId = current.teamB.id,
                    isSuperOverBreak = isSuperOverBreak,
                )
                NextInningsSetup(
                    context = current,
                    inningsNo = nextInningsNo,
                    isSuperOver = isSuperOver,
                    battingTeamId = teams.battingTeamId,
                    bowlingTeamId = teams.bowlingTeamId,
                    enabled = !saving && !loading,
                    onStart = { nextStrikerId, nextNonStrikerId, nextBowlerId ->
                        val event = JSONObject()
                            .put("clientUuid", UUID.randomUUID().toString())
                            .put("eventKind", "INNINGS_START")
                            .put("sequenceNo", current.lastSequenceNo + 1)
                            .put("scorerEpoch", current.scorerEpoch)
                            .put("inningsNo", nextInningsNo)
                            .put("isSuperOver", isSuperOver)
                            .put("battingTeamId", teams.battingTeamId)
                            .put("bowlingTeamId", teams.bowlingTeamId)
                            .put(
                                "allottedBalls",
                                if (isSuperOver) current.rules.ballsPerOver
                                else current.rules.oversPerInnings * current.rules.ballsPerOver,
                            )
                            .put("strikerId", nextStrikerId)
                            .put("nonStrikerId", nextNonStrikerId)
                            .put("bowlerId", nextBowlerId)
                        submitEvents(JSONArray().put(event))
                    },
                )
            } else if (current.status == "COMPLETED") {
                ScoringBoard(current)
                Text("ম্যাচ সম্পন্ন হয়েছে।", style = MaterialTheme.typography.titleMedium, color = green)
            } else {
                ScoringBoard(current)
                val innings = current.innings
                if (innings.isCompleted) {
                    Text("ইনিংস শেষ হয়েছে। ম্যাচের অবস্থা আপডেট করতে রিফ্রেশ করুন।", color = muted)
                } else if (innings.needsBatterIn) {
                    BatterEntry(
                        context = current,
                        innings = innings,
                        enabled = !saving && !loading,
                        onSelect = { playerId ->
                            val event = JSONObject()
                                .put("clientUuid", UUID.randomUUID().toString())
                                .put("eventKind", "BATTER_IN")
                                .put("sequenceNo", current.lastSequenceNo + 1)
                                .put("scorerEpoch", current.scorerEpoch)
                                .put("inningsNo", innings.inningsNo)
                                .put("incomingPlayerId", playerId)
                            submitEvents(JSONArray().put(event))
                        },
                    )
                } else if (innings.needsBowlerChange) {
                    BowlerEntry(
                        context = current,
                        innings = innings,
                        enabled = !saving && !loading,
                        onSelect = { playerId ->
                            val event = JSONObject()
                                .put("clientUuid", UUID.randomUUID().toString())
                                .put("eventKind", "BOWLER_CHANGE")
                                .put("sequenceNo", current.lastSequenceNo + 1)
                                .put("scorerEpoch", current.scorerEpoch)
                                .put("inningsNo", innings.inningsNo)
                                .put("bowlerId", playerId)
                            submitEvents(JSONArray().put(event))
                        },
                    )
                } else {
                    val undoTarget = lastUndoableScoringEvent(
                        current.events,
                        current.undoneClientUuids,
                        innings.inningsNo,
                    )
                    ScoringControls(
                        context = current,
                        innings = innings,
                        enabled = !saving && !loading,
                        extraMode = extraMode,
                        onExtraMode = {
                            extraMode = it
                            extraRunsRan = if (it == "BYE" || it == "LEG_BYE") 1 else 0
                            extraRunsOffBat = 0
                        },
                        extraRunsRan = extraRunsRan,
                        onExtraRunsRan = { extraRunsRan = it },
                        extraRunsOffBat = extraRunsOffBat,
                        onExtraRunsOffBat = {
                            extraRunsOffBat = it
                            extraRunsRan = if (it == 4 || it == 6) 0 else it
                        },
                        penaltyRuns = penaltyRuns,
                        onPenaltyRuns = { penaltyRuns = it },
                        wicketMode = wicketMode,
                        onWicketMode = {
                            wicketMode = it
                            if (it) {
                                dismissedPlayerId = innings.strikerId
                                fielderId = null
                                wicketRunsRan = 0
                                crossedOnWicket = false
                            }
                        },
                        wicketExtraType = wicketExtraType,
                        onWicketExtraType = {
                            wicketExtraType = it
                            val allowed = allowedWicketTypes(it)
                            if (wicketType !in allowed) wicketType = allowed.first()
                            dismissedPlayerId = null
                            wicketRunsRan = 0
                        },
                        wicketType = wicketType,
                        onWicketType = { wicketType = it; dismissedPlayerId = null },
                        dismissedPlayerId = dismissedPlayerId ?: innings.strikerId,
                        onDismissedPlayer = { dismissedPlayerId = it },
                        fielderId = fielderId,
                        onFielder = { fielderId = it },
                        wicketRunsRan = wicketRunsRan,
                        onWicketRunsRan = { wicketRunsRan = it },
                        crossedOnWicket = crossedOnWicket,
                        onCrossedOnWicket = { crossedOnWicket = it },
                        onSubmit = { details, outPlayerId, selectedFielderId, crossed ->
                            submitEvents(
                                JSONArray().put(
                                    current.ballEvent(
                                        innings,
                                        details,
                                        outPlayerId,
                                        selectedFielderId,
                                        crossed,
                                    ),
                                ),
                            )
                            extraMode = null
                            wicketMode = false
                            dismissedPlayerId = null
                            fielderId = null
                            wicketRunsRan = 0
                            crossedOnWicket = false
                        },
                        onSubmitPenalty = {
                            val event = JSONObject()
                                .put("clientUuid", UUID.randomUUID().toString())
                                .put("eventKind", "BALL")
                                .put("sequenceNo", current.lastSequenceNo + 1)
                                .put("scorerEpoch", current.scorerEpoch)
                                .put("inningsNo", innings.inningsNo)
                                .put("extraType", "PENALTY")
                                .put("extraRuns", penaltyRuns)
                            submitEvents(JSONArray().put(event))
                            extraMode = null
                        },
                        onEndInnings = {
                            val event = JSONObject()
                                .put("clientUuid", UUID.randomUUID().toString())
                                .put("eventKind", "INNINGS_END")
                                .put("sequenceNo", current.lastSequenceNo + 1)
                                .put("scorerEpoch", current.scorerEpoch)
                                .put("inningsNo", innings.inningsNo)
                            submitEvents(JSONArray().put(event))
                        },
                        onUndo = {
                            val target = undoTarget ?: return@ScoringControls
                            val event = JSONObject()
                                .put("clientUuid", UUID.randomUUID().toString())
                                .put("eventKind", "UNDO")
                                .put("sequenceNo", current.lastSequenceNo + 1)
                                .put("scorerEpoch", current.scorerEpoch)
                                .put("inningsNo", innings.inningsNo)
                                .put("targetClientUuid", target.clientUuid)
                            submitEvents(JSONArray().put(event))
                        },
                        canUndo = undoTarget != null,
                    )
                }
            }
        }
        if (saving) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
    }
}

@Composable
private fun ScoringControls(
    context: ScoringContext,
    innings: ScoringInnings,
    enabled: Boolean,
    extraMode: String?,
    onExtraMode: (String?) -> Unit,
    extraRunsRan: Int,
    onExtraRunsRan: (Int) -> Unit,
    extraRunsOffBat: Int,
    onExtraRunsOffBat: (Int) -> Unit,
    penaltyRuns: Int,
    onPenaltyRuns: (Int) -> Unit,
    wicketMode: Boolean,
    onWicketMode: (Boolean) -> Unit,
    wicketExtraType: String,
    onWicketExtraType: (String) -> Unit,
    wicketType: String,
    onWicketType: (String) -> Unit,
    dismissedPlayerId: String?,
    onDismissedPlayer: (String) -> Unit,
    fielderId: String?,
    onFielder: (String) -> Unit,
    wicketRunsRan: Int,
    onWicketRunsRan: (Int) -> Unit,
    crossedOnWicket: Boolean,
    onCrossedOnWicket: (Boolean) -> Unit,
    onSubmit: (ScoringBallDetails, String?, String?, Boolean) -> Unit,
    onSubmitPenalty: () -> Unit,
    onEndInnings: () -> Unit,
    onUndo: () -> Unit,
    canUndo: Boolean,
) {
    val allPlayers = context.lineup
    val bowlingPlayers = allPlayers.filter { it.teamId == innings.bowlingTeamId }
    val battersAtCrease = listOfNotNull(innings.strikerId, innings.nonStrikerId).distinct()
    val effectiveDismissedPlayerId = dismissedPlayerId
        ?.takeIf { it in battersAtCrease }
        ?: innings.strikerId
    val allowedWickets = allowedWicketTypes(wicketExtraType)
    if (!wicketMode && extraMode == null) {
        SectionTitle("বল যোগ করুন")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(0, 1, 2, 3, 4, 6).forEach { runs ->
                Button(
                    enabled = enabled,
                    onClick = {
                        val boundary = runs == 4 || runs == 6
                        onSubmit(
                            buildScoringBallDetails("NONE", runsOffBat = runs, runsRan = if (boundary) 0 else runs, rules = context.rules),
                            null,
                            null,
                            false,
                        )
                    },
                ) { Text(runs.toString()) }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("WIDE", "NO_BALL", "BYE", "LEG_BYE").forEach { kind ->
                FilterChip(
                    selected = false,
                    onClick = { onExtraMode(kind) },
                    enabled = enabled,
                    label = { Text(kind.replace('_', ' ')) },
                )
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(enabled = enabled, onClick = { onExtraMode("PENALTY") }) { Text("পেনাল্টি") }
            OutlinedButton(enabled = enabled, onClick = { onWicketMode(true) }) { Text("উইকেট") }
        }
        OutlinedButton(
            enabled = enabled,
            onClick = onEndInnings,
            modifier = Modifier.fillMaxWidth(),
        ) { Text("ইনিংস শেষ করুন") }
        OutlinedButton(
            enabled = enabled && canUndo,
            onClick = onUndo,
            modifier = Modifier.fillMaxWidth(),
        ) { Text("শেষ কাজটি Undo করুন") }
    }

    if (extraMode != null) {
        SectionTitle(if (extraMode == "PENALTY") "পেনাল্টি রান" else "অতিরিক্ত বল")
        if (extraMode == "NO_BALL") {
            Text("ব্যাট থেকে রান", color = ink)
            ChoiceRow(listOf(0, 1, 2, 3, 4, 6), extraRunsOffBat, enabled, onExtraRunsOffBat)
        }
        if (extraMode != "PENALTY") {
            Text("দৌড়ে নেওয়া রান", color = ink)
            ChoiceRow((0..4).toList(), extraRunsRan, enabled, onExtraRunsRan)
        } else {
            Text("পেনাল্টি রান", color = ink)
            ChoiceRow((1..5).toList(), penaltyRuns, enabled, onPenaltyRuns)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(enabled = enabled, onClick = {
                if (extraMode == "PENALTY") {
                    onSubmitPenalty()
                } else {
                    val details = buildScoringBallDetails(
                        extraType = extraMode,
                        runsOffBat = extraRunsOffBat,
                        runsRan = extraRunsRan,
                        rules = context.rules,
                    )
                    onSubmit(
                        details,
                        null,
                        null,
                        false,
                    )
                }
            }) { Text(if (extraMode == "PENALTY") "পেনাল্টি যোগ" else "বল সংরক্ষণ") }
            TextButton(onClick = { onExtraMode(null) }) { Text("বাতিল") }
        }
    }

    if (wicketMode) {
        SectionTitle("উইকেটের তথ্য")
        Text("ডেলিভারির ধরন", color = ink)
        ChoiceChipRow(
            listOf("NONE", "WIDE", "NO_BALL", "BYE", "LEG_BYE"),
            wicketExtraType,
            enabled,
            onWicketExtraType,
        )
        Text("উইকেটের ধরন", color = ink)
        ChoiceChipRow(
            allowedWickets,
            wicketType,
            enabled,
            onWicketType,
            mapOf(
                "BOWLED" to "বোল্ড",
                "CAUGHT" to "ক্যাচ",
                "RUN_OUT" to "রান আউট",
                "STUMPED" to "স্টাম্পড",
                "LBW" to "এলবিডব্লিউ",
                "HIT_WICKET" to "হিট উইকেট",
                "OTHER" to "অন্যান্য",
            ),
        )
        if (!isStrikerOnlyWicket(wicketType)) {
            Text("আউট ব্যাটার", color = ink)
            ChoiceChipRow(
                battersAtCrease,
                effectiveDismissedPlayerId.orEmpty(),
                enabled,
                onDismissedPlayer,
                context.lineup.filter { it.id in battersAtCrease }.associate { it.id to it.name },
            )
        }
        if (wicketType in setOf("CAUGHT", "RUN_OUT", "STUMPED")) {
            Text("ফিল্ডার (ঐচ্ছিক)", color = ink)
            ChoiceChipRow(
                listOf("") + bowlingPlayers.map { it.id },
                fielderId.orEmpty(),
                enabled,
                { onFielder(it.takeIf(String::isNotBlank).orEmpty()) },
                bowlingPlayers.associate { it.id to it.name } + ("" to "নির্বাচন নেই"),
            )
        }
        if (wicketType == "RUN_OUT") {
            Text("দৌড়ে নেওয়া রান", color = ink)
            ChoiceRow((0..3).toList(), wicketRunsRan, enabled, onWicketRunsRan)
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                Checkbox(checked = crossedOnWicket, onCheckedChange = onCrossedOnWicket, enabled = enabled)
                Text("উইকেটের আগে ব্যাটাররা ক্রস করেছে", color = ink)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                enabled = enabled && effectiveDismissedPlayerId != null,
                onClick = {
                    val details = buildScoringBallDetails(
                        extraType = wicketExtraType,
                        wicketType = wicketType,
                        runsRan = wicketRunsRan,
                        rules = context.rules,
                    )
                    val outId = if (isStrikerOnlyWicket(wicketType)) innings.strikerId else effectiveDismissedPlayerId
                    onSubmit(
                        details,
                        outId,
                        fielderId,
                        wicketType == "RUN_OUT" && crossedOnWicket,
                    )
                },
            ) { Text("উইকেট সংরক্ষণ") }
            TextButton(onClick = { onWicketMode(false) }) { Text("বাতিল") }
        }
    }
}

@Composable
private fun ChoiceRow(
    values: List<Int>,
    selected: Int,
    enabled: Boolean,
    onSelected: (Int) -> Unit,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        values.forEach { value ->
            FilterChip(
                selected = value == selected,
                onClick = { onSelected(value) },
                enabled = enabled,
                label = { Text(value.toString()) },
            )
        }
    }
}

@Composable
private fun ChoiceChipRow(
    values: List<String>,
    selected: String,
    enabled: Boolean,
    onSelected: (String) -> Unit,
    labels: Map<String, String> = emptyMap(),
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        values.chunked(3).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                row.forEach { value ->
                    FilterChip(
                        selected = value == selected,
                        onClick = { onSelected(value) },
                        enabled = enabled,
                        label = { Text(labels[value] ?: value.replace('_', ' ').ifBlank { "নির্বাচন নেই" }) },
                    )
                }
            }
        }
    }
}

@Composable
private fun NextInningsSetup(
    context: ScoringContext,
    inningsNo: Int,
    isSuperOver: Boolean,
    battingTeamId: String,
    bowlingTeamId: String,
    enabled: Boolean,
    onStart: (String, String, String) -> Unit,
) {
    var strikerId by remember(inningsNo) { mutableStateOf<String?>(null) }
    var nonStrikerId by remember(inningsNo) { mutableStateOf<String?>(null) }
    var bowlerId by remember(inningsNo) { mutableStateOf<String?>(null) }
    val valid = isScoringLineupValid(context.lineup, battingTeamId, strikerId, nonStrikerId, bowlerId)
    val battingTeam = if (battingTeamId == context.teamA.id) context.teamA else context.teamB
    val bowlingTeam = if (bowlingTeamId == context.teamA.id) context.teamA else context.teamB
    val batters = context.lineup.filter { it.teamId == battingTeamId }
    val bowlers = context.lineup.filter { it.teamId == bowlingTeamId }

    SectionTitle(if (isSuperOver) "সুপার ওভার $inningsNo শুরু" else "দ্বিতীয় ইনিংস শুরু")
    Text("${battingTeam.name} ব্যাট করবে • ${bowlingTeam.name} বোলিং করবে", color = muted)
    PlayerPicker("স্ট্রাইকার", batters, strikerId) { strikerId = it }
    PlayerPicker("নন-স্ট্রাইকার", batters.filterNot { it.id == strikerId }, nonStrikerId) { nonStrikerId = it }
    PlayerPicker("বোলার", bowlers, bowlerId) { bowlerId = it }
    Button(
        enabled = enabled && valid,
        onClick = {
            val striker = strikerId
            val nonStriker = nonStrikerId
            val bowler = bowlerId
            if (striker != null && nonStriker != null && bowler != null) {
                onStart(striker, nonStriker, bowler)
            }
        },
        modifier = Modifier.fillMaxWidth(),
    ) { Text("ইনিংস শুরু করুন") }
}

@Composable
private fun BatterEntry(
    context: ScoringContext,
    innings: ScoringInnings,
    enabled: Boolean,
    onSelect: (String) -> Unit,
) {
    var selected by remember(innings.inningsNo, innings.wickets) { mutableStateOf<String?>(null) }
    val available = context.lineup.filter { it.id in innings.availableBatterIds }
    SectionTitle("পরের ব্যাটার")
    if (available.isEmpty()) {
        Text("আর কোনো ব্যাটার নির্বাচনযোগ্য নেই।", color = muted)
    } else {
        PlayerPicker("ব্যাটার", available, selected) { selected = it }
        Button(
            enabled = enabled && selected != null,
            onClick = { selected?.let(onSelect) },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("ব্যাটার crease-এ আনুন") }
    }
}

@Composable
private fun BowlerEntry(
    context: ScoringContext,
    innings: ScoringInnings,
    enabled: Boolean,
    onSelect: (String) -> Unit,
) {
    var selected by remember(innings.inningsNo, innings.currentOverNo) { mutableStateOf<String?>(null) }
    val bowlers = context.lineup.filter { it.teamId == innings.bowlingTeamId }
    SectionTitle("নতুন বোলার")
    PlayerPicker("বোলার", bowlers, selected) { selected = it }
    Button(
        enabled = enabled && selected != null,
        onClick = { selected?.let(onSelect) },
        modifier = Modifier.fillMaxWidth(),
    ) { Text("বোলার নিশ্চিত করুন") }
}

private fun ScoringContext.ballEvent(
    innings: ScoringInnings,
    details: ScoringBallDetails,
    outPlayerId: String?,
    fielderId: String?,
    crossedOnWicket: Boolean,
): JSONObject = JSONObject()
    .put("clientUuid", UUID.randomUUID().toString())
    .put("eventKind", "BALL")
    .put("sequenceNo", lastSequenceNo + 1)
    .put("scorerEpoch", scorerEpoch)
    .put("inningsNo", innings.inningsNo)
    .put("overNo", innings.currentOverNo)
    .put("ballInOver", innings.currentBallInOver + 1)
    .put("strikerId", innings.strikerId)
    .put("nonStrikerId", innings.nonStrikerId)
    .put("bowlerId", innings.bowlerId)
    .put("runsOffBat", details.runsOffBat)
    .put("runsRan", details.runsRan)
    .put("extraType", details.extraType)
    .put("extraRuns", details.extraRuns)
    .put("isLegalDelivery", details.isLegalDelivery)
    .put("isWicket", details.isWicket)
    .put("wicketType", details.wicketType)
    .put("outPlayerId", outPlayerId)
    .put("fielderId", fielderId)
    .put("crossedOnWicket", crossedOnWicket)
    .put("isBoundary", details.isBoundary)

@Composable
private fun InningsSetup(
    context: ScoringContext,
    tossWinnerId: String,
    onTossWinner: (String) -> Unit,
    tossDecision: String,
    onTossDecision: (String) -> Unit,
    strikerId: String?,
    onStriker: (String) -> Unit,
    nonStrikerId: String?,
    onNonStriker: (String) -> Unit,
    bowlerId: String?,
    onBowler: (String) -> Unit,
    enabled: Boolean,
    onStart: () -> Unit,
) {
    val battingTeamId = if (tossDecision == "BAT") tossWinnerId else context.opponentId(tossWinnerId)
    val battingPlayers = context.lineup.filter { it.teamId == battingTeamId }
    val bowlingPlayers = context.lineup.filter { it.teamId != battingTeamId }
    val selectedLineupIsValid = isScoringLineupValid(
        context.lineup,
        battingTeamId,
        strikerId,
        nonStrikerId,
        bowlerId,
    )
    SectionTitle("টস ও একাদশ")
    Text("টস জিতেছে", color = ink)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(context.teamA, context.teamB).forEach { team ->
            FilterChip(
                selected = tossWinnerId == team.id,
                onClick = { onTossWinner(team.id) },
                label = { Text(team.name) },
            )
        }
    }
    Text("টসের সিদ্ধান্ত", color = ink)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(selected = tossDecision == "BAT", onClick = { onTossDecision("BAT") }, label = { Text("আগে ব্যাট") })
        FilterChip(selected = tossDecision == "BOWL", onClick = { onTossDecision("BOWL") }, label = { Text("আগে বোলিং") })
    }
    PlayerPicker("স্ট্রাইকার", battingPlayers, strikerId, onStriker)
    PlayerPicker("নন-স্ট্রাইকার", battingPlayers.filterNot { it.id == strikerId }, nonStrikerId, onNonStriker)
    PlayerPicker("বোলার", bowlingPlayers, bowlerId, onBowler)
    Button(
        enabled = enabled && selectedLineupIsValid,
        onClick = onStart,
        modifier = Modifier.fillMaxWidth(),
    ) { Text("ইনিংস শুরু করুন") }
    if (battingPlayers.size < 2 || bowlingPlayers.isEmpty()) {
        Text("এই ম্যাচ স্কোর করতে দুই দলের squad-এ অন্তত দুইজন ব্যাটার ও একজন বোলার থাকতে হবে।", color = muted)
    }
}

@Composable
private fun PlayerPicker(
    label: String,
    players: List<ScoringPlayer>,
    selectedId: String?,
    onSelected: (String) -> Unit,
) {
    var expanded by remember(label) { mutableStateOf(false) }
    val selectedName = players.firstOrNull { it.id == selectedId }?.name ?: "খেলোয়াড় বাছুন"
    Box {
        OutlinedButton(onClick = { expanded = true }, enabled = players.isNotEmpty(), modifier = Modifier.fillMaxWidth()) {
            Text("$label: $selectedName")
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            players.forEach { player ->
                DropdownMenuItem(
                    text = { Text(player.name) },
                    onClick = { onSelected(player.id); expanded = false },
                )
            }
        }
    }
}

@Composable
private fun ScoringBoard(context: ScoringContext) {
    val innings = context.innings ?: return
    val battingTeam = if (innings.battingTeamId == context.teamA.id) context.teamA else context.teamB
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(battingTeam.name, style = MaterialTheme.typography.titleMedium, color = forest)
            Text("${innings.runs}/${innings.wickets}", style = MaterialTheme.typography.headlineMedium, color = ink)
            Text("ওভার ${innings.oversFormatted}", color = muted)
        }
    }
}

private fun ScoringContext.opponentId(teamId: String): String =
    if (teamId == teamA.id) teamB.id else teamA.id
