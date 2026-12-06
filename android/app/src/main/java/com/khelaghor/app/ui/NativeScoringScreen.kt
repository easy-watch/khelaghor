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
                                    .put("strikerId", strikerId)
                                    .put("nonStrikerId", nonStrikerId)
                                    .put("bowlerId", bowlerId),
                            )
                        submitEvents(events)
                    },
                )
            } else {
                ScoringBoard(current)
                val innings = current.innings
                if (innings.isCompleted) {
                    Text("এই ইনিংস শেষ হয়েছে। পরের ইনিংস শুরু করার ধাপ পরবর্তী আপডেটে আসবে।", color = muted)
                } else if (innings.needsBatterIn || innings.needsBowlerChange) {
                    Text("নতুন ব্যাটার বা বোলার নির্বাচন প্রয়োজন। এই নির্বাচন native scorer-এ পরবর্তী ধাপে যোগ হবে।", color = muted)
                } else {
                    SectionTitle("বল যোগ করুন")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(0, 1, 2, 3, 4, 6).forEach { runs ->
                            Button(
                                enabled = !saving && !loading,
                                onClick = {
                                    val sequenceNo = current.lastSequenceNo + 1
                                    val isBoundary = runs == 4 || runs == 6
                                    val event = JSONObject()
                                        .put("clientUuid", UUID.randomUUID().toString())
                                        .put("eventKind", "BALL")
                                        .put("sequenceNo", sequenceNo)
                                        .put("scorerEpoch", current.scorerEpoch)
                                        .put("inningsNo", innings.inningsNo)
                                        .put("overNo", innings.currentOverNo)
                                        .put("ballInOver", innings.currentBallInOver + 1)
                                        .put("strikerId", innings.strikerId)
                                        .put("nonStrikerId", innings.nonStrikerId)
                                        .put("bowlerId", innings.bowlerId)
                                        .put("runsOffBat", runs)
                                        .put("runsRan", if (isBoundary) 0 else runs)
                                        .put("extraType", "NONE")
                                        .put("extraRuns", 0)
                                        .put("isLegalDelivery", true)
                                        .put("isWicket", false)
                                        .put("isBoundary", isBoundary)
                                    submitEvents(JSONArray().put(event))
                                },
                            ) { Text(runs.toString()) }
                        }
                    }
                    Text("এখানে এখন সাধারণ ০–৬ রানের বল অনলাইনে সংরক্ষণ হয়।", color = muted, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        if (saving) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
    }
}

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
