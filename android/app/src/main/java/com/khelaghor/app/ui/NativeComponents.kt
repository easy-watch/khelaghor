package com.khelaghor.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.khelaghor.app.data.Fixture
import com.khelaghor.app.data.LiveMatch
import com.khelaghor.app.data.LiveScore
import com.khelaghor.app.data.LeaderboardCategory
import com.khelaghor.app.data.TournamentHubStats
import com.khelaghor.app.data.MatchInningsScorecard
import com.khelaghor.app.data.MobileAccount
import com.khelaghor.app.data.OrganizerTournament
import com.khelaghor.app.data.Tournament
import com.khelaghor.app.data.TournamentDetail
import com.khelaghor.app.data.TournamentTeam

@Composable
internal fun TopBar(title: String, back: Boolean, onBack: () -> Unit, onRefresh: () -> Unit) {
    Surface(color = forest, shadowElevation = 2.dp) {
        Row(Modifier.fillMaxWidth().statusBarsPadding().height(60.dp).padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            if (back) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "পেছনে", tint = Color.White) }
            Column(Modifier.weight(1f)) {
                Text(if (back) title else "খেলাঘর", color = Color.White, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, maxLines = 1)
                if (!back) Text("স্থানীয় ক্রিকেট, একসাথে", color = Color(0xFFC9EAD5), style = MaterialTheme.typography.labelSmall)
            }
            IconButton(onClick = onRefresh) { Icon(Icons.Default.Refresh, "রিফ্রেশ", tint = Color.White) }
        }
    }
}

@Composable
internal fun HomeScreen(
    tournaments: List<Tournament>,
    matches: List<LiveMatch>,
    loading: Boolean,
    error: String?,
    retry: () -> Unit,
    allTournaments: () -> Unit,
    allLive: () -> Unit,
    onTournament: (String) -> Unit,
    onMatch: (String) -> Unit,
    onCaptainSquad: () -> Unit,
    onPlayerJoin: () -> Unit,
    onPlayerPassport: () -> Unit,
) {
    LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { Surface(color = forest, shape = MaterialTheme.shapes.extraLarge) { Column(Modifier.fillMaxWidth().padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("মাঠের খেলা, হাতের মুঠোয়", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Color.White)
            Text("আপনার এলাকার ক্রিকেট টুর্নামেন্ট ও লাইভ স্কোর এক জায়গায় দেখুন।", color = Color(0xFFD1E8D8))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = allTournaments, colors = ButtonDefaults.buttonColors(containerColor = gold, contentColor = ink)) { Icon(Icons.Default.EmojiEvents, null); Spacer(Modifier.width(5.dp)); Text("টুর্নামেন্ট") }
                OutlinedButton(onClick = allLive, colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)) { Icon(Icons.Default.SportsCricket, null); Spacer(Modifier.width(5.dp)); Text("লাইভ") }
            }
        } } }
        item {
            Card(
                onClick = onCaptainSquad,
                colors = CardDefaults.cardColors(containerColor = Color.White),
                shape = MaterialTheme.shapes.large,
            ) {
                Row(
                    Modifier.fillMaxWidth().padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Default.Groups, null, tint = green)
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text("ক্যাপ্টেন স্কোয়াড", color = ink, fontWeight = FontWeight.Bold)
                        Text("জয়েন কোড দিয়ে খেলোয়াড় তালিকা যোগ বা সম্পাদনা করুন", color = muted, style = MaterialTheme.typography.bodySmall)
                    }
                    Icon(Icons.Default.ChevronRight, null, tint = muted)
                }
            }
        }
        item {
            Card(
                onClick = onPlayerJoin,
                colors = CardDefaults.cardColors(containerColor = Color.White),
                shape = MaterialTheme.shapes.large,
            ) {
                Row(
                    Modifier.fillMaxWidth().padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Default.PersonAddAlt1, null, tint = green)
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text("খেলোয়াড় হিসেবে যোগ দিন", color = ink, fontWeight = FontWeight.Bold)
                        Text("দলের জয়েন কোড দিয়ে খেলোয়াড় তালিকায় যুক্ত হন", color = muted, style = MaterialTheme.typography.bodySmall)
                    }
                    Icon(Icons.Default.ChevronRight, null, tint = muted)
                }
            }
        }
        item {
            Card(
                onClick = onPlayerPassport,
                colors = CardDefaults.cardColors(containerColor = Color.White),
                shape = MaterialTheme.shapes.large,
            ) {
                Row(
                    Modifier.fillMaxWidth().padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Default.Badge, null, tint = green)
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text("প্লেয়ার পাসপোর্ট", color = ink, fontWeight = FontWeight.Bold)
                        Text("Khelaghor ID দিয়ে খেলোয়াড়ের পরিসংখ্যান দেখুন", color = muted, style = MaterialTheme.typography.bodySmall)
                    }
                    Icon(Icons.Default.ChevronRight, null, tint = muted)
                }
            }
        }
        item { SectionTitle("লাইভ ম্যাচ", "সব দেখুন", allLive) }
        if (matches.isEmpty()) item { InfoPanel(if (loading) "লাইভ স্কোর খোঁজা হচ্ছে…" else "এখন কোনো লাইভ ম্যাচ নেই", "চলমান ম্যাচ শুরু হলে এখানে দেখা যাবে।", loading, error, retry) }
        else items(matches, key = { "live-${it.id}" }) { LiveMatchCard(it, { onMatch(it.id) }, { onTournament(it.tournamentSlug) }) }
        item { SectionTitle("চলমান টুর্নামেন্ট", "সব দেখুন", allTournaments) }
        if (tournaments.isEmpty()) {
            item { InfoPanel(if (loading) "টুর্নামেন্ট লোড হচ্ছে…" else "এখনো টুর্নামেন্ট নেই", "নতুন টুর্নামেন্ট প্রকাশ হলে এখানে দেখা যাবে।", loading, error, retry) }
        } else {
            items(tournaments, key = { "tournament-${it.id}" }) { TournamentCard(it) { onTournament(it.slug) } }
        }
    }
}

