package com.khelaghor.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.khelaghor.app.data.KhelaghorRepository
import com.khelaghor.app.data.MobileSessionTokens
import com.khelaghor.app.data.PlayerPassport
import com.khelaghor.app.data.PlayerPassportResult
import com.khelaghor.app.data.StoredMobileTokens
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
internal fun PlayerPassportScreen(
    api: KhelaghorRepository,
    tokens: StoredMobileTokens?,
    onSignIn: () -> Unit,
    onTokensRotated: (MobileSessionTokens) -> Unit,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var khelaghorId by remember { mutableStateOf("") }
    var passport by remember { mutableStateOf<PlayerPassport?>(null) }
    var mergedId by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var claimMethod by remember { mutableStateOf(PlayerClaimMethod.TEAM) }
    var claimPhone by remember { mutableStateOf("") }
    var teamJoinCode by remember { mutableStateOf("") }
    var organizerClaimCode by remember { mutableStateOf("") }
    var claimLoading by remember { mutableStateOf(false) }
    var claimError by remember { mutableStateOf<String?>(null) }
    var claimSuccess by remember { mutableStateOf(false) }

    BackHandler(onBack = onBack)

    fun lookup(id: String = khelaghorId) {
        scope.launch {
            loading = true
            error = null
            passport = null
            mergedId = null
            claimError = null
            claimSuccess = false
            val result = api.playerPassport(id)
            when (val data = result.data) {
                is PlayerPassportResult.Found -> passport = data.passport
                is PlayerPassportResult.Merged -> mergedId = data.canonicalKhelaghorId
                null -> error = result.error ?: "পাসপোর্ট খুঁজে পাওয়া যায়নি।"
            }
            loading = false
        }
    }

    fun claim(current: PlayerPassport) {
        val input = PlayerClaimInput(
            method = claimMethod,
            phone = claimPhone,
            teamJoinCode = teamJoinCode,
            claimCode = organizerClaimCode,
        )
        if (!isPlayerClaimValid(input, current.requiresPhoneVerification)) {
            claimError = "দাবি যাচাইয়ের জন্য প্রয়োজনীয় তথ্য দিন।"
            return
        }
        val currentTokens = tokens
        if (currentTokens == null) {
            onSignIn()
            return
        }

        scope.launch {
            claimLoading = true
            claimError = null
            val payload = JSONObject()
            if (current.requiresPhoneVerification) {
                payload.put("phone", claimPhone.trim())
            } else if (claimMethod == PlayerClaimMethod.CODE) {
                payload.put("claimCode", organizerClaimCode.trim())
            } else {
                payload.put("teamJoinCode", teamJoinCode.trim())
                payload.put("phone", claimPhone.trim())
            }
            val result = api.claimPlayerPassport(
                current.khelaghorId,
                payload,
                currentTokens,
                onTokensRotated,
            )
            val claimedPlayer = result.data
            if (claimedPlayer == null) {
                claimError = result.error ?: "প্রোফাইল দাবি করা যায়নি। আবার চেষ্টা করুন।"
            } else {
                passport = current.copy(isClaimed = true)
                claimSuccess = true
            }
            claimLoading = false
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
        passport?.let { current ->
            PlayerPassportDetails(
                passport = current,
                signedIn = tokens != null,
                claimMethod = claimMethod,
                onClaimMethod = { claimMethod = it },
                phone = claimPhone,
                onPhone = { claimPhone = it },
                teamJoinCode = teamJoinCode,
                onTeamJoinCode = { teamJoinCode = it },
                claimCode = organizerClaimCode,
                onClaimCode = { organizerClaimCode = it },
                claimLoading = claimLoading,
                claimError = claimError,
                claimSuccess = claimSuccess,
                onSignIn = onSignIn,
                onClaim = { claim(current) },
            )
        }
    }
}

@Composable
private fun PlayerPassportDetails(
    passport: PlayerPassport,
    signedIn: Boolean,
    claimMethod: PlayerClaimMethod,
    onClaimMethod: (PlayerClaimMethod) -> Unit,
    phone: String,
    onPhone: (String) -> Unit,
    teamJoinCode: String,
    onTeamJoinCode: (String) -> Unit,
    claimCode: String,
    onClaimCode: (String) -> Unit,
    claimLoading: Boolean,
    claimError: String?,
    claimSuccess: Boolean,
    onSignIn: () -> Unit,
    onClaim: () -> Unit,
) {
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
            if (claimSuccess) {
                Surface(color = softGreenSurface, shape = MaterialTheme.shapes.large) {
                    Row(
                        Modifier.fillMaxWidth().padding(16.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(Icons.Default.VerifiedUser, null, tint = green)
                        Text("প্লেয়ার পাসপোর্ট আপনার অ্যাকাউন্টের সঙ্গে যুক্ত হয়েছে।", color = forest)
                    }
                }
            } else if (!passport.isClaimed) {
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Column(
                        Modifier.fillMaxWidth().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text("এটি কি আপনার প্রোফাইল?", color = forest, style = MaterialTheme.typography.titleLarge)
                        Text(
                            if (passport.requiresPhoneVerification) {
                                "লগইন করে প্রোফাইলে থাকা নিবন্ধিত ফোন নম্বর যাচাই করুন।"
                            } else {
                                "লগইন করে দলের জয়েন কোড ও ফোন, অথবা আয়োজকের ক্লেইম কোড দিয়ে যাচাই করুন।"
                            },
                            color = muted,
                        )
                        if (!signedIn) {
                            Button(onClick = onSignIn, modifier = Modifier.fillMaxWidth()) {
                                Text("Google দিয়ে লগইন করুন")
                            }
                        } else if (passport.requiresPhoneVerification) {
                            OutlinedTextField(
                                value = phone,
                                onValueChange = onPhone,
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text("নিবন্ধিত ফোন নম্বর") },
                                singleLine = true,
                            )
                        } else {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(
                                    selected = claimMethod == PlayerClaimMethod.TEAM,
                                    onClick = { onClaimMethod(PlayerClaimMethod.TEAM) },
                                    label = { Text("দলের কোড ও ফোন") },
                                )
                                FilterChip(
                                    selected = claimMethod == PlayerClaimMethod.CODE,
                                    onClick = { onClaimMethod(PlayerClaimMethod.CODE) },
                                    label = { Text("আয়োজকের কোড") },
                                )
                            }
                            if (claimMethod == PlayerClaimMethod.TEAM) {
                                OutlinedTextField(
                                    value = teamJoinCode,
                                    onValueChange = onTeamJoinCode,
                                    modifier = Modifier.fillMaxWidth(),
                                    label = { Text("টিম জয়েন কোড") },
                                    singleLine = true,
                                )
                                OutlinedTextField(
                                    value = phone,
                                    onValueChange = onPhone,
                                    modifier = Modifier.fillMaxWidth(),
                                    label = { Text("নিবন্ধিত ফোন নম্বর") },
                                    singleLine = true,
                                )
                            } else {
                                OutlinedTextField(
                                    value = claimCode,
                                    onValueChange = onClaimCode,
                                    modifier = Modifier.fillMaxWidth(),
                                    label = { Text("আয়োজকের ক্লেইম কোড") },
                                    singleLine = true,
                                )
                            }
                        }
                        claimError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                        if (signedIn) {
                            Button(
                                onClick = onClaim,
                                enabled = !claimLoading,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                if (claimLoading) CircularProgressIndicator(
                                    Modifier.size(18.dp),
                                    color = Color.White,
                                    strokeWidth = 2.dp,
                                ) else Text("প্লেয়ার প্রোফাইল দাবি করুন")
                            }
                        }
                    }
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
