package com.example.data.ai

object Base64Codec {
    private const val ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
    private val DECODE_TABLE = IntArray(128) { -1 }.also { table ->
        ALPHABET.forEachIndexed { index, ch -> table[ch.code] = index }
    }

    fun encode(data: ByteArray): String {
        if (data.isEmpty()) return ""
        val out = StringBuilder(((data.size + 2) / 3) * 4)
        var i = 0
        while (i < data.size) {
            val b0 = data[i].toInt() and 0xFF
            val hasB1 = i + 1 < data.size
            val hasB2 = i + 2 < data.size
            val b1 = if (hasB1) data[i + 1].toInt() and 0xFF else 0
            val b2 = if (hasB2) data[i + 2].toInt() and 0xFF else 0

            val triple = (b0 shl 16) or (b1 shl 8) or b2
            out.append(ALPHABET[(triple ushr 18) and 0x3F])
            out.append(ALPHABET[(triple ushr 12) and 0x3F])
            out.append(if (hasB1) ALPHABET[(triple ushr 6) and 0x3F] else '=')
            out.append(if (hasB2) ALPHABET[triple and 0x3F] else '=')
            i += 3
        }
        return out.toString()
    }

    /**
     * Pure-Kotlin standard padded Base64 decoder (API 1+ compatible) used as a fallback
     * where java.util.Base64 (API 26+) cannot be referenced. Rejects malformed input
     * with IllegalArgumentException instead of silently returning partial data.
     */
    fun decode(encoded: String): ByteArray {
        val clean = encoded.filterNot { it.isWhitespace() }
        if (clean.isEmpty()) return ByteArray(0)
        require(clean.length % 4 == 0) { "Invalid Base64 length." }

        var padding = 0
        while (padding < 2 && clean.length - 1 - padding >= 0 && clean[clean.length - 1 - padding] == '=') {
            padding++
        }
        val dataLength = clean.length - padding
        if (padding > 0) {
            // Any '=' must be trailing, and padding can only complete a 2/3-byte tail.
            require(dataLength % 4 != 1) { "Invalid Base64 padding." }
            val firstPadIndex = clean.indexOf('=')
            require(firstPadIndex == dataLength) { "Invalid Base64 padding." }
        }

        val out = ByteArray((dataLength * 3) / 4)
        var outIndex = 0
        var i = 0
        while (i < clean.length) {
            val c0 = decodeChar(clean[i])
            val c1 = decodeChar(clean[i + 1])
            val c2 = if (i + 2 < dataLength) decodeChar(clean[i + 2]) else 0
            val c3 = if (i + 3 < dataLength) decodeChar(clean[i + 3]) else 0
            val triple = (c0 shl 18) or (c1 shl 12) or (c2 shl 6) or c3
            if (outIndex < out.size) out[outIndex++] = (triple ushr 16).toByte()
            if (outIndex < out.size) out[outIndex++] = (triple ushr 8).toByte()
            if (outIndex < out.size) out[outIndex++] = triple.toByte()
            i += 4
        }
        return out
    }

    private fun decodeChar(ch: Char): Int {
        val value = if (ch.code < DECODE_TABLE.size) DECODE_TABLE[ch.code] else -1
        require(value >= 0) { "Invalid Base64 character." }
        return value
    }
}
