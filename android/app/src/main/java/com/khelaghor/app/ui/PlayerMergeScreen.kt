package com.khelaghor.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.khelaghor.app.data.KhelaghorRepository
import com.khelaghor.app.data.MergePlayerCandidate
import com.khelaghor.app.data.MobileSessionTokens
import com.khelaghor.app.data.PlayerMergeResult
import com.khelaghor.app.data.StoredMobileTokens
import kotlinx.coroutines.launch

@Composable
internal fun PlayerMergeScreen(
    tournamentId: String,
    tournamentName: String,
    tokens: StoredMobileTokens,
    api: KhelaghorRepository,
    onTokensRotated: (MobileSessionTokens) -> Unit,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var searchTarget by remember { mutableStateOf("PRIMARY") }
    var query by remember { mutableStateOf("") }
    var results by remember { mutableStateOf(emptyList<MergePlayerCandidate>()) }
    var primary by remember { mutableStateOf<MergePlayerCandidate?>(null) }
    var duplicate by remember { mutableStateOf<MergePlayerCandidate?>(null) }
    var mergeResult by remember { mutableStateOf<PlayerMergeResult?>(null) }
    var loading by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var confirmMerge by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    BackHandler(onBack = onBack)

    suspend fun <T> authorized(action: suspend (String) -> com.khelaghor.app.data.ApiResult<T>): com.khelaghor.app.data.ApiResult<T> {
        var result = action(tokens.accessToken)
        if (result.data == null && result.error?.startsWith("[401]") == true) {
            val rotated = api.mobileRefresh(tokens.refreshToken).data
            if (rotated != null) {
                onTokensRotated(rotated)
                result = action(rotated.accessToken)
            }
        }
        return result
    }

    fun search() {
        scope.launch {
            loading = true
            error = null
            val response = authorized {
                api.searchPlayersForMerge(it, tournamentId, query)
            }
            results = response.data.orEmpty()
            error = response.error
            loading = false
        }
    }

    if (confirmMerge && primary != null && duplicate != null) {
        AlertDialog(
            onDismissRequest = { confirmMerge = false },
            title = { Text("খেলোয়াড় মার্জ করবেন?") },
            text = {
                Text(
                    "${duplicate?.name} (${duplicate?.khelaghorId})-কে ${primary?.name} (${primary?.khelaghorId})-এর সঙ্গে স্থায়ীভাবে মার্জ করা হবে। এই কাজ ফিরিয়ে নেওয়া যাবে না।",
                )
            },
            confirmButton = {
                TextButton(
                    enabled = !saving,
                    onClick = {
                        val keep = primary ?: return@TextButton
                        val merge = duplicate ?: return@TextButton
                        confirmMerge = false
                        scope.launch {
                            saving = true
                            error = null
                            val response = authorized {
                                api.mergePlayers(it, tournamentId, keep.id, merge.id)
                            }
                            mergeResult = response.data
                            error = response.error
                            saving = false
                        }
                    },
                ) { Text(if (saving) "মার্জ হচ্ছে…" else "মার্জ নিশ্চিত করুন") }
            },
            dismissButton = {
                TextButton(onClick = { confirmMerge = false }, enabled = !saving) { Text("ফিরে যান") }
            },
        )
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        OutlinedButton(onClick = onBack) { Text("←  $tournamentName-এ ফিরুন") }
        Text("ডুপ্লিকেট খেলোয়াড় মার্জ", style = MaterialTheme.typography.headlineSmall, color = forest)
        Text(
            "একই খেলোয়াড়ের দুটি রেকর্ড বেছে নিন। পরিসংখ্যান ও সংযুক্তি সার্ভারে যাচাই করে একত্র করা হবে।",
            style = MaterialTheme.typography.bodySmall,
            color = muted,
        )

        if (mergeResult != null) {
            MergeSuccessCard(mergeResult!!)
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = searchTarget == "PRIMARY",
                    onClick = { searchTarget = "PRIMARY"; results = emptyList() },
                    label = { Text("যেটি রাখবেন") },
                )
                FilterChip(
                    selected = searchTarget == "DUPLICATE",
                    onClick = { searchTarget = "DUPLICATE"; results = emptyList() },
                    label = { Text("ডুপ্লিকেট") },
                )
            }
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("নাম বা Khelaghor ID") },
                singleLine = true,
                trailingIcon = {
                    IconButton(
                        enabled = query.trim().length >= 2 && !loading,
                        onClick = ::search,
                    ) { Icon(Icons.Default.Search, contentDescription = "খেলোয়াড় খুঁজুন") }
                },
            )
            Button(
                enabled = query.trim().length >= 2 && !loading,
                onClick = ::search,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Icon(Icons.Default.Search, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text(if (loading) "খোঁজা হচ্ছে…" else "খেলোয়াড় খুঁজুন")
            }

            if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
            error?.let { InfoPanel("কাজটি সম্পন্ন করা যায়নি", it, false, it) { search() } }
            if (!loading && results.isEmpty() && query.trim().length >= 2 && error == null) {
                Text("কোনো উপযুক্ত খেলোয়াড় পাওয়া যায়নি।", color = muted)
            }
            results.forEach { candidate ->
                val alreadySelected = candidate.id == primary?.id || candidate.id == duplicate?.id
                MergeCandidateCard(
                    candidate = candidate,
                    selected = alreadySelected,
                    onSelect = {
                        if (searchTarget == "PRIMARY") primary = candidate else duplicate = candidate
                        results = emptyList()
                        query = ""
                    },
                )
            }

            Text("মার্জের রেকর্ড", style = MaterialTheme.typography.titleMedium, color = forest)
            MergePlayerCard("যেটি থাকবে", primary)
            MergePlayerCard("যেটি মার্জ হবে", duplicate)
            if (primary != null && duplicate != null && primary?.id == duplicate?.id) {
                Text("দুটি আলাদা খেলোয়াড় বেছে নিন।", color = liveRedInk)
            }
            Button(
                enabled = !saving && primary != null && duplicate != null &&
                    primary?.id != duplicate?.id,
                onClick = { confirmMerge = true },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(if (saving) "মার্জ হচ্ছে…" else "দুটি রেকর্ড মার্জ করুন")
            }
        }
    }
}

