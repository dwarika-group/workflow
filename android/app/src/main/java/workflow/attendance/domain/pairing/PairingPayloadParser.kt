package workflow.attendance.domain.pairing

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.net.URI

object PairingPayloadParser {
    val KEYS = listOf("id", "code", "api")
    const val API_SUFFIX = "/api/v1"
    private val ID = Regex("^[A-Za-z0-9]{8,64}$")
    private val CODE = Regex("^[0-9a-fA-F]{64}$")
    private val SCHEMES = setOf("https", "http")

    fun parse(raw: String): PairingPayload? {
        val json = runCatching { Json.parseToJsonElement(raw.trim()) }.getOrNull() as? JsonObject ?: return null
        if (json.keys.toList() != KEYS) return null
        val id = json.text("id")?.takeIf(ID::matches) ?: return null
        val code = json.text("code")?.takeIf(CODE::matches) ?: return null
        val api = json.text("api")?.let(::normalizeApi) ?: return null
        return PairingPayload(id = id, code = code, api = api)
    }

    private fun JsonObject.text(key: String): String? =
        (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

    private fun normalizeApi(value: String): String? {
        val api = value.trim().trimEnd('/')
        if (api.isEmpty()) return null
        val uri = runCatching { URI(api) }.getOrNull() ?: return null
        if (uri.scheme?.lowercase() !in SCHEMES) return null
        if (uri.host.isNullOrBlank()) return null
        if (uri.rawQuery != null || uri.rawFragment != null) return null
        val path = uri.rawPath.orEmpty()
        return if (path.endsWith(API_SUFFIX)) api else api + API_SUFFIX
    }
}
