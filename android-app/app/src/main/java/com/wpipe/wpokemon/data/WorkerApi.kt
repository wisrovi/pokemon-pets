package com.wpipe.wpokemon.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

data class TeamMember(
    val id: String,
    val displayName: String,
    val raiderName: String,
    val raiderSpecie: String,
    val raiderPower: Int,
    val raidStars: Int,
    val defenseMedals: Int,
)

data class TeamBoss(
    val bossName: String,
    val bossSpecie: String,
    val hp: Int,
    val maxHp: Int,
)

data class TeamMission(
    val goalCommits: Int,
    val progressCommits: Int,
)

data class SyncSnapshot(
    val notModified: Boolean = false,
    val etag: String? = null,
    val roster: List<TeamMember> = emptyList(),
    val boss: TeamBoss? = null,
    val mission: TeamMission? = null,
    val tournamentWinner: String? = null,
    val error: String? = null,
)

data class RaidDispatchResponse(
    val ok: Boolean,
    val raidId: String? = null,
    val defenderName: String? = null,
    val defenderSpecie: String? = null,
    val defenderPower: Int = 35,
    val error: String? = null,
)

/**
 * Quota-safe HTTP client for the wPokemon Cloudflare Worker + D1 backend.
 * Uses SHA-256 token hashing and ETag / If-None-Match 304 caching to protect D1 free-tier quotas.
 */
