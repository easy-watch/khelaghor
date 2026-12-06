package com.khelaghor.app.data

import com.khelaghor.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private class ApiHttpException(val statusCode: Int, message: String) : IllegalStateException(message)

class KhelaghorRepository(
    private val baseUrl: String = BuildConfig.API_BASE_URL,
) {
    suspend fun mobileNonce(): ApiResult<String> = request {
        get("api/mobile/auth/nonce").getString("nonce")
    }

    suspend fun mobileSignIn(idToken: String, nonce: String): ApiResult<Pair<MobileUser, MobileSessionTokens>> = request {
        val root = post("api/mobile/auth/sign-in", JSONObject().put("idToken", idToken).put("nonce", nonce))
        root.getJSONObject("user").toMobileUser() to root.toMobileTokens()
    }

    suspend fun mobileRefresh(refreshToken: String): ApiResult<MobileSessionTokens> = request {
        post("api/mobile/auth/refresh", JSONObject().put("refreshToken", refreshToken)).toMobileTokens()
    }

    suspend fun mobileLogout(refreshToken: String) {
        runCatching { withContext(Dispatchers.IO) { post("api/mobile/auth/logout", JSONObject().put("refreshToken", refreshToken)) } }
    }

    suspend fun mobileAccount(accessToken: String, refreshToken: String, onTokensRotated: (MobileSessionTokens) -> Unit): ApiResult<MobileAccount> = request {
        val root = try {
            getAuthenticated("api/mobile/me", accessToken)
        } catch (error: ApiHttpException) {
            if (error.statusCode != 401) throw error
            val rotated = post("api/mobile/auth/refresh", JSONObject().put("refreshToken", refreshToken)).toMobileTokens()
            onTokensRotated(rotated)
            getAuthenticated("api/mobile/me", rotated.accessToken)
        }
        val rows = root.optJSONArray("tournaments") ?: JSONArray()
        val tournaments = buildList {
            for (index in 0 until rows.length()) {
                val row = rows.getJSONObject(index)
                add(OrganizerTournament(
                    id = row.getString("id"), slug = row.getString("slug"), name = row.getString("name"),
                    format = row.optString("format"), status = row.optString("status"),
                    district = row.nullableString("district"), upazila = row.nullableString("upazila"),
                    groundName = row.nullableString("groundName"), startDate = row.nullableString("startDate"),
                    teamCount = row.optInt("teamCount"), matchCount = row.optInt("matchCount"), liveMatchCount = row.optInt("liveMatchCount"),
                ))
            }
        }
        MobileAccount(root.getJSONObject("user").toMobileUser(), tournaments)
    }

    suspend fun tournaments(query: String = "", status: String = "ONGOING"): ApiResult<List<Tournament>> = request {
        val path = buildString {
            append("api/public/tournaments?limit=60&status=$status")
            if (query.isNotBlank()) append("&q=${java.net.URLEncoder.encode(query.trim(), "UTF-8")}")
        }
        val rows = get(path).getJSONArray("tournaments")
        buildList { for (index in 0 until rows.length()) add(rows.getJSONObject(index).toTournament()) }
    }

    suspend fun tournament(slug: String): ApiResult<TournamentDetail> = request {
        val root = get("api/public/tournaments/${encodePathSegment(slug)}")
        val tournament = root.toTournament()
        val teamsJson = root.optJSONArray("teams") ?: JSONArray()
        val fixturesJson = root.optJSONArray("matches") ?: JSONArray()
        val teams = buildList { for (index in 0 until teamsJson.length()) add(teamsJson.getJSONObject(index).optString("name")) }
        val fixtures = buildList {
            for (index in 0 until fixturesJson.length()) {
                val row = fixturesJson.getJSONObject(index)
                add(Fixture(
                    id = row.getString("id"), matchNo = row.optInt("matchNo"),
                    roundName = row.optString("roundName"),
                    teamA = row.nullableString("teamAName"),
                    teamB = row.nullableString("teamBName"),
                    status = row.optString("status"), groundName = row.nullableString("groundName"),
                    scheduledAt = row.nullableString("scheduledAt"),
                ))
            }
        }
        TournamentDetail(
            tournament = tournament.copy(
                teamCount = teams.size,
                liveMatchCount = fixtures.count { it.status == "LIVE" },
            ),
            teams = teams,
            fixtures = fixtures,
        )
    }

    suspend fun liveMatches(): ApiResult<List<LiveMatch>> = request {
        val rows = get("api/public/live-matches?limit=40").getJSONArray("matches")
        buildList { for (index in 0 until rows.length()) add(rows.getJSONObject(index).toLiveMatch()) }
    }

    suspend fun liveScore(matchId: String): ApiResult<LiveScore> = request {
        get("api/public/matches/${encodePathSegment(matchId)}/live").toLiveScore()
    }

    private suspend fun <T> request(block: suspend () -> T): ApiResult<T> = try {
        ApiResult(data = withContext(Dispatchers.IO) { block() })
    } catch (error: Exception) {
        ApiResult(error = error.message?.takeIf(String::isNotBlank) ?: "নেটওয়ার্কে সমস্যা হয়েছে। আবার চেষ্টা করুন।")
    }

    private fun post(path: String, payload: JSONObject): JSONObject = requestJson(path, "POST", payload, null)

    private fun getAuthenticated(path: String, accessToken: String): JSONObject = requestJson(path, "GET", null, accessToken)

    private fun postAuthenticated(path: String, payload: JSONObject, accessToken: String): JSONObject = requestJson(path, "POST", payload, accessToken)

    private fun requestJson(path: String, method: String, payload: JSONObject?, accessToken: String?): JSONObject {
        val connection = URL(baseUrl.trimEnd('/') + "/" + path).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.connectTimeout = 12_000
        connection.readTimeout = 15_000
        connection.setRequestProperty("Accept", "application/json")
        connection.setRequestProperty("Content-Type", "application/json")
        connection.setRequestProperty("User-Agent", "Khelaghor-Android/2.0")
        accessToken?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
        if (payload != null) {
            connection.doOutput = true
            connection.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(payload.toString()) }
        }
        try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val json = runCatching { JSONObject(body) }.getOrNull()
                val codeKey = json?.optString("code")
                val message = json?.optString("error")
                val detail = if (codeKey == "ACCOUNT_LINK_REQUIRES_WEB_LOGIN") "এই ইমেইল আগে ওয়েব অ্যাকাউন্টে যুক্ত। নিরাপদে লিংক করতে ওয়েবসাইটে একবার লগইন করুন।" else message
                throw ApiHttpException(code, "[$code] ${detail?.takeIf(String::isNotBlank) ?: "সার্ভার থেকে তথ্য পাওয়া যায়নি"}")
            }
            return JSONObject(body)
        } finally {
            connection.disconnect()
        }
    }

    private fun JSONObject.toMobileUser() = MobileUser(
        id = getString("id"), name = optString("name"), email = nullableString("email"), avatarUrl = nullableString("avatarUrl"),
    )

    private fun JSONObject.toMobileTokens() = MobileSessionTokens(
        accessToken = getString("accessToken"), refreshToken = getString("refreshToken"), expiresIn = optLong("expiresIn", 900),
    )

    private fun get(path: String): JSONObject {
        val connection = URL(baseUrl.trimEnd('/') + "/" + path).openConnection() as HttpURLConnection
        connection.requestMethod = "GET"
        connection.connectTimeout = 12_000
        connection.readTimeout = 15_000
        connection.setRequestProperty("Accept", "application/json")
        connection.setRequestProperty("User-Agent", "Khelaghor-Android/2.0")
        try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val message = runCatching { JSONObject(body).optString("error") }.getOrNull()
                throw IllegalStateException(message?.takeIf(String::isNotBlank) ?: "সার্ভার থেকে তথ্য পাওয়া যায়নি ($code)")
            }
            return JSONObject(body)
        } finally {
            connection.disconnect()
        }
    }

    private fun JSONObject.toTournament(): Tournament {
        val source = optJSONObject("tournament") ?: this
        return Tournament(
        id = getString("id"), slug = getString("slug"), name = getString("name"),
        format = optString("format"), status = optString("status"),
        district = nullableString("district"), upazila = nullableString("upazila"),
        groundName = nullableString("groundName") ?: nullableString("venue"), startDate = nullableString("startDate"),
        teamCount = source.optInt("teamCount"), liveMatchCount = source.optInt("liveMatchCount"),
        )
    }

    private fun JSONObject.toLiveMatch() = LiveMatch(
        id = getString("id"), matchNo = optInt("matchNo"), roundName = optString("roundName"),
        tournamentName = optString("tournamentName"), tournamentSlug = optString("tournamentSlug"),
        teamA = nullableString("teamA"), teamB = nullableString("teamB"),
        score = optString("score"), overs = optString("overs"),
    )

    private fun JSONObject.toLiveScore(): LiveScore {
        val scorecard = getJSONObject("scorecard")
        val tournament = scorecard.getJSONObject("tournament")
        val match = scorecard.getJSONObject("match")
        val teamA = match.optJSONObject("teamA")?.optString("name")?.takeIf(String::isNotBlank) ?: "দল ১"
        val teamB = match.optJSONObject("teamB")?.optString("name")?.takeIf(String::isNotBlank) ?: "দল ২"
        val innings1 = scorecard.optJSONObject("innings1")?.optJSONObject("summary")
        val innings2 = scorecard.optJSONObject("innings2")?.optJSONObject("summary")
        return LiveScore(
            matchId = optString("matchId"), tournamentName = tournament.optString("name"),
            roundName = match.optString("roundName"), teamA = teamA, teamB = teamB,
            scoreA = innings1?.optString("formattedScore") ?: "—",
            scoreB = innings2?.optString("formattedScore") ?: "ব্যাটিং বাকি",
            status = optString("status"), updatedAt = optString("lastEventSeq"),
        )
    }
    private fun JSONObject.nullableString(key: String): String? = optString(key).takeUnless { isNull(key) || it.isBlank() || it == "null" }
    private fun encodePathSegment(value: String) = java.net.URLEncoder.encode(value, "UTF-8").replace("+", "%20")
}