@Composable
internal fun DirectoryScreen(tournaments: List<Tournament>, loading: Boolean, error: String?, query: String, completed: Boolean, onQuery: (String) -> Unit, onCompleted: (Boolean) -> Unit, retry: () -> Unit, onTournament: (String) -> Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal = 18.dp)) {
        OutlinedTextField(query, onQuery, Modifier.fillMaxWidth().padding(top = 14.dp), placeholder = { Text("নাম বা জেলা দিয়ে খুঁজুন") }, leadingIcon = { Icon(Icons.Default.Search, null) }, singleLine = true, shape = MaterialTheme.shapes.large)
        Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) { FilterChip(!completed, { onCompleted(false) }, label = { Text("চলমান") }); FilterChip(completed, { onCompleted(true) }, label = { Text("সম্পন্ন") }) }
        if (loading && tournaments.isEmpty()) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
        if (error != null && tournaments.isEmpty()) InfoPanel("তথ্য আনা যায়নি", error, false, error, retry)
        else if (!loading && tournaments.isEmpty()) InfoPanel("কোনো টুর্নামেন্ট পাওয়া যায়নি", "অন্য নাম বা জেলা দিয়ে খুঁজে দেখুন।", false, null, retry)
        else LazyColumn(contentPadding = PaddingValues(bottom = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { items(tournaments, key = { it.id }) { TournamentCard(it) { onTournament(it.slug) } } }
    }
}

@Composable
internal fun LiveScreen(matches: List<LiveMatch>, loading: Boolean, error: String?, retry: () -> Unit, onMatch: (String) -> Unit, onTournament: (String) -> Unit) {
    if (loading && matches.isEmpty()) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = green) }
    else if (matches.isEmpty()) Box(Modifier.fillMaxSize().padding(20.dp), contentAlignment = Alignment.Center) { InfoPanel("এখন কোনো লাইভ ম্যাচ নেই", "চলমান ম্যাচ শুরু হলে স্কোর এখানে দেখা যাবে।", false, error, retry) }
    else LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) { item { Text("এই মুহূর্তের খেলা", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = ink) }; items(matches, key = { it.id }) { LiveMatchCard(it, { onMatch(it.id) }, { onTournament(it.tournamentSlug) }) } }
}

@Composable
internal fun TournamentCard(tournament: Tournament, onClick: () -> Unit) {
    Card(onClick = onClick, colors = CardDefaults.cardColors(containerColor = Color.White), elevation = CardDefaults.cardElevation(defaultElevation = 2.dp), shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.EmojiEvents, null, tint = green); Spacer(Modifier.width(9.dp))
                Text(tournament.name, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = ink, maxLines = 2)
                if (tournament.liveMatchCount > 0) LiveBadge()
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { Text("${tournament.teamCount} দল", style = MaterialTheme.typography.bodySmall, color = Color(0xFF59645D)); Text(formatName(tournament.format), style = MaterialTheme.typography.bodySmall, color = Color(0xFF59645D)) }
            val place = listOfNotNull(tournament.upazila, tournament.district, tournament.groundName).joinToString(" • ")
            if (place.isNotBlank()) Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Default.LocationOn, null, tint = green, modifier = Modifier.size(17.dp)); Text(place, style = MaterialTheme.typography.bodySmall, color = Color(0xFF59645D), maxLines = 1) }
        }
    }
}

