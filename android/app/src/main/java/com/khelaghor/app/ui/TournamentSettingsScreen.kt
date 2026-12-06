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
import org.json.JSONObject

@Composable
internal fun TournamentSettingsScreen(
    tournament: OrganizerTournament,
    tokens: StoredMobileTokens,
    api: KhelaghorRepository,
    onTokensRotated: (MobileSessionTokens) -> Unit,
    onUpdated: (OrganizerTournament) -> Unit,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var name by remember(tournament.id) { mutableStateOf(tournament.name) }
    var venue by remember(tournament.id) { mutableStateOf(tournament.groundName.orEmpty()) }
    var district by remember(tournament.id) { mutableStateOf(tournament.district.orEmpty()) }
    var upazila by remember(tournament.id) { mutableStateOf(tournament.upazila.orEmpty()) }
    var startDate by remember(tournament.id) {
        mutableStateOf(tournament.startDate?.substringBefore("T").orEmpty())
    }
    var currentTournament by remember(tournament.id) { mutableStateOf(tournament) }
    var loading by remember { mutableStateOf(false) }
    var pendingStatus by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf<String?>(null) }

    BackHandler(onBack = onBack)

    suspend fun update(payload: JSONObject, successMessage: String) {
        loading = true
        error = null
        message = null
        var result = api.updateOrganizerTournament(tokens.accessToken, tournament.id, payload)
        if (result.data == null && result.error?.startsWith("[401]") == true) {
            val rotated = api.mobileRefresh(tokens.refreshToken).data
            if (rotated != null) {
                onTokensRotated(rotated)
                result = api.updateOrganizerTournament(rotated.accessToken, tournament.id, payload)
            }
        }
        val updated = result.data
        if (updated == null) {
            error = result.error ?: "টুর্নামেন্ট আপডেট করা যায়নি।"
        } else {
            currentTournament = currentTournament.copy(
                name = updated.name,
                status = updated.status,
                district = updated.district,
                upazila = updated.upazila,
                groundName = updated.groundName,
                startDate = updated.startDate,
                publicRegistrationOpen = updated.publicRegistrationOpen,
            )
            onUpdated(currentTournament)
            message = successMessage
        }
        loading = false
    }

    if (pendingStatus != null) {
        val nextStatus = pendingStatus
        AlertDialog(
            onDismissRequest = { if (!loading) pendingStatus = null },
            title = { Text(if (nextStatus == "ARCHIVED") "টুর্নামেন্ট আর্কাইভ করবেন?" else "টুর্নামেন্ট সম্পন্ন করবেন?") },
            text = {
                Text(
                    if (nextStatus == "ARCHIVED") {
                        "টুর্নামেন্টটি আর্কাইভ হবে। ওয়েবসাইটের status transition ও server guard প্রয়োগ হবে।"
                    } else {
                        "টুর্নামেন্টটি সম্পন্ন হিসেবে চিহ্নিত হবে। প্রয়োজন হলে পরে ওয়েবসাইটের status transition অনুযায়ী ফিরিয়ে আনা যাবে।"
                    },
                )
            },
            confirmButton = {
                TextButton(
                    enabled = !loading,
                    onClick = {
                        val status = nextStatus ?: return@TextButton
                        pendingStatus = null
                        scope.launch { update(JSONObject().put("status", status), "টুর্নামেন্টের স্ট্যাটাস আপডেট হয়েছে।") }
                    },
                ) { Text("নিশ্চিত করুন") }
            },
            dismissButton = {
                TextButton(enabled = !loading, onClick = { pendingStatus = null }) { Text("বাতিল") }
            },
        )
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        OutlinedButton(onClick = onBack) { Text("←  টুর্নামেন্ট পরিচালনায় ফিরুন") }
        Text("টুর্নামেন্ট সেটিংস", style = MaterialTheme.typography.headlineSmall, color = forest)
        Text("${currentTournament.name} • ${formatTournamentStatus(currentTournament.status)}", color = muted)

        Card(colors = CardDefaults.cardColors(containerColor = androidx.compose.ui.graphics.Color.White)) {
            Column(
                Modifier.fillMaxWidth().padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("প্রকাশনা ও নিবন্ধন", style = MaterialTheme.typography.titleMedium, color = forest)
                if (currentTournament.status in listOf("DRAFT", "REGISTRATION_OPEN", "ARCHIVED")) {
                    Button(
                        enabled = !loading,
                        onClick = {
                            scope.launch {
                                update(JSONObject().put("status", "ONGOING"), "টুর্নামেন্ট প্রকাশ করা হয়েছে।")
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("টুর্নামেন্ট প্রকাশ করুন") }
                }
                OutlinedButton(
                    enabled = !loading,
                    onClick = {
                        scope.launch {
                            update(
                                JSONObject().put("publicRegistrationOpen", !currentTournament.publicRegistrationOpen),
                                if (currentTournament.publicRegistrationOpen) "পাবলিক নিবন্ধন বন্ধ হয়েছে।"
                                else "পাবলিক নিবন্ধন চালু হয়েছে।",
                            )
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(if (currentTournament.publicRegistrationOpen) "পাবলিক নিবন্ধন বন্ধ করুন" else "পাবলিক নিবন্ধন চালু করুন")
                }
                if (currentTournament.status == "ONGOING") {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            enabled = !loading,
                            onClick = { pendingStatus = "COMPLETED" },
                            modifier = Modifier.weight(1f),
                        ) { Text("সম্পন্ন") }
                        OutlinedButton(
                            enabled = !loading,
                            onClick = { pendingStatus = "ARCHIVED" },
                            modifier = Modifier.weight(1f),
                        ) { Text("আর্কাইভ") }
                    }
                }
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = androidx.compose.ui.graphics.Color.White)) {
            Column(
                Modifier.fillMaxWidth().padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("মৌলিক তথ্য", style = MaterialTheme.typography.titleMedium, color = forest)
                OutlinedTextField(name, { name = it }, Modifier.fillMaxWidth(), label = { Text("টুর্নামেন্টের নাম") }, singleLine = true)
                OutlinedTextField(venue, { venue = it }, Modifier.fillMaxWidth(), label = { Text("মাঠ / ভেন্যু") }, singleLine = true)
                OutlinedTextField(district, { district = it }, Modifier.fillMaxWidth(), label = { Text("জেলা") }, singleLine = true)
                OutlinedTextField(upazila, { upazila = it }, Modifier.fillMaxWidth(), label = { Text("উপজেলা") }, singleLine = true)
                OutlinedTextField(
                    startDate,
                    { startDate = it },
                    Modifier.fillMaxWidth(),
                    label = { Text("শুরুর তারিখ (YYYY-MM-DD)") },
                    singleLine = true,
                    isError = !isValidTournamentDateInput(startDate),
                    supportingText = {
                        if (!isValidTournamentDateInput(startDate)) Text("সঠিক YYYY-MM-DD তারিখ লিখুন, যেমন 2026-12-31")
                    },
                )
                Button(
                    enabled = !loading && name.trim().length >= 3 && isValidTournamentDateInput(startDate),
                    onClick = {
                        scope.launch {
                            update(
                                JSONObject()
                                    .put("name", name.trim())
                                    .put("venue", venue.trim().ifBlank { JSONObject.NULL })
                                    .put("district", district.trim().ifBlank { JSONObject.NULL })
                                    .put("upazila", upazila.trim().ifBlank { JSONObject.NULL })
                                    .put("startDate", startDate.trim().ifBlank { JSONObject.NULL }),
                                "টুর্নামেন্টের তথ্য সংরক্ষিত হয়েছে।",
                            )
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(if (loading) "সংরক্ষণ হচ্ছে…" else "তথ্য সংরক্ষণ")
                }
            }
        }

        error?.let { InfoPanel("আপডেট করা যায়নি", it, false, it) {} }
        message?.let { Text(it, color = green, style = MaterialTheme.typography.bodyMedium) }
    }
}

private fun formatTournamentStatus(status: String): String = when (status) {
    "DRAFT" -> "খসড়া"
    "REGISTRATION_OPEN" -> "নিবন্ধন চলছে"
    "ONGOING" -> "চলমান"
    "COMPLETED" -> "সম্পন্ন"
    "ARCHIVED" -> "আর্কাইভ"
    else -> status
}