class WorkerApi(
    private val baseUrl: String = DEFAULT_WORKER_URL,
    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(10, TimeUnit.SECONDS)
        .build(),
) {
    companion object {
        const val DEFAULT_WORKER_URL = "https://wpokemon-team-worker.wisrovi-rodriguez.workers.dev"
        private val JSON_MEDIA = "application/json; charset=utf-8".toMediaType()

        fun sha256Hex(raw: String): String {
            val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(Charsets.UTF_8))
            return digest.joinToString("") { "%02x".format(it) }
        }
    }

    suspend fun joinTeam(teamCode: String, trainerId: String, displayName: String, token: String): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject().apply {
                    put("teamCode", teamCode.trim().uppercase())
                    put("trainerId", trainerId.trim())
                    put("displayName", displayName.trim())
                    put("tokenHash", sha256Hex(token))
                }
                val req = Request.Builder()
                    .url("${baseUrl.trimEnd('/')}/team/join")
                    .header("X-Client-Platform", "android")
                    .post(payload.toString().toRequestBody(JSON_MEDIA))
                    .build()
                client.newCall(req).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                    "Joined ${teamCode.trim().uppercase()}"
                }
            }
        }

    suspend fun syncTeam(
        teamCode: String,
        trainerId: String,
        displayName: String,
        token: String,
        lastEtag: String?,
    ): SyncSnapshot = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("teamCode", teamCode.trim().uppercase())
                put("trainerId", trainerId.trim())
                put("displayName", displayName.trim())
                put("tokenHash", sha256Hex(token))
            }
            val builder = Request.Builder()
                .url("${baseUrl.trimEnd('/')}/sync")
                .header("X-Client-Platform", "android")
                .post(payload.toString().toRequestBody(JSON_MEDIA))
            if (!lastEtag.isNullOrBlank()) {
                builder.header("If-None-Match", lastEtag)
            }
            client.newCall(builder.build()).execute().use { resp ->
                if (resp.code == 304) {
                    return@runCatching SyncSnapshot(notModified = true, etag = lastEtag)
                }
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    return@runCatching SyncSnapshot(error = "HTTP ${resp.code}: $body")
                }
                parseSyncJson(JSONObject(body), resp.header("ETag"))
            }
        }.getOrElse { ex -> SyncSnapshot(error = ex.message ?: "Sync failed") }
    }

    suspend fun dispatchRaid(
        teamCode: String,
        trainerId: String,
        displayName: String,
        token: String,
        raiderSpecie: String,
        raiderName: String,
        raiderPower: Int,
        targetId: String?,
    ): RaidDispatchResponse = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("teamCode", teamCode.trim().uppercase())
                put("trainerId", trainerId.trim())
                put("displayName", displayName.trim())
                put("tokenHash", sha256Hex(token))
                put("raiderSpecie", raiderSpecie)
                put("raiderName", raiderName)
                put("raiderPower", raiderPower)
                if (!targetId.isNullOrBlank()) put("targetId", targetId)
            }
            val req = Request.Builder()
                .url("${baseUrl.trimEnd('/')}/raid")
                .header("X-Client-Platform", "android")
                .post(payload.toString().toRequestBody(JSON_MEDIA))
                .build()
            client.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    return@runCatching RaidDispatchResponse(ok = false, error = "HTTP ${resp.code}: $body")
                }
                val json = JSONObject(body)
                val raid = json.optJSONObject("dispatchedRaid") ?: json
                RaidDispatchResponse(
                    ok = true,
                    raidId = raid.optString("id", "android_${System.currentTimeMillis()}"),
                    defenderName = raid.optString("targetName", "Teammate"),
                    defenderSpecie = raid.optString("defenderSpecie", "pikachu"),
                    defenderPower = raid.optInt("defenderPower", 38),
                )
            }
        }.getOrElse { ex -> RaidDispatchResponse(ok = false, error = ex.message ?: "Raid failed") }
    }

    internal fun parseSyncJson(json: JSONObject, etag: String?): SyncSnapshot {
        val members = mutableListOf<TeamMember>()
        val rosterArr: JSONArray = json.optJSONArray("roster") ?: json.optJSONArray("trainers") ?: JSONArray()
        for (i in 0 until rosterArr.length()) {
            val item = rosterArr.optJSONObject(i) ?: continue
            members += TeamMember(
                id = item.optString("id", "trainer_$i"),
                displayName = item.optString("display_name", item.optString("displayName", "Trainer")),
                raiderName = item.optString("raider_name", item.optString("raiderName", "Pikachu")),
                raiderSpecie = item.optString("raider_specie", item.optString("raiderSpecie", "Pikachu")),
                raiderPower = item.optInt("raider_power", 35),
                raidStars = item.optInt("raid_stars", 0),
                defenseMedals = item.optInt("defense_medals", 0),
            )
        }
        val bossObj = json.optJSONObject("boss")
        val boss = bossObj?.let {
            TeamBoss(
                bossName = it.optString("boss_name", "Team Boss"),
                bossSpecie = it.optString("boss_specie", "charizard"),
                hp = it.optInt("hp", 100),
                maxHp = it.optInt("max_hp", 100),
            )
        }
        val missionObj = json.optJSONObject("mission")
        val mission = missionObj?.let {
            TeamMission(
                goalCommits = it.optInt("goal_commits", 25),
                progressCommits = it.optInt("progress_commits", 0),
            )
        }
        val tourObj = json.optJSONObject("tournament")
        val winner = tourObj?.optString("winner_name")?.takeIf { it.isNotBlank() }
        return SyncSnapshot(
            notModified = false,
            etag = etag,
            roster = members,
            boss = boss,
            mission = mission,
            tournamentWinner = winner,
        )
    }

    data class LanIncomingRaid(
        val raidId: String,
        val attackerInstanceId: String,
        val attackerName: String,
        val raiderSpecie: String,
        val raiderName: String,
        val raiderPower: Int,
    )

    data class LanSyncResult(
        val peers: List<TeamMember> = emptyList(),
        val incomingRaids: List<LanIncomingRaid> = emptyList(),
    )

    suspend fun syncLanHub(
        hubUrl: String,
        instanceId: String,
        teamCode: String,
        trainerId: String,
        displayName: String,
        raiderSpecie: String,
        raiderName: String,
        raiderPower: Int,
    ): LanSyncResult? = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("peer", JSONObject().apply {
                    put("instanceId", instanceId)
                    put("trainerId", trainerId)
                    put("displayName", displayName)
                    put("teamCode", teamCode.trim().uppercase())
                    put("host", "10.0.2.2")
                    put("port", 47835)
                    put("raider", JSONObject().apply {
                        put("specie", raiderSpecie)
                        put("name", raiderName)
                        put("power", raiderPower)
                    })
                })
            }
            val req = Request.Builder()
                .url("${hubUrl.trimEnd('/')}/hub/sync")
                .post(payload.toString().toRequestBody(JSON_MEDIA))
                .build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val json = JSONObject(resp.body?.string().orEmpty())
                val peersArr = json.optJSONArray("peers") ?: JSONArray()
                val peers = mutableListOf<TeamMember>()
                for (i in 0 until peersArr.length()) {
                    val p = peersArr.optJSONObject(i) ?: continue
                    val r = p.optJSONObject("raider")
                    peers += TeamMember(
                        id = p.optString("instanceId", "peer_$i"),
                        displayName = p.optString("displayName", "VS Code"),
                        raiderName = r?.optString("name", "Pikachu") ?: "Pikachu",
                        raiderSpecie = r?.optString("specie", "Pikachu") ?: "Pikachu",
                        raiderPower = r?.optInt("power", 45) ?: 45,
                        raidStars = 0,
                        defenseMedals = 0,
                    )
                }
                val raidsArr = json.optJSONArray("raids") ?: JSONArray()
                val raids = mutableListOf<LanIncomingRaid>()
                for (i in 0 until raidsArr.length()) {
                    val rd = raidsArr.optJSONObject(i) ?: continue
                    raids += LanIncomingRaid(
                        raidId = rd.optString("raidId", "lan_$i"),
                        attackerInstanceId = rd.optString("attackerInstanceId", ""),
                        attackerName = rd.optString("attackerName", "VS Code"),
                        raiderSpecie = rd.optString("raiderSpecie", "Pikachu"),
                        raiderName = rd.optString("raiderName", "Pikachu"),
                        raiderPower = rd.optInt("raiderPower", 45),
                    )
                }
                LanSyncResult(peers = peers, incomingRaids = raids)
            }
        }.getOrNull()
    }

    suspend fun sendLanRaid(
        hubUrl: String,
        targetInstanceId: String,
        raidId: String,
        attackerInstanceId: String,
        attackerName: String,
        raiderSpecie: String,
        raiderName: String,
        raiderPower: Int,
    ): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("targetInstanceId", targetInstanceId)
                put("raid", JSONObject().apply {
                    put("raidId", raidId)
                    put("attackerInstanceId", attackerInstanceId)
                    put("attackerName", attackerName)
                    put("raiderSpecie", raiderSpecie)
                    put("raiderName", raiderName)
                    put("raiderPower", raiderPower)
                    put("createdAt", System.currentTimeMillis())
                })
            }
            val req = Request.Builder()
                .url("${hubUrl.trimEnd('/')}/hub/raid")
                .post(payload.toString().toRequestBody(JSON_MEDIA))
                .build()
            client.newCall(req).execute().use { it.isSuccessful }
        }.getOrDefault(false)
    }

    suspend fun sendLanOutcome(
        hubUrl: String,
        targetInstanceId: String,
        raidId: String,
        defenderWon: Boolean,
        defenderName: String,
        defenderSpecie: String,
        summary: String,
    ): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("targetInstanceId", targetInstanceId)
                put("outcome", JSONObject().apply {
                    put("raidId", raidId)
                    put("defenderWon", defenderWon)
                    put("defenderName", defenderName)
                    put("defenderSpecie", defenderSpecie)
                    put("summary", summary)
                })
            }
            val req = Request.Builder()
                .url("${hubUrl.trimEnd('/')}/hub/outcome")
                .post(payload.toString().toRequestBody(JSON_MEDIA))
                .build()
            client.newCall(req).execute().use { it.isSuccessful }
        }.getOrDefault(false)
    }
}
