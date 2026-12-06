package com.khelaghor.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.khelaghor.app.data.KhelaghorRepository
import com.khelaghor.app.data.PlayerPassport
import com.khelaghor.app.data.PlayerPassportResult
import kotlinx.coroutines.launch

@Composable
internal fun PlayerPassportScreen(api: KhelaghorRepository, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    var khelaghorId by remember { mutableStateOf("") }
    var passport by remember { mutableStateOf<PlayerPassport?>(null) }
    var mergedId by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    BackHandler(onBack = onBack)

    fun lookup(id: String = khelaghorId) {
        scope.launch {
            loading = true
            error = null
            passport = null
            mergedId = null
            val result = api.playerPassport(id)
            when (val data = result.data) {
                is PlayerPassportResult.Found -> passport = data.passport
                is PlayerPassportResult.Merged -> mergedId = data.canonicalKhelaghorId
                null -> error = result.error ?: "পাসপোর্ট খুঁজে পাওয়া যায়নি।"
            }
            loading = false
        }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("প্লেয়ার পাসপোর্ট", style = MaterialTheme.typography.headlineSmall, color = forest)
        Text("Khelaghor ID দিয়ে পাবলিক খেলোয়াড়ের পরিসংখ্যান ও সাম্প্রতিক ম্যাচ দেখুন।", color = muted)
        OutlinedTextField(
            value = khelaghorId,
            onValueChange = {
                khelaghorId = it.trim().take(40)
                passport = null
                mergedId = null
                error = null
            },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Khelaghor ID") },
            singleLine = true,
        )
        Button(
            onClick = { lookup() },
            enabled = khelaghorId.isNotBlank() && !loading,
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (loading) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
            else Text("পাসপোর্ট খুঁজুন")
        }

        error?.let {
            Text(it, color = MaterialTheme.colorScheme.error)
        }
        mergedId?.let { canonicalId ->
            InfoPanel(
                "পাসপোর্ট একীভূত করা হয়েছে",
                "নতুন Khelaghor ID: $canonicalId",
                false,
                null,
            ) {}
            OutlinedButton(onClick = {
                khelaghorId = canonicalId
                lookup(canonicalId)
            }, modifier = Modifier.fillMaxWidth()) {
                Text("নতুন ID-এর পাসপোর্ট খুলুন")
            }
        }
        passport?.let { PlayerPassportDetails(it) }
    }
}

@Composable
private fun PlayerPassportDetails(passport: PlayerPassport) {
    val stats = passport.careerStats
    Surface(color = forest, shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(passport.name, color = Color.White, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(passport.khelaghorId, color = gold, style = MaterialTheme.typography.titleMedium)
            Text(
                listOfNotNull(passport.area, passport.upazila, passport.district).joinToString(" • ").ifBlank { "অবস্থান দেওয়া হয়নি" },
                color = softGreen,
            )
            Text("ভূমিকা: ${passport.playingRole}", color = Color.White)
            if (passport.isAvailableForHire) Text("নতুন দলের জন্য উপলভ্য", color = gold)
        }
    }
    Text("ক্যারিয়ার", style = MaterialTheme.typography.titleLarge, color = forest, fontWeight = FontWeight.Bold)
    Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            PassportStatRow("ম্যাচ", stats.matchesPlayed.toString(), "রান", stats.runs.toString())
            PassportStatRow("সর্বোচ্চ", "${stats.highScore}${if (stats.highScoreNotOut) "*" else ""}", "উইকেট", stats.wickets.toString())
            PassportStatRow("চার", stats.fours.toString(), "ছক্কা", stats.sixes.toString())
            PassportStatRow("ক্যাচ", stats.catches.toString(), "ম্যান অব দ্য ম্যাচ", stats.momCount.toString())
            stats.bestBowlingWickets?.let { wickets ->
                Text("সেরা বোলিং: $wickets/${stats.bestBowlingRuns ?: 0}", color = muted)
            }
        }
    }
    Text("সাম্প্রতিক ম্যাচ", style = MaterialTheme.typography.titleLarge, color = forest, fontWeight = FontWeight.Bold)
    if (passport.recentMatches.isEmpty()) {
        Text("এখনো কোনো ম্যাচের পারফরম্যান্স নেই।", color = muted)
    } else {
        passport.recentMatches.forEach { match ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(match.tournamentName, color = forest, fontWeight = FontWeight.Bold)
                    Text("${match.teamName} vs ${match.opponentName ?: "প্রতিপক্ষ"}", color = muted)
                    Text(
                        "রান ${match.runs} (${match.ballsFaced} বল) • উইকেট ${match.wickets}",
                        color = ink,
                    )
                    if (match.isMom) Text("ম্যান অব দ্য ম্যাচ", color = green, fontWeight = FontWeight.Bold)
                    formatDate(match.dateIso)?.let { Text(it, color = muted, style = MaterialTheme.typography.bodySmall) }
                }
            }
        }
    }
    if (passport.teams.isNotEmpty()) {
        Text("টুর্নামেন্ট ও দল", style = MaterialTheme.typography.titleLarge, color = forest, fontWeight = FontWeight.Bold)
        passport.teams.forEach { team ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(14.dp)) {
                    Text(team.teamName + if (team.isCaptain) " • অধিনায়ক" else "", color = ink, fontWeight = FontWeight.Bold)
                    Text(team.tournamentName, color = muted)
                    team.jerseyNo?.let { Text("জার্সি #$it", color = muted, style = MaterialTheme.typography.bodySmall) }
                }
            }
        }
    }
}

@Composable
private fun PassportStatRow(firstLabel: String, firstValue: String, secondLabel: String, secondValue: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("$firstLabel: $firstValue", color = ink)
        Text("$secondLabel: $secondValue", color = ink)
    }
}