@Composable
private fun MergeCandidateCard(
    candidate: MergePlayerCandidate,
    selected: Boolean,
    onSelect: () -> Unit,
) {
    Card(
        onClick = onSelect,
        colors = CardDefaults.cardColors(containerColor = if (selected) softGreenSurface else Color.White),
    ) {
        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(candidate.name, style = MaterialTheme.typography.titleSmall, color = ink)
                    Text("${candidate.khelaghorId} • ${formatPlayerRole(candidate.playingRole)}", color = muted)
                }
                Text(if (selected) "নির্বাচিত" else "নির্বাচন", color = green)
            }
            candidate.area?.let { Text("এলাকা: $it", style = MaterialTheme.typography.bodySmall, color = muted) }
            Text(
                "${candidate.teams.size} দল • ${candidate.matchesCount} ম্যাচ • ${candidate.totalRuns} রান • ${candidate.totalWickets} উইকেট • ${candidate.momCount} MOM",
                style = MaterialTheme.typography.bodySmall,
                color = muted,
            )
            candidate.teams.take(3).forEach { team ->
                Text(
                    "${team.teamName} • ${team.tournamentName}" +
                        if (team.isCaptain) " • অধিনায়ক" else "",
                    style = MaterialTheme.typography.labelSmall,
                    color = muted,
                )
            }
        }
    }
}

@Composable
private fun MergePlayerCard(label: String, player: MergePlayerCandidate?) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Row(
            Modifier.fillMaxWidth().padding(14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(label, style = MaterialTheme.typography.labelMedium, color = muted)
                Text(
                    player?.let { "${it.name} • ${it.khelaghorId}" } ?: "এখনো নির্বাচন করা হয়নি",
                    style = MaterialTheme.typography.bodyMedium,
                    color = ink,
                )
                player?.let {
                    Text(
                        "${formatPlayerRole(it.playingRole)} • ${it.matchesCount} ম্যাচ • ${it.totalRuns} রান • ${it.totalWickets} উইকেট",
                        style = MaterialTheme.typography.bodySmall,
                        color = muted,
                    )
                }
            }
        }
    }
}

@Composable
private fun MergeSuccessCard(result: PlayerMergeResult) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Column(
            Modifier.fillMaxWidth().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalAlignment = Alignment.Start,
        ) {
            Text("মার্জ সম্পন্ন", style = MaterialTheme.typography.titleLarge, color = green)
            Text("${result.mergedName} এখন ${result.primaryName}-এর রেকর্ডে যুক্ত।", color = ink)
            Text(
                "দল ${result.stats.reassignedSquads} • একাদশ ${result.stats.reassignedLineups} • পরিসংখ্যান ${result.stats.reassignedStats} • MOM ${result.stats.updatedMomMatches}",
                style = MaterialTheme.typography.bodySmall,
                color = muted,
            )
            val dropped =
                result.stats.droppedSquadConflicts +
                    result.stats.droppedLineupConflicts +
                    result.stats.droppedStatConflicts
            if (dropped > 0) {
                Text(
                    "একই দলের/ম্যাচের দ্বন্দ্বে ${dropped}টি ডুপ্লিকেট রেকর্ড রাখা হয়নি; মূল রেকর্ড অক্ষত আছে।",
                    style = MaterialTheme.typography.bodySmall,
                    color = muted,
                )
            }
        }
    }
}
