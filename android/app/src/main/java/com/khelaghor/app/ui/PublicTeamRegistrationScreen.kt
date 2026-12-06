package com.khelaghor.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.khelaghor.app.data.KhelaghorRepository
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

private val registrationRoles = listOf(
    "BATTER" to "ব্যাটার",
    "BOWLER" to "বোলার",
    "ALL_ROUNDER" to "অলরাউন্ডার",
    "WICKET_KEEPER" to "উইকেটকিপার",
)

private data class RegistrationPlayerDraft(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "",
    val area: String = "",
    val playingRole: String = "ALL_ROUNDER",
)

@Composable
internal fun PublicTeamRegistrationScreen(
    tournamentSlug: String,
    tournamentName: String,
    api: KhelaghorRepository,
    onBack: () -> Unit,
    onSubmitted: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var teamName by remember { mutableStateOf("") }
    var captainName by remember { mutableStateOf("") }
    var captainPhone by remember { mutableStateOf("") }
    var players by remember { mutableStateOf(listOf(RegistrationPlayerDraft())) }
    var submitting by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var submittedMessage by remember { mutableStateOf<String?>(null) }

    BackHandler(onBack = onBack)

    if (submittedMessage != null) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            InfoPanel(
                "নিবন্ধনের অনুরোধ পাঠানো হয়েছে",
                submittedMessage.orEmpty(),
                false,
                null,
            ) {}
            Text(
                "আয়োজক দলটি অনুমোদন করলে টুর্নামেন্টের তালিকায় দেখা যাবে।",
                color = muted,
                style = MaterialTheme.typography.bodyMedium,
            )
            Button(onClick = onSubmitted, modifier = Modifier.fillMaxWidth()) { Text("টুর্নামেন্টে ফিরুন") }
        }
        return
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(tournamentName, style = MaterialTheme.typography.titleLarge, color = forest)
        Text("দল ও খেলোয়াড়ের তথ্য দিন। প্রথম খেলোয়াড়কে দলের অধিনায়ক হিসেবে ধরা হবে।", color = muted)

        OutlinedTextField(
            value = teamName,
            onValueChange = { teamName = it.take(60); error = null },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("দলের নাম") },
            singleLine = true,
        )
        OutlinedTextField(
            value = captainName,
            onValueChange = { captainName = it.take(60); error = null },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("অধিনায়কের যোগাযোগের নাম") },
            singleLine = true,
        )
        OutlinedTextField(
            value = captainPhone,
            onValueChange = { value ->
                captainPhone = value.filter { it.isDigit() || it == '+' }.take(14)
                error = null
            },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("অধিনায়কের মোবাইল নম্বর") },
            supportingText = { Text("যেমন: 017xxxxxxxx") },
            singleLine = true,
        )

        SectionTitle("খেলোয়াড় (${players.size}/২০)")
        players.forEachIndexed { index, player ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(
                    Modifier.fillMaxWidth().padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                        Text(
                            "খেলোয়াড় ${index + 1}",
                            Modifier.weight(1f),
                            color = ink,
                            style = MaterialTheme.typography.titleSmall,
                        )
                        if (players.size > 1) {
                            TextButton(
                                enabled = !submitting,
                                onClick = {
                                    players = players.filterNot { it.id == player.id }
                                    error = null
                                },
                            ) { Text("বাদ দিন") }
                        }
                    }
                    OutlinedTextField(
                        value = player.name,
                        onValueChange = { value ->
                            players = players.map { if (it.id == player.id) it.copy(name = value.take(60)) else it }
                            error = null
                        },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("খেলোয়াড়ের নাম") },
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = player.area,
                        onValueChange = { value ->
                            players = players.map { if (it.id == player.id) it.copy(area = value.take(60)) else it }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("এলাকা (ঐচ্ছিক)") },
                        singleLine = true,
                    )
                    var roleExpanded by remember(player.id) { mutableStateOf(false) }
                    Box {
                        OutlinedButton(onClick = { roleExpanded = true }, enabled = !submitting) {
                            Text(registrationRoles.first { it.first == player.playingRole }.second)
                        }
                        DropdownMenu(expanded = roleExpanded, onDismissRequest = { roleExpanded = false }) {
                            registrationRoles.forEach { (role, label) ->
                                DropdownMenuItem(
                                    text = { Text(label) },
                                    onClick = {
                                        players = players.map { if (it.id == player.id) it.copy(playingRole = role) else it }
                                        roleExpanded = false
                                    },
                                )
                            }
                        }
                    }
                }
            }
        }
        OutlinedButton(
            enabled = players.size < 20 && !submitting,
            onClick = {
                players = players + RegistrationPlayerDraft()
                error = null
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("আরও খেলোয়াড় যোগ করুন") }

        if (error != null) {
            Text(error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }
        Button(
            enabled = !submitting && isPublicRegistrationValid(
                teamName,
                captainName,
                captainPhone,
                players.map { RegistrationPlayerInput(it.name, it.area, it.playingRole) },
            ),
            onClick = {
                scope.launch {
                    submitting = true
                    error = null
                    val payload = JSONObject()
                        .put("teamName", teamName.trim())
                        .put("captainName", captainName.trim())
                        .put("captainPhone", normalizeBengaliDigits(captainPhone.trim()))
                        .put("players", JSONArray().apply {
                            players.forEach { player ->
                                put(
                                    JSONObject()
                                        .put("name", player.name.trim())
                                        .put("area", player.area.trim())
                                        .put("playingRole", player.playingRole),
                                )
                            }
                        })
                    val result = api.registerPublicTeam(tournamentSlug, payload)
                    if (result.data == null) error = result.error ?: "নিবন্ধন পাঠানো যায়নি। আবার চেষ্টা করুন।"
                    else submittedMessage = result.data.message
                    submitting = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (submitting) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
            else Text("দল নিবন্ধনের অনুরোধ পাঠান")
        }
        Text(
            "আপনার তথ্য আয়োজকের অনুমোদনের জন্য পাঠানো হবে।",
            style = MaterialTheme.typography.bodySmall,
            color = muted,
        )
    }
}
