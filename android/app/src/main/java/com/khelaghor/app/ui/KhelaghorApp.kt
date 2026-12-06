package com.khelaghor.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.ui.platform.LocalContext
import com.khelaghor.app.data.GoogleSignIn
import com.khelaghor.app.data.MobileAccount
import com.khelaghor.app.data.MobileSessionTokens
import com.khelaghor.app.data.SecureTokenStore
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.khelaghor.app.data.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private enum class Tab(val label: String, val icon: androidx.compose.ui.graphics.vector.ImageVector) {
    HOME("হোম", Icons.Default.Home), TOURNAMENTS("টুর্নামেন্ট", Icons.Default.EmojiEvents), LIVE("লাইভ স্কোর", Icons.Default.SportsCricket), ORGANIZER("আয়োজক", Icons.Default.ManageAccounts), PROFILE("প্রোফাইল", Icons.Default.Person)
}

@Composable
fun KhelaghorApp(baseUrl: String) {
    val api = remember { KhelaghorRepository() }
    val context = LocalContext.current
    val tokenStore = remember { SecureTokenStore(context) }
    val googleSignIn = remember { GoogleSignIn(context) }
    var mobileTokens by remember { mutableStateOf(tokenStore.load()) }
    var mobileAccount by remember { mutableStateOf<MobileAccount?>(null) }
    var accountLoading by remember { mutableStateOf(false) }
    var accountError by remember { mutableStateOf<String?>(null) }
    var accountRetry by remember { mutableIntStateOf(0) }
    var tab by remember { mutableStateOf(Tab.HOME) }; var slug by remember { mutableStateOf<String?>(null) }; var matchId by remember { mutableStateOf<String?>(null) }
    var showRegistration by remember { mutableStateOf(false) }
    var showCaptainSquad by remember { mutableStateOf(false) }
    var showPlayerJoin by remember { mutableStateOf(false) }
    var showPlayerPassport by remember { mutableStateOf(false) }
    var tournaments by remember { mutableStateOf(emptyList<Tournament>()) }; var matches by remember { mutableStateOf(emptyList<LiveMatch>()) }
    var detail by remember { mutableStateOf<TournamentDetail?>(null) }; var score by remember { mutableStateOf<LiveScore?>(null) }
    var loading by remember { mutableStateOf(false) }; var error by remember { mutableStateOf<String?>(null) }
    var query by remember { mutableStateOf("") }; var completed by remember { mutableStateOf(false) }; val scope = rememberCoroutineScope()
    fun refresh() { scope.launch {
        loading = true; error = null
        val currentSlug = slug; val currentMatch = matchId
        when {
            currentSlug != null -> api.tournament(currentSlug).also { detail = it.data; error = it.error }
            currentMatch != null -> api.liveScore(currentMatch).also { score = it.data; error = it.error }
            tab == Tab.LIVE -> api.liveMatches().also { matches = it.data.orEmpty(); error = it.error }
            tab == Tab.HOME -> {
                val public = api.tournaments(query, if (completed) "COMPLETED" else "ONGOING")
                val live = api.liveMatches()
                tournaments = public.data.orEmpty(); matches = live.data.orEmpty()
                error = public.error ?: live.error
            }
            else -> api.tournaments(query, if (completed) "COMPLETED" else "ONGOING").also { tournaments = it.data.orEmpty(); error = it.error }
        }; loading = false
    } }
    LaunchedEffect(tab, slug, matchId, query, completed) { refresh() }
    LaunchedEffect(tab, mobileTokens != null, accountRetry) {
        if (tab == Tab.PROFILE && mobileTokens != null) {
            accountLoading = true
            accountError = null
            val tokens = mobileTokens
            val result = api.mobileAccount(tokens!!.accessToken, tokens.refreshToken) { rotated ->
                val updated = com.khelaghor.app.data.StoredMobileTokens(rotated.accessToken, rotated.refreshToken, System.currentTimeMillis() + rotated.expiresIn * 1000)
                tokenStore.save(rotated)
                mobileTokens = updated
            }
            mobileAccount = result.data ?: mobileAccount
            accountError = result.error
            if (result.error?.contains("401") == true || result.error?.contains("expired", ignoreCase = true) == true) {
                tokenStore.clear(); mobileTokens = null; mobileAccount = null
            }
            accountLoading = false
        }
    }
    fun signInOrganizer() { scope.launch {
        accountLoading = true; accountError = null
        try {
            val nonceResult = api.mobileNonce()
            val nonce = nonceResult.data ?: error(nonceResult.error ?: "সাইন-ইন শুরু করা যায়নি")
            val idToken = googleSignIn.getIdToken(nonce)
            val result = api.mobileSignIn(idToken, nonce)
            val signedIn = result.data
            if (signedIn == null) accountError = result.error
            else {
                tokenStore.save(signedIn.second)
                mobileTokens = com.khelaghor.app.data.StoredMobileTokens(signedIn.second.accessToken, signedIn.second.refreshToken, System.currentTimeMillis() + signedIn.second.expiresIn * 1000)
                mobileAccount = MobileAccount(signedIn.first, emptyList())
            }
        } catch (error: Exception) {
            accountError = error.message?.takeIf(String::isNotBlank) ?: "Google লগইন সম্পন্ন করা যায়নি।"
        }
        accountLoading = false
    } }
    fun signOutOrganizer() { scope.launch {
        val current = mobileTokens
        if (current != null) api.mobileLogout(current.refreshToken)
        tokenStore.clear(); mobileTokens = null; mobileAccount = null; accountError = null
    } }
    LaunchedEffect(matchId) { if (matchId != null) while (true) { delay(12_000); api.liveScore(matchId!!).data?.let { score = it } } }
    BackHandler(slug != null || matchId != null || showRegistration || showCaptainSquad || showPlayerJoin || showPlayerPassport) {
        when {
            showRegistration -> showRegistration = false
            showCaptainSquad -> showCaptainSquad = false
            showPlayerJoin -> showPlayerJoin = false
            showPlayerPassport -> showPlayerPassport = false
            matchId != null -> matchId = null
            else -> slug = null
        }
    }
    MaterialTheme(colorScheme = lightColorScheme(primary = green, background = canvas, surface = Color.White)) {
        Scaffold(containerColor = canvas,
                topBar = {
                    TopBar(
                        when {
                            showRegistration -> "দল নিবন্ধন"
                            showCaptainSquad -> "ক্যাপ্টেন স্কোয়াড"
                            showPlayerJoin -> "খেলোয়াড় যোগ দিন"
                            showPlayerPassport -> "প্লেয়ার পাসপোর্ট"
                            slug != null -> detail?.tournament?.name ?: "টুর্নামেন্ট"
                            matchId != null -> "লাইভ স্কোর"
                            else -> "খেলাঘর"
                        },
                        slug != null || matchId != null || showRegistration || showCaptainSquad || showPlayerJoin || showPlayerPassport,
                        {
                            when {
                                showRegistration -> showRegistration = false
                                showCaptainSquad -> showCaptainSquad = false
                                showPlayerJoin -> showPlayerJoin = false
                                showPlayerPassport -> showPlayerPassport = false
                                matchId != null -> matchId = null
                                else -> slug = null
                            }
                        },
                        ::refresh,
                    )
                },
                bottomBar = { if (slug == null && matchId == null && !showRegistration && !showCaptainSquad && !showPlayerJoin && !showPlayerPassport) NavigationBar(containerColor = Color.White) { Tab.entries.forEach { item -> NavigationBarItem(tab == item, { tab = item }, icon = { Icon(item.icon, item.label) }, label = { Text(item.label) }, colors = NavigationBarItemDefaults.colors(selectedIconColor = green, selectedTextColor = green, indicatorColor = Color(0xFFE5F3EA))) } } }
            ) { padding ->
                Box(Modifier.fillMaxSize().padding(padding)) {
                    when {
                        showPlayerPassport -> PlayerPassportScreen(
                            api = api,
                            tokens = mobileTokens,
                            onSignIn = ::signInOrganizer,
                            onTokensRotated = { rotated ->
                                tokenStore.save(rotated)
                                mobileTokens = com.khelaghor.app.data.StoredMobileTokens(
                                    rotated.accessToken,
                                    rotated.refreshToken,
                                    System.currentTimeMillis() + rotated.expiresIn * 1000,
                                )
                            },
                            onBack = { showPlayerPassport = false },
                        )
                        showPlayerJoin -> PlayerJoinScreen(api = api, onBack = { showPlayerJoin = false })
                        showCaptainSquad -> CaptainSquadScreen(
                            api = api,
                            onBack = { showCaptainSquad = false },
                        )
                        showRegistration && slug != null -> PublicTeamRegistrationScreen(
                            tournamentSlug = slug.orEmpty(),
                            tournamentName = detail?.tournament?.name.orEmpty(),
                            api = api,
                            onBack = { showRegistration = false },
                            onSubmitted = {
                                showRegistration = false
                                refresh()
                            },
                        )
                        slug != null -> TournamentScreen(detail, loading, error, ::refresh, { matchId = it }) {
                            showRegistration = true
                        }
                        matchId != null -> ScoreScreen(score, loading, error, ::refresh)
                        tab == Tab.HOME -> HomeScreen(
                            tournaments.take(4), matches.take(3), loading, error, ::refresh,
                            { tab = Tab.TOURNAMENTS }, { tab = Tab.LIVE }, { slug = it }, { matchId = it },
                            { showCaptainSquad = true }, { showPlayerJoin = true }, { showPlayerPassport = true },
                        )
                        tab == Tab.TOURNAMENTS -> DirectoryScreen(tournaments, loading, error, query, completed, { query = it }, { completed = it }, ::refresh) { slug = it }
                        tab == Tab.LIVE -> LiveScreen(matches, loading, error, ::refresh, { matchId = it }, { slug = it })
                        tab == Tab.ORGANIZER -> OrganizerScreen(
                            mobileTokens,
                            onTokensRotated = { rotated ->
                                tokenStore.save(rotated)
                                mobileTokens = com.khelaghor.app.data.StoredMobileTokens(
                                    rotated.accessToken,
                                    rotated.refreshToken,
                                    System.currentTimeMillis() + rotated.expiresIn * 1000,
                                )
                            },
                            onSignIn = { tab = Tab.PROFILE },
                        )
                        else -> ProfileScreen(mobileAccount, accountLoading, accountError, ::signInOrganizer, ::signOutOrganizer, { accountRetry++ }) { slug = it }
                    }
            }
        }
    }
}