@Composable
internal fun LiveBadge() {
    Surface(color = liveRedSurface, shape = MaterialTheme.shapes.small) {
        Row(Modifier.padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(7.dp).background(liveRed, CircleShape))
            Spacer(Modifier.width(5.dp))
            Text("লাইভ", color = liveRedInk, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
internal fun LiveMatchCard(match: LiveMatch, openMatch: () -> Unit, openTournament: () -> Unit) {
    Card(
        onClick = openMatch,
        colors = CardDefaults.cardColors(containerColor = forest),
        elevation = CardDefaults.cardElevation(defaultElevation = 3.dp),
        shape = MaterialTheme.shapes.extraLarge,
    ) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                LiveBadge()
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(match.tournamentName, color = Color.White, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, maxLines = 1)
                    Text(match.roundName, color = softGreen, style = MaterialTheme.typography.labelSmall, maxLines = 1)
                }
                Surface(color = Color.White.copy(alpha = 0.1f), shape = MaterialTheme.shapes.small) {
                    Text("ম্যাচ ${match.matchNo}", Modifier.padding(horizontal = 9.dp, vertical = 6.dp), color = Color.White, style = MaterialTheme.typography.labelSmall)
                }
            }

            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LiveTeam(match.teamA ?: "দল ১", Modifier.weight(1f))
                Text("বনাম", color = softGreen, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                LiveTeam(match.teamB ?: "দল ২", Modifier.weight(1f))
            }

            Surface(color = Color.White.copy(alpha = 0.08f), shape = MaterialTheme.shapes.large) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 11.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text("বর্তমান ইনিংস", color = softGreen, style = MaterialTheme.typography.labelSmall)
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(Icons.Default.SportsCricket, null, tint = softGreen, modifier = Modifier.size(14.dp))
                            Text("${match.overs} ওভার", color = Color.White, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    Text(match.score, color = gold, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                }
            }

            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("স্কোরকার্ড দেখুন", color = softGreen, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                    Icon(Icons.Default.ChevronRight, null, tint = softGreen, modifier = Modifier.size(18.dp))
                }
                TextButton(onClick = openTournament, contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)) {
                    Icon(Icons.Default.EmojiEvents, null, tint = gold, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("টুর্নামেন্ট", color = softGreen, style = MaterialTheme.typography.labelMedium)
                }
            }
        }
    }
}

@Composable
private fun LiveTeam(name: String, modifier: Modifier = Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Surface(Modifier.size(38.dp), color = Color.White.copy(alpha = 0.12f), shape = CircleShape) {
            Box(contentAlignment = Alignment.Center) {
                Text(name.take(1), color = gold, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }
        }
        Text(name, color = Color.White, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, maxLines = 2)
    }
}

@Composable
internal fun InfoPanel(title: String, description: String, loading: Boolean, error: String?, retry: () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (loading) CircularProgressIndicator(Modifier.size(24.dp), color = green, strokeWidth = 2.dp)
            else Icon(if (error != null) Icons.Default.CloudOff else Icons.Default.SportsCricket, null, tint = green, modifier = Modifier.size(30.dp))
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = ink)
            Text(description, style = MaterialTheme.typography.bodySmall, color = Color(0xFF69736D))
            if (error != null) TextButton(onClick = retry) { Text("আবার চেষ্টা করুন") }
        }
    }
}

