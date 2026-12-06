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
import com.khelaghor.app.data.CaptainSquadContext
import com.khelaghor.app.data.CaptainSquadPlayer
import com.khelaghor.app.data.KhelaghorRepository
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

private val squadRoles = listOf(
    "BATTER" to "ব্যাটার",
    "BOWLER" to "বোলার",
    "ALL_ROUNDER" to "অলরাউন্ডার",
    "WICKET_KEEPER" to "উইকেটকিপার",
)

@Composable
internal fun CaptainSquadScreen(api: KhelaghorRepository, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    var joinCode by remember { mutableStateOf("") }
    var context by remember { mutableStateOf<CaptainSquadContext?>(null) }
    var players by remember { mutableStateOf(emptyList<CaptainSquadPlayer>()) }
    var loading by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf<String?>(null) }

    BackHandler(onBack = onBack)

    fun lookup(code: String = joinCode, clearMessage: Boolean = true) {
        scope.launch {
            loading = true
            error = null
            if (clearMessage) message = null
            val result = api.captainSquad(code)
            val loaded = result.data
            if (loaded == null) {
                context = null
                players = emptyList()
                error = result.error
            } else {
                context = loaded
                players = loaded.players
                joinCode = loaded.joinCode
            }
            loading = false
        }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("ক্যাপ্টেন স্কোয়াড", style = MaterialTheme.typography.headlineSmall, color = forest)
        Text(
            "আয়োজকের দেওয়া টিম জয়েন কোড দিয়ে খেলোয়াড় তালিকা দেখুন ও আপডেট করুন।",
            style = MaterialTheme.typography.bodyMedium,
            color = muted,
        )

        OutlinedTextField(
            value = joinCode,
            onValueChange = { value ->
                joinCode = value.trim().take(100)
                context = null
                players = emptyList()
                error = null
                message = null
            },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("টিম জয়েন কোড") },
            singleLine = true,
        )
        Button(
            onClick = { lookup() },
            enabled = joinCode.isNotBlank() && !loading && !saving,
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (loading) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
            else Text("স্কোয়াড খুঁজুন")
        }

        if (error != null) {
            Text(error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }
        if (message != null) Text(message.orEmpty(), color = green, style = MaterialTheme.typography.bodyMedium)

        val team = context
        if (team != null) {
            Surface(color = forest, shape = MaterialTheme.shapes.large) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(team.teamName, color = Color.White, style = MaterialTheme.typography.titleLarge)
                    Text(team.tournamentName, color = softGreen, style = MaterialTheme.typography.bodyMedium)
                    Text(
                        "${players.size}/${team.maxPlayers} জন খেলোয়াড় • " +
                            if (team.isLocked) "স্কোয়াড লক" else "স্কোয়াড খোলা",
                        color = Color.White,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
            if (team.isLocked) {
                InfoPanel("স্কোয়াড লক করা", "ম্যাচ শুরু হয়েছে অথবা আয়োজক স্কোয়াড লক করেছেন।", false, null) {}
            } else {
                SectionTitle("খেলোয়াড় (${players.size}/${team.maxPlayers})")
                players.forEachIndexed { index, player ->
                    CaptainSquadPlayerCard(
                        index = index,
                        player = player,
                        enabled = !saving,
                        onChange = { updated -> players = players.mapIndexed { i, current -> if (i == index) updated else current } },
                        onRemove = { players = players.filterIndexed { i, _ -> i != index }; message = null },
                        canRemove = players.size > 1,
                    )
                }
                OutlinedButton(
                    onClick = {
                        players = players + CaptainSquadPlayer(
                            playerId = null,
                            khelaghorId = null,
                            name = "",
                            area = "",
                            playingRole = "ALL_ROUNDER",
                            jerseyNo = null,
                            isCaptain = false,
                            isMinor = false,
                        )
                        message = null
                    },
                    enabled = players.size < team.maxPlayers.coerceAtMost(20) && !saving,
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("খেলোয়াড় যোগ করুন") }

                Button(
                    onClick = {
                        scope.launch {
                            saving = true
                            error = null
                            message = null
                            val payload = JSONObject().put("players", JSONArray().apply {
                                players.forEach { player ->
                                    put(
                                        JSONObject()
                                            .put("name", player.name.trim())
                                            .put("area", player.area.trim())
                                            .put("playingRole", player.playingRole)
                                            .put("jerseyNo", player.jerseyNo ?: JSONObject.NULL)
                                            .put("isCaptain", player.isCaptain)
                                            .put("isMinor", player.isMinor)
                                            .apply {
                                                player.playerId?.let { put("id", it) }
                                                player.khelaghorId?.takeIf(String::isNotBlank)?.let { put("khelaghorId", it) }
                                            },
                                    )
                                }
                            })
                            val result = api.submitCaptainSquad(team.joinCode, payload)
                            if (result.data == null) error = result.error ?: "স্কোয়াড সংরক্ষণ হয়নি। আবার চেষ্টা করুন।"
                            else {
                                message = result.data.message
                                lookup(team.joinCode, clearMessage = false)
                            }
                            saving = false
                        }
                    },
                    enabled = !saving && !loading && isCaptainSquadValid(players, team.maxPlayers),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (saving) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                    else Text("স্কোয়াড সংরক্ষণ করুন")
                }
                Text(
                    "Khelaghor ID দিলে বিদ্যমান খেলোয়াড় যুক্ত হবে; অন্যথায় নতুন প্রোফাইল তৈরি হবে। একজনের বেশি অধিনায়ক দেওয়া যাবে না।",
                    color = muted,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }
}

@Composable
private fun CaptainSquadPlayerCard(
    index: Int,
    player: CaptainSquadPlayer,
    enabled: Boolean,
    onChange: (CaptainSquadPlayer) -> Unit,
    onRemove: () -> Unit,
    canRemove: Boolean,
) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Column(
            Modifier.fillMaxWidth().padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("খেলোয়াড় ${index + 1}", Modifier.weight(1f), color = ink, style = MaterialTheme.typography.titleSmall)
                if (canRemove) TextButton(onClick = onRemove, enabled = enabled) { Text("বাদ দিন") }
            }
            OutlinedTextField(
                value = player.name,
                onValueChange = { onChange(player.copy(name = it.take(60))) },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("নাম") },
                singleLine = true,
                enabled = enabled,
            )
            OutlinedTextField(
                value = player.khelaghorId.orEmpty(),
                onValueChange = { onChange(player.copy(khelaghorId = it.trim().take(20).ifBlank { null })) },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Khelaghor ID (ঐচ্ছিক)") },
                singleLine = true,
                enabled = enabled,
            )
            OutlinedTextField(
                value = player.area,
                onValueChange = { onChange(player.copy(area = it.take(60))) },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("এলাকা (ঐচ্ছিক)") },
                singleLine = true,
                enabled = enabled,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = player.jerseyNo?.toString().orEmpty(),
                    onValueChange = { value ->
                        onChange(player.copy(jerseyNo = value.filter(Char::isDigit).take(3).toIntOrNull()))
                    },
                    modifier = Modifier.weight(1f),
                    label = { Text("জার্সি নম্বর") },
                    singleLine = true,
                    enabled = enabled,
                )
                var roleExpanded by remember(player.playerId, index) { mutableStateOf(false) }
                Box(Modifier.weight(1f)) {
                    OutlinedButton(onClick = { roleExpanded = true }, enabled = enabled) {
                        Text(squadRoles.firstOrNull { it.first == player.playingRole }?.second ?: "অলরাউন্ডার")
                    }
                    DropdownMenu(expanded = roleExpanded, onDismissRequest = { roleExpanded = false }) {
                        squadRoles.forEach { (role, label) ->
                            DropdownMenuItem(
                                text = { Text(label) },
                                onClick = {
                                    onChange(player.copy(playingRole = role))
                                    roleExpanded = false
                                },
                            )
                        }
                    }
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("অধিনায়ক", Modifier.weight(1f), color = ink)
                Checkbox(checked = player.isCaptain, onCheckedChange = { onChange(player.copy(isCaptain = it)) }, enabled = enabled)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("অপ্রাপ্তবয়স্ক", Modifier.weight(1f), color = ink)
                Checkbox(checked = player.isMinor, onCheckedChange = { onChange(player.copy(isMinor = it)) }, enabled = enabled)
            }
        }
    }
}
