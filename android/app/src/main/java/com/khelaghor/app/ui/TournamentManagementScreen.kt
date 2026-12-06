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
import com.khelaghor.app.data.ApiResult
import com.khelaghor.app.data.FixtureTeamOption
import com.khelaghor.app.data.KhelaghorRepository
import com.khelaghor.app.data.ManagedFixture
import com.khelaghor.app.data.ManagedTeam
import com.khelaghor.app.data.OrganizerGroupContext
import com.khelaghor.app.data.MobileSessionTokens
import com.khelaghor.app.data.OrganizerTournament
import com.khelaghor.app.data.StoredMobileTokens
import com.khelaghor.app.data.TournamentFixtures
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

private val fixtureModes = listOf("REGISTRATION_ORDER", "DIGITAL_LOTTERY", "MANUAL")

@Composable
internal fun TournamentManagementScreen(
    tournament: OrganizerTournament,
    tokens: StoredMobileTokens,
    api: KhelaghorRepository,
    onTokensRotated: (MobileSessionTokens) -> Unit,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var currentTournament by remember(tournament.id) { mutableStateOf(tournament) }
    var teams by remember { mutableStateOf(emptyList<ManagedTeam>()) }
    var fixtures by remember { mutableStateOf<TournamentFixtures?>(null) }
    var groupContext by remember { mutableStateOf<OrganizerGroupContext?>(null) }
    var manualGroups by remember { mutableStateOf(emptyMap<String, String>()) }
    var teamNames by remember { mutableStateOf("") }
    var mode by remember { mutableStateOf(fixtureModes.first()) }
    var manualPairs by remember { mutableStateOf(emptyList<ManualFixturePair>()) }
    var byeTeamIds by remember { mutableStateOf(emptySet<String>()) }
    var selectedTeamAId by remember { mutableStateOf<String?>(null) }
    var selectedTeamBId by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    var selectedQuickResultMatchId by remember { mutableStateOf<String?>(null) }
    var selectedScoringMatchId by remember { mutableStateOf<Pair<String, Int>?>(null) }
    var showPlayerMerge by remember { mutableStateOf(false) }
    var showSettings by remember { mutableStateOf(false) }
    BackHandler(onBack = onBack)

    suspend fun <T> authorized(action: suspend (String) -> ApiResult<T>): ApiResult<T> {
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

    fun updateTeam(team: ManagedTeam, payload: JSONObject) {
        scope.launch {
            saving = true
            error = null
            var result = api.updateOrganizerTeam(tokens.accessToken, currentTournament.id, team.id, payload)
            if (result.data == null && result.error?.startsWith("[401]") == true) {
                val rotated = api.mobileRefresh(tokens.refreshToken).data
                if (rotated != null) {
                    onTokensRotated(rotated)
                    result = api.updateOrganizerTeam(rotated.accessToken, currentTournament.id, team.id, payload)
                }
            }
            if (result.data == null) error = result.error
            else {
                message = "দলের তথ্য আপডেট হয়েছে।"
                reload++
            }
            saving = false
        }
    }

    LaunchedEffect(currentTournament.id, tokens.accessToken, reload) {
        loading = true
        error = null
        val teamResult = authorized { api.organizerTeams(it, currentTournament.id) }
        val fixtureResult = authorized { api.organizerFixtures(it, currentTournament.id) }
        val groupResult = authorized { api.organizerGroups(it, currentTournament.id) }
        teams = teamResult.data.orEmpty()
        fixtures = fixtureResult.data
        groupContext = groupResult.data
        manualGroups = teamResult.data.orEmpty().associate { team ->
            team.id to (team.groupName ?: "A")
        }
        error = teamResult.error ?: fixtureResult.error ?: groupResult.error
        loading = false
    }

    if (showSettings) {
        TournamentSettingsScreen(
            tournament = currentTournament,
            tokens = tokens,
            api = api,
            onTokensRotated = onTokensRotated,
            onUpdated = { currentTournament = it },
            onBack = { showSettings = false; reload++ },
        )
        return
    }

    if (showPlayerMerge) {
        PlayerMergeScreen(
            tournamentId = currentTournament.id,
            tournamentName = currentTournament.name,
            tokens = tokens,
            api = api,
            onTokensRotated = onTokensRotated,
            onBack = { showPlayerMerge = false; reload++ },
        )
        return
    }

    if (selectedQuickResultMatchId != null) {
        QuickResultEntryScreen(
            tournamentId = currentTournament.id,
            matchId = selectedQuickResultMatchId.orEmpty(),
            tokens = tokens,
            api = api,
            onTokensRotated = onTokensRotated,
            onBack = { selectedQuickResultMatchId = null },
            onSaved = {
                selectedQuickResultMatchId = null
                message = "ম্যাচের ফলাফল সংরক্ষণ হয়েছে।"
                reload++
            },
        )
        return
    }

    if (selectedScoringMatchId != null) {
        NativeScoringScreen(
            matchId = selectedScoringMatchId?.first.orEmpty(),
            matchNo = selectedScoringMatchId?.second ?: 0,
            tokens = tokens,
            api = api,
            onTokensRotated = onTokensRotated,
            onBack = { selectedScoringMatchId = null; reload++ },
        )
        return
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        OutlinedButton(onClick = onBack) { Text("←  টুর্নামেন্টে ফিরুন") }
        Text(currentTournament.name, style = MaterialTheme.typography.headlineSmall, color = forest)
        Text("দল অনুমোদন, লক এবং ফিক্সচার তৈরি", style = MaterialTheme.typography.bodyMedium, color = muted)
        OutlinedButton(
            onClick = { showSettings = true },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("টুর্নামেন্ট সেটিংস") }
        OutlinedButton(
            onClick = { showPlayerMerge = true },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("ডুপ্লিকেট খেলোয়াড় মার্জ (OWNER)")
        }

        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
        if (error != null) {
            InfoPanel("তথ্য লোড বা পরিবর্তন করা যায়নি", error.orEmpty(), false, error) { reload++ }
        }
        if (message != null) Text(message.orEmpty(), color = green, style = MaterialTheme.typography.bodyMedium)

        SectionTitle("দল (${teams.size})")
        if (!loading && teams.isEmpty()) {
            Text("এখনো কোনো দল নেই। নিচে একসাথে দলের নাম যোগ করতে পারেন।", color = muted)
        }
        teams.forEach { team ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(
                    Modifier.fillMaxWidth().padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(team.name, style = MaterialTheme.typography.titleMedium, color = ink)
                            Text(
                                "${approvalLabel(team.approvalStatus)} • ${team.squadCount} জন খেলোয়াড়" +
                                    (team.registrationOrder?.let { " • ক্রম $it" } ?: ""),
                                style = MaterialTheme.typography.bodySmall,
                                color = muted,
                            )
                        }
                    }
                    if (team.approvalStatus == "PENDING") {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                enabled = !saving,
                                onClick = { updateTeam(team, JSONObject().put("action", "APPROVE")) },
                            ) { Text("অনুমোদন") }
                            OutlinedButton(
                                enabled = !saving,
                                onClick = { updateTeam(team, JSONObject().put("action", "REJECT")) },
                            ) { Text("বাতিল") }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("স্কোয়াড লক", Modifier.weight(1f), color = ink)
                        Switch(
                            checked = team.squadLocked,
                            enabled = !saving,
                            onCheckedChange = { locked -> updateTeam(team, JSONObject().put("squadLocked", locked)) },
                        )
                    }
                }
            }
        }

        SectionTitle("গ্রুপ ম্যানেজমেন্ট")
        val groupData = groupContext
        if (groupData != null) {
            Text(
                "অনুমোদিত ${groupData.totalApprovedTeams} দল • গ্রুপ ম্যাচ ${groupData.completedGroupMatches}/${groupData.totalGroupMatches} সম্পন্ন",
                color = muted,
                style = MaterialTheme.typography.bodySmall,
            )
            groupData.groups.forEach { group ->
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(group.formattedGroupName, color = forest, style = MaterialTheme.typography.titleMedium)
                        if (group.standings.isEmpty()) {
                            Text("এখনো পয়েন্ট টেবিলের তথ্য নেই", color = muted, style = MaterialTheme.typography.bodySmall)
                        } else {
                            group.standings.forEach { standing ->
                                Row(Modifier.fillMaxWidth()) {
                                    Text("${standing.rank}.", Modifier.width(24.dp), color = green, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
                                    Text(standing.teamName, Modifier.weight(1f), color = ink)
                                    Text("${standing.played} ম্যাচ • ${standing.points} পয়েন্ট", color = muted, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }
            }
        }

        val approvedTeams = teams.filter { it.approvalStatus == "APPROVED" }
        if (approvedTeams.isNotEmpty()) {
            Text("ম্যানুয়াল গ্রুপ অ্যাসাইনমেন্ট", color = ink, style = MaterialTheme.typography.titleSmall)
            approvedTeams.forEach { team ->
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(team.name, Modifier.weight(1f), color = ink)
                    listOf("A", "B", "C", "D").forEach { groupName ->
                        FilterChip(
                            selected = (manualGroups[team.id] ?: "A") == groupName,
                            onClick = { manualGroups = manualGroups + (team.id to groupName) },
                            label = { Text(groupName) },
                        )
                        Spacer(Modifier.width(4.dp))
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    enabled = !saving,
                    onClick = {
                        scope.launch {
                            saving = true
                            val assignments = JSONArray()
                            manualGroups.forEach { (teamId, groupName) ->
                                assignments.put(JSONObject().put("teamId", teamId).put("groupName", groupName))
                            }
                            val result = authorized { api.organizerGroupAction(it, currentTournament.id, JSONObject().put("action", "ASSIGN").put("assignments", assignments)) }
                            if (result.data == null) error = result.error else message = result.data
                            saving = false
                            reload++
                        }
                    },
                ) { Text("গ্রুপ সংরক্ষণ") }
                OutlinedButton(
                    enabled = !saving,
                    onClick = {
                        scope.launch {
                            saving = true
                            val result = authorized { api.organizerGroupAction(it, currentTournament.id, JSONObject().put("action", "AUTO_DRAW").put("groupCount", 2).put("mode", "BALANCED")) }
                            if (result.data == null) error = result.error else message = result.data
                            saving = false
                            reload++
                        }
                    },
                ) { Text("2 গ্রুপ ড্র") }
                OutlinedButton(
                    enabled = !saving,
                    onClick = {
                        scope.launch {
                            saving = true
                            val result = authorized { api.organizerGroupAction(it, currentTournament.id, JSONObject().put("action", "AUTO_DRAW").put("groupCount", 4).put("mode", "BALANCED")) }
                            if (result.data == null) error = result.error else message = result.data
                            saving = false
                            reload++
                        }
                    },
                ) { Text("4 গ্রুপ ড্র") }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    enabled = !saving,
                    onClick = {
                        scope.launch {
                            saving = true
                            val result = authorized { api.organizerGroupAction(it, currentTournament.id, JSONObject().put("action", "GENERATE_FIXTURES")) }
                            if (result.data == null) error = result.error else message = result.data
                            saving = false
                            reload++
                        }
                    },
                ) { Text("গ্রুপ ফিক্সচার") }
                if (groupData?.canAdvanceKnockout == true) {
                    Button(
                        enabled = !saving,
                        onClick = {
                            scope.launch {
                                saving = true
                                val result = authorized { api.organizerGroupAction(it, currentTournament.id, JSONObject().put("action", "SEED_KNOCKOUT")) }
                                if (result.data == null) error = result.error else message = result.data
                                saving = false
                                reload++
                            }
                        },
                    ) { Text("নকআউট সিড") }
                }
            }
        }

        OutlinedTextField(
            value = teamNames,
            onValueChange = { teamNames = it; message = null },
            modifier = Modifier.fillMaxWidth().heightIn(min = 130.dp),
            label = { Text("নতুন দলের নাম") },
            placeholder = { Text("প্রতি লাইনে একটি দলের নাম") },
            minLines = 3,
        )
        Button(
            enabled = !saving && teamNames.lines().any { it.isNotBlank() },
            onClick = {
                scope.launch {
                    saving = true
                    error = null
                    message = null
                    val result = authorized { api.bulkAddOrganizerTeams(it, currentTournament.id, teamNames) }
                    if (result.data == null) error = result.error
                    else {
                        message = "${result.data}টি দল যোগ হয়েছে।"
                        teamNames = ""
                        reload++
                    }
                    saving = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (saving) "কাজ চলছে…" else "দল যোগ করুন") }

        HorizontalDivider()
        SectionTitle("ফিক্সচার (${fixtures?.matches?.size ?: 0})")
        if (fixtures?.matches.isNullOrEmpty()) {
            Text("এখনো ফিক্সচার নেই।", color = muted)
        } else {
            fixtures?.matches.orEmpty().forEach { match ->
                FixtureManagementRow(match)
                if (!match.isBye && match.teamA != null && match.teamB != null && match.status in setOf("SCHEDULED", "IN_PROGRESS")) {
                    OutlinedButton(
                        onClick = { selectedScoringMatchId = match.id to match.matchNo },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(if (match.status == "IN_PROGRESS") "লাইভ স্কোর আপডেট করুন" else "লাইভ স্কোর শুরু করুন")
                    }
                }
                if (!match.isBye && match.teamA != null && match.teamB != null && match.status == "SCHEDULED") {
                    OutlinedButton(
                        onClick = { selectedQuickResultMatchId = match.id },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("ম্যাচ ${match.matchNo}-এর ফলাফল দিন")
                    }
                }
            }
        }
        Text(
            "পরের রাউন্ড: ${(fixtures?.maxRoundNumber ?: 0) + 1}",
            style = MaterialTheme.typography.titleSmall,
            color = ink,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(
                selected = mode == fixtureModes[0],
                onClick = { mode = fixtureModes[0] },
                label = { Text("ক্রম") },
            )
            FilterChip(
                selected = mode == fixtureModes[1],
                onClick = { mode = fixtureModes[1] },
                label = { Text("লটারি") },
            )
            FilterChip(
                selected = mode == fixtureModes[2],
                onClick = {
                    mode = fixtureModes[2]
                    manualPairs = emptyList()
                    byeTeamIds = emptySet()
                    selectedTeamAId = null
                    selectedTeamBId = null
                },
                label = { Text("নিজে জোড়া দিন") },
            )
        }
        val eligibleTeams = fixtures?.eligibleTeams.orEmpty()
        if (mode == "MANUAL") {
            ManualPairingEditor(
                eligibleTeams = eligibleTeams,
                pairs = manualPairs,
                byeTeamIds = byeTeamIds,
                selectedTeamAId = selectedTeamAId,
                selectedTeamBId = selectedTeamBId,
                onTeamASelected = { selectedTeamAId = it },
                onTeamBSelected = { selectedTeamBId = it },
                onAddPair = {
                    val teamAId = selectedTeamAId
                    val teamBId = selectedTeamBId
                    if (teamAId != null && teamBId != null && teamAId != teamBId) {
                        manualPairs = manualPairs + ManualFixturePair(teamAId, teamBId)
                        selectedTeamAId = null
                        selectedTeamBId = null
                    }
                },
                onRemovePair = { pair -> manualPairs = manualPairs - pair },
                onByeChange = { teamId, checked ->
                    byeTeamIds = if (checked) byeTeamIds + teamId else byeTeamIds - teamId
                },
            )
        }
        val manualCoverageComplete = mode != "MANUAL" || manualFixturePairingCoversTeams(
            eligibleTeams.map { it.id }.toSet(),
            manualPairs,
            byeTeamIds,
        )
        Button(
            enabled = !saving && if (mode == "MANUAL") manualCoverageComplete else eligibleTeams.size >= 2,
            onClick = {
                scope.launch {
                    saving = true
                    error = null
                    message = null
                    val nextRound = (fixtures?.maxRoundNumber ?: 0) + 1
                    val payload = JSONObject()
                        .put("roundNumber", nextRound)
                        .put("mode", mode)
                        .put("byeTeamIds", org.json.JSONArray(byeTeamIds.toList()))
                        .put("luckyLoserTeamIds", org.json.JSONArray())
                    if (mode == "MANUAL") {
                        payload.put("manualPairs", org.json.JSONArray().apply {
                            manualPairs.forEach { pair ->
                                put(JSONObject().put("teamAId", pair.teamAId).put("teamBId", pair.teamBId))
                            }
                        })
                    }
                    val result = authorized { api.generateOrganizerFixtures(it, currentTournament.id, payload) }
                    if (result.data == null) error = result.error
                    else {
                        message = "ফিক্সচার তৈরি হয়েছে (${result.data}টি ম্যাচ)।"
                        reload++
                    }
                    saving = false
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("রাউন্ড ${(fixtures?.maxRoundNumber ?: 0) + 1}-এর ফিক্সচার তৈরি") }
        Text(
            if (mode == "MANUAL") {
                "সব যোগ্য দলকে ম্যাচে জুড়ুন অথবা বাই দিন। নিজে জোড়া মেলানো বা কোনো দল বাদ থাকলে তৈরি করা যাবে না।"
            } else {
                "শুধু অনুমোদিত দল খেলবে। বিদ্যমান ম্যাচ থাকলে backend-এর round/advance guard কার্যকর হবে।"
            },
            style = MaterialTheme.typography.bodySmall,
            color = muted,
        )
    }
}

@Composable
private fun ManualPairingEditor(
    eligibleTeams: List<FixtureTeamOption>,
    pairs: List<ManualFixturePair>,
    byeTeamIds: Set<String>,
    selectedTeamAId: String?,
    selectedTeamBId: String?,
    onTeamASelected: (String) -> Unit,
    onTeamBSelected: (String) -> Unit,
    onAddPair: () -> Unit,
    onRemovePair: (ManualFixturePair) -> Unit,
    onByeChange: (String, Boolean) -> Unit,
) {
    val teamById = eligibleTeams.associateBy { it.id }
    val assignedTeamIds = pairs.flatMap { listOf(it.teamAId, it.teamBId) }.toSet()
    val availableTeams = eligibleTeams.filter { it.id !in assignedTeamIds && it.id !in byeTeamIds }

    Text("দলগুলোর ম্যাচ জোড়া", style = MaterialTheme.typography.titleSmall, color = ink)
    if (eligibleTeams.isEmpty()) {
        Text("যোগ্য দলের তালিকা এখনো আসেনি। রিফ্রেশ করে আবার চেষ্টা করুন।", color = muted)
    }
    pairs.forEachIndexed { index, pair ->
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                "${teamById[pair.teamAId]?.name ?: "দল"}  বনাম  ${teamById[pair.teamBId]?.name ?: "দল"}",
                Modifier.weight(1f),
                color = ink,
            )
            TextButton(onClick = { onRemovePair(pair) }) { Text("বাদ দিন") }
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        TeamPicker(
            label = "দল A",
            teams = availableTeams,
            selectedId = selectedTeamAId,
            modifier = Modifier.weight(1f),
            onSelect = onTeamASelected,
        )
        TeamPicker(
            label = "দল B",
            teams = availableTeams.filter { it.id != selectedTeamAId },
            selectedId = selectedTeamBId,
            modifier = Modifier.weight(1f),
            onSelect = onTeamBSelected,
        )
    }
    OutlinedButton(
        enabled = selectedTeamAId != null && selectedTeamBId != null && selectedTeamAId != selectedTeamBId,
        onClick = onAddPair,
        modifier = Modifier.fillMaxWidth(),
    ) { Text("ম্যাচ জোড়া যোগ করুন") }

    val unassignedTeams = eligibleTeams.filter { it.id !in assignedTeamIds }
    if (unassignedTeams.isNotEmpty()) {
        Text("বাই পাওয়া দল", style = MaterialTheme.typography.titleSmall, color = ink)
        unassignedTeams.forEach { team ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(
                    checked = team.id in byeTeamIds,
                    onCheckedChange = { onByeChange(team.id, it) },
                )
                Text(team.name, color = ink)
            }
        }
    }
    Text(
        "নির্ধারিত ${assignedTeamIds.size + byeTeamIds.size}/${eligibleTeams.size} দল",
        style = MaterialTheme.typography.labelMedium,
        color = muted,
    )
}

@Composable
private fun TeamPicker(
    label: String,
    teams: List<FixtureTeamOption>,
    selectedId: String?,
    modifier: Modifier = Modifier,
    onSelect: (String) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    val selectedName = teams.firstOrNull { it.id == selectedId }?.name ?: label
    Box(modifier) {
        OutlinedButton(onClick = { expanded = true }, modifier = Modifier.fillMaxWidth()) {
            Text(selectedName, maxLines = 1)
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            teams.forEach { team ->
                DropdownMenuItem(
                    text = { Text(team.name) },
                    onClick = {
                        onSelect(team.id)
                        expanded = false
                    },
                )
            }
        }
    }
}

@Composable
private fun FixtureManagementRow(match: ManagedFixture) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Row(
            Modifier.fillMaxWidth().padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    if (match.isBye) "ম্যাচ ${match.matchNo} • BYE" else "ম্যাচ ${match.matchNo}",
                    style = MaterialTheme.typography.titleSmall,
                    color = ink,
                )
                Text(
                    "${match.teamA ?: "দল নির্ধারিত নয়"}  বনাম  ${match.teamB ?: "দল নির্ধারিত নয়"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = muted,
                )
            }
            Text(formatStatus(match.status), style = MaterialTheme.typography.labelSmall, color = green)
        }
    }
}

private fun approvalLabel(status: String) = when (status) {
    "APPROVED" -> "অনুমোদিত"
    "PENDING" -> "অপেক্ষমাণ"
    "REJECTED" -> "বাতিল"
    else -> status
}
