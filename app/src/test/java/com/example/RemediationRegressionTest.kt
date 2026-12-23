package com.example

import com.example.core.OperationType
import com.example.core.handleFirestoreError
import com.example.core.redactFirestorePath
import com.example.data.ai.Base64Codec
import com.example.data.local.DocumentProcessor
import com.example.data.ai.SoraAiService
import com.example.data.sync.CloudSyncManager
import com.example.data.sync.NetworkConnectivityProvider
import com.example.data.sync.OfflineSyncOperation
import com.example.data.sync.SyncEngineBackend
import com.example.data.sync.SyncOpType
import com.example.data.sync.SyncStatus
import com.example.data.model.BookPageContent
import com.example.data.model.StudyNote
import com.example.data.model.SyncedUserPreferences
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class RemediationRegressionTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun `pure Kotlin Base64 decoder round trips all lengths and rejects tampering`() {
        for (size in 0..32) {
            val data = ByteArray(size) { (it * 37 + 11).toByte() }
            val encoded = Base64Codec.encode(data)
            assertArrayEquals(data, Base64Codec.decode(encoded))
        }
        val known = byteArrayOf(0xFF.toByte(), 0xEF.toByte(), 0x00, 0x7F)
        assertArrayEquals(known, Base64Codec.decode("/+8Afw=="))
        assertArrayEquals(ByteArray(0), Base64Codec.decode(""))
        assertArrayEquals("hello".toByteArray(), Base64Codec.decode("aGVsbG8="))

        assertThrows(IllegalArgumentException::class.java) { Base64Codec.decode("not base64!") }
        assertThrows(IllegalArgumentException::class.java) { Base64Codec.decode("A===") }
        assertThrows(IllegalArgumentException::class.java) { Base64Codec.decode("Zg=") }
    }

    @Test
    fun `Firestore error diagnostics redact identifiers and never contain user PII`() {
        assertEquals("users/{id}/books/{id}", redactFirestorePath("users/AbCdEf123456/books/bk_1"))
        // Document IDs are redacted even when they look like ordinary lowercase words.
        assertEquals("users/{id}/books/{id}", redactFirestorePath("users/user/books/book"))
        assertEquals("users/{id}/questions/{id}", redactFirestorePath("users/you@example.com/questions/math"))
        // Unknown collection names cannot smuggle arbitrary identifiers into diagnostics.
        assertEquals("users/{id}/{id}/{id}", redactFirestorePath("users/uid/privateCollection/secret"))
        assertEquals("(none)", redactFirestorePath(null))

        val failure = IllegalStateException(
            "PERMISSION_DENIED for users/secretUid123 you@example.com provider google.com password"
        )
        val diagnostic = handleFirestoreError(failure, OperationType.UPDATE, "users/secretUid123/books/bk_1")
        val json = JSONObject(diagnostic)
        assertEquals("update", json.getString("operationType"))
        assertEquals("IllegalStateException", json.getString("errorType"))
        assertEquals("users/{id}/books/{id}", json.getString("path"))
        assertFalse(diagnostic.contains("secretUid123"))
        assertFalse(diagnostic.contains("you@example.com"))
        assertFalse(diagnostic.contains("PERMISSION_DENIED"))
        assertFalse(diagnostic.contains("authInfo"))
        assertFalse(diagnostic.contains("provider"))
    }

    @Test
    fun `queue persistence failure is reported instead of claiming offline enqueue success`() = runTest {
        val dir = tempFolder.newFolder("persist_failure")
        var pushed = 0
        val backend = object : SyncEngineBackend {
            override suspend fun pushBookPages(bookId: String, localBookId: String): Result<Unit> = Result.success(Unit)
            override suspend fun pullBookPages(bookId: String): Result<List<BookPageContent>> = Result.success(emptyList())
            override suspend fun updateBookFields(bookId: String, fields: Map<String, Any>): Result<Unit> {
                pushed++
                return Result.success(Unit)
            }
            override suspend fun pushPreferences(prefs: SyncedUserPreferences): Result<Unit> = Result.success(Unit)
            override suspend fun upsertNote(noteId: String?, note: StudyNote): Result<String> = Result.success("n")
            override suspend fun deleteNote(noteId: String): Result<Unit> = Result.success(Unit)
            override suspend fun submitExamFields(examId: String, fields: Map<String, Any>): Result<Unit> = Result.success(Unit)
        }
        val manager = CloudSyncManager(
            uid = "user_persist_fail",
            filesDir = dir,
            backend = backend,
            documentProcessor = DocumentProcessor(ApplicationProvider.getApplicationContext(), SoraAiService()),
            connectivityProvider = object : NetworkConnectivityProvider {
                override fun isOnline(): Boolean = true
            },
            delayFn = {}
        )
        // Replace the sync directory with a regular file so queue writes must fail.
        val syncDir = java.io.File(dir, "sync")
        syncDir.deleteRecursively()
        syncDir.writeText("blocked", Charsets.UTF_8)

        val result = manager.enqueueOrRun(
            OfflineSyncOperation(
                opType = SyncOpType.UPDATE_BOOK_FIELDS,
                entityId = "book_blocked",
                payloadJson = """{"currentPage":2}"""
            ),
            localOnlyPrivacyMode = false
        )
        assertTrue(result.isFailure)
        assertEquals(SyncStatus.ERROR, manager.syncState.value.status)
        assertTrue(manager.syncState.value.lastError.contains("persist", ignoreCase = true))
        assertEquals(0, pushed)
    }
}
