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
import com.khelaghor.app.data.OrganizerTournament
import com.khelaghor.app.data.StoredMobileTokens
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

private val organizerFormats = listOf("KNOCKOUT", "GROUP_KNOCKOUT", "SINGLE_LEAGUE")

@Composable
internal fun OrganizerScreen(
    tokens: StoredMobileTokens?,
    onTokensRotated: (MobileSessionTokens) -> Unit,
    onSignIn: () -> Unit,
) {
    val api = remember { KhelaghorRepository() }
    val scope = rememberCoroutineScope()
    var tournaments by remember { mutableStateOf(emptyList<OrganizerTournament>()) }
    var name by remember { mutableStateOf("") }
    var venue by remember { mutableStateOf("") }
    var district by remember { mutableStateOf("") }
    var upazila by remember { mutableStateOf("") }
    var format by remember { mutableStateOf(organizerFormats.first()) }
    var loading by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var retry by remember { mutableIntStateOf(0) }
    var selectedTournament by remember { mutableStateOf<OrganizerTournament?>(null) }

    BackHandler(enabled = selectedTournament != null) { selectedTournament = null }

    fun loadOrganizerTournaments() {
        val current = tokens ?: return
        scope.launch {
            loading = true
            error = null
            var result = api.organizerTournaments(current.accessToken)
            if (result.data == null && result.error?.startsWith("[401]") == true) {
                val refreshed = api.mobileRefresh(current.refreshToken).data
                if (refreshed != null) {
                    onTokensRotated(refreshed)
                    result = api.organizerTournaments(refreshed.accessToken)
                }
            }
            tournaments = result.data.orEmpty()
            error = result.error
            loading = false
        }
    }

    LaunchedEffect(tokens?.accessToken, retry) { loadOrganizerTournaments() }

    if (selectedTournament != null && tokens != null) {
        TournamentManagementScreen(
            tournament = selectedTournament!!,
            tokens = tokens,
            api = api,
            onTokensRotated = onTokensRotated,
            onBack = { selectedTournament = null; retry++ },
        )
        return
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Surface(color = forest, shape = MaterialTheme.shapes.extraLarge) {
            Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Text("আয়োজক", color = androidx.compose.ui.graphics.Color.White, style = MaterialTheme.typography.headlineSmall)
                Text(
                    "এখান থেকেই টুর্নামেন্ট তৈরি ও পরিচালনা করুন—ওয়েবসাইট খোলার প্রয়োজন নেই।",
                    color = softGreen,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }

        if (tokens == null) {
            InfoPanel("আয়োজক হিসেবে লগইন করুন", "টুর্নামেন্ট পরিচালনা করতে Google অ্যাকাউন্ট প্রয়োজন।", false, null) {}
            Button(onClick = onSignIn, modifier = Modifier.fillMaxWidth()) { Text("Google দিয়ে লগইন") }
            return@Column
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
            SectionTitle("আমার টুর্নামেন্ট", "${tournaments.size}টি")
            IconButton(onClick = { retry++ }, enabled = !loading) { Text("↻") }
        }
        if (loading && tournaments.isEmpty()) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
        if (error != null && tournaments.isEmpty()) {
            InfoPanel("তথ্য আনা যায়নি", error ?: "আবার চেষ্টা করুন।", false, error) { retry++ }
        } else if (!loading && tournaments.isEmpty()) {
            InfoPanel("এখনো কোনো টুর্নামেন্ট নেই", "আপনাকে OWNER হিসেবে যুক্ত করা হলে এখানে দেখা যাবে।", false, null) { retry++ }
        } else {
            tournaments.forEach { tournament ->
                Card(colors = CardDefaults.cardColors(containerColor = androidx.compose.ui.graphics.Color.White)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(tournament.name, style = MaterialTheme.typography.titleMedium, color = ink)
                        Text(
                            "${formatName(tournament.format)} • ${tournament.teamCount} দল • ${tournament.matchCount} ম্যাচ",
                            style = MaterialTheme.typography.bodySmall,
                            color = muted,
                        )
                        OutlinedButton(
                            onClick = { selectedTournament = tournament },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("দল ও ফিক্সচার পরিচালনা")
                        }
                        Row(Modifier.fillMaxWidth(), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                            Text("পাবলিক রেজিস্ট্রেশন", Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                            Switch(
                                checked = tournament.publicRegistrationOpen,
                                enabled = !saving,
                                onCheckedChange = { open ->
                                    scope.launch {
                                        saving = true
                                        var result = api.updateOrganizerTournament(
                                            tokens.accessToken,
                                            tournament.id,
                                            JSONObject().put("publicRegistrationOpen", open),
                                        )
                                        if (result.data == null && result.error?.startsWith("[401]") == true) {
                                            val refreshed = api.mobileRefresh(tokens.refreshToken).data
                                            if (refreshed != null) {
                                                onTokensRotated(refreshed)
                                                result = api.updateOrganizerTournament(
                                                    refreshed.accessToken,
                                                    tournament.id,
                                                    JSONObject().put("publicRegistrationOpen", open),
                                                )
                                            }
                                        }
                                        if (result.data == null) {
                                            error = result.error ?: "টুর্নামেন্ট আপডেট করা যায়নি।"
                                        } else {
                                            tournaments = tournaments.map {
                                                if (it.id == tournament.id) it.copy(publicRegistrationOpen = open) else it
                                            }
                                            error = null
                                            message = "টুর্নামেন্ট আপডেট হয়েছে।"
                                        }
                                        saving = false
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }

        HorizontalDivider()
        SectionTitle("নতুন টুর্নামেন্ট")
        OutlinedTextField(name, { name = it; message = null }, Modifier.fillMaxWidth(), label = { Text("টুর্নামেন্টের নাম") }, singleLine = true)
        OutlinedTextField(venue, { venue = it }, Modifier.fillMaxWidth(), label = { Text("মাঠ / ভেন্যু") }, singleLine = true)
        OutlinedTextField(district, { district = it }, Modifier.fillMaxWidth(), label = { Text("জেলা") }, singleLine = true)
        OutlinedTextField(upazila, { upazila = it }, Modifier.fillMaxWidth(), label = { Text("উপজেলা") }, singleLine = true)
        Text("ফরম্যাট", style = MaterialTheme.typography.titleSmall)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            organizerFormats.forEach { item ->
                FilterChip(
                    selected = format == item,
                    onClick = { format = item },
                    label = { Text(formatName(item)) },
                )
            }
        }
        if (error != null) Text(error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        if (message != null) Text(message.orEmpty(), color = green, style = MaterialTheme.typography.bodySmall)
        Button(
            onClick = {
                scope.launch {
                    saving = true
                    error = null
                    message = null
                    val payload = JSONObject()
                        .put("name", name.trim())
                        .put("venue", venue.trim().ifBlank { JSONObject.NULL })
                        .put("district", district.trim().ifBlank { JSONObject.NULL })
                        .put("upazila", upazila.trim().ifBlank { JSONObject.NULL })
                        .put("pitchType", "SHORT_PITCH")
                        .put("format", format)
                        .put("status", "ONGOING")
                        .put("publicRegistrationOpen", false)
                        .put("rules", defaultTournamentRules())
                        .put("customSlug", JSONObject.NULL)
                    var result = api.createOrganizerTournament(tokens.accessToken, payload)
                    if (result.data == null && result.error?.startsWith("[401]") == true) {
                        val refreshed = api.mobileRefresh(tokens.refreshToken).data
                        if (refreshed != null) {
                            onTokensRotated(refreshed)
                            result = api.createOrganizerTournament(refreshed.accessToken, payload)
                        }
                    }
                    if (result.data == null) {
                        error = if (result.error?.contains("TOURNAMENT_CREATION_FORBIDDEN") == true) {
                            "টুর্নামেন্ট তৈরির অনুমতি এখনো অনুমোদিত হয়নি।"
                        } else result.error ?: "টুর্নামেন্ট তৈরি করা যায়নি।"
                    } else {
                        name = ""
                        venue = ""
                        district = ""
                        upazila = ""
                        message = "টুর্নামেন্ট তৈরি হয়েছে।"
                        retry++
                    }
                    saving = false
                }
            },
            enabled = !saving && name.trim().length >= 3,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) {
            if (saving) CircularProgressIndicator(Modifier.size(18.dp), color = androidx.compose.ui.graphics.Color.White, strokeWidth = 2.dp)
            else Text("টুর্নামেন্ট তৈরি করুন")
        }
    }
}

private fun defaultTournamentRules() = JSONObject()
    .put("schemaVersion", 1)
    .put("playersPerTeam", 9)
    .put("oversPerInnings", 8)
    .put("ballsPerOver", 6)
    .put("maxOversPerBowler", 2)
    .put("lastManStands", true)
    .put("wideRuns", 1)
    .put("wideRebowl", true)
    .put("noBallRuns", 1)
    .put("noBallRebowl", true)
    .put("pointsWin", 2)
    .put("pointsTie", 1)
    .put("pointsAbandoned", 1)
    .put("pointsLoss", 0)
    .put("tiebreakOrder", JSONArray(listOf("POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY")))
