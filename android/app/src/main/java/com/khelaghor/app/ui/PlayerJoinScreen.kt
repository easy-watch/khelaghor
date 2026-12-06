package com.khelaghor.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.khelaghor.app.data.KhelaghorRepository
import com.khelaghor.app.data.PlayerJoinContext
import com.khelaghor.app.data.PlayerJoinResult
import kotlinx.coroutines.launch
import org.json.JSONObject

private val joinRoles = listOf(
    "ALL_ROUNDER" to "অলরাউন্ডার",
    "BATTER" to "ব্যাটার",
    "BOWLER" to "বোলার",
    "WICKET_KEEPER" to "উইকেটকিপার",
)

private val battingStyles = listOf(
    "" to "নির্বাচন করুন",
    "RIGHT_HAND" to "ডানহাতি",
    "LEFT_HAND" to "বাঁহাতি",
)

private val bowlingStyles = listOf(
    "" to "নির্বাচন করুন",
    "FAST" to "পেস / ফাস্ট",
    "MEDIUM" to "মিডিয়াম পেস",
    "SPIN" to "স্পিন",
    "UNDERARM" to "আন্ডারআর্ম",
)

@Composable
internal fun PlayerJoinScreen(api: KhelaghorRepository, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    var joinCode by remember { mutableStateOf("") }
    var context by remember { mutableStateOf<PlayerJoinContext?>(null) }
    var name by remember { mutableStateOf("") }
    var area by remember { mutableStateOf("") }
    var khelaghorId by remember { mutableStateOf("") }
    var jerseyNo by remember { mutableStateOf("") }
    var playingRole by remember { mutableStateOf("ALL_ROUNDER") }
    var battingStyle by remember { mutableStateOf("") }
    var bowlingStyle by remember { mutableStateOf("") }
    var isMinor by remember { mutableStateOf(false) }
    var lookupLoading by remember { mutableStateOf(false) }
    var submitting by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var joinedResult by remember { mutableStateOf<PlayerJoinResult?>(null) }

    BackHandler(onBack = onBack)

    fun lookup(code: String = joinCode) {
        scope.launch {
            lookupLoading = true
            error = null
            joinedResult = null
            val result = api.playerJoinContext(code)
            context = result.data
            error = result.error
            lookupLoading = false
        }
    }

    val input = PlayerJoinInput(joinCode, name, area, khelaghorId, jerseyNo, battingStyle, bowlingStyle, playingRole)
    val team = context
    val joined = joinedResult

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("খেলোয়াড় হিসেবে যোগ দিন", style = MaterialTheme.typography.headlineSmall, color = forest)
        Text("দলের জয়েন কোড দিয়ে স্কোয়াডে যুক্ত হন। নতুন খেলোয়াড়ের জন্য Khelaghor ID লাগবে না।", color = muted)

        OutlinedTextField(
            value = joinCode,
            onValueChange = { value ->
                joinCode = value.trim().take(100)
                context = null
                joinedResult = null
                error = null
            },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("টিম জয়েন কোড") },
            singleLine = true,
        )
        Button(
            onClick = { lookup() },
            enabled = joinCode.isNotBlank() && !lookupLoading && !submitting,
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (lookupLoading) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
            else Text("দল খুঁজুন")
        }

        if (error != null) {
            Text(error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }

        if (joined != null) {
            Surface(color = forest, shape = MaterialTheme.shapes.extraLarge) {
                Column(
                    Modifier.fillMaxWidth().padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text("দলে যোগ সম্পন্ন", color = Color.White, style = MaterialTheme.typography.headlineSmall)
                    Text("${joined.playerName} • ${joined.teamName}", color = softGreen, style = MaterialTheme.typography.titleMedium)
                    Text(joined.tournamentName, color = Color.White, style = MaterialTheme.typography.bodyMedium)
                    Text("আপনার Khelaghor ID", color = softGreen, style = MaterialTheme.typography.labelMedium)
                    Text(joined.khelaghorId, color = gold, style = MaterialTheme.typography.titleLarge)
                }
            }
            OutlinedButton(
                onClick = {
                    joinedResult = null
                    context = null
                    joinCode = ""
                    name = ""
                    area = ""
                    khelaghorId = ""
                    jerseyNo = ""
                    isMinor = false
                    playingRole = "ALL_ROUNDER"
                    battingStyle = ""
                    bowlingStyle = ""
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("অন্য দলে যোগ দিন") }
            return@Column
        }

        if (team != null) {
            Surface(color = forest, shape = MaterialTheme.shapes.large) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(team.teamName, color = Color.White, style = MaterialTheme.typography.titleLarge)
                    Text(team.tournamentName, color = softGreen, style = MaterialTheme.typography.bodyMedium)
                    Text(
                        "${team.squadCount}/${team.maxPlayers} জন খেলোয়াড়",
                        color = Color.White,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }

            when {
                team.isLocked -> InfoPanel("স্কোয়াড লক", "ম্যাচ শুরু হয়েছে অথবা আয়োজক স্কোয়াড লক করেছেন।", false, null) {}
                !team.registrationOpen -> InfoPanel("যোগদান বন্ধ", "এই দলের খেলোয়াড় নিবন্ধন এখন বন্ধ।", false, null) {}
                team.squadCount >= team.maxPlayers -> InfoPanel("স্কোয়াড পূর্ণ", "এই দলে আর খেলোয়াড় যোগ করা যাবে না।", false, null) {}
                else -> {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it.take(60); error = null },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("আপনার নাম") },
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = khelaghorId,
                        onValueChange = { khelaghorId = it.trim().take(20); error = null },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Khelaghor ID (আগে থেকে থাকলে)") },
                        supportingText = { Text("নতুন খেলোয়াড় হলে ফাঁকা রাখুন।") },
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = area,
                        onValueChange = { area = it.take(60) },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("এলাকা (ঐচ্ছিক)") },
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = jerseyNo,
                        onValueChange = { jerseyNo = it.filter(Char::isDigit).take(3) },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("জার্সি নম্বর (ঐচ্ছিক)") },
                        singleLine = true,
                    )
                    SquadChoice(
                        label = "খেলার ধরন",
                        options = joinRoles,
                        selected = playingRole,
                        enabled = !submitting,
                        onSelected = { playingRole = it },
                    )
                    SquadChoice(
                        label = "ব্যাটিং স্টাইল",
                        options = battingStyles,
                        selected = battingStyle,
                        enabled = !submitting,
                        onSelected = { battingStyle = it },
                    )
                    SquadChoice(
                        label = "বোলিং স্টাইল",
                        options = bowlingStyles,
                        selected = bowlingStyle,
                        enabled = !submitting,
                        onSelected = { bowlingStyle = it },
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("আমি ১৮ বছরের কম", Modifier.weight(1f), color = ink)
                        Checkbox(checked = isMinor, onCheckedChange = { isMinor = it }, enabled = !submitting)
                    }
                    Text(
                        "অপ্রাপ্তবয়স্ক খেলোয়াড়ের ছবি ও প্রোফাইলের গোপনীয়তা সুরক্ষিত রাখা হবে।",
                        color = muted,
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Button(
                        onClick = {
                            scope.launch {
                                submitting = true
                                error = null
                                val payload = JSONObject()
                                    .put("name", name.trim())
                                    .put("playingRole", playingRole)
                                    .put("area", area.trim())
                                    .put("jerseyNo", jerseyNo.toIntOrNull() ?: JSONObject.NULL)
                                    .put("battingStyle", battingStyle.takeIf(String::isNotBlank) ?: JSONObject.NULL)
                                    .put("bowlingStyle", bowlingStyle.takeIf(String::isNotBlank) ?: JSONObject.NULL)
                                    .put("isMinor", isMinor)
                                    .put("khelaghorId", khelaghorId.takeIf(String::isNotBlank) ?: JSONObject.NULL)
                                val result = api.joinTeam(joinCode, payload)
                                if (result.data == null) error = result.error ?: "দলে যোগ করা যায়নি। আবার চেষ্টা করুন।"
                                else joinedResult = result.data
                                submitting = false
                            }
                        },
                        enabled = !submitting && !lookupLoading && isPlayerJoinValid(input, team),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        if (submitting) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                        else Text("দলে যোগ দিন")
                    }
                }
            }
        }
    }
}

@Composable
private fun SquadChoice(
    label: String,
    options: List<Pair<String, String>>,
    selected: String,
    enabled: Boolean,
    onSelected: (String) -> Unit,
) {
    var expanded by remember(label) { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick = { expanded = true }, enabled = enabled) {
            Text("$label: ${options.firstOrNull { it.first == selected }?.second ?: "নির্বাচন করুন"}")
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { (value, title) ->
                DropdownMenuItem(
                    text = { Text(title) },
                    onClick = {
                        onSelected(value)
                        expanded = false
                    },
                )
            }
        }
    }
}
