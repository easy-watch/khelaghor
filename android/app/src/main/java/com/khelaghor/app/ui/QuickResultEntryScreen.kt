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
import com.khelaghor.app.data.QuickResultContext
import com.khelaghor.app.data.StoredMobileTokens
import kotlinx.coroutines.launch
import org.json.JSONObject

private val resultTypes = listOf("BY_RUNS", "BY_WICKETS", "TIE", "SUPER_OVER", "WALKOVER", "ABANDONED")

@Composable
internal fun QuickResultEntryScreen(
    tournamentId: String,
    matchId: String,
    tokens: StoredMobileTokens,
    api: KhelaghorRepository,
    onTokensRotated: (MobileSessionTokens) -> Unit,
    onBack: () -> Unit,
    onSaved: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var match by remember { mutableStateOf<QuickResultContext?>(null) }
    var firstBattingId by remember { mutableStateOf<String?>(null) }
    var winnerTeamId by remember { mutableStateOf<String?>(null) }
    var resultType by remember { mutableStateOf("BY_RUNS") }
    var runs1 by remember { mutableStateOf("") }
    var wickets1 by remember { mutableStateOf("0") }
    var overs1 by remember { mutableStateOf("") }
    var runs2 by remember { mutableStateOf("") }
    var wickets2 by remember { mutableStateOf("0") }
    var overs2 by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(true) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var retry by remember { mutableIntStateOf(0) }
    BackHandler(onBack = onBack)

    suspend fun loadContext() {
        loading = true
        error = null
        var result = api.quickResultContext(tokens.accessToken, tournamentId, matchId)
        if (result.data == null && result.error?.startsWith("[401]") == true) {
            val rotated = api.mobileRefresh(tokens.refreshToken).data
            if (rotated != null) {
                onTokensRotated(rotated)
                result = api.quickResultContext(rotated.accessToken, tournamentId, matchId)
            }
        }
        match = result.data
        firstBattingId = result.data?.teamA?.id
        error = result.error
        loading = false
    }

    LaunchedEffect(tournamentId, matchId, tokens.accessToken, retry) { loadContext() }

    val current = match
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        OutlinedButton(onClick = onBack) { Text("←  ফিক্সচারে ফিরুন") }
        Text("দ্রুত ফলাফল", style = MaterialTheme.typography.headlineSmall, color = forest)
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
        if (error != null) InfoPanel("ম্যাচ লোড করা যায়নি", error.orEmpty(), false, error) { retry++ }
        if (current == null) return@Column

        Text("${current.roundName} • ম্যাচ ${current.matchNo}", color = muted)
        Text(
            "${current.teamA.name}  বনাম  ${current.teamB.name}",
            style = MaterialTheme.typography.titleLarge,
            color = ink,
        )
        if (current.isDownstreamLocked) {
            InfoPanel(
                "ফলাফল পরিবর্তন করা যাবে না",
                "এই ম্যাচের বিজয়ী পরবর্তী রাউন্ডের চলমান বা সম্পন্ন ম্যাচে যুক্ত হয়েছে।",
                false,
                null,
            ) {}
        }

        Text("প্রথমে ব্যাটিং", style = MaterialTheme.typography.titleSmall, color = ink)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(current.teamA, current.teamB).forEach { team ->
                FilterChip(
                    selected = firstBattingId == team.id,
                    onClick = { firstBattingId = team.id },
                    label = { Text(team.name) },
                )
            }
        }

        Text("১ম ইনিংস", style = MaterialTheme.typography.titleMedium, color = forest)
        ScoreInputs(runs1, { runs1 = it }, wickets1, { wickets1 = it }, overs1, { overs1 = it }, current.rules.oversPerInnings)
        Text("২য় ইনিংস", style = MaterialTheme.typography.titleMedium, color = forest)
        ScoreInputs(runs2, { runs2 = it }, wickets2, { wickets2 = it }, overs2, { overs2 = it }, current.rules.oversPerInnings)

        Text("ফলাফলের ধরন", style = MaterialTheme.typography.titleSmall, color = ink)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            resultTypes.chunked(3).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    row.forEach { type ->
                        FilterChip(
                            selected = resultType == type,
                            onClick = { resultType = type },
                            label = { Text(resultTypeLabel(type)) },
                        )
                    }
                }
            }
        }

        if (resultType in setOf("WALKOVER", "SUPER_OVER") ||
            (resultType == "ABANDONED" && current.tournamentFormat == "KNOCKOUT") ||
            (resultType == "TIE" && current.tournamentFormat == "KNOCKOUT")
        ) {
            Text("বিজয়ী দল", style = MaterialTheme.typography.titleSmall, color = ink)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(current.teamA, current.teamB).forEach { team ->
                    FilterChip(
                        selected = winnerTeamId == team.id,
                        onClick = { winnerTeamId = team.id },
                        label = { Text(team.name) },
                    )
                }
            }
        }

        if (error != null && !loading) Text(error.orEmpty(), color = MaterialTheme.colorScheme.error)
        Button(
            enabled = !saving && !loading && !current.isDownstreamLocked &&
                firstBattingId != null && resultInputsValid(
                    resultType,
                    runs1.toIntOrNull(),
                    runs2.toIntOrNull(),
                    wickets2.toIntOrNull(),
                    winnerTeamId,
                    current,
                    firstBattingId,
                ),
            onClick = {
                scope.launch {
                    saving = true
                    error = null
                    val battingFirst = if (firstBattingId == current.teamA.id) current.teamA else current.teamB
                    val battingSecond = if (battingFirst.id == current.teamA.id) current.teamB else current.teamA
                    val scoreA = runs1.toIntOrNull() ?: 0
                    val scoreB = runs2.toIntOrNull() ?: 0
                    val winner = when (resultType) {
                        "BY_RUNS" -> battingFirst.id
                        "BY_WICKETS" -> battingSecond.id
                        "TIE" -> winnerTeamId
                        "SUPER_OVER", "WALKOVER" -> winnerTeamId
                        "ABANDONED" -> winnerTeamId
                        else -> null
                    }
                    val payload = JSONObject()
                        .put("firstBattingTeamId", battingFirst.id)
                        .put("innings1", inningsPayload(
                            battingFirst.id,
                            battingSecond.id,
                            scoreA,
                            wickets1.toIntOrNull() ?: 0,
                            overs1,
                            current.rules.oversPerInnings,
                            current.rules.ballsPerOver,
                        ))
                        .put("innings2", inningsPayload(
                            battingSecond.id,
                            battingFirst.id,
                            scoreB,
                            wickets2.toIntOrNull() ?: 0,
                            overs2,
                            current.rules.oversPerInnings,
                            current.rules.ballsPerOver,
                        ))
                        .put("winnerTeamId", winner ?: JSONObject.NULL)
                        .put("resultType", resultType)
                        .put("marginRuns", if (resultType == "BY_RUNS") (scoreA - scoreB).coerceAtLeast(0) else JSONObject.NULL)
                        .put("marginWickets", if (resultType == "BY_WICKETS") (current.rules.playersPerTeam - (wickets2.toIntOrNull() ?: 0)).coerceAtLeast(0) else JSONObject.NULL)
                        .put("tieBreakerType", if (resultType == "SUPER_OVER") "SUPER_OVER" else JSONObject.NULL)
                        .put("expectedOgVersion", current.ogVersion)
                        .put("confirmOverwriteLive", false)
                    var result = api.saveQuickResult(tokens.accessToken, tournamentId, matchId, payload)
                    if (result.data == null && result.error?.startsWith("[401]") == true) {
                        val rotated = api.mobileRefresh(tokens.refreshToken).data
                        if (rotated != null) {
                            onTokensRotated(rotated)
                            result = api.saveQuickResult(rotated.accessToken, tournamentId, matchId, payload)
                        }
                    }
                    if (result.data == null) error = result.error ?: "ফলাফল সংরক্ষণ করা যায়নি।"
                    else onSaved()
                    saving = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (saving) "সংরক্ষণ হচ্ছে…" else "ফলাফল সংরক্ষণ করুন") }
        Text(
            "এখানে quick result দেওয়া যাবে। লাইভ বল-বাই-বল স্কোরিং আলাদা scorer flow।",
            style = MaterialTheme.typography.bodySmall,
            color = muted,
        )
    }
}