@Composable
internal fun SectionTitle(title: String, action: String? = null, onAction: () -> Unit = {}) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = ink)
        if (action != null) {
            TextButton(onClick = onAction, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)) {
                Text(action, color = green, style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@Composable
internal fun TournamentScreen(
    detail: TournamentDetail?,
    loading: Boolean,
    error: String?,
    retry: () -> Unit,
    onMatch: (String) -> Unit,
    onRegister: () -> Unit,
) {
    if (detail == null) {
        Box(Modifier.fillMaxSize().padding(20.dp), contentAlignment = Alignment.Center) {
            InfoPanel(
                if (error != null) "টুর্নামেন্ট আনা যায়নি" else "টুর্নামেন্ট লোড হচ্ছে",
                error ?: "একটু অপেক্ষা করুন।",
                loading,
                error,
                retry,
            )
        }
        return
    }
    var activeSection by remember(detail.tournament.id) { mutableStateOf("FIXTURES") }
    LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { TournamentHeader(detail.tournament) }
        if (detail.tournament.publicRegistrationOpen) {
            item {
                Button(onClick = onRegister, modifier = Modifier.fillMaxWidth()) {
                    Text("এই টুর্নামেন্টে দল নিবন্ধন")
                }
            }
        }
        item {
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = activeSection == "FIXTURES",
                    onClick = { activeSection = "FIXTURES" },
                    label = { Text("সূচি ও দল") },
                )
                if (detail.hubStats?.pointsTable?.any { it.standings.isNotEmpty() } == true) {
                    FilterChip(
                        selected = activeSection == "POINTS",
                        onClick = { activeSection = "POINTS" },
                        label = { Text("পয়েন্ট টেবিল") },
                    )
                }
                if (detail.hubStats != null || detail.hubStatsError != null) {
                    FilterChip(
                        selected = activeSection == "LEADERBOARDS",
                        onClick = { activeSection = "LEADERBOARDS" },
                        label = { Text("লিডারবোর্ড") },
                    )
                }
            }
        }
        when (activeSection) {
            "POINTS" -> {
                val stats = detail.hubStats
                if (stats == null) {
                    item {
                        InfoPanel(
                            "পয়েন্ট টেবিল আনা যায়নি",
                            detail.hubStatsError ?: "আবার চেষ্টা করুন।",
                            false,
                            detail.hubStatsError,
                            retry,
                        )
                    }
                } else {
                    item { TournamentPointsTable(stats) }
                }
            }
            "LEADERBOARDS" -> {
                val stats = detail.hubStats
                if (stats == null) {
                    item {
                        InfoPanel(
                            "লিডারবোর্ড আনা যায়নি",
                            detail.hubStatsError ?: "আবার চেষ্টা করুন।",
                            false,
                            detail.hubStatsError,
                            retry,
                        )
                    }
                } else {
                    item { TournamentLeaderboards(stats) }
                }
            }
            else -> {
                item { SectionTitle("দল (${detail.teams.size})") }
                item {
                    if (detail.teams.isEmpty()) InfoPanel("কোনো দল যোগ হয়নি", "দল অনুমোদন হলে এখানে দেখা যাবে।", false, null, retry)
                    else TeamsCard(detail.teams)
                }
                item { SectionTitle("ফিক্সচার (${detail.fixtures.size})") }
                if (detail.fixtures.isEmpty()) {
                    item { InfoPanel("ফিক্সচার তৈরি হয়নি", "ম্যাচ সাজানো হলে এখানে দেখা যাবে।", false, null, retry) }
                } else {
                    items(detail.fixtures, key = { "fixture-${it.id}" }) { FixtureRow(it) { onMatch(it.id) } }
                }
            }
        }
    }
}

