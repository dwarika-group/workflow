package com.workflow.device.domain.pairing

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PairingPayloadParserTest {
    private val id = "cm4x9k2ab0000qwerty12345"
    private val code = "a".repeat(64)

    private fun payload(api: String) = """{"id":"$id","code":"$code","api":"$api"}"""

    @Test
    fun parsesServerOriginAndAddsApiPath() {
        val parsed = PairingPayloadParser.parse(payload("https://api.example.com"))
        assertEquals(PairingPayload(id, code, "https://api.example.com/api/v1"), parsed)
    }

    @Test
    fun keepsApiThatAlreadyEndsWithVersionPath() {
        val parsed = PairingPayloadParser.parse(payload("https://api.example.com/api/v1/"))
        assertEquals("https://api.example.com/api/v1", parsed?.api)
    }

    @Test
    fun acceptsPlainHttpWithPort() {
        val parsed = PairingPayloadParser.parse(payload("http://192.168.1.20:5001"))
        assertEquals("http://192.168.1.20:5001/api/v1", parsed?.api)
    }

    @Test
    fun rejectsEmptyApi() {
        assertNull(PairingPayloadParser.parse(payload("")))
    }

    @Test
    fun rejectsKeysInAnotherOrder() {
        assertNull(PairingPayloadParser.parse("""{"code":"$code","id":"$id","api":"https://api.example.com"}"""))
    }

    @Test
    fun rejectsExtraOrMissingKeys() {
        assertNull(PairingPayloadParser.parse("""{"id":"$id","code":"$code"}"""))
        assertNull(PairingPayloadParser.parse("""{"id":"$id","code":"$code","api":"https://a.b","x":1}"""))
    }

    @Test
    fun rejectsBadCode() {
        assertNull(PairingPayloadParser.parse("""{"id":"$id","code":"xyz","api":"https://api.example.com"}"""))
        assertNull(PairingPayloadParser.parse("""{"id":"$id","code":"${"g".repeat(64)}","api":"https://a.b"}"""))
    }

    @Test
    fun rejectsNonStringValuesAndOtherSchemes() {
        assertNull(PairingPayloadParser.parse("""{"id":12345678,"code":"$code","api":"https://a.b"}"""))
        assertNull(PairingPayloadParser.parse(payload("ftp://api.example.com")))
    }

    @Test
    fun rejectsNonJson() {
        assertNull(PairingPayloadParser.parse("https://example.com"))
        assertNull(PairingPayloadParser.parse("[]"))
    }
}