@Composable
private fun ScoreInputs(
    runs: String,
    onRuns: (String) -> Unit,
    wickets: String,
    onWickets: (String) -> Unit,
    overs: String,
    onOvers: (String) -> Unit,
    allottedOvers: Int,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            value = runs,
            onValueChange = { onRuns(it.filter(Char::isDigit).take(3)) },
            modifier = Modifier.weight(1f),
            label = { Text("রান") },
            singleLine = true,
        )
        OutlinedTextField(
            value = wickets,
            onValueChange = { onWickets(it.filter(Char::isDigit).take(2)) },
            modifier = Modifier.weight(1f),
            label = { Text("উইকেট") },
            singleLine = true,
        )
        OutlinedTextField(
            value = overs,
            onValueChange = { onOvers(it.filter { char -> char.isDigit() || char == '.' }.take(5)) },
            modifier = Modifier.weight(1f),
            label = { Text("ওভার/$allottedOvers") },
            singleLine = true,
        )
    }
}

private fun inningsPayload(
    battingTeamId: String,
    bowlingTeamId: String,
    runs: Int,
    wickets: Int,
    overs: String,
    allottedOvers: Int,
    ballsPerOver: Int,
) = JSONObject()
    .put("battingTeamId", battingTeamId)
    .put("bowlingTeamId", bowlingTeamId)
    .put("runs", runs)
    .put("wickets", wickets)
    .put("overs", overs.ifBlank { "0.0" })
    .put("allottedOvers", allottedOvers)
    .put("allottedBalls", allottedOvers * ballsPerOver)

private fun resultTypeLabel(type: String) = when (type) {
    "BY_RUNS" -> "রানে জয়"
    "BY_WICKETS" -> "উইকেটে জয়"
    "TIE" -> "টাই"
    "SUPER_OVER" -> "সুপার ওভার"
    "WALKOVER" -> "ওয়াকওভার"
    "ABANDONED" -> "পরিত্যক্ত"
    else -> type
}