@Composable
private fun TournamentPointsTable(stats: TournamentHubStats) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (stats.pointsTable.isEmpty() || stats.pointsTable.all { it.standings.isEmpty() }) {
            InfoPanel("পয়েন্ট টেবিল নেই", "ম্যাচের ফলাফল যোগ হলে টেবিল তৈরি হবে।", false, null) {}
            return@Column
        }
        stats.pointsTable.forEach { group ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(group.formattedGroupName, color = forest, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("দল", Modifier.weight(1f), color = muted, style = MaterialTheme.typography.labelSmall)
                        Text("ম্যাচ", Modifier.width(42.dp), textAlign = TextAlign.Center, color = muted, style = MaterialTheme.typography.labelSmall)
                        Text("জয়/হার", Modifier.width(58.dp), textAlign = TextAlign.Center, color = muted, style = MaterialTheme.typography.labelSmall)
                        Text("পয়েন্ট", Modifier.width(48.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                        Text("NRR", Modifier.width(58.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                    }
                    group.standings.forEach { standing ->
                        HorizontalDivider()
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                                Text("${standing.rank}.", color = green, fontWeight = FontWeight.Bold, modifier = Modifier.width(24.dp))
                                Column {
                                    Text(standing.teamName, color = ink, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                    Text(standing.shortName, color = muted, style = MaterialTheme.typography.labelSmall)
                                }
                            }
                            Text(standing.played.toString(), Modifier.width(42.dp), textAlign = TextAlign.Center, color = ink)
                            Text("${standing.won}/${standing.lost}", Modifier.width(58.dp), textAlign = TextAlign.Center, color = ink)
                            Text(standing.points.toString(), Modifier.width(48.dp), textAlign = TextAlign.End, color = forest, fontWeight = FontWeight.Bold)
                            Text(standing.formattedNrr, Modifier.width(58.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TournamentLeaderboards(stats: TournamentHubStats) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        stats.leaderboards.forEach { category -> LeaderboardCategoryCard(category) }
    }
}

@Composable
private fun LeaderboardCategoryCard(category: LeaderboardCategory) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(category.title, color = forest, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            if (category.entries.isEmpty()) {
                Text("এখনো কোনো পরিসংখ্যান নেই।", color = muted, style = MaterialTheme.typography.bodySmall)
            } else {
                category.entries.forEach { player ->
                    HorizontalDivider()
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("${player.rank}.", Modifier.width(28.dp), color = green, fontWeight = FontWeight.Bold)
                        Column(Modifier.weight(1f)) {
                            Text(player.playerName, color = ink, fontWeight = FontWeight.SemiBold, maxLines = 1)
                            Text(player.teamName, color = muted, style = MaterialTheme.typography.labelSmall)
                            Text(player.detail, color = muted, style = MaterialTheme.typography.labelSmall)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(player.value, color = forest, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                            if (player.hasPartialStats) Text("*", color = gold, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TournamentHeader(tournament: Tournament) {
    Surface(color = forest, shape = MaterialTheme.shapes.extraLarge) {
        Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(tournament.name, Modifier.weight(1f), color = Color.White, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                if (tournament.liveMatchCount > 0) LiveBadge()
            }
            Text("${formatName(tournament.format)} • ${tournament.teamCount} দল", color = softGreen, style = MaterialTheme.typography.bodyMedium)
            val place = listOfNotNull(tournament.upazila, tournament.district, tournament.groundName).joinToString(" • ")
            if (place.isNotBlank()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.LocationOn, null, tint = gold, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(place, color = Color(0xFFD1E8D8), style = MaterialTheme.typography.bodySmall)
                }
            }
            formatDate(tournament.startDate)?.let { date ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.CalendarMonth, null, tint = gold, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("শুরু: $date", color = Color(0xFFD1E8D8), style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun TeamsCard(teams: List<TournamentTeam>) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            teams.forEach { team ->
                var expanded by remember(team.id) { mutableStateOf(false) }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Card(
                        onClick = { expanded = !expanded },
                        colors = CardDefaults.cardColors(containerColor = canvas),
                        shape = MaterialTheme.shapes.medium,
                    ) {
                        Row(
                            Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Default.Groups, null, tint = green, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Column(Modifier.weight(1f)) {
                                Text(team.name, style = MaterialTheme.typography.bodyMedium, color = ink, maxLines = 1)
                                Text(
                                    "${team.squad.size} জন স্কোয়াডে",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = muted,
                                )
                            }
                            Icon(
                                if (expanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                                contentDescription = if (expanded) "স্কোয়াড বন্ধ করুন" else "স্কোয়াড দেখুন",
                                tint = muted,
                            )
                        }
                    }
                    if (expanded) {
                        if (team.squad.isEmpty()) {
                            Text(
                                "এই দলের খেলোয়াড় তালিকা প্রকাশ করা হয়নি।",
                                Modifier.padding(start = 8.dp),
                                style = MaterialTheme.typography.bodySmall,
                                color = muted,
                            )
                        } else {
                            team.squad.forEach { player ->
                                Row(
                                    Modifier.fillMaxWidth().padding(start = 8.dp, end = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        player.jerseyNo?.toString() ?: "—",
                                        Modifier.width(32.dp),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = green,
                                        fontWeight = FontWeight.Bold,
                                    )
                                    Column(Modifier.weight(1f)) {
                                        Text(
                                            buildString {
                                                append(player.name)
                                                if (player.isCaptain) append(" • অধিনায়ক")
                                            },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = ink,
                                        )
                                        Text(
                                            buildString {
                                                append(formatPlayerRole(player.role))
                                                player.khelaghorId?.let { append(" • $it") }
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = muted,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun FixtureRow(fixture: Fixture, onOpen: () -> Unit) {
    Card(onClick = onOpen, colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("ম্যাচ ${fixture.matchNo}", style = MaterialTheme.typography.labelMedium, color = muted)
                Spacer(Modifier.width(8.dp))
                Text(fixture.roundName.ifBlank { "রাউন্ড" }, Modifier.weight(1f), style = MaterialTheme.typography.labelMedium, color = muted, maxLines = 1)
                if (fixture.status == "LIVE") LiveBadge() else StatusChip(fixture.status)
            }
            Text(
                "${fixture.teamA ?: "দল ১"}  বনাম  ${fixture.teamB ?: "দল ২"}",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = ink,
                maxLines = 2,
            )
            val meta = listOfNotNull(fixture.groundName, formatDate(fixture.scheduledAt)).joinToString(" • ")
            if (meta.isNotBlank()) Text(meta, style = MaterialTheme.typography.bodySmall, color = muted, maxLines = 1)
        }
    }
}

@Composable
private fun StatusChip(status: String) {
    val colors = when (status.uppercase()) {
        "COMPLETED" -> green to softGreenSurface
        "WALKOVER", "ABANDONED" -> muted to Color(0xFFEDF0ED)
        else -> muted to Color(0xFFF1F3F0)
    }
    Surface(color = colors.second, shape = MaterialTheme.shapes.small) {
        Text(
            formatStatus(status),
            Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
            color = colors.first,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
        )
    }
}

@Composable
internal fun ScoreScreen(score: LiveScore?, loading: Boolean, error: String?, retry: () -> Unit) {
    if (score == null) {
        Box(Modifier.fillMaxSize().padding(20.dp), contentAlignment = Alignment.Center) {
            InfoPanel(
                if (error != null) "স্কোর আনা যায়নি" else "লাইভ স্কোর লোড হচ্ছে…",
                error ?: "কিছুক্ষণের মধ্যে স্কোর হালনাগাদ হবে।",
                loading,
                error,
                retry,
            )
        }
        return
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Surface(color = forest, shape = MaterialTheme.shapes.extraLarge) {
            Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(score.tournamentName, color = Color.White, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, maxLines = 2)
                    Text(
                        listOfNotNull(score.roundName.takeIf(String::isNotBlank), formatStatus(score.status), score.venue).joinToString(" • "),
                        color = softGreen,
                        style = MaterialTheme.typography.labelSmall,
                    )
                }
                ScoreRow(score.teamA, score.scoreA)
                ScoreRow(score.teamB, score.scoreB)
                score.resultText?.let { Text(it, color = gold, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold) }
                score.momPlayerName?.let { Text("ম্যান অব দ্য ম্যাচ: $it", color = softGreen, style = MaterialTheme.typography.bodySmall) }
            }
        }
        score.chase?.let { chase ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text("রান তাড়া", color = forest, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text("লক্ষ্য ${chase.target} • দরকার ${chase.requiredRuns} রান, ${chase.ballsRemaining} বল", color = ink)
                    chase.requiredRunRate?.let { Text("প্রয়োজনীয় রান রেট ${"%.2f".format(it)}", color = muted) }
                }
            }
        }
        score.currentBatters?.let { batters ->
            if (batters.striker != null || batters.nonStriker != null) {
                Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("ক্রিজে", color = forest, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        batters.striker?.let { Text("${it.name}*: ${it.runs} (${it.balls})", color = ink) }
                        batters.nonStriker?.let { Text("${it.name}: ${it.runs} (${it.balls})", color = ink) }
                        score.currentBowler?.let {
                            HorizontalDivider()
                            Text("বোলার: ${it.name} • ${it.overs} ওভার • ${it.wickets}/${it.runsConceded}", color = muted)
                        }
                    }
                }
            }
        }
        val ballsToShow = score.liveOver?.balls?.takeIf { it.isNotEmpty() } ?: score.recentBalls
        if (ballsToShow.isNotEmpty()) {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                    Text(
                        score.liveOver?.let { "চলতি ওভার • ${it.overNo + 1}" } ?: "সাম্প্রতিক বল",
                        color = forest,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        ballsToShow.forEach { ball ->
                            Surface(
                                color = when {
                                    ball.isWicket -> liveRedSurface
                                    ball.isBoundary -> softGreenSurface
                                    else -> Color(0xFFF1F3F0)
                                },
                                shape = CircleShape,
                            ) {
                                Text(
                                    ball.label,
                                    Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                    color = when {
                                        ball.isWicket -> liveRedInk
                                        ball.isBoundary -> green
                                        else -> ink
                                    },
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }
                }
            }
        }
        score.innings.forEach { MatchInningsCard(it) }
        Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
            Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Sync, null, tint = green, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("প্রতি ১২ সেকেন্ডে স্বয়ংক্রিয় হালনাগাদ", style = MaterialTheme.typography.bodySmall, color = muted)
            }
        }
        OutlinedButton(onClick = retry, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Default.Refresh, null)
            Spacer(Modifier.width(6.dp))
            Text("এখনই হালনাগাদ করুন")
        }
    }
}

@Composable
private fun MatchInningsCard(innings: MatchInningsScorecard) {
    val summary = innings.summary ?: return
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    innings.battingTeam?.name ?: "ইনিংস ${summary.inningsNo}",
                    color = forest,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                Text(summary.formattedScore, color = green, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
            }
            if (innings.batters.isNotEmpty()) {
                HorizontalDivider()
                Text("ব্যাটিং", color = forest, fontWeight = FontWeight.Bold)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("খেলোয়াড়", Modifier.weight(1f), color = muted, style = MaterialTheme.typography.labelSmall)
                    Text("রান", color = muted, style = MaterialTheme.typography.labelSmall)
                    Text("বল", Modifier.width(34.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                    Text("৪/৬", Modifier.width(42.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                    Text("SR", Modifier.width(48.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                }
                innings.batters.forEach { batter ->
                    Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(batter.playerName, Modifier.weight(1f), color = ink, maxLines = 1, style = MaterialTheme.typography.bodySmall)
                            Text(batter.runs.toString(), color = ink, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                            Text(batter.ballsFaced.toString(), Modifier.width(34.dp), textAlign = TextAlign.End, color = ink, style = MaterialTheme.typography.bodySmall)
                            Text("${batter.fours}/${batter.sixes}", Modifier.width(42.dp), textAlign = TextAlign.End, color = ink, style = MaterialTheme.typography.bodySmall)
                            Text("%.1f".format(batter.strikeRate), Modifier.width(48.dp), textAlign = TextAlign.End, color = ink, style = MaterialTheme.typography.bodySmall)
                        }
                        batter.dismissalText?.takeIf(String::isNotBlank)?.let {
                            Text(it, color = muted, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
            if (innings.bowlers.isNotEmpty()) {
                HorizontalDivider()
                Text("বোলিং", color = forest, fontWeight = FontWeight.Bold)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("বোলার", Modifier.weight(1f), color = muted, style = MaterialTheme.typography.labelSmall)
                    Text("ওভার", Modifier.width(42.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                    Text("রান", Modifier.width(38.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                    Text("উইকেট", Modifier.width(44.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                    Text("Econ", Modifier.width(48.dp), textAlign = TextAlign.End, color = muted, style = MaterialTheme.typography.labelSmall)
                }
                innings.bowlers.forEach { bowler ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(bowler.playerName, Modifier.weight(1f), color = ink, maxLines = 1, style = MaterialTheme.typography.bodySmall)
                        Text(bowler.overs, Modifier.width(42.dp), textAlign = TextAlign.End, color = ink, style = MaterialTheme.typography.bodySmall)
                        Text(bowler.runsConceded.toString(), Modifier.width(38.dp), textAlign = TextAlign.End, color = ink, style = MaterialTheme.typography.bodySmall)
                        Text("${bowler.wickets}-${bowler.maidens}", Modifier.width(44.dp), textAlign = TextAlign.End, color = ink, style = MaterialTheme.typography.bodySmall)
                        Text("%.1f".format(bowler.economy), Modifier.width(48.dp), textAlign = TextAlign.End, color = ink, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
private fun ScoreRow(team: String, runs: String) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(team, Modifier.weight(1f), color = Color.White, fontWeight = FontWeight.SemiBold, maxLines = 1)
        Text(runs, color = gold, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
    }
}

@Composable
internal fun ProfileScreen(
    account: MobileAccount?, loading: Boolean, error: String?, onSignIn: () -> Unit,
    onSignOut: () -> Unit, onRetry: () -> Unit, onTournament: (String) -> Unit,
) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Surface(color = forest, shape = MaterialTheme.shapes.extraLarge) {
            Column(Modifier.fillMaxWidth().padding(22.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if (account == null) "খেলাঘর-এ স্বাগতম" else "আয়োজক প্রোফাইল", color = Color.White, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text(if (account == null) "আপনার টুর্নামেন্টগুলো এক জায়গায় পরিচালনা করুন।" else "আপনার Google অ্যাকাউন্টের সঙ্গে যুক্ত টুর্নামেন্টগুলো এখানে।", color = Color(0xFFD1E8D8), style = MaterialTheme.typography.bodyMedium)
            }
        }
        if (account == null) {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
                Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.VerifiedUser, null, tint = green, modifier = Modifier.size(24.dp)); Spacer(Modifier.width(10.dp))
                        Column { Text("আয়োজক হিসেবে লগইন", style = MaterialTheme.typography.titleMedium, color = ink, fontWeight = FontWeight.Bold); Text("Google অ্যাকাউন্ট দিয়ে নিরাপদে প্রবেশ করুন", style = MaterialTheme.typography.bodySmall, color = muted) }
                    }
                    if (error != null) Text(error, color = liveRedInk, style = MaterialTheme.typography.bodySmall)
                    Button(onClick = onSignIn, enabled = !loading, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp), colors = ButtonDefaults.buttonColors(containerColor = forest), shape = MaterialTheme.shapes.large) {
                        if (loading) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp) else Icon(Icons.Default.AccountCircle, null)
                        Spacer(Modifier.width(8.dp)); Text(if (loading) "প্রবেশ করা হচ্ছে…" else "Google দিয়ে লগইন করুন", fontWeight = FontWeight.Bold)
                    }
                }
            }
            ProfileRow(Icons.Default.SportsCricket, "লাইভ স্কোর", "চলমান ম্যাচের স্কোর প্রতি ১২ সেকেন্ডে হালনাগাদ হয়।")
            ProfileRow(Icons.Default.EmojiEvents, "টুর্নামেন্ট", "পাবলিক টুর্নামেন্ট, দল ও ফিক্সচার লগইন ছাড়াই দেখুন।")
            return
        }
        Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
            Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Surface(color = softGreenSurface, shape = CircleShape, modifier = Modifier.size(48.dp)) { Box(contentAlignment = Alignment.Center) { Icon(Icons.Default.Person, null, tint = forest, modifier = Modifier.size(26.dp)) } }
                Spacer(Modifier.width(12.dp))
                Column { Text(account.user.name, style = MaterialTheme.typography.titleMedium, color = ink, fontWeight = FontWeight.Bold); Text(account.user.email.orEmpty(), style = MaterialTheme.typography.bodySmall, color = muted); Text("আয়োজক", style = MaterialTheme.typography.labelSmall, color = green, fontWeight = FontWeight.Bold) }
            }
        }
        SectionTitle("আমার টুর্নামেন্ট", "${account.tournaments.size}টি")
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = green)
        if (error != null) InfoPanel("তথ্য আনা যায়নি", error, false, error, onRetry)
        else if (account.tournaments.isEmpty()) InfoPanel("এখনো কোনো টুর্নামেন্ট নেই", "শুধু সক্রিয় OWNER টুর্নামেন্ট এখানে দেখা যাবে।", false, null, onRetry)
        else account.tournaments.forEach { OrganizerTournamentRow(it, onTournament) }
        OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp), colors = ButtonDefaults.outlinedButtonColors(contentColor = liveRedInk)) {
            Icon(Icons.AutoMirrored.Filled.Logout, null); Spacer(Modifier.width(8.dp)); Text("লগআউট", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun OrganizerTournamentRow(tournament: OrganizerTournament, onTournament: (String) -> Unit) {
    Card(onClick = { onTournament(tournament.slug) }, colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.EmojiEvents, null, tint = green)
                Spacer(Modifier.width(9.dp))
                Text(tournament.name, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, color = ink, fontWeight = FontWeight.Bold, maxLines = 2)
                if (tournament.liveMatchCount > 0) LiveBadge()
            }
            Text("${formatName(tournament.format)} • ${tournament.teamCount} দল • ${tournament.matchCount} ম্যাচ", style = MaterialTheme.typography.bodySmall, color = muted)
            val place = listOfNotNull(tournament.upazila, tournament.district).joinToString(" • ")
            if (place.isNotBlank()) Text(place, style = MaterialTheme.typography.bodySmall, color = muted)
        }
    }
}

@Composable
private fun ProfileRow(icon: ImageVector, title: String, description: String) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = MaterialTheme.shapes.large) {
        Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = green, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(12.dp))
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = ink)
                Text(description, style = MaterialTheme.typography.bodySmall, color = muted)
            }
        }
    }
}
